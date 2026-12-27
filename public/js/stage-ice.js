// 아이스 캐번: 얼음 천장과 고드름 · 수정 기둥 · 얼어붙은 호수 · 얼음 폭포 · 떨어지는 얼음 조각 · 얼음 궁전
import * as THREE from 'three';
import { P } from './world.js';

const PI = Math.PI, DEEP = 0x1f5fae, MID = 0x5fa8e6, PALE = 0xd9f4ff;

const prism = (r, h, tip) => { const g = new THREE.CylinderGeometry(r * 0.82, r, h, 6, 1); g.translate(0, h / 2, 0); const c = new THREE.ConeGeometry(r * 0.82, tip, 6); c.translate(0, h + tip / 2, 0); return [g, c]; };
/* 수정 무더기: 가운데가 가장 크고 바깥으로 기운다 */
const cluster = (c1, c2) => [[0, 0, 1.7, 9, 0, 0], [2.4, 0.6, 1.1, 5.6, 0.1, -0.35], [-2.1, 1, 1.2, 6.2, 0.2, 0.32], [0.6, -2.2, 0.9, 4.4, -0.4, 0], [-0.9, 2.4, 0.9, 3.8, 0.5, 0.12], [3.4, -1.6, 0.6, 2.6, -0.3, -0.5], [-3.3, -1.4, 0.7, 3, -0.25, 0.5]].flatMap(([x, z, r, h, rx, rz]) => prism(r, h, r * 1.8).map(g => P(g, x, -0.5, z, { rx, rz, grad: [0, 11, c1, c2] })));
/* 바닥에서 천장까지 잇는 얼음 기둥 (높이 1) */
function column() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 11, 12, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = p.getY(i) + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), k = (0.5 + 1.1 * Math.pow(Math.abs(v - 0.46) * 2, 2.4)) * (1 + 0.16 * Math.sin(a * 4 + v * 9) + 0.08 * Math.sin(v * 41)); p.setXYZ(i, Math.cos(a) * k, v, Math.sin(a) * k); }
    return [P(g, 0, 0, 0, { grad: [0, 1, 0x3b84cc, 0xbfe8ff] })];
}
/* 얼어붙은 폭포: 굵기가 다른 고드름 기둥이 겹친 커튼. 폭 20, 높이 1 단위로 늘여 쓴다 */
const curtain = rnd => Array.from({ length: 19 }, (_, k) => { const g = new THREE.CylinderGeometry(1.2 + rnd() * 0.6, 0.5 + rnd() * 1.1, 1, 7, 3); return P(g, -10 + k * 1.12, 0.5 - rnd() * 0.04, rnd() * 1.6 - (k % 2) * 0.7, { grad: [0, 1, 0x7cc6f5, 0xeafaff] }); });

