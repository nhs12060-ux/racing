// 파이어 팩토리: 용광로 탑 · 용암 수로 · 기어와 피스톤 · 컨베이어 · 파이프와 굴뚝 · 증기 · 화산
import * as THREE from 'three';
import { P } from './world.js';

const PI = Math.PI, IRON = 0x3d3130, IRON2 = 0x7d6252, BRICK = 0x5a3a32, HOT = 0xff8a2a, BRASS = 0xc98a3c;

function lavaTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#e8430c'; g.fillRect(0, 0, 256, 256);
    for (let k = 0; k < 150; k++) { const x = Math.random() * 256, y = Math.random() * 256, r = 8 + Math.random() * 30; g.fillStyle = ['rgba(255,196,60,.5)', 'rgba(255,120,20,.5)', 'rgba(120,22,8,.45)', 'rgba(255,236,140,.35)'][k % 4]; [-256, 0, 256].forEach(a => [-256, 0, 256].forEach(b => { g.beginPath(); g.ellipse(x + a, y + b, r, r * 0.45, 0.5, 0, 7); g.fill(); })); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function lavaFall() {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#ff7a18'; g.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 90; i++) { const x = Math.random() * 128, y = Math.random() * 256, h = 40 + Math.random() * 120; g.fillStyle = ['rgba(255,226,110,.6)', 'rgba(255,170,40,.6)', 'rgba(190,40,8,.45)'][i % 3]; [0, -256].forEach(o => g.fillRect(x, y + o, 2 + Math.random() * 6, h)); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/* 톱니바퀴 (반지름 1, 축은 z) */
function gear(teeth = 16, depth = 0.22) {
    const s = new THREE.Shape();
    for (let k = 0; k < teeth; k++) [[0, 0.84], [0.22, 0.84], [0.32, 1], [0.66, 1], [0.76, 0.84]].forEach(([u, r], j) => { const a = (k + u) / teeth * PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; if (k || j) s.lineTo(x, y); else s.moveTo(x, y); });
    for (let k = 0; k < 6; k++) { const h = new THREE.Path(); h.absarc(Math.cos(k * PI / 3) * 0.5, Math.sin(k * PI / 3) * 0.5, 0.17, 0, PI * 2, true); s.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 7 }); g.translate(0, 0, -depth / 2);
    const hub = new THREE.CylinderGeometry(0.22, 0.22, depth * 1.7, 14); hub.rotateX(PI / 2);
    const rim = new THREE.TorusGeometry(0.76, 0.05, 6, 32);
    return [P(g, 0, 0, 0, { color: 0x8a6a4c }), P(hub, 0, 0, 0, { color: BRASS }), P(rim, 0, 0, depth / 2, { color: BRASS }), P(rim, 0, 0, -depth / 2, { color: BRASS })];
}
/* 용광로 탑 (반지름 20, 높이 78) */
function furnace() {
    const w = [P(new THREE.CylinderGeometry(17, 22, 34, 10), 0, 17, 0, { grad: [0, 34, 0x3a2624, BRICK] }), P(new THREE.CylinderGeometry(20, 20, 4, 10), 0, 35, 0, { color: IRON2 }), P(new THREE.CylinderGeometry(12, 17, 28, 10), 0, 51, 0, { grad: [36, 65, BRICK, 0x7a4c3c] }), P(new THREE.CylinderGeometry(15, 15, 3.4, 10), 0, 66, 0, { color: IRON2 }), P(new THREE.CylinderGeometry(9, 11, 12, 10, 1, true), 0, 73, 0, { color: IRON }), P(new THREE.TorusGeometry(9.4, 1.3, 7, 20), 0, 79, 0, { rx: PI / 2, color: IRON2 })], g = [P(new THREE.CylinderGeometry(8.6, 8.6, 0.6, 16), 0, 77.5, 0, { color: 0xffc04a })];
    for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2, s = Math.sin(a), c = Math.cos(a); w.push(P(new THREE.BoxGeometry(2.4, 35, 2.4), s * 19.6, 17, c * 19.6, { ry: a, rx: -0.07, color: IRON2 }), P(new THREE.CylinderGeometry(0.7, 0.7, 26, 6), s * 14.8, 51, c * 14.8, { color: BRASS })); if (k % 2) g.push(P(new THREE.BoxGeometry(6, 8, 1), s * 20.2, 11, c * 20.2, { ry: a, grad: [6, 16, 0xffe07a, 0xff6a1c] }), P(new THREE.BoxGeometry(3.4, 5, 1), s * 14.6, 52, c * 14.6, { ry: a, color: 0xffa53a })); else w.push(P(new THREE.CylinderGeometry(2.1, 2.1, 9, 10), s * 21, 24, c * 21, { ry: a, rx: PI / 2, color: IRON2 })); }
    return [w, g];
}
const chimney = () => [P(new THREE.CylinderGeometry(3, 4.6, 74, 12), 0, 37, 0, { grad: [0, 74, 0x3a2624, 0x8a5a48] }), ...[18, 38, 58].map(y => P(new THREE.CylinderGeometry(4.6 - y * 0.017, 4.6 - y * 0.017, 1.6, 12), 0, y, 0, { color: IRON2 })), P(new THREE.CylinderGeometry(3.9, 3.4, 4, 12), 0, 74, 0, { color: IRON }), P(new THREE.BoxGeometry(12, 9, 12), 0, 4, 0, { color: BRICK })];
/* 공장 건물: 톱니 지붕 + 창 */
function plant() {
    const w = [P(new THREE.BoxGeometry(44, 20, 24), 0, 10, 0, { grad: [0, 20, 0x3a2826, 0x7a5748] }), P(new THREE.BoxGeometry(46, 1.6, 26), 0, 20, 0, { color: IRON2 })], g = [];
    for (let k = 0; k < 4; k++) { const roof = new THREE.CylinderGeometry(6, 6, 24, 3, 1); roof.rotateX(-PI / 2); w.push(P(roof, -16.5 + k * 11, 23, 0, { color: k % 2 ? IRON : 0x54403a })); g.push(P(new THREE.BoxGeometry(7, 7, 0.6), -16.5 + k * 11, 11, 12.1, { grad: [7, 15, 0xffd46a, 0xff7a24] })); }
    [-23, 23].forEach(x => w.push(P(new THREE.CylinderGeometry(1.6, 1.6, 24, 8), x, 12, 9, { color: BRASS }), P(new THREE.CylinderGeometry(1.6, 1.6, 24, 8), x, 12, 3, { color: IRON2 }), P(new THREE.SphereGeometry(2.3, 8, 6), x, 24, 9, { color: BRASS })));
    return [w, g];
}

