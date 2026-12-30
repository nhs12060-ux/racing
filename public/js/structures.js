// 도로 주변 입체 구조물: 지형 · 터널 · 교량 · 관문 · 관중석 · 광고판 · 도시 · 움직이는 장애물
import * as THREE from 'three';
import { mergeParts, P, canvasTex } from './world.js';
import { tgNearest } from './tracks.js';
import { templeArch, buildTemple } from './temple.js';
import { buildStage, buildTerrace } from './stages.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/* 도로 단면 위의 점: 중심에서 옆으로 o, 노면에서 위로 dy (뱅크 반영) */
export const edge = (f, o, dy = 0, base = false) => [f.x + f.nx * o, (base ? f.by : f.y) + o * f.b + dy, f.z + f.nz * o];
function seeded(seed) { let s = seed * 7919 + 17; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

/* 단면(점 목록)을 프레임을 따라 이어 붙인 메쉬. section(f, i) → [[옆, 위], …], color(점 번호, i) */
export function sweep(frames, section, color, closed = false, base = false) {
    const pos = [], col = [], idx = [], c = new THREE.Color();
    let m = 0;
    frames.forEach((f, i) => { const S = section(f, i); m = S.length; S.forEach((p, k) => { pos.push(...edge(f, p[0], p[1], base)); c.set(color(k, i)); col.push(c.r, c.g, c.b); }); });
    const n = frames.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < m - 1; k++) { const a = i * m + k, b = ((i + 1) % n) * m + k; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
}

/* 넓은 지역에 뿌린 것들을 구역별로 나눠, 화면 밖·먼 구역은 그리지 않는다 (컬링 + 거리 LOD) */
export function scatter(scene, geo, mat, list, far = 1e9, lod = null, cell = 260) {
    const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * list.length;
    let cells;
    const split = () => { cells = new Map(); list.forEach(o => { const k = Math.floor(o.m.elements[12] / cell) + ',' + Math.floor(o.m.elements[14] / cell); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }); };
    split();
    // 구역마다 그리기 명령이 하나씩 든다. 가벼운 장식은 잘게 나눌수록 손해라 구역을 넓힌다
    while (cells.size > 1 && cell < 1000 && tris / cells.size < 2500) { cell *= 1.6; split(); }
    cells.forEach(L => {
        const inst = new THREE.InstancedMesh(geo, mat, L.length);
        L.forEach((o, i) => { inst.setMatrixAt(i, o.m); if (o.c) inst.setColorAt(i, o.c); });
        inst.computeBoundingSphere();
        scene.add(inst);
        if (lod) lod.push({ o: inst, c: inst.boundingSphere.center, far: far + inst.boundingSphere.radius });
    });
}

/* ───────── 지형: 도로 높이를 따라 솟고, 다리 구간 아래로는 골짜기가 남는다 ───────── */
export function buildTerrain(scene, cfg, roads) {
    const T = cfg.layout.terrain, main = roads[0], K = cfg.layout.scale || 1, F = main.frames, n = main.n;
    const air = new Uint8Array(n);
    (cfg.layout.air || []).forEach(a => { const i = tgNearest(F, a[0] * K, a[1] * K, a[2]); for (let k = -a[3] / 2; k <= a[3] / 2; k++) air[((i + Math.round(k)) % n + n) % n] = 1; });
    const all = [];
    roads.forEach(R => R.frames.forEach((f, i) => { if (i % 2) return; const e = { x: f.x, z: f.z, y: f.by - Math.abs(f.b) * f.w, w: f.w, solid: !!R.id || !air[i] }; all.push(e); }));
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    all.forEach(e => { x0 = Math.min(x0, e.x); x1 = Math.max(x1, e.x); z0 = Math.min(z0, e.z); z1 = Math.max(z1, e.z); });
    const pad = 170; x0 -= pad; z0 -= pad; x1 += pad; z1 += pad;
    const N = cfg.skin ? 200 : 150, room = cfg.skin ? 19 : 13, dx = (x1 - x0) / N, dz = (z1 - z0) / N, H = new Float32Array((N + 1) * (N + 1)), sd = T.seed;
    const noise = (x, z) => 0.5 + 0.5 * (Math.sin(x * 0.011 + sd) * Math.cos(z * 0.013 - sd * 2) * 0.6 + Math.sin(x * 0.027 + z * 0.021 + sd * 3) * 0.28 + Math.sin(x * 0.06 - z * 0.05) * 0.12);
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
        const x = x0 + i * dx, z = z0 + j * dz;
        let sw = 0, sy = 0, dm = 1e9, cap = 1e9;
        for (const e of all) {                             // 지형 맵 로딩의 대부분을 차지하는 자리라 한 번에 훑는다
            const ex = e.x - x, ez = e.z - z, d2 = ex * ex + ez * ez, d = Math.sqrt(d2) - e.w;
            if (d < room && e.y - 1.3 < cap) cap = e.y - 1.3;
            if (!e.solid) continue;
            if (d < dm) dm = d;
            const w = 1 / (d2 * d2 + 1); sw += w; sy += w * e.y;
        }
        const u = i / N, v = j / N, fade = smooth(Math.min(u, 1 - u, v, 1 - v) * 7), wild = T.amp * noise(x, z);
        const on = 1 - smooth((dm - room + 1) / (T.fall || 75));
        H[i * (N + 1) + j] = Math.max(-1.4, Math.min(cap, ((sy / sw - 0.9) * on + wild * (1 - on)) * fade));
        (T.basins || []).forEach(([bx, bz, br]) => { const q = i * (N + 1) + j, k = smooth((Math.hypot(x - bx * K, z - bz * K) - br * 0.72) / (br * 0.28)); H[q] = H[q] * k - 1.4 * (1 - k); });      // 호수·계곡·용암 웅덩이
    }
    const pos = [], col = [], idx = [], lo = new THREE.Color(cfg.ground), hi = new THREE.Color(cfg.groundDot), rock = new THREE.Color(cfg.rock || 0x8d7a66), c = new THREE.Color();
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
        const a = H[i * (N + 1) + j], sx = H[Math.min(N, i + 1) * (N + 1) + j] - H[Math.max(0, i - 1) * (N + 1) + j], sz = H[i * (N + 1) + Math.min(N, j + 1)] - H[i * (N + 1) + Math.max(0, j - 1)];
        const steep = Math.hypot(sx / (2 * dx), sz / (2 * dz));
        c.copy(lo).lerp(hi, 0.5 + 0.5 * Math.sin(i * 1.7) * Math.cos(j * 2.3)).lerp(rock, smooth((steep - 0.42) / 0.4)).multiplyScalar(0.92 + 0.16 * Math.abs(Math.sin(a * 0.5)) * Math.min(1, steep));
        pos.push(x0 + i * dx, a, z0 + j * dz); col.push(c.r, c.g, c.b);
        if (i < N && j < N) { const p = i * (N + 1) + j; idx.push(p, p + 1, p + N + 1, p + 1, p + N + 2, p + N + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }));
    mesh.receiveShadow = true;
    scene.add(mesh);
    return (x, z) => {
        const u = (x - x0) / dx, v = (z - z0) / dz, i = Math.floor(u), j = Math.floor(v);
        if (i < 0 || j < 0 || i >= N || j >= N) return 0;
        const a = u - i, b = v - j, q = (p, r) => H[p * (N + 1) + r];
        return Math.max(0, (q(i, j) * (1 - b) + q(i, j + 1) * b) * (1 - a) + (q(i + 1, j) * (1 - b) + q(i + 1, j + 1) * b) * a);
    };
}

