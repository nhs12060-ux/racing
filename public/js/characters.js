// 캐릭터 7명: 스피드 · 루미 · 제로 + 카이 · 미유(characters-extra.js) + 유키 · 카르마(characters-duo.js). 머리(반지름 0.5)가 큰 SD 비율, 앞쪽은 +z
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawExtraFace, extraParts } from './characters-extra.js';
import { drawDuoFace, duoParts } from './characters-duo.js';

/* bonus: 차 능력치에 곱하는 작은 보정 */
export const CHARS = {
    1: { name: '스피드', role: '밸런스', trait: '안정적인 성능', effect: '최고속도·접지력 +1%, 가속 +2%', tone: '블루', color: 0x1c4fe0, bonus: { top: 1.01, acc: 1.02, grip: 1.01 } },
    2: { name: '루미', role: '스피드', trait: '빠른 가속', effect: '가속 +6%, 부스터 가속 +4%', tone: '핑크', color: 0xf0569c, bonus: { acc: 1.06, boostAcc: 1.04 } },
    3: { name: '제로', role: '드리프트', trait: '높은 코너링', effect: '접지력·조향 +3%, 드리프트 게이지 +5%', tone: '퍼플', color: 0x7c3aed, bonus: { grip: 1.03, turn: 1.03, gauge: 1.05 } },
    4: { name: '카이', role: '최고속도', trait: '직선에서 강함', effect: '최고속도 +2%, 부스터 속도 +1%', tone: '네이비', color: 0x1f2f8c, bonus: { top: 1.02, boostTop: 1.01 } },
    5: { name: '미유', role: '부스터', trait: '오래가는 부스터', effect: '부스터 시간 +5%, 게이지 +3%, 가속 +2%', tone: '라이트 핑크', color: 0xf08fd8, bonus: { boostS: 1.05, gauge: 1.03, acc: 1.02 } },
    6: { name: '유키', role: '핸들링', trait: '고양이 같은 몸놀림', effect: '조향 +4%, 가속 +3%', tone: '스노 블루', color: 0x5aa9ff, bonus: { turn: 1.04, acc: 1.03 } },
    7: { name: '카르마', role: '파워', trait: '몸싸움에 강함', effect: '무게 +8%, 최고속도 +1%, 부스터 속도 +1%', tone: '블랙 레드', color: 0xb3122f, bonus: { weight: 1.08, top: 1.01, boostTop: 1.01 } }
};
export const CHAR_IDS = [1, 2, 3, 4, 5, 6, 7];

const SKIN = 0xffd8bf, WHITE = 0xf3f4fb, BLACK = 0x17181f, PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = v => Math.max(0, Math.min(1, v));
const ss = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
/* [[x,y],…] 꺾은선을 부드럽게 잇는 함수 */
const curve = pts => v => {
    let i = 0;
    while (i < pts.length - 2 && v > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    return mix(y0, y1, ss(x0, x1, v));
};
/* 머리 둘레 좌표. p: 정면에서 옆으로 잰 각도, t: 정수리에서 아래로 잰 각도 */
const onHead = (r, p, t) => V(Math.sin(p) * Math.sin(t) * r, Math.cos(t) * r, Math.cos(p) * Math.sin(t) * r);

/* 몸통 단면: 높이별 반지름 (앞뒤로 조금 납작) */
const torsoR = curve([[0, 0.262], [0.07, 0.288], [0.16, 0.276], [0.3, 0.246], [0.4, 0.2], [0.47, 0.13]]);
const onTorso = (p, y, off = 0) => { const r = torsoR(y) + off; return V(Math.sin(p) * r, y, Math.cos(p) * r * 0.84); };

/* 손등이 향하는 쪽: 팔을 앞이나 옆으로 뻗으면 위, 아래로 내리면 몸 바깥쪽(손바닥이 몸을 향한다) */
const backOfHand = (d, s) => V(0, 1, 0).lerp(V(s, 0, 0.25), ss(0.5, 0.85, Math.abs(d.y))).normalize();

/* 추가 캐릭터 모델. kit(id) 가 있는 번호는 characters-extra.js / characters-duo.js 가 그린다 */
const X = extraParts({ V, mix, ss, curve, backOfHand, onHead, onTorso, SKIN, WHITE, BLACK });
const D = duoParts({ V, mix, ss, backOfHand, onHead, onTorso, SKIN, tools: X.tools });
const kit = id => (X.wear[id] ? X : D.wear[id] ? D : null);

/* 색·광택을 꼭짓점에 칠해 한 덩어리로 합친다 (캐릭터 하나 = 드로우콜 2번) */
class Clay {
    constructor() { this.list = []; this.m = new THREE.Matrix4(); this.rough = 0.6; this.glow = 0; }
    fx(rough = 0.6, glow = 0) { this.rough = rough; this.glow = glow; return this; }
    push(color, geo) {
        const g = geo.index ? geo.toNonIndexed() : geo;
        if (g !== geo) geo.dispose();
        Object.keys(g.attributes).forEach(k => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
        g.applyMatrix4(this.m);
        const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3), f = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; f[i * 2] = this.rough; f[i * 2 + 1] = this.glow; }
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        g.setAttribute('fx', new THREE.BufferAttribute(f, 2));
        this.list.push(g);
        return this;
    }
    add(color, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        geo.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)));
        return this.push(color, geo);
    }
    ball(c, r, x, y, z, sx, sy, sz, rx, rz) { return this.add(c, new THREE.SphereGeometry(r, r < 0.06 ? 8 : 16, r < 0.06 ? 6 : 12), x, y, z, rx, 0, rz, sx, sy, sz); }
    box(c, w, h, l, x, y, z, rx, ry, rz) { return this.add(c, new THREE.BoxGeometry(w, h, l), x, y, z, rx, ry, rz); }
    disc(c, r, h, x, y, z, seg = 28) { return this.add(c, new THREE.CylinderGeometry(r, r, h, seg), x, y, z, 0, 0, PI / 2); }
    /* 두 점을 잇는 둥근 막대 */
    limb(c, a, b, r0, r1 = r0, cap = true) {
        const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), r0 < 0.06 ? 8 : 18, 1, true);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
        const m = a.clone().add(b).multiplyScalar(0.5);
        this.add(c, g, m.x, m.y, m.z);
        this.ball(c, r1, b.x, b.y, b.z);
        return cap ? this.ball(c, r0, a.x, a.y, a.z) : this;
    }
    /* fn(u,v) 곡면. 옷 무늬·헬멧·고글처럼 휘어진 판 */
    surf(c, fn, nu = 24, nv = 10) {
        const pos = [], idx = [];
        for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); }
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
        const w = mergeVertices(g, 1e-4);                                 // 한 바퀴 도는 면의 이음새를 붙인다
        w.computeVertexNormals(); g.dispose();
        return this.push(c, w);
    }
    /* 머리 위의 띠: p0→p1 사이, 위·아래 경계는 함수 */
    band(c, r, p0, p1, top, bot, nu = 24, nv = 6) {
        const T = typeof top === 'function' ? top : () => top, B = typeof bot === 'function' ? bot : () => bot, R = typeof r === 'function' ? r : () => r;
        return this.surf(c, (u, v) => { const p = mix(p0, p1, u), t = mix(T(p), B(p), v); return onHead(R(p, t), p, t); }, nu, nv);
    }
    /* 몸통 위의 띠 */
    patch(c, off, p0, p1, y0, y1, nu = 12, nv = 6) {
        const A = typeof y0 === 'function' ? y0 : () => y0, B = typeof y1 === 'function' ? y1 : () => y1;
        return this.surf(c, (u, v) => { const p = mix(p0, p1, u); return onTorso(p, mix(B(p), A(p), v), off); }, nu, nv);
    }
    tube(c, pts, r, closed = false, seg = 48) { return this.push(c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, 8, closed)); }
    /* 끝이 가늘어지는 머리카락 한 가닥. flat: 두께 비율 */
    lock(c, pts, radii, flat = 0.6, nu = 12, fix = null) {
        const cv = new THREE.CatmullRomCurve3(pts), C = V(0, 0, 0), RR = curve(radii.map((r, i) => [i / (radii.length - 1), r]));
        const P = [], N = [], S = [];
        for (let i = 0; i <= nu; i++) {
            const p = cv.getPoint(i / nu), t = cv.getTangent(i / nu), out = p.clone().sub(C).normalize();
            const side = fix || new THREE.Vector3().crossVectors(t, out).normalize();
            P.push(p); S.push(side); N.push(new THREE.Vector3().crossVectors(side, t).normalize());
        }
        return this.surf(c, (u, v) => {
            const i = Math.round(u * nu), a = v * PI * 2, r = RR(u);
            return P[i].clone().addScaledVector(S[i], Math.cos(a) * r).addScaledVector(N[i], Math.sin(a) * r * flat);
        }, nu, 10);
    }
    pair(fn) { fn(1); fn(-1); return this; }
}