export function fire({ scene, cfg, F, roads, ground, clear, rnd, moving, beam, edge, busy }, kit) {
    const { K, M, mat, glow, put, add, near, roadY, take, free, spots, tube, apart, portals, falls, mist, at } = kit, n = F.length, head = f => Math.atan2(f.tx, f.tz);
    const iron = mat({ roughness: 0.55, metalness: 0.45, envMapIntensity: 0.6, flatShading: true }), brick = mat({ flatShading: true }), hot = new THREE.MeshBasicMaterial({ vertexColors: true }), [B1, B2] = roads.slice(1);

    /* 용암 바다 */
    const lt = lavaTex(); lt.repeat.set(34, 34);
    const sea = add(new THREE.CircleGeometry(1600, 40), new THREE.MeshBasicMaterial({ map: lt }), 0, cfg.water, 0); sea.rotation.x = -PI / 2;
    moving.push((t, dt) => { lt.offset.x = (lt.offset.x + dt * 0.012) % 1; lt.offset.y = (lt.offset.y + dt * 0.02) % 1; hot.color.setScalar(0.86 + 0.14 * Math.sin(t * 3.1) * Math.sin(t * 7.7)); });     // 공장 조명의 깜박임

    /* 출발 공장 건물의 철골 지붕: 길 위를 넘는 뼈대 */
    const hall = (from, to, step) => { for (let i = from; i <= to; i += step) { const f = F[i], w = f.w + 5; if (![-1, 1].every(s => clear(f.x + f.nx * s * w, f.z + f.nz * s * w, 2))) continue;
        add([...[-1, 1].flatMap(s => [P(new THREE.BoxGeometry(2, 30, 2), s * w, 9, 0, { grad: [-6, 24, IRON, IRON2] }), P(new THREE.BoxGeometry(3.2, 1.4, 3.2), s * w, 3, 0, { color: BRASS }), P(new THREE.BoxGeometry(w * 1.07, 1.4, 1.6), s * w * 0.5, 27, 0, { rz: -s * 0.24, color: IRON2 })]), P(new THREE.BoxGeometry(w * 2, 1.5, 1.7), 0, 22.4, 0, { color: IRON2 }), P(new THREE.CylinderGeometry(1.1, 1.1, 9, 8), 0, 26, 0, { color: BRASS })], iron, f.x, f.by, f.z, head(f), 1, true);
        put([P(new THREE.BoxGeometry(5, 0.6, 1.4), 0, 0, 0, { color: 0xffd58a })], hot, [-0.5, 0.5].map(s => M(f.x + f.nx * f.w * s, f.by + 21.2, f.z + f.nz * f.w * s, 1, 1, 1, head(f))), 500);
        if (i + step <= to) { const g = F[i + step]; [-1, -0.5, 0, 0.5, 1].forEach(s => beam(edge(f, s * w, 22.6 + (1 - Math.abs(s)) * 7.6), edge(g, s * (g.w + 5), 22.6 + (1 - Math.abs(s)) * 7.6), 0.5, 0)); } } };
    hall(main0() + 7, B1.a - 3, 7); function main0() { return near(-590, -480, 30); }

    /* 용광로 · 굴뚝 · 공장 */
    const [fw, fg] = furnace(), [pw, pg] = plant(), fur = [], plants = [], chim = [], smoke = [], drips = [], halfN = near(212, -190, 45);
    const furnaceAt = (x, z, s) => { if (!free(x, z, 23 * s)) return false; take(x, z, 23 * s); const y = ground(x, z) - 3; fur.push(M(x, y, z, s, s, s, rnd() * 6)); smoke.push([x, y + 82 * s, z, 46 * s]); for (let k = 0; k < 3; k++) { const a = rnd() * 6.28, r = 20.4 * s; drips.push(M(x + Math.sin(a) * r, y + 32 * s, z + Math.cos(a) * r, 7 * s, 32 * s - Math.max(0, cfg.water - y), 1, a)); } return true; };
    [[-487, -180, 1.25], [-480, -385, 0.9], [118, -185, 1.05], [300, -200, 1], [-190, -290, 1.1], [-60, -330, 1.2], [180, 20, 1.2], [-260, 40, 1.2], [470, -150, 0.9], [-690, -260, 1.3], [480, -560, 1.2]].forEach(([x, z, s]) => furnaceAt(...at(x, z), s));
    spots(9, { r: 30, side: [8, 120], dry: false, tries: 40 }).forEach(q => furnaceAt(q.x, q.z, 0.8 + rnd() * 0.5) || fur.push(M(q.x, q.y - 3, q.z, 0.9)));
    spots(14, { r: 26, side: [6, 60], tries: 40 }).forEach(q => plants.push(M(q.x, q.y - 2, q.z, 1, 1, 1, q.face + (rnd() < 0.5 ? 0 : 0.3))));
    spots(34, { r: 9, side: [8, 130], tries: 30 }).forEach((q, k) => { const s = 0.7 + rnd() * 0.6; chim.push(M(q.x, q.y - 2, q.z, s)); if (k < 20) smoke.push([q.x, q.y + 76 * s, q.z, 30 * s]); });
    put(fw, brick, fur, 1200); put(fg, hot, fur, 1200); put(pw, brick, plants, 900); put(pg, hot, plants, 900); put(chimney(), brick, chim, 1100);
    mist(smoke, '70,48,46', 0.55, 58);

    /* 길을 넘어가는 굵은 파이프와 옆을 따라가는 배관 */
    const over = i => { const f = F[i], w = f.w + 4; if (busy[i] || ![-1, 1].every(s => clear(f.x + f.nx * s * w, f.z + f.nz * s * w, 2.5))) return; const pts = [[-w, -9, 0], [-w, 11, 0], [-w + 3, 15.5, 0], [w - 3, 15.5, 0], [w, 11, 0], [w, -9, 0]].map(p => new THREE.Vector3(...p)); const c = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.12); add([P(new THREE.TubeGeometry(c, 40, 1.9, 10), 0, 0, 0, { color: i % 2 ? 0x9a6a40 : 0x6b4e44 }), ...[-1, 1].flatMap(s => [P(new THREE.CylinderGeometry(2.6, 2.6, 1.2, 12), s * w, 5, 0, { color: BRASS }), P(new THREE.CylinderGeometry(2.6, 2.6, 1.2, 12), s * w * 0.42, 15.5, 0, { rz: PI / 2, color: BRASS })])], iron, f.x, f.by, f.z, head(f), 1, true); };
    [near(-490, -277, 34), near(-583, -150, 38), near(42, -220, 47), near(391, -340, 54), near(-168, -590, 29), near(596, -320, 64), near(260, 132, 44), near(-120, 138, 40)].forEach(over);
    for (let i = main0(); i < n - 30; i += 7) { if (rnd() < 0.45) continue; [-1, 1].forEach(s => { const run = [0, 3, 7].map(k => { const f = F[i + k], o = s * (f.w + 3.4); return [f.x + f.nx * o, f.by + o * f.b + 0.9, f.z + f.nz * o]; }); if (run.some(p => !clear(p[0], p[2], 1.8))) return; [0, 1.1].forEach((h, q) => { beam([run[0][0], run[0][1] + h, run[0][2]], [run[1][0], run[1][1] + h, run[1][2]], q ? 0.3 : 0.5, q ? 3 : 0); beam([run[1][0], run[1][1] + h, run[1][2]], [run[2][0], run[2][1] + h, run[2][2]], q ? 0.3 : 0.5, q ? 3 : 0); }); }); }

    /* 회전하는 기어 */
    const gParts = gear(), wheel = (x, y, z, r, ry, v, flat = false) => { const m = add(gParts, iron, x, y, z, ry, r, true); if (flat) { m.rotation.order = 'YXZ'; m.rotation.x = PI / 2; } const o = { m }; moving.push((t, dt, cam) => { if (Math.abs(x - cam.position.x) + Math.abs(z - cam.position.z) < 700) m.rotation.z = t * v; }); return o; };
    let gears = 0;
    for (let i = near(-190, -87, 47); i < near(391, -300, 53); i += 6) { if (gears > 13) break; const f = F[i], s = gears % 2 ? 1 : -1, r = 9 + rnd() * 7, o = s * (f.w + r + 6), x = f.x + f.nx * o, z = f.z + f.nz * o; if (!free(x, z, r + 1)) continue; take(x, z, r + 2); const ry = head(f) + PI / 2 * 0.6 * s, y = f.by + r * 0.55; wheel(x, y, z, r, ry, 0.5 * s); const r2 = r * 0.62, dx = Math.cos(ry) * (r + r2 * 0.9), dz = -Math.sin(ry) * (r + r2 * 0.9); if (clear(x + dx, z + dz, r2)) wheel(x + dx, y + r * 0.2, z + dz, r2, ry, -0.5 * s * r / r2); beam([x, ground(x, z) - 2, z], [x, y, z], 1.4, 0); gears++; }

    /* 지름길 2: 천천히 도는 거대한 기어가 머리 위를 덮는다. 지름길 1: 용광로 파이프 속 */
    const [a1, b1] = apart(B1), [a2, b2] = apart(B2);
    [0.3, 0.66].forEach((u, k) => { const f = B2.frames[Math.round(a2 + (b2 - a2) * u)]; wheel(f.x, f.y + 17 + k * 2, f.z, 34 - k * 5, 0, k ? -0.34 : 0.28, true); add([P(new THREE.CylinderGeometry(3, 3, 30, 12), 0, 33, 0, { color: BRASS }), P(new THREE.CylinderGeometry(5, 5, 3, 12), 0, 22, 0, { color: IRON2 })], iron, f.x, f.y, f.z); [-1, 1].forEach(s => { const p = edge(f, s * (f.w + 13)); if (clear(p[0], p[2], 2)) { add([P(new THREE.CylinderGeometry(2, 2.6, 62, 10), 0, 14, 0, { grad: [-16, 45, IRON, IRON2] })], iron, p[0], p[1], p[2]); beam([p[0], p[1] + 44, p[2]], [f.x, f.y + 46, f.z], 1.4, 0); } }); });
    const run = B1.frames.slice(a1 + 7, b1 - 6), two = { side: THREE.DoubleSide };
    tube(run, { inner: 0x5a3f34, outer: 0x9a6a40, band: 0xff8a2a, thick: 1.6, h: 11.5, mIn: mat({ ...two, emissive: 0x6a2408, emissiveIntensity: 0.7, metalness: 0.3 }), mOut: mat({ ...two, metalness: 0.5, roughness: 0.4 }) });
    for (let i = 4; i < run.length - 3; i += 7) { const f = run[i], ry = head(f), g = new THREE.TorusGeometry(f.w + 3.6, 0.9, 6, 26, PI); g.scale(1, 1.18, 1); add([P(g, 0, -0.5, 0, { color: IRON2 })], iron, f.x, f.y, f.z, ry); put([P(new THREE.BoxGeometry(0.5, 0.5, 3.4), 0, 0, 0, { color: 0xffb04a })], hot, [-1, 1].map(s => M(f.x + f.nx * s * (f.w + 0.7), f.y + 5.4, f.z + f.nz * s * (f.w + 0.7), 1, 1, 1, ry)), 320); }
    portals([-1, 1].flatMap(s => [P(new THREE.BoxGeometry(3, 14, 3), s * 11.6, 5, 0, { grad: [-2, 12, IRON, IRON2] }), P(new THREE.BoxGeometry(3.8, 1.2, 3.8), s * 11.6, 12.4, 0, { color: BRASS }), ...gear(12, 0.4).map(p => ({ ...p, x: s * 11.6, y: 15.4, sx: 3, sy: 3, sz: 3 }))]).concat([P(new THREE.BoxGeometry(23, 1.8, 2), 0, 12.8, 0, { color: IRON2 })]), iron, [-7, -3.5, 0, 3.5, 7].map(x => P(new THREE.BoxGeometry(1.6, 0.8, 2.6), x, 12.8, 0, { color: x % 7 ? 0xffc65a : 0xff6a24 })), hot);

    /* 피스톤 */
    const pis = spots(16, { r: 6.5, side: [4, 22], range: [near(-400, -80, 43), near(391, -300, 53)], dry: false, tries: 40 });
    put([P(new THREE.BoxGeometry(9, 5, 9), 0, 0, 0, { color: IRON }), P(new THREE.CylinderGeometry(3.4, 3.4, 13, 12), 0, 8, 0, { grad: [2, 14, IRON, IRON2] }), P(new THREE.CylinderGeometry(4, 4, 1.4, 12), 0, 14.6, 0, { color: BRASS })], iron, pis.map(q => M(q.x, q.f.by - 3, q.z, 1, 1, 1, q.face)), 700);
    if (pis.length) { const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(2, 2, 13, 12), mat({ vertexColors: false, color: 0xd9b48a, metalness: 0.8, roughness: 0.2 }), pis.length), cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(4.2, 4.2, 2, 12), iron.clone(), pis.length); cap.material.vertexColors = false; cap.material.color.set(BRASS); inst.frustumCulled = cap.frustumCulled = false; scene.add(inst, cap); const d = new THREE.Object3D(); pis.forEach(q => beam([q.x, ground(q.x, q.z) - 3, q.z], [q.x, q.f.by - 5, q.z], 3, 0)); moving.push(t => { pis.forEach((q, i) => { const y = q.f.by + 13 + Math.sin(t * 2.4 + i * 1.3) * 4.6; d.position.set(q.x, y, q.z); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); d.position.y = y + 7; d.updateMatrix(); cap.setMatrixAt(i, d.matrix); }); inst.instanceMatrix.needsUpdate = cap.instanceMatrix.needsUpdate = true; }); }

    /* 움직이는 컨베이어 벨트와 상자 */
    { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#2c2422'; g.fillRect(0, 0, 32, 64); g.fillStyle = '#7a5a44'; g.fillRect(0, 0, 32, 10); g.fillStyle = '#ffb347'; g.fillRect(0, 30, 6, 10); g.fillRect(26, 30, 6, 10);
        const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace; bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(1, 12); const bm = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.7 }), boxes = [];
        const belts = spots(12, { r: 10, side: [3, 18], range: [0, near(300, 132, 45)], dry: false, tries: 60, ok: q => { const ax = q.f.tx, az = q.f.tz; return [-27, -14, 14, 27].every(k => clear(q.x + ax * k, q.z + az * k, 5)); } });
        belts.forEach(q => { const ry = head(q.f), y = q.f.by + 1.5, b = add(new THREE.PlaneGeometry(6, 56).rotateX(-PI / 2), bm, q.x, y + 1.3, q.z, ry); b.receiveShadow = true; add([P(new THREE.BoxGeometry(7.4, 1.6, 57), 0, 0.3, 0, { color: IRON2 }), ...[-24, -8, 8, 24].flatMap(z => [P(new THREE.CylinderGeometry(0.9, 0.9, 7.8, 10), 0, 0.6, z, { rz: PI / 2, color: BRASS }), P(new THREE.BoxGeometry(6, 26, 1.4), 0, -13, z, { color: IRON })])], iron, q.x, y, q.z, ry); for (let k = 0; k < 5; k++) boxes.push({ q, k, y: y + 2.9 }); });
        if (boxes.length) { const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 3, 3.2), mat({ vertexColors: false, color: 0xa8673a }), boxes.length), d = new THREE.Object3D(); inst.frustumCulled = false; scene.add(inst); boxes.forEach((b, i) => inst.setColorAt(i, new THREE.Color([0xffb87a, 0x8a5a44, 0xff7a3c][i % 3]))); moving.push((t, dt) => { bt.offset.y = (bt.offset.y - dt * 1.2) % 1; boxes.forEach((b, i) => { const u = ((t * 5.6 + b.k * 11) % 55) - 27.5; d.position.set(b.q.x + b.q.f.tx * u, b.y, b.q.z + b.q.f.tz * u); d.rotation.y = head(b.q.f); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }); inst.instanceMatrix.needsUpdate = true; }); } }

    /* 용암 폭포가 떨어지는 바위 절벽 */
    const cliffs = [], cliff = (x, z, ry, w, h) => { [x, z] = at(x, z); if (!clear(x, z, w * 0.4)) return; const m = Math.ceil(w / 10); for (let k = 0; k < m; k++) { const o = (k - (m - 1) / 2) * 10; cliffs.push(M(x + Math.cos(ry) * o - Math.sin(ry) * (6 + k % 2 * 3), cfg.water - 4, z - Math.sin(ry) * o - Math.cos(ry) * (6 + k % 2 * 3), 8, h * (0.95 + (k % 3) * 0.06), 9, ry + k)); } drips.push(M(x, cfg.water + h - 2, z, w * 0.5, h, 1, ry)); take(x, z, w * 0.5); };
    cliff(110, -375, PI, 80, 62); cliff(110, -565, 0, 90, 70); cliff(-190, -170, 0, 60, 60); cliff(-190, 10, PI, 60, 56); cliff(500, 20, -PI / 2, 60, 70); cliff(700, -330, -PI / 2, 90, 96); cliff(690, -560, -0.9, 70, 90); cliff(120, 40, 0, 60, 66); cliff(-520, 240, PI, 80, 60);
    spots(26, { r: 15, side: [14, 130], dry: false, tries: 30 }).forEach(q => cliffs.push(M(q.x, cfg.water - 5, q.z, 9 + rnd() * 6, 26 + rnd() * 50, 9 + rnd() * 6, rnd() * 6)));
    put([P(new THREE.CylinderGeometry(0.72, 1.15, 1, 7, 4), 0, 0.5, 0, { grad: [0, 1, 0x6a2a18, 0x3a2622] }), P(new THREE.CylinderGeometry(0.8, 0.74, 0.04, 7), 0, 1, 0, { color: 0x54403a })], brick, cliffs, 1200);
    falls(drips, lavaFall(), 0.3, 1);

    /* 화산과 분화구: 마지막 직선의 정면. 멀리 작은 화산도 둔다 */
    const volcano = (x, z, R, H) => { const g = new THREE.CylinderGeometry(R * 0.24, R, H, 26, 9, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = p.getY(i) / H + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), k = (1 - 0.42 * Math.sin(v * PI)) * (1 + 0.1 * Math.sin(a * 7 + v * 4) + 0.05 * Math.sin(a * 13)); p.setXYZ(i, p.getX(i) * k, p.getY(i) + (v > 0.95 ? Math.sin(a * 5) * H * 0.03 : 0), p.getZ(i) * k); }
        add([P(g, 0, H / 2 - 5, 0, { grad: [0, H, 0x2c1a18, 0x8a3a22] })], mat({ flatShading: true, side: THREE.DoubleSide, emissive: 0x551404, emissiveIntensity: 0.5 }), x, 0, z); const pool = add(new THREE.CircleGeometry(R * 0.24, 24), new THREE.MeshBasicMaterial({ color: 0xffb03a, fog: false }), x, H * 0.93, z); pool.rotation.x = -PI / 2;
        for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.2, pts = Array.from({ length: 7 }, (_, j) => { const v = 1 - j / 6, r = R * (1 - 0.76 * v) * (1 - 0.42 * Math.sin(v * PI)) * 1.03, b = a + Math.sin(j * 1.4 + k) * 0.07; return new THREE.Vector3(Math.cos(b) * r, H * v - 3, Math.sin(b) * r); }); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, R * 0.022, 5), glow(k % 2 ? 0xff7a1c : 0xffa83a, { fog: false }), x, 0, z); }
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: kit.softSprite, color: 0xff7a24, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.position.set(x, H * 1.12, z); halo.scale.set(R * 1.9, R * 1.3, 1); scene.add(halo); moving.push(t => { halo.material.opacity = 0.62 + 0.16 * Math.sin(t * 1.7 + x); }); mist(Array.from({ length: 5 }, () => [x, H, z, R * 0.9]), '80,44,40', 0.6, H * 1.1); };
    { const e = F[n - 1]; volcano(e.x + e.tx * 380, e.z + e.tz * 380, 270, 250); volcano(860, -930, 190, 210); volcano(-900, -760, 170, 170); }

    /* 증기 분출구 */
    const vents = spots(26, { r: 2.6, side: [3, 12], range: [0, n], dry: false, keep: false }).map(q => [q.x, q.f.by, q.z]);
    put([P(new THREE.CylinderGeometry(1.4, 1.8, 3, 10), 0, 0, 0, { color: IRON2 }), P(new THREE.TorusGeometry(1.4, 0.3, 6, 14), 0, 1.6, 0, { rx: PI / 2, color: BRASS })], iron, vents.map(v => M(v[0], v[1] - 0.6, v[2])), 420); vents.forEach(v => beam([v[0], ground(v[0], v[2]) - 2, v[2]], [v[0], v[1] - 1, v[2]], 0.8, 0));
    mist(vents.map(v => [v[0], v[1] + 1, v[2], 9]), '255,238,225', 0.6, 15);
    // 드럼통·쇳덩이 더미 (길 밖)
    put([P(new THREE.CylinderGeometry(1.3, 1.3, 3.2, 12), 0, 1.5, 0, { color: 0xb8481f }), P(new THREE.CylinderGeometry(1.3, 1.3, 3.2, 12), 2.9, 1.5, 0.6, { color: IRON2 }), P(new THREE.CylinderGeometry(1.3, 1.3, 3.2, 12), 1.3, 1.5, 2.8, { color: 0xc98a3c }), P(new THREE.BoxGeometry(3, 3, 3), -3, 1.4, 0.8, { ry: 0.4, color: 0x7a4c36 })], iron, spots(46, { r: 5, side: [4, 26], keep: false }).map(q => M(q.x, q.y - 0.1, q.z, 1, 1, 1, rnd() * 6)), 380);
}
