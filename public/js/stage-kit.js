// 신규 코스 배경이 함께 쓰는 도구: 자리 찾기 · 인스턴싱 · 동굴/파이프 · 지름길 입구 · 폭포 · 안개
import * as THREE from 'three';
import { P, mergeParts, canvasTex } from './world.js';
import { scatter, sweep } from './structures.js';
import { waterTex } from './temple.js';
import { tgNearest } from './tracks.js';

const PI = Math.PI;
/* 폭 1, 높이 1 의 물줄기: 꼭대기에서 앞(+z)으로 휘어 떨어진다 */
export function sheetGeo() {
    const g = new THREE.PlaneGeometry(1, 1, 8, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = 0.5 - p.getY(i); p.setXYZ(i, u * (1 + v * 0.18), -v, (0.25 - u * u) * 5 + Math.sqrt(v) * 5); }
    g.computeVertexNormals();
    return g;
}
/* 부드러운 동그라미: 안개·연기·빛 */
export function softTex(rgb) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d', { willReadFrequently: true }), r = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    r.addColorStop(0, `rgba(${rgb},.9)`); r.addColorStop(0.5, `rgba(${rgb},.35)`); r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return canvasTex(c);
}

export function stageKit(ctx) {
    const { scene, cfg, F, roads, ground, clear, env, lod, rnd, moving } = ctx, K = cfg.layout.scale || 1, n = F.length, d = new THREE.Object3D(), taken = [];
    const M = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => { d.position.set(x, y, z); d.rotation.set(rx, ry, rz, 'YXZ'); d.scale.set(sx, sy, sz); d.updateMatrix(); return d.matrix.clone(); };
    const mat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMap: env, envMapIntensity: 0.25, ...o });
    const glow = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o }), glowV = () => new THREE.MeshBasicMaterial({ vertexColors: true });
    const geoOf = g => (Array.isArray(g) ? mergeParts(g) : g);
    const put = (g, m, list, far = 700) => { if (list.length) scatter(scene, geoOf(g), m, list.map(o => (o.m ? o : { m: o })), far, lod); };
    const add = (g, m, x = 0, y = 0, z = 0, ry = 0, s = 1, shadow = false) => { const o = new THREE.Mesh(geoOf(g), m); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(s); o.castShadow = shadow; scene.add(o); return o; };
    const near = (x, z, y) => tgNearest(F, x * K, z * K, y);
    /* 반경 r 안을 지나는 도로의 가장 높은/낮은 높이 */
    const roadY = (x, z, r) => { let hi = -1e9, lo = 1e9; roads.forEach(R => R.frames.forEach(f => { if (Math.hypot(f.x - x, f.z - z) < r + f.w) { hi = Math.max(hi, f.by); lo = Math.min(lo, f.by); } })); return { hi, lo }; };
    const take = (x, z, r) => taken.push([x, z, r]), free = (x, z, r) => clear(x, z, r) && !taken.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + r);
    /* 도로 옆 빈자리 찾기. r: 필요한 반지름, side: 도로 가장자리에서의 거리 [최소, 최대], range: 프레임 구간 */
    const spots = (count, { r = 6, side = [8, 50], range = [0, n], dry = true, keep = true, tries = 14, ok = null } = {}) => {
        const out = [];
        for (let t = 0; t < count * tries && out.length < count; t++) {
            const f = F[Math.min(n - 1, Math.floor(range[0] + rnd() * (range[1] - range[0])))], s = rnd() < 0.5 ? -1 : 1, o = s * (f.w + side[0] + rnd() * (side[1] - side[0])), x = f.x + f.nx * o, z = f.z + f.nz * o;
            if (!free(x, z, r)) continue;
            const y = ground(x, z); if (dry && cfg.water && y < cfg.water + 0.3) continue;
            const q = { x, y, z, f, s, face: Math.atan2(-f.nx * s, -f.nz * s) };
            if (ok && !ok(q)) continue;
            if (keep) take(x, z, r); out.push(q);
        }
        return out;
    };
    /* 길을 감싸는 굴·파이프. run: 프레임 배열 */
    const tube = (run, { w = 1.5, h = 11, thick = 2, inner, outer, band, wob = 0, mIn, mOut }) => {
        const N = 14, arch = (a, b, k0) => (f, i) => Array.from({ length: N + 1 }, (_, k) => { const t = PI * k / N, j = 1 + k0 * Math.sin(k * 2.7 + i * 1.9); return [Math.cos(t) * (f.w + a) * j, Math.pow(Math.sin(t), 0.55) * b * j - (k % N ? 0 : 1.5)]; });
        const two = { side: THREE.DoubleSide };
        const a = new THREE.Mesh(sweep(run, arch(w, h, wob * 0.2), (k, i) => (band && i % 4 === 0 ? band : inner)), mIn || mat(two)); a.receiveShadow = true;
        const b = new THREE.Mesh(sweep(run, arch(w + thick, h + thick, wob), () => outer), mOut || mat({ ...two, flatShading: wob > 0 })); b.castShadow = true;
        scene.add(a, b);
        [run[0], run[run.length - 1]].forEach(f => {                      // 입구 테두리
            const A = arch(w - 0.1, h - 0.1, 0)(f, 0), B = arch(w + thick + 0.8, h + thick + 1, wob)(f, 0), s = new THREE.Shape(A.map(p => new THREE.Vector2(...p)).concat(B.reverse().map(p => new THREE.Vector2(...p))));
            const g = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }); g.translate(0, 0, -0.8);
            add([P(g, 0, 0, 0, { color: band || outer })], mOut || mat(), f.x, f.y, f.z, Math.atan2(f.tx, f.tz) + PI);
        });
    };
    /* 지름길이 본도로에서 완전히 떨어져 있는 구간 [시작, 끝] */
    const apart = (B, extra = 4) => {
        const ok = B.frames.map(f => !F.some(g => Math.abs(g.by - f.by) < 9 && Math.hypot(g.x - f.x, g.z - f.z) < g.w + f.w + extra)), a = ok.indexOf(true);
        return [a, ok.lastIndexOf(true)];
    };
    /* 지름길 입구와 출구에 세우는 테마 관문 (글자 없음) */
    const portals = (parts, m, glowParts, gm) => roads.slice(1).forEach(B => { const [a, b] = apart(B); [a + 1, b - 1].forEach(i => { const f = B.frames[i], ry = Math.atan2(f.tx, f.tz); add(parts, m, f.x, f.y, f.z, ry, 1, true); if (glowParts) add(glowParts, gm, f.x, f.y, f.z, ry); }); });
    /* 흐르는 폭포(물·용암): list = 행렬 */
    const falls = (list, tex, speed = 0.55, opacity = 0.86) => {
        if (!list.length) return;
        tex.repeat.set(1, 1.6);
        put(sheetGeo(), new THREE.MeshBasicMaterial({ map: tex, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: opacity === 1 }), list, 1300);
        moving.push((t, dt) => { tex.offset.y = (tex.offset.y + dt * speed) % 1; });
    };
    /* 떠다니는 안개·연기. list: [x, y, z, 크기], rise > 0 이면 위로 피어오른다 */
    const mist = (list, rgb, opacity = 0.35, rise = 0, blend = THREE.NormalBlending) => {
        const map = softTex(rgb), S = list.map(([x, y, z, s], i) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, opacity, depthWrite: false, blending: blend })); o.position.set(x, y, z); o.scale.set(s, s * (rise ? 1 : 0.5), 1); scene.add(o); return { o, x, y, z, s, p: i * 0.37 }; });
        moving.push((t, dt, cam) => S.forEach(q => {
            q.o.visible = Math.abs(q.x - cam.position.x) + Math.abs(q.z - cam.position.z) < 900; if (!q.o.visible) return;
            if (rise) { const u = (t * 0.22 + q.p) % 1; q.o.position.set(q.x + Math.sin(q.p * 9 + t * 0.4) * q.s * u * 0.4, q.y + u * rise, q.z); q.o.scale.setScalar(q.s * (0.35 + u)); q.o.material.opacity = opacity * Math.sin(PI * Math.min(1, u * 1.05)); }
            else q.o.position.x = q.x + Math.sin(t * 0.12 + q.p * 7) * q.s * 0.25;
        }));
    };
    return { K, M, mat, glow, glowV, put, add, near, roadY, take, free, spots, tube, apart, portals, falls, mist, waterTex, softSprite: softTex('255,255,255'), at: (x, z) => [x * K, z * K] };
}
