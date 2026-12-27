// SKY TEMPLE 의 배경: 흰 돌 관문 · 수정 난간 기둥 · 공중 섬 · 폭포 · 구름 바다 · 분수 광장 · 도착점의 성
// 같은 모양은 모두 인스턴싱으로 한 번에 그리고, scatter 가 구역별로 나눠 먼 것은 끈다(LOD)
import * as THREE from 'three';
import { P, mergeParts, treeParts, canvasTex } from './world.js';
import { scatter, sweep, board } from './structures.js';

const PI = Math.PI, STONE = 0xf6f3ee, SHADE = 0xd3d6e6, GOLD = 0xe2b14c, ROOF = 0x2f6df0;
const stoneMat = (tint = 0x39425f) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, emissive: tint, emissiveIntensity: 0.55 });
const goldMat = (env, color = GOLD, tint = 0x7a4c06) => new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.4, emissive: tint, emissiveIntensity: 0.6, envMap: env });
const crystalMat = (env, color = 0x59c8ff, glow = 0x1787e6) => new THREE.MeshStandardMaterial({ color, emissive: glow, emissiveIntensity: 0.75, roughness: 0.12, metalness: 0.15, flatShading: true, envMap: env });
const C = hex => new THREE.Color(hex);

/* 가운데가 뚫린 반타원 고리 */
function ring(rx, ry, tx, ty, depth) {
    const s = new THREE.Shape(), N = 28;
    for (let k = 0; k <= N; k++) { const a = PI * k / N, x = Math.cos(a) * (rx + tx), y = Math.sin(a) * (ry + ty); if (k) s.lineTo(x, y); else s.moveTo(x, y); }
    for (let k = N; k >= 0; k--) { const a = PI * k / N; s.lineTo(Math.cos(a) * rx, Math.sin(a) * ry); }
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return g;
}
const crystalParts = (x, y, z, s) => [P(new THREE.OctahedronGeometry(1, 0), x, y, z, { color: 0xffffff, sx: s * 0.5, sy: s, sz: s * 0.5 })];

