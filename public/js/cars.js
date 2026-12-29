// 탈것 18종: 능력치 + 3D 모델
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { CHARS, buildCharacter } from './characters.js';
import { buildManta } from './manta.js';
import { buildThunder } from './thunder.js';

const PI = Math.PI;
export const CAR_SCALE = 0.85;                                // 모든 차의 크기

/* top 최고속(u/s) · acc 가속 · boostTop/boostAcc/boostS 부스터 · grip 접지력 · turn 조향
   drift 드리프트 회전력 · gauge 게이지(%/초) · weight 무게 */
const BALANCE = { top: 0.96, acc: 0.94, boostTop: 0.96, boostAcc: 0.94, boostS: 0.96, grip: 0.97, turn: 0.98, gauge: 0.93 };   // 모든 차에 똑같이 곱하는 전체 밸런스
const car = (name, desc, color, price, s) => { Object.entries(BALANCE).forEach(([k, m]) => { s[k] *= m; }); return { name, desc, color, price, ...s }; };
export const CARS = {
    1: car('BX 라이트닝', '균형 잡힌 오픈 로드스터', 0xf97316, 0, { top: 63, acc: 40, boostTop: 100, boostAcc: 115, boostS: 1.9, grip: 60, turn: 2.0, drift: 3.4, gauge: 46, weight: 1 }),
    2: car('SX 제트', '최고속 하이퍼카 · 코너는 둔함', 0x0ea5e9, 0, { top: 71, acc: 30, boostTop: 110, boostAcc: 75, boostS: 1.6, grip: 56, turn: 1.7, drift: 2.9, gauge: 36, weight: 1.5 }),
    3: car('DX 버기', '가볍고 드리프트가 쉬운 버기', 0x7c3aed, 0, { top: 58, acc: 50, boostTop: 92, boostAcc: 170, boostS: 2.5, grip: 61, turn: 2.4, drift: 3.9, gauge: 60, weight: 0.7 }),
    4: car('RX 스파크', '큰 날개를 단 GT 레이스카', 0xef4444, 0, { top: 61, acc: 54, boostTop: 96, boostAcc: 150, boostS: 1.7, grip: 63, turn: 2.1, drift: 3.4, gauge: 48, weight: 0.9 }),
    5: car('GX 타이탄', '묵직한 몬스터 픽업', 0xeab308, 0, { top: 66, acc: 33, boostTop: 103, boostAcc: 95, boostS: 2.2, grip: 61, turn: 1.8, drift: 3.1, gauge: 40, weight: 2 }),
    6: car('MB 바이퍼', '네온 휠을 단 레이싱 바이크', 0x1450e6, 0, { top: 67, acc: 45, boostTop: 104, boostAcc: 130, boostS: 1.8, grip: 58, turn: 2.2, drift: 3.6, gauge: 50, weight: 0.6 }),
    // 유료 차: 가격이 오를수록 종합 성능(carScore)이 조금씩 올라간다
    7: car('CX 클래식', '동글동글한 레트로카', 0x34d399, 400, { top: 65, acc: 47, boostTop: 103, boostAcc: 140, boostS: 2.25, grip: 65, turn: 2.25, drift: 3.6, gauge: 55, weight: 0.9 }),
    8: car('VX 머슬', '뒤가 잘 미끄러지는 머슬카', 0x1d4ed8, 700, { top: 68.5, acc: 49, boostTop: 106, boostAcc: 142, boostS: 2.05, grip: 62, turn: 2.05, drift: 4.1, gauge: 60, weight: 1.5 }),
    9: car('PX 패트롤', '경광등이 번쩍이는 순찰차', 0xf8fafc, 900, { top: 69, acc: 50, boostTop: 107, boostAcc: 150, boostS: 2.2, grip: 65, turn: 2.15, drift: 3.75, gauge: 56, weight: 1.3 }),
    10: car('TX 랠리', '빙판·빗길에 강한 해치백', 0x2563eb, 1100, { top: 68, acc: 53, boostTop: 106, boostAcc: 156, boostS: 2.2, grip: 71, turn: 2.35, drift: 3.8, gauge: 58, weight: 1.1 }),
    11: car('LX 슈퍼볼트', '날카로운 쐐기형 슈퍼카', 0xfacc15, 1800, { top: 72.5, acc: 53, boostTop: 112, boostAcc: 158, boostS: 2.15, grip: 69, turn: 2.25, drift: 3.8, gauge: 58, weight: 1.2 }),
    12: car('FX 포뮬러', '바닥에 붙어 달리는 네온 F1', 0x1450e6, 2500, { top: 74, acc: 56, boostTop: 114, boostAcc: 166, boostS: 2.1, grip: 75, turn: 2.4, drift: 3.75, gauge: 57, weight: 0.8 }),
    13: car('KX 블루스톰', '네온 휠을 단 레이싱 카트', 0x1450e6, 0, { top: 64, acc: 45, boostTop: 101, boostAcc: 134, boostS: 2.0, grip: 63, turn: 2.2, drift: 3.5, gauge: 52, weight: 0.95 }),
    14: car('KX 블루스톰 GT', '네온 휠을 단 최고급 슈퍼카', 0x1450e6, 3200, { top: 75, acc: 57, boostTop: 115, boostAcc: 170, boostS: 2.25, grip: 75, turn: 2.4, drift: 4.0, gauge: 61, weight: 1.2 }),
    15: car('비도', '보랏빛 불꽃을 두른 마검을 타고 난다', 0x8a2be2, 1000, { top: 67, acc: 50, boostTop: 105, boostAcc: 150, boostS: 2.2, grip: 67, turn: 2.35, drift: 3.8, gauge: 58, weight: 0.75 }),
    16: car('오비트 링', '빛의 궤도를 두르고 떠서 달리는 고리', 0x349aff, 1400, { top: 70.5, acc: 53, boostTop: 109, boostAcc: 156, boostS: 2.2, grip: 69, turn: 2.35, drift: 3.8, gauge: 58, weight: 0.85 }),
    17: car('MANTA RACER', '가오리처럼 날렵하게 활공하는 호버 머신', 0x1a41d8, 1600, { top: 71, acc: 53, boostTop: 110, boostAcc: 157, boostS: 2.2, grip: 69, turn: 2.35, drift: 3.85, gauge: 58, weight: 0.9 }),
    18: car('THUNDER BIKE', '번개처럼 치고 나가는 반중력 호버 바이크', 0x1550f0, 2100, { top: 73, acc: 56, boostTop: 113, boostAcc: 164, boostS: 2.15, grip: 71, turn: 2.4, drift: 3.85, gauge: 58, weight: 0.65 })
};
export const CAR_IDS = Object.keys(CARS).map(Number).sort((a, b) => CARS[a].price - CARS[b].price || (b === 13) - (a === 13) || a - b);   // 블루스톰 먼저, 그다음 가격순
export const STAT_LABELS = ['최고속도', '가속', '코너링', '드리프트', '부스터', '무게'];
const GOLD = 0xe0a526, SILVER = 0xc4cbd8;
export const PAINTS = [
    { id: 0, name: '기본색', color: null, price: 0 }, { id: 1, name: '바이올렛', color: 0x8b3ff0, price: 0 },
    { id: 2, name: '체리 레드', color: 0xe11d48, price: 150 }, { id: 3, name: '스카이', color: 0x38bdf8, price: 150 },
    { id: 4, name: '라임', color: 0x84cc16, price: 150 }, { id: 5, name: '핑크', color: 0xf472b6, price: 200 },
    { id: 6, name: '펄 화이트', color: 0xf8fafc, price: 250 }, { id: 7, name: '미드나잇', color: 0x18203a, price: 250 },
    { id: 8, name: '골드', color: GOLD, shine: 'linear-gradient(135deg, #a86a08, #ffd257 38%, #fff6cf 50%, #f0b02e 62%, #9c5f05)', price: 600 },
    { id: 9, name: '실버', color: SILVER, shine: 'linear-gradient(135deg, #7d8796, #e3e9f2 38%, #ffffff 50%, #bcc5d3 62%, #6d7686)', price: 600 }
];
export const UPGRADES = [
    { id: 'speed', name: '최고속도', desc: '레벨당 +2.5%' }, { id: 'accel', name: '가속', desc: '레벨당 +8%' },
    { id: 'drift', name: '드리프트', desc: '게이지 +10% · 회전 +2%' }, { id: 'boost', name: '부스터', desc: '지속시간 +8%' }
];
export const upCost = lv => 100 + 50 * lv;

/* 혼합 도색: 물감 2~4개를 골라 만든다. id 는 'b_0_2'(섞어서 새 색 하나) 또는 'g_0_2'(차 앞에서 뒤로 이어지는 그라데이션) */
export const PIGMENTS = [['빨강', 0xe8202c], ['주황', 0xff7a1a], ['노랑', 0xffd21a], ['초록', 0x22b14c], ['하늘', 0x2cc4f5], ['파랑', 0x1f4fe0], ['보라', 0x8b3ff0], ['분홍', 0xff6fb5], ['하양', 0xf8fafc], ['검정', 0x14171f]].map(([name, color]) => ({ name, color }));
export const MIX_MAX = 4, MIX_PRICE = 200;
const hex6 = c => '#' + c.toString(16).padStart(6, '0');
/* 물감처럼 섞는다: 곱의 평균이라 노랑+파랑이 회색이 아니라 초록이 되고, 밝기는 재료의 평균을 지킨다 */
function blend(list) {
    const ch = list.map(c => [c >> 16 & 255, c >> 8 & 255, c & 255].map(v => Math.max(v, 10) / 255));
    const g = [0, 1, 2].map(k => Math.exp(ch.reduce((a, v) => a + Math.log(v[k]), 0) / ch.length));
    const top = ch.reduce((a, v) => a + Math.max(...v), 0) / ch.length / Math.max(...g);
    return g.reduce((a, v) => a * 256 + Math.round(Math.min(1, v * top) * 255), 0);
}
/* 고른 물감 → id. 서로 다른 색이 2개 이상이어야 한다. 섞기는 순서와 상관없이 같은 색이다 */
export function mixId(mode, picks) {
    if (new Set(picks).size < 2 || picks.length > MIX_MAX) return null;
    return [mode, ...(mode === 'b' ? [...picks].sort((a, b) => a - b) : picks)].join('_');
}
const paintCache = {};
/* 색 id(번호 또는 혼합) → { id, name, color, css, price }. 모르는 값이면 기본색 */
export function paintInfo(id) {
    if (PAINTS[id]) return PAINTS[id];
    if (typeof id !== 'string' || !/^[bg](_[0-9]){2,4}$/.test(id)) return PAINTS[0];
    if (paintCache[id]) return paintCache[id];
    const [mode, ...p] = id.split('_'), list = p.map(i => PIGMENTS[i]), colors = list.map(q => q.color), grad = mode === 'g';
    const color = grad ? colors : blend(colors);
    return (paintCache[id] = { id, mix: true, name: (grad ? '그라데이션 ' : '혼합 ') + list.map(q => q.name).join('+'), color, shine: grad ? `linear-gradient(135deg, ${colors.map(hex6).join(', ')})` : hex6(color), price: MIX_PRICE });
}
/* 차체 색: 숫자 하나, 그라데이션이면 색 배열 */
export const paintColor = (carId, paint) => { const p = paintInfo(paint); return p.color === null ? CARS[carId].color : p.color; };

/* 업그레이드를 반영한 물리 수치 */
export function carStats(id, up = {}, char = 0) {
    const b = { ...(CARS[id] || CARS[1]) }, u = k => up[k] || 0;
    Object.entries((CHARS[char] || {}).bonus || {}).forEach(([k, m]) => { b[k] *= m; });
    const sp = 1 + 0.025 * u('speed'), ac = 1 + 0.08 * u('accel');
    return {
        top: b.top * sp, acc: b.acc * ac, boostTop: b.boostTop * sp, boostAcc: b.boostAcc * ac, boostS: b.boostS * (1 + 0.08 * u('boost')),
        grip: b.grip, turn: b.turn, driftYaw: b.drift * 1.14 * (1 + 0.02 * u('drift')), gauge: b.gauge * (1 + 0.1 * u('drift')), weight: b.weight,
        align: 1.35, driftGrip: 172, scrub: 0.25, maxSlip: 1.28,
        resp: 9.5 / Math.pow(b.weight, 0.3), inertia: 1 / Math.pow(b.weight, 0.28)
    };
}

/* 화면에 보여 줄 6가지 능력치(0~1). 실제 물리 수치에서 계산하므로 업그레이드도 반영된다 */
const RAW = [s => s.top, s => s.acc, s => s.grip * Math.sqrt(s.turn), s => s.driftYaw * Math.sqrt(s.gauge), s => (s.boostTop - 60) * s.boostS * Math.sqrt(s.boostAcc), s => s.weight];
let ranges = null;
export function carRadar(id, up) {
    if (!ranges) {
        const lo = Object.keys(CARS).map(i => carStats(i)), hi = Object.keys(CARS).map(i => carStats(i, { speed: 5, accel: 5, drift: 5, boost: 5 }));
        ranges = RAW.map(f => [Math.min(...lo.map(f)), Math.max(...hi.map(f))]);
    }
    const s = carStats(id, up);
    // 끝까지 업그레이드한 가장 좋은 차도 0.88 에서 멈춘다 (육각형 끝에 닿지 않게)
    return RAW.map((f, i) => 0.16 + 0.72 * (f(s) - ranges[i][0]) / (ranges[i][1] - ranges[i][0]));
}

/* 종합 성능: 무게를 뺀 다섯 가지의 평균 (0~100) */
export const carScore = (id, up) => Math.round(carRadar(id, up).slice(0, 5).reduce((a, v) => a + v, 0) * 20);

/* ═════════════ 모델 ═════════════ */
let envMap = null;
export function setCarEnv(tex) { envMap = tex; }

const shared = {};
function mat(key, make) {
    if (!shared[key]) { shared[key] = make(); shared[key].userData.shared = true; }
    if (envMap && shared[key].isMeshStandardMaterial) shared[key].envMap = envMap;
    return shared[key];
}
const std = (key, color, metalness, roughness, extra) => mat(key, () => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra }));
const M = {
    dark: () => std('dark', 0x181c26, 0.35, 0.55),
    black: () => std('black', 0x07080c, 0, 0.95),
    rubber: () => std('rubber', 0x14161c, 0, 0.88),
    chrome: () => std('chrome', 0xdfe5ee, 0.95, 0.18),
    rim: () => std('rim', 0xc3cad6, 0.85, 0.28),
    glass: () => std('glass', 0x0d1b2e, 0.75, 0.06, { envMapIntensity: 1.5 }),
    cabin: () => mat('cabin', () => new THREE.MeshStandardMaterial({ color: 0x1a2c48, metalness: 0.5, roughness: 0.08, transparent: true, opacity: 0.36, depthWrite: false, envMapIntensity: 1.3 })),   // 안이 비치는 창
    white: () => std('white', 0xf6f8fb, 0.1, 0.35),
    red: () => std('red', 0xe11d2e, 0.1, 0.4),
    suit: () => std('suit', 0x273469, 0, 0.75),
    lamp: () => mat('lamp', () => new THREE.MeshBasicMaterial({ color: 0xfff7da })),
    blue: () => mat('blue', () => new THREE.MeshBasicMaterial({ color: 0x3b82f6 })),
    redL: () => mat('redL', () => new THREE.MeshBasicMaterial({ color: 0xff3344 })),
    cyan: () => mat('cyan', () => new THREE.MeshBasicMaterial({ color: 0x4fe3ff })),
    ring: () => mat('ring', () => new THREE.MeshBasicMaterial({ color: 0x22b4ff })),
    yellow: () => std('yellow', 0xffc21a, 0.1, 0.38),
    panel: () => std('panel', 0xeceffa, 0.08, 0.36),
    obsidian: () => std('obsidian', 0x2b2536, 0.45, 0.42),
    iron: () => std('iron', 0x6d6288, 0.6, 0.34),
    gem: () => std('gem', 0xff1f4f, 0.1, 0.12, { emissive: 0xff0f45, emissiveIntensity: 0.65 }),
    amber: () => mat('amber', () => new THREE.MeshBasicMaterial({ color: 0xffa726 }))
};

