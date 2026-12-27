// 신규 코스(21~24)의 배경을 맵별 모듈로 넘긴다. 스카이 테라스(20)는 temple.js 를 함께 쓴다
import * as THREE from 'three';
import { P } from './world.js';
import { templeArch } from './temple.js';
import { stageKit } from './stage-kit.js';
import { forest } from './stage-forest.js';
import { ice } from './stage-ice.js';
import { fire } from './stage-fire.js';
import { space } from './stage-space.js';

const STAGES = { forest, ice, fire, space };
export function buildStage(name, ctx) { STAGES[name](ctx, stageKit(ctx)); }

/* 스카이 테라스의 지름길: 1) 공중 정원 다리 — 꽃 화단과 덩굴 아치, 2) 성벽 아치 통로 — 좁은 돌 회랑 */
export function buildTerrace(ctx) {
    const { scene, cfg, F, main, roads, clear, env, rnd } = ctx, { M, mat, put, add, tube, apart } = stageKit(ctx), [G, W] = roads.slice(1), PI = Math.PI, head = f => Math.atan2(f.tx, f.tz);
    main.railMask && [G, W].forEach(B => { const [a, b] = apart(B, 7); [a, b].forEach(i => { const f = B.frames[i], g = templeArch(f.w, env); g.scale.setScalar(0.82); g.scale.x = 1; g.position.set(f.x, f.y, f.z); g.rotation.y = head(f) + PI; scene.add(g); }); });
    const stone = mat({ roughness: 0.6, emissive: 0x39425f, emissiveIntensity: 0.5 }), leaf = mat({ flatShading: true }), [a, b] = apart(G), beds = [];
    for (let i = a + 2; i < b - 1; i += 2) { const f = G.frames[i]; [-1, 1].forEach(s => { const o = s * (f.w + 3.6), x = f.x + f.nx * o, z = f.z + f.nz * o; if (clear(x, z, 2.4)) beds.push(M(x, f.y, z, 1, 1, 1, head(f) + (s > 0 ? PI : 0))); }); }
    put([P(new THREE.BoxGeometry(4.4, 1.6, 10.6), 0, -0.6, 0, { color: 0xf6f3ee }), P(new THREE.BoxGeometry(4.8, 0.4, 10.8), 0, 0.3, 0, { color: 0xe2b14c })], stone, beds, 600);
    put(Array.from({ length: 15 }, (_, k) => [P(new THREE.IcosahedronGeometry(0.95 + (k % 3) * 0.3, 0), (k % 3 - 1) * 1.2, 1, -4.4 + k * 0.62, { grad: [0.2, 2, 0x2f8f46, 0x9be36a] }), P(new THREE.OctahedronGeometry(0.42, 0), (k % 4 - 1.5) * 1, 2.1 + (k % 2) * 0.4, -4.5 + k * 0.64, { color: [0xff8fc0, 0xffe27a, 0xffffff, 0x9fb8ff][k % 4] })]).flat(), leaf, beds, 480);
    for (let i = a + 9; i < b - 8; i += 8) { const f = G.frames[i], w = f.w + 2.4, parts = [], vine = []; [-1, 1].forEach(s => [-2, 2].forEach(z => parts.push(P(new THREE.CylinderGeometry(0.5, 0.6, 12, 8), s * w, 5, z, { color: 0xf6f3ee }), P(new THREE.BoxGeometry(1.6, 0.5, 1.6), s * w, 11, z, { color: 0xe2b14c })))); [-2, 2].forEach(z => parts.push(P(new THREE.BoxGeometry(w * 2 + 3, 0.8, 0.8), 0, 11.7, z, { color: 0xf6f3ee }))); for (let k = -5; k <= 5; k++) { parts.push(P(new THREE.BoxGeometry(0.5, 0.5, 6), k * w / 5, 12.3, 0, { color: 0xe6ebfa })); vine.push(P(new THREE.IcosahedronGeometry(1.2 + rnd() * 0.7, 0), k * w / 5, 12.8 + rnd() * 0.5, (rnd() - 0.5) * 3.5, { color: k % 2 ? 0xf09ac8 : 0x5fb84e })); } add(parts, stone, f.x, f.y, f.z, head(f), 1, true); add(vine, leaf, f.x, f.y, f.z, head(f)); }
    const [c, d] = apart(W), mid = Math.round((c + d) / 2), L = Math.min(17, Math.floor((d - c) / 2) - 8), run = W.frames.slice(mid - L, mid + L), two = { side: THREE.DoubleSide };
    tube(run, { inner: 0xc9cce0, outer: 0xf1eee9, band: 0xe2b14c, thick: 2.4, h: 11.5, mIn: mat(two), mOut: mat({ ...two, emissive: 0x39425f, emissiveIntensity: 0.4 }) });
    put([P(new THREE.BoxGeometry(2.4, 4.6, 4.6), 0, 0, 0, { color: 0xf6f3ee }), P(new THREE.BoxGeometry(2.8, 0.5, 5), 0, 2.5, 0, { color: 0xe2b14c })], stone, run.flatMap((f, i) => (i % 2 ? [] : [-1, 1].map(s => M(f.x + f.nx * s * (f.w + 2), f.y + 11.8, f.z + f.nz * s * (f.w + 2), 1, 1, 1, head(f))))), 700);
    put([P(new THREE.OctahedronGeometry(0.8, 0), 0, 0, 0, { sy: 1.8, color: 0x8fe4ff })], new THREE.MeshBasicMaterial({ vertexColors: true }), run.flatMap((f, i) => (i % 4 ? [] : [-1, 1].map(s => M(f.x + f.nx * s * (f.w + 0.8), f.y + 5.6, f.z + f.nz * s * (f.w + 0.8))))), 300);
}
