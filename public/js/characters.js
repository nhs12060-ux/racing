// 캐릭터 3명: 스피드 · 루미 · 제로. 머리(반지름 0.5)가 큰 SD 비율, 앞쪽은 +z
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* bonus: 차 능력치에 곱하는 작은 보정 */
export const CHARS = {
    1: { name: '스피드', role: '밸런스', trait: '안정적인 성능', effect: '최고속도·접지력 +1%, 가속 +2%', tone: '블루', color: 0x1c4fe0, bonus: { top: 1.01, acc: 1.02, grip: 1.01 } },
    2: { name: '루미', role: '스피드', trait: '빠른 가속', effect: '가속 +6%, 부스터 가속 +4%', tone: '핑크', color: 0xf0569c, bonus: { acc: 1.06, boostAcc: 1.04 } },
    3: { name: '제로', role: '드리프트', trait: '높은 코너링', effect: '접지력·조향 +3%, 드리프트 게이지 +5%', tone: '퍼플', color: 0x7c3aed, bonus: { grip: 1.03, turn: 1.03, gauge: 1.05 } }
};
export const CHAR_IDS = [1, 2, 3];

const SKIN = 0xffd9c2, WHITE = 0xf4f5fb, BLACK = 0x1b1c26;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* 색을 꼭짓점에 칠해 한 덩어리로 합친다 (캐릭터 하나 = 드로우콜 2번) */
class Clay {
    constructor() { this.list = []; this.m = new THREE.Matrix4(); }
    add(color, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        geo.dispose();
        Object.keys(g.attributes).forEach(k => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
        g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz)).premultiply(this.m));
        const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        this.list.push(g);
        return this;
    }
    ball(c, r, x, y, z, sx, sy, sz, rx, rz) { return this.add(c, new THREE.SphereGeometry(r, 18, 14), x, y, z, rx, 0, rz, sx, sy, sz); }
    box(c, w, h, l, x, y, z, rx, ry, rz) { return this.add(c, new THREE.BoxGeometry(w, h, l), x, y, z, rx, ry, rz); }
    disc(c, r, h, x, y, z, seg = 24) { return this.add(c, new THREE.CylinderGeometry(r, r, h, seg), x, y, z, 0, 0, Math.PI / 2); }
    limb(c, a, b, r0, r1 = r0) {
        const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 12);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
        const m = a.clone().add(b).multiplyScalar(0.5);
        this.add(c, g, m.x, m.y, m.z);
        return this.ball(c, r1, b.x, b.y, b.z).ball(c, r0, a.x, a.y, a.z);
    }
    /* 머리를 감싸는 껍질 조각. p: 정면에서 옆으로 잰 각도, t: 정수리에서 아래로 잰 각도 */
    shell(c, r, p0, p1, t0, t1) { return this.add(c, new THREE.SphereGeometry(r, Math.max(4, Math.ceil((p1 - p0) * 7)), Math.max(3, Math.ceil((t1 - t0) * 8)), Math.PI / 2 + p0, p1 - p0, t0, t1 - t0)); }
    pair(fn) { fn(1); fn(-1); return this; }
    sides(c, r, p0, p1, t0, t1) { return this.shell(c, r, p0, p1, t0, t1).shell(c, r, -p1, -p0, t0, t1); }
}
const onHead = (r, p, t) => V(Math.sin(p) * Math.sin(t) * r, Math.cos(t) * r, Math.cos(p) * Math.sin(t) * r);

