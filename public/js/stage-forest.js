// 포레스트 트리빌리지: 고대 나무 · 나무 위 마을 · 밧줄 다리 · 뿌리 아치 · 폭포 계곡 · 고목 속 나선 도로
import * as THREE from 'three';
import { P } from './world.js';

const PI = Math.PI, BARK = 0x5c3f28, BARK2 = 0x8d6a45, LEAF = 0x226b30, LEAF2 = 0x9ad95c, WOOD = 0xa87545, PLANK = 0xc7965c;

/* 뒤틀린 나무 기둥: 아래로 갈수록 뿌리처럼 벌어진다 */
function trunk(r, h, flare, seg = 14) {
    const g = new THREE.CylinderGeometry(1, 1, 1, seg, 10, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const v = p.getY(i) + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), k = r * (1 + flare * Math.pow(1 - v, 5) + 0.28 * Math.pow(v, 6)) * (1 - v * 0.22) * (1 + 0.13 * Math.sin(a * 5 + v * 3) + 0.06 * Math.sin(a * 9 - v * 5));
        p.setXYZ(i, Math.cos(a) * k, v * h, Math.sin(a) * k);
    }
    return g;
}
const tubeOf = (pts, r, seg = 10, rad = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, rad);

/* 큰 나무 (높이 약 120): 몸통 + 땅으로 뻗은 뿌리 + 가지 + 여러 겹의 잎 덩어리 */
function bigTree() {
    const t = [P(trunk(8, 88, 1.1), 0, -2, 0, { grad: [0, 88, BARK, BARK2] })], leaf = [];
    for (let k = 0; k < 6; k++) {
        const a = k * 1.05 + 0.3, c = Math.cos(a), s = Math.sin(a);
        t.push(P(tubeOf([[c * 6, 9, s * 6], [c * 13, 4, s * 13], [c * 20, 2.4, s * 20], [c * 28, -2, s * 28]], 1.9), 0, 0, 0, { color: k % 2 ? BARK : 0x6d4d31 }));
        t.push(P(tubeOf([[c * 4, 62 + k * 3, s * 4], [c * 16, 76 + k * 2, s * 16], [c * 27, 90, s * 27]], 1.7, 6), 0, 0, 0, { color: BARK2 }));
        leaf.push(P(new THREE.IcosahedronGeometry(17 + (k % 3) * 3, 1), c * 27, 93 + (k % 2) * 7, s * 27, { grad: [78, 122, LEAF, LEAF2], sy: 0.72 }));
    }
    leaf.push(P(new THREE.IcosahedronGeometry(26, 1), 0, 110, 0, { grad: [80, 134, LEAF, LEAF2], sy: 0.8 }), P(new THREE.IcosahedronGeometry(15, 1), 9, 128, -6, { grad: [100, 140, 0x3f9440, 0xb8ea78], sy: 0.8 }));
    return [t, leaf];
}
/* 나무 위 오두막 (바닥 원판 반지름 9) */
function treeHouse() {
    const w = [P(new THREE.CylinderGeometry(9, 8.2, 0.9, 12), 0, 0, 0, { color: PLANK }), P(new THREE.CylinderGeometry(3.9, 4.2, 6, 8), 0, 3.4, 0, { grad: [0, 7, 0x8a5c34, WOOD] }), P(new THREE.ConeGeometry(6.6, 6.4, 8), 0, 9.4, 0, { grad: [6, 13, 0x3f7a3a, 0x9ccf5c] }), P(new THREE.ConeGeometry(7.1, 1.1, 8), 0, 6.6, 0, { color: 0x6e4524 }), P(new THREE.BoxGeometry(1.8, 3.4, 0.5), 0, 2.2, 4, { color: 0x4a2f18 }), P(new THREE.CylinderGeometry(0.5, 0.5, 3, 6), 2.6, 11.4, -1, { color: 0x8f8778 })], g = [];
    for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; w.push(P(new THREE.CylinderGeometry(0.16, 0.16, 2, 5), Math.cos(a) * 8.5, 1.4, Math.sin(a) * 8.5, { color: 0x7a4f2b })); }
    w.push(P(new THREE.TorusGeometry(8.5, 0.16, 5, 24), 0, 2.4, 0, { color: 0x7a4f2b, rx: PI / 2 }));
    [[2.6, 3], [-2.6, 3], [3.9, -0.6], [-3.9, -0.6]].forEach(([x, z]) => { const a = Math.atan2(x, z); g.push(P(new THREE.BoxGeometry(1.3, 1.5, 0.3), Math.sin(a) * 4.05, 4, Math.cos(a) * 4.05, { ry: a, color: 0xffd98a })); });
    [[5.8, 5.8], [-5.8, 5.8]].forEach(([x, z]) => g.push(P(new THREE.SphereGeometry(0.5, 8, 6), x, 3.2, z, { color: 0xffc45c })));
    return [w, g];
}
/* 땅 위의 작은 집: 돌 기초 + 통나무 벽 + 박공지붕 + 굴뚝 */
function cottage() {
    const roof = new THREE.CylinderGeometry(5.6, 5.6, 12.4, 3, 1); roof.rotateX(-PI / 2);
    const w = [P(new THREE.BoxGeometry(9, 1.6, 10.6), 0, 0.3, 0, { color: 0x8f8778 }), P(new THREE.BoxGeometry(8, 5, 10), 0, 3.4, 0, { grad: [0, 6, 0x9a6b3e, 0xd9b27a] }), P(roof, 0, 8.2, 0, { grad: [5, 13, 0x7d3b22, 0xc9683a], sx: 1.18, sy: 0.86 }), P(new THREE.BoxGeometry(1.6, 6, 1.6), 2.4, 10, -2.6, { color: 0x8f8778 }), P(new THREE.BoxGeometry(2, 3.6, 0.4), 0, 2.8, 5.1, { color: 0x4a2f18 }), P(new THREE.CylinderGeometry(1, 1, 0.4, 10), 0, 4.5, 5.1, { rx: PI / 2, color: 0x4a2f18 })];
    [-1, 1].forEach(s => { for (let k = -2; k <= 2; k++) w.push(P(new THREE.CylinderGeometry(0.32, 0.32, 5.2, 6), s * 4.05, 3.4, k * 2.4, { color: 0x6e4524 })); w.push(P(new THREE.BoxGeometry(2.4, 0.7, 1), s * 2.7, 2, 5.4, { color: 0x6e4524 }), P(new THREE.SphereGeometry(0.75, 6, 5), s * 2.7, 2.7, 5.4, { color: s > 0 ? 0xff7ea0 : 0xffd166, sx: 1.5 })); });
    return [w, [-1, 1].map(s => P(new THREE.BoxGeometry(1.5, 1.5, 0.3), s * 2.7, 3.9, 5.05, { color: 0xffe0a0 }))];
}
const mushroom = () => [P(new THREE.CylinderGeometry(0.42, 0.7, 2.6, 8), 0, 1.2, 0, { color: 0xfff1dc }), P(new THREE.SphereGeometry(1.9, 12, 6, 0, PI * 2, 0, PI / 2), 0, 2.2, 0, { grad: [2.2, 4, 0xb3202c, 0xff5a4a], sy: 0.85 }), ...[[0.9, 3.4, 0.6], [-0.8, 3.5, 0.5], [0.1, 3.4, -1.1], [-0.3, 3.75, 0]].map(([x, y, z]) => P(new THREE.SphereGeometry(0.32, 6, 5), x, y, z, { color: 0xffffff })), P(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 6), 1.8, 0.5, 0.6, { color: 0xfff1dc }), P(new THREE.SphereGeometry(0.8, 8, 5, 0, PI * 2, 0, PI / 2), 1.8, 1, 0.6, { color: 0xf0713c })];
const flowerBed = () => Array.from({ length: 9 }, (_, k) => { const a = k * 2.4, r = 0.4 + k * 0.28, x = Math.cos(a) * r, z = Math.sin(a) * r; return [P(new THREE.CylinderGeometry(0.05, 0.05, 1, 4), x, 0.5, z, { color: 0x3b8f3e }), P(new THREE.OctahedronGeometry(0.36, 0), x, 1.1, z, { color: [0xff8fb0, 0xffe066, 0xffffff, 0xb58cff][k % 4], sy: 0.6 })]; }).flat();
const mossRock = () => [P(new THREE.DodecahedronGeometry(2.4, 0), 0, 0.8, 0, { grad: [0, 3, 0x77706a, 0x6f9f4c], sy: 0.75 }), P(new THREE.DodecahedronGeometry(1.4, 0), 2.4, 0.4, 1, { grad: [0, 1.8, 0x77706a, 0x7fb552] })];

