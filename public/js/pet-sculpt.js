// 펫 조형기
// ─────────────────────────────────────────────────────────────
// 타원체·원뿔·둥근 상자를 거리 함수(SDF)로 놓고 이음매 없이 녹여 붙인 뒤, 표면을 한 장의 그물로 뽑는다(surface nets).
// 점마다 가까운 덩어리의 뼈를 따라 움직일 비율을 정해 두므로 관절이 꺾여도 살이 갈라지지 않는다.
// 눈·입·리본 같은 부품은 그 표면에 얹는다. 결과는 펫 하나당 그물 1개(투명한 부분이 있으면 2개).
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';

const { min, max, abs, sqrt, exp, PI } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
/* 세밀함: 0 보기용(펫 화면) · 1 레이스 · 2 멀리 있을 때 */
const CELL = [0.0165, 0.029, 0.052], SEG = [30, 18, 9];

export class Sculpt {
    constructor(lod) { this.lod = lod; this.seg = SEG[lod]; this.prims = []; this.paints = []; this.bones = []; this.at = {}; this.parts = { solid: new Part(), glass: new Part() }; this.noise = 0; }
    bone(name, x, y, z, parent) { this.at[name] = this.bones.length; this.bones.push({ name, x, y, z, parent: parent === undefined ? -1 : this.at[parent] }); }
    /* 좌우 한 쌍. f(부호, 'L'|'R') */
    pair(f) { f(1, 'L'); f(-1, 'R'); }

    /* ── 덩어리. k: 옆 덩어리와 녹아 붙는 정도 ── */
    push(p) { p.j = this.at[p.bone]; if (p.j === undefined) throw new Error('뼈 없음 ' + p.bone); this.prims.push(p); }
    ball(bone, key, c, r, k = 0.05, rot) { this.push({ t: 0, bone, key, c, r, k, m: rot && inverse(rot), R: max(...r), sub: false }); }
    cone(bone, key, a, b, ra, rb, k = 0.05, flat = 1) {                 // flat < 1 이면 앞뒤로 납작 (귀)
        const c = a.map((v, i) => (v + b[i]) / 2), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        this.push({ t: 1, bone, key, a, b, ra, rb, k, flat, c, R: l / 2 + max(ra, rb), sub: false });
    }
    box(bone, key, c, h, r, k = 0.01, rot) { this.push({ t: 2, bone, key, c, h, r, k, m: rot && inverse(rot), R: Math.hypot(...h), sub: false }); }
    floor(y, k) { this.cut = { y, k }; }

