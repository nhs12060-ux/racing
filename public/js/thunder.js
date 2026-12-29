// THUNDER BIKE: 바퀴 없이 떠서 달리는 호버 바이크의 3D 모델과 움직임. 능력치와 가격은 cars.js 의 CARS[18] 에 있다
// ─────────────────────────────────────────────────────────────
// 차체는 앞뒤로 흐르는 모서리 선(rail) 사이를 면으로 이은 것이고, 빛과 문양도 같은 면 위에 얹어 틈이 없다.
// 부품은 종류별로 따로 만들고(아래 ── 제목 참고), 움직이는 것끼리 뼈에 매단 뒤 재질별로 합쳐 그리는 횟수를 줄인다.
// 앞은 +z, 왼쪽은 +x
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

const { PI, sin, cos, min, max, abs, hypot } = Math;
const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const both = f => { f(1); f(-1); };

const POD = { x: 0.92, y: 0.44, z: 0.72 };               // 좌우 반중력 추진 장치
const ENG = { x: 0.74, y: 0.62, z: -1.42, r: 0.4 };      // 후면 엔진
/* 뼈: 0 몸, 1·2 좌우 추진 장치, 3·4 엔진 노즐, 5·6 옆 분사 불꽃 [x, y, z, 부모] */
const BONES = [[0, 0, 0, -1], [0.6, 0.56, 0.7, 0], [-0.6, 0.56, 0.7, 0], [ENG.x, ENG.y, ENG.z - 0.3, 0], [-ENG.x, ENG.y, ENG.z - 0.3, 0], [POD.x + 0.1, POD.y, 0.1, 1], [-POD.x - 0.1, POD.y, 0.1, 2]];

/* 점들의 격자 → 면 */
function grid(rows, flip, loop) {
    const m = rows[0].length, idx = [];
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < (loop ? m : m - 1); k++) { const a = i * m + k, b = i * m + (k + 1) % m, c = a + m, d = b + m; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
}
/* 모서리 선들로 이루어진 곡면. rails[선][자리] = [x, y, z], 위 가운데에서 아래 가운데로. bulge: 면마다 볼록한 정도 */
function skin(rails, bulge) {
    const n = rails[0].length, line = (R, s) => {
        const i = min(n - 2, max(0, Math.floor(s))), t = s - i, [a, b, c, d] = [R[max(0, i - 1)], R[i], R[i + 1], R[min(n - 1, i + 2)]];
        return [0, 1, 2].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t));
    };
    const flat = (p, s, a) => { const A = line(rails[p], s), B = line(rails[p + 1], s); return A.map((v, q) => v + (B[q] - v) * a); };
    /* p: 몇 번째 면, s: 앞 0 → 뒤, a: 위 0 → 아래 1 */
    const at = (p, s, a, side, lift = 0) => {
        const o = flat(p, s, a), s0 = max(0, s - 0.05), s1 = min(n - 1, s + 0.05), u = flat(p, s0, a), v = flat(p, s1, a), l = flat(p, s, 0), r = flat(p, s, 1);
        const d = [0, 1, 2].map(q => v[q] - u[q]), w = [0, 1, 2].map(q => r[q] - l[q]), N = [w[1] * d[2] - w[2] * d[1], w[2] * d[0] - w[0] * d[2], w[0] * d[1] - w[1] * d[0]], q = hypot(...N) || 1;
        const h = lift + bulge[p] * 4 * a * (1 - a);
        return [side * (o[0] + N[0] / q * h), o[1] + N[1] / q * h, o[2] + N[2] / q * h];
    };
    return {
        at, n,
        panel: (p, side, sub = 4, m = 4) => { const c = (n - 1) * sub; return grid(Array.from({ length: c + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, k) => at(p, i / sub, k / m, side))), side < 0); },
        /* 면 위의 띠: [s, a 시작, a 끝] 들 */
        band(p, side, path, lift = 0.012) {
            const rows = [];
            path.forEach((e, i) => { if (!i) { rows.push(e); return; } const f = path[i - 1]; for (let j = 1; j <= 3; j++) rows.push(e.map((v, q) => f[q] + (v - f[q]) * j / 3)); });
            const pts = rows.map(([s, a, b]) => [-0.012, lift, lift, lift, -0.012].map((h, k) => at(p, s, a + (b - a) * [0, 0.04, 0.5, 0.96, 1][k], side, h)));
            return grid(pts, side < 0);
        },
        cap: (i, side) => { const pts = rails.map(R => [side * R[i][0], R[i][1], R[i][2]]), c = [0, (pts[0][1] + pts[pts.length - 1][1]) / 2, pts[0][2]]; return grid([pts, pts.map(() => c)], (side < 0) === (i > 0)); }
    };
}