/* ───────── 얼굴 (캔버스에 그려 머리 앞면에 입힌다) ───────── */
function faceTexture(id) {
    const W = 512, H = 360, c = document.createElement('canvas');
    c.width = W * 2; c.height = H * 2;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.scale(2, 2);
    const done = () => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    if (kit(id)) { (X.wear[id] ? drawExtraFace : drawDuoFace)(g, id); return done(); }
    const L = {
        1: { hi: '#5fb0ff', mid: '#1f62e8', lo: '#0a2476', lash: '#12142a', brow: '#11152f' },
        2: { hi: '#ff8fd0', mid: '#e23a94', lo: '#7a1050', lash: '#4a0f33', brow: '#b32566' },
        3: { hi: '#c98bff', mid: '#8a35ea', lo: '#3a0f86', lash: '#1c1530', brow: '#9b94c4' }
    }[id];
    g.lineCap = g.lineJoin = 'round';
    // 볼·코 음영
    const soft = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    if (id !== 3) { soft(120, 262, 46, 'rgba(255,120,120,.42)'); soft(392, 262, 46, 'rgba(255,120,120,.42)'); }
    soft(256, 236, 12, 'rgba(222,140,110,.55)');
    [-1, 1].forEach(s => {
        const x = 256 + s * 92, y = 188, narrow = id === 3 ? 0.8 : id === 1 ? 0.92 : 1;
        g.save(); g.translate(x, y); g.scale(s, narrow);                     // 이제 +x 가 눈꼬리 쪽
        const eye = () => { g.beginPath(); g.moveTo(-44, 8); g.bezierCurveTo(-46, -42, -18, -62, 10, -62); g.bezierCurveTo(44, -62, 58, -34, 54, 0); g.bezierCurveTo(50, 44, 28, 62, 2, 62); g.bezierCurveTo(-26, 62, -42, 40, -44, 8); g.closePath(); };
        eye(); g.fillStyle = '#fff'; g.fill();
        g.save(); eye(); g.clip();
        soft(4, -58, 70, 'rgba(90,90,150,.55)');
        const ir = g.createLinearGradient(0, -52, 0, 56);
        ir.addColorStop(0, L.lo); ir.addColorStop(0.5, L.mid); ir.addColorStop(1, L.hi);
        g.beginPath(); g.ellipse(-2, 4, 35, 53, 0, 0, 7); g.fillStyle = ir; g.fill();
        g.lineWidth = 5; g.strokeStyle = L.lo; g.stroke();
        g.beginPath(); g.ellipse(-2, 0, 15, 26, 0, 0, 7); g.fillStyle = '#0d0a1c'; g.fill();
        g.beginPath(); g.ellipse(-2, 36, 20, 10, 0, 0, 7); g.fillStyle = 'rgba(255,255,255,.3)'; g.fill();
        g.restore();
        if (id !== 2) { g.save(); eye(); g.clip(); g.fillStyle = id === 3 ? '#e9c4b4' : '#f3c9b2'; g.beginPath(); g.moveTo(-60, -80); g.lineTo(-60, id === 3 ? -14 : -30); g.lineTo(70, id === 3 ? -52 : -66); g.lineTo(70, -80); g.fill(); g.lineWidth = id === 3 ? 13 : 10; g.strokeStyle = L.lash; g.beginPath(); g.moveTo(-60, id === 3 ? -12 : -28); g.lineTo(70, id === 3 ? -50 : -64); g.stroke(); g.restore(); }
        // 속눈썹
        g.fillStyle = L.lash; g.beginPath();
        g.moveTo(-50, 2); g.bezierCurveTo(-52, -52, -20, -74, 12, -73); g.bezierCurveTo(46, -72, 62, -48, 74, -44);
        g.bezierCurveTo(68, -30, 62, -22, 57, -8); g.bezierCurveTo(56, -36, 40, -54, 10, -55); g.bezierCurveTo(-18, -55, -40, -38, -42, 4); g.closePath(); g.fill();
        if (id === 2) [[58, -20, 80, -26], [54, -34, 74, -48]].forEach(q => { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.lineWidth = 7; g.strokeStyle = L.lash; g.stroke(); });
        g.beginPath(); g.moveTo(-22, 62); g.quadraticCurveTo(6, 70, 34, 52); g.lineWidth = 3.5; g.strokeStyle = L.lash; g.globalAlpha = 0.55; g.stroke(); g.globalAlpha = 1;
        g.restore();
        // 반짝임은 두 눈 모두 같은 쪽
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(x - 14, y - 24 * narrow, 12, 15 * narrow, -0.3, 0, 7); g.fill();
        g.beginPath(); g.arc(x + 14, y + 24 * narrow, 6, 0, 7); g.fill();
        // 눈썹
        g.fillStyle = L.brow; g.beginPath();
        const bx = v => x + s * v;
        if (id === 2) { g.moveTo(bx(-40), 100); g.quadraticCurveTo(bx(6), 78, bx(52), 100); g.quadraticCurveTo(bx(6), 88, bx(-40), 100); }
        else if (id === 1) { g.moveTo(bx(-56), 122); g.lineTo(bx(-46), 104); g.quadraticCurveTo(bx(8), 92, bx(62), 72); g.quadraticCurveTo(bx(40), 104, bx(-56), 122); }
        else { g.moveTo(bx(-54), 128); g.lineTo(bx(-46), 114); g.quadraticCurveTo(bx(6), 104, bx(58), 88); g.quadraticCurveTo(bx(36), 114, bx(-54), 128); }
        g.closePath(); g.fill();
    });
    if (id !== 3) {
        g.strokeStyle = '#8a3b2e'; g.lineWidth = 6; g.beginPath();
        if (id === 1) { g.moveTo(232, 298); g.quadraticCurveTo(262, 308, 288, 290); } else { g.moveTo(236, 292); g.quadraticCurveTo(256, 308, 276, 292); }
        g.stroke();
    }
    return done();
}

