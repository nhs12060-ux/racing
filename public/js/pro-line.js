// PRO AI 의 눈: 트랙을 한 번 분석해 길마다 레이싱 라인·곡률·점프 위치를 미리 구해 둔다. 레이스 중에는 읽기만 한다
// ─────────────────────────────────────────────────────────────
// 길(route)은 ai.js 의 AiField 가 만든 것을 그대로 쓴다. 0 = 본도로, 나머지 = 지름길·갈림길·점프대 길
// 라인은 중심선에서 옆으로 벗어난 거리(o)들이다. 도로 폭 안에서 가장 덜 꺾이도록 여러 번 펴서 만든다
// ─────────────────────────────────────────────────────────────
import { wrap } from './physics.js';

const WALL = 1.55;                                        // 차 중심이 갈 수 있는 끝 (physics·world 와 같은 값)
const max = Math.max;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Lines {
    constructor(routes, open) {
        this.R = routes; this.open = open;
        this.L = routes.map((R, r) => trace(R, !r && !open));
        // 높은 길이 본도로 위에서 끝나는 자리도 뛰어내리는 곳이다
        routes.forEach((R, r) => { if (!r) return; const e = R.frames[R.n - 1], g = routes[0].frames[R.out % routes[0].n]; if (e.y - g.y > 1.9) { this.L[r].jump[R.n - 2] = 1; this.L[r].lips[R.n - 2] = [0, e.y - g.y]; } });
    }
    /* 길 r 의 f 번(소수) 자리에서 d 만큼 앞. plan: 갈아탈 길 (0 이면 그대로). 결과는 out 에 적는다 */
    ahead(r, f, d, plan, out) {
        const R = this.R;
        for (let k = 0; k < 4; k++) {
            const A = R[r];
            if (!r) {
                if (plan) {
                    let gap = R[plan].in - f; if (gap < -2 && !this.open) gap += A.n;
                    if (gap <= 0 && gap >= -2) gap = 0;
                    if (gap >= 0 && gap * A.ds <= d) { d -= gap * A.ds; r = plan; f = 0; plan = 0; continue; }
                }
                f += d / A.ds;
                f = this.open ? Math.min(A.n - 1.001, f) : f % A.n;
                break;
            }
            const left = (A.n - 1 - f) * A.ds;
            if (d < left) { f += d / A.ds; break; }
            d -= left; r = 0; f = A.out % R[0].n; plan = 0;
        }
        out.r = r; out.f = f;
        return out;
    }
}

function trace(R, closed) {
    const F = R.frames, n = R.n, o = new Float32Array(n), lim = new Float32Array(n), at = i => (closed ? (i % n + n) % n : clamp(i, 0, n - 1));
    for (let i = 0; i < n; i++) {
        let w = F[i].w; for (let k = -2; k <= 2; k++) w = Math.min(w, F[at(i + k)].w);
        lim[i] = Math.max(0, w > 9 ? w - WALL - 3.2 : (w - WALL) * 0.45);       // 좁은 길에서는 가운데로 안전하게
    }
    if (n > 12) for (const s of [16, 8, 4, 2]) for (let it = 0; it < 70; it++) for (let i = 0; i < n; i++) {
        if (!closed && (i < 2 || i > n - 3)) { o[i] *= 0.9; continue; }
        const p = at(i - s), q = at(i + s), P = at(i - 2 * s), Q = at(i + 2 * s), f = F[i];
        const X = j => F[j].x + F[j].nx * o[j], Zz = j => F[j].z + F[j].nz * o[j];
        const mx = (4 * (X(p) + X(q)) - X(P) - X(Q)) / 6, mz = (4 * (Zz(p) + Zz(q)) - Zz(P) - Zz(Q)) / 6;      // 휘는 정도가 고르게 되는 자리
        const cx = (X(p) + X(q)) / 2, cz = (Zz(p) + Zz(q)) / 2;
        const go = ((mx * 0.8 + cx * 0.2 - f.x) * f.nx + (mz * 0.8 + cz * 0.2 - f.z) * f.nz) - o[i];
        o[i] = clamp(o[i] + clamp(go, -1.5, 1.5) * 0.45, -lim[i], lim[i]);
    }
    const x = new Float32Array(n), z = new Float32Array(n), head = new Float32Array(n), k = new Float32Array(n), jump = new Uint8Array(n);
    for (let i = 0; i < n; i++) { x[i] = F[i].x + F[i].nx * o[i]; z[i] = F[i].z + F[i].nz * o[i]; }
    for (let i = 0; i < n; i++) { const a = at(i - 1), b = at(i + 1); head[i] = Math.atan2(x[b] - x[a], z[b] - z[a]); }
    for (let i = 0; i < n; i++) { const a = at(i - 2), b = at(i + 2); k[i] = wrap(head[b] - head[a]) / Math.max(1, Math.hypot(x[b] - x[a], z[b] - z[a])); }
    // 뚝 떨어지는 자리: 여기서는 공중에 뜬다. lips: 자리 → [오르막 기울기, 떨어지는 높이]
    const lips = {};
    for (let i = 0; i < n; i++) { const a = F[i], b = F[at(i + 1)]; if (b.y - a.y < -1.9) { jump[i] = 1; lips[i] = [max(0, (a.y - F[at(i - 2)].y) / (2 * R.ds)), a.y - b.y]; } }
    if (R.fly > 0) for (let i = R.fly - 1; i < R.land; i++) jump[i] = 1;
    return { o, lim, x, z, head, k, jump, lips };
}