/* 단면(z, 반폭, 아래y, 위y, 위쪽 좁아짐)을 이어 붙여 매끈한 차체를 만든다 */
const RING = 28;
function ringPoint(sec, k, pow) {
    const [, w, y0, y1, tn = 0.9] = sec;
    const a = k / RING * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / pow;
    const cx = Math.sign(c) * Math.pow(Math.abs(c), e), sy = Math.sign(s) * Math.pow(Math.abs(s), e);
    const n = sy > 0 ? 1 - (1 - tn) * sy : 1 - 0.06 * -sy;
    return [cx * w * n, (y0 + y1) / 2 + sy * (y1 - y0) / 2];
}
function smoothSections(secs, sub) {                         // Catmull-Rom 보간 → 부드러운 곡면
    const out = [], g = i => secs[Math.max(0, Math.min(secs.length - 1, i))].concat(secs[0].length < 5 ? [0.9] : []);
    for (let i = 0; i < secs.length - 1; i++) {
        const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
        for (let j = 0; j < sub; j++) {
            const t = j / sub;
            out.push(b.slice(0, 5).map((_, q) => q === 0 ? b[0] + (c[0] - b[0]) * t
                : 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)));
        }
    }
    out.push(g(secs.length - 1).slice(0, 5));
    return out;
}
function loft(secs, pow = 4.5, sub = 4) {
    const S = sub > 1 ? smoothSections(secs, sub) : secs;
    const pos = [], idx = [];
    S.forEach(s => { for (let k = 0; k < RING; k++) { const p = ringPoint(s, k, pow); pos.push(p[0], p[1], s[0]); } });
    const flip = S[0][0] < S[S.length - 1][0];
    const tri = (a, b, c) => (flip ? idx.push(a, b, c) : idx.push(a, c, b));
    for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < RING; k++) {
        const a = i * RING + k, b = i * RING + (k + 1) % RING, c = a + RING, d = b + RING;
        tri(a, b, c); tri(b, d, c);
    }
    [0, S.length - 1].forEach((i, e) => {
        const base = pos.length / 3, s = S[i];
        for (let k = 0; k < RING; k++) { const p = ringPoint(s, k, pow); pos.push(p[0], p[1], s[0]); }
        pos.push(0, (s[2] + s[3]) / 2, s[0]);
        for (let k = 0; k < RING; k++) { const a = base + k, b = base + (k + 1) % RING, c = base + RING; e ? tri(a, b, c) : tri(b, a, c); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/* 부품을 재질별로 모아 마지막에 합친다 (드로우콜 절약) */
class Builder {
    constructor() { this.parts = new Map(); }
    add(material, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        g.applyMatrix4(m);
        Object.keys(g.attributes).forEach(k => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
        if (!this.parts.has(material)) this.parts.set(material, []);
        this.parts.get(material).push(g);
        geo.dispose();
        return this;
    }
    box(m, w, h, l, x, y, z, rx, ry, rz) { return this.add(m, new THREE.BoxGeometry(w, h, l), x, y, z, rx, ry, rz); }
    cyl(m, r0, r1, h, x, y, z, rx, ry, rz, seg = 14) { return this.add(m, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, ry, rz); }
    ball(m, r, x, y, z, sx, sy, sz) { return this.add(m, new THREE.SphereGeometry(r, 18, 14), x, y, z, 0, 0, 0, sx, sy, sz); }
    bar(m, r, a, b) {                                        // 두 점을 잇는 봉
        const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
        const g = new THREE.CylinderGeometry(r, r, d.length(), 8);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
        A.add(B).multiplyScalar(0.5);
        return this.add(m, g, A.x, A.y, A.z);
    }
    both(fn) { fn(1); fn(-1); return this; }
    hull(m, pts) { return this.add(m, new ConvexGeometry(pts.map(p => new THREE.Vector3(...p)))); }          // 각진 판
    mirror(m, pts) { return this.both(s => this.hull(m, pts.map(p => [p[0] * s, p[1], p[2]]))); }            // 좌우 한 쌍
    center(m, pts) { return this.hull(m, pts.flatMap(p => [p, [-p[0], p[1], p[2]]])); }                       // 좌우 대칭 한 덩어리
    build(group) {
        this.parts.forEach((list, material) => {
            const mesh = new THREE.Mesh(mergeGeometries(list), material);
            mesh.castShadow = !material.transparent;
            group.add(mesh);
            list.forEach(g => g.dispose());
        });
    }
}

const wheelCache = {};
function wheelGeo(r, w, style) {
    const key = [r, w, style].join();
    if (wheelCache[key]) return wheelCache[key];
    const h = w / 2, pr = [[r * 0.62, -h], [r * 0.9, -h], [r * 0.985, -h * 0.78], [r, -h * 0.45], [r, h * 0.45], [r * 0.985, h * 0.78], [r * 0.9, h], [r * 0.62, h]];
    const tire = new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(p[0], p[1])), 28).rotateZ(Math.PI / 2);
    const rim = [];
    const push = g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); rim.push(n); };
    push(new THREE.CylinderGeometry(r * 0.64, r * 0.64, w * 0.96, 24, 1, true).rotateZ(Math.PI / 2));
    [-1, 1].forEach(s => {
        push(new THREE.TorusGeometry(r * 0.62, r * 0.045, 6, 24).rotateY(Math.PI / 2).translate(s * h * 0.96, 0, 0));
        push(new THREE.CylinderGeometry(r * 0.15, r * 0.15, 0.06, 12).rotateZ(Math.PI / 2).translate(s * h * 0.92, 0, 0));
        const n = style === 'wire' ? 12 : style === 'five' ? 5 : 8;
        for (let k = 0; k < n; k++) push(new THREE.BoxGeometry(0.05, r * 0.52, r * (n > 8 ? 0.05 : n > 5 ? 0.1 : 0.17)).translate(0, r * 0.37, 0).rotateX(k / n * Math.PI * 2).translate(s * h * 0.86, 0, 0));
    });
    const inner = new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 0.6, 20).rotateZ(Math.PI / 2);
    const out = { tire, rim: mergeGeometries(rim), inner };
    Object.values(out).forEach(g => { g.userData.shared = true; });
    return (wheelCache[key] = out);
}
function makeWheel(r, w, style) {
    const G = wheelGeo(r, w, style), pivot = new THREE.Group(), spin = new THREE.Group();
    const t = new THREE.Mesh(G.tire, M.rubber());
    t.castShadow = true;
    spin.add(t, new THREE.Mesh(G.rim, style === 'neon' ? M.dark() : M.rim()), new THREE.Mesh(G.inner, M.black()));
    if (style === 'neon') [-1, 1].forEach(s => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, r * 0.05, 8, 36).rotateY(Math.PI / 2), M.ring());
        ring.position.x = s * (w / 2 + 0.005);
        spin.add(ring);
    });
    pivot.add(spin);
    pivot.userData = { spin, r };
    return pivot;
}

const sit = (x, y, z, s, pose = 'sit') => ({ x, y, z, s, pose });         // 캐릭터가 앉을 자리 (골반 위치, 크기)
const seat = (b, x, y, z) => { b.box(M.dark(), 0.78, 0.85, 0.2, x, y + 0.3, z - 0.42, -0.14); b.box(M.dark(), 0.78, 0.2, 0.7, x, y - 0.15, z); };

/* 유리 객실: 비치는 창 + 검은 실내 바닥 + 캐릭터 자리 */
function cabin(b, cab, pow) {
    b.add(M.cabin(), loft(cab, pow));
    b.add(M.black(), loft(cab.map(([z, w, y0, y1]) => [z * 0.97, w * 0.94, y0 - 0.05, Math.max(y0, Math.min(y0 + 0.16, y1 - 0.08)), 0.96]), pow));
    const top = cab.reduce((a, c) => (c[3] > a[3] ? c : a)), roof = top[3] - 0.1, s = Math.min(0.62, (roof - top[2] - 0.1) / 1.02);
    b.seat = sit(0, roof - 1.5 * s, top[0] + 0.04, s);
}

/* 문 달린 일반 차량 공통 부품 */
function closedCar(b, paint, o) {
    b.add(paint, loft(o.body, o.pow || 5));
    if (o.cab) {
        cabin(b, o.cab, 4);
        const c = o.cab, mid = c.slice(1, -1);
        // 지붕 (유리 위에 얇은 패널)
        const roof = mid.map(([z, w, , y1, tn]) => [z, w * tn * 1.03, y1 - 0.13, y1 + 0.035, 0.82]);
        const a = roof[0], e = roof[roof.length - 1];
        b.add(paint, loft([[a[0] + 0.1, a[1] * 0.93, a[2] + 0.03, a[3] - 0.05, 0.85], ...roof, [e[0] - 0.1, e[1] * 0.93, e[2] + 0.03, e[3] - 0.05, 0.85]], 5));
        // 기둥 (A·B·C 필러)
        const P = (s, i, top) => { const [z, w, y0, y1, tn] = c[i]; return top ? [s * w * tn * 0.98, y1 - 0.07, z] : [s * w * 0.985, y0 + 0.08, z]; };
        b.both(s => {
            b.bar(paint, 0.055, P(s, 0, false), P(s, 1, true));
            b.bar(paint, 0.075, P(s, c.length - 1, false), P(s, c.length - 2, true));
            const m = Math.floor(c.length / 2), [z, w, y0, y1, tn] = c[m];
            b.bar(M.dark(), 0.05, [s * w * 0.99, y0 + 0.08, z], [s * w * tn, y1 - 0.08, z]);
        });
    }
    const W = o.W, F = o.front, R = o.rear, fz = F.z, rz = R.z;
    // 휠하우스 + 펜더
    [[fz, o.rF], [rz, o.rR]].forEach(([z, r]) => b.both(s => {
        b.add(paint, new THREE.CylinderGeometry(r * 1.23, r * 1.23, 0.52, 26, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2), s * (W - 0.26), r, z);   // 펜더
        b.cyl(M.black(), r * 1.17, r * 1.17, 0.5, s * (W - 0.235), r, z, 0, 0, Math.PI / 2, 26);
        b.add(o.flare || paint, new THREE.TorusGeometry(r * 1.2, o.flareR || 0.07, 8, 26, Math.PI), s * (W + 0.005), r, z, 0, Math.PI / 2, 0);
    }));
    // 사이드 스커트, 문 라인, 손잡이, 사이드미러
    b.both(s => {
        b.box(M.dark(), 0.14, 0.14, fz - rz - (o.rF + o.rR) * 1.2, s * (W - 0.03), o.sill || 0.32, (fz + rz) / 2);
        (o.doors || []).forEach(z => b.box(M.black(), 0.02, o.doorH || 0.5, 0.022, s * (W + 0.004), o.doorY || 0.72, z));
        if (o.handleZ !== undefined) b.box(M.chrome(), 0.05, 0.05, 0.22, s * (W + 0.005), o.handleY || 0.88, o.handleZ);
        if (o.mirror) { const [mx, my, mz] = o.mirror; b.bar(M.dark(), 0.03, [s * (mx - 0.18), my - 0.06, mz], [s * mx, my, mz]); b.ball(paint, 0.14, s * (mx + 0.05), my + 0.03, mz, 1.05, 0.72, 0.55); }
    });
}
const lampsFront = (b, x, y, z, w = 0.34, h = 0.13, ry = 0.35) => b.both(s => { b.box(M.black(), w + 0.08, h + 0.07, 0.12, s * x, y, z - 0.03, 0, s * ry); b.box(M.lamp(), w, h, 0.12, s * x, y, z, 0, s * ry); });
const plate = (b, y, z) => b.box(M.white(), 0.5, 0.17, 0.03, 0, y, z);
const pipes = (b, xs, y, z, r = 0.075) => xs.forEach(x => { b.cyl(M.chrome(), r, r, 0.3, x, y, z, Math.PI / 2); b.cyl(M.black(), r * 0.75, r * 0.75, 0.02, x, y, z - 0.151, Math.PI / 2); });
function wing(b, paint, w, y, z, h, chord = 0.5) {
    b.add(paint, loft([[z + chord / 2, w, y - 0.03, y + 0.03, 1], [z, w, y - 0.05, y + 0.05, 1], [z - chord / 2, w, y + 0.05, y + 0.09, 1]], 6, 3));
    b.both(s => { b.box(M.dark(), 0.07, h, 0.2, s * w * 0.55, y - h / 2, z + 0.03, 0.15); b.box(paint, 0.05, 0.34, chord + 0.12, s * w, y + 0.02, z); });
}

/* ── 마검 부품 ── */
/* 두 꺾은선 A·B([x, y, z] 목록) 사이를 잇는 각진 면. 위아래로 똑같이 만든다. s: 좌우 */
function strip(b, m, A, B, s) {
    const pos = [], tri = (p, q, r, u) => (u * s > 0 ? [p, r, q] : [p, q, r]).forEach(v => pos.push(v[0] * s, v[1] * u, v[2]));
    [1, -1].forEach(u => { for (let i = 0; i < A.length - 1; i++) { tri(A[i], B[i], A[i + 1], u); tri(A[i + 1], B[i], B[i + 1], u); } });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(m, g);
}
/* 뿌리와 끝이 뾰족한 휘어진 불꽃 한 가닥 */
function tongue(b, m, pts, w, s) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0] * s, p[1], p[2]))), n = 16, pos = [], L = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = c.getPoint(t), d = c.getTangent(t), h = w * Math.pow(Math.sin(PI * Math.pow(t, 0.6)), 0.8) * 0.5, q = Math.hypot(d.x, d.z) || 1; L.push([[p.x - d.z / q * h, p.y + h * 0.5, p.z + d.x / q * h], [p.x + d.z / q * h, p.y - h * 0.5, p.z - d.x / q * h]]); }
    for (let i = 0; i < n; i++) [L[i][0], L[i + 1][0], L[i][1], L[i][1], L[i + 1][0], L[i + 1][1]].forEach(v => pos.push(...v));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.add(m, g);
}
/* 칼날 빛과 불꽃은 고른 도색을 따라간다 */
const glowEdge = tint => new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).lerp(new THREE.Color(0xffffff), 0.55) });
function fireMat(tint) {
    const time = { value: 0 }, m = new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
        s.uniforms.uFire = time;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFire;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat loose = smoothstep(0.2, 0.75, abs(position.x));\ntransformed.x += sin(position.z * 5.0 + uFire * 9.0) * 0.07 * loose;\ntransformed.y += sin(position.z * 4.0 + uFire * 7.0 + position.x * 3.0) * 0.06 * loose;');
    };
    m.customProgramCacheKey = () => 'fire';
    m.onBeforeRender = () => { time.value = performance.now() / 1000 % 1000; };
    return m;
}