function star(r, depth) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, q = i % 2 ? r * 0.45 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: r * 0.06, bevelThickness: depth * 0.3, bevelSegments: 1 });
}

/* ───────── 머리 ───────── */
const HEADS = {
    ...X.heads, ...D.heads,
    1(b) {                                                    // 파란 헬멧 + 이마에 올린 고글
        const B = 0x1646e0, N = 0x0c2588, Y = 0xffb21a, HAIR = 0x141a40, r = 0.585;
        const edge = p => { const a = Math.abs(p); return a < 1.12 ? mix(1.1, 2.18, ss(0.72, 1.12, a)) : mix(2.18, 2.42, ss(1.12, PI, a)); };
        b.fx(0.16).band(B, r, -PI, PI, 0, edge, 72, 18);
        b.fx(0.35).tube(N, Array.from({ length: 41 }, (_, i) => onHead(r - 0.004, mix(-PI, PI, i / 41), edge(mix(-PI, PI, i / 41)))), 0.026, true, 120);
        b.fx(0.8).band(0x0b1240, r - 0.03, -1.5, 1.5, 0.9, p => edge(p) - 0.01, 30, 6);
        // 옆 줄무늬: 흰색 → 노란색이 뒤로 가며 뾰족해진다
        b.fx(0.2).pair(s => {
            const S = (c, o, p0, p1, a, d) => b.band(c, o, s * p0, s * p1, p => a(Math.abs(p)), p => d(Math.abs(p)), 22, 3);
            S(WHITE, r + 0.007, 0.98, 2.62, curve([[0.98, 0.8], [1.8, 0.9], [2.62, 1.16]]), curve([[0.98, 1.04], [1.8, 1.12], [2.62, 1.17]]));
            S(Y, r + 0.008, 1.0, 2.35, curve([[1, 1.06], [1.7, 1.16], [2.35, 1.36]]), curve([[1, 1.66], [1.35, 1.6], [1.7, 1.42], [2.35, 1.37]]));
            S(Y, r + 0.008, 1.12, 1.5, curve([[1.12, 1.62], [1.5, 1.94]]), curve([[1.12, 2.14], [1.5, 1.98]]));
            S(WHITE, r + 0.007, 2.42, 3.05, curve([[2.42, 0.96], [3.05, 1.26]]), curve([[2.42, 1.02], [2.7, 1.3], [3.05, 1.3]]));
        });
        // 정수리 체크무늬
        for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) { const w = 0.2, p = q => -0.42 + q * w; b.band(WHITE, r + 0.006, p(i), p(i + 1), 0.24 + j * 0.12, 0.36 + j * 0.12, 3, 2); }
        // 고글: 테두리 + 렌즈 + 빛 반사
        const top = p => 0.66 + 0.13 * p * p, bot = p => 1.17 - 0.1 * p * p - 0.055 * Math.exp(-(p * p) / 0.03), gr = p => 0.675 - 0.05 * Math.abs(p) ** 3;
        const loop = [];
        for (let i = 0; i <= 20; i++) { const p = mix(-1.16, 1.16, i / 20); loop.push(onHead(gr(p), p, top(p))); }
        for (let i = 20; i >= 0; i--) { const p = mix(-1.16, 1.16, i / 20); loop.push(onHead(gr(p), p, bot(p))); }
        b.fx(0.05).band(0x3f8cff, p => gr(p) + 0.006, -1.14, 1.14, top, bot, 36, 6);
        b.fx(0.05, 0.25).band(0x86c1ff, p => gr(p) + 0.012, -1.05, 1.05, p => top(p) + 0.05, p => top(p) + 0.14, 26, 2).band(0xd9efff, p => gr(p) + 0.018, -0.82, -0.34, p => top(p) + 0.07, p => top(p) + 0.12, 10, 1).band(0xd9efff, p => gr(p) + 0.018, -0.26, -0.14, p => top(p) + 0.07, p => top(p) + 0.12, 4, 1);
        b.fx(0.2).tube(0x2a63f0, loop, 0.026, true, 130);
        b.pair(s => {
            b.fx(0.25).disc(N, 0.2, 0.1, s * 0.575, -0.06, -0.02).disc(B, 0.165, 0.13, s * 0.582, -0.06, -0.02);
            b.fx(0.3, 1.1).add(0x63e6ff, new THREE.TorusGeometry(0.128, 0.02, 10, 36), s * 0.648, -0.06, -0.02, 0, PI / 2, 0);
            b.fx(0.2).disc(0x3f8cff, 0.085, 0.14, s * 0.585, -0.06, -0.02).ball(N, 0.05, s * 0.55, 0.2, 0.2);
        });
        // 앞머리: 가운데가 가장 길고 양옆으로 뻗친다
        b.fx(0.5);
        [[-0.82, -0.98, 1.62, 0.1], [-0.6, -0.72, 1.44, 0.13], [-0.36, -0.46, 1.36, 0.13], [-0.12, -0.1, 1.5, 0.12], [0.14, 0.2, 1.38, 0.12], [0.38, 0.5, 1.36, 0.13], [0.6, 0.74, 1.45, 0.13], [0.82, 0.98, 1.62, 0.1]].forEach(([p, q, t, w], i) =>
            b.lock(i % 2 ? 0x1b2358 : HAIR, [onHead(0.49, p, 0.98), onHead(0.53, mix(p, q, 0.4), 1.16), onHead(0.505, q, t)], [w, w * 0.95, 0.006], 0.42));
        b.pair(s => b.lock(HAIR, [onHead(0.49, s * 0.95, 1.3), onHead(0.525, s * 0.98, 1.65), onHead(0.5, s * 0.86, 2.0)], [0.1, 0.085, 0.006], 0.45));
    },
    2(b) {                                                    // 분홍 포니테일 + 큰 고글 + 별 헤드폰
        const P = 0xf2539a, D = 0xd93a83, L = 0xff83b9, r = 0.54;
        const edge = p => { const a = Math.abs(p); return a < 1.1 ? mix(1.06, 1.95, ss(0.8, 1.1, a)) : mix(1.95, 2.3, ss(1.1, 2.2, a)); };
        b.fx(0.42).band(P, (p, t) => r + 0.012 * Math.sin(p * 14) * Math.sin(t), -PI, PI, 0, edge, 90, 16);
        // 앞머리·옆머리
        [[-0.86, -1.0, 1.7, 0.12], [-0.62, -0.78, 1.5, 0.15], [-0.36, -0.52, 1.4, 0.15], [-0.08, -0.2, 1.36, 0.14], [0.16, 0.06, 1.34, 0.12], [0.38, 0.34, 1.4, 0.14], [0.62, 0.7, 1.48, 0.15], [0.86, 1.0, 1.7, 0.12]].forEach(([p, q, t, w], i) =>
            b.lock([P, L, P, D, L, P, L, P][i], [onHead(0.47, p, 0.9), onHead(0.545, mix(p, q, 0.45), 1.14), onHead(0.505, q, t)], [w * 0.9, w, 0.008], 0.4));
        b.pair(s => {
            b.lock(P, [onHead(0.5, s * 1.02, 1.3), onHead(0.565, s * 1.0, 1.75), onHead(0.57, s * 0.96, 2.15), onHead(0.62, s * 0.76, 2.38)], [0.13, 0.145, 0.1, 0.008], 0.5);
            b.lock(D, [onHead(0.5, s * 1.24, 1.5), onHead(0.55, s * 1.24, 2.0), onHead(0.64, s * 1.1, 2.4)], [0.12, 0.12, 0.008], 0.5);
        });
        // 포니테일: 높이 묶여 크게 부풀었다가 끝이 말린다
        const tail = dx => [V(dx * 0.3, 0.33, -0.42), V(dx * 0.8, 0.52, -0.62), V(dx, 0.46, -0.86), V(dx, 0.1, -0.96), V(dx * 0.9, -0.3, -0.88), V(dx * 0.5, -0.56, -0.84), V(0, -0.68, -1.0)];
        b.lock(P, tail(0), [0.11, 0.27, 0.33, 0.31, 0.22, 0.12, 0.008], 0.86, 22, V(1, 0, 0));
        b.pair(s => b.lock(s > 0 ? L : D, tail(s * 0.16), [0.06, 0.17, 0.2, 0.19, 0.13, 0.06, 0.006], 0.95, 20, V(1, 0, 0)));
        b.fx(0.35).add(WHITE, new THREE.TorusGeometry(0.115, 0.045, 10, 24), 0, 0.37, -0.46, 0.65, 0, 0);
        // 고글
        const top = p => 0.42 + 0.17 * p * p, bot = p => 1.0 - 0.02 * p * p - 0.17 * Math.exp(-(p * p) / 0.022), gr = p => 0.665 - 0.045 * Math.abs(p) ** 3;
        const loop = [];
        for (let i = 0; i <= 18; i++) { const p = mix(-1, 1, i / 18); loop.push(onHead(gr(p), p, top(p))); }
        for (let i = 24; i >= 0; i--) { const p = mix(-1, 1, i / 24); loop.push(onHead(gr(p), p, bot(p))); }
        b.fx(0.05).band(0x6d2a86, p => gr(p) - 0.012, -0.98, 0.98, top, bot, 40, 6);
        b.fx(0.05, 0.25).band(0xb765cf, p => gr(p) - 0.004, -0.9, 0.9, p => mix(top(p), bot(p), 0.52), p => bot(p) - 0.03, 36, 3).band(0xf0c4ff, p => gr(p) + 0.002, -0.74, -0.3, p => top(p) + 0.1, p => top(p) + 0.15, 8, 1);
        b.fx(0.3).tube(WHITE, loop, 0.05, true, 150);
        // 머리끈과 헤드폰
        b.pair(s => {
            const S = (c, o, p0, p1, a, d) => b.band(c, o, s * p0, s * p1, p => a(Math.abs(p)), p => d(Math.abs(p)), 16, 3);
            S(WHITE, 0.585, 0.9, 1.62, curve([[0.9, 0.62], [1.62, 1.42]]), curve([[0.9, 1.02], [1.62, 1.72]]));
            S(WHITE, 0.572, 1.6, PI, curve([[1.6, 1.36], [PI, 1.12]]), curve([[1.6, 1.62], [PI, 1.32]]));
            b.fx(0.35).disc(BLACK, 0.2, 0.09, s * 0.545, -0.07, 0).disc(WHITE, 0.205, 0.07, s * 0.585, -0.07, 0);
            b.fx(0.18).disc(0xffa114, 0.165, 0.1, s * 0.592, -0.07, 0).add(0xffd23f, new THREE.TorusGeometry(0.15, 0.022, 8, 30), s * 0.642, -0.07, 0, 0, PI / 2, 0);
            b.fx(0.2, 0.25).add(0xffe569, star(0.11, 0.02), s * 0.642, -0.07, 0, 0, s * PI / 2, 0);
            b.fx(0.42);
        });
    },
    3(b) {                                                    // 뾰족한 검은 후드 + 은발 + 마스크
        const H = 0x1d1c27, T = 0xc7bff2, S = 0xd3cdee, S2 = 0xb4abdc, G = 0x8a3ff2;
        const tip = V(0, 0.86, -0.5).normalize();
        const R = (p, t) => { const d = onHead(1, p, t).angleTo(tip); return 0.655 + 0.15 * Math.exp(-(d * d) / 0.2) + 0.03 * ss(1.9, 2.6, t); };
        const edge = p => { const a = Math.abs(p); return a < 1.06 ? 0.7 + 0.86 * Math.pow(a / 1.06, 1.35) : mix(1.56, 2.62, ss(1.06, 1.24, a)); };
        b.fx(0.72).band(H, R, -PI, PI, 0, edge, 84, 20);
        b.fx(0.95).band(0x0d0c13, 0.585, -1.7, 1.7, 0.55, p => Math.min(2.5, edge(p) + 0.03), 34, 8);
        // 후드 테두리: 넓은 라벤더 + 안쪽 보라 선
        const rim = off => { const o = []; for (let i = 0; i <= 14; i++) { const p = mix(-1.06, 1.06, i / 14), t = edge(p); o.push(onHead(R(p, t) + off, p, t + 0.01)); } [1.75, 2.05, 2.35].forEach(t => o.push(onHead(R(1.1, t) + off, mix(1.1, 0.92, (t - 1.7) / 0.8), t))); [0.5, 0, -0.5].forEach(p => o.push(onHead(0.7 + off, p, 2.6))); [2.35, 2.05, 1.75].forEach(t => o.push(onHead(R(1.1, t) + off, -mix(1.1, 0.92, (t - 1.7) / 0.8), t))); return o; };
        b.fx(0.5).tube(T, rim(0.012), 0.062, true, 160).fx(0.4, 0.35).tube(G, rim(-0.052), 0.022, true, 160);
        // 보라 무늬
        b.fx(0.4, 0.3);
        b.pair(s => { const Q = (p0, p1, a, d) => b.band(G, (p, t) => R(p, t) + 0.008, s * p0, s * p1, p => a(Math.abs(p)), p => d(Math.abs(p)), 10, 2); Q(1.3, 1.62, curve([[1.3, 1.62], [1.62, 1.52]]), curve([[1.3, 1.64], [1.62, 1.8]])); });
        b.band(G, (p, t) => R(p, t) + 0.008, 2.75, 3.55, p => 1.72 - 0.2 * (p - 2.75), p => 1.8 - 0.2 * (p - 2.75), 14, 2).band(G, (p, t) => R(p, t) + 0.008, 0.42, 0.62, p => 0.34 + (p - 0.42) * 0.4, p => 0.62 - (p - 0.42) * 0.5, 6, 3);
        // 은발: 한쪽 눈을 덮는 앞머리
        b.fx(0.4).band(S2, 0.5, -1.25, 1.25, 0.35, 1.08, 30, 6);
        [[-0.95, -1.1, 1.72, 0.12], [-0.72, -0.86, 1.6, 0.15], [-0.44, -0.66, 1.62, 0.16], [-0.12, -0.44, 1.66, 0.16], [0.14, -0.1, 1.56, 0.15], [0.36, 0.26, 1.42, 0.14], [0.6, 0.66, 1.46, 0.15], [0.86, 0.98, 1.64, 0.13], [1.0, 1.12, 1.9, 0.1]].forEach(([p, q, t, w], i) =>
            b.lock(i % 2 ? S2 : S, [onHead(0.47, p * 0.85, 0.74), onHead(0.555, mix(p, q, 0.4), 1.08), onHead(0.515, q, t)], [w * 0.8, w, 0.006], 0.42));
        b.pair(s => b.lock(S, [onHead(0.5, s * 1.05, 1.4), onHead(0.55, s * 1.05, 1.8), onHead(0.55, s * 0.95, 2.2)], [0.1, 0.1, 0.006], 0.5));
        // 마스크
        const mr = (p, t) => 0.49 + 0.035 * Math.exp(-(p * p) / 0.05 - (t - 1.9) ** 2 / 0.03), mt = p => 1.86 - 0.13 * ss(0.1, 0.9, Math.abs(p));
        b.fx(0.62).band(0x15141c, mr, -1.25, 1.25, mt, 2.75, 36, 10);
        b.fx(0.5).band(0x34303f, (p, t) => mr(p, t) + 0.004, -1.2, 1.2, mt, p => mt(p) + 0.035, 30, 1);
        b.fx(0.4, 0.4).band(G, (p, t) => mr(p, t) + 0.005, -0.86, -0.56, p => 2.0 - (p + 0.86) * 0.1, p => 2.02 + (p + 0.86) * 0.55, 6, 2).band(0xb89aff, (p, t) => mr(p, t) + 0.005, 0.56, 0.86, p => 2.02 - (p - 0.56) * 0.1, p => 2.05, 6, 1);
    }
};

