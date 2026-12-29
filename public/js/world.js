// 트랙 월드 생성: 도로·가드레일·점프대·배경 + 지면/벽 조회
import * as THREE from 'three';
import { tgBuild, tgNearest } from './tracks.js';
import { MAPS } from './maps.js';
import { edge, sweep, scatter, buildTerrain, buildStructures } from './structures.js';
import { templeArch } from './temple.js';

let scene, currentMapId = 1;
let roads = [], wedges = [], trackFrames = [], trackWidth = 18;
let boostPads = [], boostPadMat = null;
let groundAt = () => 0, lod = [], structures = null;
const BRIGHT = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xb388ff, 0xff9f1c];

let worldEnv = null;
export function setWorldEnv(t) { worldEnv = t; }
export function canvasTex(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

export function disposeTree(root) {
    root.traverse(o => {
        if (o.isInstancedMesh || o.isLight) o.dispose();
        if (o.isSkinnedMesh) o.skeleton.dispose();
        if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
        const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        ms.forEach(m => { if (m.userData.shared) return; if (m.map) m.map.dispose(); m.dispose(); });
    });
}

/* 도로 전체를 만들고, 물리에서 쓰는 조회 함수를 돌려준다 */
export function createWorld(mapId, targetScene) {
    const cfg = MAPS[mapId];
    scene = targetScene;
    currentMapId = mapId;
    buildRoads(cfg);

    scene.fog = new THREE.FogExp2(cfg.fogColor || cfg.horizon, cfg.fog || 0.0026);
    scene.add(new THREE.HemisphereLight(0xffffff, cfg.glow ? 0x6b5bb5 : 0x7a8a99, cfg.dark ? 1.7 : 2.3));
    const sun = new THREE.DirectionalLight(cfg.sunColor || 0xfff4e0, cfg.dark ? 1.6 : 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { near: 10, far: 320, left: -70, right: 70, top: 70, bottom: -70 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.06;
    scene.add(sun, sun.target);

    const dome = buildSky();
    buildTrackWorld(mapId);
    buildSea(cfg);
    const weather = buildWeather(cfg);

    let lodT = 0;
    const W = {
        id: mapId, lod, cfg, roads, wedges, frames: trackFrames, width: trackWidth, pads: boostPads, sun,
        open: !roads[0].closed, start: roads[0].start, finish: roads[0].finish,          // 순환 코스는 출발선 = 결승선 = 0번 프레임
        grip: cfg.grip || 1, gravity: 50 * (cfg.gravity || 1),
        gripOn: (road, i) => (roads[road] && roads[road].slick && roads[road].slick[i]) || cfg.grip || 1,
        pillars: (cfg.layout.pillars || []).concat(structures.colliders), hazards: structures.hazards, gates: structures.gates, tall: !!cfg.layout.path,
        query: (x, z, refY) => query(roads, wedges, x, z, refY),
        spawn(index) {
            const f = W.frames[W.start];
            const lat = index % 2 === 0 ? -4.2 : 4.2;
            const back = -5 - Math.floor(index / 2) * 7.5;
            const x = f.x + f.nx * lat + f.tx * back, z = f.z + f.nz * lat + f.tz * back;
            const n = W.frames[tgNearest(W.frames, x, z)];
            return { x, z, y: query(roads, wedges, x, z, f.y + 3).y, angle: Math.atan2(n.tx, n.tz) };
        },
        update(now, dt, cam, focus) {
            if (boostPadMat) boostPadMat.opacity = 0.72 + 0.28 * Math.sin(now * 0.012);
            sun.position.set(focus.x + 60, focus.y + 120, focus.z + 60);
            sun.target.position.set(focus.x, focus.y, focus.z);
            if (W.open) dome.position.set(cam.position.x, 0, cam.position.z);       // 길게 뻗은 코스에서는 하늘이 카메라를 따라간다
            if (weather) weather(dt, cam);
            structures.update(Date.now() / 1000 % 100000, dt, cam);
            if (++lodT % 12 === 0) W.lod.forEach(l => { l.o.visible = l.c.distanceTo(cam.position) < l.far; });
        }
    };
    return W;
}

/* 렌더링 없이 도로 데이터만 (검증용) */
export function buildRoads(cfg) {
    const built = tgBuild(cfg.layout, 17);
    roads = built.roads;
    trackWidth = built.W;
    trackFrames = roads[0].frames;
    wedges = [];
    if (cfg.layout.slick) {                                // 미끄러운 얼음 구간: 프레임마다 마찰력을 따로 둔다
        const K = cfg.layout.scale || 1, main = roads[0]; main.slick = new Float32Array(main.n);
        cfg.layout.slick.forEach(s => { const a = tgNearest(trackFrames, s.at[0] * K, s.at[1] * K, s.at[2]); main.slick.fill(s.grip, a, Math.min(main.n, a + s.len)); });
    }
    computeRoadMasks();
    (cfg.layout.smallRamps || []).forEach(sp => {
        let dx = sp.aim[0] - sp.at[0], dz = sp.aim[1] - sp.at[1];
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        const g = query(roads, [], sp.at[0], sp.at[1], 1);
        wedges.push({ x: sp.at[0], z: sp.at[1], dx, dz, nx: -dz, nz: dx, len: sp.len, wid: sp.wid, h: sp.h, baseY: g.y - 0.06 });
    });
    return { roads, wedges, frames: trackFrames, width: trackWidth };
}

/* 해당 위치의 지면. refY+1.5 이하에서 가장 높은 도로를 고른다.
   excess > 0 이면 가드레일을 넘은 거리, (cx,cz) 는 벽 기준 중심선 위의 최근접점 */
export function query(roadList, wedgeList, px, pz, refY) {
    const cands = [];
    let near = null;
    for (const R of roadList) {
        const F = R.frames;
        // 8자 코스처럼 한 도로가 위아래로 교차하면 층마다 따로 찾아야 한다
        let bd = Infinity, bi = 0, sd = Infinity, si = -1, ld = Infinity, li = -1;
        for (let i = 0; i < R.n; i++) {
            const dx = px - F[i].x, dz = pz - F[i].z, d2 = dx * dx + dz * dz, h = F[i].y - refY;
            if (d2 < bd) { bd = d2; bi = i; }
            if (d2 < sd && h < 3 && h > -3) { sd = d2; si = i; }
            if (d2 < ld && h < 1.5) { ld = d2; li = i; }
        }
        // 높이로 고른 후보는 그 층에서 가장 가까운 곳까지 옮긴다. 그대로 쓰면 내리막 위를 날 때 뒤쪽 길 조각의 끝을 벽으로 착각한다
        const settle = i => {
            const d = j => (px - F[j].x) ** 2 + (pz - F[j].z) ** 2, at = j => (R.closed ? (j + R.n) % R.n : Math.max(0, Math.min(R.n - 1, j)));
            for (let k = 0, c = d(i); k < 60; k++) { const a = at(i - 1), b = at(i + 1), da = d(a), db = d(b); if (Math.min(da, db) >= c) break; i = da < db ? a : b; c = Math.min(da, db); }
            return i;
        };
        for (const i of new Set([bi, si < 0 || si === bi ? bi : settle(si), li < 0 || li === bi ? bi : settle(li)])) {
            const s = surfaceAt(R, i, px, pz);
            if (!s) continue;
            const c = { R, i, y: s.y, lat: s.lat, cx: s.cx, cz: s.cz, w: s.w, ex: s.lat - (s.w - 1.55) };
            if (!near || c.ex < near.ex) near = c;
            if (s.lat <= s.w + 1.5) cands.push(c);
        }
    }
    if (!cands.length) return { off: true, y: 0, excess: near.ex, R: near.R, i: near.i, cx: near.cx, cz: near.cz, lim: near.w - 1.55, ny: near.y };
    let pool = cands.filter(c => c.y <= refY + 1.5);
    if (!pool.length) pool = [cands.reduce((a, c) => (c.y < a.y ? c : a))];
    const maxY = Math.max(...pool.map(c => c.y));
    const same = pool.filter(c => c.y >= maxY - 0.8);
    const best = same.reduce((a, c) => (c.lat / c.w < a.lat / a.w ? c : a));
    const wall = same.reduce((a, c) => (c.ex < a.ex ? c : a));
    let wy = 0;
    for (const w of wedgeList) if (Math.abs(best.y - w.baseY) < 2.4) wy = Math.max(wy, wedgeHeightAt(w, px, pz));
    return { off: false, y: best.y + wy + 0.06, R: best.R, i: best.i, lat: best.lat, excess: wall.ex, cx: wall.cx, cz: wall.cz, lim: wall.w - 1.55 };
}

/* 체크무늬 아치 (출발선·로비 공용). 길 방향이 z축 */
let checkerCache = null;
export function checkerTex(nx, ny, a = '#ffffff', b = '#25337a') {
    const c = document.createElement('canvas');
    c.width = nx * 32; c.height = ny * 32;
    const g = c.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        g.fillStyle = (x + y) % 2 ? b : a;
        g.fillRect(x * 32, y * 32, 32, 32);
    }
    return canvasTex(c);
}
export function buildArch(w) {
    const g = new THREE.Group();
    const s = new THREE.Shape();
    const ox = w + 5, ix = w + 1.4, oy = 15.5, iy = 11.2;
    s.moveTo(-ox, 0);
    for (let k = 0; k <= 28; k++) { const a = Math.PI - Math.PI * k / 28; s.lineTo(Math.cos(a) * ox, Math.pow(Math.sin(a), 0.72) * oy); }
    s.lineTo(ix, 0);
    for (let k = 0; k <= 28; k++) { const a = Math.PI * k / 28; s.lineTo(Math.cos(a) * ix, Math.pow(Math.sin(a), 0.72) * iy); }
    s.closePath();
    const body = new THREE.Mesh(
        new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.35, bevelSegments: 2 }),
        new THREE.MeshStandardMaterial({ color: 0x7f86bd, roughness: 0.5, metalness: 0.15 }));
    body.position.z = -1.5;
    body.castShadow = true;
    g.add(body);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(17.4, 4.5, 4.4), new THREE.MeshStandardMaterial({ color: 0x5a62a8, roughness: 0.5 }));
    frame.position.y = 13.6;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(16.4, 3.6, 4.7), new THREE.MeshStandardMaterial({ map: checkerTex(10, 2), roughness: 0.5 }));
    panel.position.y = 13.6;
    g.add(frame, panel);
    const red = new THREE.MeshBasicMaterial({ color: 0xff5a6e });
    [-1, 1].forEach(k => {
        const l = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.3, 4.3), red);
        const a = Math.PI / 2 - k * 0.78;
        l.position.set(Math.cos(a) * (w + 3.2), Math.pow(Math.sin(a), 0.72) * 13.35, 0);
        l.rotation.z = -k * 0.46;
        g.add(l);
    });
    return g;
}