export function forest({ scene, cfg, F, roads, ground, clear, rnd, moving, beam }, kit) {
    const { K, M, mat, glow, glowV, put, add, near, roadY, take, free, spots, tube, apart, portals, falls, mist, waterTex, at } = kit, n = F.length;
    const wood = mat({ flatShading: true }), leaf = mat({ flatShading: true, roughness: 0.95 }), lampM = glowV(), head = f => Math.atan2(f.tx, f.tz);

    /* 계곡물 */
    const river = waterTex(); river.repeat.set(60, 60);
    const water = add(new THREE.CircleGeometry(1500, 40), new THREE.MeshStandardMaterial({ map: river, color: 0x6fc3e8, roughness: 0.15, metalness: 0.25, transparent: true, opacity: 0.92 }), 0, cfg.water, 0); water.rotation.x = -PI / 2;
    moving.push((t, dt) => { river.offset.y = (river.offset.y + dt * 0.12) % 1; });

    /* 고목: 나선 도로가 이 나무의 속을 두 바퀴 돌아 올라간다 */
    const [wx, wz] = at(-84.5, 159), gy = ground(wx, wz) - 4, core = [P(trunk(40, 210, 0.16, 26), 0, 0, 0, { grad: [0, 200, 0x553a24, 0x96724a] })], shell = [], top = [];
    for (let k = 0; k < 9; k++) { const a = k * 0.7; core.push(P(tubeOf([[Math.cos(a) * 38, 130 + k * 4, Math.sin(a) * 38], [Math.cos(a) * 80, 158, Math.sin(a) * 80], [Math.cos(a) * 128, 172, Math.sin(a) * 128]], 6, 8), 0, 0, 0, { color: BARK2 })); }
    for (let k = 0; k < 24; k++) {                                       // 겉껍질: 도로가 드나드는 쪽은 비워 둔다
        const a = k / 24 * PI * 2, R = 132, x = Math.cos(a) * R, z = Math.sin(a) * R;
        if (!clear(wx + x, wz + z, 13)) continue;
        const h = 126 + (k % 3) * 8;
        shell.push(P(trunk(11, h, 0.7, 9), x, ground(wx + x, wz + z) - gy - 5, z, { ry: k, grad: [0, h, 0x553a24, 0x8d6a45] }));
        take(wx + x, wz + z, 14);
    }
    shell.push(P(new THREE.TorusGeometry(130, 9, 8, 40), 0, 128, 0, { rx: PI / 2, color: 0x7a5636 }));
    for (let k = 0; k < 17; k++) { const a = k * 2.39, r = 26 + (k % 5) * 27; top.push(P(new THREE.IcosahedronGeometry(38 + (k % 4) * 7, 1), Math.cos(a) * r, 196 + (k % 3) * 16 - r * 0.16, Math.sin(a) * r, { grad: [150, 256, LEAF, LEAF2], sy: 0.62 })); }
    add(core, wood, wx, gy, wz); add(shell, wood, wx, gy, wz); add(top, leaf, wx, gy, wz); take(wx, wz, 60);
    const shroom = [];                                                   // 속벽을 따라 빛나는 버섯 등불
    for (let k = 0; k < 44; k++) { const a = k * 0.62, y = 34 + k * 2, r = 40.5 * (1 - (y / 210) * 0.2); shroom.push(M(wx + Math.cos(a) * r, gy + y, wz + Math.sin(a) * r, 1.5 + (k % 3) * 0.6)); }
    put([P(new THREE.SphereGeometry(1.5, 9, 6, 0, PI * 2, 0, PI / 2), 0, 0, 0, { color: 0x8affc0 }), P(new THREE.SphereGeometry(1.1, 8, 5, 0, PI * 2, 0, PI / 2), 1.2, -1.4, 0.8, { color: 0xffd98a })], lampM, shroom, 700);

    /* 마을의 큰 나무와 나무 위 집, 나무끼리 잇는 밧줄 다리 */
    const [tw, tl] = bigTree(), trees = [], houses = [], tall = spots(34, { r: 27, side: [26, 120], tries: 40, ok: q => { const s = 0.72 + rnd() * 0.4, R = roadY(q.x, q.z, 46 * s); q.k = s; return R.hi < q.y + 60 * s; } });
    tall.forEach(q => trees.push(M(q.x, q.y - 2, q.z, q.k, q.k * (0.92 + rnd() * 0.2), q.k, rnd() * 6)));
    put(tw, wood, trees, 1100); put(tl, leaf, trees, 1100);
    tall.forEach(q => { const m = 1 + Math.floor(rnd() * 3); for (let j = 0; j < m; j++) { const a = q.face + (j - 1) * 2 + rnd(), h = (30 + j * 13) * q.k, r = 14 * q.k; const x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (clear(x, z, 11) || roadY(x, z, 11).hi < q.y + h - 14) houses.push(M(x, q.y + h, z, 0.95 * q.k + 0.1, undefined, undefined, a)); } q.deck = q.y + 32 * q.k; });
    const [hw, hg] = treeHouse(); put(hw, wood, houses, 800); put(hg, lampM, houses, 800);
    const planks = [];
    tall.forEach((a, i) => tall.slice(i + 1).forEach(b => {              // 출렁다리: 길 위를 지날 때는 충분히 높을 때만
        const L = Math.hypot(a.x - b.x, a.z - b.z); if (L > 130 || L < 40) return;
        const N = Math.round(L / 1.8), pt = u => [a.x + (b.x - a.x) * u, a.deck + (b.deck - a.deck) * u - 4 * u * (1 - u) * L * 0.09, a.z + (b.z - a.z) * u];
        for (let k = 0; k <= 10; k++) { const p = pt(k / 10), R = roadY(p[0], p[2], 6); if (R.hi > p[1] - 17 && R.hi > -1e8) return; }
        const ry = Math.atan2(b.x - a.x, b.z - a.z), nx = Math.cos(ry) * 1.9, nz = -Math.sin(ry) * 1.9;
        for (let k = 0; k <= N; k++) { const p = pt(k / N); planks.push(M(p[0], p[1], p[2], 1, 1, 1, ry)); }
        for (let k = 0; k < 10; k++) { const p = pt(k / 10), q = pt((k + 1) / 10); [-1, 1].forEach(s => beam([p[0] + nx * s, p[1] + 2.3, p[2] + nz * s], [q[0] + nx * s, q[1] + 2.3, q[2] + nz * s], 0.12, 0)); }
    }));
    put([P(new THREE.BoxGeometry(4, 0.25, 1.3), 0, 0, 0, { color: PLANK })], wood, planks, 420);

    /* 광장과 오두막 골목 */
    const fork = near(-150, -400, 27), [cw, cg] = cottage(), huts = [...spots(18, { r: 8.5, side: [5, 26], range: [6, fork + 30], tries: 30 }), ...spots(12, { r: 8.5, side: [6, 40], range: [near(-440, 340, 51), n - 6], tries: 30 }), ...spots(8, { r: 8.5, side: [10, 60], tries: 30 })].map(q => M(q.x, q.y - 0.2, q.z, 0.95 + rnd() * 0.35, undefined, undefined, q.face + (rnd() - 0.5) * 0.5));
    put(cw, mat(), huts, 620); put(cg, lampM, huts, 620);

    /* 길 위로 휘어 넘는 뿌리 아치 */
    const arch = (i, s = 1) => { const f = F[i]; if ([-1, 1].some(q => !clear(f.x + f.nx * q * (f.w + 4), f.z + f.nz * q * (f.w + 4), 3))) return; const R = f.w + 4.2, H = 15 * s; [[0, 2.1, 0], [2.6, 1.2, 0.16], [-2.4, 1, -0.2]].forEach(([o, r, tw2]) => { const pts = Array.from({ length: 9 }, (_, k) => { const a = PI * k / 8; return [Math.cos(a) * R * (1 + 0.05 * Math.sin(k * 2 + i)), Math.sin(a) * H - (k % 8 ? 0 : 6), o + Math.cos(a) * tw2 * 20]; }); add([P(tubeOf(pts, r, 22, 7), 0, 0, 0, { color: r > 2 ? 0x6d4d31 : BARK2 })], wood, f.x, f.by, f.z, head(f), 1, true); }); };
    const down0 = near(585, -165, 47), down1 = near(570, 15, 23); for (let i = down0 - 26; i < down1 + 30; i += 17) arch(i);
    [near(-240, -398, 25), near(110, -520, 36), near(-443, 330, 51), near(-60, 443, 36)].forEach(i => arch(i, 1.1));

    /* 지름길 1: 나무 위 마을 다리 — 집 사이를 지나는 목재 다리, 2: 뿌리 밑 지하 터널 */
    const [B1, B2] = roads.slice(1), [a1, b1] = apart(B1), [a2, b2] = apart(B2);
    for (let i = a1 + 6; i < b1 - 4; i += 9) { const f = B1.frames[i], s = (i / 9 | 0) % 2 ? 1 : -1, x = f.x + f.nx * s * 21, z = f.z + f.nz * s * 21; if (clear(x, z, 9.5)) { const h = M(x, f.y - 0.4, z, 1.05, 1.05, 1.05, Math.atan2(-f.nx * s, -f.nz * s)); put(hw, wood, [h], 700); put(hg, lampM, [h], 700); beam([x, ground(x, z) - 2, z], [x, f.y - 0.5, z], 1.5, 0); } }
    for (let i = a1 + 3; i < b1 - 3; i += 6) { const f = B1.frames[i], y = f.y + 11; [-1, 1].forEach(s => { const x = f.x + f.nx * s * (f.w + 1.8), z = f.z + f.nz * s * (f.w + 1.8); add([P(new THREE.CylinderGeometry(0.4, 0.55, 13, 7), 0, 5.5, 0, { color: 0x6e4524 })], wood, x, f.y - 0.5, z); }); beam([f.x + f.nx * (f.w + 1.8), y, f.z + f.nz * (f.w + 1.8)], [f.x - f.nx * (f.w + 1.8), y, f.z - f.nz * (f.w + 1.8)], 0.3, 0); beam([f.x, y, f.z], [f.x, y - 1.2, f.z], 0.08, 0); add(new THREE.SphereGeometry(0.6, 8, 6), glow(0xffd98a), f.x, y - 1.6, f.z); }
    const pa = Math.max(a2 + 8, 0), pb = b2 - 8; tube(B2.frames.slice(pa, pb), { inner: 0x6b4a2c, outer: 0x7a5636, band: 0x8d6a45, thick: 4.5, h: 11.5, wob: 0.08 });
    for (let i = pa + 2; i < pb - 2; i += 5) { const f = B2.frames[i]; [-1, 1].forEach(s => put([P(new THREE.SphereGeometry(0.8, 8, 5, 0, PI * 2, 0, PI / 2), 0, 0, 0, { color: s > 0 ? 0x8affc0 : 0xffd98a })], lampM, [M(f.x + f.nx * s * (f.w + 1), f.y + 3.2, f.z + f.nz * s * (f.w + 1))], 260)); }
    for (let i = pa + 6; i < pb - 6; i += 13) { const f = B2.frames[i]; [-1, 1].forEach(s => { const o = s * (f.w + 5); add([P(tubeOf([[-o * 0.2, 17, 0], [o * 0.7, 15, 2], [o * 1.15, 6, 3], [o * 1.5, -8, 0]], 1.7, 12), 0, 0, 0, { color: BARK })], wood, f.x, f.y, f.z, head(f)); }); }
    portals([-1, 1].flatMap(s => [P(trunk(1.5, 12, 0.6, 9), s * 11.4, -1, 0, { grad: [0, 11, BARK, BARK2] }), P(new THREE.IcosahedronGeometry(2.4, 1), s * 11.4, 12.4, 0, { grad: [10, 15, LEAF, LEAF2] })]).concat([P(tubeOf([[-11.4, 10, 0], [-6, 13, 0.6], [0, 14, 0], [6, 13, -0.6], [11.4, 10, 0]], 1.1, 14), 0, 0, 0, { color: 0x7a5636 })]), wood, [-7, -3.5, 0, 3.5, 7].map((x, k) => P(new THREE.OctahedronGeometry(0.75, 0), x, 11.6 + (k % 4 ? 0.8 : 0), 0, { color: k % 2 ? 0xffd166 : 0x8affc0, sy: 1.4 })), lampM);

    /* 절벽과 폭포 */
    const fl = [], cliffs = [], spray = [];
    const cliff = (x, z, ry, w, h, lv = cfg.water) => {
        [x, z] = at(x, z); if (!clear(x, z, w * 0.42)) return;
        const m = Math.ceil(w / 11); for (let k = 0; k < m; k++) { const o = (k - (m - 1) / 2) * 11, dx = Math.cos(ry) * o, dz = -Math.sin(ry) * o; cliffs.push(M(x + dx - Math.sin(ry) * (6 + (k % 2) * 3), lv - 4, z + dz - Math.cos(ry) * (6 + (k % 2) * 3), 9, h * (0.96 + (k % 3) * 0.05), 10, ry + k)); }
        fl.push(M(x, lv + h - 1, z, w * 0.52, h, 1, ry), M(x + Math.cos(ry) * w * 0.34, lv + h * 0.84, z - Math.sin(ry) * w * 0.34, w * 0.14, h * 0.84, 1, ry)); spray.push([x + Math.sin(ry) * 8, lv + 3, z + Math.cos(ry) * 8, w * 0.8]); take(x, z, w * 0.5);
    };
    cliff(300, 345, PI, 74, 62); cliff(185, 330, PI, 48, 50); cliff(60, 335, PI, 40, 58); cliff(400, -478, 0, 80, 76); cliff(300, -470, 0, 44, 60); cliff(470, 110, -PI / 2, 40, 46); cliff(-270, -500, 0.6, 40, 44); cliff(-560, 60, 1.2, 70, 60); cliff(700, -60, -PI / 2, 60, 64);
    put([P(new THREE.CylinderGeometry(0.78, 1.1, 1, 7, 4), 0, 0.5, 0, { grad: [0.3, 1, 0x6f675c, 0x9a8f7c] }), P(new THREE.CylinderGeometry(0.95, 0.8, 0.05, 8), 0, 1.0, 0, { color: 0x6fb54a })], mat({ flatShading: true }), cliffs, 1100);
    falls(fl, waterTex()); mist(spray, '255,255,255', 0.5);

    /* 작은 것들: 버섯 · 꽃 · 이끼 바위 */
    const small = (c, r, side) => spots(c, { r, side, keep: false }).map(q => M(q.x, q.y - 0.15, q.z, 0.8 + rnd() * 1.1, undefined, undefined, rnd() * 6));
    put(mushroom(), mat(), small(110, 5.2, [5.5, 28]), 330); put(flowerBed(), mat(), small(190, 2.4, [2.8, 22]), 260); put(mossRock(), leaf, small(120, 4, [4.5, 50]), 420);

    /* 나무 사이로 비스듬히 드는 햇빛 */
    const ray = new THREE.CylinderGeometry(3, 13, 120, 12, 1, true); ray.translate(0, 60, 0);
    put(ray, new THREE.MeshBasicMaterial({ color: 0xfff2b8, transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), spots(22, { r: 4, side: [2, 60], keep: false }).map(q => M(q.x, q.y - 4, q.z, 1, 1, 1, 0.6, 0.32)), 600);
}