/* ───────── 옷 ───────── */
const WEAR = {
    ...X.wear, ...D.wear,
    1: { leg: BLACK, cloth: 0.62, collar: 0x10247c },
    2: { leg: 0x1d1d27, cloth: 0.55, collar: BLACK, bare: true },
    3: { leg: 0x1b1a24, cloth: 0.75, collar: 0x14131b }
};
function torso(b, id, pose) {
    if (kit(id)) return kit(id).torso(b, id, pose);
    const all = (c, off, y0, y1) => b.patch(c, off, -PI, PI, y0, y1, 40, 8);
    const check = (c, p, y, s, back) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) b.patch(c, 0.008, p + (i - 1.5) * s, p + (i - 0.5) * s, y + (j - 1.5) * s * 0.27 * (back ? 1 : 1), y + (j - 0.5) * s * 0.27, 2, 1); };
    b.fx(WEAR[id].cloth);
    if (id === 1) {
        const B = 0x1b4be2, N = 0x10247c;
        all(B, 0, 0.02, 0.47); all(N, 0.012, 0.015, 0.075); all(WHITE, 0.016, 0.082, 0.1);
        b.pair(s => { b.patch(WHITE, 0.006, s * 1.0, s * 2.2, p => 0.3, 0.45, 12, 4); b.patch(N, 0.007, s * 0.62, s * 0.7, 0.1, 0.42, 2, 6); b.patch(0x3f74ff, 0.006, s * 0.16, s * 0.6, 0.12, 0.17, 6, 2); });
        check(WHITE, 0.0, 0.28, 0.2); check(WHITE, PI, 0.27, 0.24, true);
        b.fx(0.25).patch(0xc6cbd8, 0.012, -0.03, 0.03, 0.1, 0.18, 2, 2).patch(0xc6cbd8, 0.012, -0.03, 0.03, 0.37, 0.44, 2, 2);
        b.fx(0.6).add(N, new THREE.TorusGeometry(0.145, 0.05, 10, 24), 0, 0.455, 0, PI / 2);
        b.pair(s => b.patch(0x3f74ff, 0.03, s * 0.06, s * 0.6, p => 0.4 + Math.abs(p) * 0.04, 0.455, 6, 2));
    } else if (id === 2) {
        const P = 0xf77fb2;
        all(WHITE, 0, 0.07, 0.47); all(0x1d1d27, -0.02, -0.02, 0.1);
        b.pair(s => {
            b.patch(P, 0.008, s * 0.2, s * 1.15, p => 0.2 + 0.05 * Math.sin(Math.abs(p) * 3), 0.42, 12, 5);
            b.patch(0xe85a9a, 0.013, s * 0.42, s * 0.84, 0.25, 0.27, 6, 1);
            b.patch(P, 0.01, s * 0.12, s * 0.7, 0.085, 0.12, 8, 1);
        });
        b.patch(P, 0.008, PI - 1.3, PI + 1.3, 0.13, 0.42, 22, 6);
        b.patch(0xe85a9a, 0.012, PI - 1.3, PI + 1.3, 0.12, 0.135, 22, 1);
        b.fx(0.4).add(WHITE, star(0.085, 0.012), 0, 0.27, -0.225, 0.12, PI, 0);
        b.fx(0.3).patch(0x9a9cab, 0.012, -0.022, 0.022, 0.08, 0.43, 2, 8);
        b.fx(0.6).add(BLACK, new THREE.TorusGeometry(0.135, 0.048, 10, 24), 0, 0.452, 0, PI / 2);
        b.pair(s => b.patch(WHITE, 0.035, s * 0.08, s * 0.75, p => 0.385 + Math.abs(p) * 0.05, 0.45, 6, 2));
        // 치마바지
        b.add(0x1d1d27, new THREE.CylinderGeometry(0.262, 0.3, 0.17, 24, 1, true), 0, -0.02, 0, 0, 0, 0, 1, 1, 0.86);
    } else {
        const K = 0x201f2a, G = 0x7d35e6, T = 0xb9b0ea;
        all(K, 0.006, 0.05, 0.47); all(T, 0.016, 0.05, 0.075);
        b.pair(s => {
            b.fx(0.45, 0.2).patch(G, 0.012, s * 0.34, s * 0.9, p => 0.3 + (Math.abs(p) - 0.34) * 0.12, p => 0.335 + (Math.abs(p) - 0.34) * 0.16, 8, 1).patch(G, 0.012, s * 0.5, s * 0.62, 0.08, 0.3, 2, 5);
            b.fx(0.6).patch(T, 0.012, s * 0.95, s * 1.5, 0.3, 0.44, 6, 3).patch(0x2c2a3a, 0.012, s * 0.1, s * 0.44, 0.13, 0.25, 6, 2);
        });
        check(G, PI, 0.27, 0.22, true); check(T, -0.32, 0.36, 0.12);
        b.fx(0.25).patch(0xaeb0c4, 0.014, -0.022, 0.022, 0.07, 0.44, 2, 8);
        b.fx(0.45).patch(0x0e0d13, 0.004, -PI, PI, 0.0, 0.045, 36, 2);
        b.fx(0.2).box(0xd6d8e6, 0.085, 0.06, 0.02, 0, 0.022, 0.236).box(0x0e0d13, 0.05, 0.03, 0.022, 0, 0.022, 0.239);
        b.fx(0.8).add(0x14131b, new THREE.TorusGeometry(0.16, 0.065, 10, 24), 0, 0.455, 0, PI / 2);
    }
}
function sleeve(b, id, sh, el, wr, s) {
    if (kit(id)) return kit(id).sleeve(b, id, sh, el, wr, s);
    const mid = sh.clone().lerp(el, 0.55), fore = el.clone().lerp(wr, 0.55), cuff = el.clone().lerp(wr, 0.86);
    b.fx(WEAR[id].cloth);
    if (id === 1) {
        b.limb(WHITE, sh, mid, 0.108, 0.1).limb(0x1b4be2, mid, el, 0.104, 0.094, false).limb(0x1b4be2, el, fore, 0.094, 0.088).limb(0x10247c, fore, cuff, 0.096, 0.094, false);
        b.fx(0.4).ball(0x3f74ff, 0.05, mid.x + s * 0.075, mid.y + 0.03, mid.z, 0.6, 1, 1);
    } else if (id === 2) {
        b.limb(WHITE, sh, el, 0.112, 0.1).limb(WHITE, el, fore, 0.1, 0.094).limb(0xf77fb2, fore, cuff, 0.1, 0.088, false);
        b.fx(0.5).limb(BLACK, cuff, wr, 0.091, 0.08, false).ball(0xf77fb2, 0.06, mid.x + s * 0.07, mid.y + 0.03, mid.z, 0.6, 1.1, 1);
    } else {
        b.limb(0x201f2a, sh, el, 0.116, 0.102).limb(0x201f2a, el, fore, 0.102, 0.098).limb(0x14131b, fore, cuff, 0.104, 0.092, false);
        b.fx(0.55).ball(0xb9b0ea, 0.075, mid.x + s * 0.062, mid.y + 0.02, mid.z, 0.6, 1.1, 1).fx(0.4, 0.3).ball(0x7d35e6, 0.036, mid.x + s * 0.1, mid.y + 0.02, mid.z, 0.55, 1, 1);
    }
}
/* 손: 손바닥 + 굽힌 손가락 4개 + 엄지. dir 은 팔뚝 방향 */
function hand(b, id, at, dir, s) {
    if (kit(id)) return kit(id).hand(b, id, at, dir, s);
    const g = { 1: [WHITE, WHITE, 0x1b4be2], 2: [0xf77fb2, SKIN, WHITE], 3: [0x15141b, SKIN, 0x7d35e6] }[id], big = id === 1 ? 1.16 : 1;
    const d = dir.clone().normalize(), up = backOfHand(d, s), side = V(0, 0, 0).crossVectors(up, d).normalize(), n = V(0, 0, 0).crossVectors(d, side).normalize();
    const q = (f, w, h) => at.clone().addScaledVector(d, f * big).addScaledVector(side, w * big).addScaledVector(n, h * big);
    b.fx(0.55);
    const pl = q(0, 0, 0); b.ball(g[0], 0.098 * big, pl.x, pl.y, pl.z, 1, 0.92, 1);
    for (let i = 0; i < 4; i++) {
        const w = (i - 1.5) * 0.046, a = q(0.05, w, 0.02), k = q(0.11, w, 0.0), e = q(0.108, w, -0.055);
        b.limb(g[0], a, k, 0.034 * big, 0.033 * big).limb(g[1], k, e, 0.031 * big, 0.028 * big);
    }
    b.limb(g[0], q(0, -s * 0.07, -0.02), q(0.06, -s * 0.1, -0.03), 0.036 * big, 0.034 * big).limb(g[1], q(0.06, -s * 0.1, -0.03), q(0.1, -s * 0.07, -0.05), 0.032 * big, 0.028 * big);
    const k = q(0, 0, 0.082); b.fx(0.35).ball(g[2], 0.055 * big, k.x, k.y, k.z, 0.9, 0.5, 0.9);
}
/* 운동화: 두꺼운 밑창 + 앞코 + 발목 + 끈 */
function shoe(b, id, x, y, z, s) {
    if (kit(id)) return kit(id).shoe(b, id, x, y, z, s);
    const c = { 1: { up: 0x1b3fb8, toe: WHITE, sole: WHITE, line: 0xffb21a, collar: WHITE, lace: WHITE }, 2: { up: WHITE, toe: WHITE, sole: 0xf26aa5, line: 0xf77fb2, collar: WHITE, lace: 0xf26aa5 }, 3: { up: 0x252334, toe: 0xb9b0ea, sole: WHITE, line: 0x7d35e6, collar: 0x2f2c42, lace: 0xd9d4f4 } }[id];
    const out = new THREE.Shape();
    out.moveTo(-0.1, -0.17); out.bezierCurveTo(-0.13, -0.02, -0.17, 0.14, -0.14, 0.26); out.bezierCurveTo(-0.1, 0.38, 0.1, 0.38, 0.14, 0.26); out.bezierCurveTo(0.17, 0.14, 0.13, -0.02, 0.1, -0.17); out.bezierCurveTo(0.07, -0.23, -0.07, -0.23, -0.1, -0.17);
    const sole = new THREE.ExtrudeGeometry(out, { depth: 0.05, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 8 }); sole.rotateX(PI / 2);   // 모양의 y → 앞쪽 z
    b.fx(0.5).add(c.sole, sole, x, y - 0.085, z);
    b.fx(0.42).ball(c.up, 0.15, x, y + 0.0, z - 0.02, 0.9, 0.86, 1.12).ball(c.up, 0.14, x, y - 0.035, z + 0.13, 0.98, 0.62, 1.15);
    b.ball(c.toe, 0.142, x, y - 0.058, z + 0.2, 1.0, 0.56, 0.98);
    b.add(c.collar, new THREE.TorusGeometry(0.105, 0.04, 8, 20), x, y + 0.1, z - 0.035, PI / 2 - 0.12);
    b.box(c.collar, 0.12, 0.13, 0.04, x, y + 0.115, z + 0.075, -0.45);
    for (let i = 0; i < 3; i++) b.box(c.lace, 0.15, 0.02, 0.028, x, y + 0.075 - i * 0.032, z + 0.118 + i * 0.04, 0.6);
    b.fx(0.35, id === 3 ? 0.25 : 0);
    [-1, 1].forEach(k => { b.box(c.line, 0.02, 0.05, 0.2, x + k * 0.134, y - 0.01, z + 0.04, 0.5); b.box(c.line, 0.02, 0.045, 0.12, x + k * 0.128, y + 0.02, z - 0.09, -0.5); });
    b.ball(c.line, 0.06, x, y + 0.01, z - 0.165, 1.1, 1.2, 0.5);
}
function leg(b, id, hip, kn, ft, s) {
    if (kit(id)) return kit(id).leg(b, id, hip, kn, ft, s);
    const w = WEAR[id];
    b.fx(w.cloth);
    if (id === 2) {
        b.limb(w.leg, hip, hip.clone().lerp(kn, 0.6), 0.135, 0.13).fx(0.55).limb(SKIN, hip, kn, 0.088, 0.078);
        if (ft) { b.limb(SKIN, kn, ft, 0.08, 0.072); const a = kn.clone().lerp(ft, 0.6); b.fx(0.7).limb(BLACK, a, ft, 0.084, 0.086); }
        return;
    }
    const fat = id === 3 ? 1.14 : 1;
    b.limb(w.leg, hip, kn, 0.132 * fat, 0.112 * fat);
    if (ft) b.limb(w.leg, kn, ft.clone().lerp(kn, 0.2), 0.114 * fat, 0.122 * fat);
    if (id === 3) {                                          // 바지 옆 보라 줄
        b.fx(0.4, 0.25); const o = V(s * 0.135, 0, 0);
        const L = (a, c) => { const d = c.clone().sub(a), g = new THREE.BoxGeometry(0.022, d.length(), 0.06); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const m = a.clone().add(c).multiplyScalar(0.5).add(o); b.add(0x7d35e6, g, m.x, m.y, m.z); };
        L(hip.clone().lerp(kn, 0.15), kn); if (ft) L(kn, ft.clone().lerp(kn, 0.25));
    }
}