export function ice({ scene, cfg, F, roads, ground, clear, env, rnd, moving, beam }, kit) {
    const { K, M, mat, glow, put, add, near, take, free, spots, tube, apart, portals, mist, at } = kit, n = F.length, up = cfg.water;
    const iceM = (o = {}) => mat({ roughness: 0.16, metalness: 0.12, flatShading: true, envMapIntensity: 0.9, emissive: 0x0c3f80, emissiveIntensity: 0.55, ...o }), snow = mat({ flatShading: true, roughness: 0.95, emissive: 0x3a78c0, emissiveIntensity: 0.6 });
    let far = 0; roads.forEach(R => R.frames.forEach(f => { far = Math.max(far, Math.hypot(f.x, f.z) + f.w); }));

    /* 동굴의 벽과 천장: 하나의 울퉁불퉁한 지붕 */
    const RIM = far + 150, ceil = (x, z) => { const r = Math.min(1, Math.hypot(x, z) / RIM); return 178 * Math.pow(Math.max(0, 1 - Math.pow(r, 7)), 0.5) + 13 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.018) + 7 * Math.sin(x * 0.05 - z * 0.043); };
    { const A = 84, R = 34, pos = [], col = [], idx = [], c = new THREE.Color(), lo = new THREE.Color(0x1f5cb4), hi = new THREE.Color(0x5aa8ec);
        for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const a = (i % A) / A * PI * 2, u = 1 - Math.pow(1 - j / R, 1.7), r = RIM * u, jag = j === R ? 0 : 1, x = Math.cos(a) * r, z = Math.sin(a) * r, y = j === R ? -6 : ceil(x, z) + jag * 6 * Math.sin(i * 7.3 + j * 3.1); pos.push(x, y, z); c.copy(lo).lerp(hi, 0.5 + 0.5 * Math.sin(i * 2.9 + j * 5.7)).lerp(new THREE.Color(0xa9e2ff), j > R - 9 ? 0.22 : 0); col.push(c.r, c.g, c.b); }
        for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
        const m = add(g, mat({ side: THREE.DoubleSide, flatShading: true, roughness: 0.6, emissive: 0x1a58b4, emissiveIntensity: 0.9, fog: false })); m.frustumCulled = false; }

    /* 고드름과 석순 */
    const hang = [], rise = [];
    for (let k = 0; k < 620; k++) { const a = rnd() * PI * 2, r = Math.sqrt(rnd()) * RIM * 0.93, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 2 + rnd() * 5; hang.push(M(x, ceil(x, z) + 8, z, s, 18 + rnd() * rnd() * 62, s, rnd() * 3)); }
    const spike = new THREE.ConeGeometry(1, 1, 7, 3); spike.rotateX(PI); spike.translate(0, -0.5, 0);
    put([P(spike, 0, 0, 0, { grad: [-1, 0, PALE, 0x3a80c8] })], iceM(), hang, 1100);
    spots(150, { r: 6, side: [5, 90], keep: false }).forEach(q => rise.push(M(q.x, q.y - 1, q.z, 1.6 + rnd() * 2.4, 6 + rnd() * 20, 1.6 + rnd() * 2.4, rnd() * 3)));
    const stub = new THREE.ConeGeometry(1, 1, 7, 3); stub.translate(0, 0.5, 0); put([P(stub, 0, 0, 0, { grad: [0, 1, 0x3a80c8, 0xe9faff] })], iceM(), rise, 700);

    /* 얼음 기둥: S자 구간과 지름길 사이에 특히 촘촘하게 */
    const cols = [], sEnd = near(-190, -330, 43), [B1, B2] = roads.slice(1);
    const pillar = (x, z, r) => { if (!free(x, z, r + 2)) return; take(x, z, r + 1); const y = ground(x, z) - 5; cols.push(M(x, y, z, r, ceil(x, z) - y + 12, r, rnd() * 6)); };
    [[160, 4], [230, 6.5], [330, 8]].forEach(([c, r], q) => { for (let k = 0; k < c / 4; k++) { const L = q ? F : B1.frames, f = L[Math.floor(rnd() * (q === 1 ? sEnd : L.length))], s = rnd() < 0.5 ? -1 : 1, o = s * (f.w + r + 5 + rnd() * (q === 2 ? 110 : 34)); pillar(f.x + f.nx * o, f.z + f.nz * o, r * (0.8 + rnd() * 0.5)); } });
    put(column(), iceM({ transparent: true, opacity: 0.93 }), cols, 1300);

    /* 빛나는 수정: 파랑 · 하늘 · 보라 */
    [[0x1c6fe0, 0x9ff0ff, 0x1a63d8], [0x1fa6d8, 0xe2ffff, 0x127fb8], [0x6a3be0, 0xe6c8ff, 0x5a2fd0]].forEach(([a, b, e], k) => {
        put(cluster(a, b), iceM({ emissive: e, emissiveIntensity: 0.85, roughness: 0.08 }), spots([110, 80, 60][k], { r: 5, side: [3.5, 46], keep: false, ok: q => { q.k = 0.6 + rnd() * rnd() * 2.2; return clear(q.x, q.z, q.k * 6.2 + 1); } }).map(q => M(q.x, q.y - 0.3, q.z, q.k, undefined, undefined, rnd() * 6)), 620);
    });
    put(cluster(0x2b6fd8, 0xc9f7ff), iceM({ emissive: 0x1f74e8, emissiveIntensity: 0.8, roughness: 0.06 }), spots(26, { r: 36, side: [8, 120] }).map(q => M(q.x, q.y - 2, q.z, 4 + rnd() * 3, undefined, undefined, rnd() * 6)), 1300);

    /* 얼어붙은 호수: 매끈한 반사와 갈라진 금 */
    { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#9ed6f5'; g.fillRect(0, 0, 512, 512); for (let k = 0; k < 240; k++) { g.fillStyle = ['rgba(255,255,255,.16)', 'rgba(60,140,215,.14)'][k % 2]; g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, 10 + rnd() * 50, 6 + rnd() * 26, rnd() * 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 26; k++) { let x = rnd() * 512, y = rnd() * 512, a = rnd() * 6.3; g.lineWidth = 0.6 + rnd() * 1.6; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { a += rnd() - 0.5; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); } g.stroke(); }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 26); t.anisotropy = 4;
        const m = add(new THREE.CircleGeometry(RIM, 48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.05, metalness: 0.35, envMap: env, envMapIntensity: 1.1, emissive: 0x0d3f7a, emissiveIntensity: 0.4 }), 0, up, 0); m.rotation.x = -PI / 2; }

    /* 얼음 폭포 */
    const falls = [], wall = [];
    const fall = (x, z, ry, w, h, scaled = true) => { if (scaled) [x, z] = at(x, z); if (!clear(x, z, w * 0.45)) return; const y = Math.max(up, ground(x, z)) - 2; falls.push(M(x, y, z, w / 20, h, 1.6, ry), M(x + Math.sin(ry) * 2.4, y, z + Math.cos(ry) * 2.4, w / 34, h * 0.7, 1.4, ry)); wall.push(M(x - Math.sin(ry) * 6, y - 3, z - Math.cos(ry) * 6, w * 0.6, h * 1.06, 7, ry)); take(x, z, w * 0.5); };
    fall(-330, -195, PI / 2, 90, 74); fall(-60, -200, -PI / 2, 70, 66); fall(150, -30, 0, 60, 60); fall(160, -280, 0, 80, 70); fall(420, 150, PI / 2, 40, 50); fall(-100, 330, 0, 80, 64); fall(420, -60, PI, 70, 60); fall(-500, 330, PI / 2, 70, 80); fall(60, 440, PI, 44, 50); fall(-330, -480, 0.4, 90, 80);
    put(curtain(rnd), iceM({ roughness: 0.1, transparent: true, opacity: 0.95 }), falls, 1200);
    put([P(new THREE.CylinderGeometry(0.86, 1.05, 1, 8, 3), 0, 0.5, 0, { grad: [0, 1, 0x3a6fae, 0xe2f4ff] })], snow, wall, 1200);

    /* 지름길 1: 얼음 기둥 사잇길의 아치, 지름길 2: 얼음 폭포 뒤에 숨은 동굴 */
    const [a1, b1] = apart(B1), [a2, b2] = apart(B2);
    for (let i = a1 + 9; i < b1 - 6; i += 12) { const f = B1.frames[i], w = f.w + 2.6; if (![-1, 1].every(s => clear(f.x + f.nx * s * w, f.z + f.nz * s * w, 1.4))) continue; const pts = Array.from({ length: 9 }, (_, k) => { const t = PI * k / 8; return new THREE.Vector3(Math.cos(t) * w, Math.sin(t) * 13 - (k % 8 ? 0 : 6), Math.sin(k * 2.1 + i) * 0.8); }); add([P(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 1.2, 6), 0, 0, 0, { grad: [0, 13, 0x4c9be0, 0xe6f9ff] })], iceM(), f.x, f.y, f.z, Math.atan2(f.tx, f.tz)); }
    const run = B2.frames.slice(a2 + 8, b2 - 7), two = { side: THREE.DoubleSide };
    tube(run, { inner: 0x5aa6e8, outer: 0x4a8fd0, band: 0x9fe0ff, thick: 5, h: 11.5, wob: 0.09, mIn: iceM({ ...two, emissiveIntensity: 0.9 }), mOut: iceM(two) });
    for (let i = 3; i < run.length - 2; i += 7) { const f = run[i]; [-1, 1].forEach(s => put(cluster(i % 2 ? 0x6a3be0 : 0x1c6fe0, 0xd6fbff), iceM({ emissive: i % 2 ? 0x5a2fd0 : 0x1a63d8, emissiveIntensity: 1 }), [M(f.x + f.nx * s * (f.w + 1.3), f.y + 0.2, f.z + f.nz * s * (f.w + 1.3), 0.3, 0.45, 0.3, i)], 300)); }
    [run[0], run[run.length - 1]].forEach((f, e) => [-1, 1].forEach(s => { const o = s * (f.w + 11), x = f.x + f.nx * o, z = f.z + f.nz * o, y = f.y - 12; if (clear(x, z, 3)) put(curtain(rnd), iceM({ roughness: 0.1 }), [M(x, y, z, 0.62, 34, 1.6, Math.atan2(f.tx, f.tz) + (e ? 0 : PI))], 700); }));
    portals([-1, 1].flatMap(s => cluster(0x3a86dc, 0xe8fbff).slice(0, 8).map(p => ({ ...p, x: p.x * 0.4 + s * 12, z: p.z * 0.5, rx: 0, rz: 0, sx: 0.8, sz: 0.8, sy: 1.15 }))).concat([P(new THREE.TorusGeometry(11.2, 0.9, 7, 24, PI), 0, 4.6, 0, { sy: 0.85, grad: [4, 13, 0x5aaeea, 0xf2fdff] })]), iceM(), [P(new THREE.OctahedronGeometry(1.5, 0), 0, 15.2, 0, { sy: 1.8, color: 0xaef2ff })], new THREE.MeshBasicMaterial({ vertexColors: true }));

    /* 얼음 궁전: 결승선 너머 */
    { const e = F[n - 1], g = [], cr = [], tw = (x, z, r, h) => { g.push(P(new THREE.CylinderGeometry(r * 0.86, r * 1.1, h, 8), x, h / 2, z, { grad: [0, h, 0x4a95dc, 0xf0fbff] }), P(new THREE.CylinderGeometry(r * 1.25, r * 0.9, 3, 8), x, h, z, { color: 0xf6fdff }), P(new THREE.ConeGeometry(r * 1.2, r * 4.6, 8), x, h + r * 2.3 + 1.4, z, { grad: [h, h + r * 5, 0x2f7de0, 0xc9f3ff] })); cr.push(P(new THREE.OctahedronGeometry(r * 0.5, 0), x, h * 0.72, z + r, { sy: 2, color: 0xffffff }), P(new THREE.OctahedronGeometry(1.2, 0), x, h + r * 4.9, z, { sy: 2, color: 0xffffff })); };
        g.push(P(new THREE.BoxGeometry(110, 26, 12), 0, 13, 18, { grad: [0, 26, 0x4a95dc, 0xe6f7ff] }), P(new THREE.CylinderGeometry(26, 32, 56, 8), 0, 28, -8, { grad: [0, 56, 0x4a95dc, 0xf0fbff] }), P(new THREE.ConeGeometry(28, 46, 8), 0, 79, -8, { grad: [56, 102, 0x2f7de0, 0xd6f7ff] }), P(new THREE.TorusGeometry(13, 2.6, 8, 24, PI), 0, 6, 25, { color: 0xf6fdff }));
        [[-56, 18, 8, 42], [56, 18, 8, 42], [-22, 24, 6, 38], [22, 24, 6, 38], [-36, -2, 7, 66], [36, -2, 7, 66], [-78, 0, 6, 28], [78, 0, 6, 28]].forEach(a => tw(...a));
        for (let k = -8; k <= 8; k++) g.push(P(new THREE.ConeGeometry(1.7, 7, 5), k * 6.4, 29, 18, { color: 0xf0fbff }));
        const door = new THREE.Mesh(new THREE.CircleGeometry(12.4, 20, 0, PI), glow(0x9fe8ff)); const ry = Math.atan2(-e.tx, -e.tz), x = e.x + e.tx * 78, z = e.z + e.tz * 78, y = e.by - 6;
        if (clear(x, z, 40)) { add(g, iceM({ emissiveIntensity: 0.7 }), x, y, z, ry, 1.15); add(cr, new THREE.MeshStandardMaterial({ color: 0x9fefff, emissive: 0x2fa0ff, emissiveIntensity: 1, roughness: 0.05 }), x, y, z, ry, 1.15); door.position.set(x - e.tx * 27.8, y + 7, z - e.tz * 27.8); door.rotation.y = ry; scene.add(door); add([P(new THREE.CylinderGeometry(112, 60, 40, 14), 0, -20, 0, { grad: [-40, 0, 0x2b62a6, 0xeaf7ff] })], snow, x + e.tx * 30, y + 0.5, z + e.tz * 30); } }

    /* 천장에서 떨어지는 얼음 조각 (길 옆에 떨어지는 장식) */
    { const N = 46, geo = new THREE.OctahedronGeometry(1, 0), inst = new THREE.InstancedMesh(geo, iceM({ vertexColors: false, color: 0xbfeeff, emissive: 0x2f8ff0 }), N), S = Array.from({ length: N }, (_, i) => ({ t: rnd() * 5, v: 0, x: 0, y: -99, z: 0, s: 0.6 + rnd() * 1.4, r: rnd() * 6 })), q = new THREE.Object3D(); inst.frustumCulled = false; scene.add(inst);
        moving.push((t, dt, cam) => { S.forEach((o, i) => { o.t -= dt; if (o.t <= 0 && o.y < -50) { const x = cam.position.x + (Math.random() - 0.5) * 240, z = cam.position.z + (Math.random() - 0.5) * 240; if (clear(x, z, 3)) Object.assign(o, { x, z, y: Math.min(150, ceil(x, z)), v: 0, floor: Math.max(up, ground(x, z)) }); else o.t = 0.4; } if (o.y > -50) { o.v += 34 * dt; o.y -= o.v * dt; if (o.y < o.floor) { o.y = -99; o.t = 1 + Math.random() * 5; } } q.position.set(o.x, o.y, o.z); q.rotation.set(o.r + t, o.r, t * 0.7); q.scale.set(o.s * 0.6, o.s * 2.2, o.s * 0.6); q.updateMatrix(); inst.setMatrixAt(i, q.matrix); }); inst.instanceMatrix.needsUpdate = true; }); }

    /* 바닥에 깔린 차가운 안개와 푸른 빛줄기 */
    const fog = []; for (let k = 0; k < 70; k++) { const f = F[Math.floor(rnd() * n)], s = rnd() < 0.5 ? -1 : 1, o = s * (f.w + 22 + rnd() * 90); fog.push([f.x + f.nx * o, Math.max(up, ground(f.x + f.nx * o, f.z + f.nz * o)) + 5, f.z + f.nz * o, 60 + rnd() * 70]); }
    mist(fog, '190,228,255', 0.3);
    const ray = new THREE.CylinderGeometry(4, 17, 150, 12, 1, true); ray.translate(0, 75, 0);
    put(ray, new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), spots(20, { r: 4, side: [4, 80], keep: false }).map(q => M(q.x, q.y - 4, q.z, 1, 1, 1, 0.9, 0.22)), 700);
}
