// 아이템전 화면: 상자, 날아가는 것, 차에 걸린 효과, 파티클. 판정에는 관여하지 않는다
import * as THREE from 'three';
import { ParticleSystem } from './world.js';
import { itemModel, animateModel, boxModel } from './item-models.js';

const { PI } = Math, rnd = (a, b) => a + Math.random() * (b - a);
const HUES = { missile: [1, 0.5, 0.2], bolt: [1, 0.88, 0.3], bomb: [0.75, 0.35, 1], snow: [0.75, 0.92, 1], shield: [0.35, 0.8, 1], super: [1, 0.5, 0.12], warp: [0.6, 0.45, 1], magnet: [1, 0.35, 0.6], ghost: [0.7, 0.8, 1], slick: [0.2, 0.95, 0.6], ice: [0.45, 0.8, 1], star: [1, 0.82, 0.25] };
const add = (color, opacity, side = THREE.DoubleSide) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side, fog: false });

/* 바닥에 깔린 물건의 남은 시간을 보여 주는 고리 */
const timerRing = color => new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-PI / 2), new THREE.ShaderMaterial({
    uniforms: { uP: { value: 1 }, uC: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform float uP; uniform vec3 uC; varying vec2 vP; void main(){ float a = atan(vP.x, vP.y) / 6.28318 + .5; gl_FragColor = vec4(a < uP ? uC : vec3(.06,.08,.18), a < uP ? .95 : .45); }'
}));
/* 지그재그 번개 줄기 */
function boltGeo(h) {
    const pos = [], n = 9;
    let x = 0, z = 0;
    const pts = Array.from({ length: n + 1 }, (_, i) => { const p = [x, h * (1 - i / n), z]; x = i > n - 2 ? 0 : rnd(-3, 3); z = i > n - 2 ? 0 : rnd(-3, 3); return p; });
    pts[0][0] = rnd(-4, 4);
    for (let i = 0; i < n; i++) for (const [dx, dz] of [[1, 0], [0, 1]]) { const a = pts[i], b = pts[i + 1], w = 0.5 * (1 - i / n) + 0.2, A = [a[0] - dx * w, a[1], a[2] - dz * w], B = [a[0] + dx * w, a[1], a[2] + dz * w], C = [b[0] + dx * w, b[1], b[2] + dz * w], D = [b[0] - dx * w, b[1], b[2] - dz * w]; pos.push(...A, ...B, ...C, ...A, ...C, ...D); }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}

export class ItemView {
    /* carOf(id) → 화면에 그려진 차 (THREE.Object3D) 또는 null */
    constructor(scene, engine, uniforms, carOf) {
        Object.assign(this, { scene, E: engine, carOf });
        this.root = new THREE.Group(); scene.add(this.root);
        this.glow = new ParticleSystem(420, true, uniforms); this.dust = new ParticleSystem(240, false, uniforms);
        scene.add(this.glow.points, this.dust.points);
        const kit = boxModel(), n = Math.max(1, engine.boxes.length);
        this.cubes = new THREE.InstancedMesh(kit.cube, kit.cubeMat, n); this.rings = new THREE.InstancedMesh(kit.ring, kit.ringMat, n);
        this.cubes.frustumCulled = this.rings.frustumCulled = false;
        this.root.add(this.cubes, this.rings);
        this.grow = new Float32Array(n);
        this.pool = {}; this.live = new Map(); this.shots = []; this.auras = new Map(); this.ghosts = new Map(); this.skins = new Map();
        this.kit = {                                                // 짧은 효과에 쓰는 모양은 한 번만 만든다
            bolts: [0, 1, 2].map(() => boltGeo(46)), ring: new THREE.RingGeometry(0.82, 1, 48).rotateX(-PI / 2), ball: new THREE.SphereGeometry(1, 20, 14),
            spike: new THREE.ConeGeometry(0.55, 2.6, 5).translate(0, 1.1, 0), star: new THREE.OctahedronGeometry(0.3), cone: new THREE.ConeGeometry(0.5, 3.4, 12, 1, true).rotateX(-PI / 2).translate(0, 0, -1.7)
        };
        this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.V = new THREE.Vector3(); this.S = new THREE.Vector3(); this.EU = new THREE.Euler();
        this.fxT = 0; this.wasOn = {};
    }
    puff(sys, n, x, y, z, v, life, size, c, a = 1, grow = -0.4, grav = 0.02) { for (let i = 0; i < n; i++) { const w = rnd(0, 6.283), s = v * rnd(0.35, 1.2); sys.emit(x, y, z, Math.cos(w) * s, rnd(-0.1, 1) * v, Math.sin(w) * s, life * rnd(0.7, 1.3), size * rnd(0.7, 1.3), ...c, a, grow, grav); } }