/* 자세: 골반이 원점. 앉기/오토바이는 골반을 좌석에 맞춰 놓는다 */
const POSES = {
    stand: { lean: 0, head: [0, 0.93, 0], elbow: [0.37, 0.14, -0.03], hand: [0.45, -0.08, 0.07], knee: [0.135, -0.24, 0.03], foot: [0.155, -0.46, 0.0], toe: 0.16 },
    sit: { lean: 0, head: [0, 0.91, 0.03], elbow: [0.36, 0.12, 0.2], hand: [0.2, 0.2, 0.46], knee: [0.16, 0.03, 0.38] },
    ride: { lean: 0.16, turn: -1.2, head: [0, 0.91, 0.1], elbow: [0.42, 0.25, 0.08], hand: [0.68, 0.27, 0.12], knee: [0.26, -0.2, 0.15], foot: [0.31, -0.42, 0.0], toe: 0.5 },   // 옆으로 서서 균형 잡기: 고개만 가는 쪽(-x)으로 돌린다
    bike: { lean: 0.8, head: [0, 0.7, 0.55], elbow: [0.43, 0.09, 0.52], hand: [0.47, 0.12, 0.86], knee: [0.36, -0.1, 0.27], foot: [0.34, -0.43, 0.0], toe: 0.08 },
    perch: { lean: 0, head: [0, 0.91, 0.03], elbow: [0.38, 0.16, 0.04], hand: [0.47, 0.14, 0.34], knee: [0.16, 0.03, 0.36], foot: [0.18, -0.28, 0.42], toe: 0.12 }   // 걸터앉아 양옆 조종간을 잡는다
};