/* ───────── 그림판 ───────── */
export function board(text, bg, fg, sub, w = 512, h = 192) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }), gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalAlpha = 0.18; g.fillStyle = '#fff';
    for (let i = -2; i < 9; i++) { g.beginPath(); g.moveTo(i * 80, h); g.lineTo(i * 80 + 90, 0); g.lineTo(i * 80 + 120, 0); g.lineTo(i * 80 + 30, h); g.fill(); }
    g.globalAlpha = 1; g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = h * 0.52; const face = '"Noto Sans KR", sans-serif';
    do { g.font = `italic 900 ${s}px ${face}`; s -= 4; } while (g.measureText(text).width > w - 60);
    g.fillText(text, w / 2, sub ? h * 0.42 : h * 0.53);
    if (sub) { g.font = `700 ${h * 0.17}px ${face}`; g.fillText(sub, w / 2, h * 0.78); }
    return canvasTex(c);
}
function windows(a, b, rnd) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#05060f'; g.fillRect(0, 0, 128, 256);
    for (let y = 6; y < 250; y += 10) for (let x = 5; x < 122; x += 10) if (rnd() < 0.5) { g.globalAlpha = 0.25 + rnd() * 0.75; g.fillStyle = rnd() < 0.7 ? a : b; g.fillRect(x, y, 6, 5); }
    g.globalAlpha = 1; g.fillStyle = b; g.fillRect(0, 0, 128, 3);
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

