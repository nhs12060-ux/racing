// 아이템 상자 자리 정하기. 도로 데이터만 보고 계산하므로 새 맵에서도 그대로 작동한다
import { BOX } from './item-data.js';

/* 이 프레임에 상자를 놓아도 되는가: 좁은 길·점프대·급경사·급커브·장애물·가속 패드 근처는 피한다 */
function suits(W, R, i, minW) {
    const F = R.frames, at = j => F[R.closed ? (j + R.n) % R.n : Math.max(0, Math.min(R.n - 1, j))], f = at(i);
    if (f.w < minW) return false;
    for (let j = -4; j <= 5; j++) {
        const a = at(i + j), b = at(i + j + 1), run = Math.hypot(b.x - a.x, b.z - a.z);
        if (run > 0.5 && Math.abs(b.y - a.y) / run > 0.16) return false;                      // 점프대나 급경사
    }
    const a = at(i - 3), b = at(i + 3);
    if (Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) > 0.42) return false;      // 급커브
    if (W.wedges.some(w => { const s = (f.x - w.x) * w.dx + (f.z - w.z) * w.dz; return s > -28 && s < w.len + 40 && Math.abs((f.x - w.x) * w.nx + (f.z - w.z) * w.nz) < w.wid + 9 && Math.abs(f.y - w.baseY) < 6; })) return false;
    if (!R.id && W.hazards.some(h => Math.min(Math.abs(h.i - i), R.n - Math.abs(h.i - i)) < 7)) return false;
    return !W.pads.some(p => Math.abs(p.y - f.y) < 4 && (p.x - f.x) ** 2 + (p.z - f.z) ** 2 < 18 * 18);
}
/* 한 줄에 놓을 상자들. 실제 노면 위에 있는 것만 남긴다 */
function row(W, R, i, lats, out) {
    const f = R.frames[i];
    lats.forEach(lat => {
        const x = f.x + f.nx * lat, z = f.z + f.nz * lat, q = W.query(x, z, f.y + lat * f.b + 0.3);
        if (q.off || q.excess > -1 || Math.abs(q.y - (f.y + lat * f.b)) > 1.2) return;
        if (W.pillars.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 3.5 && q.y < p.h && !(q.y < p.y0))) return;
        if (out.some(o => Math.abs(o.y - q.y) < 4 && Math.hypot(o.x - x, o.z - z) < 4)) return;
        out.push({ id: out.length, road: R.id, i, lat, x, y: q.y, z, off: 0 });
    });
}
export function placeBoxes(W) {
    const opt = { ...BOX, ...(BOX.maps[W.id] || {}) }, main = W.roads[0], n = main.n, out = [];
    out.respawn = opt.respawn;
    const across = w => { const s = w - 3.4; return w >= 13 ? [-s * 0.8, -s * 0.4, 0, s * 0.4, s * 0.8] : w >= 9.5 ? [-s * 0.78, -s * 0.26, s * 0.26, s * 0.78] : [-s * 0.72, 0, s * 0.72]; };
    if (opt.rows) opt.rows.forEach(([r, i]) => { const R = W.roads[r]; if (R && R.frames[i]) row(W, R, i, r ? [0] : across(R.frames[i].w), out); });
    else {
        const a = W.open ? W.start + 26 : 26, b = W.open ? W.finish - 16 : n - 14;            // 출발·결승선 바로 앞은 비운다
        const len = (b - a) * Math.hypot(main.frames[1].x - main.frames[0].x, main.frames[1].z - main.frames[0].z);
        const rows = Math.max(opt.minRows, Math.min(opt.maxRows, Math.round(len / opt.every))), used = [];
        for (let k = 0; k < rows; k++) {
            const c = Math.round(a + (b - a) * (k + 0.35) / rows), reach = Math.floor((b - a) / rows * 0.42);
            for (let j = 0; j <= reach * 2; j++) {                                            // 가까운 자리부터 앞뒤로 찾는다
                const i = c + (j % 2 ? 1 : -1) * Math.ceil(j / 2);
                if (i < a || i > b || used.some(u => Math.abs(u - i) < 22) || !suits(W, main, i, opt.minWidth)) continue;
                used.push(i); row(W, main, i, across(main.frames[i].w), out);
                break;
            }
        }
    }
    // 지름길마다 가운데쯤 한 줄
    if (!opt.rows) W.roads.slice(1).forEach(R => {
        for (let j = 0; j < R.n - 16; j++) {
            const i = Math.floor(R.n / 2) + (j % 2 ? 1 : -1) * Math.ceil(j / 2);
            if (i < 8 || i > R.n - 8 || !suits(W, R, i, opt.cutWidth)) continue;
            const w = R.frames[i].w - 2.8;
            row(W, R, i, w > 3 ? [-w * 0.55, w * 0.55] : [0], out);
            break;
        }
    });
    return out;
}