    /* ───────── 물체: 다 쓴 모델은 모아 두었다가 다시 쓴다 ───────── */
    take(kind) {
        const free = (this.pool[kind] = this.pool[kind] || []).pop();
        if (free) { free.visible = true; return free; }
        const g = new THREE.Group(), m = itemModel(kind);
        g.userData.model = m; g.add(m);
        if (kind === 'bomb' || kind === 'slick') { const r = timerRing(kind === 'bomb' ? 0xff5ad0 : 0x3dffb0); g.userData.ring = r; g.add(r); }
        this.root.add(g);
        return g;
    }
    give(kind, g) { g.visible = false; this.pool[kind].push(g); }
    /* 잠깐 나타났다 사라지는 모양. run(진행 0~1, mesh) */
    shot(geo, mat, time, x, y, z, run) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); this.root.add(m); this.shots.push({ m, t: 0, time, run }); run(0, m); return m; }

    objects(T, dt) {
        const E = this.E, tick = (this.smokeT = (this.smokeT || 0) + dt) > 0.022;
        if (tick) this.smokeT = 0;
        this.live.forEach((g, id) => { if (!E.objs.has(id)) { this.give(g.userData.kind, g); this.live.delete(id); } });
        E.objs.forEach(o => {
            let g = this.live.get(o.oid);
            if (!g) { g = this.take(o.item); g.userData.kind = o.item; g.scale.setScalar(1); g.rotation.set(0, 0, 0); this.live.set(o.oid, g); }
            const m = g.userData.model, ring = g.userData.ring, age = Math.max(0, T - o.born), left = o.end - T;
            g.position.set(o.x, o.y, o.z);
            animateModel(m, T);
            if (o.item === 'missile') {
                const h = o.h || [Math.sin(o.dir), 0, Math.cos(o.dir)];
                g.rotation.set(-Math.asin(Math.max(-1, Math.min(1, h[1]))), Math.atan2(h[0], h[2]), 0, 'YXZ'); m.rotation.z = T * 6;
                if (tick) this.dust.emit(o.x - h[0] * 2.4 + rnd(-0.2, 0.2), o.y - h[1] * 2.4, o.z - h[2] * 2.4 + rnd(-0.2, 0.2), 0, 0.02, 0, 22, 0.6, 0.9, 0.9, 0.95, 0.26, 2, 0);
                this.glow.emit(o.x - h[0] * 2, o.y, o.z - h[2] * 2, -h[0] * 0.3, 0, -h[2] * 0.3, 7, 0.9, 1, 0.55, 0.15, 0.7, -0.5, 0);
            } else if (o.item === 'snow') {
                const s = o.r / 1.25 * Math.min(1, 0.35 + age * 2.2);
                g.scale.setScalar(s); g.position.y = o.y + 1.25 * s; g.rotation.set(T * o.v / o.r, o.dir, 0, 'YXZ');
                if (Math.random() < dt * 50) this.puff(this.dust, 1, o.x - Math.sin(o.dir) * 2, o.y + 0.5, o.z - Math.cos(o.dir) * 2, 0.12, 30, 1.6, [0.95, 0.98, 1], 0.7, 2, 0);
            } else {
                const pop = Math.min(1, age * 4), size = o.item === 'bomb' ? 1.25 : o.r / 1.45, blink = left < 3 && Math.sin(left * 14) > 0.3 ? 0.8 : 1;
                m.scale.setScalar(size * pop * blink);
                m.position.y = o.item === 'bomb' ? 2 + Math.sin(T * 3) * 0.25 : 0.02; m.rotation.y = T * (o.item === 'bomb' ? 1.8 : 0.5);
                ring.scale.setScalar(o.item === 'bomb' ? o.r : o.r * 1.12); ring.position.y = 0.09; ring.material.uniforms.uP.value = Math.max(0, left / (o.end - o.born));
            }
        });
    }
    boxesUpdate(T, dt) {
        const B = this.E.boxes, { M, Q, V, S, EU } = this;
        B.forEach((b, i) => {
            const on = b.off <= T && !(b.ask > T), g = this.grow[i] += ((on ? 1 : 0) - this.grow[i]) * Math.min(1, dt * (on ? 7 : 16)), up = 2.25 + Math.sin(T * 2.2 + i) * 0.3;
            Q.setFromEuler(EU.set(0.35 + Math.sin(T + i) * 0.12, T * 1.5 + i * 0.7, 0.2));
            this.cubes.setMatrixAt(i, M.compose(V.set(b.x, b.y + up, b.z), Q, S.setScalar(Math.max(0.001, g * (g > 0.98 ? 1 : 1.15)))));
            this.rings.setMatrixAt(i, M.compose(V.set(b.x, b.y + 0.12, b.z), Q.identity(), S.setScalar(Math.max(0.001, g * (0.95 + 0.12 * Math.sin(T * 4 + i))))));
        });
        this.cubes.instanceMatrix.needsUpdate = this.rings.instanceMatrix.needsUpdate = true;
    }

    /* ───────── 차에 걸린 효과 ───────── */
    aura(id) {
        let a = this.auras.get(id);
        if (a) return a;
        a = { g: new THREE.Group(), part: {} };
        this.root.add(a.g); this.auras.set(id, a);
        return a;
    }
    part(a, kind) {
        if (a.part[kind]) return a.part[kind];
        let m;
        if (kind === 'shield') { m = itemModel('shield'); m.children[0].visible = false; m.scale.set(2.15, 1.75, 2.35); m.position.y = 1.5; }
        else if (kind === 'star') { m = new THREE.Group(); for (let i = 0; i < 6; i++) { const s = itemModel('star'); s.scale.setScalar(0.36); m.add(s); } m.add(new THREE.Mesh(this.kit.ball, add(0xffc12e, 0.14, THREE.BackSide))); m.children[6].scale.set(3, 2.3, 3.3); m.children[6].position.y = 1.4; }
        else if (kind === 'super') { m = new THREE.Group(); [-0.85, 0, 0.85].forEach((x, i) => { const c = new THREE.Mesh(this.kit.cone, add(i === 1 ? 0xffe08a : 0xff4a12, 0.75)); c.position.set(x, 0.85, -2); m.add(c); }); }
        else if (kind === 'frost') { const mat = new THREE.MeshPhongMaterial({ color: 0x8fd6ff, emissive: 0x2f7fd0, specular: 0xffffff, shininess: 120, flatShading: true, transparent: true, opacity: 0.85 }); m = new THREE.Group(); for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(this.kit.spike, mat), w = i * 0.9; s.position.set(Math.cos(w) * 1.75, 0, Math.sin(w) * 2.3); s.rotation.set(Math.sin(w) * 0.5, 0, -Math.cos(w) * 0.5); s.scale.setScalar(rnd(0.6, 1)); m.add(s); } }
        else if (kind === 'stun') { m = new THREE.Group(); for (let i = 0; i < 4; i++) m.add(new THREE.Mesh(this.kit.star, new THREE.MeshBasicMaterial({ color: 0xffe14a }))); }
        else if (kind === 'magnet') { m = itemModel('magnet'); m.scale.setScalar(0.75); m.position.set(0, 1.5, 3.1); m.rotation.x = -PI / 2; }
        a.g.add(m);
        return (a.part[kind] = m);
    }
    /* 유령: 차의 재질을 반투명한 복제본으로 잠시 바꿔 끼운다. 끝나면 원래 재질을 그대로 되돌린다 */
    ghost(id, car, on) {
        const had = this.ghosts.get(id);
        if (on && !had && car) {
            const list = [];
            car.traverse(o => {
                if (!o.isMesh || !o.material) return;
                const swap = m => { let c = this.skins.get(m); if (!c) { c = m.clone(); c.transparent = true; c.opacity = m.opacity * 0.34; c.depthWrite = false; c.userData = {}; this.skins.set(m, c); } return c; };
                list.push([o, o.material, o.castShadow]);
                o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material); o.castShadow = false;
            });
            this.ghosts.set(id, list);
        } else if (!on && had) { had.forEach(([o, m, s]) => { o.material = m; o.castShadow = s; }); this.ghosts.delete(id); }
    }
    racers(T, dt) {
        const tick = (this.fxT += dt) > 0.03;
        if (tick) this.fxT = 0;
        this.E.racers.forEach(r => {
            const car = this.carOf(r.id), st = r.st, on = { shield: st.shield > T, star: st.star > T, super: st.super > T, magnet: st.magnet > T, frost: st.badEnd > T && st.bad === 'frost', stun: st.badEnd > T && st.bad === 'stun' };
            const ghost = !!car && st.ghost > T;
            if (ghost || this.ghosts.has(r.id)) this.ghost(r.id, car, ghost);
            if (!car || !car.visible) { const a = this.auras.get(r.id); if (a) a.g.visible = false; return; }
            const any = ghost || Object.values(on).some(Boolean) || st.badEnd > T, had = this.auras.get(r.id);
            const p = car.position, s = Math.sin(car.rotation.y), c = Math.cos(car.rotation.y);
            // 맞은 차는 제자리에서 돌거나 흔들린다 (그림만. 실제 주행 방향은 그대로)
            if (st.badEnd > T) {
                const u = Math.min(1, (T - st.badT) / Math.max(0.01, st.badEnd - st.badT)), e = 1 - (1 - u) ** 3;
                if (st.bad === 'stun') { car.rotation.y += e * PI * 4; car.position.y += Math.sin(Math.min(1, u * 2.2) * PI) * 1.5; }
                else if (st.bad === 'slip') car.rotation.y += Math.sin(u * PI * 3) * 0.75 * (1 - u);
                else if (st.bad === 'shock') car.position.x += rnd(-0.09, 0.09);
            }
            if (!any && !had) return;
            const a = this.aura(r.id);
            a.g.visible = any; a.g.position.copy(p); a.g.rotation.y = Math.atan2(s, c);
            Object.keys(on).forEach(k => { if (on[k]) this.part(a, k).visible = true; else if (a.part[k]) a.part[k].visible = false; });
            if (!any) return;
            if (on.shield) { animateModel(a.part.shield, T); const left = st.shield - T; a.part.shield.scale.y = 1.75 * (left < 1.5 && Math.sin(T * 26) > 0 ? 0.93 : 1); }
            if (on.star) a.part.star.children.forEach((m, i) => { if (i > 5) return; const w = T * 3.4 + i * PI / 3; m.position.set(Math.cos(w) * 2.7, 1.5 + Math.sin(T * 5 + i) * 0.6, Math.sin(w) * 2.9); m.rotation.y = -w; });
            if (on.super) a.part.super.children.forEach((m, i) => m.scale.set(1, 1, rnd(0.8, 1.5) * (i === 1 ? 1.25 : 1)));
            if (on.stun) a.part.stun.children.forEach((m, i) => { const w = T * 6 + i * PI / 2; m.position.set(Math.cos(w) * 1.3, 4, Math.sin(w) * 1.3); m.rotation.y = T * 5; });
            if (on.magnet) animateModel(a.part.magnet, T);
            if (!tick) return;
            const G = this.glow, at = (lx, ly, lz) => [p.x + lx * c + lz * s, p.y + ly, p.z - lx * s + lz * c];
            if (on.super) for (let i = 0; i < 3; i++) G.emit(...at(rnd(-0.9, 0.9), rnd(0.5, 1.3), -3), -s * 0.5 + rnd(-0.08, 0.08), rnd(0, 0.08), -c * 0.5 + rnd(-0.08, 0.08), 20, 1.3, 1, rnd(0.25, 0.75), 0.08, 0.8, -0.5, 0);
            if (on.star) { const hue = new THREE.Color().setHSL((T * 0.7) % 1, 1, 0.6); G.emit(...at(rnd(-1.6, 1.6), rnd(0.2, 2.4), rnd(-2.6, 0)), 0, 0.05, 0, 26, 0.8, hue.r, hue.g, hue.b, 0.9, -0.5, 0); }
            if (ghost) G.emit(...at(rnd(-1.4, 1.4), rnd(0.2, 1.8), rnd(-2.4, 1)), 0, 0.05, 0, 34, 1, 0.55, 0.7, 1, 0.3, 0.8, 0);
            if (st.badEnd > T && st.bad === 'shock') G.emit(...at(rnd(-1.5, 1.5), rnd(0.3, 2.6), rnd(-2, 2)), rnd(-0.15, 0.15), rnd(-0.1, 0.2), rnd(-0.15, 0.15), 8, 0.9, 1, 0.92, 0.4, 1, -0.6, 0);
            if (on.frost && Math.random() < 0.5) this.dust.emit(...at(rnd(-1.6, 1.6), rnd(0.3, 2), rnd(-2, 2)), 0, 0.03, 0, 30, 0.8, 0.85, 0.95, 1, 0.6, 1, 0);
            if (on.magnet) { const t = this.carOf(st.target); if (t) { const u = Math.random(), q = at(0, 1.5, 3.4); G.emit(q[0] + (t.position.x - q[0]) * u, q[1] + (t.position.y + 1 - q[1]) * u + Math.sin(u * PI) * 1.5, q[2] + (t.position.z - q[2]) * u, 0, 0, 0, 14, 1.1, 1, 0.4, 0.7, 0.9, -0.4, 0); } }
        });
    }

    /* ───────── 사건이 일어난 순간 ───────── */
    on(e) {
        const at = id => { const c = this.carOf(id); if (c) return c.position; const r = this.E.racers.get(id); return r || { x: 0, y: -99, z: 0 }; }, G = this.glow, K = this.kit;
        if (e.k === 'g') { const b = this.E.boxes[e.box]; if (b) { [[0.3, 0.8, 1], [1, 0.45, 0.85], [1, 0.9, 0.3]].forEach(c => this.puff(G, 7, b.x, b.y + 2.2, b.z, 0.34, 24, 0.9, c)); this.ring(b.x, b.y + 0.3, b.z, 5, 0x8fd8ff, 0.35); } }
        else if (e.k === 'u') {
            const p = at(e.by), c = HUES[e.item];
            if (e.item === 'warp') { this.portal(...e.from, 0); this.portal(e.to.x, e.to.y, e.to.z, 0.12); this.puff(G, 14, e.from[0], e.from[1] + 1.4, e.from[2], 0.3, 26, 1, c); }
            else if (e.item === 'ice') this.freeze(p);
            else if (e.item !== 'missile') { this.puff(G, 10, p.x, p.y + 1.3, p.z, 0.3, 22, 0.9, c); if (e.until) this.ring(p.x, p.y + 0.4, p.z, 6, new THREE.Color(...c), 0.4); }
        } else if (e.k === 'h') {
            const p = at(e.to);
            if (e.a === 'bolt' && e.r !== 'done') this.strike(p);
            if (e.r === 'shield') { this.puff(G, 26, p.x, p.y + 1.6, p.z, 0.5, 28, 1, [0.4, 0.85, 1], 1, -0.5, 0.03); this.shot(K.ball, add(0x7fdcff, 0.7), 0.35, p.x, p.y + 1.4, p.z, (u, m) => { m.scale.setScalar(2.6 + u * 3.2); m.material.opacity = 0.6 * (1 - u); }); }
            else if (e.r === 'pet') { this.puff(G, 22, p.x, p.y + 1.6, p.z, 0.46, 26, 1, [0.25, 1, 0.75], 1, -0.4, 0.03); this.puff(this.dust, 8, p.x, p.y + 1, p.z, 0.2, 30, 1.4, [0.58, 0.53, 0.44], 0.7, 1, 0); this.shot(K.ball, add(0x39c9a0, 0.7), 0.35, p.x, p.y + 1.4, p.z, (u, m) => { m.scale.setScalar(2.6 + u * 2.6); m.material.opacity = 0.6 * (1 - u); }); }
            else if (e.r === 'star') this.puff(G, 12, p.x, p.y + 1.6, p.z, 0.4, 22, 1, HUES.star);
            else if (e.r === 'hit') {
                if (e.a === 'missile' || e.a === 'bomb') this.boom(p, HUES[e.a]);
                else this.puff(e.a === 'snow' ? this.dust : G, e.a === 'snow' ? 18 : 8, p.x, p.y + 1, p.z, 0.42, 30, 1.3, HUES[e.a], 0.95, 0.2, 0.025);
            }
        } else if (e.k === 'x') {
            const o = this.E.objs.get(e.oid) || (this.live.get(e.oid) || {}).position;
            if (o && (e.why === 'wall' || e.why === 'end') && this.live.has(e.oid)) this.puff(this.live.get(e.oid).userData.kind === 'snow' ? this.dust : G, 18, o.x, o.y + 1.2, o.z, 0.4, 30, 1.4, [0.9, 0.96, 1], 0.9, 0.4, 0.03);
            else if (o && e.why === 'star') this.puff(G, 14, o.x, o.y + 1, o.z, 0.4, 24, 1, HUES.star);
        }
    }
    ring(x, y, z, size, color, time) { this.shot(this.kit.ring, add(color, 0.9), time, x, y, z, (u, m) => { m.scale.setScalar(1 + size * u); m.material.opacity = 0.85 * (1 - u); }); }
    boom(p, c) {
        const { x, y, z } = p;
        this.puff(this.glow, 30, x, y + 1, z, 0.55, 26, 1.5, c, 1, -0.4, 0.025); this.puff(this.dust, 10, x, y + 1, z, 0.22, 44, 2.4, [0.35, 0.33, 0.4], 0.55, 2, -0.004);
        this.shot(this.kit.ball, add(new THREE.Color(...c), 0.8), 0.32, x, y + 1.2, z, (u, m) => { m.scale.setScalar(1 + 4.2 * (1 - (1 - u) ** 2)); m.material.opacity = 0.75 * (1 - u); });
        this.ring(x, y + 0.3, z, 9, new THREE.Color(...c), 0.45);
    }
    strike(p) {
        const { x, y, z } = p, g = this.kit.bolts[Math.floor(Math.random() * 3)];
        [[0xfff6c0, 1, 1], [0x7fc8ff, 0.5, 2.3]].forEach(([c, o, w]) => this.shot(g, add(c, o), 0.36, x, y, z, (u, m) => { m.scale.set(w, 1, w); m.material.opacity = o * (u < 0.3 || (u > 0.42 && u < 0.7) ? 1 : 0.25) * (1 - u * 0.6); }));
        this.ring(x, y + 0.3, z, 7, 0xffe066, 0.4); this.puff(this.glow, 8, x, y + 0.8, z, 0.5, 12, 0.6, [1, 0.8, 0.3], 0.8);
    }
    freeze(p) {
        const { x, y, z } = p, q = this.E.W.query(x, z, y + 1), gy = q.off ? y : q.y;
        this.ring(x, gy + 0.25, z, 47, 0x7fd0ff, 0.7);
        const mat = new THREE.MeshPhongMaterial({ color: 0x9fdcff, emissive: 0x2f86d8, specular: 0xffffff, shininess: 120, flatShading: true, transparent: true, opacity: 0.8 });
        for (let i = 0; i < 16; i++) {
            const w = i * 0.785 + (i > 7 ? 0.4 : 0), d = i > 7 ? 26 : 12, sx = x + Math.cos(w) * d, sz = z + Math.sin(w) * d, s = this.E.W.query(sx, sz, y + 1);
            if (s.off || Math.abs(s.y - gy) > 5) continue;
            const m = this.shot(this.kit.spike, mat, 1.1, sx, s.y, sz, (u, o) => { const k = Math.max(0, Math.min(1, u * 7 - d / 13)); o.scale.set(k * 1.3, Math.max(0.01, k * (1 - Math.max(0, u - 0.7) * 3.3) * 1.1), k * 1.3); });
            m.rotation.set(Math.sin(w) * 0.4, 0, -Math.cos(w) * 0.4);
        }
        this.puff(this.dust, 24, x, y + 1, z, 0.9, 40, 1.8, [0.8, 0.93, 1], 0.7, 1.6, 0);
    }
    portal(x, y, z, wait) {
        const g = itemModel('warp');
        g.position.set(x, y + 2.2, z); this.root.add(g);
        this.shots.push({ m: g, t: -wait, time: 0.85, run: (u, m) => { m.scale.setScalar(Math.max(0.001, Math.sin(Math.min(1, u * 1.15) * PI) * 2.3)); animateModel(m, u * 6); if (this.cam) m.quaternion.copy(this.cam.quaternion); } });
    }

    update(T, dt, cam) {
        this.cam = cam;
        this.boxesUpdate(T, dt); this.objects(T, dt); this.racers(T, dt);
        this.shots = this.shots.filter(s => {
            s.t += dt;
            if (s.t < s.time) { if (s.t >= 0) s.run(s.t / s.time, s.m); return true; }
            this.root.remove(s.m);
            if (s.m.material) s.m.material.dispose();
            return false;
        });
        this.glow.update(dt * 60); this.dust.update(dt * 60);
    }
    dispose() {
        [...this.ghosts.keys()].forEach(id => this.ghost(id, null, false));
        this.skins.forEach(m => m.dispose());
        [...this.kit.bolts, ...Object.values(this.kit).filter(g => g.dispose)].forEach(g => g.dispose());
        // 나머지는 장면을 정리할 때(disposeTree) 함께 지워진다. 공유 모델은 남겨 두고 다음 판에 다시 쓴다
    }
}