    prim(p, x, y, z) {
        if (p.t === 1) {
            const { a, b } = p, bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
            let pz = z - a[2];
            const h0 = clamp(((x - a[0]) * bx + (y - a[1]) * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
            if (p.flat !== 1) pz = bz * h0 + (pz - bz * h0) / p.flat;
            const d = Math.hypot(x - a[0] - bx * h0, y - a[1] - by * h0, pz - bz * h0) - (p.ra + (p.rb - p.ra) * h0);
            return p.flat < 1 ? d * (0.55 + 0.45 * p.flat) : d;
        }
        let px = x - p.c[0], py = y - p.c[1], pz = z - p.c[2];
        if (p.m) { const m = p.m, X = m[0] * px + m[1] * py + m[2] * pz, Y = m[3] * px + m[4] * py + m[5] * pz; pz = m[6] * px + m[7] * py + m[8] * pz; px = X; py = Y; }
        if (p.t === 0) {
            const [a, b, c] = p.r, k0 = Math.hypot(px / a, py / b, pz / c), k1 = Math.hypot(px / (a * a), py / (b * b), pz / (c * c));
            return k1 < 1e-6 ? -min(a, b, c) : k0 * (k0 - 1) / k1;
        }
        const qx = abs(px) - p.h[0] + p.r, qy = abs(py) - p.h[1] + p.r, qz = abs(pz) - p.h[2] + p.r;
        return Math.hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - p.r;
    }
    /* 겉면까지의 거리 (안쪽은 음수) */
    d(x, y, z) {
        let d = 1e3;
        for (const p of this.prims) {
            if (Math.hypot(x - p.c[0], y - p.c[1], z - p.c[2]) - p.R > d + p.k) continue;
            const e = this.prim(p, x, y, z), k = p.k, h = max(k - abs(d - e), 0) / k;
            d = min(d, e) - h * h * k * 0.25;
        }
        if (this.noise) d += this.noise * (Math.sin(x * 23 + y * 9) * Math.sin(y * 21 - z * 7) * Math.sin(z * 25 + x * 6) + 0.5 * Math.sin(x * 47 + 1) * Math.sin(y * 51) * Math.sin(z * 49 + 2));
        if (this.cut) { const e = this.cut.y - y, k = this.cut.k, h = max(k - abs(d - e), 0) / k; d = max(d, e) + h * h * k * 0.25; }
        return d;
    }
    grad(x, y, z, e = 0.004) {
        const p = this.d(x + e, y - e, z - e), q = this.d(x - e, y - e, z + e), r = this.d(x - e, y + e, z - e), s = this.d(x + e, y + e, z + e), a = p - q - r + s, b = -p - q + r + s, c = -p + q - r + s, l = Math.hypot(a, b, c) || 1;
        return [a / l, b / l, c / l];
    }
    /* o 에서 dir 쪽으로 쏘아 처음 닿는 겉면 */
    ray(o, dir) {
        let t = 0;
        for (let i = 0; i < 70; i++) { const d = this.d(o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t); if (d < 0.0006) break; t += d * 0.8; if (t > 3) return null; }
        return [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t];
    }
    front(x, y) { return this.ray([x, y, 1.2], [0, 0, -1]) || [x, y, 0]; }

    /* 점마다 뼈 4개까지의 비율. s: 관절이 휘는 폭 */
    weigh(x, y, z) {
        const w = this.w || (this.w = new Float32Array(64)), n = this.bones.length, s = this.soft || 0.028;
        w.fill(0, 0, n);
        let m = 1e3;
        const D = this.dd || (this.dd = []);
        this.prims.forEach((p, i) => { D[i] = this.prim(p, x, y, z); m = min(m, D[i]); });
        this.prims.forEach((p, i) => { const e = (D[i] - m) / s; if (e < 7) w[p.j] = max(w[p.j], exp(-e)); });
        const ids = [0, 0, 0, 0], ws = [0, 0, 0, 0];
        for (let j = 0; j < 4; j++) { let b = 0; for (let i = 1; i < n; i++) if (w[i] > w[b]) b = i; ids[j] = b; ws[j] = w[b]; w[b] = 0; }
        const sum = ws[0] + ws[1] + ws[2] + ws[3];
        return [ids, ws.map(v => v / sum)];
    }

    /* 녹여 붙인 덩어리들을 그물로 뽑는다 */
    skin(into = 'solid') {
        const c = CELL[this.lod], pad = c * 3, lo = [1e3, 1e3, 1e3], hi = [-1e3, -1e3, -1e3];
        this.prims.forEach(p => { for (let i = 0; i < 3; i++) { lo[i] = min(lo[i], p.c[i] - p.R - pad); hi[i] = max(hi[i], p.c[i] + p.R + pad); } });
        const B = 4, n = lo.map((v, i) => Math.ceil((hi[i] - v) / c / B) * B + 1), [nx, ny, nz] = n, sy = nx, sz = nx * ny, V = new Float32Array(nx * ny * nz).fill(1);
        // 겉면에서 먼 칸 묶음은 건너뛴다
        const far = c * B * 1.9;
        for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
            const m = this.d(lo[0] + (i + B / 2) * c, lo[1] + (j + B / 2) * c, lo[2] + (k + B / 2) * c);
            if (m > far) continue;
            const deep = m < -far;
            for (let r = 0; r <= B; r++) for (let q = 0; q <= B; q++) for (let p = 0; p <= B; p++) { const o = i + p + (j + q) * sy + (k + r) * sz; if (V[o] !== 1) continue; V[o] = deep ? -1 : this.d(lo[0] + (i + p) * c, lo[1] + (j + q) * c, lo[2] + (k + r) * c); }
        }
        const id = new Int32Array(nx * ny * nz).fill(-1), P = this.parts[into], base = P.n;
        const corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
        for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
            const o = i + j * sy + k * sz;
            let neg = 0;
            for (let q = 0; q < 8; q++) if (V[o + corner[q]] < 0) neg++;
            if (!neg || neg === 8) continue;
            let x = 0, y = 0, z = 0, m = 0;
            for (const [a, b] of edges) {
                const va = V[o + corner[a]], vb = V[o + corner[b]];
                if (va < 0 === vb < 0) continue;
                const t = va / (va - vb);
                x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++;
            }
            x = lo[0] + (i + x / m) * c; y = lo[1] + (j + y / m) * c; z = lo[2] + (k + z / m) * c;
            let g = this.grad(x, y, z);
            for (let r = 0; r < 2; r++) { const d = clamp(this.d(x, y, z), -c, c) * 0.9; x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
            g = this.grad(x, y, z);
            const [bi, bw] = this.weigh(x, y, z);
            id[o] = P.point(x, y, z, g, bi, bw);
        }
        const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) P.idx.push(a, d, b, a, e, d); else P.idx.push(a, b, d, a, d, e); };
        for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
            const o = i + j * sy + k * sz, v = V[o] < 0;
            if (v !== V[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !v);
            if (v !== V[o + sy] < 0) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], !v);
            if (v !== V[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], !v);
        }
        P.tint.push({ from: base, to: P.n, body: this.prims.slice(), paints: this.paints.slice() });
    }
    /* 겉면 색칠: 타원 안쪽을 key 색으로. soft: 번지는 폭, a: 진하기 */
    dab(key, c, r, soft = 0.1, a = 1, test) { this.paints.push({ key, c, r, soft, a, test }); }

    /* ── 겉면에 얹는 부품 ── */
    /* 정면에서 비춘 모양 그대로 표면에 붙는 스티커. shape(각도) → [x, y] 바깥 테두리 */
    decal(bone, key, x, y, shape, { lift = 0.008, dome = 0, key2, tilt = 0, dir = [0, 0, -1], from, part = 'solid', skin = false } = {}) {
        const P = this.parts[part], n = this.seg, R = this.lod === 2 ? 2 : 4, base = P.n, b = this.at[bone], C = Math.cos(tilt), S = Math.sin(tilt);
        const right = dir[2] < 0 ? [1, 0, 0] : [dir[2] > 0 ? -1 : 0, 0, dir[0] < 0 ? -1 : dir[0] > 0 ? 1 : 0];
        const put = (u, v, f) => {
            const X = u * C - v * S, Y = u * S + v * C, o = from ? [from[0] + right[0] * X, from[1] + Y, from[2] + right[2] * X] : [x + X, y + Y, 1.2];
            const p = this.ray(o, dir) || [o[0] + dir[0] * 1.2, o[1], o[2] + dir[2] * 1.2], g = this.grad(...p, 0.026), h = (f > 0.99 ? 0.001 : lift) + dome * sqrt(max(0, 1 - f * f));
            const w = skin ? this.weigh(...p) : [[b, 0, 0, 0], [1, 0, 0, 0]];
            P.point(p[0] + g[0] * h, p[1] + g[1] * h, p[2] + g[2] * h, g, w[0], w[1]);
        };
        put(0, 0, 0);
        for (let r = 1; r <= R; r++) for (let i = 0; i < n; i++) { const [u, v] = shape(i / n * PI * 2), f = r === R ? 1 : r / R * 0.97 + (r === R - 1 ? 0.18 * (1 - 0.97 * (R - 1) / R) * 4 : 0); put(u * min(f, 0.985) + (r === R ? u * 0.015 : 0), v * min(f, 0.985) + (r === R ? v * 0.015 : 0), r === R ? 1 : min(f, 0.985)); }
        for (let i = 0; i < n; i++) P.idx.push(base, base + 1 + i, base + 1 + (i + 1) % n);
        for (let r = 0; r < R - 1; r++) for (let i = 0; i < n; i++) { const a = base + 1 + r * n + i, d = base + 1 + r * n + (i + 1) % n; P.idx.push(a, a + n, d + n, a, d + n, d); }
        P.tint.push({ from: base, to: P.n, key, key2 });
    }
    /* 점들을 잇는 둥근 줄. pts: [x,y,z][], r: 굵기(숫자 또는 t→굵기) */
    tube(bone, key, pts, r, { part = 'solid', skin = false, loop = false, glide } = {}) {
        const P = this.parts[part], base = P.n, b = this.at[bone], m = [8, 6, 4][this.lod], curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), loop, 'centripetal');
        const n = max(pts.length > 2 ? 3 : 1, Math.round((pts.length - 1 + loop) * [4, 2.4, 1.2][this.lod])), F = curve.computeFrenetFrames(n, loop), q = new THREE.Vector3();
        for (let i = 0; i <= n; i++) {
            const t = i / n; curve.getPointAt(t, q);
            const R = typeof r === 'function' ? r(t) : r, N = F.normals[i], K = F.binormals[i], w = skin ? this.weigh(q.x, q.y, q.z) : [[b, 0, 0, 0], [1, 0, 0, 0]];
            for (let j = 0; j < m; j++) { const a = j / m * PI * 2, x = -Math.cos(a) * N.x + Math.sin(a) * K.x, y = -Math.cos(a) * N.y + Math.sin(a) * K.y, z = -Math.cos(a) * N.z + Math.sin(a) * K.z; P.point(q.x + x * R, q.y + y * R, q.z + z * R, [x, y, z], w[0], w[1]); }
        }
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * m + j, c = base + i * m + (j + 1) % m; P.idx.push(a, c + m, c, a, a + m, c + m); }
        P.tint.push({ from: base, to: P.n, key });
    }
    /* 얼굴에 그리는 선: 정면 좌표 [x,y] 들을 표면에 붙여 잇는다 */
    line(bone, key, pts, r, lift = 0.004) { const fine = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'); this.tube(bone, key, fine.getPoints((pts.length - 1) * (this.lod ? 2 : 4)).map(({ x, y }) => { const p = this.front(x, y), g = this.grad(...p, 0.012); return p.map((v, i) => v + g[i] * lift); }), r); }
    /* 몸을 두르는 띠 (목걸이) */
    belt(bone, key, y, r, tilt = 0, lift = 0) {
        const n = 20, pts = [];
        for (let i = 0; i < n; i++) { const a = i / n * PI * 2, x = Math.sin(a), z = Math.cos(a), yy = y + z * tilt; let t = 0.02; while (t < 0.5 && this.d(x * t, yy, z * t) < 0) t += 0.003; pts.push([x * (t + lift), yy, z * (t + lift)]); }
        this.tube(bone, key, pts, r, { loop: true });
    }
    /* three.js 도형을 그대로 붙인다 */
    geo(bone, key, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, part = 'solid') {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
        g.applyMatrix4(m);
        const P = this.parts[part], base = P.n, p = g.attributes.position, q = g.attributes.normal, b = this.at[bone];
        for (let i = 0; i < p.count; i++) P.point(p.getX(i), p.getY(i), p.getZ(i), [q.getX(i), q.getY(i), q.getZ(i)], [b, 0, 0, 0], [1, 0, 0, 0]);
        if (g.index) for (let i = 0; i < g.index.count; i++) P.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) P.idx.push(base + i);
        P.tint.push({ from: base, to: P.n, key });
        g.dispose();
    }
    sphere(bone, key, x, y, z, r, part) { this.geo(bone, key, new THREE.SphereGeometry(1, [16, 10, 6][this.lod], [12, 8, 5][this.lod]), x, y, z, 0, 0, 0, r, part); }
    /* 얇은 막 (날개·잎). pts 테두리, bend: 가운데가 부푸는 정도, w(p): 뼈 비율 */
    sheet(key, pts, bend, w, key2) {
        const P = this.parts.solid, c = [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length), u = pts[0].map((v, i) => v - c[i]), v = pts[Math.floor(pts.length / 3)].map((q, i) => q - c[i]);
        let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...N); N = N.map(q => q / l);
        const n = pts.length;
        [1, -1].forEach(s => {
            const base = P.n, nn = N.map(q => q * s), put = (p, h) => { const [i, k] = w(p); P.point(p[0] + N[0] * (bend * h + s * 0.004 * h), p[1] + N[1] * (bend * h + s * 0.004 * h), p[2] + N[2] * (bend * h + s * 0.004 * h), nn, i, k); };
            put(c, 1); pts.forEach(p => put(p.map((q, i) => (q + c[i]) / 2), 0.75)); pts.forEach(p => put(p, 0));
            for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = base + 1 + i, b = base + 1 + j, T = [[base, a, b], [a, a + n, b + n], [a, b + n, b]]; T.forEach(t => (s > 0 ? P.idx.push(t[0], t[1], t[2]) : P.idx.push(t[0], t[2], t[1]))); }
            P.tint.push({ from: base, to: P.n, key, key2 });
        });
    }

    /* 색 팔레트를 입힌 꼭짓점 색·광택. pal: 이름 → [색, 거칠기, 자체 발광] */
    colors(part, pal) {
        const P = this.parts[part], C = new Float32Array(P.n * 3), F = new Float32Array(P.n * 2), look = {}, o = [0, 0, 0, 0, 0];
        const key = k => look[k] || (look[k] = (() => { const p = pal[k]; if (!p) throw new Error('색 없음 ' + k); const c = new THREE.Color(p[0]); return [c.r, c.g, c.b, p[1] ?? 0.6, p[2] ?? 0]; })());
        const mix = (k, t) => { const q = key(k); for (let i = 0; i < 5; i++) o[i] += (q[i] - o[i]) * t; };
        const put = i => { C[i * 3] = o[0]; C[i * 3 + 1] = o[1]; C[i * 3 + 2] = o[2]; F[i * 2] = o[3]; F[i * 2 + 1] = o[4]; };
        const E = CELL[this.lod] * 0.45;
        P.tint.forEach(t => {
            for (let i = t.from; i < t.to; i++) {
                const x = P.pos[i * 3], y = P.pos[i * 3 + 1], z = P.pos[i * 3 + 2];
                if (!t.body) { o.fill(0); mix(t.key, 1); if (t.key2 && i === t.from) mix(t.key2, 1); put(i); continue; }
                let m = 1e3, sum = 0;
                const D = t.body.map(p => { const d = this.prim(p, x, y, z); m = min(m, d); return d; });
                o.fill(0);
                t.body.forEach((p, j) => { const w = exp(-(D[j] - m) / E); if (w < 0.004) return; sum += w; mix(p.key, w / sum); });
                const ny = P.nor[i * 3 + 1];
                t.paints.forEach(p => {
                    let a;
                    if (p.test) a = p.test(x, y, z, ny);
                    else { const e = Math.hypot((x - p.c[0]) / p.r[0], (y - p.c[1]) / p.r[1], (z - p.c[2]) / p.r[2]); a = clamp((1 + p.soft / 2 - e) / p.soft, 0, 1); a = a * a * (3 - 2 * a); }
                    if (a > 0) mix(p.key, a * p.a);
                });
                put(i);
            }
        });
        return { color: new THREE.BufferAttribute(C, 3), fx: new THREE.BufferAttribute(F, 2) };
    }
    shape(part) { return this.parts[part].geometry(); }
}