/* 한 맵의 구조물 전체. ctx: {scene, cfg, id, roads, ground, clear(x,z), env, lod} → {update, hazards, gates, colliders} */
export function buildStructures(ctx) {
    const { scene, cfg, roads, ground, clear, env, lod } = ctx, main = roads[0], F = main.frames, n = main.n, K = cfg.layout.scale || 1;
    const open = !main.closed, idx = i => (open ? Math.max(0, Math.min(n - 1, Math.round(i))) : ((Math.round(i) % n) + n) % n), at = i => F[idx(i)], temple = cfg.temple, skin = cfg.skin, grand = temple || skin;
    const rnd = seeded(ctx.id + 3), neon = cfg.neon || (cfg.glow ? [cfg.palette[0], cfg.palette[1]] : null), night = !!cfg.dark;
    const std = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap: env, envMapIntensity: metal ? 1 : 0.35, ...extra });
    const steel = std(cfg.glow ? 0x59639a : 0xb7c0cd, 0.32, 0.85), concrete = std(cfg.glow ? 0x39406e : 0xb9bcc4, 0.85), glowMat = c => new THREE.MeshBasicMaterial({ color: c });
    const moving = [], colliders = [], hazards = [], struts = [], bulbs = [];
    const beam = (a, b, r = 0.18, mat = 0) => struts.push({ a: V(...a), b: V(...b), r, mat });
    const place = (mesh, f, o, dy, turn = 0) => { mesh.position.set(...edge(f, o, dy)); mesh.rotation.y = Math.atan2(f.tx, f.tz) + turn; scene.add(mesh); return mesh; };

    // 쓸 수 있는 직선 구간 찾기
    const busy = new Uint8Array(n), mark = (i, a, b) => { for (let k = -a; k <= b; k++) busy[idx(i + k)] = 1; };
    mark(main.start, 14, 34);
    if (open) mark(main.finish, 24, n);
    main.tunnelRuns = (cfg.layout.tunnels || []).map(t => [tgNearest(F, t.at[0] * K, t.at[1] * K, t.at[2]), t.len]);
    main.ramps.forEach(r => mark(r.a, 10, r.len + 22));
    ctx.pads.forEach(p => mark(tgNearest(F, p.x, p.z, p.y), 6, 14));
    ctx.wedges.forEach(w => mark(tgNearest(F, w.x, w.z), 14, 30));
    F.forEach((f, i) => { if (main.mask[0][i] || main.mask[1][i]) busy[i] = 1; });
    (cfg.layout.tunnels || []).forEach(t => mark(tgNearest(F, t.at[0] * K, t.at[1] * K, t.at[2]), 4, t.len + 4));
    const bend = i => { const a = at(i - 6), b = at(i + 6); return Math.abs(a.tx * b.tz - a.tz * b.tx); };

    /* 터널 */
    (cfg.layout.tunnels || []).forEach(t => {
        const s = tgNearest(F, t.at[0] * K, t.at[1] * K, t.at[2]), run = Array.from({ length: t.len + 1 }, (_, k) => at(s + k)), M = 14, glass = t.kind === 'glass', tc = skin && skin.tunnel, rock = t.kind === 'rock' || t.kind === 'ice', wall = t.kind === 'castle';
        const arch = (w, h, wob) => (f, i) => Array.from({ length: M + 1 }, (_, k) => { const a = PI * k / M, j = wob ? 1 + wob * Math.sin(k * 2.7 + i * 1.9) : 1; return [Math.cos(a) * (f.w + w) * j, Math.pow(Math.sin(a), 0.55) * h * j - (k % M ? 0 : 1.5)]; });
        const cIn = tc ? tc[0] : wall ? 0xc9cce0 : rock ? 0x6b5648 : 0x232a5e, cOut = tc ? tc[2] : wall ? 0xf1eee9 : rock ? (cfg.rock || 0x8d6f58) : 0x3a4592;
        const inner = new THREE.Mesh(sweep(run, arch(1.4, 11.5, rock ? 0.015 : 0), (k, i) => (i % 4 === 0 && !rock ? (wall ? 0xb3b9d6 : 0x3c489c) : cIn)), std(0xffffff, 0.7, rock || wall ? 0 : 0.3, { vertexColors: true, side: THREE.DoubleSide, ...(glass ? { transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.04, metalness: 0.6, envMapIntensity: 1.5 } : {}) }));
        const outer = new THREE.Mesh(sweep(run, arch(rock ? 7 : 3.2, rock ? 18 : 14, rock ? 0.09 : 0), () => cOut), std(0xffffff, 0.85, 0, { vertexColors: true, side: THREE.DoubleSide, flatShading: rock }));
        inner.receiveShadow = true; outer.castShadow = true;
        scene.add(inner); if (!glass) scene.add(outer);
        if (glass) for (let k = 0; k <= t.len; k += 3) { const L = arch(1.5, 11.7)(run[k], 0); L.slice(1).forEach((p, j) => beam(edge(run[k], ...L[j]), edge(run[k], ...p), 0.3, k % 6 ? 0 : 1)); }      // 유리 터널의 뼈대
        [run[0], run[t.len]].forEach((f, e) => {                                  // 입구 테두리
            const A = arch(1.3, 11.4)(f, 0), B = arch(rock ? 7.6 : 4, rock ? 19.5 : 15.4)(f, 0), s2 = new THREE.Shape(A.map(p => new THREE.Vector2(p[0], p[1])).concat(B.reverse().map(p => new THREE.Vector2(p[0], p[1]))));
            const g = new THREE.ExtrudeGeometry(s2, { depth: 1.6, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2 }); g.translate(0, 0, -0.8);
            place(new THREE.Mesh(g, tc ? std(tc[1], 0.4, 0.2, { emissive: tc[1], emissiveIntensity: 0.28 }) : wall ? std(0xf6f3ee, 0.6) : rock ? std(0xa99a88, 0.9) : std(0x4a57b0, 0.35, 0.6)), f, 0, 0, PI).castShadow = true;
            const ring = new THREE.CatmullRomCurve3(arch(1.2, 11.2)(f, 0).map(p => V(p[0], Math.max(0.2, p[1]), 0)));
            place(new THREE.Mesh(new THREE.TubeGeometry(ring, 40, 0.2, 6), glowMat(neon ? neon[e] : skin ? skin.beam : wall ? 0x7fe0ff : 0xffc44d)), f, 0, 0, PI + (e ? 0 : 0)).translateZ(e ? -1.1 : 1.1);
        });
        for (let k = 1; k < t.len; k += 2) [-1, 1].forEach(q => { const f = run[k], a = edge(f, q * f.w * 0.62, 10), b = edge(run[k + 1], q * run[k + 1].w * 0.62, 10); beam(a, b, 0.2, neon ? (q > 0 ? 2 : 1) : 3); });
    });

    /* 현수교: 주탑 + 굵은 케이블 + 세로줄 */
    (cfg.layout.cables || []).forEach(c => {
        const m = tgNearest(F, c.at[0] * K, c.at[1] * K, c.at[2]), s = m - (c.len >> 1), T = [Math.round(c.len * 0.2), Math.round(c.len * 0.8)], top = 24;
        T.forEach(k => {
            const f = at(s + k);
            [-1, 1].forEach(q => { const o = q * (f.w + 2.6), gy = ground(...[edge(f, o)[0], edge(f, o)[2]]); beam([edge(f, o * 1.12)[0], gy, edge(f, o * 1.12)[2]], edge(f, o * 0.94, top + 1.5), 1.05, 0); bulbs.push(edge(f, o * 0.94, top + 3)); });
            [8 + 6, top].forEach(h => beam(edge(f, -f.w - 2.4, h), edge(f, f.w + 2.4, h), 0.7, 0));
            beam(edge(f, -f.w - 2.4, 14), edge(f, f.w + 2.4, top), 0.3, 0); beam(edge(f, f.w + 2.4, 14), edge(f, -f.w - 2.4, top), 0.3, 0);
        });
        const sag = k => { if (k < T[0]) return top * k / T[0]; if (k > T[1]) return top * (c.len - k) / (c.len - T[1]); const u = (k - T[0]) / (T[1] - T[0]) * 2 - 1; return 4 + (top - 4) * u * u; };
        [-1, 1].forEach(q => {
            for (let k = 0; k < c.len; k++) {
                const f = at(s + k), g = at(s + k + 1), o = q * (f.w + 2.2), a = edge(f, o, 1 + sag(k));
                beam(a, edge(g, q * (g.w + 2.2), 1 + sag(k + 1)), 0.32, neon ? (q > 0 ? 2 : 1) : 0);
                if (k && k % 2 === 0) beam(edge(f, q * (f.w + 0.6), 0.6), a, 0.09, 0);
            }
        });
    });

    /* 체크포인트 관문 */
    const gates = [0.25, 0.5, 0.75].map((q, k) => {
        let i = Math.round(open ? main.start + q * (main.finish - main.start) : q * n);
        const lone = skin || cfg.floating, roof = j => !lone || !F.some((g, k) => k % 2 === 0 && g.by > at(j).by + 3 && g.by < at(j).by + 34 && Math.hypot(g.x - at(j).x, g.z - at(j).z) < g.w + at(j).w + 8);     // 위층 도로 밑에는 높은 관문을 세우지 않는다
        for (let d = 0; d < (lone ? 90 : 40); d++) { if (!busy[idx(i + d)] && bend(i + d) < 0.2 && roof(i + d)) { i += d; break; } if (!busy[idx(i - d)] && bend(i - d) < 0.2 && roof(i - d)) { i -= d; break; } }
        i = idx(i); mark(i, 5, 5);
        const f = F[i];
        if (grand) { place(templeArch(f.w, env, { skin }), f, 0, 0, PI); return i; }
        const w = f.w + 1.9, g = new THREE.Group(), col = neon ? neon[k % 2] : [0x22c55e, 0xfacc15, 0xf97316][k];
        const s = new THREE.Shape([[-w - 1.6, -1], [-w - 1, 9], [-w + 2.6, 12.4], [w - 2.6, 12.4], [w + 1, 9], [w + 1.6, -1], [w, -1], [w - 0.4, 8.2], [w - 3, 10.6], [-w + 3, 10.6], [-w + 0.4, 8.2], [-w, -1]].map(p => new THREE.Vector2(p[0], p[1])));
        const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.8, bevelEnabled: true, bevelSize: 0.22, bevelThickness: 0.22, bevelSegments: 2 }), std(cfg.glow ? 0x2b3270 : 0xe9edf5, 0.35, 0.35));
        body.position.z = -0.9; body.castShadow = true; g.add(body);
        const line = [[-w - 0.1, 0.4], [-w + 0.2, 8.4], [-w + 2.9, 10.9], [w - 2.9, 10.9], [w - 0.2, 8.4], [w + 0.1, 0.4]];
        [-1.25, 1.25].forEach(z => line.slice(1).forEach((p, j) => { const a = V(line[j][0], line[j][1], z), b = V(p[0], p[1], z), t = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, a.distanceTo(b), 6), glowMat(col)); t.position.copy(a).lerp(b, 0.5); t.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); g.add(t); }));
        const tex = board(`CHECK ${k + 1}`, ['#101a3f', '#22336f'], '#' + new THREE.Color(col).getHexString(), null, 512, 128);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(12, 3, 0.5), [0, 1, 2, 3, 4, 5].map(q2 => (q2 > 3 ? new THREE.MeshBasicMaterial({ map: tex }) : steel)));
        sign.position.y = 14.2; g.add(sign);
        place(g, f, 0, 0, PI);
        return i;
    });

    /* 관중석 (출발 직선 옆) */
    const standGeo = (() => { const parts = []; for (let r = 0; r < 6; r++) parts.push(P(new THREE.BoxGeometry(26, 1.3 + r * 1.3, 2.4), 0, (1.3 + r * 1.3) / 2, -r * 2.4, { color: r % 2 ? 0xc9d2e4 : 0xe8edf7 })); [-12, -4, 4, 12].forEach(x => parts.push(P(new THREE.CylinderGeometry(0.28, 0.28, 15, 8), x, 7.5, -13.6, { color: 0x8a94ab }), P(new THREE.BoxGeometry(0.35, 0.35, 17), x, 14.6, -6, { color: 0x8a94ab, rx: -0.12 }))); parts.push(P(new THREE.BoxGeometry(28, 0.4, 17.5), 0, 15, -6, { color: cfg.palette[0], rx: -0.12 })); for (let i = 0; i < 6; i++) parts.push(P(new THREE.BoxGeometry(1.6, 0.25, 2.4), 10.5, 1.45 + i * 1.3, 1.1 - i * 2.4, { color: 0xfacc15 })); return mergeParts(parts); })();
    const standMat = std(0xffffff, 0.7, 0, { vertexColors: true }), fans = [];
    (grand ? [] : [14, 21, 28, -8]).forEach(i => [-1, 1].forEach(q => {
        const f = at(i), o = q * (f.w + 11), p = edge(f, o), back = edge(f, o + q * 14);
        if (!clear(p[0], p[2], 9) || !clear(back[0], back[2], 9)) return;
        const g = new THREE.Mesh(standGeo, standMat), y = Math.max(0, Math.min(f.by - 0.5, ground(p[0], p[2]) + 0.4));
        g.position.set(p[0], y, p[2]); g.rotation.y = Math.atan2(-f.nx * q, -f.nz * q); g.castShadow = true; scene.add(g); g.updateMatrixWorld();
        for (let r = 0; r < 6; r++) for (let k = 0; k < 15; k++) if (rnd() < 0.8) fans.push({ p: V(-11.6 + k * 1.45, 1.3 + r * 1.3, -r * 2.4 + 0.3).applyMatrix4(g.matrixWorld), c: new THREE.Color(cfg.palette[Math.floor(rnd() * cfg.palette.length)]) });
    }));
    if (fans.length) {
        const g = mergeParts([P(new THREE.CapsuleGeometry(0.34, 0.5, 2, 6), 0, 0.6, 0, { color: 0xffffff }), P(new THREE.SphereGeometry(0.3, 6, 5), 0, 1.4, 0, { color: 0xffe0c8 })]);
        const M = std(0xffffff, 0.8, 0, { vertexColors: true }), inst = new THREE.InstancedMesh(g, M, fans.length), d = new THREE.Object3D();
        const pose = t => { fans.forEach((q, i) => { d.position.copy(q.p); d.position.y += Math.max(0, Math.sin(t * 5 + i * 1.7)) * 0.32; d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }); inst.instanceMatrix.needsUpdate = true; };
        fans.forEach((q, i) => inst.setColorAt(i, q.c)); pose(0); inst.computeBoundingSphere(); scene.add(inst);
        moving.push((t, dt, cam) => { if (inst.boundingSphere.center.distanceTo(cam.position) < 160) pose(t); });
    }

    /* 광고판: 코너 바깥이나 직선 옆에서 달려오는 쪽을 바라본다 */
    const ads = [['TURBO', ['#ff2e63', '#ff9f1c'], '#fff', '한계를 넘어라'], ['DRIFT!', ['#2b2dff', '#12c2ff'], '#fff', '미끄러질수록 빨라진다'], ['레이싱', ['#101a3f', '#5b2a9e'], '#ffe066', '오늘의 챔피언은 너'], ['NITRO+', ['#05c46b', '#0fbcf9'], '#fff', '부스터 충전'], ['SPEED UP', ['#ffd32a', '#ff793f'], '#1a1440', '가속 구간']].map(a => { const m = new THREE.MeshBasicMaterial({ map: board(...a) }); if (!night) m.color.set(0xe8e8e8); return m; });
    const frameGeo = new THREE.BoxGeometry(17, 6.6, 0.8), faceGeo = new THREE.PlaneGeometry(16.2, 6);
    for (let i = 24, k = grand ? 9 : 0; i < n - 10 && k < 9; i += Math.floor(n / 10)) {
        for (let d = 0; d < 20; d++) {
            const f = at(i + d), q = (k % 2 ? 1 : -1), o = q * (f.w + 12), p = edge(f, o);
            if (!clear(p[0], p[2], 10)) continue;
            const gy = ground(p[0], p[2]), y = Math.max(gy + 9, f.by + 7), g = new THREE.Group();
            g.add(new THREE.Mesh(frameGeo, steel)); const face = new THREE.Mesh(faceGeo, ads[k % ads.length]); face.position.z = 0.45; g.add(face);
            g.position.set(p[0], y, p[2]); g.rotation.y = Math.atan2(-f.tx, -f.tz) + q * 0.45; scene.add(g);
            const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y);
            [-5.5, 5.5].forEach(e => beam([p[0] + c * e, gy - 0.5, p[2] - s * e], [p[0] + c * e, y + 3, p[2] - s * e], 0.42, 0));
            k++; break;
        }
    }

    /* 가로등 (어두운 맵) */
    if (night) for (let i = 8; i < n; i += 11) [-1, 1].forEach(q => {
        const f = F[i], o = q * (f.w + 2), p = edge(f, o); if (main.railMask[q > 0 ? 1 : 0][i] || !clear(p[0], p[2], 0.8)) return;
        const a = edge(f, o, 9.4), b = edge(f, q * (f.w - 1.5), 10.2); beam([p[0], p[1] - 0.6, p[2]], a, 0.16, 0); beam(a, b, 0.12, 0); bulbs.push(b);
    });

    /* 도시: 창문이 빛나는 고층 건물, 네온 간판, 떠 있는 섬, 레이저, 유성 */
    if (cfg.city) city();
    function city() {
        const C = cfg.city, box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 22), tops = [], signs = [[], [], []];
        box.translate(0, 0.5, 0); cyl.translate(0, 0.5, 0);
        const mats = [['#6fd3ff', '#ff5cf0'], ['#ffd27a', '#6fd3ff'], ['#c08bff', '#5cf0ff']].map(p => { const e = windows(p[0], p[1], rnd); e.repeat.set(2, 3); return new THREE.MeshStandardMaterial({ color: 0x232a55, roughness: 0.25, metalness: 0.55, envMap: env, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: e, emissiveIntensity: 0.95 }); });
        const lists = [[], [], [], []], d = new THREE.Object3D();
        for (let k = 0, tries = 0; k < C.n && tries < 1500; tries++) {
            const a = rnd() * 6.283, r = 60 + Math.sqrt(rnd()) * 560, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 18 + rnd() * 20, l = 18 + rnd() * 20;
            if (!clear(x, z, w * 0.75 + 7)) continue;
            const h = (40 + rnd() * 90) * (r > 420 ? 1.5 : 1), t = Math.floor(rnd() * 4), ry = Math.floor(rnd() * 4) * PI / 8;
            d.position.set(x, -1, z); d.rotation.set(0, ry, 0); d.scale.set(w, h, t === 3 ? w : l); d.updateMatrix(); lists[t].push({ m: d.matrix.clone() });
            d.scale.set(w * 1.04, 0.9, (t === 3 ? w : l) * 1.04); d.position.y = h - 1; d.updateMatrix();
            tops.push({ m: d.matrix.clone(), c: new THREE.Color(neon[k % 2]), r: t === 3 });
            if (rnd() < 0.5) { d.scale.set(w * 0.55, h * 0.24, w * 0.55); d.position.y = h - 1; d.updateMatrix(); lists[(t + 1) % 3].push({ m: d.matrix.clone() }); beam([x, h * 1.2, z], [x, h * 1.2 + 14, z], 0.3, 1 + k % 2); }
            if (k % 3 === 0) { const dir = Math.atan2(-x, -z); d.position.set(x + Math.sin(dir) * w * 0.8, h * 0.55, z + Math.cos(dir) * w * 0.8); d.rotation.set(0, dir, 0); d.scale.set(9, 26, 1); d.updateMatrix(); signs[k % 9 / 3].push({ m: d.matrix.clone() }); }
            k++;
        }
        lists.forEach((L, t) => L.length && scatter(scene, t === 3 ? cyl : box, mats[t % 3], L));
        scatter(scene, box, new THREE.MeshBasicMaterial({ color: 0xffffff }), tops.filter(t => !t.r)); scatter(scene, cyl, new THREE.MeshBasicMaterial({ color: 0xffffff }), tops.filter(t => t.r));
        [['초광속', '#ff2bd6', '#fff'], ['네온', '#0ea5e9', '#eaffff'], ['질주', '#7c3aed', '#ffe066']].forEach(([w, bg, fg], k) => {
            const c = document.createElement('canvas'); c.width = 96; c.height = 288; const g = c.getContext('2d', { willReadFrequently: true });
            g.fillStyle = bg; g.fillRect(0, 0, 96, 288); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(6, 6, 84, 276); g.fillStyle = fg; g.font = '900 62px "Noto Sans KR", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
            [...w].forEach((ch, i, a) => g.fillText(ch, 48, 144 + (i - (a.length - 1) / 2) * 78));
            if (signs[k].length) scatter(scene, new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: canvasTex(c), side: THREE.DoubleSide }), signs[k]);
        });
        // 떠 있는 섬
        const island = mergeParts([P(new THREE.CylinderGeometry(1, 0.94, 0.16, 6), 0, 0, 0, { color: 0x2c3570 }), P(new THREE.CylinderGeometry(0.86, 0.86, 0.1, 6), 0, 0.12, 0, { color: 0x3d4a9a }), ...Array.from({ length: 9 }, (_, i) => { const a = i * 0.7, r = i ? 0.5 : 0; return P(new THREE.ConeGeometry(0.32 - i * 0.008, 0.5 + (i % 3) * 0.16, 7), Math.cos(a) * r, -0.32, Math.sin(a) * r, { rx: PI, color: i % 2 ? 0x2a2348 : 0x3a3160 }); })]);
        const ringG = new THREE.TorusGeometry(0.98, 0.018, 6, 6); ringG.rotateX(PI / 2); ringG.rotateY(PI / 6);
        for (let k = 0; k < C.islands; k++) {
            const a = k / C.islands * 6.283 + 0.4, r = 250 + (k % 3) * 110, g = new THREE.Group(), s = 24 + (k % 3) * 9, y0 = 78 + (k * 37) % 50;
            g.add(new THREE.Mesh(island, std(0xffffff, 0.6, 0.2, { vertexColors: true, flatShading: true })), new THREE.Mesh(ringG, glowMat(neon[k % 2]))); const r2 = new THREE.Mesh(ringG, glowMat(neon[(k + 1) % 2])); r2.position.y = 0.1; r2.scale.setScalar(0.9); g.add(r2);
            const holo = new THREE.Mesh(k % 2 ? new THREE.IcosahedronGeometry(0.36, 1) : new THREE.TorusKnotGeometry(0.26, 0.07, 80, 8), new THREE.MeshBasicMaterial({ color: neon[k % 2], wireframe: true, transparent: true, opacity: 0.55 })); holo.position.y = 0.62; g.add(holo);
            g.scale.setScalar(s); g.position.set(Math.cos(a) * r, y0, Math.sin(a) * r); scene.add(g);
            moving.push(t => { g.position.y = y0 + Math.sin(t * 0.5 + k) * 3; holo.rotation.y = t * 0.6; holo.rotation.x = t * 0.3; });
        }
        // 레이저
        const lg = new THREE.CylinderGeometry(0.7, 0.7, 900, 6, 1, true); lg.translate(0, 450, 0);
        for (let k = 0; k < C.lasers; k++) {
            const m = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: k % 2 ? 0xff5a5a : neon[k % 4 ? 0 : 1], transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), a = k / C.lasers * 6.283;
            m.position.set(Math.cos(a) * 470, 0, Math.sin(a) * 470); m.rotation.order = 'YXZ'; m.frustumCulled = false; scene.add(m);
            moving.push(t => { m.rotation.y = -a + Math.sin(t * 0.23 + k) * 0.7; m.rotation.z = 0.75 + Math.sin(t * 0.31 + k * 2) * 0.2; });
        }
        const M = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), std(0x4a3f66, 0.9, 0, { flatShading: true }), C.meteors), q = Array.from({ length: C.meteors }, () => ({ a: rnd() * 6.283, r: 120 + rnd() * 480, y: 95 + rnd() * 120, s: 2 + rnd() * 6, v: 0.006 + rnd() * 0.012 }));
        M.frustumCulled = false; scene.add(M);
        moving.push(t => { q.forEach((o, i) => { d.position.set(Math.cos(o.a + t * o.v) * o.r, o.y, Math.sin(o.a + t * o.v) * o.r); d.rotation.set(t * 0.2 + i, t * 0.3 + i, 0); d.scale.set(o.s, o.s * 0.7, o.s); d.updateMatrix(); M.setMatrixAt(i, d.matrix); }); M.instanceMatrix.needsUpdate = true; });
    }

    /* 움직이는 장애물: 길의 절반 이상은 늘 비워 둔다 */
    const stripes = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#ffd21f'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1b1b26'; [-32, 0, 32, 64].forEach(x => { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 32, 0); g.lineTo(x + 48, 0); g.lineTo(x + 16, 64); g.fill(); }); const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const warn = std(0xffffff, 0.45, 0.2, { map: stripes }), red = neon ? glowMat(neon[0]) : std(0xef4444, 0.4);
    (cfg.hazards || []).forEach((kind, h, all) => {
        let best = -1, score = 1e9;
        const goal = n * (h + 0.6) / all.length;
        for (let i = 0; i < n; i++) {
            let ok = !busy[i] && F[i].w >= 14.5; for (let k = -7; k <= 7 && ok; k++) if (busy[idx(i + k)]) ok = false;
            if (!ok || bend(i) > 0.1 || bend(i - 9) > 0.35) continue;
            const s = Math.min(Math.abs(i - goal), n - Math.abs(i - goal)) - F[i].w * 3; if (s < score) { score = s; best = i; }
        }
        if (best < 0) return;
        mark(best, 16, 16);
        const f = F[best], g = new THREE.Group(), col = (r, top) => { const c = { x: 1e6, z: 1e6, r, y0: f.y - 1, h: f.y + top, kind: 'move' }; colliders.push(c); return c; };
        const H = { i: best, lat: 0, size: 3, kind }; hazards.push(H);
        const local = (c, x, z) => { const y = g.rotation.y, s = Math.sin(y), k = Math.cos(y); c.x = g.position.x + x * k + z * s; c.z = g.position.z - x * s + z * k; };
        place(g, f, 0, 0);
        if (kind === 'slider') {                                       // 좌우로 오가는 방호벽
            const range = f.w - 5.5, body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.6, 2), warn), base = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.7, 2.8), steel), lampM = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), red), cart = new THREE.Group();
            body.position.y = 1.9; base.position.y = 0.4; lampM.position.y = 3.6; body.castShadow = true; cart.add(body, base, lampM); g.add(cart);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(f.w * 2 - 4, 0.1, 0.7), steel); rail.position.y = 0.14; g.add(rail);
            const a = col(0.7, 4), b = col(0.7, 4);
            moving.push(t => { const x = Math.sin(t * 0.75 + h) * range; cart.position.x = x; H.lat = -x; local(a, x - 1.5, 0); local(b, x + 1.5, 0); });
        } else {                                                               // 흔들리는 추
            const top = 13.5, len = 11.2, arm = new THREE.Group(), w = f.w + 1.4;
            [-1, 1].forEach(s => { beam(edge(f, s * w, -0.8), edge(f, s * w * 0.9, top + 0.6), 0.55, 0); });
            beam(edge(f, -w * 0.92, top), edge(f, w * 0.92, top), 0.5, 0);
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, len, 10), steel); rod.position.y = -len / 2;
            const ball = new THREE.Mesh(new THREE.SphereGeometry(1.7, 28, 20), warn); ball.position.y = -len; ball.castShadow = true;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.2, 10, 30), red); ring.position.y = -len; ring.rotation.x = PI / 2;
            arm.add(rod, ball, ring); arm.position.y = top; g.add(arm);
            const c = col(1.1, 4.5);
            moving.push(t => { const a = Math.sin(t * 1.25 + h) * 0.95; arm.rotation.z = a; const x = Math.sin(a) * len, y = top - Math.cos(a) * len; H.lat = -x; if (y < 5) local(c, x, 0); else c.x = 1e6; });
        }
        // 앞쪽 경고판
        const w = at(best - 9); [-1, 1].forEach(s => { const p = edge(w, s * (w.w + 1.6), 0); const m = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 3), warn); m.position.set(p[0], p[1] + 4.6, p[2]); scene.add(m); beam([p[0], p[1] - 1, p[2]], [p[0], p[1] + 3.5, p[2]], 0.14, 0); });
    });

    if (temple) {
        [36, 74, 178, 235].forEach(i => { let j = Math.round(main.start + i * (main.finish - main.start) / 1000); while (busy[idx(j)] && j < n - 1) j++; if (j < main.finish - 20) { place(templeArch(F[j].w, env), F[j], 0, 0, PI); mark(j, 6, 6); } });
        if (cfg.floating) buildTerrace({ scene, cfg, F, main, roads, ground, clear, env, lod, rnd, moving, beam, edge, busy });
        buildTemple({ scene, cfg, F, main, roads, clear, env, lod, rnd, moving });
    }

    if (skin) buildStage(cfg.stage, { scene, cfg, F, main, roads, ground, clear, env, lod, rnd, moving, beam, edge, busy });

    /* 막대와 전구는 한 번에 그린다 */
    const sm = [steel, glowMat(neon ? neon[0] : 0xffffff), glowMat(neon ? neon[1] : 0xffffff), glowMat(skin ? skin.beam : temple ? 0x8fe4ff : 0xffd98a)], uc = new THREE.CylinderGeometry(1, 1, 1, 8), Q = new THREE.Quaternion(), up = V(0, 1, 0);
    sm.forEach((mat, k) => {
        const L = struts.filter(s => s.mat === k).map(s => { const d = s.b.clone().sub(s.a), l = d.length() || 0.01; Q.setFromUnitVectors(up, d.divideScalar(l)); return { m: new THREE.Matrix4().compose(s.a.clone().lerp(s.b, 0.5), Q, V(s.r, l, s.r)) }; });
        if (L.length) scatter(scene, uc, mat, L, 620, lod);
    });
    if (bulbs.length) scatter(scene, new THREE.SphereGeometry(0.5, 10, 8), glowMat(0xfff1c9), bulbs.map(b => ({ m: new THREE.Matrix4().makeTranslation(...b) })), 700, lod);

    return { gates, hazards, colliders, update(t, dt, cam) { moving.forEach(m => m(t, dt, cam)); } };
}
