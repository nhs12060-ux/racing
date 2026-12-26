// 트랙 월드 생성: 도로·가드레일·점프대·배경 + 지면/벽 조회
import * as THREE from 'three';
import { tgBuild, tgNearest } from './tracks.js';
import { MAPS } from './maps.js';

let scene, currentMapId = 1;
let roads = [], wedges = [], trackFrames = [], trackWidth = 18;
let boostPads = [], boostPadMat = null;
const BRIGHT = [0xff4d6d, 0xffd166, 0x06d6a0, 0x4cc9f0, 0xb388ff, 0xff9f1c];

export function canvasTex(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

export function disposeTree(root) {
    root.traverse(o => {
        if (o.isInstancedMesh || o.isLight) o.dispose();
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

    scene.fog = new THREE.FogExp2(cfg.horizon, cfg.fog || 0.0026);
    scene.add(new THREE.HemisphereLight(0xffffff, cfg.glow ? 0x6b5bb5 : 0x7a8a99, cfg.dark ? 1.7 : 2.3));
    const sun = new THREE.DirectionalLight(cfg.sunColor || 0xfff4e0, cfg.dark ? 1.6 : 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { near: 10, far: 320, left: -70, right: 70, top: 70, bottom: -70 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.06;
    scene.add(sun, sun.target);

    buildSky();
    buildTrackWorld(mapId);
    buildSea(cfg);
    const weather = buildWeather(cfg);

    const W = {
        id: mapId, cfg, roads, wedges, frames: trackFrames, width: trackWidth, pads: boostPads, sun,
        grip: cfg.grip || 1, gravity: 50 * (cfg.gravity || 1),
        pillars: cfg.layout.pillars || [],
        query: (x, z, refY) => query(roads, wedges, x, z, refY),
        spawn(index) {
            const f = trackFrames[0] === W.frames[0] ? trackFrames[0] : W.frames[0];
            const lat = index % 2 === 0 ? -4.2 : 4.2;
            const back = -5 - Math.floor(index / 2) * 7.5;
            const x = f.x + f.nx * lat + f.tx * back, z = f.z + f.nz * lat + f.tz * back;
            const n = W.frames[tgNearest(W.frames, x, z)];
            return { x, z, y: query(roads, wedges, x, z, 3).y, angle: Math.atan2(n.tx, n.tz) };
        },
        update(now, dt, cam, focus) {
            if (boostPadMat) boostPadMat.opacity = 0.72 + 0.28 * Math.sin(now * 0.012);
            sun.position.set(focus.x + 60, focus.y + 120, focus.z + 60);
            sun.target.position.set(focus.x, focus.y, focus.z);
            if (weather) weather(dt, cam);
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
        for (const i of new Set([bi, si, li])) {
            if (i < 0) continue;
            const s = surfaceAt(R, i, px, pz);
            if (!s) continue;
            const c = { R, i, y: s.y, lat: s.lat, cx: s.cx, cz: s.cz, ex: s.lat - (R.w - 1.55) };
            if (!near || c.ex < near.ex) near = c;
            if (s.lat <= R.w + 1.5) cands.push(c);
        }
    }
    if (!cands.length) return { off: true, y: 0, excess: near.ex, R: near.R, i: near.i, cx: near.cx, cz: near.cz, lim: near.R.w - 1.55 };
    let pool = cands.filter(c => c.y <= refY + 1.5);
    if (!pool.length) pool = [cands.reduce((a, c) => (c.y < a.y ? c : a))];
    const maxY = Math.max(...pool.map(c => c.y));
    const same = pool.filter(c => c.y >= maxY - 0.8);
    const best = same.reduce((a, c) => (c.lat / c.R.w < a.lat / a.R.w ? c : a));
    const wall = same.reduce((a, c) => (c.ex < a.ex ? c : a));
    let wy = 0;
    for (const w of wedgeList) if (Math.abs(best.y - w.baseY) < 2.4) wy = Math.max(wy, wedgeHeightAt(w, px, pz));
    return { off: false, y: best.y + wy + 0.06, R: best.R, i: best.i, lat: best.lat, excess: wall.ex, cx: wall.cx, cz: wall.cz, lim: wall.R.w - 1.55 };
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
export function chevronTex(dir) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#3b3f58'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#ffd83d';
    [60, 160].forEach(x => {
        const m = v => (dir > 0 ? v : 256 - v);
        g.beginPath();
        [[x - 30, 14], [x + 4, 14], [x + 46, 64], [x + 4, 114], [x - 30, 114], [x + 12, 64]].forEach((p, i) => (i ? g.lineTo(m(p[0]), p[1]) : g.moveTo(m(p[0]), p[1])));
        g.closePath(); g.fill();
    });
    return canvasTex(c);
}
function buildCornerSigns(R) {
    const lists = { 1: [], '-1': [] };
    const n = R.n;
    for (let i = 0; i < n; i += 2) {
        const a = R.frames[i], b = R.frames[(i + 4) % n];
        const turn = a.tx * b.tz - a.tz * b.tx;            // + 이면 오른쪽(nx 방향)으로 꺾임
        if (Math.abs(turn) < 0.30) continue;
        const f = R.frames[(i + 2) % n];
        const side = turn > 0 ? -1 : 1;                    // 바깥쪽
        if (R.railMask[side > 0 ? 1 : 0][(i + 2) % n]) continue;
        const off = side * (R.w + 1.3);
        const x = f.x + f.nx * off, z = f.z + f.nz * off;
        if (distToTrackSq(x, z) < (R.w + 0.6) * (R.w + 0.6)) continue;
        lists[turn > 0 ? 1 : -1].push({ x, z, y: f.by + 3.1, r: Math.atan2(-f.nx * side, -f.nz * side) });
    }
    [1, -1].forEach(d => {
        const L = lists[d];
        if (!L.length) return;
        const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(6.4, 3, 0.35), new THREE.MeshStandardMaterial({ map: chevronTex(d), roughness: 0.6, emissive: 0x332a00 }), L.length);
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
    ember: { n: 380, color: 0xff8a3c, size: 0.42, vy: 7, vx: 5, op: 0.95 }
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
    emit(x, y, z, vx, vy, vz, life, size, r, g, b, a, grow, grav) {
        const i = this.cur;
        this.cur = (this.cur + 1) % this.max;
        this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
        this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
        this.life[i] = life; this.maxLife[i] = life;
        this.s0[i] = size; this.size[i] = size;
        this.a0[i] = a; this.grow[i] = grow || 0; this.grav[i] = grav || 0;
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
            const p = this.life[i] / this.maxLife[i];
            this.vel[i * 3] *= drag;
            this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag - this.grav[i] * step;
            this.vel[i * 3 + 2] *= drag;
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
                const lim = R.w + Q.w + 3;
                for (let j = 0; j < Q.n; j++) {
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
                const px = f.x + f.nx * R.w * s, pz = f.z + f.nz * R.w * s;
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
                        if (Math.abs(A.x - px) > Q.w + 12 || Math.abs(A.z - pz) > Q.w + 12) continue;
                        if (Math.abs((A.y + B.y) / 2 - f.y) > 5) continue;
                        if (segDist(px, pz, A, B) < Q.w - 0.8) { covered = true; break; }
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
        if (!best || lat < best.lat) best = { y: A.y + (B.y - A.y) * t, lat, raw, i0, cx, cz };
    };
    if (R.closed) {
        tryIdx(i, (i + 1) % n);
        tryIdx((i - 1 + n) % n, i);
    } else {
        if (i < n - 1) tryIdx(i, i + 1);
        if (i > 0) tryIdx(i - 1, i);
        // 도로 끝 밖이면 무효
        if (i === 0 && best && best.i0 === 0 && best.raw < 0) return null;
        if (i === n - 1 && best && best.i0 === n - 2 && best.raw > 1) return null;
    }
    return best;
}


/* ---------------- 도로 메쉬 ---------------- */
function buildRibbon(R, offA, offB, yOff, colorFn, mat) {
    const n = R.n;
    const segs = R.closed ? n : n - 1;
    const pos = [], col = [], idx = [];
    let v = 0;
    for (let i = 0; i < segs; i++) {
        const c = colorFn(i);
        if (!c) continue;
        const A = R.frames[i], B = R.frames[(i + 1) % n];
        pos.push(
            A.x + A.nx * offA, A.y + yOff, A.z + A.nz * offA,
            A.x + A.nx * offB, A.y + yOff, A.z + A.nz * offB,
            B.x + B.nx * offA, B.y + yOff, B.z + B.nz * offA,
            B.x + B.nx * offB, B.y + yOff, B.z + B.nz * offB
        );
        for (let k = 0; k < 4; k++) col.push(c.r, c.g, c.b);
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        v += 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
}

function ribbonMat(offset, rough) {
    return new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, roughness: rough === undefined ? 0.8 : rough, metalness: 0,
        side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -offset, polygonOffsetUnits: -offset
    });
}

function buildDeck(R) {
    const n = R.n, segs = R.closed ? n : n - 1;
    const pos = [], idx = [];
    let v = 0;
    const th = 1.2;
    const quad = (a, b, c, d) => {
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
        idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        v += 4;
    };
    for (let i = 0; i < segs; i++) {
        const A = R.frames[i], B = R.frames[(i + 1) % n];
        if (Math.max(A.y, B.y) < 0.8) continue;
        [1, -1].forEach(s => {
            const o = R.w * s;
            quad([A.x + A.nx * o, A.y + 0.05, A.z + A.nz * o], [A.x + A.nx * o, A.y - th, A.z + A.nz * o],
                [B.x + B.nx * o, B.y + 0.05, B.z + B.nz * o], [B.x + B.nx * o, B.y - th, B.z + B.nz * o]);
        });
        quad([A.x - A.nx * R.w, A.y - th, A.z - A.nz * R.w], [A.x + A.nx * R.w, A.y - th, A.z + A.nz * R.w],
            [B.x - B.nx * R.w, B.y - th, B.z - B.nz * R.w], [B.x + B.nx * R.w, B.y - th, B.z + B.nz * R.w]);
    }
    if (!R.closed) {
        [0, n - 1].forEach(i => {
            const A = R.frames[i];
            if (A.y < 0.8) return;
            quad([A.x - A.nx * R.w, A.y + 0.05, A.z - A.nz * R.w], [A.x + A.nx * R.w, A.y + 0.05, A.z + A.nz * R.w],
                [A.x - A.nx * R.w, A.y - th, A.z - A.nz * R.w], [A.x + A.nx * R.w, A.y - th, A.z + A.nz * R.w]);
        });
    }
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x3b4350, roughness: 0.85, side: THREE.DoubleSide }));
}

function buildRoadMeshes(R, cfg, postGeo, postMat, railMat) {
    const w = R.w;
    const base = R.id === 0 ? 0 : 0.03;
    const mask = (i, s) => R.mask[s > 0 ? 1 : 0][i];

    let roadCol;
    if (R.kind === 'cut') roadCol = new THREE.Color(0x8a6a44);
    else {
        roadCol = new THREE.Color(cfg.road);
        if (R.kind === 'upper') roadCol.offsetHSL(0, 0, 0.035);
    }
    const roadAlt = roadCol.clone().offsetHSL(0, 0, 0.018);
    const road = buildRibbon(R, -w, w, 0.08 + base, i => (i % 2 ? roadCol : roadAlt), ribbonMat(R.id === 0 ? 0 : 1, 0.78));
    road.receiveShadow = true;
    scene.add(road);

    const white = new THREE.Color(R.kind === 'cut' ? 0xe7d3a8 : 0xffffff);
    const lineMat = ribbonMat(2 + R.id, 0.7);
    [1, -1].forEach(s => {
        const a = s > 0 ? w - 2.0 : -(w - 1.45), b = s > 0 ? w - 1.45 : -(w - 2.0);
        scene.add(buildRibbon(R, a, b, 0.12 + base, i => (mask(i, s) ? null : white), lineMat));
    });
    if (R.kind !== 'cut' && w >= 14) {
        const dash = new THREE.Color(0xe5e7eb);
        scene.add(buildRibbon(R, -0.2, 0.2, 0.11 + base, i => ((i % 6) < 3 ? dash : null), ribbonMat(2 + R.id, 0.7)));
    }
    if (R.kind !== 'cut') {
        const cA = new THREE.Color(cfg.curb[0]), cB = new THREE.Color(cfg.curb[1]);
        const curbMat = ribbonMat(3 + R.id, 0.6);
        [1, -1].forEach(s => {
            const a = s > 0 ? w - 1.3 : -(w - 0.15), b = s > 0 ? w - 0.15 : -(w - 1.3);
            scene.add(buildRibbon(R, a, b, 0.1 + base, i => (mask(i, s) ? null : (i % 2 ? cA : cB)), curbMat));
        });
    }

    const deck = buildDeck(R);
    if (deck) scene.add(deck);

    // 가드레일 (마스크 구간은 끊어서 생성)
    const dummy = new THREE.Object3D();
    [1, -1].forEach(s => {
        const off = w * s;
        const on = (i) => !R.railMask[s > 0 ? 1 : 0][i];
        const runs = [];
        let cur = [];
        const n = R.n;
        let start = 0;
        if (R.closed) {
            let k0 = -1;
            for (let i = 0; i < n; i++) if (!on(i)) { k0 = i; break; }
            start = k0 < 0 ? 0 : (k0 + 1) % n;
        }
        for (let q = 0; q < n; q++) {
            const i = (start + q) % n;
            if (on(i)) {
                const f = R.frames[i];
                cur.push({ i, p: new THREE.Vector3(f.x + f.nx * off, (R.id === 0 ? f.by : f.y), f.z + f.nz * off) });
            } else if (cur.length) { runs.push(cur); cur = []; }
        }
        if (cur.length) runs.push(cur);
        runs.forEach(run => {
            if (run.length < 2) return;
            const curve = new THREE.CatmullRomCurve3(run.map(r => r.p), false);
            const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, run.length * 2, 0.42, 6, false), railMat);
            mesh.position.y = 1.15;
            mesh.castShadow = true;
            scene.add(mesh);
            R.postPts = R.postPts || [];
            run.forEach((r, k) => { if (k % 4 === 0) R.postPts.push(r.p); });
        });
    });
}

function buildSupports() {
    const spots = [];
    roads.forEach(R => {
        for (let i = 0; i < R.n; i += 4) {
            const f = R.frames[i];
            if (f.y < 2.4) continue;
            let blocked = false;
            for (let b = 0; b < roads.length && !blocked; b++) {
                const Q = roads[b];
                for (let j = 0; j < Q.n; j += 2) {
                    const g = Q.frames[j];
                    if (g.y > f.y - 3) continue;
                    const dx = g.x - f.x, dz = g.z - f.z;
                    if (dx * dx + dz * dz < (Q.w + 4) * (Q.w + 4)) { blocked = true; break; }
                }
            }
            if (!blocked) spots.push({ x: f.x, z: f.z, h: f.y - 1.2 });
        }
    });
    if (!spots.length) return;
    const inst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.5, 1.9, 1, 10), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }), spots.length);
    const d = new THREE.Object3D();
    spots.forEach((s, k) => {
        d.position.set(s.x, s.h / 2, s.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1, s.h, 1);
        d.updateMatrix();
        inst.setMatrixAt(k, d.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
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
    const w = main.w;

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(2600, 2600),
        new THREE.MeshStandardMaterial({ map: makeGroundTexture(cfg), roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    scene.add(ground);

    const postGeo = new THREE.CylinderGeometry(0.32, 0.32, 2.4, 8);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x556174, roughness: 0.6, metalness: 0.3 });
    const railMat = new THREE.MeshStandardMaterial({ color: cfg.rail, metalness: 0.55, roughness: 0.35 });
    roads.forEach(R => buildRoadMeshes(R, cfg, postGeo, postMat, railMat));

    // 가드레일 기둥(한 번에)
    let postTotal = 0;
    roads.forEach(R => { postTotal += (R.postPts || []).length; });
    if (postTotal) {
        const posts = new THREE.InstancedMesh(postGeo, postMat, postTotal);
        const d = new THREE.Object3D();
        let k = 0;
        roads.forEach(R => (R.postPts || []).forEach(p => {
            d.position.set(p.x, p.y + 1.2, p.z);
            d.rotation.set(0, 0, 0);
            d.scale.setScalar(1);
            d.updateMatrix();
            posts.setMatrixAt(k++, d.matrix);
        }));
        posts.instanceMatrix.needsUpdate = true;
        scene.add(posts);
    }
    buildSupports();

    // 도로 전체 점프대 표시 (노랑/검정 줄무늬, 끝은 빨강)
    if (main.ramps.length) {
        const ry = new THREE.Color(0xfacc15), rk = new THREE.Color(0x1f2937), rr = new THREE.Color(0xef4444);
        const marks = {};
        main.ramps.forEach(r => {
            for (let k = 0; k < r.len; k++) marks[(r.a + k) % main.n] = (k >= r.len - 1) ? rr : (k % 2 ? rk : ry);
        });
        scene.add(buildRibbon(main, -(w - 1.6), w - 1.6, 0.17, i => marks[i] || null, ribbonMat(5, 0.5)));
    }

    // 출발선
    const f0 = main.frames[0];
    const heading = Math.atan2(f0.tx, f0.tz);
    const checkerCanvas = document.createElement('canvas');
    checkerCanvas.width = checkerCanvas.height = 128;
    const cctx = checkerCanvas.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
            cctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
            cctx.fillRect(x * 16, y * 16, 16, 16);
        }
    }
    const finishGeo = new THREE.PlaneGeometry(w * 2 - 2.4, 6);
    finishGeo.rotateX(-Math.PI / 2);
    const finishLine = new THREE.Mesh(finishGeo, new THREE.MeshBasicMaterial({
        map: canvasTex(checkerCanvas), side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5
    }));
    finishLine.rotation.y = heading + Math.PI;
    finishLine.position.set(f0.x, f0.y + 0.14, f0.z);
    scene.add(finishLine);

    const arch = buildArch(w);
    arch.position.set(f0.x, f0.y, f0.z);
    arch.rotation.y = heading + Math.PI;
    scene.add(arch);
    buildCornerSigns(main);
    wedges.forEach(wd => scene.add(buildWedgeMesh(wd)));
    buildBoostPads(mapId);
    buildPillars(cfg);
    buildTrees(cfg);
    buildScenery(mapId);
}


function makePadTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = 'rgba(30, 15, 0, 0.55)';
    g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#fde047';
    g.lineWidth = 8;
    g.strokeRect(4, 4, 120, 248);
    [200, 140, 80].forEach((y, k) => {
        g.fillStyle = k === 0 ? '#f59e0b' : (k === 1 ? '#fbbf24' : '#fde047');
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
        map: makePadTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6
    });
    const geo = new THREE.PlaneGeometry(7, 12);
    geo.rotateX(-Math.PI / 2);
    const main = roads[0];
    const offs = [0, -6, 6];
    (cfg.layout.pads || []).forEach((p, k) => {
        const i = tgNearest(main.frames, p[0], p[1]);
        const f = main.frames[i];
        const f1 = main.frames[(i + 1) % main.n];
        const o = Math.min(main.w - 6, Math.abs(offs[k % 3])) * Math.sign(offs[k % 3]);
        const run = Math.hypot(f1.x - f.x, f1.z - f.z) || 1;
        addPad(geo, f.x + f.nx * o, f.y + 0.2, f.z + f.nz * o, Math.atan2(f.tx, f.tz), Math.atan2(f1.y - f.y, run));
    });
    // 좁은 점프대: 진입 전 패널 + 경사면 위 패널
    const narrow = new THREE.PlaneGeometry(Math.min(7, 2 * wedges.reduce((m, w) => Math.max(m, w.wid), 3.4)), 12);
    narrow.rotateX(-Math.PI / 2);
    wedges.forEach(wd => {
        const heading = Math.atan2(wd.dx, wd.dz);
        addPad(narrow, wd.x - wd.dx * 20, wd.baseY + 0.2, wd.z - wd.dz * 20, heading, 0);
        addPad(narrow, wd.x + wd.dx * wd.len * 0.5, wd.baseY + wd.h * 0.5 + 0.2, wd.z + wd.dz * wd.len * 0.5, heading, Math.atan2(wd.h, wd.len));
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
            const d = dx * dx + dz * dz;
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
    const minD = trackWidth + 10;
    const nearTarget = 130, farTarget = 120;
    let nearCount = 0, farCount = 0;

    for (let attempt = 0; attempt < 1600 && (nearCount < nearTarget || farCount < farTarget); attempt++) {
        let px, pz, isNear = false;
        if (nearCount < nearTarget && (attempt % 3 !== 0 || farCount >= farTarget)) {
            const f = trackFrames[Math.floor(Math.random() * trackFrames.length)];
            const side = Math.random() < 0.5 ? 1 : -1;
            const off = trackWidth + 9 + Math.random() * 46;
            px = f.x + f.nx * side * off + f.tx * (Math.random() - 0.5) * 12;
            pz = f.z + f.nz * side * off + f.tz * (Math.random() - 0.5) * 12;
            isNear = true;
        } else {
            const ang = Math.random() * Math.PI * 2;
            const rad = 70 + Math.random() * 430;
            px = Math.cos(ang) * rad * 1.3;
            pz = Math.sin(ang) * rad * 1.1;
        }
        if (inSea(px, pz) || distToTrackSq(px, pz) < minD * minD) continue;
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
        const inst = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((p, k) => {
            const sc = p.s * (v[0] === 'bush' || v[0] === 'rock' ? 1.0 : 1.15);
            dummy.position.set(p.x, 0, p.z);
            dummy.rotation.set(0, p.r, 0);
            if (v[0] === 'tower') dummy.scale.set(0.9 + Math.random() * 0.7, 0.7 + Math.random() * 1.7, 0.9 + Math.random() * 0.7);
            else dummy.scale.set(sc, sc * (0.9 + Math.random() * 0.25), sc);
            dummy.updateMatrix();
            inst.setMatrixAt(k, dummy.matrix);
            const b = 0.86 + Math.random() * 0.22;
            inst.setColorAt(k, tint.setRGB(b, b, b));
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        scene.add(inst);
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
    scene.add(buildMountainRing(930, 340, 7 + mapId * 13, cfg.mount, horizon, 0.5, 40));
    scene.add(buildMountainRing(700, 190, 91 + mapId * 17, cfg.mount, horizon, 0.18, 26));

    // 구름
    const cloudTex = [0, 1, 2, 3].map(() => makeCloudTexture(cfg.cloud));
    for (let i = 0; i < 28; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
            map: cloudTex[i % 4], transparent: true, fog: false, depthWrite: false, opacity: 0.92
        }));
        const ang = Math.random() * Math.PI * 2;
        const rad = rnd(500, 1200);
        sp.position.set(Math.cos(ang) * rad, rnd(150, 380), Math.sin(ang) * rad);
        const w = rnd(220, 420);
        sp.scale.set(w, w * rnd(0.4, 0.6), 1);
        scene.add(sp);
    }

    // 트랙 옆 풍선 기둥
    const n = trackFrames.length;
    const step = 6;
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
            const off = side * (trackWidth + 3.4);
            const x = f.x + f.nx * off;
            const z = f.z + f.nz * off;
            if (distToTrackSq(x, z) < (trackWidth + 2) * (trackWidth + 2)) return;   // 다른 도로 위에는 세우지 않음
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(1);
            dummy.position.set(x, f.by + 2.5, z);
            dummy.updateMatrix();
            poles.setMatrixAt(b, dummy.matrix);
            dummy.position.set(x, f.by + 5.7, z);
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
        if (inSea(px, pz) || distToTrackSq(px, pz) < (trackWidth + 7) * (trackWidth + 7)) continue;
        dummy.position.set(px, 0.4, pz);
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
    if (cfg.stars || mapId === 4) {
        const starPos = [];
        for (let i = 0; i < 420; i++) {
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