/* ───────── 얼굴 (캔버스에 그려 머리 앞면에 입힌다) ───────── */
function faceTexture(id) {
    const W = 512, H = 360, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    const look = { 1: ['#2f7bff', '#0b2f8f', '#16182b'], 2: ['#f0459a', '#8d1556', '#6b1440'], 3: ['#a45cff', '#4a16a0', '#3a3550'] }[id];
    const oval = (x, y, rx, ry, col) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fillStyle = col; g.fill(); };
    [-1, 1].forEach(s => {
        const x = W / 2 + s * 92, y = 182;
        g.save();
        g.translate(x, y); g.scale(1.22, 1.16); g.translate(-x, -y);
        oval(x, y, 47, 60, look[2]);                                                 // 속눈썹 테두리
        oval(x, y + 7, 41, 52, '#fff');
        g.beginPath(); g.ellipse(x, y + 7, 41, 52, 0, 0, 7); g.clip();
        const gr = g.createLinearGradient(0, y - 44, 0, y + 58);
        gr.addColorStop(0, look[1]); gr.addColorStop(1, look[0]);
        oval(x - s * 6, y + 10, 33, 47, gr);
        oval(x - s * 6, y + 6, 16, 24, '#14101f');
        g.fillStyle = look[2]; g.globalAlpha = 0.35; g.fillRect(x - 50, y - 60, 100, 26); g.globalAlpha = 1;
        oval(x - 15, y - 12, 11, 14, '#fff'); oval(x + 10, y + 34, 6, 7, 'rgba(255,255,255,.85)');
        g.restore();
        if (id === 2) { g.strokeStyle = look[2]; g.lineWidth = 8; g.lineCap = 'round'; [0, 1].forEach(k => { g.beginPath(); g.moveTo(x + s * 42, y - 22 + k * 16); g.lineTo(x + s * 60, y - 36 + k * 18); g.stroke(); }); }
        // 눈썹: 스피드·제로는 치켜올라간 모양
        g.strokeStyle = { 1: '#141a3a', 2: '#c02a70', 3: '#b9b2d6' }[id]; g.lineWidth = id === 2 ? 9 : 15; g.lineCap = 'round';
        g.beginPath();
        if (id === 2) { g.moveTo(x - s * 32, y - 84); g.quadraticCurveTo(x, y - 98, x + s * 36, y - 82); } else { g.moveTo(x - s * 54, y - 58); g.lineTo(x + s * 46, y - 92); }
        g.stroke();
        if (id !== 3) oval(x + s * 34, 270, 26, 13, 'rgba(255,110,120,.32)');
    });
    if (id === 3) {                                                                  // 검은 마스크
        g.fillStyle = '#17161f';
        g.beginPath(); g.moveTo(0, 226); g.quadraticCurveTo(W / 2, 262, W, 226); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        g.strokeStyle = '#3a3650'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 228); g.quadraticCurveTo(W / 2, 264, W, 228); g.stroke();
        g.fillStyle = '#8b3ff0'; g.beginPath(); g.moveTo(70, 262); g.lineTo(130, 292); g.lineTo(82, 300); g.fill();
    } else {
        g.strokeStyle = '#7a2f2a'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(232, 290); g.quadraticCurveTo(258, 310, 284, id === 1 ? 284 : 290); g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
}