/* 길 위의 돌 관문. opt: {text, sub, colors, wings, spires, big} — 출발·도착·중간 관문이 함께 쓴다. 길 방향이 z축 */
export function templeArch(w, env, opt = {}) {
    const sk = opt.skin, STONE = sk ? sk.stone : 0xf6f3ee, SHADE = sk ? sk.shade : 0xd3d6e6, GOLD = sk ? sk.gold : 0xe2b14c, dim = c => new THREE.Color(c).multiplyScalar(0.3);
    const goldM = () => (sk ? goldMat(env, sk.gold, dim(sk.gold)) : goldMat(env));
    const g = new THREE.Group(), stone = [], gold = [], cry = [], px = w + 3.4, big = opt.big ? 1 : 0, top = 10 + 9.6;
    [-1, 1].forEach(s => {
        stone.push(P(new THREE.BoxGeometry(5.6, 2.6, 5.6), s * px, 0.4, 0, { color: SHADE }), P(new THREE.BoxGeometry(3.9, 9.4, 3.9), s * px, 5.6, 0, { grad: [0, 10, SHADE, STONE] }), P(new THREE.BoxGeometry(5, 1.2, 5), s * px, 10.6, 0, { color: STONE }));
        gold.push(P(new THREE.BoxGeometry(5.9, 0.4, 5.9), s * px, 1.8, 0, { color: GOLD }), P(new THREE.BoxGeometry(5.3, 0.45, 5.3), s * px, 11.4, 0, { color: GOLD }), P(new THREE.BoxGeometry(4.4, 0.4, 4.4), s * px, 9.6, 0, { color: GOLD }));
        cry.push(...crystalParts(s * px, 5.8, 2.1, 1.9), ...crystalParts(s * px, 5.8, -2.1, 1.9));
        if (opt.spires) {
            const tx = s * (px + 5.6);
            stone.push(P(new THREE.CylinderGeometry(2.3, 2.7, 20, 10), tx, 9, 0, { grad: [0, 19, SHADE, STONE] }), P(new THREE.ConeGeometry(3.1, 8.5, 10), tx, 23.4, 0, { grad: sk ? [19, 28, sk.glow, sk.crystal] : [19, 28, 0x1f4fd0, 0x6fb0ff] }));
            gold.push(P(new THREE.CylinderGeometry(3, 3, 0.7, 10), tx, 19, 0, { color: GOLD }), P(new THREE.CylinderGeometry(2.6, 2.6, 0.5, 10), tx, 11.5, 0, { color: GOLD }), P(new THREE.SphereGeometry(0.5, 8, 6), tx, 28, 0, { color: GOLD }));
        }
        if (opt.wings) for (let k = 0; k < 7; k++) {                       // 날개: 깃털이 부채꼴로 겹친다
            const a = 0.32 + k * 0.175, l = 13.5 - Math.abs(k - 2.4) * 1.5, r = l * 0.5;
            stone.push(P(new THREE.SphereGeometry(1, 10, 8), s * (px + 0.6 + Math.cos(a) * r), 11.2 + Math.sin(a) * r + k * 0.35, 0.4 - k * 0.22, { sx: r, sy: 1.15 - k * 0.05, sz: 0.5, rz: s * a, color: k % 2 ? STONE : 0xe6ebfa }));
        }
    });
    stone.push(P(ring(w + 1.5, 7, 3.6, 3, 3.4), 0, 10.8, 0, { color: STONE }));
    gold.push(P(ring(w + 1.2, 6.7, 0.8, 0.8, 3.9), 0, 10.8, 0, { color: GOLD }), P(ring(w + 4.6, 9.5, 0.7, 0.7, 3.9), 0, 10.8, 0, { color: GOLD }), P(new THREE.CylinderGeometry(2.4, 1.3, 1.6, 8), 0, top + 1.6, 0, { color: GOLD }));
    [-1, 1].forEach(s => gold.push(P(new THREE.ConeGeometry(0.6, 5.4, 6), s * 2.1, top + 4.2, 0, { color: GOLD, rz: -s * 0.35 })));
    cry.push(...crystalParts(0, top + 5.4 + big * 1.6, 0, 4.2 + big * 2.2));
    const body = new THREE.Mesh(mergeParts(stone), sk ? stoneMat(dim(sk.shade)) : stoneMat());
    body.castShadow = true;
    g.add(body, new THREE.Mesh(mergeParts(gold), goldM()), new THREE.Mesh(mergeParts(cry), sk ? crystalMat(env, sk.crystal, sk.glow) : crystalMat(env)));
    if (opt.text) {
        const map = board(opt.text, opt.colors, '#ffffff', null, 512, 128), face = new THREE.MeshBasicMaterial({ map }), side = goldM();
        const sign = new THREE.Mesh(new THREE.BoxGeometry(17, 4.25, 1), [side, side, side, side, face, face]);
        sign.position.y = 13.4; g.add(sign);
        const flag = new THREE.MeshStandardMaterial({ map: flagTex(opt.colors[0]), side: THREE.DoubleSide, roughness: 0.8 });      // 양옆에 늘어뜨린 깃발
        [-1, 1].forEach(s => { const f = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 8.5), flag); f.position.set(s * (px + (opt.spires ? 5.6 : 6.4)), 7, opt.spires ? 2.9 : 0); g.add(f); const b = f.clone(); b.position.z = -f.position.z - 0.02; b.rotation.y = PI; g.add(b); });
    }
    return g;
}
function flagTex(color) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 160;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = color; g.fillRect(0, 0, 64, 160); g.strokeStyle = '#f3cf74'; g.lineWidth = 6; g.strokeRect(3, 3, 58, 154);
    g.fillStyle = '#d9f3ff'; g.beginPath(); g.moveTo(32, 42); g.lineTo(48, 80); g.lineTo(32, 118); g.lineTo(16, 80); g.fill();
    return canvasTex(c);
}