/* ── 도형: 한 번만 만들어 모든 THUNDER BIKE 가 나눠 쓴다 ── */
let kit = null;
function shapes() {
    if (kit) return kit;
    const lists = { paint: [], silver: [], black: [], glow: [], core: [], glass: [], aura: [] };
    const add = (key, geo, bone = 0) => {
        const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
        Object.keys(g.attributes).forEach(k => { if (k !== 'position' && k !== 'normal' && !(key === 'aura' && k === 'color')) g.deleteAttribute(k); });
        for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
        g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        lists[key].push(g);
    };
    const hull = (key, s, pts, bone) => add(key, new ConvexGeometry(pts.map(p => new THREE.Vector3(p[0] * s, p[1], p[2]))), bone);
    const center = (key, pts) => add(key, new ConvexGeometry(pts.flatMap(([x, y, z]) => [new THREE.Vector3(x, y, z), new THREE.Vector3(-x, y, z)])));
    const bar = (key, r, a, b, bone, seg = 10) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A); add(key, new THREE.CylinderGeometry(r, r, d.length(), seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(...A.add(B).multiplyScalar(0.5).toArray()), bone); };
    /* 돌려 깎은 부품. pr: [축 방향 자리, 반지름] 들 */
    const lathe = (pr, seg = 22) => new THREE.LatheGeometry(pr.map(([h, r]) => new THREE.Vector2(r, h)), seg);
    const Z = -1;

    // ── Main Body · Front Nose: 길고 날카로운 앞머리
    const nose = skin([
        [[0, 0.6, 2.42], [0, 0.78, 1.98], [0, 0.98, 1.45], [0, 1.1, 0.98], [0, 1.1, 0.55], [0, 0.97, 0.12]],
        [[0.1, 0.585, 2.41], [0.21, 0.75, 1.98], [0.3, 0.93, 1.45], [0.34, 1.05, 0.98], [0.3, 1.04, 0.55], [0.2, 0.92, 0.12]],
        [[0.22, 0.555, 2.36], [0.46, 0.66, 1.93], [0.68, 0.8, 1.4], [0.77, 0.88, 0.95], [0.66, 0.88, 0.5], [0.3, 0.84, 0.1]],
        [[0.25, 0.5, 2.33], [0.56, 0.53, 1.88], [0.86, 0.57, 1.36], [0.99, 0.6, 0.86], [0.82, 0.62, 0.36], [0.34, 0.62, 0.06]],
        [[0.17, 0.43, 2.27], [0.42, 0.38, 1.8], [0.66, 0.34, 1.3], [0.74, 0.33, 0.8], [0.6, 0.36, 0.3], [0.3, 0.42, 0.04]],
        [[0, 0.42, 2.27], [0, 0.35, 1.8], [0, 0.3, 1.3], [0, 0.29, 0.8], [0, 0.32, 0.3], [0, 0.4, 0.04]]
    ], [0.012, 0.03, 0.035, 0.015, 0]);
    both(s => {
        ['paint', 'paint', 'silver', 'black', 'black'].forEach((k, p) => add(k, nose.panel(p, s)));
        add('black', nose.cap(0, s)); add('black', nose.cap(nose.n - 1, s));
        add('black', nose.band(0, s, [[1.5, 0, 0.12], [1.9, 0, 0.9], [2.6, 0, 1], [4.4, 0, 1]], 0.01));                    // 앞유리 아래 어두운 판
        add('black', nose.band(1, s, [[1.75, 0, 0.03], [2.3, 0, 0.3], [3.2, 0, 0.34], [4.2, 0, 0.3]], 0.01));
        add('paint', nose.band(2, s, [[2.05, 0, 0.02], [2.4, 0, 1], [3.05, 0, 1], [3.5, 0, 0.02]], 0.013));                 // 문양이 놓이는 파란 화살 판
        add('paint', nose.band(2, s, [[4.0, 0.0, 0.2], [4.5, 0, 0.9], [5, 0, 1]], 0.012));
        // ── Light Strips: 전조등과 옆면 빛줄기
        add('glow', nose.band(3, s, [[0.55, 0.14, 0.2], [0.75, 0.1, 0.46], [1.5, 0.12, 0.5], [1.75, 0.12, 0.2]], 0.016));
        add('glow', nose.band(2, s, [[0.12, 0.25, 0.8], [0.5, 0.45, 0.92], [0.62, 0.7, 0.92]], 0.016));
        add('glow', nose.band(1, s, [[1.9, 0.44, 0.47], [2.1, 0.4, 0.58], [2.75, 0.44, 0.56], [2.95, 0.46, 0.49]], 0.016));
        add('glow', nose.band(3, s, [[3.7, 0.2, 0.24], [3.85, 0.16, 0.5], [4.4, 0.2, 0.5], [4.6, 0.3, 0.34]], 0.016));
        // 번개 문양: 옆면 좌표(뒤로 갈수록 s 증가)에 그린 다각형을 면에 입힌다
        const B = [[0.56, 0.06], [0.2, 0.56], [0.47, 0.52], [0.36, 0.95], [0.8, 0.4], [0.53, 0.44], [0.76, 0.06]], sh = new THREE.ShapeGeometry(new THREE.Shape(B.map(([x, y]) => new THREE.Vector2(x, y)))), P = sh.attributes.position;
        const I = [...sh.index.array], area = (B[1][0] - B[0][0]) * (B[2][1] - B[0][1]);
        for (let i = 0; i < P.count; i++) P.setXYZ(i, ...nose.at(2, 2.35 + (s > 0 ? P.getX(i) : 1 - P.getX(i)) * 0.78, P.getY(i), s, 0.026));
        const V = i => new THREE.Vector3().fromBufferAttribute(P, i), out = V(I[1]).sub(V(I[0])).cross(V(I[2]).sub(V(I[0]))).x * s > 0;
        if (!out) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
        sh.setIndex(I); sh.computeVertexNormals(); add('silver', sh);
    });
    add('glow', new ConvexGeometry([[0.1, 0.565, 2.43], [-0.1, 0.565, 2.43], [0.16, 0.52, 2.37], [-0.16, 0.52, 2.37], [0, 0.5, 2.42], [0.09, 0.55, 2.3], [-0.09, 0.55, 2.3]].map(p => new THREE.Vector3(...p))));

    // 앞유리: 뒤로 길게 누운 짙은 유리
    add('glass', grid(Array.from({ length: 13 }, (_, i) => {
        const t = i / 12, z = 1.7 - 1.0 * t, w = 0.08 + 0.26 * Math.pow(sin(PI * min(0.72, 0.12 + t * 0.66)), 0.9) - 0.1 * smooth(0.7, 1, t), y = 0.88 + 0.56 * Math.pow(t, 0.85), low = 0.88 + 0.17 * min(1, t * 1.6) + 0.17 * smooth(0.55, 1, t);
        return Array.from({ length: 15 }, (_, k) => { const a = PI * k / 14; return [cos(a) * w, low + (y - low) * Math.pow(sin(a), 0.75), z - (1 - sin(a)) * 0.1 * t]; });
    }), true));

    // ── Cockpit: 잘록한 허리, 안장, 등받이, 치켜 올라간 꼬리
    const waist = skin([
        [[0, 0.98, 0.3], [0, 0.93, 0.0], [0, 0.88, -0.4], [0, 0.93, -0.75], [0, 1.02, -1.2], [0, 1.08, -1.72]],
        [[0.15, 0.94, 0.3], [0.17, 0.89, 0.0], [0.2, 0.85, -0.4], [0.22, 0.9, -0.75], [0.2, 0.97, -1.2], [0.14, 1.03, -1.72]],
        [[0.24, 0.72, 0.3], [0.2, 0.7, 0.0], [0.21, 0.68, -0.4], [0.3, 0.7, -0.75], [0.34, 0.74, -1.2], [0.24, 0.8, -1.74]],
        [[0.26, 0.4, 0.3], [0.25, 0.38, 0.0], [0.25, 0.37, -0.4], [0.27, 0.38, -0.75], [0.25, 0.42, -1.2], [0.17, 0.5, -1.7]],
        [[0, 0.36, 0.3], [0, 0.34, 0.0], [0, 0.33, -0.4], [0, 0.34, -0.75], [0, 0.38, -1.2], [0, 0.46, -1.7]]
    ], [0.02, 0.02, 0.015, 0]);
    both(s => {
        for (let p = 0; p < 4; p++) add('black', waist.panel(p, s, 3, 2));
        add('black', waist.cap(waist.n - 1, s));
        add('glow', waist.band(2, s, [[1.3, 0.3, 0.32], [1.45, 0.26, 0.5], [2.3, 0.26, 0.46], [2.5, 0.38, 0.4]]));
    });
    const tail = skin([
        [[0, 1.3, -0.84], [0, 1.27, -1.15], [0, 1.28, -1.6], [0, 1.36, -2.12]],
        [[0.13, 1.25, -0.82], [0.15, 1.22, -1.15], [0.13, 1.24, -1.6], [0.07, 1.34, -2.13]],
        [[0.3, 1.0, -0.72], [0.34, 1.02, -1.12], [0.31, 1.1, -1.6], [0.17, 1.29, -2.2]],
        [[0.26, 0.84, -0.68], [0.3, 0.88, -1.12], [0.24, 1.0, -1.6], [0.12, 1.24, -2.1]],
        [[0, 0.84, -0.68], [0, 0.88, -1.12], [0, 1.0, -1.6], [0, 1.24, -2.1]]
    ], [0.012, 0.02, 0.01, 0]);
    both(s => {
        ['paint', 'silver', 'black', 'black'].forEach((k, p) => add(k, tail.panel(p, s, 5, 2)));
        add('black', tail.cap(0, s)); add('black', tail.cap(tail.n - 1, s));
        add('paint', tail.band(1, s, [[0, 0, 0.98], [0.5, 0, 0.7], [1.3, 0, 0.12]]));
        add('glow', tail.band(1, s, [[1.55, 0.5, 0.52], [1.75, 0.42, 0.62], [2.7, 0.46, 0.62], [2.9, 0.52, 0.54]], 0.015));
    });
    add('black', new THREE.SphereGeometry(1, 20, 14).scale(0.25, 0.26, 0.2).rotateX(-0.3).translate(0, 1.09, -0.9));          // 등받이
    add('black', new THREE.CapsuleGeometry(0.2, 0.42, 6, 16).rotateX(PI / 2).scale(1.12, 0.36, 1).translate(0, 0.9, -0.42));   // 안장 쿠션

    // ── Handle: 손이 닿는 자리(x 0.37, y 1.09, z 0.24)에 맞춘 손잡이
    both(s => {
        bar('black', 0.04, [0, 1.02, 0.5], [s * 0.2, 1.12, 0.42]); bar('black', 0.034, [s * 0.18, 1.12, 0.43], [s * 0.32, 1.1, 0.29]);
        bar('black', 0.05, [s * 0.29, 1.1, 0.3], [s * 0.52, 1.08, 0.18]); add('silver', new THREE.SphereGeometry(0.056, 10, 8).translate(s * 0.525, 1.08, 0.177));
        // ── Footrests: 발판
        hull('black', s, [[0.16, 0.52, -0.2], [0.47, 0.53, -0.26], [0.47, 0.53, -0.62], [0.16, 0.52, -0.68], [0.16, 0.44, -0.2], [0.44, 0.47, -0.28], [0.44, 0.47, -0.6], [0.16, 0.44, -0.68]]);
        hull('silver', s, [[0.45, 0.5, -0.2], [0.5, 0.56, -0.26], [0.5, 0.56, -0.62], [0.45, 0.5, -0.68], [0.44, 0.45, -0.28], [0.44, 0.45, -0.6]]);
    });

    // ── Side Thrusters: 앞 옆구리에 달린 날개 모양 반중력 장치 (점프하면 펼쳐진다)
    const fin = skin([
        [[0.5, 0.56, 1.72], [0.62, 0.62, 1.3], [0.66, 0.62, 0.8], [0.64, 0.62, 0.3], [0.62, 0.6, -0.1]],
        [[0.62, 0.52, 1.74], [0.94, 0.57, 1.3], [1.12, 0.59, 0.78], [1.17, 0.62, 0.26], [1.14, 0.68, -0.34]],
        [[0.62, 0.45, 1.72], [0.96, 0.4, 1.26], [1.13, 0.38, 0.74], [1.13, 0.42, 0.22], [1.1, 0.6, -0.32]],
        [[0.5, 0.4, 1.64], [0.62, 0.32, 1.22], [0.66, 0.29, 0.74], [0.62, 0.32, 0.26], [0.6, 0.48, -0.08]]
    ], [0.02, 0.02, 0]);
    const finBox = (p, s, k) => add(k, fin.panel(p, s, 4, 2), s > 0 ? 1 : 2);
    both(s => {
        const w = s > 0 ? 1 : 2;
        finBox(0, s, 'black'); finBox(1, s, 'black'); finBox(2, s, 'black');
        add('black', grid([[0, 1].map(j => { const R = fin.at(j ? 2 : 0, 0, j, s); return R; }), [0, 1].map(j => fin.at(j ? 1 : 0, 0, 1, s))], s > 0), w);
        add('black', grid([[fin.at(0, 4, 0, s), fin.at(2, 4, 1, s)], [fin.at(0, 4, 1, s), fin.at(1, 4, 1, s)]], s < 0), w);
        add('paint', fin.band(0, s, [[0.5, 0.6, 0.98], [1.4, 0.4, 0.98], [2.6, 0.42, 0.98], [3.4, 0.6, 0.98], [3.95, 0.86, 0.98]]), w);
        add('glow', fin.band(1, s, [[0.75, 0.42, 0.5], [1.0, 0.16, 0.86], [2.5, 0.16, 0.84], [2.95, 0.16, 0.3]], 0.016), w);
        add('black', lathe([[0, 0.02], [-0.05, 0.26], [-0.03, 0.29], [0.06, 0.27]], 24).translate(s * 0.84, 0.33, 0.72), w);
        add('glow', new THREE.TorusGeometry(0.21, 0.035, 6, 24).rotateX(PI / 2).translate(s * 0.84, 0.285, 0.72), w);
        add('core', new THREE.SphereGeometry(0.1, 14, 8).scale(1, 0.4, 1).translate(s * 0.84, 0.29, 0.72), w);
    });

    // ── Rear Engines: 허리에서 뻗은 팔 끝의 추진 엔진 2개
    both(s => {
        const { x, y, z, r } = ENG, n = s > 0 ? 3 : 4, X = s * x, side = g => g.rotateZ(-s * PI / 2).translate(X, y, z), back = (g, dz = 0) => g.rotateX(-PI / 2).translate(X, y, z + dz);
        hull('black', s, [[0.2, 0.86, -0.72], [0.24, 0.52, -0.62], [0.62, 0.8, -1.1], [0.62, 0.52, -1.06], [0.2, 0.86, -1.5], [0.2, 0.5, -1.5], [0.62, 0.8, -1.6], [0.62, 0.48, -1.6]]);
        add('black', side(lathe([[-0.2, 0.02], [-0.2, r * 0.8], [-0.13, r * 0.98], [0.1, r], [0.19, r * 0.94], [0.22, r * 0.84], [0.17, r * 0.8], [0.15, 0.02]])));
        add('glow', side(new THREE.TorusGeometry(r * 0.66, 0.036, 6, 28).rotateX(PI / 2).translate(0, 0.175, 0)));
        add('silver', side(lathe([[0.14, r * 0.5], [0.2, r * 0.47], [0.2, r * 0.34], [0.14, r * 0.32]], 24)));
        add('core', side(new THREE.SphereGeometry(r * 0.24, 16, 10).scale(1, 0.55, 1).translate(0, 0.17, 0)));
        // 뒤쪽 노즐 (부스터 때 넓어진다)
        add('black', back(lathe([[0.2, 0.15], [0.33, 0.17], [0.36, 0.27], [0.42, 0.31], [0.58, 0.33], [0.64, 0.31], [0.62, 0.262], [0.46, 0.21], [0.44, 0.02]])), n);
        add('glow', back(new THREE.TorusGeometry(0.28, 0.028, 6, 26).rotateX(PI / 2), -0.625), n);
        add('glow', back(new THREE.TorusGeometry(0.17, 0.022, 6, 22).rotateX(PI / 2), -0.49), n);
        add('core', back(new THREE.SphereGeometry(0.1, 14, 10), -0.47), n);
        // 엔진 덮개: 앞에서 위를 돌아 뒤로 흐르는 껍질. 앞은 은색, 뒤는 파랑
        const shell = (key, a0, a1, w0, w1, lift, r0 = 0.045, end = 0) => add(key, grid(Array.from({ length: 19 }, (_, i) => {
            const t = i / 18, a = a0 + (a1 - a0) * t, out = r + r0 + lift + end * t * t, inn = r + 0.012, w = w0 + (w1 - w0) * t, c = -cos(a), h = sin(a), th = i === 0 || i === 18 ? 0.35 : 1;
            return [[-w, inn], [-w, inn + (out - inn) * th * 0.7], [-w * 0.72, inn + (out - inn) * th], [w * 0.72, inn + (out - inn) * th], [w, inn + (out - inn) * th * 0.7], [w, inn]].map(([u, q]) => [X + s * (u + 0.01), y + h * q, z - c * q]);
        }), s > 0, true));
        shell('silver', -0.15, 1.5, 0.2, 0.245, 0.03, 0.045);
        shell('paint', 1.32, 2.62, 0.225, 0.265, 0.075, 0.045, 0.2);
        shell('glow', 1.8, 2.45, 0.03, 0.05, 0.125, 0.045, 0.19);
        hull('silver', s, [[0.3, 0.92, -0.62], [0.36, 0.74, -0.56], [0.62, 0.98, -1.05], [0.74, 0.9, -1.0], [0.72, 0.76, -0.94], [0.34, 0.98, -1.05], [0.5, 1.02, -1.35]]);
        hull('paint', s, [[0.34, 0.74, -0.52], [0.4, 0.66, -0.56], [0.7, 0.76, -0.95], [0.68, 0.62, -0.96], [0.36, 0.6, -0.62], [0.5, 0.7, -1.05]]);
    });

    // ── Energy Core: 꼬리 가운데와 배 밑에서 빛나는 심장
    center('black', [[0.2, 1.02, -1.7], [0.24, 0.92, -1.78], [0.15, 0.46, -1.78], [0.2, 0.5, -1.62], [0.24, 0.95, -1.62]]);
    center('core', [[0.13, 0.94, -1.79], [0.155, 0.87, -1.795], [0.08, 0.55, -1.795], [0.13, 0.9, -1.75], [0.07, 0.56, -1.75]]);
    add('black', lathe([[0.06, 0.24], [-0.02, 0.27], [-0.05, 0.24], [-0.02, 0.02]], 24).translate(0, 0.31, -0.35));
    add('glow', new THREE.TorusGeometry(0.17, 0.03, 6, 24).rotateX(PI / 2).translate(0, 0.275, -0.35)); add('core', new THREE.SphereGeometry(0.09, 14, 8).scale(1, 0.4, 1).translate(0, 0.28, -0.35));

    // 번지는 빛: 가장자리로 갈수록 사라지는 원판과 옆 분사 불꽃. 한 덩어리로 그린다
    const fade = (g, f) => { const P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) { const v = f(P.getX(i), P.getY(i), P.getZ(i)); c.push(v, v, v); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
    const disc = (R, x, y, z, bone, k = 0.8) => add('aura', fade(new THREE.RingGeometry(0.001, R, 24, 4).rotateX(-PI / 2), (a, _, c) => k * (1 - min(1, hypot(a, c) / R)) ** 1.5).translate(x, y, z), bone);
    both(s => {
        const w = s > 0 ? 1 : 2, h = 1.1;
        disc(0.55, s * 0.84, 0.2, 0.72, w); disc(0.5, s * ENG.x, 0.16, ENG.z, 0);
        const jet = fade(new THREE.ConeGeometry(0.17, h, 14, 5, true).translate(0, h / 2, 0), (_, y) => 0.95 * (1 - y / h) ** 1.2).rotateX(-PI / 2).rotateX(-0.12).rotateY(-s * 0.55);
        add('aura', jet.translate(s * (POD.x + 0.1), POD.y, 0.1), w + 4);
    });
    disc(0.42, 0, 0.18, -0.35, 0, 0.6);

    kit = {};
    Object.entries(lists).forEach(([k, l]) => { kit[k] = mergeGeometries(l); l.forEach(g => g.dispose()); kit[k].userData.shared = true; });
    return kit;
}