/* ───────── 머리 ───────── */
const HEADS = {
    1(b) {                                                    // 파란 헬멧 + 올린 바이저
        const B = 0x1747dd, Y = 0xffb91f;
        b.shell(B, 0.57, 0.92, Math.PI * 2 - 0.92, 0, 2.5).shell(B, 0.57, -0.93, 0.93, 0, 1.06);
        b.shell(0x141a3a, 0.5, -0.92, 0.92, 0.9, 1.2);                               // 앞머리
        [-0.62, -0.3, 0.02, 0.34, 0.64].forEach((p, i) => { const h = onHead(0.485, p, 1.13); b.ball(0x141a3a, 0.1, h.x, h.y, h.z, 0.95, 1.15, 0.5, 0, (i - 2) * 0.22); });
        b.sides(Y, 0.582, 0.92, 1.2, 0.98, 2.2);
        b.sides(WHITE, 0.58, 1.2, 2.75, 0.92, 1.2).sides(Y, 0.578, 1.2, 2.45, 1.2, 1.38);
        b.shell(WHITE, 0.64, -1.2, 1.2, 0.76, 0.84).shell(0x3d8bff, 0.65, -1.15, 1.15, 0.84, 1.13).shell(0x9cc8ff, 0.655, -0.95, -0.2, 0.89, 0.95);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) b.shell(WHITE, 0.58, -0.54 + i * 0.36, -0.18 + i * 0.36, 0.3 + j * 0.13, 0.43 + j * 0.13);
        b.pair(s => { b.disc(0x12328f, 0.18, 0.12, s * 0.56, -0.05, 0); b.add(0x59e4ff, new THREE.TorusGeometry(0.12, 0.024, 8, 24), s * 0.625, -0.05, 0, 0, Math.PI / 2, 0); });
    },
    2(b) {                                                    // 분홍 포니테일 + 고글 + 헤드폰
        const P = 0xef4f95, D = 0xd43a80;
        b.shell(P, 0.54, 0.9, Math.PI * 2 - 0.9, 0, 2.35).shell(P, 0.54, -0.91, 0.91, 0, 1.0);
        [-0.78, -0.45, -0.12, 0.22, 0.52, 0.8].forEach((p, i) => { const h = onHead(0.49, p, 1.04 + (i % 2) * 0.04); b.ball(i % 2 ? D : P, 0.125, h.x, h.y, h.z, 0.95, 1.45, 0.55, 0, (i - 2.5) * 0.2); });
        b.pair(s => { b.ball(P, 0.13, s * 0.46, -0.2, 0.16, 0.6, 2.1, 0.9); });
        [[0.3, -0.5, 0.17], [0.42, -0.68, 0.25], [0.36, -0.92, 0.27], [0.1, -1.05, 0.25], [-0.2, -1.05, 0.2], [-0.45, -0.96, 0.14], [-0.6, -0.84, 0.08]].forEach(([y, z, r]) => b.ball(P, r, 0, y, z, 0.95, 1.12, 1));
        b.ball(WHITE, 0.12, 0, 0.36, -0.52, 1.5, 1.2, 0.8);
        b.add(WHITE, new THREE.TorusGeometry(0.545, 0.055, 8, 36), 0, 0.12, 0, Math.PI / 2 - 0.32, 0, 0, 1, 1, 1.5);
        b.shell(WHITE, 0.62, -0.86, 0.86, 0.62, 1.05).sides(0x7a2b86, 0.632, 0.06, 0.76, 0.69, 0.98).shell(0x7a2b86, 0.632, -0.07, 0.07, 0.69, 0.88).shell(0xd98be0, 0.637, -0.65, -0.25, 0.73, 0.8);
        b.pair(s => { b.disc(WHITE, 0.2, 0.1, s * 0.54, -0.08, 0); b.disc(0xffa51f, 0.155, 0.13, s * 0.55, -0.08, 0); b.disc(0xffdc55, 0.085, 0.15, s * 0.555, -0.08, 0, 5); });
    },
    3(b) {                                                    // 검은 후드 + 은발
        const H = 0x201f2b, T = 0xc9c2ee, S = 0xd5d0ea;
        const p0 = 0.88, t0 = 0.86, t1 = 2.55, r = 0.63;
        b.shell(H, r, p0, Math.PI * 2 - p0, 0, t1).shell(H, r, -p0 - 0.01, p0 + 0.01, 0, t0);
        b.ball(H, 0.5, 0, 0.2, -0.2, 1, 0.98, 1.06).ball(H, 0.3, 0, 0.42, -0.4, 1, 0.85, 1.05);
        const rim = [];
        for (let i = 0; i <= 8; i++) rim.push(onHead(r + 0.01, -p0 + p0 * 2 * i / 8, t0));
        for (let i = 1; i <= 8; i++) rim.push(onHead(r + 0.01, p0 * (i < 7 ? 1 : 1 - (i - 6) * 0.2), t0 + (t1 - t0) * i / 8));
        for (let i = 8; i >= 1; i--) rim.push(onHead(r + 0.01, -p0 * (i < 7 ? 1 : 1 - (i - 6) * 0.2), t0 + (t1 - t0) * i / 8));
        b.add(T, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 72, 0.05, 7, true));
        b.shell(S, 0.51, -0.95, 0.95, 0.5, 1.12);
        [-0.8, -0.52, -0.24, 0.06, 0.36, 0.7].forEach((p, i) => { const h = onHead(0.5, p, 1.08 + (i === 2 ? 0.14 : 0)); b.ball(i % 2 ? 0xbdb6dc : S, 0.12, h.x, h.y, h.z, 0.8, 1.6, 0.55, 0, 0.35 - i * 0.05); });
        b.sides(0x9a4dff, 0.637, 1.75, 2.35, 1.15, 1.27);
    }
};
const WEAR = {   // 몸통, 소매, 장갑, 바지, 신발, 신발 포인트, 밑단
    1: { top: 0x1c4fe0, arm: 0x1c4fe0, cuff: WHITE, hand: WHITE, leg: BLACK, shoe: 0x1c3fae, toe: WHITE, accent: 0xffb91f, hem: WHITE },
    2: { top: 0xf77fb2, arm: WHITE, cuff: 0xf0569c, hand: 0xffd9c2, leg: BLACK, shoe: WHITE, toe: 0xf77fb2, accent: 0xffffff, hem: WHITE, bare: true },
    3: { top: 0x23222f, arm: 0x23222f, cuff: 0x9a4dff, hand: 0x17161f, leg: 0x1d1c27, shoe: 0x23222f, toe: 0xc9c2ee, accent: 0x9a4dff, hem: 0xc9c2ee }
};
/* 자세: 골반이 원점. 앉기/오토바이는 골반을 좌석에 맞춰 놓는다 */
const POSES = {
    stand: { lean: 0, head: [0, 0.92, 0], elbow: [0.38, 0.12, 0.02], hand: [0.45, -0.1, 0.08], knee: [0.13, -0.26, 0.02], foot: [0.15, -0.48, 0.02] },
    sit: { lean: 0, head: [0, 0.9, 0.03], elbow: [0.4, 0.14, 0.22], hand: [0.19, 0.2, 0.52], knee: [0.16, 0.04, 0.42] },
    bike: { lean: 0.72, head: [0, 0.7, 0.5], elbow: [0.44, 0.1, 0.6], hand: [0.42, 0.06, 0.96], knee: [0.34, -0.06, 0.42], foot: [0.3, -0.56, 0.02] }
};