class Part {
    constructor() { this.n = 0; this.pos = []; this.nor = []; this.si = []; this.sw = []; this.idx = []; this.tint = []; }
    point(x, y, z, n, i, w) { this.pos.push(x, y, z); this.nor.push(n[0], n[1], n[2]); this.si.push(i[0], i[1], i[2], i[3]); this.sw.push(w[0], w[1], w[2], w[3]); return this.n++; }
    geometry() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
        g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.si, 4));
        g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
        g.setIndex(this.idx);
        this.nor = new Float32Array(this.nor); this.pos = new Float32Array(this.pos);
        return g;
    }
}
/* 회전(라디안)의 역행렬 9칸 */
function inverse(r) { const e = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).transpose().elements; return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]]; }

/* 자주 쓰는 스티커 모양 */
export const oval = (a, b) => t => [Math.cos(t) * a, Math.sin(t) * b];
export const grin = (a, b) => t => { const c = Math.cos(t), s = Math.sin(t); return [c * a * (s > 0 ? 1 : 0.35 + 0.65 * sqrt(max(0, 1 - s * s * 0.5))), s > 0 ? s * b * 0.16 : s * b]; };
export const rrect = (a, b, p = 5) => t => { const c = Math.cos(t), s = Math.sin(t), k = Math.pow(Math.pow(abs(c), p) + Math.pow(abs(s), p), -1 / p); return [c * k * a, s * k * b]; };