/* ── 탑승자: 손과 발은 제자리에 두고 윗몸과 머리만 움직이게 뼈 2개를 넣는다 ── */
const HIP = [0, 0.05, 0.05], bent = new WeakMap();
function bendable(geo) {
    if (bent.has(geo)) return bent.get(geo);
    const g = geo.clone(), P = g.attributes.position, si = new Uint16Array(P.count * 4), sw = new Float32Array(P.count * 4);
    for (let i = 0; i < P.count; i++) {
        const y = P.getY(i), w = max(smooth(0.14, 0.5, y), 1 - smooth(0.5, 0.72, hypot(P.getX(i), y - 0.7, P.getZ(i) - 0.55)));
        si[i * 4 + 1] = 1; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.userData.shared = true;
    bent.set(geo, g);
    return g;
}
function mount(rider) {
    const base = new THREE.Bone(), top = new THREE.Bone();
    base.add(top); top.position.set(...HIP); base.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton([base, top]), still = new THREE.Matrix4();
    [...rider.children].forEach(o => { const m = new THREE.SkinnedMesh(bendable(o.geometry), o.material); m.castShadow = o.castShadow; m.frustumCulled = false; m.bind(skeleton, still); rider.remove(o); rider.add(m); });
    rider.add(base);
    return top;
}

const DIM = new THREE.Color(0x12b4e0), CYAN = new THREE.Color(0x35ecff), HOT = new THREE.Color(0xa8fbff);
/* cars.js 의 MODELS 가 부른다. T: { std, mat, sit } 함께 쓰는 재질과 자리 */
export function buildThunder(b, paint, tail, T) {
    const K = shapes();
    if (paint.userData.plain) { paint.metalness = 0.5; paint.roughness = 0.24; paint.envMapIntensity = 1.15; }            // 유광 메탈릭
    const own = { glow: new THREE.MeshBasicMaterial({ color: CYAN }), core: new THREE.MeshBasicMaterial({ color: HOT }), aura: new THREE.MeshBasicMaterial({ color: 0x1fd2ff, vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }) };     // 밝기가 차마다 달라 따로 둔다
    const mats = {
        paint, silver: T.std('thunderSilver', 0xe3e8f2, 0.35, 0.28), black: T.std('thunderBlack', 0x171b27, 0.62, 0.36, { side: THREE.DoubleSide }),
        glass: T.std('thunderGlass', 0x0c1430, 0.7, 0.08, { side: THREE.DoubleSide, envMapIntensity: 1.5 }), ...own
    };
    b.box(tail, 0.26, 0.045, 0.05, 0, 1.17, -2.05);                                        // 브레이크등
    b.seat = T.sit(0, 1.0, -0.42, 0.78, 'bike');
    return {
        bike: true, hover: true, bank: true, wheels: [[POD.x, 0.7, 0.4, 0.2], [POD.x + 0.1, 0.1, 0.4, 0.2]], style: 'neon', fire: 0x1fb6ff, shadow: [3.6, 6],
        flame: [[ENG.x, ENG.y, ENG.z - 0.62], [-ENG.x, ENG.y, ENG.z - 0.62]],
        rig(chassis, rider) {
            const root = new THREE.Group(), bones = BONES.map(() => new THREE.Bone());
            BONES.forEach(([x, y, z, p], i) => { const q = p < 0 ? [0, 0, 0] : BONES[p]; bones[i].position.set(x - q[0], y - q[1], z - q[2]); (p < 0 ? root : bones[p]).add(bones[i]); });
            root.updateMatrixWorld(true);
            const skeleton = new THREE.Skeleton(bones), still = new THREE.Matrix4();
            Object.entries(mats).forEach(([k, m]) => { const o = new THREE.SkinnedMesh(K[k], m); o.name = k; o.bind(skeleton, still); o.castShadow = !own[k]; o.frustumCulled = false; root.add(o); });
            chassis.add(root);
            return motion(chassis, bones, own, rider && mount(rider));
        }
    };
}

/* 움직임: 값은 모두 서서히 따라가 동작끼리 이어진다. 매 프레임 새 객체를 만들지 않는다 */
function motion(chassis, B, own, top) {
    let t = Math.random() * 9, run = 0, turn = 0, glide = 0, boost = 0, drift = 0, bob = 0, bobV = 0, was = false;
    return (dt, o, u) => {
        const k = r => 1 - Math.exp(-dt * r), air = !!o.air;
        t += dt;
        run += (min(1, abs(o.speed) / 65) - run) * k(4);
        turn += (max(-1, min(1, u.roll / 0.4)) - turn) * k(9);
        glide += ((air ? 1 : 0) - glide) * k(air ? 5 : 7);
        boost += ((o.boost ? 1 : 0) - boost) * k(o.boost ? 12 : 5);
        drift += ((o.drift && !air ? 1 : 0) - drift) * k(o.drift ? 8 : 5);
        if (was && !air) bobV -= 3.2 * glide;                 // 착지: 살짝 눌렸다가 원래 높이로
        was = air;
        const h = min(dt, 0.04); bobV += (-90 * bob - 12 * bobV) * h; bob = max(-0.14, min(0.14, bob + bobV * h));
        const idle = 1 - run, breath = 0.5 + 0.5 * sin(t * 2.2);

        // 회전하면 도는 쪽으로, 드리프트하면 그 반대쪽(바깥)으로 기운다
        const roll = u.roll * (0.85 - 1.45 * drift) * (1 - 0.6 * glide) + sin(t * 1.3) * 0.015 * idle + sin(t * 2.7) * 0.03 * glide;
        chassis.rotation.z = roll;
        chassis.rotation.x = u.pitch - 0.035 * boost - 0.05 * glide;
        chassis.position.y = 0.06 + sin(t * 2.1) * (0.06 * idle + 0.018) + bob + abs(sin(roll)) * 0.95 + 0.06 * glide;

        for (let i = 0; i < 2; i++) {
            const s = i ? -1 : 1, pod = B[1 + i], nozzle = B[3 + i], j = B[5 + i];
            pod.rotation.z = s * (0.3 * glide + sin(t * 3.1 + i) * 0.03 * glide - 0.05 * boost) - turn * 0.09;          // 공중에서 날개처럼 펼친다
            pod.rotation.y = s * (-0.16 * glide + 0.06 * boost);
            pod.position.x = s * (BONES[1][0] + 0.12 * glide);
            const open = 1 + boost * (0.2 + sin(t * 47 + i) * 0.025); nozzle.scale.set(open, open, 1 + boost * 0.4);
            const on = drift * (0.8 + 0.2 * sin(t * 53 + i * 2)) * (0.5 + run * 0.7); j.scale.setScalar(max(0.001, on));
            const f = u.flames[i]; if (f && f.visible) f.scale.multiplyScalar(0.75 + 0.55 * run);                        // 빠를수록 불꽃이 길다
        }
        // 빛: 대기 때는 숨 쉬듯, 달릴수록 · 부스터 때 더 밝게
        const lit = min(1, 0.25 + 0.3 * breath * idle + 0.6 * run + 0.5 * boost);
        own.glow.color.lerpColors(DIM, CYAN, lit).lerp(HOT, 0.55 * boost);
        own.core.color.lerpColors(CYAN, HOT, min(1, lit + 0.2));
        own.aura.opacity = 0.34 + 0.16 * breath * idle + 0.4 * run + 0.25 * boost + sin(t * 31) * 0.05 * run;

        if (top) {                                              // 도는 쪽으로 몸을 싣고, 부스터 때 숙이고, 공중에서 든다
            const e = k(8);
            top.rotation.z += (turn * (0.16 - 0.06 * drift) - top.rotation.z) * e;
            top.rotation.y += (-turn * 0.1 - top.rotation.y) * e;
            top.rotation.x += (0.1 * boost + 0.03 * run - 0.13 * glide - bob * 0.9 + sin(t * 2.1 + 0.5) * 0.012 * idle - top.rotation.x) * e;
        }
    };
}