/* 급커브 바깥쪽의 노란 화살표 표지판 */
export function chevronTex(dir, bg = '#3b3f58', fg = '#ffd83d') {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
    g.fillStyle = fg;
    [60, 160].forEach(x => {
        const m = v => (dir > 0 ? v : 256 - v);
        g.beginPath();
        [[x - 30, 14], [x + 4, 14], [x + 46, 64], [x + 4, 114], [x - 30, 114], [x + 12, 64]].forEach((p, i) => (i ? g.lineTo(m(p[0]), p[1]) : g.moveTo(m(p[0]), p[1])));
        g.closePath(); g.fill();
    });
    return canvasTex(c);
}
/* (x,z) 가 본도로의 가까운 구간을 뺀 '비슷한 높이의 다른 도로' 위인지 */
function blockedAt(x, z, y, self) {
    return roads.some(R => R.frames.some((g, j) => {
        if (R.id === 0 && Math.min(Math.abs(j - self), R.closed ? R.n - Math.abs(j - self) : 1e9) < 14) return false;
        return Math.abs(g.by - y) < 9 && (g.x - x) ** 2 + (g.z - z) ** 2 < (g.w + 1.2) ** 2;
    }));
}
function buildCornerSigns(R, cfg) {
    const lists = { 1: [], '-1': [] };
    const n = R.n;
    for (let i = 0; i < (R.closed ? n : n - 4); i += 2) {
        const a = R.frames[i], b = R.frames[(i + 4) % n];
        const turn = a.tx * b.tz - a.tz * b.tx;            // + 이면 오른쪽(nx 방향)으로 꺾임
        if (Math.abs(turn) < 0.30) continue;
        const f = R.frames[(i + 2) % n];
        const side = turn > 0 ? -1 : 1;                    // 바깥쪽
        if (R.railMask[side > 0 ? 1 : 0][(i + 2) % n]) continue;
        const off = side * (f.w + 1.3);
        const x = f.x + f.nx * off, z = f.z + f.nz * off;
        // 판 전체(폭 6.4)가 다른 길에서 떨어져 있어야 세운다. 가운데만 보면 지름길로 끝이 튀어나온다
        if ([-4, -2, 0, 2, 4].some(d => blockedAt(x + f.tx * d, z + f.tz * d, f.by, i + 2))) continue;
        lists[turn > 0 ? 1 : -1].push({ x, z, y: f.by + off * f.b + 3.6, r: Math.atan2(-f.nx * side, -f.nz * side) });
    }
    [1, -1].forEach(d => {
        const L = lists[d];
        if (!L.length) return;
        const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(6.4, 3, 0.35), new THREE.MeshStandardMaterial({ map: cfg.skin ? chevronTex(d, ...cfg.skin.sign) : cfg.temple ? chevronTex(d, '#1c5fe0', '#d9f4ff') : chevronTex(d), roughness: 0.6, emissive: cfg.skin ? cfg.skin.signGlow : cfg.temple ? 0x0a2a66 : 0x332a00 }), L.length);
        const o = new THREE.Object3D();
        L.forEach((s, k) => { o.position.set(s.x, s.y, s.z); o.rotation.y = s.r; o.updateMatrix(); inst.setMatrixAt(k, o.matrix); });
        inst.frustumCulled = false;
        scene.add(inst);
    });
}

/* 날씨: 비·눈·벚꽃·화산재 */
const WEATHER = {
    rain: { n: 1400, color: 0xbfdcff, size: 0.22, vy: -75, vx: 6, op: 0.6 },
    snow: { n: 700, color: 0xffffff, size: 0.42, vy: -9, vx: 4, op: 0.9 },
    petal: { n: 420, color: 0xffb7d5, size: 0.6, vy: -5, vx: 7, op: 0.95 },
    mote: { n: 260, color: 0xc4f1ff, size: 0.42, vy: 3, vx: 3, op: 0.9 },
    ember: { n: 380, color: 0xff8a3c, size: 0.42, vy: 7, vx: 5, op: 0.95 },
    firefly: { n: 170, color: 0xf6ffb0, size: 0.4, vy: 0.6, vx: 1.4, op: 0.85 }
};
function dotTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(16, 16, 14, 9, 0.6, 0, 7); g.fill();
    return canvasTex(c);
}
/* 바다: 섬 바깥과 가운데 석호 */
const SEA_IN = 118, SEA_OUT = 470;
const inSea = (x, z) => { const s = MAPS[currentMapId].sea, r = Math.hypot(x, z); return s && (r < SEA_IN + 6 || r > SEA_OUT - 8); };
function buildSea(cfg) {
    if (!cfg.sea) return;
    const water = new THREE.MeshStandardMaterial({ color: cfg.sea, roughness: 0.12, metalness: 0.25 }), foam = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    [[new THREE.RingGeometry(SEA_OUT, 1290, 72), water, 0.05], [new THREE.CircleGeometry(SEA_IN, 48), water, 0.05], [new THREE.RingGeometry(SEA_OUT - 5, SEA_OUT + 1, 72), foam, 0.03], [new THREE.RingGeometry(SEA_IN - 1, SEA_IN + 4, 48), foam, 0.03]].forEach(([g, m, y]) => {
        const o = new THREE.Mesh(g, m);
        o.rotation.x = -Math.PI / 2; o.position.y = y;
        scene.add(o);
    });
}
function buildWeather(cfg) {
    const w = WEATHER[cfg.weather];
    if (!w) return null;
    const S = 90, H = 50, rain = cfg.weather === 'rain';
    const per = rain ? 2 : 1;
    const pos = new Float32Array(w.n * 3 * per), base = [];
    for (let i = 0; i < w.n; i++) base.push([Math.random() * S, Math.random() * H, Math.random() * S, 0.7 + Math.random() * 0.6]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const obj = rain
        ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: w.color, transparent: true, opacity: 0.35 }))
        : new THREE.Points(geo, new THREE.PointsMaterial({ map: dotTex(), color: w.color, size: w.size, transparent: true, opacity: w.op, depthWrite: false }));
    obj.frustumCulled = false;
    scene.add(obj);
    let t = 0;
    const mod = (a, m) => ((a % m) + m) % m;
    return (dt, cam) => {
        t += dt;
        const c = cam.position;
        for (let i = 0; i < w.n; i++) {
            const b = base[i];
            const x = c.x - S / 2 + mod(b[0] + w.vx * b[3] * t + Math.sin(t + i) * (rain ? 0 : 1.5) - c.x, S);
            const y = c.y - 18 + mod(b[1] + w.vy * b[3] * t - c.y, H);
            const z = c.z - S / 2 + mod(b[2] - c.z, S);
            const o = i * 3 * per;
            pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
            if (rain) { pos[o + 3] = x - 0.12; pos[o + 4] = y + 1.7; pos[o + 5] = z; }
        }
        geo.attributes.position.needsUpdate = true;
    };
}
export class ParticleSystem {
    constructor(max, additive, uniforms) {
        this.max = max;
        this.cur = 0;
        this.pos = new Float32Array(max * 3);
        this.vel = new Float32Array(max * 3);
        this.col = new Float32Array(max * 4);
        this.size = new Float32Array(max);
        this.life = new Float32Array(max);
        this.maxLife = new Float32Array(max);
        this.a0 = new Float32Array(max);
        this.s0 = new Float32Array(max);
        this.grow = new Float32Array(max);
        this.grav = new Float32Array(max);
        this.keep = new Uint8Array(max);                      // 1: 공기에 느려지지 않고 달리는 펫과 함께 흘러간다
        this.geo = new THREE.BufferGeometry();
        this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
        this.geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 4));
        this.geo.setAttribute('psize', new THREE.BufferAttribute(this.size, 1));
        const mat = new THREE.ShaderMaterial({
            uniforms: uniforms,
            transparent: true,
            depthWrite: false,
            blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
            vertexShader: 'attribute vec4 pcolor; attribute float psize; uniform float uScale; varying vec4 vC;\n' +
                'void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position, 1.0);\n' +
                'gl_PointSize = min(160.0, psize * uScale / max(0.5, -mv.z)); gl_Position = projectionMatrix * mv; }',
            fragmentShader: 'varying vec4 vC;\n' +
                'void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;\n' +
                'float a = smoothstep(0.5, 0.05, d) * vC.a; gl_FragColor = vec4(vC.rgb, a);\n#include <colorspace_fragment>\n}'
        });
        this.points = new THREE.Points(this.geo, mat);
        this.points.frustumCulled = false;
    }
    emit(x, y, z, vx, vy, vz, life, size, r, g, b, a, grow, grav, keep = 0) {
        const i = this.cur;
        this.cur = (this.cur + 1) % this.max;
        this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
        this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
        this.life[i] = life; this.maxLife[i] = life;
        this.s0[i] = size; this.size[i] = size;
        this.a0[i] = a; this.grow[i] = grow || 0; this.grav[i] = grav || 0; this.keep[i] = keep;
        this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
    }
    update(step) {
        const drag = Math.pow(0.94, step);
        for (let i = 0; i < this.max; i++) {
            if (this.life[i] <= 0) continue;
            this.life[i] -= step;
            if (this.life[i] <= 0) {
                this.size[i] = 0;
                this.col[i * 4 + 3] = 0;
                continue;
            }
            const p = this.life[i] / this.maxLife[i], air = this.keep[i] ? 1 : drag;
            this.vel[i * 3] *= air;
            this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * air - this.grav[i] * step;
            this.vel[i * 3 + 2] *= air;
            this.pos[i * 3] += this.vel[i * 3] * step;
            this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * step;
            this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * step;
            this.col[i * 4 + 3] = this.a0[i] * p;
            this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - p));
        }
        this.geo.attributes.position.needsUpdate = true;
        this.geo.attributes.pcolor.needsUpdate = true;
        this.geo.attributes.psize.needsUpdate = true;
    }
}