const cache = {};
let clayMat = null;
function parts(id, pose) {
    const key = id + pose;
    if (cache[key]) return cache[key];
    const P = POSES[pose], w = WEAR[id], b = new Clay();
    const headM = new THREE.Matrix4().makeTranslation(...P.head), torsoM = new THREE.Matrix4().makeRotationX(P.lean);
    // 몸통
    b.m.copy(torsoM);
    b.add(w.top, new THREE.CylinderGeometry(0.2, 0.27, 0.4, 18), 0, 0.23, 0, 0, 0, 0, 1, 1, 0.82).ball(w.top, 0.2, 0, 0.42, 0, 1.12, 0.5, 0.86);
    b.add(w.hem, new THREE.CylinderGeometry(0.275, 0.28, 0.06, 18), 0, 0.05, 0, 0, 0, 0, 1, 1, 0.84).ball(w.leg, 0.24, 0, -0.02, 0, 1, 0.7, 0.85);
    b.box(id === 3 ? 0xc9c2ee : WHITE, 0.03, 0.34, 0.02, 0, 0.23, 0.2, -0.14);
    if (id === 2) { b.box(WHITE, 0.17, 0.16, 0.02, 0, 0.14, 0.212, -0.14); b.add(WHITE, new THREE.CylinderGeometry(0.075, 0.075, 0.02, 5), 0, 0.28, -0.205, Math.PI / 2 + 0.14); }
    else [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]].forEach(([x, y]) => { const c = id === 1 ? WHITE : 0x9a4dff; b.box(c, 0.05, 0.05, 0.02, -0.1 + x * 0.05, 0.28 + y * 0.05, 0.2 - y * 0.008, -0.14).box(c, 0.06, 0.06, 0.02, x * 0.06, 0.28 + y * 0.06, -0.2 + y * 0.008, 0.14); });
    b.add(w.hem, new THREE.TorusGeometry(0.15, 0.045, 8, 18), 0, 0.46, 0, Math.PI / 2);
    // 팔다리
    b.m.identity();
    const j = (p, s) => V(p[0] * s, p[1], p[2]);
    b.pair(s => {
        const sh = V(s * 0.23, 0.39, 0).applyMatrix4(torsoM), el = j(P.elbow, s), ha = j(P.hand, s), wr = el.clone().lerp(ha, 0.72);
        b.limb(w.arm, sh, el, 0.1, 0.085).limb(id === 1 ? WHITE : w.arm, el, wr, 0.085, 0.075).ball(w.cuff, 0.095, wr.x, wr.y, wr.z, 1, 0.8, 1).ball(w.hand, 0.115, ha.x, ha.y, ha.z);
        const hip = V(s * 0.12, -0.03, 0), kn = j(P.knee, s);
        b.limb(w.leg, hip, w.bare ? hip.clone().lerp(kn, 0.7) : kn, 0.13, 0.115);
        if (w.bare) b.limb(SKIN, hip, kn, 0.09, 0.08);
        if (P.foot) {
            const ft = j(P.foot, s);
            b.limb(w.bare ? SKIN : w.leg, kn, ft, w.bare ? 0.08 : 0.115, w.bare ? 0.08 : 0.125);
            b.ball(w.shoe, 0.155, ft.x, ft.y - 0.02, ft.z + 0.06, 0.95, 0.85, 1.35).ball(w.toe, 0.12, ft.x, ft.y - 0.03, ft.z + 0.19, 1.1, 0.75, 0.8);
            b.box(WHITE, 0.27, 0.06, 0.42, ft.x, ft.y - 0.13, ft.z + 0.07).box(w.accent, 0.29, 0.05, 0.16, ft.x, ft.y, ft.z - 0.02, 0.4);
        }
    });
    // 머리
    b.m.copy(headM);
    b.ball(SKIN, 0.475, 0, 0, 0, 1, 0.97, 1);
    HEADS[id](b);
    const geo = mergeGeometries(b.list);
    b.list.forEach(g => g.dispose());
    const faceGeo = new THREE.SphereGeometry(0.482, 28, 20, Math.PI / 2 - 1, 2, 0.95, 1.4).applyMatrix4(new THREE.Matrix4().makeScale(1, 0.97, 1)).applyMatrix4(headM);
    if (!clayMat) { clayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.02, side: THREE.DoubleSide }); clayMat.userData.shared = true; }
    const fk = 'face' + id;
    if (!cache[fk]) { cache[fk] = new THREE.MeshStandardMaterial({ map: faceTexture(id), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); cache[fk].userData.shared = true; }
    geo.userData.shared = faceGeo.userData.shared = true;
    return (cache[key] = { geo, faceGeo, face: cache[fk] });
}

/* pose: stand | sit | bike */
export function buildCharacter(id, pose = 'stand') {
    const p = parts(CHARS[id] ? id : 1, pose), g = new THREE.Group();
    const body = new THREE.Mesh(p.geo, clayMat);
    body.castShadow = true;
    g.add(body, new THREE.Mesh(p.faceGeo, p.face));
    return g;
}