/* 종류별 차체. 반환: 바퀴 위치 등 */
const MODELS = {
    1(b, paint, tail) {                                       // 오픈 로드스터
        const W = 1.16;
        closedCar(b, paint, {
            W, rF: 0.47, rR: 0.5, front: { z: 1.42 }, rear: { z: -1.4 }, doors: [0.62, -0.72], handleZ: -0.45, mirror: [1.12, 1.12, 0.66], doorY: 0.68,
            body: [[2.36, 0.72, 0.34, 0.6, 0.85], [2.16, 1.0, 0.25, 0.74, 0.86], [1.5, W, 0.23, 0.9, 0.86], [0.8, W, 0.23, 0.98, 0.88], [0.1, W - 0.03, 0.23, 0.96, 0.92], [-0.7, W, 0.23, 0.98, 0.9], [-1.5, W, 0.25, 1.06, 0.84], [-2.1, 1.04, 0.33, 0.98, 0.84], [-2.3, 0.9, 0.42, 0.86, 0.88]]
        });
        b.add(M.black(), loft([[0.72, 0.72, 0.8, 1.005, 0.95], [0, 0.86, 0.8, 1.02, 0.95], [-0.95, 0.78, 0.8, 1.04, 0.95]], 6));
        b.add(M.glass(), new THREE.CylinderGeometry(1.15, 1.32, 0.5, 26, 1, true, -0.72, 1.44), 0, 1.16, -0.52, 0.0, 0, 0, 0.94, 1, 1);
        [0.4, -0.4].forEach(x => { seat(b, x, 1.0, -0.35); b.bar(M.chrome(), 0.05, [x - 0.28, 1.0, -0.98], [x - 0.24, 1.6, -0.98]); b.bar(M.chrome(), 0.05, [x + 0.28, 1.0, -0.98], [x + 0.24, 1.6, -0.98]); b.bar(M.chrome(), 0.05, [x - 0.25, 1.6, -0.98], [x + 0.25, 1.6, -0.98]); });
        b.seat = sit(0.4, 1.08, -0.34, 0.74);
        b.both(s => b.box(M.white(), 0.17, 0.02, 1.25, s * 0.17, 0.945, 1.4, 0.115));
        lampsFront(b, 0.74, 0.66, 2.14, 0.4, 0.13, 0.42);
        b.box(M.black(), 0.95, 0.17, 0.1, 0, 0.42, 2.34);
        b.box(M.dark(), 2.05, 0.07, 0.5, 0, 0.24, 2.18);
        wing(b, paint, 0.92, 1.26, -2.02, 0.3, 0.42);
        b.both(s => b.box(tail, 0.44, 0.11, 0.08, s * 0.62, 0.8, -2.28, 0, s * -0.2));
        b.box(M.dark(), 1.5, 0.2, 0.2, 0, 0.42, -2.26);
        plate(b, 0.62, -2.33); pipes(b, [-0.5, 0.5], 0.4, -2.32);
        return { wheels: [[1.0, 1.42, 0.47, 0.36], [1.0, -1.4, 0.5, 0.42]], style: 'five', flame: [[-0.5, 0.42, -2.5], [0.5, 0.42, -2.5]] };
    },
    2(b, paint, tail) {                                       // 하이퍼카
        const W = 1.2;
        closedCar(b, paint, {
            W, rF: 0.46, rR: 0.52, front: { z: 1.55 }, rear: { z: -1.45 }, doors: [0.75, -0.55], mirror: [1.12, 1.02, 0.75], doorY: 0.62, doorH: 0.42, sill: 0.26,
            body: [[2.62, 0.7, 0.26, 0.44, 0.9], [2.35, 1.05, 0.2, 0.56, 0.88], [1.6, W, 0.18, 0.82, 0.78], [0.8, W - 0.03, 0.18, 0.8, 0.86], [0, W - 0.05, 0.18, 0.84, 0.88], [-0.9, W, 0.18, 0.98, 0.82], [-1.6, W, 0.22, 1.03, 0.78], [-2.3, 1.1, 0.34, 0.92, 0.84], [-2.5, 1.0, 0.44, 0.84, 0.9]],
            cab: [[1.25, 0.72, 0.68, 0.76, 0.9], [0.45, 0.88, 0.7, 1.2, 0.72], [-0.15, 0.9, 0.7, 1.33, 0.68], [-0.75, 0.85, 0.72, 1.26, 0.66], [-1.9, 0.6, 0.8, 0.98, 0.8]]
        });
        b.both(s => { b.box(M.black(), 0.06, 0.34, 0.6, s * 1.17, 0.68, -0.72, 0, s * -0.12); b.box(M.lamp(), 0.62, 0.05, 0.06, s * 0.72, 0.56, 2.32, 0, s * 0.42, s * 0.1); b.box(M.black(), 0.5, 0.16, 0.12, s * 0.66, 0.33, 2.42, 0, s * 0.35); });
        b.box(M.dark(), 2.2, 0.05, 0.5, 0, 0.17, 2.36);
        wing(b, M.dark(), 1.05, 1.24, -2.15, 0.26, 0.5);
        b.box(tail, 1.9, 0.055, 0.08, 0, 0.76, -2.48);
        b.box(M.black(), 1.6, 0.24, 0.1, 0, 0.52, -2.45);
        [-0.5, -0.17, 0.17, 0.5].forEach(x => b.box(M.dark(), 0.05, 0.22, 0.4, x, 0.26, -2.38));
        pipes(b, [-0.14, 0.14], 0.6, -2.48, 0.09);
        b.box(M.white(), 0.12, 0.016, 1.0, 0, 0.8, 1.78, 0.24);
        return { wheels: [[1.02, 1.55, 0.46, 0.38], [1.0, -1.45, 0.52, 0.46]], style: 'multi', flame: [[0, 0.6, -2.7]] };
    },
    3(b, paint, tail) {                                       // 듄 버기
        b.add(paint, loft([[2.05, 0.5, 0.55, 0.82, 0.8], [1.7, 0.78, 0.45, 1.02, 0.78], [0.9, 0.92, 0.42, 1.12, 0.86], [0, 0.98, 0.42, 1.0, 0.94], [-0.9, 0.96, 0.42, 1.08, 0.9], [-1.5, 0.75, 0.5, 1.0, 0.9]], 4.5));
        b.add(M.black(), loft([[0.55, 0.68, 0.85, 1.09, 0.95], [-0.95, 0.74, 0.85, 1.1, 0.95]], 6, 1));
        const c = M.chrome();
        b.both(s => {
            const p = [[s * 0.82, 1.05, 0.62], [s * 0.7, 1.98, 0.02], [s * 0.7, 1.98, -0.72], [s * 0.82, 1.05, -1.4]];
            for (let i = 0; i < 3; i++) b.bar(c, 0.06, p[i], p[i + 1]);
            b.bar(c, 0.05, p[2], [s * 0.82, 1.05, -0.4]);
            b.bar(M.dark(), 0.06, [s * 0.6, 0.55, 1.5], [s * 1.12, 0.5, 1.45]); b.bar(M.dark(), 0.06, [s * 0.6, 0.62, -1.25], [s * 1.12, 0.66, -1.3]);
            b.bar(M.redL(), 0.05, [s * 0.75, 0.75, 1.45], [s * 0.95, 1.15, 1.3]);
            b.add(paint, new THREE.TorusGeometry(0.62, 0.16, 8, 18, Math.PI * 0.8), s * 1.18, 0.5, 1.45, 0, Math.PI / 2, 0, 1, 1, 1.9);
            b.add(paint, new THREE.TorusGeometry(0.82, 0.18, 8, 20, Math.PI * 0.85), s * 1.24, 0.66, -1.3, 0, Math.PI / 2, 0, 1, 1, 2);
            b.cyl(c, 0.24, 0.2, 0.2, s * 0.52, 1.1, 1.62, Math.PI / 2 - 0.15); b.cyl(M.lamp(), 0.19, 0.19, 0.03, s * 0.52, 1.115, 1.73, Math.PI / 2 - 0.15);
            b.box(tail, 0.2, 0.16, 0.08, s * 0.6, 0.98, -1.52);
        });
        [0.02, -0.72].forEach(z => b.bar(c, 0.06, [-0.7, 1.98, z], [0.7, 1.98, z]));
        [-0.42, -0.14, 0.14, 0.42].forEach(x => { b.cyl(M.dark(), 0.12, 0.12, 0.14, x, 2.1, 0.06, Math.PI / 2); b.cyl(M.lamp(), 0.1, 0.1, 0.02, x, 2.1, 0.14, Math.PI / 2); });
        seat(b, 0, 1.0, -0.4); b.seat = sit(0, 1.0, -0.36, 0.78);
        b.box(M.dark(), 1.05, 0.6, 0.75, 0, 0.95, -1.75);
        for (let i = 0; i < 5; i++) b.box(c, 1.12, 0.04, 0.7, 0, 0.75 + i * 0.1, -1.75);
        b.both(s => { b.bar(c, 0.09, [s * 0.4, 1.1, -1.9], [s * 0.46, 1.6, -2.15]); b.cyl(M.black(), 0.075, 0.075, 0.02, s * 0.462, 1.61, -2.155, 0.3); });
        b.bar(c, 0.07, [-0.6, 0.62, 2.12], [0.6, 0.62, 2.12]); b.bar(c, 0.05, [-0.45, 0.88, 2.06], [0.45, 0.88, 2.06]);
        return { wheels: [[1.18, 1.45, 0.5, 0.42], [1.24, -1.3, 0.66, 0.62]], style: 'five', flame: [[-0.46, 1.6, -2.3], [0.46, 1.6, -2.3]] };
    },
    4(b, paint, tail) {                                       // GT 레이스카
        const W = 1.2;
        closedCar(b, paint, {
            W, rF: 0.49, rR: 0.52, front: { z: 1.45 }, rear: { z: -1.4 }, doors: [0.6, -0.6], handleZ: -0.35, mirror: [1.1, 1.18, 0.62], flareR: 0.11, sill: 0.26,
            body: [[2.4, 0.85, 0.26, 0.58, 0.88], [2.2, 1.08, 0.2, 0.72, 0.87], [1.5, W, 0.19, 0.95, 0.84], [0.8, W - 0.02, 0.19, 0.98, 0.88], [0, W - 0.04, 0.19, 0.99, 0.9], [-0.9, W, 0.19, 1.03, 0.88], [-1.5, W, 0.22, 1.06, 0.84], [-2.1, 1.1, 0.32, 1.0, 0.86], [-2.3, 1.0, 0.42, 0.9, 0.9]],
            cab: [[0.95, 0.84, 0.88, 0.98, 0.9], [0.3, 0.9, 0.88, 1.46, 0.76], [-0.3, 0.92, 0.88, 1.56, 0.74], [-0.85, 0.88, 0.88, 1.48, 0.74], [-1.75, 0.76, 0.92, 1.06, 0.86]]
        });
        b.both(s => { b.box(M.white(), 0.2, 0.018, 1.2, s * 0.24, 0.972, 1.38, 0.12); b.box(M.white(), 0.2, 0.018, 1.1, s * 0.24, 1.592, -0.28); b.cyl(M.white(), 0.3, 0.3, 0.02, s * 1.2, 0.72, 0, 0, 0, Math.PI / 2, 24); });
        lampsFront(b, 0.78, 0.68, 2.16, 0.42, 0.15, 0.45);
        b.box(M.black(), 1.2, 0.26, 0.12, 0, 0.42, 2.36);
        b.box(M.dark(), 2.4, 0.05, 0.62, 0, 0.18, 2.32);
        b.box(M.dark(), 0.55, 0.12, 0.5, 0, 1.0, 1.15, 0.1);
        wing(b, paint, 1.22, 1.72, -2.1, 0.7, 0.55);
        b.both(s => b.box(tail, 0.5, 0.13, 0.08, s * 0.62, 0.84, -2.28, 0, s * -0.18));
        b.box(M.dark(), 1.9, 0.12, 0.5, 0, 0.3, -2.25); plate(b, 0.62, -2.32); pipes(b, [-0.72, -0.52], 0.42, -2.32);
        return { wheels: [[1.03, 1.45, 0.49, 0.42], [1.02, -1.4, 0.52, 0.46]], style: 'multi', flame: [[-0.62, 0.44, -2.5]] };
    },
    5(b, paint, tail) {                                       // 몬스터 픽업
        const W = 1.24, y = 0.42;
        const up = a => a.map(s => [s[0], s[1], s[2] + y, s[3] + y, s[4]]);
        b.add(paint, loft(up([[2.35, 0.98, 0.35, 0.95, 0.95], [2.2, 1.12, 0.3, 1.08, 0.94], [1.5, W, 0.3, 1.16, 0.94], [0.8, W, 0.3, 1.2, 0.95], [-0.6, W, 0.3, 1.2, 0.95], [-2.2, W, 0.3, 1.2, 0.95], [-2.4, W - 0.06, 0.36, 1.14, 0.95]]), 7));
        b.add(M.black(), loft(up([[-0.72, 1.02, 0.9, 1.225, 1], [-2.22, 1.02, 0.9, 1.225, 1]]), 9, 1));
        const cab = up([[1.0, 0.98, 1.1, 1.22, 0.95], [0.5, 1.02, 1.1, 1.85, 0.86], [0, 1.02, 1.1, 1.92, 0.86], [-0.45, 1.0, 1.1, 1.86, 0.86], [-0.68, 0.96, 1.1, 1.3, 0.92]]);
        cabin(b, cab, 5);
        b.add(paint, loft([[0.6, 0.86, 2.18, 2.27, 0.9], [0.4, 0.94, 2.18, 2.34, 0.86], [0, 0.95, 2.2, 2.38, 0.86], [-0.42, 0.94, 2.18, 2.33, 0.86], [-0.58, 0.88, 2.16, 2.26, 0.9]], 6));
        b.both(s => {
            b.bar(paint, 0.07, [s * 0.98, 1.6, 0.98], [s * 0.86, 2.24, 0.5]); b.bar(paint, 0.09, [s * 0.98, 1.6, -0.66], [s * 0.86, 2.24, -0.46]); b.bar(paint, 0.055, [s * 1.02, 1.56, 0.05], [s * 1.0, 1.95, 0.05]); b.bar(paint, 0.055, [s * 1.0, 1.95, 0.05], [s * 0.88, 2.28, 0.05]);
            [1.5, -1.5].forEach(z => { b.cyl(M.black(), 0.88, 0.88, 0.5, s * (W - 0.24), 0.75, z, 0, 0, Math.PI / 2, 26); b.add(M.dark(), new THREE.TorusGeometry(0.9, 0.12, 8, 24, Math.PI), s * W, 0.75, z, 0, Math.PI / 2, 0, 1, 1, 1.5); });
            b.box(M.chrome(), 0.2, 0.1, 1.2, s * 1.24, 0.62, 0); b.box(M.black(), 0.02, 0.7, 0.025, s * (W + 0.002), 1.2, 0.72); b.box(M.black(), 0.02, 0.7, 0.025, s * (W + 0.002), 1.2, -0.62); b.box(M.chrome(), 0.05, 0.06, 0.24, s * (W + 0.01), 1.36, -0.42);
            b.ball(M.dark(), 0.18, s * 1.34, 1.74, 0.8, 1, 1, 0.5);
            b.box(M.lamp(), 0.42, 0.24, 0.1, s * 0.78, 1.2, 2.33); b.box(tail, 0.2, 0.44, 0.08, s * 1.06, 1.2, -2.42);
            b.cyl(M.chrome(), 0.1, 0.1, 1.5, s * 0.82, 2.1, -0.95); b.cyl(M.black(), 0.08, 0.08, 0.02, s * 0.82, 2.855, -0.95);
        });
        b.box(M.black(), 1.0, 0.34, 0.08, 0, 1.15, 2.35); [-0.12, 0, 0.12].forEach(d => b.box(M.chrome(), 1.0, 0.035, 0.1, 0, 1.15 + d, 2.36));
        b.box(M.chrome(), 2.2, 0.24, 0.26, 0, 0.78, 2.42); b.box(M.chrome(), 2.2, 0.2, 0.2, 0, 0.78, -2.46);
        b.bar(M.dark(), 0.07, [-0.85, 2.15, -0.8], [0.85, 2.15, -0.8]); b.both(s => b.bar(M.dark(), 0.07, [s * 0.85, 2.15, -0.8], [s * 0.95, 1.55, -1.7]));
        [-0.5, -0.17, 0.17, 0.5].forEach(x => { b.box(M.dark(), 0.26, 0.17, 0.14, x, 2.45, 0.42); b.box(M.lamp(), 0.21, 0.12, 0.02, x, 2.45, 0.5); });
        b.bar(M.dark(), 0.1, [-1, 0.75, 1.5], [1, 0.75, 1.5]); b.bar(M.dark(), 0.1, [-1, 0.75, -1.5], [1, 0.75, -1.5]); plate(b, 0.98, -2.44);
        return { wheels: [[1.2, 1.5, 0.75, 0.62], [1.2, -1.5, 0.75, 0.62]], style: 'five', flame: [[-0.82, 0.8, -2.6], [0.82, 0.8, -2.6]] };
    },
    6(b, paint, tail) {                                       // 네온 레이싱 바이크
        const W = M.panel(), Y = M.yellow(), D = M.dark(), K = M.black(), C = M.cyan();
        // 앞머리: 파란 코 + 흰 볼 + 전조등 + 윈드스크린
        b.center(paint, [[0.03, 1.1, 1.8], [0.08, 1.0, 1.7], [0.2, 1.22, 1.3], [0.17, 1.44, 1.02], [0.26, 1.24, 0.95], [0.2, 0.96, 1.2], [0.1, 1.5, 0.95]]);
        b.mirror(W, [[0.08, 1.14, 1.76], [0.12, 1.06, 1.7], [0.44, 1.36, 0.98], [0.42, 1.22, 1.02], [0.24, 1.36, 1.15], [0.3, 1.02, 1.2], [0.4, 1.1, 0.86], [0.3, 1.36, 0.9]]);
        b.mirror(C, [[0.1, 1.06, 1.76], [0.14, 1.12, 1.71], [0.36, 1.23, 1.26], [0.36, 1.14, 1.28], [0.3, 1.1, 1.3]]);
        b.center(M.glass(), [[0.05, 1.36, 1.3], [0.14, 1.36, 1.15], [0.14, 1.46, 0.95], [0.08, 1.74, 0.82], [0.02, 1.78, 0.82], [0.12, 1.5, 0.86]]);
        // 옆 카울: 흰 판 + 파란 아래판 + 체크 + 네온
        b.mirror(W, [[0.4, 1.16, 1.02], [0.46, 1.12, 0.62], [0.42, 1.08, 0.04], [0.41, 0.84, 0.0], [0.45, 0.72, 0.42], [0.42, 0.84, 0.86], [0.24, 1.14, 0.9], [0.22, 0.8, 0.3], [0.24, 1.1, 0.05]]);
        b.mirror(paint, [[0.43, 0.84, 0.88], [0.44, 0.74, 0.42], [0.41, 0.84, 0.04], [0.36, 0.42, 0.42], [0.32, 0.32, -0.18], [0.36, 0.56, -0.26], [0.38, 0.6, 0.74], [0.16, 0.36, 0.2], [0.2, 0.8, 0.4]]);
        b.both(s => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) b.box(W, 0.02, 0.08, 0.09, s * (0.44 - (2 - j) * 0.022), 0.52 + j * 0.08, 0.36 - i * 0.09 + j * 0.02, 0, 0, s * -0.26); b.bar(C, 0.028, [s * 0.43, 0.98, 1.03], [s * 0.45, 0.72, 0.8]); });
        b.box(D, 0.44, 0.56, 0.95, 0, 0.68, 0.0); b.box(D, 0.3, 0.3, 0.7, 0, 0.98, -0.35);
        b.both(s => { b.cyl(D, 0.17, 0.17, 0.1, s * 0.25, 0.66, -0.3, 0, 0, Math.PI / 2, 8); b.bar(D, 0.045, [s * 0.24, 1.1, 0.1], [s * 0.22, 0.62, -0.62]); });
        // 연료통 + 노란 줄 + 안장
        b.center(paint, [[0.24, 1.18, 0.8], [0.14, 1.44, 0.72], [0.29, 1.28, 0.38], [0.18, 1.5, 0.32], [0.26, 1.2, -0.18], [0.13, 1.36, -0.24], [0.27, 1.08, 0.1]]);
        b.mirror(Y, [[0.2, 1.42, 0.62], [0.27, 1.36, 0.34], [0.23, 1.45, 0.34], [0.24, 1.3, -0.14], [0.19, 1.38, -0.16], [0.18, 1.3, 0.1]]);
        b.center(K, [[0.17, 1.24, -0.16], [0.2, 1.18, -0.2], [0.2, 1.26, -0.86], [0.13, 1.4, -0.98], [0.15, 1.18, -0.86]]);
        // 치켜 올라간 꼬리
        b.center(paint, [[0.17, 1.2, -0.72], [0.2, 1.34, -0.95], [0.11, 1.78, -1.86], [0.05, 1.83, -1.96], [0.08, 1.68, -1.9], [0.14, 1.3, -1.1]]);
        b.mirror(W, [[0.19, 1.12, -0.42], [0.22, 1.22, -0.6], [0.23, 1.36, -1.0], [0.16, 1.7, -1.7], [0.15, 1.56, -1.6], [0.2, 1.24, -0.95], [0.1, 1.3, -1.0]]);
        b.mirror(Y, [[0.18, 1.08, -0.5], [0.2, 1.16, -0.62], [0.17, 1.46, -1.42], [0.15, 1.38, -1.36], [0.1, 1.2, -0.8]]);
        b.mirror(Y, [[0.12, 1.76, -1.72], [0.15, 1.72, -1.7], [0.08, 1.88, -2.02], [0.1, 1.82, -2.02], [0.03, 1.84, -1.8]]);
        b.hull(tail, [[-0.13, 1.6, -1.84], [0.13, 1.6, -1.84], [-0.08, 1.7, -1.95], [0.08, 1.7, -1.95], [-0.12, 1.61, -1.88], [0.12, 1.61, -1.88]]);
        // 뒷바퀴 팔 · 앞 포크 · 앞 흙받이 · 손잡이
        b.mirror(W, [[0.27, 0.78, -0.42], [0.31, 0.7, -0.5], [0.33, 0.68, -1.0], [0.32, 0.58, -1.5], [0.32, 0.46, -1.36], [0.31, 0.42, -0.62], [0.25, 0.56, -0.8]]);
        b.both(s => {
            b.bar(D, 0.07, [s * 0.27, 0.66, -0.3], [s * 0.27, 0.6, -1.38]); b.cyl(M.chrome(), 0.08, 0.08, 0.05, s * 0.34, 0.6, -1.38, 0, 0, Math.PI / 2, 10);
            b.bar(D, 0.06, [s * 0.2, 1.24, 1.0], [s * 0.2, 0.58, 1.42]); b.bar(D, 0.035, [s * 0.1, 1.42, 0.8], [s * 0.36, 1.42, 0.5]); b.bar(K, 0.05, [s * 0.33, 1.42, 0.52], [s * 0.5, 1.41, 0.42]);
            b.bar(M.chrome(), 0.035, [s * 0.2, 0.78, -0.24], [s * 0.42, 0.78, -0.24]);   // 발판
        });
        b.add(paint, new THREE.TorusGeometry(0.66, 0.1, 6, 14, Math.PI * 0.62).rotateZ(0.45).rotateY(Math.PI / 2), 0, 0.58, 1.42, 0, 0, 0, 1.7, 1, 1);
        b.cyl(D, 0.09, 0.12, 0.5, 0.24, 0.42, -0.5, Math.PI / 2);
        b.seat = sit(0, 1.32, -0.3, 0.86, 'bike');
        return { bike: true, wheels: [[0, 1.42, 0.58, 0.28], [0, -1.38, 0.6, 0.4]], style: 'neon', flame: [[0.24, 0.42, -0.9]] };
    },
    7(b, paint, tail) {                                       // 레트로 비틀형
        const W = 1.02;
        closedCar(b, paint, {
            W, rF: 0.48, rR: 0.48, front: { z: 1.3 }, rear: { z: -1.3 }, doors: [0.62, -0.42], handleZ: -0.2, mirror: [1.04, 1.22, 0.62], pow: 3, flare: M.dark(), flareR: 0.03, doorH: 0.6, doorY: 0.8,
            body: [[2.1, 0.35, 0.42, 0.68, 0.8], [1.9, 0.66, 0.34, 0.92, 0.78], [1.4, 0.88, 0.3, 1.12, 0.76], [0.8, 0.98, 0.28, 1.18, 0.84], [0, W, 0.28, 1.16, 0.92], [-0.8, 0.98, 0.28, 1.2, 0.84], [-1.4, 0.88, 0.3, 1.16, 0.74], [-1.9, 0.64, 0.36, 0.9, 0.78], [-2.1, 0.34, 0.44, 0.66, 0.8]],
            cab: [[0.95, 0.72, 1.0, 1.14, 0.9], [0.42, 0.86, 1.0, 1.66, 0.76], [-0.1, 0.88, 1.0, 1.8, 0.74], [-0.7, 0.84, 1.0, 1.68, 0.72], [-1.45, 0.62, 1.0, 1.14, 0.85]]
        });
        b.both(s => {
            b.add(paint, new THREE.SphereGeometry(0.72, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), s * 0.94, 0.42, 1.3, 0, 0, 0, 0.5, 0.92, 1.02);
            b.add(paint, new THREE.SphereGeometry(0.76, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2), s * 0.94, 0.42, -1.3, 0, 0, 0, 0.5, 0.92, 1.02);
            b.ball(M.chrome(), 0.23, s * 0.74, 0.88, 1.8, 1, 1, 0.6); b.ball(M.lamp(), 0.185, s * 0.745, 0.885, 1.87, 1, 1, 0.6);
            b.ball(tail, 0.13, s * 0.8, 0.76, -1.94, 1, 1.4, 0.7);
            b.cyl(M.black(), 0.56, 0.56, 0.5, s * 1.09, 0.48, 1.3, 0, 0, Math.PI / 2, 22); b.cyl(M.black(), 0.56, 0.56, 0.5, s * 1.09, 0.48, -1.3, 0, 0, Math.PI / 2, 22);
            b.box(M.white(), 0.03, 0.1, 1.05, s * 1.03, 0.6, 0);
        });
        [[2.2, 1], [-2.2, -1]].forEach(([z]) => { b.bar(M.chrome(), 0.075, [-0.92, 0.45, z], [0.92, 0.45, z]); b.both(s => b.bar(M.chrome(), 0.05, [s * 0.42, 0.36, z], [s * 0.42, 0.62, z])); });
        b.box(M.chrome(), 0.05, 0.03, 0.9, 0, 1.075, 1.45, 0.36); plate(b, 0.72, -2.1); pipes(b, [-0.3, 0.3], 0.32, -2.12, 0.06);
        b.box(M.dark(), 1.1, 0.04, 0.06, 0, 1.88, 0.25); b.box(M.dark(), 1.1, 0.04, 0.06, 0, 1.87, -0.5); b.box(std('leather', 0x9a5b2c, 0, 0.7), 0.85, 0.26, 0.6, 0, 2.03, -0.12);
        return { wheels: [[1.18, 1.3, 0.48, 0.32], [1.18, -1.3, 0.48, 0.32]], style: 'wire', flame: [[-0.3, 0.34, -2.35], [0.3, 0.34, -2.35]] };
    },
    8(b, paint, tail) {                                       // 머슬카
        const W = 1.2;
        closedCar(b, paint, {
            W, rF: 0.5, rR: 0.55, front: { z: 1.6 }, rear: { z: -1.45 }, doors: [0.55, -0.75], handleZ: -0.5, mirror: [1.12, 1.24, 0.5], pow: 7, doorY: 0.76,
            body: [[2.55, 1.06, 0.36, 0.86, 0.95], [2.4, 1.14, 0.28, 0.98, 0.94], [1.7, W, 0.26, 1.04, 0.92], [0.8, W, 0.26, 1.06, 0.92], [-0.6, W, 0.26, 1.06, 0.92], [-1.4, W, 0.28, 1.12, 0.9], [-2.2, 1.14, 0.34, 1.08, 0.92], [-2.45, 1.08, 0.42, 1.0, 0.94]],
            cab: [[0.75, 0.92, 0.96, 1.07, 0.92], [0.12, 0.96, 0.96, 1.52, 0.8], [-0.4, 0.96, 0.96, 1.58, 0.79], [-0.85, 0.94, 0.96, 1.52, 0.79], [-1.75, 0.86, 1.0, 1.12, 0.9]]
        });
        b.both(s => {
            b.box(M.white(), 0.26, 0.018, 1.75, s * 0.26, 1.062, 1.62, 0.03); b.box(M.white(), 0.26, 0.018, 0.95, s * 0.26, 1.615, -0.36); b.box(M.white(), 0.26, 0.018, 0.6, s * 0.26, 1.12, -2.08, -0.06);
            b.cyl(M.chrome(), 0.19, 0.19, 0.08, s * 0.82, 0.76, 2.53, Math.PI / 2); b.cyl(M.lamp(), 0.155, 0.155, 0.1, s * 0.82, 0.76, 2.54, Math.PI / 2);
            [0.42, 0.62, 0.82].forEach(x => b.box(tail, 0.15, 0.24, 0.06, s * x, 0.82, -2.45));
            b.cyl(M.chrome(), 0.07, 0.07, 1.4, s * 1.17, 0.3, 0.05, Math.PI / 2);
        });
        b.box(M.black(), 1.3, 0.34, 0.1, 0, 0.75, 2.52); b.box(M.chrome(), 1.3, 0.03, 0.12, 0, 0.75, 2.53); b.box(M.chrome(), 2.24, 0.14, 0.16, 0, 0.45, 2.54); b.box(M.chrome(), 2.2, 0.14, 0.14, 0, 0.5, -2.48);
        b.box(M.dark(), 0.62, 0.24, 0.72, 0, 1.17, 1.35); b.box(M.chrome(), 0.5, 0.14, 0.05, 0, 1.19, 1.72);
        b.box(M.dark(), 2.1, 0.07, 0.32, 0, 1.26, -2.3); b.both(s => b.box(M.dark(), 0.08, 0.16, 0.2, s * 0.8, 1.17, -2.3));
        plate(b, 0.72, -2.47); pipes(b, [-0.7, -0.52, 0.52, 0.7], 0.34, -2.46);
        return { wheels: [[1.02, 1.6, 0.5, 0.42], [1.0, -1.45, 0.55, 0.52]], style: 'five', flame: [[-0.6, 0.36, -2.65], [0.6, 0.36, -2.65]] };
    },
    9(b, paint, tail) {                                       // 순찰차
        const W = 1.14;
        closedCar(b, paint, {
            W, rF: 0.47, rR: 0.47, front: { z: 1.5 }, rear: { z: -1.45 }, doors: [0.78, -0.08, -0.9], handleZ: 0.12, mirror: [1.08, 1.2, 0.72], pow: 5.5, doorH: 0.6, doorY: 0.76,
            body: [[2.4, 0.88, 0.32, 0.72, 0.9], [2.22, 1.04, 0.26, 0.86, 0.9], [1.5, W, 0.24, 1.0, 0.89], [0.8, W, 0.24, 1.04, 0.92], [-0.8, W, 0.24, 1.06, 0.92], [-1.5, W, 0.25, 1.08, 0.89], [-2.2, 1.05, 0.32, 1.0, 0.9], [-2.38, 0.96, 0.4, 0.92, 0.92]],
            cab: [[1.12, 0.86, 0.94, 1.05, 0.92], [0.48, 0.94, 0.94, 1.58, 0.8], [-0.15, 0.95, 0.94, 1.68, 0.79], [-0.9, 0.93, 0.94, 1.6, 0.79], [-1.72, 0.84, 0.98, 1.1, 0.9]]
        });
        b.both(s => { b.box(M.suit(), 0.02, 0.5, 1.64, s * (W + 0.002), 0.78, -0.06); b.box(M.amber(), 0.024, 0.07, 1.64, s * (W + 0.004), 0.78, -0.06); b.box(tail, 0.42, 0.16, 0.07, s * 0.68, 0.84, -2.36, 0, s * -0.15); b.box(M.dark(), 0.1, 0.5, 0.12, s * 0.42, 0.62, 2.46); });
        b.box(M.dark(), 1.3, 0.07, 0.3, 0, 1.75, -0.15); b.box(M.blue(), 0.52, 0.16, 0.26, -0.36, 1.86, -0.15); b.box(M.redL(), 0.52, 0.16, 0.26, 0.36, 1.86, -0.15); b.box(M.white(), 0.16, 0.16, 0.26, 0, 1.86, -0.15);
        lampsFront(b, 0.74, 0.74, 2.24, 0.38, 0.16, 0.35); b.box(M.black(), 0.85, 0.2, 0.08, 0, 0.62, 2.38); b.box(M.dark(), 1.1, 0.08, 0.12, 0, 0.42, 2.44); b.bar(M.dark(), 0.05, [-0.42, 0.85, 2.44], [0.42, 0.85, 2.44]);
        b.bar(M.dark(), 0.02, [0.7, 1.05, -1.9], [0.78, 1.9, -2.1]); plate(b, 0.68, -2.39); pipes(b, [0.55, 0.7], 0.36, -2.36, 0.06);
        return { wheels: [[0.98, 1.5, 0.47, 0.36], [0.98, -1.45, 0.47, 0.36]], style: 'five', flame: [[0.62, 0.38, -2.55]] };
    },
    10(b, paint, tail) {                                      // 랠리 해치백
        const W = 1.14;
        closedCar(b, paint, {
            W, rF: 0.52, rR: 0.52, front: { z: 1.35 }, rear: { z: -1.3 }, doors: [0.62, -0.5], handleZ: -0.28, mirror: [1.08, 1.32, 0.66], flareR: 0.12, doorY: 0.84, doorH: 0.6, sill: 0.36,
            body: [[2.15, 0.84, 0.42, 0.82, 0.9], [2.0, 1.0, 0.34, 0.96, 0.9], [1.35, W, 0.32, 1.1, 0.88], [0.7, W, 0.32, 1.16, 0.91], [-0.6, W, 0.32, 1.18, 0.91], [-1.4, W, 0.33, 1.2, 0.9], [-1.9, 1.06, 0.38, 1.16, 0.92], [-2.05, 0.98, 0.45, 1.06, 0.93]],
            cab: [[1.0, 0.86, 1.04, 1.17, 0.92], [0.4, 0.94, 1.04, 1.68, 0.81], [-0.2, 0.96, 1.04, 1.78, 0.8], [-1.2, 0.94, 1.04, 1.72, 0.8], [-1.82, 0.88, 1.06, 1.24, 0.9]]
        });
        b.both(s => { b.box(M.amber(), 0.02, 0.16, 1.9, s * (W + 0.004), 0.7, 0.02, 0.08); b.box(M.white(), 0.022, 0.34, 0.5, s * (W + 0.006), 0.95, 0.1); b.box(tail, 0.2, 0.42, 0.08, s * 0.86, 0.94, -1.98); b.box(M.red(), 0.05, 0.4, 0.42, s * 1.12, 0.26, -1.95); });
        lampsFront(b, 0.7, 0.84, 1.99, 0.36, 0.18, 0.35); b.box(M.black(), 0.8, 0.22, 0.08, 0, 0.6, 2.14);
        [-0.42, -0.14, 0.14, 0.42].forEach(x => { b.cyl(M.dark(), 0.15, 0.13, 0.14, x, 1.04, 2.02, Math.PI / 2); b.cyl(M.lamp(), 0.125, 0.125, 0.02, x, 1.04, 2.1, Math.PI / 2); });
        b.add(paint, loft([[0.35, 0.24, 1.78, 1.86, 0.8], [0.1, 0.22, 1.8, 1.96, 0.8], [-0.2, 0.2, 1.8, 1.9, 0.8]], 4));
        wing(b, paint, 0.95, 1.86, -1.75, 0.3, 0.46); plate(b, 0.72, -2.06); pipes(b, [0.5], 0.42, -2.05, 0.09);
        return { wheels: [[0.98, 1.35, 0.52, 0.38], [0.98, -1.3, 0.52, 0.38]], style: 'five', flame: [[0.5, 0.44, -2.25]] };
    },
    11(b, paint, tail) {                                      // 쐐기형 슈퍼카
        const W = 1.22;
        closedCar(b, paint, {
            W, rF: 0.47, rR: 0.54, front: { z: 1.55 }, rear: { z: -1.42 }, doors: [0.7, -0.5], mirror: [1.16, 1.08, 0.7], pow: 8, doorY: 0.6, doorH: 0.44, sill: 0.25,
            body: [[2.6, 0.92, 0.24, 0.38, 0.95], [2.45, 1.08, 0.18, 0.48, 0.93], [1.6, W, 0.17, 0.78, 0.86], [0.8, W - 0.02, 0.17, 0.86, 0.86], [-0.5, W, 0.17, 0.98, 0.82], [-1.4, W, 0.19, 1.08, 0.8], [-2.2, 1.14, 0.34, 1.04, 0.86], [-2.4, 1.06, 0.42, 0.98, 0.9]],
            cab: [[1.5, 0.74, 0.7, 0.8, 0.9], [0.35, 0.9, 0.76, 1.3, 0.7], [-0.1, 0.9, 0.78, 1.38, 0.68], [-0.6, 0.88, 0.8, 1.34, 0.66], [-1.8, 0.72, 0.9, 1.08, 0.8]]
        });
        b.both(s => {
            b.box(M.black(), 0.07, 0.42, 0.52, s * 1.2, 0.74, -0.62, 0, s * -0.18, 0); b.box(M.lamp(), 0.5, 0.045, 0.05, s * 0.76, 0.56, 2.26, 0.2, s * 0.35, s * 0.25); b.box(M.lamp(), 0.045, 0.045, 0.34, s * 0.98, 0.6, 2.08, 0.25, s * 0.2);
            b.box(M.black(), 0.62, 0.2, 0.1, s * 0.66, 0.3, 2.52, 0, s * 0.18, s * 0.1); b.box(tail, 0.52, 0.07, 0.06, s * 0.7, 0.86, -2.4, 0, 0, s * 0.18); b.box(tail, 0.07, 0.2, 0.06, s * 0.5, 0.76, -2.4, 0, 0, s * 0.3);
        });
        [0, 1, 2, 3].forEach(i => b.box(M.dark(), 1.05 - i * 0.05, 0.05, 0.26, 0, 1.27 - i * 0.075, -0.85 - i * 0.3, -0.35));
        b.box(M.dark(), 2.3, 0.05, 0.4, 0, 0.16, 2.42); b.box(M.black(), 1.7, 0.3, 0.1, 0, 0.55, -2.37);
        [-0.6, -0.3, 0, 0.3, 0.6].forEach(x => b.box(M.dark(), 0.05, 0.24, 0.45, x, 0.27, -2.3));
        wing(b, M.dark(), 1.12, 1.4, -2.15, 0.36, 0.5);
        b.cyl(M.chrome(), 0.15, 0.15, 0.24, 0, 0.62, -2.4, Math.PI / 2, 0, 0, 6); b.cyl(M.black(), 0.12, 0.12, 0.02, 0, 0.62, -2.525, Math.PI / 2, 0, 0, 6);
        return { wheels: [[1.03, 1.55, 0.47, 0.4], [1.0, -1.42, 0.54, 0.5]], style: 'five', flame: [[0, 0.62, -2.7]] };
    },
    12(b, paint, tail) {                                      // 포뮬러: 낮고 긴 코 + 흰 옆판 + 네온 휠
        const W = M.panel(), Y = M.yellow(), D = M.dark(), K = M.black(), C = M.ring();
        // 바닥판 + 파란 테두리
        b.center(D, [[0.3, 0.13, 1.35], [0.96, 0.13, 0.75], [1.0, 0.13, -0.9], [0.6, 0.13, -2.1], [0.3, 0.24, 1.3], [0.96, 0.24, 0.72], [1.0, 0.24, -0.88], [0.6, 0.3, -2.1]]);
        b.mirror(paint, [[0.86, 0.13, 0.95], [1.1, 0.13, 0.62], [1.1, 0.13, -0.86], [0.9, 0.13, -1.02], [1.07, 0.25, 0.58], [1.07, 0.25, -0.82], [0.9, 0.25, -0.98], [0.86, 0.25, 0.86]]);
        // 코: 흰 옆면 위에 파란 등줄기, 노란 문장
        b.add(W, loft([[3.0, 0.12, 0.27, 0.4, 0.9], [2.5, 0.21, 0.3, 0.54, 0.86], [1.9, 0.3, 0.32, 0.72, 0.84], [1.2, 0.42, 0.3, 0.9, 0.84], [0.7, 0.5, 0.28, 1.0, 0.86]], 5));
        b.center(paint, [[0.05, 0.425, 3.01], [0.08, 0.56, 2.55], [0.13, 0.74, 1.95], [0.21, 0.925, 1.2], [0.3, 1.03, 0.66], [0.04, 0.35, 2.9], [0.2, 0.8, 0.7]]);
        b.mirror(paint, [[0.13, 0.3, 2.98], [0.225, 0.33, 2.5], [0.31, 0.35, 1.9], [0.44, 0.34, 1.2], [0.52, 0.32, 0.7], [0.515, 0.56, 0.7], [0.435, 0.52, 1.2], [0.2, 0.3, 0.9]]);
        b.hull(Y, [[-0.09, 0.685, 2.14], [0.09, 0.685, 2.14], [0, 0.66, 2.24], [0, 0.72, 2.05], [-0.05, 0.6, 2.12], [0.05, 0.6, 2.12]]);
        // 몸통 · 조종석 · 어깨
        b.add(paint, loft([[0.78, 0.5, 0.28, 1.0, 0.88], [0.2, 0.54, 0.28, 1.0, 0.9], [-0.6, 0.5, 0.28, 1.02, 0.88], [-1.4, 0.32, 0.3, 0.9, 0.8], [-2.15, 0.17, 0.4, 0.68, 0.8]], 5));
        b.center(K, [[0.24, 1.035, 0.68], [0.36, 1.035, 0.3], [0.36, 1.045, -0.3], [0.24, 1.05, -0.42], [0.3, 0.8, 0]]);
        b.mirror(paint, [[0.34, 1.0, 0.74], [0.5, 0.94, 0.6], [0.54, 0.98, -0.1], [0.38, 1.12, 0.1], [0.36, 1.24, -0.42], [0.2, 1.36, -0.62], [0.14, 1.02, -1.6], [0.36, 0.86, -1.2], [0.36, 0.9, 0.1]]);
        b.mirror(W, [[0.4, 1.115, -0.02], [0.555, 0.985, -0.08], [0.5, 1.0, -0.62], [0.3, 1.27, -0.6], [0.24, 1.08, -1.35], [0.34, 0.95, -1.25], [0.34, 0.95, -0.3]]);
        // 머리 뒤 흡기구 + 상어 지느러미 + 노란 카메라
        b.add(paint, loft([[-0.46, 0.21, 0.95, 1.66, 0.72], [-0.8, 0.2, 0.95, 1.64, 0.66], [-1.4, 0.09, 0.85, 1.34, 0.7], [-2.05, 0.035, 0.68, 1.04, 0.8]], 4));
        b.add(K, loft([[-0.44, 0.13, 1.36, 1.6, 0.8], [-0.52, 0.13, 1.36, 1.6, 0.8]], 4, 1));
        b.box(D, 0.08, 0.1, 0.12, 0, 1.69, -0.62); b.box(Y, 0.52, 0.065, 0.17, 0, 1.76, -0.62);
        // 헤일로
        b.both(s => { b.bar(paint, 0.052, [s * 0.42, 1.2, -0.36], [s * 0.42, 1.17, 0.28]); b.bar(paint, 0.052, [s * 0.42, 1.17, 0.28], [0, 1.16, 0.78]); b.ball(paint, 0.053, s * 0.42, 1.17, 0.28); });
        b.bar(paint, 0.045, [0, 1.17, 0.77], [0, 0.96, 0.95]);
        // 옆구리: 흰 판 + 노란 물결 + 파란 아래판 + 체크 + 검은 흡기구
        b.mirror(W, [[0.46, 0.9, 0.84], [0.92, 0.84, 0.74], [0.98, 0.78, 0.6], [0.98, 0.28, 0.56], [0.98, 0.76, -0.45], [0.98, 0.28, -0.72], [0.5, 0.96, -0.1], [0.5, 0.84, -1.05], [0.6, 0.3, -1.2], [0.44, 0.3, 0.8], [0.86, 0.6, -0.95]]);
        b.mirror(K, [[0.55, 0.82, 0.862], [0.88, 0.78, 0.79], [0.9, 0.5, 0.735], [0.56, 0.44, 0.83], [0.6, 0.6, 0.6]]);
        b.mirror(paint, [[0.99, 0.27, 0.57], [0.99, 0.46, 0.57], [0.99, 0.6, -0.1], [0.99, 0.42, -0.62], [0.99, 0.27, -0.72], [0.9, 0.4, 0]]);
        b.mirror(Y, [[1.0, 0.7, 0.58], [1.0, 0.76, 0.2], [1.0, 0.7, -0.06], [1.0, 0.46, 0.57], [1.0, 0.56, 0.1], [0.9, 0.6, 0.2]]);
        b.both(s => { for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) b.box(j > 1 ? paint : W, 0.02, 0.085, 0.095, s * 0.994, 0.35 + j * 0.085, -0.14 - i * 0.095 + j * 0.03); });
        // 서스펜션 · 거울
        b.both(s => {
            [[1.75, 0.42, 0.62], [-1.6, 0.36, 0.6]].forEach(([z, y, y2]) => { b.bar(D, 0.035, [s * 0.22, y, z + 0.28], [s * 1.0, 0.48, z]); b.bar(D, 0.035, [s * 0.22, y, z - 0.28], [s * 1.0, 0.46, z]); b.bar(D, 0.035, [s * 0.22, y2, z - 0.2], [s * 1.0, 0.58, z]); b.bar(D, 0.035, [s * 0.22, y2, z + 0.2], [s * 1.0, 0.58, z]); });
            b.bar(D, 0.025, [s * 0.48, 0.98, 0.5], [s * 0.68, 1.06, 0.56]); b.ball(D, 0.1, s * 0.72, 1.08, 0.56, 1.2, 0.7, 0.6);
        });
        // 앞날개: 검은 판 + 파랑·흰색·노랑 플랩 + 빛나는 끝판
        b.center(D, [[1.36, 0.09, 2.9], [1.36, 0.14, 2.88], [1.34, 0.09, 2.36], [0.2, 0.09, 3.12], [0.2, 0.15, 3.1], [0.2, 0.12, 2.6]]);
        const flap = (m, x0, x1, dx = 0, up = 0) => b.mirror(m, [[x0, 0.2 + up, 2.94], [x1, 0.2 + up, 2.86], [x0 + dx, 0.4 + up, 2.52], [x1 + dx, 0.44 + up, 2.42], [x0, 0.16 + up, 2.9], [x1, 0.16 + up, 2.82], [x0 + dx, 0.36 + up, 2.5], [x1 + dx, 0.4 + up, 2.4]]);
        flap(paint, 0.16, 1.28); flap(W, 0.46, 0.66, 0.12, 0.012); flap(Y, 0.76, 0.92, 0.12, 0.016);
        b.mirror(paint, [[1.26, 0.1, 2.92], [1.36, 0.1, 2.9], [1.34, 0.6, 2.56], [1.27, 0.64, 2.38], [1.36, 0.1, 2.3], [1.3, 0.46, 2.28]]);
        b.both(s => { b.bar(C, 0.045, [s * 1.31, 0.2, 2.88], [s * 1.31, 0.6, 2.58]); b.box(D, 0.05, 0.24, 0.5, s * 0.72, 0.28, 1.05, 0, s * 0.35); });
        // 뒷날개: 파란 판 + 흰 줄 + 노란 끝판
        b.center(paint, [[1.04, 1.32, -2.08], [1.04, 1.38, -2.08], [1.04, 1.56, -2.62], [1.04, 1.5, -2.64]]);
        b.center(W, [[0.98, 1.445, -2.22], [0.98, 1.525, -2.46], [0.98, 1.4, -2.26], [0.98, 1.47, -2.48]]);
        b.center(D, [[1.02, 1.14, -2.16], [1.02, 1.18, -2.16], [1.02, 1.24, -2.42], [1.02, 1.2, -2.42]]);
        b.mirror(paint, [[1.04, 1.06, -2.1], [1.12, 1.06, -2.1], [1.12, 1.46, -1.96], [1.04, 1.46, -1.96], [1.12, 1.06, -2.5], [1.04, 1.06, -2.5], [1.12, 1.62, -2.74], [1.04, 1.62, -2.74]]);
        b.mirror(Y, [[1.03, 1.44, -1.95], [1.135, 1.44, -1.95], [1.135, 1.56, -1.95], [1.03, 1.56, -1.95], [1.135, 1.82, -2.82], [1.03, 1.82, -2.82], [1.135, 1.6, -2.76], [1.03, 1.6, -2.76]]);
        b.both(s => b.bar(D, 0.045, [s * 0.22, 0.7, -1.95], [s * 0.3, 1.36, -2.24]));
        // 뒤: 디퓨저 + 네모 후미등 + 파란 불빛
        b.center(D, [[0.5, 0.3, -2.1], [0.62, 0.2, -2.42], [0.5, 0.62, -2.2], [0.3, 0.76, -2.24], [0.62, 0.46, -2.3], [0.3, 0.3, -1.7]]);
        [-0.42, -0.14, 0.14, 0.42].forEach(x => b.box(K, 0.035, 0.2, 0.4, x, 0.2, -2.32));
        b.box(tail, 0.22, 0.22, 0.06, 0, 0.62, -2.3);
        b.both(s => b.box(C, 0.34, 0.045, 0.05, s * 0.42, 0.5, -2.31, 0, s * 0.2));
        b.seat = sit(0, 0.76, 0.06, 0.62);
        return { wheels: [[1.12, 1.75, 0.5, 0.46], [1.1, -1.6, 0.54, 0.6]], style: 'neon', flame: [[0, 0.4, -2.5]] };
    },
    13(b, paint, tail) {                                      // 블루스톰: 각진 판을 겹친 네온 카트
        const W = M.panel(), Y = M.yellow(), D = M.dark(), K = M.black(), C = M.cyan();
        // 바닥판 · 서스펜션
        b.center(D, [[0.62, 0.14, 2.2], [0.62, 0.32, 2.2], [0.98, 0.14, 0.7], [0.98, 0.4, 0.7], [0.98, 0.14, -0.8], [0.98, 0.45, -0.8], [0.74, 0.16, -2.25], [0.74, 0.5, -2.2]]);
        [[1.3, 0.48], [-1.4, 0.54]].forEach(([z, y]) => { b.cyl(D, 0.08, 0.08, 2.1, 0, y, z, 0, 0, Math.PI / 2); b.both(s => b.bar(D, 0.045, [s * 0.4, y + 0.22, z - 0.3], [s * 0.95, y + 0.05, z])); });
        // 앞: 뾰족한 파란 보닛 + 흰 옆판
        b.center(paint, [[0.13, 0.42, 2.46], [0.1, 0.32, 2.36], [0.3, 0.34, 1.7], [0.27, 0.8, 1.72], [0.44, 0.62, 1.6], [0.36, 1.1, 0.82], [0.58, 0.94, 0.78], [0.56, 0.5, 0.78]]);
        b.center(paint, [[0.36, 1.1, 0.84], [0.58, 0.94, 0.8], [0.34, 1.2, 0.66], [0.55, 1.02, 0.6], [0.52, 0.8, 0.6]]);
        b.mirror(W, [[0.2, 0.44, 2.34], [0.2, 0.34, 2.28], [0.4, 0.62, 1.95], [0.68, 0.76, 1.45], [0.44, 0.72, 1.5], [0.7, 0.52, 1.5], [0.76, 0.9, 0.95], [0.56, 0.98, 0.8], [0.78, 0.9, 0.72], [0.6, 0.6, 0.72]]);
        b.mirror(K, [[0.3, 0.2, 2.25], [0.36, 0.42, 2.1], [0.72, 0.24, 1.9], [0.72, 0.5, 1.75], [0.4, 0.2, 1.6], [0.6, 0.55, 1.6]]);
        // 앞 범퍼 날개
        b.mirror(paint, [[0.4, 0.2, 2.4], [0.46, 0.32, 2.34], [1.24, 0.18, 2.0], [1.16, 0.56, 1.9], [0.74, 0.56, 1.98], [0.7, 0.2, 1.86], [1.22, 0.18, 1.86], [1.14, 0.58, 1.85]]);
        b.mirror(W, [[0.26, 0.1, 2.56], [0.3, 0.17, 2.54], [1.34, 0.1, 2.1], [1.34, 0.2, 2.08], [0.4, 0.1, 2.2], [1.32, 0.1, 1.86], [1.32, 0.24, 1.86]]);
        b.mirror(W, [[1.3, 0.18, 2.09], [1.33, 0.18, 1.86], [1.24, 0.36, 2.02], [1.28, 0.42, 1.86], [1.2, 0.2, 1.9]]);
        b.mirror(Y, [[1.25, 0.32, 2.05], [1.3, 0.34, 1.86], [1.19, 0.64, 1.86], [1.1, 0.62, 1.9], [0.98, 0.5, 2.06], [1.05, 0.36, 2.12], [1.1, 0.5, 1.85]]);
        b.both(s => b.bar(C, 0.04, [s * 0.58, 0.3, 2.34], [s * 1.0, 0.42, 2.13]));
        b.mirror(C, [[0.4, 0.62, 2.06], [0.42, 0.56, 2.08], [0.7, 0.76, 1.62], [0.71, 0.66, 1.66], [0.5, 0.6, 1.9], [0.5, 0.72, 1.82]]);
        b.both(s => b.bar(C, 0.03, [s * 0.62, 0.36, 2.3], [s * 0.96, 0.48, 2.12]));
        // 체크 무늬 (보닛)
        [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]].forEach(([x, z]) => b.box(W, 0.1, 0.02, 0.1, x * 0.1, 0.972 - z * 0.033, 1.255 + z * 0.095, 0.322));
        // 조종석
        b.center(K, [[0.5, 0.42, 0.62], [0.5, 0.74, 0.6], [0.5, 0.42, -0.95], [0.5, 0.78, -0.95]]);
        b.mirror(W, [[0.52, 1.0, 0.72], [0.78, 0.9, 0.74], [0.5, 0.82, 0.02], [0.93, 0.76, 0], [0.62, 0.6, 0.6], [0.6, 0.6, 0], [0.86, 0.62, 0.3]]);
        b.mirror(W, [[0.5, 0.82, 0.04], [0.93, 0.76, 0.04], [0.5, 1.14, -1.05], [0.78, 1.04, -1.05], [0.98, 0.86, -0.72], [0.6, 0.6, 0], [0.62, 0.7, -1]]);
        b.center(D, [[0.34, 0.6, -0.42], [0.36, 0.7, -0.45], [0.36, 1.25, -0.92], [0.28, 1.36, -1.0], [0.34, 0.7, -0.9], [0.28, 1.3, -1.12]]);
        b.seat = sit(0, 0.9, -0.36, 0.8);
        // 옆 포드: 파랑 + 노란 줄 + 체크 + 네온
        b.mirror(paint, [[0.72, 0.2, 0.74], [0.8, 0.58, 0.72], [1.2, 0.2, 0.5], [1.18, 0.34, 0.42], [1.2, 0.2, -0.84], [1.14, 0.68, -0.8], [1.15, 0.58, -0.12], [0.72, 0.2, -0.86], [0.86, 0.84, -0.84], [0.84, 0.74, 0]]);
        b.mirror(Y, [[1.2, 0.36, 0.44], [1.19, 0.44, 0.44], [1.17, 0.6, -0.12], [1.17, 0.66, -0.1], [1.16, 0.7, -0.62], [1.15, 0.77, -0.6], [1.04, 0.42, 0.44], [1.0, 0.68, -0.1], [0.98, 0.8, -0.6]]);
        b.both(s => { for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) b.box(W, 0.02, 0.1, 0.12, s * (1.188 - j * 0.013), 0.36 + j * 0.1, -0.2 - i * 0.12 - j * 0.03, 0, 0, s * 0.12); });
        b.both(s => { b.box(C, 0.04, 0.06, 0.95, s * 1.2, 0.2, 0.02); b.box(D, 0.1, 0.09, 1.4, s * 1.16, 0.12, -0.05); });
        b.mirror(Y, [[1.12, 0.1, -0.5], [1.25, 0.1, -0.5], [1.26, 0.1, -0.87], [1.12, 0.1, -0.87], [1.22, 0.3, -0.72], [1.15, 0.32, -0.8]]);
        // 뒤: 엔진 덮개 · 흰 어깨판 · 꼬리
        b.center(paint, [[0.46, 1.14, -1.02], [0.36, 1.27, -1.12], [0.34, 1.24, -1.7], [0.52, 0.9, -2.1], [0.36, 1.12, -2.12], [0.5, 0.7, -1.0], [0.5, 0.7, -2.1]]);
        b.box(K, 0.62, 0.17, 0.08, 0, 1.0, -2.13); b.box(K, 0.5, 0.12, 0.3, 0, 1.24, -1.12);
        b.mirror(W, [[0.44, 1.16, -1.0], [0.79, 1.02, -1.0], [0.42, 1.14, -1.5], [0.76, 1.0, -1.7], [0.5, 1.02, -2.08], [0.98, 0.9, -2.02], [0.92, 0.98, -1.98], [0.7, 0.7, -1.2], [0.7, 0.74, -2.1]]);
        b.mirror(paint, [[0.98, 0.9, -2.0], [1.02, 0.82, -2.02], [0.5, 0.98, -2.14], [0.5, 0.84, -2.26], [0.92, 0.6, -2.12], [0.5, 0.62, -2.2]]);
        b.center(D, [[0.92, 0.68, -2.1], [0.6, 0.72, -2.3], [0.82, 0.3, -2.24], [0.6, 0.2, -2.3], [0.78, 0.2, -2.0]]);
        b.both(s => {
            b.hull(tail, [[0.42, 0.9, -2.24], [0.98, 0.9, -2.06], [0.98, 0.83, -2.08], [0.54, 0.8, -2.28], [0.44, 0.88, -2.31], [0.96, 0.88, -2.14], [0.94, 0.82, -2.15], [0.56, 0.79, -2.33]].map(p => [p[0] * s, p[1], p[2]]));
            b.bar(C, 0.04, [s * 0.56, 0.68, -2.31], [s * 0.82, 0.73, -2.2]);
            b.hull(D, [[0.8, 0.12, -2.0], [0.84, 0.12, -2.45], [0.8, 0.34, -2.2], [0.76, 0.12, -2.45], [0.76, 0.12, -2.0], [0.76, 0.34, -2.2]].map(p => [p[0] * s, p[1], p[2]]));
        });
        [-0.3, 0, 0.3].forEach(x => b.box(D, 0.04, 0.16, 0.5, x, 0.18, -2.22));
        b.cyl(M.chrome(), 0.23, 0.25, 0.12, 0, 0.46, -2.32, Math.PI / 2, 0, 0, 6); b.cyl(K, 0.19, 0.19, 0.03, 0, 0.46, -2.385, Math.PI / 2, 0, 0, 6);
        // 큰 뒷날개
        b.center(paint, [[1.14, 1.5, -1.95], [1.14, 1.56, -2.0], [1.14, 1.66, -2.5], [1.14, 1.6, -2.52], [0, 1.48, -1.86], [0, 1.55, -1.9], [0, 1.66, -2.42], [0, 1.6, -2.44]]);
        b.mirror(Y, [[1.12, 1.34, -1.72], [1.22, 1.34, -1.74], [1.12, 1.52, -1.86], [1.24, 1.54, -1.9], [1.12, 1.82, -2.72], [1.26, 1.82, -2.72], [1.12, 1.56, -2.5], [1.22, 1.54, -2.5]]);
        b.mirror(paint, [[0.56, 1.0, -1.72], [0.63, 1.0, -1.74], [0.58, 1.0, -2.02], [0.64, 1.55, -2.02], [0.7, 1.55, -2.04], [0.66, 1.58, -2.34]]);
        return { wheels: [[1.06, 1.3, 0.48, 0.44], [1.07, -1.42, 0.54, 0.54]], style: 'neon', flame: [[0, 0.46, -2.5]] };
    },
    14(b, paint, tail) {                                      // 블루스톰 GT: 네온 슈퍼카
        const w = 1.2, W = M.panel(), Y = M.yellow(), D = M.dark(), K = M.black(), C = M.cyan();
        closedCar(b, paint, {
            W: w, rF: 0.48, rR: 0.54, front: { z: 1.55 }, rear: { z: -1.45 }, mirror: [1.14, 1.12, 0.78], pow: 7, sill: 0.24,
            body: [[2.5, 0.8, 0.24, 0.42, 0.95], [2.35, 1.02, 0.18, 0.52, 0.93], [1.6, w, 0.17, 0.8, 0.84], [0.8, w - 0.04, 0.17, 0.86, 0.86], [-0.5, w - 0.02, 0.17, 0.98, 0.84], [-1.4, w, 0.19, 1.08, 0.8], [-2.1, 1.14, 0.34, 1.04, 0.86], [-2.3, 1.06, 0.42, 0.98, 0.9]],
            cab: [[1.45, 0.74, 0.7, 0.8, 0.9], [0.4, 0.9, 0.76, 1.32, 0.72], [-0.1, 0.9, 0.78, 1.42, 0.7], [-0.6, 0.88, 0.8, 1.38, 0.68], [-1.85, 0.7, 0.9, 1.08, 0.8]]
        });
        // 앞: 검은 그릴 + 흰 입술 + 노란 모서리 + 화살 전조등
        b.center(K, [[0.62, 0.18, 2.62], [0.36, 0.44, 2.6], [0.95, 0.2, 2.4], [0.6, 0.4, 2.4]]);
        b.mirror(W, [[0.34, 0.5, 2.6], [0.62, 0.32, 2.66], [0.8, 0.3, 2.6], [1.1, 0.36, 2.36], [1.13, 0.58, 2.24], [0.72, 0.6, 2.38], [0.36, 0.55, 2.48], [0.7, 0.3, 2.3]]);
        b.mirror(W, [[0.4, 0.1, 2.68], [0.4, 0.16, 2.66], [1.2, 0.1, 2.28], [1.24, 0.24, 2.12], [1.24, 0.1, 1.98], [0.5, 0.1, 2.3], [1.1, 0.26, 2.22]]);
        b.mirror(Y, [[0.86, 0.16, 2.53], [1.22, 0.17, 2.3], [1.26, 0.32, 2.08], [1.26, 0.17, 2.02], [1.05, 0.24, 2.36]]);
        b.mirror(K, [[0.5, 0.63, 2.3], [1.06, 0.78, 1.95], [1.08, 0.6, 2.08], [0.56, 0.58, 2.38], [0.85, 0.76, 2.04]]);
        b.both(s => { b.bar(C, 0.04, [s * 0.56, 0.63, 2.33], [s * 1.04, 0.74, 2.05]); b.bar(C, 0.028, [s * 1.02, 0.76, 2.03], [s * 0.84, 0.77, 2.07]); });
        // 보닛 가장자리 흰 줄 + 체크
        b.mirror(W, [[0.44, 0.63, 2.24], [0.54, 0.62, 2.24], [0.97, 0.88, 1.3], [0.76, 0.92, 1.3], [0.98, 0.94, 0.72], [0.84, 0.97, 0.72], [0.8, 0.7, 1.3], [0.9, 0.75, 0.8]]);
        [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]].forEach(([x, z]) => b.box(W, 0.1, 0.02, 0.1, x * 0.1, 0.775 - z * 0.026, 1.8 + z * 0.098, 0.26));
        // 옆: 흰 물결판, 검은 흡기구, 노란 줄, 네온
        b.mirror(W, [[1.2, 0.84, 0.92], [1.225, 0.6, 0.94], [1.23, 0.44, 0.7], [1.235, 0.56, 0.1], [1.235, 0.72, -0.62], [1.2, 0.9, -0.62], [1.1, 0.7, 0.2], [1.17, 0.86, 0.2]]);
        b.mirror(K, [[1.24, 0.8, -0.3], [1.24, 0.58, -0.5], [1.24, 0.56, -0.8], [1.24, 0.86, -0.8], [1.1, 0.7, -0.6]]);
        b.mirror(Y, [[1.245, 0.32, 0.3], [1.25, 0.4, -0.1], [1.25, 0.5, -0.72], [1.25, 0.34, -0.72], [1.25, 0.24, -0.4], [1.1, 0.34, -0.2]]);
        b.both(s => { b.box(C, 0.04, 0.045, 1.2, s * 1.22, 0.17, 0.05); });
        // 지붕 뒤 어깨의 흰 판
        b.mirror(W, [[0.72, 1.12, -0.75], [0.98, 1.02, -0.7], [0.62, 1.12, -1.6], [0.96, 1.09, -1.7], [0.7, 1.06, -2.15], [0.98, 1.04, -2.12], [0.8, 0.85, -1.4]]);
        // 뒤: 검은 범퍼 + 화살 후미등 + 육각 배기구 + 디퓨저
        b.center(D, [[1.05, 0.7, -2.28], [0.9, 0.86, -2.34], [0.98, 0.3, -2.4], [0.6, 0.2, -2.44], [0.98, 0.24, -2.05]]);
        b.mirror(tail, [[0.3, 0.86, -2.4], [0.36, 0.8, -2.42], [1.02, 0.94, -2.3], [1.04, 0.84, -2.32], [0.8, 0.79, -2.38], [0.5, 0.9, -2.36]]);
        b.mirror(paint, [[1.0, 0.8, -2.24], [1.16, 0.74, -2.1], [1.14, 0.44, -2.16], [1.0, 0.44, -2.36], [1.18, 0.5, -2.0]]);
        b.cyl(M.chrome(), 0.2, 0.22, 0.1, 0, 0.56, -2.42, Math.PI / 2, 0, 0, 6); b.cyl(K, 0.165, 0.165, 0.03, 0, 0.56, -2.475, Math.PI / 2, 0, 0, 6);
        [-0.75, -0.4, 0, 0.4, 0.75].forEach(x => b.box(K, 0.05, 0.22, 0.42, x, 0.22, -2.32));
        // 뒷날개: 파란 판 + 노란 끝
        b.center(paint, [[1.1, 1.36, -2.05], [1.1, 1.41, -2.08], [1.1, 1.5, -2.52], [1.1, 1.45, -2.54], [0, 1.34, -1.95], [0, 1.4, -1.98], [0, 1.5, -2.44], [0, 1.45, -2.46]]);
        b.mirror(Y, [[1.08, 1.34, -2.02], [1.2, 1.36, -2.06], [1.22, 1.62, -2.72], [1.1, 1.62, -2.72], [1.2, 1.46, -2.5], [1.08, 1.44, -2.5]]);
        b.both(s => b.bar(D, 0.05, [s * 0.75, 1.0, -2.0], [s * 0.82, 1.4, -2.24]));
        return { wheels: [[1.03, 1.55, 0.48, 0.4], [1.01, -1.45, 0.54, 0.5]], style: 'neon', flame: [[0, 0.56, -2.6]] };
    },
    15(b, paint, tail) {                                      // 비도: 보랏빛 불꽃을 두른 마검. 칼끝이 앞(+z), 넓은 면이 위
        const H = 0.78, k = 0.72, D = M.obsidian(), I = M.iron(), G = M.gem(), tint = paint.userData.tint, E = glowEdge(tint), FL = fireMat(tint);
        if (paint.userData.plain) { paint.emissive.set(tint); paint.emissiveIntensity = 0.45; }   // 칼날이 스스로 빛난다
        const two = pts => pts.flatMap(([x, y, z]) => [[x, y, z], [x, -y, z]]);
        const slab = (m, pts, s) => b.hull(m, two(pts).map(q => [q[0] * s, q[1], q[2]]));
        // 칼날(오른쪽 반): 바깥선 → 안쪽선 → 가운데 능선. 끝은 화살촉처럼 벌어지고 옆은 물결친다
        const outer = [[0, 3.35], [0.2, 2.9], [0.5, 2.12], [0.37, 2.02], [0.35, 1.7], [0.42, 1.2], [0.36, 0.95], [0.42, 0.5], [0.58, 0.18], [0.42, -0.1], [0.36, -0.6]];
        const inner = [[0, 2.5], [0.03, 2.4], [0.12, 2.05], [0.17, 1.9], [0.15, 1.65], [0.22, 1.2], [0.17, 0.95], [0.24, 0.5], [0.22, 0.2], [0.26, -0.1], [0.26, -0.6]];
        const line = (L, y) => L.map(([x, z]) => [x, y, z]), inset = outer.map(([x, z], i) => [x + (inner[i][0] - x) * 0.2, 0.024, z + (inner[i][1] - z) * 0.2]);
        b.both(s => {
            strip(b, E, line(outer, 0.006), inset, s);
            strip(b, paint, inset, line(inner, 0.07), s);
            strip(b, D, line(inner, 0.07), inner.map(([, z]) => [0, 0.1, z]), s);
            // 칼몸을 타고 오르는 뾰족한 비늘
            slab(I, [[0.03, 0.1, 1.5], [0.13, 0.09, 0.85], [0.2, 0.08, 0.6], [0.06, 0.12, 0.3]], s);
            slab(I, [[0.14, 0.09, 0.95], [0.3, 0.06, 0.35], [0.28, 0.1, 0.0], [0.1, 0.13, -0.1]], s);
            slab(D, [[0.05, 0.12, 0.6], [0.24, 0.12, 0.0], [0.3, 0.14, -0.4], [0.08, 0.17, -0.4]], s);
            // 어깨 가시
            slab(I, [[0.22, 0.12, -0.12], [0.44, 0.08, 0.02], [0.78, 0.01, 0.22], [0.56, 0.06, -0.3], [0.25, 0.13, -0.46]], s);
            slab(D, [[0.24, 0.15, -0.3], [0.52, 0.06, -0.42], [0.72, 0.02, -0.52], [0.3, 0.14, -0.66]], s);
        });
        // 코등이: 가운데 마름모 + 양팔. 한쪽은 큰 낫, 한쪽은 십자 가시 (사진처럼 비대칭)
        b.center(D, two([[0, 0.17, -0.1], [0.32, 0.16, -0.66], [0.2, 0.18, -1.0], [0, 0.14, -1.36]]));
        b.center(I, two([[0.3, 0.13, -0.72], [0.36, 0.1, -0.86], [0.24, 0.14, -1.06], [0.1, 0.17, -0.9]]));
        slab(D, [[0.2, 0.14, -0.74], [0.2, 0.14, -1.02], [0.8, 0.07, -0.8], [0.8, 0.07, -0.96]], -1);
        [[[0.86, 0.004, -0.3], [0.66, 0.08, -0.82], [0.92, 0.08, -0.8]], [[1.42, 0.004, -0.92], [0.82, 0.08, -0.74], [0.82, 0.08, -1.0]], [[0.96, 0.004, -1.5], [0.7, 0.08, -0.9], [0.96, 0.08, -0.92]]].forEach(q => slab(I, [...q, [0.8, 0.11, -0.88]], -1));
        slab(D, [[0.44, 0.1, -0.86], [0.56, 0.05, -1.28], [0.66, 0.08, -0.9]], -1);
        slab(D, [[0.2, 0.14, -0.74], [0.2, 0.14, -1.02], [1.08, 0.08, -0.62], [1.04, 0.08, -0.92]], 1);
        slab(I, [[0.62, 0.1, -0.78], [0.84, 0.05, -0.22], [0.9, 0.1, -0.76]], 1);
        slab(D, [[0.4, 0.1, -0.88], [0.5, 0.05, -1.24], [0.62, 0.08, -0.92]], 1);
        const hookOut = [[1.2, 0.004, 0.12], [1.46, 0.004, -0.22], [1.5, 0.004, -0.62], [1.38, 0.004, -1.08], [1.12, 0.004, -1.5], [0.72, 0.004, -1.92]], hookIn = [[1.2, 0.004, 0.12], [1.14, 0.07, -0.25], [1.02, 0.1, -0.62], [1.04, 0.1, -0.96], [0.94, 0.07, -1.4], [0.72, 0.004, -1.92]];
        const hookMid = hookOut.map((o, i) => o.map((v, q) => v + (hookIn[i][q] - v) * 0.42));
        strip(b, paint, hookOut, hookMid, 1); strip(b, I, hookMid, hookIn, 1);
        // 붉은 보석 (위아래)
        [1, -1].forEach(u => {
            const jewel = (z, w, l, y) => { b.hull(I, [[w * 1.4, y - 0.05, z], [-w * 1.4, y - 0.05, z], [0, y - 0.05, z + l * 1.3], [0, y - 0.05, z - l * 1.3], [w * 1.2, y, z], [-w * 1.2, y, z], [0, y, z + l * 1.15], [0, y, z - l * 1.15]].map(q => [q[0], q[1] * u, q[2]])); b.hull(G, [[w, y, z], [-w, y, z], [0, y, z + l], [0, y, z - l], [0, y + 0.08, z + l * 0.25], [0, y + 0.08, z - l * 0.25]].map(q => [q[0], q[1] * u, q[2]])); };
            jewel(-0.42, 0.15, 0.36, 0.2); jewel(-0.99, 0.085, 0.14, 0.2);
        });
        // 손잡이: 감은 가죽
        b.cyl(D, 0.105, 0.12, 1.3, 0, 0, -1.9, PI / 2, 0, 0, 10);
        for (let i = 0; i < 8; i++) b.cyl(I, 0.128, 0.128, 0.045, 0, 0, -1.4 - i * 0.145, PI / 2 + (i % 2 ? 0.28 : -0.28), 0, 0, 10);
        b.center(I, two([[0.14, 0.14, -1.24], [0.24, 0.06, -1.3], [0.13, 0.12, -1.42]]));
        // 칼자루 끝: 가시 왕관 속의 보석 (브레이크를 밟으면 밝아진다)
        b.center(I, two([[0.1, 0.12, -2.4], [0.24, 0.05, -2.38], [0.15, 0.13, -2.56]]));
        b.center(D, two([[0.1, 0.1, -2.5], [0.27, 0.05, -2.82], [0.1, 0.12, -2.95], [0, 0.03, -3.38]]));
        b.mirror(I, two([[0.18, 0.06, -2.66], [0.44, 0.005, -2.68], [0.26, 0.06, -2.88], [0.1, 0.1, -2.8]]));
        [1, -1].forEach(u => b.hull(tail, [[0.13, 0.1, -2.82], [-0.13, 0.1, -2.82], [0, 0.1, -2.6], [0, 0.1, -3.06], [0, 0.18, -2.82]].map(q => [q[0], q[1] * u, q[2]])));
        // 늘어진 사슬
        const chain = (a, z, sag, n) => { for (let i = 0; i <= n; i++) { const t = i / n, at = q => a[q] + (z[q] - a[q]) * t; b.add(I, new THREE.TorusGeometry(0.052, 0.018, 5, 8).scale(1.45, 1, 1), at(0), at(1) - Math.sin(t * PI) * sag, at(2), i % 2 ? PI / 2 : 0, PI / 2 + Math.atan2(a[0] - z[0], z[2] - a[2]), Math.cos(t * PI) * -0.8); } };
        chain([-0.7, -0.08, -0.9], [-0.06, -0.12, -2.4], 0.5, 18);
        chain([0.6, -0.08, -0.6], [0.72, -0.46, -1.1], 0.12, 7);
        // 불꽃: 칼날 옆에서 뒤로 말려 올라가는 혀
        b.both(s => {
            tongue(b, FL, [[0.34, 0, 2.3], [0.5, 0.05, 1.95], [0.46, 0.08, 1.6], [0.6, 0.12, 1.35], [0.52, 0.2, 1.1]], 0.2, s);
            tongue(b, FL, [[0.3, 0, 2.0], [0.62, 0.04, 1.75], [0.62, 0.1, 1.35], [0.85, 0.2, 1.05], [0.74, 0.26, 0.75]], 0.34, s);
            tongue(b, FL, [[0.36, 0, 1.25], [0.6, -0.04, 0.95], [0.6, 0.02, 0.55], [0.96, 0.08, 0.25], [1.12, 0.2, -0.15]], 0.4, s);
            tongue(b, FL, [[0.4, 0, 0.5], [0.75, 0.1, 0.2], [0.72, 0.22, -0.2], [0.98, 0.36, -0.55], [0.8, 0.44, -0.85]], 0.32, s);
            tongue(b, FL, [[0.25, -0.04, -0.3], [0.5, -0.16, -0.7], [0.42, -0.2, -1.2], [0.66, -0.16, -1.65], [0.6, -0.04, -2.05]], 0.28, s);
        });
        b.parts.forEach(list => list.forEach(g => g.scale(k, k, k).translate(0, H, 0)));
        b.seat = { ...sit(0, H + 0.075 + 0.5 * 0.92, 0.5, 0.92, 'ride'), ry: PI / 2 };   // 옆으로 서서 탄다
        return { bike: true, hover: true, wheels: [[0.3, 1.1, 0.4, 0.2], [0.3, -1.0, 0.4, 0.2]], style: 'neon', flame: [[0, H, -3.4 * k]], fire: 0x9a3bff };
    },
    16(b, paint, tail) {                                      // 오비트 링: 떠다니는 타원 고리 + 비스듬히 두른 빛의 궤도. 고리 안쪽 좌석에 앉는다
        const CY = 1.8, A = 0.81, B = 1.08, W = M.panel(), D = M.dark(), K = M.black(), tint = paint.userData.tint, E = glowEdge(tint), G = new THREE.MeshBasicMaterial({ color: tint });
        if (paint.userData.plain) { paint.emissive.set(tint); paint.emissiveIntensity = 0.5; }   // 수정이 스스로 빛난다
        tail.color.set(tint); tail.emissive.set(tint);
        // 고리를 따라 휘는 조각. a: 꼭대기에서 잰 각도(도), n: 고리 중심선에서 바깥쪽, z: 앞뒤 반폭, tip: 끝이 뾰족해지는 정도
        const at = (deg, n) => { const a = deg * PI / 180, x = Math.sin(a), y = Math.cos(a), nx = x / A, ny = y / B, l = Math.hypot(nx, ny); return [A * x + nx / l * n, CY + B * y + ny / l * n]; };
        const arc = (m, a0, a1, n0, n1, z, tip = 0, low = 0.03) => {
            const rows = [], seg = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 4)), mid = (n0 + n1) / 2, flip = a1 < a0;
            for (let i = 0; i <= seg; i++) {
                const t = i / seg, q = tip ? low + (1 - low) * Math.sin(Math.min(1, Math.min(t, 1 - t) / tip) * PI / 2) : 1, a = a0 + (a1 - a0) * t;
                const lo = mid + (n0 - mid) * q, hi = mid + (n1 - mid) * q, zz = z * (0.4 + 0.6 * q) * (0.78 + 0.22 * Math.abs(Math.sin(a * PI / 180))), c = Math.min(0.05, (hi - lo) * 0.42, zz * 0.4), lead = low > 0.1 ? (t < 0.5 ? -1 : 1) * 3 * Math.sign(a1 - a0) * Math.max(0, 1 - Math.min(t, 1 - t) / tip) : 0;
                rows.push([[lo, -zz + c], [lo, zz - c], [lo + c, zz], [hi - c, zz], [hi, zz - c], [hi, -zz + c], [hi - c, -zz], [lo + c, -zz]].map(([n, d]) => [...at(a + lead * (n - mid) / (n1 - mid), n), d]));   // 바깥쪽이 조금 더 길게 덮인다
            }
            const put = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); b.add(m, g); };
            for (let k = 0; k < 8; k++) {                         // 면마다 따로 만들어 모서리는 또렷하고 휘는 방향은 매끈하다
                const pos = [], idx = [], l = (k + 1) % 8;
                rows.forEach(w => pos.push(...w[k], ...w[l]));
                for (let i = 0; i < seg; i++) { const p = i * 2; idx.push(...(flip ? [p, p + 1, p + 3, p, p + 3, p + 2] : [p, p + 3, p + 1, p, p + 2, p + 3])); }
                put(pos, idx);
            }
            [[rows[0], flip], [rows[seg], !flip]].forEach(([w, f]) => { const idx = []; for (let k = 1; k < 7; k++) idx.push(0, f ? k : k + 1, f ? k + 1 : k); put(w.flat(), idx); });
        };
        const gem = (m, x, y, z, w, up, down, d) => b.hull(m, [[x - w, y, z], [x + w, y, z], [x, y + up, z], [x, y - down, z], [x, y, z + d], [x, y, z - d]]);
        arc(D, 0, 360, -0.1, 0.07, 0.19);
        b.both(s => {
            const P = (m, a0, a1, ...r) => arc(m, s * a0, s * a1, ...r);
            // 흰 갑옷판 (사이로 검은 뼈대가 보인다)
            P(W, 13, 50, 0.0, 0.16, 0.25, 0.16, 0.5); P(W, 45, 82, 0.03, 0.19, 0.27, 0.16, 0.55);
            P(W, 98, 137, 0.03, 0.19, 0.27, 0.16, 0.55); P(W, 132, 164, 0.0, 0.15, 0.25, 0.16, 0.4);
            P(paint, 52, 74, 0.17, 0.215, 0.11, 0.3); P(paint, 106, 128, 0.17, 0.215, 0.11, 0.3);
            // 안쪽 빛띠
            P(E, 20, 72, -0.135, -0.085, 0.12, 0.1); P(paint, 18, 75, -0.12, -0.06, 0.185, 0.1);
            P(E, 100, 128, -0.135, -0.085, 0.1, 0.15);
            // 바깥으로 뻗은 깃
            P(W, 136, 160, 0.2, 0.28, 0.1, 0.5); P(paint, 142, 156, 0.31, 0.36, 0.06, 0.5); P(W, 22, 46, 0.19, 0.25, 0.09, 0.5);
            // 옆 추진기: 흰 하우징 + 빛나는 동심원 + 수정
            b.hull(W, [[0.72, 0.34, 0.2], [0.72, 0.34, -0.2], [0.72, -0.34, 0.2], [0.72, -0.34, -0.2], [0.98, 0.29, 0.13], [0.98, 0.29, -0.13], [0.98, -0.29, 0.13], [0.98, -0.29, -0.13], [0.74, 0.12, 0.36], [0.74, -0.12, 0.36], [0.74, 0.12, -0.36], [0.74, -0.12, -0.36], [0.98, 0.12, 0.29], [0.98, -0.12, 0.29], [0.98, 0.12, -0.29], [0.98, -0.12, -0.29]].map(p => [p[0] * s, p[1] + CY, p[2]]));
            b.cyl(D, 0.25, 0.25, 0.08, s * 0.98, CY, 0, 0, 0, PI / 2, 28); b.add(paint, new THREE.TorusGeometry(0.225, 0.04, 8, 32), s * 1.02, CY, 0, 0, PI / 2, 0); b.add(E, new THREE.TorusGeometry(0.15, 0.022, 8, 28), s * 1.025, CY, 0, 0, PI / 2, 0);
            b.cyl(D, 0.055, 0.075, 0.16, s * 1.08, CY, 0, 0, 0, PI / 2, 10);
            b.hull(paint, [[1.13, 0.31, 0], [1.13, -0.31, 0], [1.33, 0, 0], [1.08, 0, 0], [1.17, 0, 0.075], [1.17, 0, -0.075]].map(p => [p[0] * s, p[1] + CY, p[2]]));
            b.hull(E, [[1.16, 0.16, 0], [1.16, -0.16, 0], [1.25, 0, 0], [1.12, 0, 0], [1.175, 0, 0.09], [1.175, 0, -0.09]].map(p => [p[0] * s, p[1] + CY, p[2]]));
            // 떠다니는 수정 조각
            [[1.12, -0.62, 0.05, 0.6, 0.2], [0.98, 0.72, -0.05, -0.5, 0.2]].forEach(([x, y, z, r, h]) => b.add(paint, new THREE.OctahedronGeometry(1), s * x, CY + y, z, 0, 0, -s * r, 0.055, h, 0.05));
            // 조종간: 고리에서 뻗어 나와 손에 잡힌다
            b.bar(D, 0.035, [s * 0.7, CY - 0.5, 0.1], [s * 0.35, CY - 0.6, 0.38]); b.bar(K, 0.04, [s * 0.35, CY - 0.66, 0.38], [s * 0.35, CY - 0.5, 0.4]); b.ball(E, 0.045, s * 0.35, CY - 0.47, 0.403);
        });
        // 꼭대기 별 수정
        const T = CY + B + 0.1;
        gem(paint, 0, T, 0, 0.17, 0.56, 0.36, 0.19); gem(paint, 0, T + 0.02, 0, 0.32, 0.13, 0.15, 0.15);
        gem(E, 0, T - 0.02, 0.13, 0.1, 0.2, 0.22, 0.13); gem(W, 0, T - 0.08, -0.17, 0.13, 0.12, 0.18, 0.1);
        // 아래: 앞은 수정, 뒤는 흰 테를 두른 둥근 핵
        const L = CY - B - 0.02;
        b.center(D, [[0.24, L + 0.16, 0.2], [0.24, L + 0.16, -0.24], [0.1, L - 0.2, 0.14], [0.1, L - 0.2, -0.16], [0.3, L, 0.1], [0.3, L, -0.14]]);
        gem(paint, 0, L - 0.12, 0, 0.12, 0.1, 0.42, 0.12); gem(paint, 0, L + 0.03, 0.17, 0.13, 0.24, 0.24, 0.12); gem(E, 0, L + 0.04, 0.24, 0.07, 0.14, 0.13, 0.08);
        b.center(W, [[0.17, L + 0.34, -0.12], [0.17, L + 0.34, -0.26], [0.3, L + 0.17, -0.12], [0.28, L + 0.17, -0.28], [0.13, L + 0.21, -0.32], [0.33, L + 0.06, -0.14]]);
        b.cyl(K, 0.19, 0.2, 0.1, 0, L + 0.03, -0.27, PI / 2, 0, 0, 24); b.add(G, new THREE.TorusGeometry(0.135, 0.028, 8, 28), 0, L + 0.03, -0.325); b.cyl(tail, 0.095, 0.095, 0.05, 0, L + 0.03, -0.315, PI / 2, 0, 0, 20);
        // 좌석
        const S = CY - B + 0.23;
        b.center(D, [[0.13, S - 0.05, 0.3], [0.2, S - 0.05, -0.12], [0.13, S - 0.3, 0.12], [0.18, S - 0.3, -0.12]]);
        b.add(W, loft([[0.44, 0.26, S - 0.08, S + 0.03, 0.96], [0.38, 0.35, S - 0.12, S + 0.06, 0.96], [0.12, 0.4, S - 0.13, S + 0.06, 0.96], [-0.14, 0.35, S - 0.1, S + 0.06, 0.96], [-0.2, 0.26, S - 0.06, S + 0.03, 0.96]], 4));
        b.add(D, loft([[0.36, 0.24, S + 0.03, S + 0.09, 0.9], [0.12, 0.31, S + 0.03, S + 0.115, 0.9], [-0.1, 0.27, S + 0.03, S + 0.09, 0.9]], 4)); b.box(E, 0.34, 0.03, 0.02, 0, S - 0.02, 0.44);
        b.center(W, [[0.2, S + 0.04, -0.13], [0.2, S + 0.04, -0.22], [0.25, S + 0.24, -0.17], [0.25, S + 0.24, -0.25], [0.14, S + 0.34, -0.19], [0.14, S + 0.34, -0.26]]); b.center(paint, [[0.13, S + 0.12, -0.12], [0.15, S + 0.23, -0.14], [0.08, S + 0.29, -0.165], [0.13, S + 0.12, -0.2], [0.08, S + 0.29, -0.2]]);
        // 빛의 궤도: 비스듬한 타원 띠. 굵기가 변하고 빛이 한 바퀴씩 돈다
        const orbit = orbitMats(tint), band = (m, w, h) => {
            const pos = [], n = 96, q = a => { const v = w * (0.32 + 0.68 * Math.pow(0.5 + 0.5 * Math.cos(a - 0.35), 0.8)), c = Math.cos(a), s = Math.sin(a); return [[(1.44 + v) * s, 0, (1.06 + v) * c], [1.44 * s, h * v / w, 1.06 * c], [(1.44 - v) * s, 0, (1.06 - v) * c], [1.44 * s, -h * v / w, 1.06 * c]]; };
            for (let i = 0; i < n; i++) { const a = q(i / n * PI * 2), c = q((i + 1) / n * PI * 2); for (let k = 0; k < 4; k++) { const l = (k + 1) % 4; pos.push(...a[k], ...a[l], ...c[k], ...c[k], ...a[l], ...c[l]); } }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
            b.add(m, g, 0, CY + 0.12, 0, 0.27, 0, 0.27);
        };
        band(orbit.core, 0.075, 0.03); band(orbit.halo, 0.15, 0.075);
        b.seat = sit(0, S + 0.115 + 0.1, 0.1, 0.74, 'perch');
        return { bike: true, hover: true, wheels: [[0.5, 0.4, 0.4, 0.2], [0.5, -0.4, 0.4, 0.2]], style: 'neon', flame: [[0, L + 0.03, -0.36]], fire: tint, shadow: [3.3, 2.8] };
    },
    17: (b, paint, tail) => buildManta(b, paint, tail, { std, mat, sit }),              // MANTA RACER: 모델은 manta.js
    18: (b, paint, tail) => buildThunder(b, paint, tail, { std, mat, sit })            // THUNDER BIKE: 모델은 thunder.js
};
/* 오비트 링의 궤도: 밝은 심 + 은은한 겉빛. 차 둘레를 도는 빛 덩어리는 각도로 계산한다 */
function orbitMats(tint) {
    const time = { value: 0 }, base = new THREE.Color(tint);
    const make = (o, k) => {
        const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...o });
        m.onBeforeCompile = s => {
            s.uniforms.uSpin = time;
            s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAround = position.xz;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAround;\nuniform float uSpin;')
                .replace('#include <opaque_fragment>', `float pulse = pow(0.5 + 0.5 * cos(atan(vAround.x / 1.44, vAround.y / 1.06) - uSpin), 6.0);\noutgoingLight += vec3(pulse * ${k});\n#include <opaque_fragment>`);
        };
        m.customProgramCacheKey = () => 'orbit' + k;
        m.onBeforeRender = () => { time.value = performance.now() / 1000 * 2.4 % (PI * 2); };
        return m;
    };
    return { core: make({ color: base.clone().lerp(new THREE.Color(0xffffff), 0.35) }, '0.55'), halo: make({ color: base, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }, '0.25') };
}

function glowTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d', { willReadFrequently: true }), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(0.6, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
}

/* 골드·실버 도색: 주변이 비치는 금속 + 차체를 따라 천천히 흐르는 빛줄기 */
const METALS = {
    [GOLD]: { m: { color: 0xffb52e, metalness: 0.88, roughness: 0.2, envMapIntensity: 1.7, emissive: 0x5a3500, emissiveIntensity: 0.35 }, light: [0.42, 0.36, 0.21] },
    [SILVER]: { m: { color: 0xeaeef6, metalness: 0.82, roughness: 0.16, envMapIntensity: 2.5, emissive: 0x59606e, emissiveIntensity: 0.4 }, light: [0.42, 0.45, 0.5] }
};
function metalPaint({ m: look, light }) {
    const time = { value: 0 };
    const m = new THREE.MeshPhysicalMaterial({ ...look, clearcoat: 1, clearcoatRoughness: 0.03, envMap });
    m.onBeforeCompile = s => {
        s.uniforms.uShine = time; s.uniforms.uLight = { value: new THREE.Color(...light) };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vShine;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = position.z + position.y * 0.7 + position.x * 0.35;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShine;\nuniform float uShine;\nuniform vec3 uLight;')
            .replace('#include <opaque_fragment>', 'float band = fract(vShine * 0.09 - uShine * 0.28);\noutgoingLight += uLight * (smoothstep(0.44, 0.5, band) - smoothstep(0.5, 0.56, band));\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'metal';
    m.onBeforeRender = () => { time.value = performance.now() / 1000; };
    return m;
}

/* 그라데이션 도색: 차 앞(+z)에서 뒤로 색이 차례로 이어진다 */
function gradientPaint(colors) {
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMap, envMapIntensity: 0.9 });
    const n = colors.length, stops = colors.map(c => new THREE.Color(c));
    m.onBeforeCompile = s => {
        s.uniforms.uStops = { value: stops };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLong = position.z;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vLong;\nuniform vec3 uStops[${n}];`)
            .replace('#include <color_fragment>', `#include <color_fragment>
float along = clamp((2.1 - vLong) / 4.2, 0.0, 1.0) * ${(n - 1).toFixed(1)};
vec3 tone = uStops[0];
${Array.from({ length: n - 1 }, (_, i) => `tone = mix(tone, uStops[${i + 1}], smoothstep(0.12, 0.88, along - ${i.toFixed(1)}));`).join('\n')}
diffuseColor.rgb = tone;`);
    };
    m.customProgramCacheKey = () => 'gradient' + n;
    return m;
}

/* 차 한 대. color: 숫자 또는 그라데이션 색 배열. userData: chassis(기울어지는 차체) · wheels · front · flames · brake(재질) · shadow · update() */
export function buildCar(id, color, char = 1) {
    const root = new THREE.Group(), body = new THREE.Group(), chassis = new THREE.Group(), K = CAR_SCALE;
    root.rotation.order = 'YXZ';
    body.scale.setScalar(K);
    root.add(body);
    body.add(chassis);
    const paint = Array.isArray(color) ? gradientPaint(color) : METALS[color] ? metalPaint(METALS[color]) : new THREE.MeshPhysicalMaterial({ color, metalness: 0.25, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMap, envMapIntensity: 0.9 });
    const tail = new THREE.MeshStandardMaterial({ color: 0xc1121f, emissive: 0xff1a2e, emissiveIntensity: 0.9, roughness: 0.3 });
    paint.userData.tint = Array.isArray(color) ? color[0] : color;
    paint.userData.plain = !Array.isArray(color) && !METALS[color];
    const b = new Builder();
    const info = (MODELS[id] || MODELS[1])(b, paint, tail);
    if (b.seat && b.seat.pose === 'sit') {                    // 두 손이 잡는 자리에 핸들을 단다
        const { x, y, z, s } = b.seat, at = (u, v, w) => [x + u * s, y + v * s, z + w * s];
        b.add(M.dark(), new THREE.TorusGeometry(0.2 * s, 0.03 * s, 8, 24), ...at(0, 0.2, 0.53), -0.5); b.ball(M.dark(), 0.055 * s, ...at(0, 0.19, 0.55));
        b.bar(M.dark(), 0.02 * s, at(-0.2, 0.2, 0.53), at(0.2, 0.2, 0.53)); b.bar(M.dark(), 0.03 * s, at(0, 0.19, 0.55), at(0, 0, 0.9));
    }
    b.build(chassis);
    let rider = null;
    if (b.seat) {
        const p = rider = buildCharacter(char, b.seat.pose);
        p.position.set(b.seat.x, b.seat.y, b.seat.z);
        p.rotation.y = b.seat.ry || 0;
        p.scale.setScalar(b.seat.s);
        chassis.add(p);
    }
    const rig = info.rig ? info.rig(chassis, rider) : null;   // 스스로 움직이는 부품이 있는 차

    const wheels = [], front = [];
    if (!info.hover) info.wheels.forEach(([x, z, r, w], i) => (x ? [x, -x] : [0]).forEach(px => {
        const wh = makeWheel(r, w, info.style);
        wh.position.set(px, r, z);
        (info.bike ? chassis : body).add(wh);
        wheels.push(wh);
        if (i === 0) front.push(wh);
    }));
    const flames = info.flame.map(([x, y, z]) => {
        const g = new THREE.Group();
        [[0.26, 2.0, info.fire || 0x4db8ff, 0.75], [0.15, 1.25, 0xffffff, 0.95]].forEach(([r, l, col, op]) => {
            const f = new THREE.Mesh(new THREE.ConeGeometry(r, l, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
            g.add(f);
        });
        g.position.set(x, y, z + 0.1);
        g.visible = false;
        chassis.add(g);
        return g;
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(...(info.shadow || [info.bike ? 2 : 3.4, info.hover ? 4.8 : 6])), new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    shadow.renderOrder = 1;
    body.add(shadow);

    const rearZ = info.wheels[1][1] * K, rearX = (info.wheels[1][0] || 0.05) * K;
    root.userData = {
        id, chassis, wheels, front, flames, shadow, tail, bike: !!info.bike, hover: !!info.hover, bank: !!info.bank, trail: info.fire ? [16, 8, 0].map(k => (info.fire >> k & 255) / 255) : null, rear: [[rearX, rearZ], [-rearX, rearZ]], flameAt: info.flame.map(f => f.map(v => v * K)), scale: K,
        roll: 0, pitch: 0, steer: 0,
        /* 매 프레임: 바퀴 회전·조향, 서스펜션 기울기, 브레이크등, 불꽃 */
        animate(dt, o) {
            const u = root.userData, e = Math.min(1, dt * 10);
            wheels.forEach(w => { w.userData.spin.rotation.x += o.speed * dt / (w.userData.r * K) * (o.locked && !front.includes(w) ? 0.25 : 0.8); });
            u.steer += (o.steer - u.steer) * e;
            front.forEach(w => { w.rotation.y = u.steer; });
            u.roll += (o.roll - u.roll) * e; u.pitch += (o.pitch - u.pitch) * e;
            chassis.rotation.z = u.roll; chassis.rotation.x = u.pitch;
            if (info.hover) { u.time = (u.time || Math.random() * 9) + dt; chassis.position.y = Math.sin(u.time * 2.6) * 0.09; }   // 떠서 천천히 오르내린다
            tail.emissiveIntensity = o.brake ? 3.2 : 0.8;
            flames.forEach(f => { f.visible = !!o.boost; if (o.boost) { const s = (0.85 + Math.random() * 0.4); f.scale.set(s, s, s); } });
            if (rig) rig(dt, o, u);
        }
    };
    return root;
}