const cache = {};
let clayMat = null, envMap = null;
export function setCharEnv(t) { envMap = t; if (clayMat) { clayMat.envMap = t; clayMat.needsUpdate = true; } }
function clay() {
    if (clayMat) return clayMat;
    clayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02, side: THREE.DoubleSide, envMap, envMapIntensity: 0.55 });
    // 부위마다 다른 광택과 은은한 자체 발광(그늘에서도 얼굴이 어둡지 않게)
    clayMat.onBeforeCompile = sh => {
        sh.vertexShader = 'attribute vec2 fx; varying vec2 vFx;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = fx;');
        sh.fragmentShader = 'varying vec2 vFx;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFx.x;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (0.2 + vFx.y);');
    };
    clayMat.userData.shared = true;
    return clayMat;
}
/* 날씬한 체형: 몸통은 좌우·앞뒤로 좁히고, 팔다리는 뼈대 쪽으로 당긴다 (옷 무늬까지 함께 줄어든다) */
const SLIM = { x: 0.84, z: 0.87, limb: 0.85 };
function thin(list, bones) {
    const p = V(0, 0, 0), q = V(0, 0, 0), best = V(0, 0, 0), lines = bones.slice(1).map((b, i) => new THREE.Line3(bones[i], b));
    list.forEach(g => {
        const a = g.attributes.position;
        for (let i = 0; i < a.count; i++) {
            p.fromBufferAttribute(a, i);
            let d = 1e9;
            lines.forEach(l => { l.closestPointToPoint(p, true, q); const e = q.distanceToSquared(p); if (e < d) { d = e; best.copy(q); } });
            p.lerpVectors(best, p, SLIM.limb);
            a.setXYZ(i, p.x, p.y, p.z);
        }
    });
}
function parts(id, pose) {
    const key = id + pose;
    if (cache[key]) return cache[key];
    const P = POSES[pose], b = new Clay();
    const headM = new THREE.Matrix4().makeRotationY(P.turn || 0).setPosition(...P.head), torsoM = new THREE.Matrix4().makeRotationX(P.lean).scale(V(SLIM.x, 1, SLIM.z));
    b.m.copy(torsoM);
    b.fx(WEAR[id].cloth).ball(WEAR[id].leg, 0.245, 0, -0.03, 0, 1, 0.62, 0.86);
    torso(b, id, pose);
    b.fx(0.6).limb(id === 3 ? 0x14131b : SKIN, V(0, 0.42, 0), V(0, 0.54, 0), 0.1, 0.1);
    b.m.identity();
    const j = (p, s) => V(p[0] * s, p[1], p[2]);
    b.pair(s => {
        const sh = V(s * 0.225, 0.385, 0).applyMatrix4(torsoM), el = j(P.elbow, s), ha = j(P.hand, s), wr = el.clone().lerp(ha, 0.8);
        let from = b.list.length;
        sleeve(b, id, sh, el, wr, s);
        thin(b.list.slice(from), [sh, el, wr]);
        hand(b, id, ha, ha.clone().sub(el), s);
        const hip = V(s * 0.125 * SLIM.x, -0.04, 0), kn = j(P.knee, s), ft = P.foot ? j(P.foot, s) : null;
        const wide = kit(id) && kit(id).spread[id];
        if (ft && pose === 'stand' && wide) { ft.x += s * wide; kn.x += s * wide * 0.6; }
        from = b.list.length;
        leg(b, id, hip, kn, ft, s);
        thin(b.list.slice(from), ft ? [hip, kn, ft] : [hip, kn]);
        if (ft) { b.m.makeRotationY(s * (P.toe || 0)).setPosition(ft.x, 0, ft.z); shoe(b, id, 0, ft.y - 0.01, 0.02, s); b.m.identity(); }   // 발끝은 무릎처럼 조금 바깥을 본다
    });
    if (pose !== 'sit') { if (id === 5) X.tail(b); else if (id === 6) D.tail(b); }
    b.m.copy(headM);
    b.fx(0.55).ball(SKIN, 0.475, 0, 0, 0, 1, 0.97, 1);
    if (id !== 1) b.pair(s => b.ball(SKIN, 0.09, s * 0.46, -0.06, 0.02, 0.5, 1, 0.8));
    HEADS[id](b);
    const geo = mergeGeometries(b.list);
    b.list.forEach(g => g.dispose());
    const faceGeo = new THREE.SphereGeometry(0.482, 32, 24, PI / 2 - 1, 2, 0.95, 1.4).applyMatrix4(new THREE.Matrix4().makeScale(1, 0.97, 1)).applyMatrix4(headM);
    const fk = 'face' + id;
    if (!cache[fk]) {
        const map = faceTexture(id);
        cache[fk] = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.2, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        cache[fk].userData.shared = true;
    }
    geo.userData.shared = faceGeo.userData.shared = true;
    return (cache[key] = { geo, faceGeo, face: cache[fk] });
}

/* pose: stand | sit | bike | ride | perch */
export function buildCharacter(id, pose = 'stand') {
    const p = parts(CHARS[id] ? id : 1, pose), g = new THREE.Group();
    const body = new THREE.Mesh(p.geo, clay());
    body.castShadow = true;
    g.add(body, new THREE.Mesh(p.faceGeo, p.face));
    return g;
}