// 다른 도로와 겹치는 쪽(분기점)에는 가드레일/연석을 그리지 않는다
function computeRoadMasks() {
    roads.forEach(R => { R.mask = [new Uint8Array(R.n), new Uint8Array(R.n)]; });
    for (let a = 0; a < roads.length; a++) {
        const R = roads[a];
        for (let i = 0; i < R.n; i++) {
            const f = R.frames[i];
            for (let b = 0; b < roads.length; b++) {
                const Q = roads[b];
                for (let j = 0; j < Q.n; j++) {
                    const lim = f.w + Q.frames[j].w + 3;
                    if (a === b) {
                        let dj = Math.abs(j - i);
                        if (R.closed) dj = Math.min(dj, R.n - dj);
                        if (dj < 50) continue;
                    }
                    const g = Q.frames[j];
                    if (Math.abs(g.y - f.y) > 5) continue;
                    const dx = g.x - f.x, dz = g.z - f.z;
                    if (dx * dx + dz * dz < lim * lim) {
                        const s = dx * f.nx + dz * f.nz;
                        R.mask[s > 0 ? 1 : 0][i] = 1;
                    }
                }
            }
        }
    }
            // 가드레일 전용 마스크: 레일이 설 '그 자리'가 다른 도로 위일 때만 제거
    const segDist = (px, pz, A, B) => {
        const ex = B.x - A.x, ez = B.z - A.z;
        const l2 = ex * ex + ez * ez || 1;
        const t = Math.max(0, Math.min(1, ((px - A.x) * ex + (pz - A.z) * ez) / l2));
        return Math.hypot(px - (A.x + ex * t), pz - (A.z + ez * t));
    };
    roads.forEach(R => { R.railMask = [new Uint8Array(R.n), new Uint8Array(R.n)]; });
    roads.forEach((R, a) => {
        for (let i = 0; i < R.n; i++) {
            const f = R.frames[i];
            [1, -1].forEach(s => {
                const px = f.x + f.nx * f.w * s, pz = f.z + f.nz * f.w * s;
                let covered = false;
                for (let b = 0; b < roads.length && !covered; b++) {
                    const Q = roads[b];
                    const segs = Q.closed ? Q.n : Q.n - 1;
                    for (let j = 0; j < segs; j++) {
                        if (a === b) {
                            if (!R.closed) break;
                            let dj = Math.abs(j - i);
                            dj = Math.min(dj, R.n - dj);
                            if (dj < 50) continue;
                        }
                        const A = Q.frames[j], B = Q.frames[(j + 1) % Q.n];
                        if (Math.abs(A.x - px) > A.w + 12 || Math.abs(A.z - pz) > A.w + 12) continue;
                        if (Math.abs((A.y + B.y) / 2 - f.y) > 5) continue;
                        if (segDist(px, pz, A, B) < A.w - 0.8) { covered = true; break; }
                    }
                }
                if (covered) R.railMask[s > 0 ? 1 : 0][i] = 1;
            });
        }
    });}

function wedgeHeightAt(w, px, pz) {
    const rx = px - w.x, rz = pz - w.z;
    const s = rx * w.dx + rz * w.dz;
    const t = rx * w.nx + rz * w.nz;
    if (s < 0 || s > w.len || Math.abs(t) > w.wid) return 0;
    return w.h * s / w.len;
}

function surfaceAt(R, i, px, pz) {
    const F = R.frames, n = R.n;
    const f = F[i];
    let best = null;
    const tryIdx = (i0, i1) => {
        const A = F[i0], B = F[i1];
        const ex = B.x - A.x, ez = B.z - A.z;
        const l2 = ex * ex + ez * ez || 1;
        let t = ((px - A.x) * ex + (pz - A.z) * ez) / l2;
        const raw = t;
        t = Math.max(0, Math.min(1, t));
        const cx = A.x + ex * t, cz = A.z + ez * t;
        const lat = Math.hypot(px - cx, pz - cz);
        if (best && lat >= best.lat) return;
        const mix = k => A[k] + (B[k] - A[k]) * t, w = mix('w'), side = Math.max(-w, Math.min(w, (px - cx) * mix('nx') + (pz - cz) * mix('nz')));
        best = { y: mix('y') + side * mix('b'), lat, raw, i0, cx, cz, w };
    };
    if (R.closed) {
        tryIdx(i, (i + 1) % n);
        tryIdx((i - 1 + n) % n, i);
    } else {
        if (i < n - 1) tryIdx(i, i + 1);
        if (i > 0) tryIdx(i - 1, i);
        if (R.id === 0) return best;                       // 이어지지 않는 본도로의 양 끝은 둥근 광장. 그 둘레가 벽이 된다
        // 도로 끝 밖이면 무효
        if (i === 0 && best && best.i0 === 0 && best.raw < 0) return null;
        if (i === n - 1 && best && best.i0 === n - 2 && best.raw > 1) return null;
    }
    return best;
}


/* ---------------- 도로 메쉬 ---------------- */
/* 도로를 따라가는 띠. offA/offB 는 중심에서 옆으로 잰 거리 (구간 폭이 달라 함수로 받는다). 충돌 계산과 같은 프레임·뱅크를 쓴다 */
function buildRibbon(R, offA, offB, yOff, colorFn, mat) {
    const n = R.n, segs = R.closed ? n : n - 1, pos = [], col = [], uv = [], idx = [];
    let v = 0;
    for (let i = 0; i < segs; i++) {
        const c = colorFn(i);
        if (!c) continue;
        const A = R.frames[i], B = R.frames[(i + 1) % n], a0 = offA(A), a1 = offB(A), b0 = offA(B), b1 = offB(B), s = i * 5.2 / 11;
        pos.push(...edge(A, a0, yOff), ...edge(A, a1, yOff), ...edge(B, b0, yOff), ...edge(B, b1, yOff));
        uv.push(a0 / 11, s, a1 / 11, s, b0 / 11, s + 5.2 / 11, b1 / 11, s + 5.2 / 11);
        for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b);
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        v += 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}
const ribbonMat = (offset, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: rough, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset, ...extra
});
const glowRibbon = (offset, opacity) => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset });

/* 아스팔트 결: 자갈 알갱이 + 타이어가 지나간 두 줄 / 네온 맵은 패널 이음선 */
function roadTexture(cfg) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) { const v = 200 + Math.random() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v},.5)`; const s = 1 + Math.random() * 1.6; g.fillRect(Math.random() * 256, Math.random() * 256, s, s); }
    if (cfg.neon) { g.strokeStyle = 'rgba(120,130,190,.55)'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256); g.strokeStyle = 'rgba(170,180,230,.4)'; g.lineWidth = 1.5; g.strokeRect(20, 20, 216, 216); }
    else for (let i = 0; i < 9; i++) { g.strokeStyle = 'rgba(150,150,155,.35)'; g.lineWidth = 1; g.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x += (Math.random() - 0.5) * 40, y += Math.random() * 26); g.stroke(); }
    const t = canvasTex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

/* 떠 있는 도로의 옆면과 바닥 */
function buildDeck(R, cfg) {
    const runs = []; let cur = [];
    const n = R.n, high = i => { const f = R.frames[i]; return Math.max(f.y - Math.abs(f.b) * f.w - groundAt(f.x, f.z), f.y - f.by) > 0.6 || Math.abs(f.b) > 0.012; };
    for (let i = 0; i <= (R.closed ? n : n - 1); i++) { if (high(i % n)) cur.push(i % n); else if (cur.length) { runs.push(cur); cur = []; } }
    if (cur.length) runs.push(cur);
    const mat = R.deckMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: cfg.neon ? 0.4 : 0.05, side: THREE.DoubleSide, envMap: worldEnv, envMapIntensity: 0.3 });
    const c1 = cfg.skin ? cfg.skin.deck : cfg.temple ? 0xf1eee9 : cfg.neon ? 0x2a3272 : cfg.dark ? 0x3b4263 : 0x9aa0ab, c2 = cfg.skin ? cfg.skin.under : cfg.temple ? 0xb9bed8 : cfg.neon ? 0x171b45 : cfg.dark ? 0x23283f : 0x6a707c;
    // 갈림길처럼 다른 길과 이어지는 쪽은 테두리가 그 길 위로 튀어나오지 않게 도로 밑으로 접어 넣는다 (앞뒤 한 칸까지)
    const wrapI = i => (R.closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))), tuck = [0, 1].map(s => R.frames.map((_, i) => R.railMask[s][i] || R.railMask[s][wrapI(i - 1)] || R.railMask[s][wrapI(i + 1)]));
    const lip = (f, i, s) => { const w = f.w; return tuck[s > 0 ? 1 : 0][i] ? [[s * (w - 0.4), -0.5], [s * (w - 0.4), -0.7], [s * (w - 0.4), -0.9]] : [[s * w, 0.05], [s * (w + 0.9), 0.05], [s * (w + 0.9), -0.9]]; };
    runs.forEach(ids => {
        if (ids.length < 2) return;
        const run = ids.map(i => R.frames[i]);
        // 가장자리 난간 받침 → 비스듬한 옆면 → 가운데가 두꺼운 상자 거더
        const m = new THREE.Mesh(sweep(run, (f, k) => [...lip(f, ids[k], 1), [f.w * 0.55, -1.5], [f.w * 0.42, -2.6], [-f.w * 0.42, -2.6], [-f.w * 0.55, -1.5], ...lip(f, ids[k], -1).reverse()], k => (k > 2 && k < 7 ? c2 : c1)), mat);
        m.castShadow = true;
        scene.add(m);
    });
}

/* 도로 끝의 반원 광장: 끝점을 중심으로 돌아가는 프레임. 난간·옆면을 본도로와 같은 단면으로 이어 그린다 */
function capFrames(f, dir) {
    return Array.from({ length: 17 }, (_, k) => { const a = Math.PI * k / 16, c = Math.cos(a), s = Math.sin(a) * dir; return { ...f, b: 0, nx: f.nx * c + f.tx * s, nz: f.nz * c + f.tz * s }; });
}
function buildCaps(R, cfg, mats) {
    [[R.frames[0], -1], [R.frames[R.n - 1], 1]].forEach(([f, dir]) => {
        const run = capFrames(f, dir), white = () => 0xffffff, col = new THREE.Color(cfg.road).offsetHSL(0, 0, 0.05), stone = new THREE.Color(cfg.skin ? cfg.skin.deck : 0xf1eee9);
        const top = new THREE.Mesh(sweep(run, g => [[0, 0.08], [g.w, 0.08]], () => col), mats.road[0]);
        top.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(top.geometry.attributes.position.count * 2), 2));
        top.receiveShadow = true;
        scene.add(top, new THREE.Mesh(sweep(run, g => [[g.w - 1.3, 0.11], [g.w - 0.1, 0.11]], white), mats.curb),
            new THREE.Mesh(sweep(run, g => [[g.w, 0.05], [g.w + 0.9, 0.05], [g.w + 0.9, -0.9], [g.w * 0.55, -1.5], [g.w * 0.42, -2.6], [0, -2.6]], () => stone), R.deckMat));
    });
}

/* 갈림길 끝에서 벌어진 두 난간의 끝을 짝지어 짧은 난간으로 잇는다 */
function railJoints(ends) {
    const out = [], used = new Set();
    ends.forEach((a, i) => {
        if (used.has(i)) return;
        let best = -1, bd = 17;
        ends.forEach((b, j) => { const d = Math.hypot(a.x - b.x, a.z - b.z); if (j !== i && !used.has(j) && b.id !== a.id && Math.abs(a.f.y - b.f.y) < 3 && d < bd) { bd = d; best = j; } });
        if (best < 0 || bd < 0.5) return;
        const b = ends[best]; used.add(i); used.add(best);
        const dx = (b.x - a.x) / bd, dz = (b.z - a.z) / bd, ix = a.f.nx * a.s + b.f.nx * b.s, iz = a.f.nz * a.s + b.f.nz * b.s, k = -dz * ix + dx * iz < 0 ? -1 : 1;     // 바깥쪽(섬 안쪽)을 향하는 옆 방향
        const at = e => { const y = (e.id ? e.f.y : e.f.by) + e.s * e.f.w * e.f.b; return { ...e.f, joint: true, x: e.x, z: e.z, y, by: y, b: 0, w: 0, nx: -dz * k, nz: dx * k }; };
        out.push([at(a), at(b)]);
    });
    return out;
}

function buildRoadMeshes(R, cfg, mats, joints) {
    const base = R.id === 0 ? 0 : 0.03, cut = R.kind === 'cut', neon = cfg.neon, w = f => f.w, F = R.frames;
    if (joints) return rails();
    const mask = (i, s) => R.mask[s > 0 ? 1 : 0][i];
    const C = (hex, l = 0) => new THREE.Color(hex).offsetHSL(0, 0, l), asphalt = C(cfg.road, cfg.neon ? 0.03 : 0.05);
    // 구간마다 다른 노면: 좁은 다리는 판자/강판, 넓은 광장은 밝은 타일. 지름길·갈림길은 본선과 같은 색
    const kinds = {
        temple: [asphalt, C(cfg.road, 0.065)],
        main: [asphalt, C(cfg.road, cfg.neon ? 0.045 : 0.065)], slick: [C(0xa9def8), C(0x97d0f2)], bridge: cfg.skin && cfg.skin.bridge ? [C(cfg.skin.bridge), C(cfg.skin.bridge, 0.035)] : neon ? [C(0x2b3a86), C(0x22306e)] : cfg.dark ? [C(0x4a5270), C(0x424a66)] : [C(0xa9805a), C(0x97704c)],
        plaza: [C(cfg.road, 0.13), C(cfg.road, 0.07)]
    };
    const kind = i => (R.slick && R.slick[i] ? 'slick' : cfg.temple ? 'temple' : R.id ? 'main' : F[i].w < 12.6 ? 'bridge' : F[i].w > 20.5 ? 'plaza' : 'main');
    const road = buildRibbon(R, f => -f.w, w, 0.08 + base, i => { const k = kind(i); return kinds[k][k === 'plaza' ? (i >> 1) % 2 : i % 2]; }, mats.road[R.id === 0 ? 0 : 1]);
    road.receiveShadow = true;
    scene.add(road);

    if (R.slick) scene.add(buildRibbon(R, f => 1.4 - f.w, f => f.w - 1.4, 0.1, i => (R.slick[i] ? C(0xdff5ff) : null), ribbonMat(2, 0.05, { envMap: worldEnv, envMapIntensity: 1.2, metalness: 0.5, transparent: true, opacity: 0.55 })));      // 얼음 노면의 반사
    const white = C(0xffffff), nA = neon && C(neon[0]), nB = neon && C(neon[1]);
    [1, -1].forEach(s => {
        const line = neon ? (s > 0 ? nA : nB) : white;
        scene.add(buildRibbon(R, f => s * (f.w - 2.0), f => s * (f.w - 1.45), 0.12 + base, i => (mask(i, s) ? null : line), neon ? mats.line : mats.paint));
        if (neon) scene.add(buildRibbon(R, f => s * (f.w - 4.4), f => s * (f.w - 0.2), 0.13 + base, i => (mask(i, s) ? null : line), mats.halo));
    });
    if (!cut) {
        const dash = C(0xe5e7eb), lane = C(cfg.skin ? cfg.skin.lane : neon || cfg.temple ? 0x8fb4ff : 0xf5d565);
        scene.add(buildRibbon(R, () => -0.22, () => 0.22, 0.11 + base, i => ((i % 6) < 3 ? dash : null), mats.paint));
        // 넓은 구간엔 차선을 더 긋는다
        [1, -1].forEach(s => scene.add(buildRibbon(R, f => s * f.w * 0.5 - 0.14, f => s * f.w * 0.5 + 0.14, 0.11 + base, i => (F[i].w > 16.5 && (i % 4) < 2 && !mask(i, s) ? lane : null), mats.paint)));
    }
    const cA = C(cfg.curb[0]), cB = C(cfg.curb[1]);
    [1, -1].forEach(s => scene.add(buildRibbon(R, f => s * (f.w - 1.3), f => s * (f.w - 0.1), 0.1 + base, i => (mask(i, s) ? null : (i % 2 ? cA : cB)), mats.curb)));
    buildDeck(R, cfg);
    if (!R.closed && R.id === 0) buildCaps(R, cfg, mats);

    rails();
    // 방호벽 + 금속 난간 (다른 도로와 이어지는 곳은 끊는다)
    function rails() { const C = hex => new THREE.Color(hex), nA = neon && C(neon[0]), nB = neon && C(neon[1]); [1, -1].forEach(s => {
        const n = R.n, on = i => !R.railMask[s > 0 ? 1 : 0][i], runs = [];
        let cur = [], start = 0;
        if (R.closed) { let k0 = -1; for (let i = 0; i < n; i++) if (!on(i)) { k0 = i; break; } start = k0 < 0 ? 0 : (k0 + 1) % n; }
        const whole = R.closed && F.every((_, i) => on(i));
        for (let q = 0; q < n; q++) { const i = (start + q) % n; if (on(i)) cur.push(F[i]); else if (cur.length) { runs.push(cur); cur = []; } }
        if (cur.length) runs.push(cur);
        if (joints) { runs.length = 0; if (s > 0) runs.push(...joints); }
        const cw = C(cfg.skin ? cfg.skin.wall : cfg.temple ? 0xf6f3ee : neon ? 0x2c3576 : cfg.dark ? 0x7d86a8 : 0xd8dce4), cs = C(cfg.curb[0]);
        if (R.id === 0 && !R.closed && s > 0) runs.push(capFrames(F[0], -1), capFrames(F[n - 1], 1));      // 끝이 있는 코스의 양 끝 광장
        runs.forEach(run => {
            if (run.length < 2) return;
            if (!whole && !run[0].joint) [run[0], run[run.length - 1]].forEach(f => mats.ends.push({ f, s, x: f.x + f.nx * f.w * s, z: f.z + f.nz * f.w * s, id: R.id }));
            const wall = new THREE.Mesh(sweep(run, f => [[s * f.w, -0.1], [s * (f.w + 0.12), 0.35], [s * (f.w + 0.3), 0.95], [s * (f.w + 0.62), 0.95], [s * (f.w + 0.85), -0.4]], (k, i) => (!neon && k > 0 && k < 3 && (i >> 2) % 4 === 0 ? cs : cw), whole, R.id === 0), mats.wall);
            const rail = new THREE.Mesh(sweep(run, f => Array.from({ length: 7 }, (_, k) => { const a = k / 6 * Math.PI * 2; return [s * (f.w + 0.45) + Math.cos(a) * 0.2, 1.55 + Math.sin(a) * 0.2]; }), () => 0xffffff, whole, R.id === 0), neon ? (s > 0 ? mats.tubeA : mats.tubeB) : mats.rail);
            wall.castShadow = rail.castShadow = true;
            scene.add(wall, rail);
            if (neon) scene.add(new THREE.Mesh(sweep(run, f => [[s * (f.w + 0.35), 0.3], [s * (f.w + 0.45), 1.55], [s * (f.w + 0.6), 3.2]], k => (k === 1 ? (s > 0 ? nA : nB) : 0x000000), whole, R.id === 0), mats.halo));
            for (let k = 0; k < run.length; k += 2) mats.posts.push(edge(run[k], s * (run[k].w + 0.45), 1.2, R.id === 0));
        });
    }); }
}

/* 고가 받침: 기둥 + 가로보. 아래로 다른 도로가 지나면 세우지 않는다 */
function buildSupports(cfg) {
    const cols = [], beams = [], d = new THREE.Object3D(), q = new THREE.Vector3();
    roads.forEach(R => {
        for (let i = 2; i < R.n; i += 7) {
            const f = R.frames[i], g = groundAt(f.x, f.z), h = f.by - 2.4 - g;
            if (h < 1.6) continue;
            const wide = f.w > 11 ? [-0.36, 0.36] : [0];
            if (roads.some(Q => Q.frames.some((p, j) => j % 2 === 0 && p.y < f.y - 3 && (p.x - f.x) ** 2 + (p.z - f.z) ** 2 < (p.w + f.w * 0.5 + 3) ** 2))) continue;
            wide.forEach(o => { q.set(...edge(f, o * f.w, 0, true)); const gy = groundAt(q.x, q.z) - 1; d.position.set(q.x, (f.by - 2.4 + gy) / 2, q.z); d.rotation.set(0, 0, 0); d.scale.set(1, f.by - 2.4 - gy, 1); d.updateMatrix(); cols.push({ m: d.matrix.clone() }); });
            d.position.set(f.x, f.by - 2.7, f.z); d.rotation.set(0, Math.atan2(f.tx, f.tz), 0); d.scale.set(f.w * 1.25, 1.3, 2.4); d.updateMatrix(); beams.push({ m: d.matrix.clone() });
        }
    });
    if (!cols.length) return;
    const mat = new THREE.MeshStandardMaterial({ color: cfg.skin ? cfg.skin.under : cfg.neon ? 0x343d85 : cfg.dark ? 0x4b5478 : 0xa7acb6, roughness: 0.82 });
    scatter(scene, new THREE.CylinderGeometry(1.15, 1.5, 1, 14), mat, cols);
    scatter(scene, new THREE.BoxGeometry(1, 1, 1), mat, beams);
}
function buildWedgeMesh(w) {
    const S = Math.max(2, Math.ceil(w.len / 2.6));
    const pos = [], col = [];
    const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
    const yel = new THREE.Color(0xfacc15), blk = new THREE.Color(0x1f2937), red = new THREE.Color(0xef4444), grey = new THREE.Color(0x475569);
    const W = w.wid, L = w.len, H = w.h;
    for (let k = 0; k < S; k++) {
        const z0 = L * k / S, z1 = L * (k + 1) / S;
        const y0 = H * z0 / L, y1 = H * z1 / L;
        const c = k % 2 ? blk : yel;
        push(-W, y0, z0, c); push(W, y0, z0, c); push(-W, y1, z1, c);
        push(W, y0, z0, c); push(W, y1, z1, c); push(-W, y1, z1, c);
    }
    push(-W, 0, L, red); push(W, 0, L, red); push(-W, H, L, red);
    push(W, 0, L, red); push(W, H, L, red); push(-W, H, L, red);
    [-W, W].forEach(x => {
        push(x, 0, 0, grey); push(x, H, L, grey); push(x, 0, L, grey);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }));
    mesh.position.set(w.x, w.baseY + 0.1, w.z);
    mesh.rotation.y = Math.atan2(w.dx, w.dz);
    mesh.castShadow = true;
    return mesh;
}

function buildTrackWorld(mapId) {
    const cfg = MAPS[mapId];
    const main = roads[0];
    const w = main.frames[0].w;

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(2600, 2600),
        new THREE.MeshStandardMaterial({ map: makeGroundTexture(cfg), roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    const sky = cfg.temple || cfg.floating;
    if (roads[0].closed === false) ground.scale.setScalar(1.35);
    if (!sky) scene.add(ground);                          // 하늘 위 맵에는 땅이 없다 (구름 바다는 temple.js)

    lod = [];
    groundAt = cfg.layout.terrain ? buildTerrain(scene, cfg, roads) : () => (sky ? -20 : 0);
    const tex = roadTexture(cfg), neon = cfg.neon, wet = cfg.wet ? 0.28 : neon ? 0.42 : 0.86;
    const glossy = cfg.wet || neon ? { map: tex, envMap: worldEnv, envMapIntensity: 0.55, metalness: 0.15 } : { map: tex };
    const mats = {
        road: [ribbonMat(0, wet, glossy), ribbonMat(1, wet, glossy)], paint: ribbonMat(3, 0.7), curb: ribbonMat(4, 0.6),
        line: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), halo: glowRibbon(6, 0.3),
        wall: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }),
        rail: new THREE.MeshStandardMaterial({ color: cfg.rail, metalness: 0.75, roughness: 0.28, side: THREE.DoubleSide, envMap: worldEnv }),
        tubeA: neon && new THREE.MeshBasicMaterial({ color: neon[0], side: THREE.DoubleSide }), tubeB: neon && new THREE.MeshBasicMaterial({ color: neon[1], side: THREE.DoubleSide }), posts: [], ends: []
    };
    roads.forEach(R => buildRoadMeshes(R, cfg, mats));
    const joints = railJoints(mats.ends);
    if (joints.length) buildRoadMeshes(main, cfg, mats, joints);
    scatter(scene, new THREE.CylinderGeometry(0.11, 0.13, 0.8, 8), new THREE.MeshStandardMaterial({ color: 0x8d97a8, roughness: 0.4, metalness: 0.6, envMap: worldEnv }), mats.posts.map(p => ({ m: new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]) })), 240, lod);
    if (!sky) buildSupports(cfg);
    // 도로 전체 점프대 표시 (노랑/검정 줄무늬, 끝은 빨강)
    if (main.ramps.length) {
        const ry = new THREE.Color(0xfacc15), rk = new THREE.Color(0x1f2937), rr = new THREE.Color(0xef4444);
        const marks = {};
        main.ramps.forEach(r => {
            for (let k = 0; k < r.len; k++) marks[(r.a + k) % main.n] = cfg.skin ? new THREE.Color(cfg.skin.ramp[k >= r.len - 1 ? 2 : k % 2]) : cfg.temple ? new THREE.Color(k >= r.len - 1 ? 0xffffff : k % 2 ? 0x1d5fe6 : 0x8fe4ff) : (k >= r.len - 1) ? rr : (k % 2 ? rk : ry);
        });
        scene.add(buildRibbon(main, f => 1.6 - f.w, f => f.w - 1.6, 0.17, i => marks[i] || null, ribbonMat(5, 0.5)));
    }

    // 출발선 (출발과 도착이 다른 코스는 결승선도 따로)
    const checkerCanvas = document.createElement('canvas');
    checkerCanvas.width = checkerCanvas.height = 128;
    const cctx = checkerCanvas.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
            cctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
            cctx.fillRect(x * 16, y * 16, 16, 16);
        }
    }
    const checkMat = new THREE.MeshBasicMaterial({
        map: canvasTex(checkerCanvas), side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5
    });
    const line = (f, arch) => {
        const turn = Math.atan2(f.tx, f.tz) + Math.PI, g = new THREE.PlaneGeometry(f.w * 2 - 2.4, 6);
        g.rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, checkMat);
        m.rotation.y = arch.rotation.y = turn;
        m.position.set(f.x, f.y + 0.14, f.z);
        arch.position.set(f.x, f.y, f.z);
        scene.add(m, arch);
    };
    const f0 = main.frames[main.start];
    if (cfg.skin) {
        const skin = cfg.skin, fe = main.frames[main.finish];
        line(f0, templeArch(f0.w, worldEnv, { text: 'START', colors: skin.start, spires: true, skin }));
        line(fe, templeArch(fe.w, worldEnv, { text: 'FINISH', colors: skin.finish, spires: true, big: true, skin }));
    } else if (cfg.temple) {
        line(f0, templeArch(w, worldEnv, { text: 'START', colors: ['#1458e0', '#2fb4ff'], wings: !cfg.floating, spires: !!cfg.floating, big: true }));
        line(main.frames[main.finish], templeArch(main.frames[main.finish].w, worldEnv, { text: 'FINISH', colors: ['#6a1fd0', '#c04cff'], spires: true, big: true }));
    } else line(f0, buildArch(w));
    buildCornerSigns(main, cfg);
    wedges.forEach(wd => scene.add(buildWedgeMesh(wd)));
    buildBoostPads(mapId);
    buildPillars(cfg);
    if (!sky) buildTrees(cfg);
    buildScenery(mapId);
    structures = buildStructures({ scene, cfg, id: mapId, roads, pads: boostPads, wedges, ground: groundAt, env: worldEnv, lod, clear: (x, z, r) => !inSea(x, z) && distToTrackSq(x, z, r) > r * r });
}


function makePadTexture(blue) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = blue ? 'rgba(6, 30, 110, 0.7)' : 'rgba(30, 15, 0, 0.55)';
    g.fillRect(0, 0, 128, 256);
    g.strokeStyle = blue ? '#7fe3ff' : '#fde047';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 120, 248);
    [200, 140, 80].forEach((y, k) => {
        g.fillStyle = (blue ? ['#2f8bff', '#5cc4ff', '#d5f6ff'] : ['#f59e0b', '#fbbf24', '#fde047'])[k];
        g.beginPath();
        g.moveTo(64, y - 48);
        g.lineTo(116, y);
        g.lineTo(116, y + 24);
        g.lineTo(64, y - 24);
        g.lineTo(12, y + 24);
        g.lineTo(12, y);
        g.closePath();
        g.fill();
    });
    return canvasTex(c);
}

function addPad(geo, x, y, z, heading, pitch) {
    const mesh = new THREE.Mesh(geo, boostPadMat);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = heading + Math.PI;
    mesh.rotation.x = pitch || 0;
    mesh.position.set(x, y, z);
    scene.add(mesh);
    boostPads.push({ x, z, y, last: -1e9 });
}

function buildBoostPads(mapId) {
    const cfg = MAPS[mapId];
    boostPads = [];
    boostPadMat = new THREE.MeshBasicMaterial({
        map: makePadTexture(cfg.temple || (cfg.skin && cfg.skin.pad)), transparent: true, side: THREE.DoubleSide, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6
    });
    const geo = new THREE.PlaneGeometry(7, 12);
    geo.rotateX(-Math.PI / 2);
    const main = roads[0], K = cfg.layout.scale || 1;
    const offs = [0, -6, 6];
    (cfg.layout.pads || []).forEach((p, k) => {
        const i = tgNearest(main.frames, p[0] * K, p[1] * K, cfg.layout.path ? p[2] : undefined);
        const f = main.frames[i];
        const f1 = main.frames[(i + 1) % main.n];
        const o = Math.min(f.w - 6, Math.abs(offs[k % 3])) * Math.sign(offs[k % 3]);
        const run = Math.hypot(f1.x - f.x, f1.z - f.z) || 1;
        // 좁은 점프대로 들어가는 길목에는 가속 패드를 두지 않는다 (너무 빨라 도로 밖까지 날아간다)
        if (wedges.some(w => { const s = (f.x - w.x) * w.dx + (f.z - w.z) * w.dz; return s > -110 && s < w.len + 4 && Math.abs((f.x - w.x) * w.nx + (f.z - w.z) * w.nz) < f.w; })) return;
        addPad(geo, f.x + f.nx * o, f.y + o * f.b + 0.2, f.z + f.nz * o, Math.atan2(f.tx, f.tz), Math.atan2(f1.y - f.y, run));
    });
}

/* ---------------- 기둥(장식) ---------------- */
function buildPillars(cfg) {
    (cfg.layout.pillars || []).forEach(p => {
        const c = cfg.pillarColors || [0x475569, 0x94a3b8];
        let parts = [];
        if (p.kind === 'rock') {
            const gr = [0, p.h, c[0], c[1]];
            parts = [
                P(new THREE.DodecahedronGeometry(p.r, 1), 0, p.h * 0.2, 0, { grad: gr, sy: p.h * 0.4 / p.r, ry: 0.4 }),
                P(new THREE.DodecahedronGeometry(p.r * 0.72, 1), 3, p.h * 0.52, -2, { grad: gr, sy: p.h * 0.32 / (p.r * 0.72), ry: 1.1 }),
                P(new THREE.DodecahedronGeometry(p.r * 0.45, 1), 0, p.h * 0.8, 1, { grad: gr, sy: p.h * 0.26 / (p.r * 0.45), ry: 2 })
            ];
        } else if (p.kind === 'ice') {
            const gr = [0, p.h, c[0], c[1]];
            parts = [
                P(new THREE.OctahedronGeometry(p.r, 0), 0, p.h * 0.42, 0, { grad: gr, sy: p.h * 0.5 / p.r }),
                P(new THREE.OctahedronGeometry(p.r * 0.6, 0), p.r * 0.9, p.h * 0.22, 3, { grad: gr, sy: p.h * 0.26 / (p.r * 0.6), rz: -0.3 }),
                P(new THREE.OctahedronGeometry(p.r * 0.55, 0), -p.r * 0.9, p.h * 0.2, -3, { grad: gr, sy: p.h * 0.24 / (p.r * 0.55), rz: 0.3 })
            ];
        } else {
            const gr = [0, p.h, 0x334155, 0x94a3b8];
            parts = [P(new THREE.CylinderGeometry(p.r * 0.85, p.r, p.h * 0.62, 20), 0, p.h * 0.31, 0, { grad: gr }),
                P(new THREE.CylinderGeometry(p.r * 0.6, p.r * 0.85, p.h * 0.26, 20), 0, p.h * 0.75, 0, { grad: gr }),
                P(new THREE.ConeGeometry(p.r * 0.6, p.h * 0.14, 20), 0, p.h * 0.95, 0, { color: 0x64748b }),
                P(new THREE.CylinderGeometry(0.5, 0.5, p.h * 0.2, 6), 0, p.h * 1.1, 0, { color: 0xff4d4d })];
            [0.15, 0.3, 0.45, 0.6].forEach(f => parts.push(P(new THREE.TorusGeometry(p.r * (1 - f * 0.15), 1.1, 6, 28), 0, p.h * f, 0, { rx: Math.PI / 2, color: 0xfacc15 })));
        }
        const mesh = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.7, metalness: 0.1 }));
        mesh.position.set(p.x, 0, p.z);
        scene.add(mesh);
    });
}

function distToTrackSq(px, pz) {
    let best = Infinity;
    for (let r = 0; r < roads.length; r++) {
        const F = roads[r].frames;
        for (let i = 0; i < F.length; i += 2) {
            const dx = F[i].x - px, dz = F[i].z - pz;
            const e = Math.max(0, Math.sqrt(dx * dx + dz * dz) - F[i].w), d = e * e;
            if (d < best) best = d;
        }
    }
    (roads.length ? MAPS[currentMapId].layout.pillars || [] : []).forEach(p => {
        const dx = p.x - px, dz = p.z - pz;
        const d = Math.max(0, Math.hypot(dx, dz) - p.r - 6);
        if (d * d < best) best = d * d;
    });
    return best;
}

function buildSky() {
    const cfg = MAPS[currentMapId];
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 256;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#' + new THREE.Color(cfg.skyTop).getHexString());
    grad.addColorStop(0.36, '#' + new THREE.Color(cfg.sky).getHexString());
    grad.addColorStop(0.5, '#' + new THREE.Color(cfg.horizon).getHexString());
    grad.addColorStop(1, '#' + new THREE.Color(cfg.horizon).getHexString());
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 256);

    const tex = canvasTex(canvas);
    const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1800, 24, 16),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    scene.add(dome);

    if (cfg.sun) {
        const sc = document.createElement('canvas');
        sc.width = sc.height = 128;
        const sg = sc.getContext('2d', { willReadFrequently: true });
        const rad = sg.createRadialGradient(64, 64, 2, 64, 64, 64);
        rad.addColorStop(0, cfg.sun);
        rad.addColorStop(0.45, cfg.sun.replace('1)', '0.45)'));
        rad.addColorStop(1, 'rgba(255,255,255,0)');
        sg.fillStyle = rad;
        sg.fillRect(0, 0, 128, 128);

        const sun = new THREE.Sprite(new THREE.SpriteMaterial({
            map: canvasTex(sc), transparent: true, fog: false, depthWrite: false
        }));
        sun.position.set(380, 330, -900);
        sun.scale.set(300, 300, 1);
        scene.add(sun);
    }
    return dome;
}

function makeGroundTexture(cfg) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#' + new THREE.Color(cfg.ground).getHexString();
    ctx.fillRect(0, 0, 128, 128);

    const dotColor = '#' + new THREE.Color(cfg.groundDot).getHexString();
    for (let i = 0; i < 380; i++) {
        ctx.globalAlpha = 0.05 + Math.random() * 0.2;
        ctx.fillStyle = dotColor;
        const size = 2 + Math.random() * 5;
        ctx.fillRect(Math.random() * 128, Math.random() * 128, size, size);
    }
    ctx.globalAlpha = 1;

    const tex = canvasTex(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(120, 120);
    return tex;
}

export function P(geo, x, y, z, o) {
    o = o || {};
    return { geo, x, y, z, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0, sx: o.sx || 1, sy: o.sy || 1, sz: o.sz || 1, color: o.color, grad: o.grad };
}

export function mergeParts(parts) {
    const pos = [], col = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const pp = new THREE.Vector3(), sc = new THREE.Vector3();
    const c = new THREE.Color(), c1 = new THREE.Color(), c2 = new THREE.Color();
    parts.forEach(p => {
        const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
        e.set(p.rx, p.ry, p.rz, 'YXZ');
        q.setFromEuler(e);
        m.compose(pp.set(p.x, p.y, p.z), q, sc.set(p.sx, p.sy, p.sz));
        g.applyMatrix4(m);
        const pa = g.attributes.position;
        for (let i = 0; i < pa.count; i++) {
            const y = pa.getY(i);
            pos.push(pa.getX(i), y, pa.getZ(i));
            if (p.grad) {
                const t = Math.max(0, Math.min(1, (y - p.grad[0]) / (p.grad[1] - p.grad[0])));
                c1.set(p.grad[2]);
                c2.set(p.grad[3]);
                c.copy(c1).lerp(c2, t);
            } else {
                c.set(p.color);
            }
            col.push(c.r, c.g, c.b);
        }
        g.dispose();
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
}

export function treeParts(kind, c1, c2) {
    const brown = 0x6b4423;
    switch (kind) {
        case 'pine':
        case 'snowpine': {
            const gr = [2.5, 15, c1, c2];
            return [
                P(new THREE.CylinderGeometry(0.45, 0.72, 3.2, 6), 0, 1.6, 0, { color: brown }),
                P(new THREE.ConeGeometry(4.4, 6, 8), 0, 5.2, 0, { grad: gr }),
                P(new THREE.ConeGeometry(3.6, 5.5, 8), 0, 8.4, 0, { grad: gr }),
                P(new THREE.ConeGeometry(2.6, 5, 8), 0, 11.3, 0, { grad: gr }),
                P(new THREE.ConeGeometry(1.4, 3.4, 8), 0, 14.0, 0, { grad: gr })
            ];
        }
        case 'round': {
            const gr = [4, 11.5, c1, c2];
            return [
                P(new THREE.CylinderGeometry(0.5, 0.85, 4.6, 7), 0, 2.3, 0, { color: brown }),
                P(new THREE.IcosahedronGeometry(3.4, 1), 0, 7.2, 0, { grad: gr, sy: 0.92 }),
                P(new THREE.IcosahedronGeometry(2.7, 1), 2.3, 5.9, 0.9, { grad: gr }),
                P(new THREE.IcosahedronGeometry(2.6, 1), -2.2, 6.1, -1.1, { grad: gr }),
                P(new THREE.IcosahedronGeometry(2.4, 1), 0.5, 9.4, 0.5, { grad: gr })
            ];
        }
        case 'bush': {
            const gr = [0, 3, c1, c2];
            return [
                P(new THREE.IcosahedronGeometry(1.5, 1), 0, 1.0, 0, { grad: gr, sy: 0.8 }),
                P(new THREE.IcosahedronGeometry(1.1, 1), 1.3, 0.8, 0.5, { grad: gr, sy: 0.8 }),
                P(new THREE.IcosahedronGeometry(1.0, 1), -1.2, 0.7, -0.4, { grad: gr, sy: 0.8 })
            ];
        }
        case 'cactus': {
            const gr = [0, 9, c1, c2];
            return [
                P(new THREE.CylinderGeometry(0.95, 1.05, 8, 8), 0, 4, 0, { grad: gr }),
                P(new THREE.SphereGeometry(0.95, 8, 6), 0, 8, 0, { grad: gr }),
                P(new THREE.CylinderGeometry(0.5, 0.5, 2.2, 7), 1.6, 4.4, 0, { grad: gr, rz: Math.PI / 2 }),
                P(new THREE.CylinderGeometry(0.5, 0.5, 2.8, 7), 2.6, 5.7, 0, { grad: gr }),
                P(new THREE.SphereGeometry(0.5, 7, 6), 2.6, 7.1, 0, { grad: gr }),
                P(new THREE.CylinderGeometry(0.45, 0.45, 1.8, 7), -1.4, 5.4, 0, { grad: gr, rz: Math.PI / 2 }),
                P(new THREE.CylinderGeometry(0.45, 0.45, 2.2, 7), -2.3, 6.4, 0, { grad: gr }),
                P(new THREE.SphereGeometry(0.45, 7, 6), -2.3, 7.5, 0, { grad: gr })
            ];
        }
        case 'rock': {
            const gr = [0, 3.2, c1, c2];
            return [
                P(new THREE.DodecahedronGeometry(2.2, 0), 0, 1.2, 0, { grad: gr, sx: 1.3, sy: 0.85, sz: 1.05, ry: 0.5 }),
                P(new THREE.DodecahedronGeometry(1.3, 0), 2.3, 0.7, 0.9, { grad: gr, sy: 0.8, ry: 1.2 }),
                P(new THREE.DodecahedronGeometry(0.9, 0), -1.9, 0.5, -1.2, { grad: gr, ry: 2.1 })
            ];
        }
        case 'palm': {
            const parts = [P(new THREE.CylinderGeometry(0.36, 0.62, 8.4, 6), 0, 4.2, 0, { color: 0x8b5a2b, rz: 0.08 })];
            for (let k = 0; k < 7; k++) {
                const a = (k / 7) * Math.PI * 2;
                parts.push(P(new THREE.BoxGeometry(0.7, 0.12, 4.8), Math.sin(a) * 2.2 + 0.4, 8.5, Math.cos(a) * 2.2, { ry: a, rx: 0.5, grad: [7, 9, c1, c2] }));
            }
            parts.push(P(new THREE.SphereGeometry(0.55, 7, 6), 0.4, 8.5, 0, { color: 0x5b3a1a }));
            return parts;
        }
        case 'crystal': {
            const gr = [0, 8, c1, c2];
            return [
                P(new THREE.OctahedronGeometry(1.7, 0), 0, 4.6, 0, { grad: gr, sx: 0.8, sy: 2.7, sz: 0.8 }),
                P(new THREE.OctahedronGeometry(1.2, 0), 1.9, 3.2, 0.5, { grad: gr, sx: 0.7, sy: 2.2, sz: 0.7, rz: -0.35 }),
                P(new THREE.OctahedronGeometry(1.0, 0), -1.6, 2.6, -0.4, { grad: gr, sx: 0.7, sy: 2.0, sz: 0.7, rz: 0.4 })
            ];
        }
        case 'tower': {
            return [
                P(new THREE.BoxGeometry(9, 36, 9), 0, 18, 0, { grad: [0, 36, c1, c2] }),
                P(new THREE.BoxGeometry(6, 10, 6), 0, 41, 0, { grad: [36, 46, c2, c1] }),
                P(new THREE.CylinderGeometry(0.3, 0.3, 10, 5), 0, 51, 0, { color: 0xff4d4d })
            ];
        }
        case 'house': {
            return [
                P(new THREE.BoxGeometry(9, 6, 8), 0, 3, 0, { color: 0xfff3dc }),
                P(new THREE.ConeGeometry(7.6, 4.6, 4), 0, 8.3, 0, { color: c1, ry: Math.PI / 4 }),
                P(new THREE.BoxGeometry(1.8, 3, 0.3), 0, 1.5, 4.05, { color: 0x8b5a2b }),
                P(new THREE.BoxGeometry(1.7, 1.6, 0.3), -2.9, 3.4, 4.05, { color: c2 }),
                P(new THREE.BoxGeometry(1.7, 1.6, 0.3), 2.9, 3.4, 4.05, { color: c2 }),
                P(new THREE.BoxGeometry(1.1, 3, 1.1), 2.6, 9, -1.4, { color: 0xb45309 })
            ];
        }
        case 'umbrella': {
            return [
                P(new THREE.CylinderGeometry(0.16, 0.16, 5, 6), 0, 2.5, 0, { color: 0xf8fafc }),
                P(new THREE.ConeGeometry(3.4, 1.5, 10), 0, 5.4, 0, { color: c1 }),
                P(new THREE.ConeGeometry(1.7, 0.8, 10), 0, 5.85, 0, { color: c2 }),
                P(new THREE.BoxGeometry(1.5, 0.4, 4), 2.6, 0.7, 0, { color: c2, rx: 0.08 })
            ];
        }
        case 'dome': {
            return [
                P(new THREE.CylinderGeometry(5.4, 6, 2, 18), 0, 1, 0, { color: c1 }),
                P(new THREE.SphereGeometry(5, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), 0, 2, 0, { grad: [2, 7, c1, c2] }),
                P(new THREE.CylinderGeometry(0.15, 0.3, 7, 6), 0, 9, 0, { color: 0xe2e8f0 }),
                P(new THREE.SphereGeometry(0.6, 8, 6), 0, 12.6, 0, { color: 0xff5470 })
            ];
        }
        case 'neontree': {
            const gr = [0, 11, c1, c2];
            return [
                P(new THREE.CylinderGeometry(0.35, 0.5, 9, 8), 0, 4.5, 0, { grad: gr }),
                P(new THREE.TorusGeometry(1.9, 0.18, 6, 16), 0, 3.0, 0, { grad: gr, rx: Math.PI / 2 }),
                P(new THREE.TorusGeometry(1.5, 0.18, 6, 16), 0, 5.4, 0, { grad: gr, rx: Math.PI / 2 }),
                P(new THREE.TorusGeometry(1.0, 0.18, 6, 16), 0, 7.8, 0, { grad: gr, rx: Math.PI / 2 }),
                P(new THREE.SphereGeometry(0.9, 10, 8), 0, 9.6, 0, { color: c2 })
            ];
        }
        default:
            return [P(new THREE.IcosahedronGeometry(1, 0), 0, 1, 0, { color: c1 })];
    }
}

function buildTrees(cfg) {
    const variants = cfg.trees;
    const totalW = variants.reduce((s, v) => s + v[3], 0);
    const pickVariant = () => {
        let r = Math.random() * totalW;
        for (let i = 0; i < variants.length; i++) {
            r -= variants[i][3];
            if (r <= 0) return i;
        }
        return 0;
    };
    const placed = variants.map(() => []);
    const minD = 9;
    const wide = cfg.skin ? 2 : 1, nearTarget = 130 * wide, farTarget = 120 * wide;
    let nearCount = 0, farCount = 0;

    for (let attempt = 0; attempt < 1600 * wide && (nearCount < nearTarget || farCount < farTarget); attempt++) {
        let px, pz, isNear = false;
        if (nearCount < nearTarget && (attempt % 3 !== 0 || farCount >= farTarget)) {
            const f = trackFrames[Math.floor(Math.random() * trackFrames.length)];
            const side = Math.random() < 0.5 ? 1 : -1;
            const off = f.w + 9 + Math.random() * 46;
            px = f.x + f.nx * side * off + f.tx * (Math.random() - 0.5) * 12;
            pz = f.z + f.nz * side * off + f.tz * (Math.random() - 0.5) * 12;
            isNear = true;
        } else {
            const ang = Math.random() * Math.PI * 2;
            const rad = 70 + Math.random() * 430 * (wide > 1 ? 1.7 : 1);
            px = Math.cos(ang) * rad * 1.3;
            pz = Math.sin(ang) * rad * 1.1;
        }
        if (inSea(px, pz) || distToTrackSq(px, pz) < minD * minD || (cfg.water && groundAt(px, pz) < cfg.water + 0.5)) continue;
        placed[pickVariant()].push({ x: px, z: pz, s: 0.8 + Math.random() * 0.9, r: Math.random() * Math.PI * 2 });
        if (isNear) nearCount++; else farCount++;
    }

    const glow = !!cfg.glow;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    variants.forEach((v, vi) => {
        const list = placed[vi];
        if (!list.length) return;
        const geo = mergeParts(treeParts(v[0], v[1], v[2]));
        const mat = glow
            ? new THREE.MeshBasicMaterial({ vertexColors: true })
            : new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
        const out = [];
        list.forEach((p, k) => {
            const sc = p.s * (v[0] === 'bush' || v[0] === 'rock' ? 1.0 : 1.15);
            dummy.position.set(p.x, groundAt(p.x, p.z) - 0.1, p.z);
            dummy.rotation.set(0, p.r, 0);
            if (v[0] === 'tower') dummy.scale.set(0.9 + Math.random() * 0.7, 0.7 + Math.random() * 1.7, 0.9 + Math.random() * 0.7);
            else dummy.scale.set(sc, sc * (0.9 + Math.random() * 0.25), sc);
            dummy.updateMatrix();
            const b = 0.86 + Math.random() * 0.22;
            out.push({ m: dummy.matrix.clone(), c: tint.setRGB(b, b, b).clone() });
        });
        scatter(scene, geo, mat, out, v[0] === 'bush' || v[0] === 'rock' ? 330 : 900, lod);
    });
}

function buildMountainRing(R, hMax, seed, m, fadeColor, fade, jag) {
    let s = seed;
    const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const comps = [];
    [2, 3, 5, 7, 11, 17, 26, 41].forEach((f, k) => comps.push({ f, a: 1 / Math.pow(1.42, k), p: rand() * 6.283 }));
    let norm = 0;
    comps.forEach(c => { norm += c.a; });
    const prof = (a) => {
        let v = 0;
        comps.forEach(c => { v += c.a * Math.sin(c.f * a + c.p); });
        v /= norm;
        const ridge = Math.max(0, 1 - Math.abs(v) * 1.45);
        return hMax * (0.2 + 0.8 * Math.pow(ridge, 1.4));
    };
    const jit = (a, r) => Math.sin(a * 37 + r * 1.7 + seed) * 0.5 + Math.sin(a * 91 + r * 3.1) * 0.5;

    const rows = [
        { d: 110, f: 0 }, { d: 55, f: 0.3 }, { d: 20, f: 0.7 }, { d: 0, f: 1.0 },
        { d: -18, f: 0.68 }, { d: -55, f: 0.3 }, { d: -110, f: 0 }
    ];
    const SEG = 300;
    const pos = [], col = [], idx = [];
    const cl = new THREE.Color(m.low), cm = new THREE.Color(m.mid), ch = new THREE.Color(m.high);
    const cs = m.snow !== null && m.snow !== undefined ? new THREE.Color(m.snow) : null;
    const c = new THREE.Color();
    for (let i = 0; i <= SEG; i++) {
        const a = ((i % SEG) / SEG) * Math.PI * 2;
        const h = prof(a);
        rows.forEach((row, ri) => {
            const j = jit(a, ri);
            const radius = R + row.d + j * jag;
            const y = Math.max(0, row.f * h * (1 + 0.1 * jit(a * 1.7, ri + 3)));
            pos.push(Math.cos(a) * radius, y, Math.sin(a) * radius);
            const t = y / hMax;
            if (t < 0.24) c.copy(cl).lerp(cm, t / 0.24 * 0.6);
            else if (t < 0.56) c.copy(cm).lerp(ch, (t - 0.24) / 0.32);
            else c.copy(ch);
            if (m.bands) { const bnd = 0.9 + 0.1 * Math.sin(y * 0.55); c.multiplyScalar(bnd); }
            if (cs) {
                const line = 0.56 + 0.07 * j;
                if (t > line) c.lerp(cs, Math.min(1, (t - line) / 0.1));
            }
            c.lerp(fadeColor, fade);
            col.push(c.r, c.g, c.b);
        });
    }
    const R7 = rows.length;
    for (let i = 0; i < SEG; i++) {
        for (let r = 0; r < R7 - 1; r++) {
            const a = i * R7 + r, b = (i + 1) * R7 + r, d = i * R7 + r + 1, e = (i + 1) * R7 + r + 1;
            idx.push(a, b, d, b, e, d);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false, side: THREE.DoubleSide }));
}

function makeCloudTexture(rgb) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d', { willReadFrequently: true });
    for (let i = 0; i < 6; i++) {
        const x = 30 + Math.random() * 68;
        const y = 54 + Math.random() * 24;
        const r = 22 + Math.random() * 16;
        const gr = g.createRadialGradient(x, y, 2, x, y, r);
        gr.addColorStop(0, rgb + '0.95)');
        gr.addColorStop(1, rgb + '0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
    }
    return canvasTex(c);
}

function buildScenery(mapId) {
    const cfg = MAPS[mapId];
    const dummy = new THREE.Object3D();
    const rnd = (a, b) => a + Math.random() * (b - a);
    const horizon = new THREE.Color(cfg.horizon);

    // 산맥 2겹 (멀수록 안개색에 가깝게)
    // 산자락은 능선보다 110 + 26 안쪽까지 내려오므로, 가장 먼 도로보다 확실히 바깥에 두른다
    let far = 0;
    roads.forEach(R => R.frames.forEach(f => { far = Math.max(far, Math.hypot(f.x, f.z) + f.w); }));
    const ring = Math.max(700, far + 180), sky = cfg.temple || cfg.floating;
    if (cfg.stars && cfg.skin) stars(rnd, 900);
    if (cfg.cave) return;                                     // 동굴에는 산맥도 구름도 없다 (벽과 천장은 stage-ice.js)
    if (!sky) scene.add(buildMountainRing(ring + 230, 340, 7 + mapId * 13, cfg.mount, horizon, 0.5, 40), buildMountainRing(ring, 190, 91 + mapId * 17, cfg.mount, horizon, 0.18, 26));

    // 구름
    const cloudTex = [0, 1, 2, 3].map(() => makeCloudTexture(cfg.cloud));
    for (let i = 0; i < 28; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
            map: cloudTex[i % 4], transparent: true, fog: false, depthWrite: false, opacity: 0.92
        }));
        const ang = Math.random() * Math.PI * 2;
        const rad = sky ? rnd(1300, 1600) : rnd(500, 1200);
        sp.position.set(Math.cos(ang) * rad, rnd(sky ? 90 : 150, 380), Math.sin(ang) * rad);
        const w = rnd(220, 420);
        sp.scale.set(w, w * rnd(0.4, 0.6), 1);
        scene.add(sp);
    }

    if (sky || cfg.skin) return;                              // 하늘 맵과 신규 코스의 장식은 temple.js · stage-*.js 가 따로 만든다

    // 트랙 옆 풍선 기둥
    const n = trackFrames.length;
    const step = 9;
    const bCount = Math.floor(n / step) * 2 + 2;
    const poles = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.1, 0.1, 5, 6),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.6 }), bCount);
    const balls = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.95, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }), bCount);
    const palette = cfg.glow ? cfg.palette : BRIGHT;
    let b = 0;
    for (let i = 0; i < n; i += step) {
        const f = trackFrames[i];
        [1, -1].forEach(side => {
            const off = side * (f.w + 3.4);
            const x = f.x + f.nx * off;
            const z = f.z + f.nz * off;
            if (blockedAt(x, z, f.by, i)) return;   // 다른 도로 위에는 세우지 않음
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(1);
            const by = f.by + off * f.b;
            dummy.position.set(x, by + 2.5, z);
            dummy.updateMatrix();
            poles.setMatrixAt(b, dummy.matrix);
            dummy.position.set(x, by + 5.7, z);
            dummy.scale.set(1, 1.2, 1);
            dummy.updateMatrix();
            balls.setMatrixAt(b, dummy.matrix);
            balls.setColorAt(b, new THREE.Color(palette[((i / step) + (side > 0 ? 0 : 3)) % palette.length | 0]));
            b++;
        });
    }
    poles.count = b;
    balls.count = b;
    poles.instanceMatrix.needsUpdate = true;
    balls.instanceMatrix.needsUpdate = true;
    if (balls.instanceColor) balls.instanceColor.needsUpdate = true;
    scene.add(poles, balls);

    // 바닥 꽃/보석 색 점들
    const fCount = 200;
    const flowers = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.8, 6, 5),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), fCount);
    const fColors = cfg.palette.concat(BRIGHT);
    let fi = 0;
    for (let attempt = 0; attempt < 900 && fi < fCount; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = rnd(40, 450);
        const px = Math.cos(ang) * rad * 1.25;
        const pz = Math.sin(ang) * rad * 1.1;
        if (inSea(px, pz) || distToTrackSq(px, pz) < 49) continue;
        dummy.position.set(px, groundAt(px, pz) + 0.4, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(rnd(0.7, 1.5), rnd(0.5, 1.0), rnd(0.7, 1.5));
        dummy.updateMatrix();
        flowers.setMatrixAt(fi, dummy.matrix);
        flowers.setColorAt(fi, new THREE.Color(fColors[Math.floor(Math.random() * fColors.length)]));
        fi++;
    }
    flowers.count = fi;
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    scene.add(flowers);

    // 네온 맵: 별
    if (cfg.stars || mapId === 4) stars(rnd, 420);
    function stars(rnd, count) {
        const starPos = [];
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const e = rnd(0.12, 1.3);
            const r = 1500;
            starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
        }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
        scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false, fog: false })));
    }
}

export function colorForName(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return new THREE.Color().setHSL(h / 360, 0.68, 0.55);
}

export function makeNameLabel(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.font = 'bold 30px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textWidth = Math.min(240, ctx.measureText(name).width + 28);
    const x0 = 128 - textWidth / 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    const r = 16;
    ctx.moveTo(x0 + r, 8);
    ctx.lineTo(x0 + textWidth - r, 8);
    ctx.quadraticCurveTo(x0 + textWidth, 8, x0 + textWidth, 8 + r);
    ctx.lineTo(x0 + textWidth, 56 - r);
    ctx.quadraticCurveTo(x0 + textWidth, 56, x0 + textWidth - r, 56);
    ctx.lineTo(x0 + r, 56);
    ctx.quadraticCurveTo(x0, 56, x0, 56 - r);
    ctx.lineTo(x0, 8 + r);
    ctx.quadraticCurveTo(x0, 8, x0 + r, 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, 128, 33);

    const tex = canvasTex(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.scale.set(5.5, 1.375, 1);
    sprite.position.y = 4.6;
    return sprite;
}