/* 공중 섬: 풀밭 윗면, 아래로 갈수록 뾰족해지는 바위. 반지름 1, 윗면 높이 0 */
export function islandGeo(rnd, tint) {
    const rows = [[0, 0, 0x7cc858], [0.62, 0.01, 0x6fbe50], [1, -0.02, 0x5bab47], [1.02, -0.1, 0x4b9440], [0.92, -0.15, 0xa9afcf], [0.9, -0.42, 0x959cc2], [0.66, -0.7, 0x7f87b0], [0.46, -1.12, 0x6c749f], [0.18, -1.5, 0x5a628e], [0, -1.78, 0x505884]], N = 20;
    if (tint) rows.forEach((r, j) => { r[2] = tint[Math.min(tint.length - 1, Math.floor(j / 3))]; });
    const wob = Array.from({ length: N }, () => 0.86 + rnd() * 0.2), V = rows.map(([r, y], j) => Array.from({ length: N }, (_, i) => { const a = i / N * PI * 2, k = r * wob[i] * (j > 4 ? 0.8 + rnd() * 0.36 : 1); return [Math.cos(a) * k, y - (j > 4 && r ? rnd() * 0.16 : 0), Math.sin(a) * k]; }));
    const pos = [], col = [];
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < N; i++) {
        const q = (i + 1) % N, a = V[j][i], b = V[j][q], d = V[j + 1][i], e = V[j + 1][q], ca = C(rows[j][2]), cb = C(rows[j + 1][2]), s = 0.9 + rnd() * 0.18;
        [[a, ca], [b, ca], [d, cb], [b, ca], [e, cb], [d, cb]].forEach(([p, c]) => { pos.push(...p); col.push(c.r * s, c.g * s, c.b * s); });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    return g;
}
export function waterTex() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#7fd0ff'; g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 90; i++) { const x = Math.random() * 128, y = Math.random() * 256, h = 40 + Math.random() * 120; g.fillStyle = ['rgba(255,255,255,.55)', 'rgba(190,235,255,.6)', 'rgba(60,160,245,.35)'][i % 3]; [0, -256].forEach(o => g.fillRect(x, y + o, 1.5 + Math.random() * 4, h)); }
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

/* ctx: {scene, cfg, frames, clear, env, lod, rnd, moving, at} */
export function buildTemple({ scene, cfg, F, main, roads, clear, env, lod, rnd, moving }) {
    const T = cfg.temple, n = F.length, d = new THREE.Object3D(), M = (x, y, z, sx, sy = sx, sz = sx, ry = 0) => { d.position.set(x, y, z); d.rotation.set(0, ry, 0); d.scale.set(sx, sy, sz); d.updateMatrix(); return d.matrix.clone(); };
    const stone = stoneMat(), gold = goldMat(env), crystal = crystalMat(env), head = f => Math.atan2(f.tx, f.tz);
    const islands = [[], [], []], falls = [], trees = [], bushes = [], shrines = [], spires = [], posts = [], piers = [], puffs = [];

    /* 난간 기둥과 수정, 다리 밑의 받침돌 */
    const tunnel = new Uint8Array(n);
    main.tunnelRuns.forEach(([s, l]) => tunnel.fill(1, s, s + l + 1));
    const below = f => F.some((g, j) => j % 2 === 0 && g.by < f.by - 5 && g.by > f.by - 30 && Math.hypot(g.x - f.x, g.z - f.z) < g.w + f.w);      // 바로 아래로 다른 길이 지나는가
    F.forEach((f, i) => {
        if (i % 6 === 3 && !tunnel[i]) [-1, 1].forEach(q => { if (main.railMask[q > 0 ? 1 : 0][i]) return; const o = q * (f.w + 2); posts.push({ m: M(f.x + f.nx * o, f.by + o * f.b, f.z + f.nz * o, 1, 1, 1, head(f)) }); });
        if (i % 14 === 7 && !below(f)) piers.push({ m: M(f.x, f.by - 2.4, f.z, f.w / 16, 1, 1, head(f)) });
    });
    roads.slice(1).forEach(R => R.frames.forEach((f, i) => { if (i % 6 === 3) [-1, 1].forEach(q => { const o = q * (f.w + 2); if (!R.railMask[q > 0 ? 1 : 0][i] && clear(f.x + f.nx * o, f.z + f.nz * o, 1.1)) posts.push({ m: M(f.x + f.nx * o, f.y + o * f.b, f.z + f.nz * o, 0.8, 0.8, 0.8, head(f)) }); }); }));
    scatter(scene, mergeParts([P(new THREE.BoxGeometry(1.7, 4.4, 1.7), 0, 0.5, 0, { grad: [-1.5, 2.6, SHADE, STONE] }), P(new THREE.BoxGeometry(2.1, 0.4, 2.1), 0, 2.8, 0, { color: GOLD }), P(new THREE.BoxGeometry(2, 0.35, 2), 0, -0.4, 0, { color: GOLD })]), stone, posts, 520, lod);
    scatter(scene, mergeParts(crystalParts(0, 4.3, 0, 1.6)), crystal, posts, 520, lod);
    scatter(scene, mergeParts([P(new THREE.BoxGeometry(24, 2.2, 5), 0, -0.8, 0, { color: STONE }), P(new THREE.BoxGeometry(24.4, 0.4, 5.4), 0, -2, 0, { color: GOLD }), P(new THREE.CylinderGeometry(6, 2.2, 9, 4), 0, -6.6, 0, { ry: PI / 4, grad: [-11, -2, 0xa8aed0, STONE] }), P(new THREE.ConeGeometry(2.4, 5, 4), 0, -13.4, 0, { rx: PI, ry: PI / 4, color: GOLD })]), stone, piers, 700, lod);

    /* 섬 하나 놓기: 나무·폭포·작은 탑까지 */
    const CLOUD = 6;
    const fall = (x, z, r, top, a, w) => { falls.push({ m: M(x + Math.cos(a) * r * 0.93, top + 0.4, z + Math.sin(a) * r * 0.93, w, top - CLOUD, 1, Math.atan2(Math.cos(a), Math.sin(a))) }); puffs.push([x + Math.cos(a) * r, CLOUD, z + Math.sin(a) * r, w * 0.9, 0.5]); };
    const plant = (x, z, y, s) => { if (clear(x, z, T.blossom ? 7.5 : 5)) (rnd() < 0.6 ? trees : bushes).push({ m: M(x, y - 0.2, z, s, s, s, rnd() * 6), c: C(0xffffff).multiplyScalar(0.85 + rnd() * 0.2) }); };
    const island = (x, z, r, top, deco = 1) => {
        islands[Math.floor(rnd() * 3)].push({ m: M(x, top, z, r, r * (0.75 + rnd() * 0.35), r, rnd() * 6.28) });
        if (deco) for (let k = 0, m = Math.min(12, 2 + r / 5); k < m; k++) { const a = rnd() * 6.28, q = r * (0.25 + rnd() * 0.5); plant(x + Math.cos(a) * q, z + Math.sin(a) * q, top, 0.7 + rnd() * 0.7); }
    };
    T.falls.forEach(([x, z, r, top], k) => {                                  // 폭포 절벽의 큰 섬
        if (!clear(x, z, r + 4)) return;
        island(x, z, r, top);
        for (let q = 0; q < 6; q++) fall(x, z, r, top, q * PI / 3 + k, r * (q % 2 ? 0.34 : 0.56));
        spires.push({ m: M(x, top - 0.5, z, r / 48) });
    });
    if (T.core) { const [x, z, r, y] = T.core; if (clear(x, z, r + 6)) { island(x, z, r, y); spires.push({ m: M(x, y - 0.5, z, r / 19) }); for (let q = 0; q < 6; q++) fall(x, z, r, y, q * PI / 3, 16); } }          // 고리 도로 한가운데의 중앙 성전
    // 도로를 받치는 섬: 근처 도로 전부보다 낮게, 다른 층 도로와는 겹치지 않게
    for (let i = 10, k = 0; i < n - 6; i += 19, k++) {
        const f = F[i], r = 27 + rnd() * 13; let top = 1e9, bad = false;
        F.forEach((g, j) => { if (Math.hypot(g.x - f.x, g.z - f.z) > r * 1.08 + g.w + 5) return; if (Math.abs(j - i) * 5.2 > r * 2 + 60) bad = true; top = Math.min(top, g.by - Math.abs(g.b) * g.w - 3.8); });
        if (bad) continue;
        island(f.x, f.z, r, top);
        if (k % 2) [-1, 1].forEach(s => { if (rnd() < 0.65) fall(f.x, f.z, r, top, Math.atan2(f.nz * s, f.nx * s), 9 + rnd() * 8); });
    }
    // 길 옆과 먼 하늘에 떠 있는 섬
    const free = [];
    for (let t = 0; t < 900 && free.length < 78; t++) {
        const far = t % 3 === 0, f = F[Math.floor(rnd() * n)], s = rnd() < 0.5 ? -1 : 1, r = far ? 24 + rnd() * 34 : 9 + rnd() * 17, o = far ? 130 + rnd() * 330 : f.w + r + 14 + rnd() * 70, x = f.x + f.nx * o * s, z = f.z + f.nz * o * s;
        if (!clear(x, z, r + 9) || free.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 8) || [...T.falls, T.fountain, T.castle].some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] * 1.15 + r + 8)) continue;
        const top = Math.max(r * 1.2 + 14, f.by - 30 + rnd() * (far ? 90 : 52));
        free.push([x, z, r]); island(x, z, r, top);
        const kind = rnd();
        if (r > 20 && kind < 0.4) spires.push({ m: M(x, top - 0.5, z, r / 46) }); else if (kind < 0.75) shrines.push({ m: M(x, top - 0.3, z, 0.8 + r / 22, undefined, undefined, rnd() * 6) });
        if (r > 15 && rnd() < 0.55) fall(x, z, r, top, rnd() * 6.28, r * 0.42);
    }

    /* 분수 광장 */
    const spin = [];
    { const [x, z, r, y] = T.fountain; if (clear(x, z, r + 3)) {
        island(x, z, r, y, 0); fall(x, z, r, y, 0.6, 16); fall(x, z, r, y, 3.4, 20);
        const parts = [P(new THREE.CylinderGeometry(30, 31, 2, 32), 0, 0.6, 0, { color: STONE }), P(new THREE.CylinderGeometry(20, 21, 4, 28, 1), 0, 3, 0, { color: SHADE }), P(new THREE.CylinderGeometry(21, 21, 0.7, 28), 0, 4.8, 0, { color: GOLD }), P(new THREE.CylinderGeometry(9, 10, 8, 20), 0, 7, 0, { color: STONE }), P(new THREE.CylinderGeometry(10.6, 9, 1.4, 20), 0, 11.4, 0, { color: GOLD })];
        for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; parts.push(P(new THREE.CylinderGeometry(1, 1.2, 11, 10), Math.cos(a) * 26, 6.5, Math.sin(a) * 26, { color: STONE }), P(new THREE.SphereGeometry(1.5, 10, 8), Math.cos(a) * 26, 12.8, Math.sin(a) * 26, { color: GOLD })); }
        const m = new THREE.Mesh(mergeParts(parts), stone); m.position.set(x, y, z); scene.add(m);
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(19.6, 19.6, 0.5, 28), new THREE.MeshStandardMaterial({ color: 0x53b9ff, roughness: 0.1, metalness: 0.3, envMap: env })); pool.position.set(x, y + 5.1, z); scene.add(pool);
        const c = new THREE.Mesh(mergeParts(crystalParts(0, 0, 0, 13)), crystal); c.position.set(x, y + 26, z); scene.add(c); spin.push(c);
    } }

    /* 도착점 뒤의 수정 성. 성문이 도로 끝을 바라본다 */
    { const [x, z, r, y] = T.castle, e = F[n - 1], g = new THREE.Group(), st = [], go = [], cr = [];
        islands[0].push({ m: M(x, y, z, r, r * 0.8, r) });
        for (let k = 0; k < 5; k++) fall(x, z, r, y, Math.atan2(-e.tz, -e.tx) + PI / 2 - 0.35 + k * (PI + 0.7) / 4 + PI, 18 + (k % 2) * 12);
        const tower = (tx, tz, tr, h) => { st.push(P(new THREE.CylinderGeometry(tr, tr * 1.12, h, 12), tx, h / 2, tz, { grad: [0, h, SHADE, STONE] }), P(new THREE.ConeGeometry(tr * 1.45, tr * 4.2, 12), tx, h + tr * 2.3, tz, { grad: [h, h + tr * 4.4, 0x1f4fd0, 0x74b4ff] })); go.push(P(new THREE.CylinderGeometry(tr * 1.32, tr * 1.32, 1.6, 12), tx, h, tz, { color: GOLD }), P(new THREE.CylinderGeometry(tr * 1.18, tr * 1.18, 1, 12), tx, h * 0.55, tz, { color: GOLD })); cr.push(...crystalParts(tx, h * 0.78, tz + tr, tr * 0.7)); };
        st.push(P(new THREE.BoxGeometry(128, 24, 12), 0, 12, 30, { grad: [0, 24, SHADE, STONE] }), P(new THREE.BoxGeometry(74, 46, 34), 0, 23, 0, { grad: [0, 46, SHADE, STONE] }), P(new THREE.BoxGeometry(44, 72, 28), 0, 36, -8, { grad: [0, 72, SHADE, STONE] }));
        go.push(P(new THREE.BoxGeometry(130, 1.4, 13.4), 0, 24, 30, { color: GOLD }), P(new THREE.BoxGeometry(76, 1.6, 36), 0, 46, 0, { color: GOLD }), P(new THREE.BoxGeometry(46, 1.8, 30), 0, 72, -8, { color: GOLD }), P(ring(12, 15, 2.4, 2.4, 3), 0, 0, 36.5, { color: GOLD }), P(ring(15, 24, 3, 3.6, 4), 0, 74, -4, { color: GOLD }));
        for (let k = -7; k <= 7; k++) if (Math.abs(k) > 1) st.push(P(new THREE.BoxGeometry(4.4, 3.4, 3), k * 8.4, 26, 34, { color: STONE }));
        [[-64, 30, 7.5, 40], [64, 30, 7.5, 40], [-20, 33, 5.5, 36], [20, 33, 5.5, 36], [-38, 14, 6.5, 62], [38, 14, 6.5, 62], [-23, -4, 5.5, 92], [23, -4, 5.5, 92], [-52, -10, 6, 52], [52, -10, 6, 52], [-84, 4, 6, 30], [84, 4, 6, 30]].forEach(a => tower(...a));
        const dark = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 21 }, (_, k) => new THREE.Vector2(Math.cos(PI * k / 20) * 12, Math.sin(PI * k / 20) * 15)))), new THREE.MeshBasicMaterial({ color: 0x2a5fd0 })); dark.position.z = 36.6;
        const body = new THREE.Mesh(mergeParts(st), stone); body.castShadow = true;
        const heart = new THREE.Mesh(mergeParts(crystalParts(0, 0, 0, 21)), crystal); heart.position.set(0, 98, -4); spin.push(heart);
        g.add(body, new THREE.Mesh(mergeParts(go), gold), new THREE.Mesh(mergeParts(cr), crystal), dark, heart);
        g.position.set(x, y, z); g.rotation.y = Math.atan2(-e.tx, -e.tz); scene.add(g);
        for (let k = 0; k < 46; k++) { const a = rnd() * 6.28, q = r * (0.68 + rnd() * 0.16), tx = x + Math.cos(a) * q, tz = z + Math.sin(a) * q; if (Math.abs(tz - z) > 26 || tx < x) plant(tx, tz, y, 1 + rnd() * 0.7); }
    }

    /* 성벽 터널 위의 톱니벽 */
    const teeth = [];
    main.tunnelRuns.forEach(([s, l]) => { for (let k = 0; k <= l; k += 2) { const f = F[s + k]; [-1, 1].forEach(q => { const o = q * (f.w + 2.6); teeth.push({ m: M(f.x + f.nx * o, f.by + 12.4, f.z + f.nz * o, 1, 1, 1, head(f)) }); }); } });
    scatter(scene, mergeParts([P(new THREE.BoxGeometry(2.4, 4.6, 4.6), 0, 0, 0, { color: STONE }), P(new THREE.BoxGeometry(2.8, 0.5, 5), 0, 2.5, 0, { color: GOLD })]), stone, teeth, 700, lod);

    /* 한꺼번에 그리기 */
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true });
    islands.forEach(L => L.length && scatter(scene, islandGeo(rnd), rockMat, L, 1500, lod, 420));
    const leaf = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
    scatter(scene, mergeParts(T.blossom ? treeParts('round', 0xe07fb8, 0xffe3f2) : treeParts('round', 0x2c8440, 0x9bdc6b)), leaf, trees, 620, lod);
    scatter(scene, mergeParts(treeParts('bush', 0x2f8f46, 0xa6e06a)), leaf, bushes, 380, lod);
    scatter(scene, mergeParts([P(new THREE.CylinderGeometry(4.4, 4.8, 1, 8), 0, 0.5, 0, { color: SHADE }), P(new THREE.BoxGeometry(2.4, 6, 2.4), 0, 3.8, 0, { color: STONE }), P(new THREE.BoxGeometry(3.1, 0.7, 3.1), 0, 7, 0, { color: GOLD })]), stone, shrines, 800, lod);
    scatter(scene, mergeParts(crystalParts(0, 10.2, 0, 2.9)), crystal, shrines, 800, lod);
    const tw = [P(new THREE.CylinderGeometry(15, 16, 3, 12), 0, 1.5, 0, { color: SHADE })], tc = [];
    [[0, 0, 6, 34], [-9, 4, 3.4, 20], [9, 4, 3.4, 20], [0, -10, 3.4, 24]].forEach(([x, z, r, h]) => { tw.push(P(new THREE.CylinderGeometry(r, r * 1.12, h, 10), x, h / 2, z, { grad: [0, h, SHADE, STONE] }), P(new THREE.CylinderGeometry(r * 1.3, r * 1.3, 1.1, 10), x, h, z, { color: GOLD }), P(new THREE.ConeGeometry(r * 1.45, r * 3.6, 10), x, h + r * 2.1, z, { grad: [h, h + r * 4, 0x1f4fd0, 0x74b4ff] })); tc.push(...crystalParts(x, h * 0.72, z + r, r * 0.7)); });
    scatter(scene, mergeParts(tw), stone, spires, 1400, lod); scatter(scene, mergeParts(tc), crystal, spires, 1000, lod);

    /* 폭포: 물결 무늬가 아래로 흐른다 */
    const tex = waterTex(), sheet = new THREE.PlaneGeometry(1, 1, 8, 6), sp = sheet.attributes.position;
    for (let i = 0; i < sp.count; i++) { const u = sp.getX(i), v = 0.5 - sp.getY(i); sp.setXYZ(i, u * (1 + v * 0.18), -v, (0.25 - u * u) * 5 + Math.sqrt(v) * 5); }
    sheet.computeVertexNormals(); tex.repeat.set(1, 1.6);
    scatter(scene, sheet, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.86, side: THREE.DoubleSide, depthWrite: false }), falls, 1400, lod);

    /* 구름 바다 */
    const sea = new THREE.Mesh(new THREE.CircleGeometry(1780, 48), new THREE.MeshBasicMaterial({ color: 0xe6f2ff })); sea.rotation.x = -PI / 2; sea.position.y = -4; scene.add(sea);
    for (let k = 0; k < 620; k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 1300; puffs.push([Math.cos(a) * r, -6 + rnd() * 10, Math.sin(a) * r, 22 + rnd() * 34, 0.42]); }
    for (let k = 0; k < 190; k++) { const a = rnd() * 6.28, r = 1330 + rnd() * 300; puffs.push([Math.cos(a) * r, rnd() * 46, Math.sin(a) * r, 80 + rnd() * 90, 0.62]); }     // 지평선의 뭉게구름
    const cloudM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x7fa6d8, emissiveIntensity: 0.32, roughness: 1 });
    scatter(scene, new THREE.SphereGeometry(1, 14, 10), cloudM, puffs.map(([x, y, z, s, k]) => ({ m: M(x, y, z, s, s * k, s * (0.8 + rnd() * 0.4), rnd() * 6), c: C(0xffffff).multiplyScalar(0.93 + rnd() * 0.07) })), 1e9, null, 500);

    // 도로 옆면의 금테
    const trim = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.75, envMap: env, side: THREE.DoubleSide });
    [-1, 1].forEach(s => scene.add(new THREE.Mesh(sweep(F, f => [[s * (f.w + 0.94), -0.05], [s * (f.w + 1.1), -0.3], [s * (f.w + 0.94), -0.55]], () => 0xffffff, false, true), trim)));

    moving.push((t, dt) => { tex.offset.y = (tex.offset.y + dt * 0.55) % 1; spin.forEach((o, i) => { o.rotation.y = t * 0.5 + i; }); });
}
