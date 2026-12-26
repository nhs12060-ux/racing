// 추가 캐릭터 2명: 유키(흰 고양이 후드 + 헤드폰) · 카르마(뿔 달린 검은 후드 코트). characters.js 의 도구를 받아 쓴다
import * as THREE from 'three';

const PI = Math.PI;

/* ───────── 얼굴: 반쯤 감은 차가운 눈 ───────── */
export function drawDuoFace(g, id) {
    const L = id === 6 ? { hi: '#8fe6ff', mid: '#1e86f5', lo: '#0b2f86', ink: '#1b2440', brow: '#2b3552', pupil: '#08205c' }
        : { hi: '#ff7a78', mid: '#e0162f', lo: '#560513', ink: '#140d1a', brow: '#1c1424', pupil: '#2e0009' };
    g.lineCap = g.lineJoin = 'round';
    const soft = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    soft(120, 272, 40, 'rgba(255,130,130,.26)'); soft(392, 272, 40, 'rgba(255,130,130,.26)');
    soft(256, 250, 10, 'rgba(222,140,110,.5)');
    [-1, 1].forEach(s => {
        const x = 256 + s * 98, y = 204;
        g.save(); g.translate(x, y); g.scale(s, 1);                          // +x 가 눈꼬리 쪽
        const eye = () => { g.beginPath(); g.moveTo(-48, -8); g.lineTo(50, -36); g.bezierCurveTo(58, -10, 54, 24, 36, 42); g.bezierCurveTo(18, 56, -18, 56, -32, 40); g.bezierCurveTo(-44, 26, -50, 8, -48, -8); g.closePath(); };
        eye(); g.fillStyle = '#fff'; g.fill();
        g.save(); eye(); g.clip();
        const ir = g.createLinearGradient(0, -36, 0, 52);
        ir.addColorStop(0, L.lo); ir.addColorStop(0.45, L.mid); ir.addColorStop(1, L.hi);
        g.beginPath(); g.ellipse(-2, 6, 33, 46, 0, 0, 7); g.fillStyle = ir; g.fill();
        g.lineWidth = 5; g.strokeStyle = L.lo; g.stroke();
        g.beginPath(); g.ellipse(-2, 4, 12, 22, 0, 0, 7); g.fillStyle = L.pupil; g.fill();
        g.beginPath(); g.ellipse(-2, 34, 19, 10, 0, 0, 7); g.fillStyle = 'rgba(255,255,255,.28)'; g.fill();
        g.beginPath(); g.moveTo(-60, -20); g.lineTo(60, -52); g.lineTo(60, -26); g.lineTo(-60, 6); g.closePath(); g.fillStyle = 'rgba(40,30,80,.28)'; g.fill();   // 눈꺼풀 그늘
        g.restore();
        g.fillStyle = L.ink; g.beginPath();                                  // 무겁게 내려온 윗눈꺼풀
        g.moveTo(-58, 2); g.lineTo(-54, -18); g.lineTo(54, -54); g.lineTo(76, -52); g.lineTo(64, -36); g.lineTo(68, -22); g.lineTo(54, -20); g.lineTo(50, -31); g.lineTo(-44, -4); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(-22, 51); g.quadraticCurveTo(6, 60, 30, 46); g.lineWidth = 3.5; g.strokeStyle = L.ink; g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
        g.fillStyle = L.brow; g.beginPath();                                 // 안쪽으로 찡그린 눈썹
        g.moveTo(-58, -28); g.lineTo(-52, -48); g.quadraticCurveTo(8, -70, 64, -98); g.quadraticCurveTo(76, -86, 68, -74); g.quadraticCurveTo(8, -44, -58, -28); g.closePath(); g.fill();
        g.restore();
        g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(x - 14, y - 8, 7, 9, -0.3, 0, 7); g.fill();
    });
    g.strokeStyle = '#8a4a44'; g.lineWidth = 5; g.beginPath(); g.moveTo(240, 305); g.quadraticCurveTo(256, 299, 272, 305); g.stroke();
}

export function duoParts({ V, mix, ss, onHead, onTorso, SKIN, tools }) {
    const { puck, ring, facing, cuff, poly, scaled } = tools;
    const WHITE = 0xf2f5ff, SHADE = 0xc3d0ee, BLUE = 0x1f62f0, DEEP = 0x173a9c, CYAN = 0x3fb8ff, NAVY = 0x141828, SILVER = 0xc6cad8, PANEL = 0xdfe7fb;
    const COAT = 0x1d1923, COAT2 = 0x2a2433, PURPLE = 0x7a3fc0, RED = 0xe31b3a, WINE = 0x8a1030, INK = 0x121016, GREY = 0x8f8d9c;
    const at = (a, c, k) => a.clone().lerp(c, k);
    const nest = (b, m, fn) => { const old = b.m.clone(); b.m.multiply(m); fn(); b.m.copy(old); };
    const move = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
    const hexagon = (r, k = 1) => Array.from({ length: 6 }, (_, i) => [Math.sin(i / 6 * PI * 2) * r * k, Math.cos(i / 6 * PI * 2) * r]);
    /* 테두리 선: 각도 p0→p1 을 따라 반지름 R, 높이 T 를 잇는 관 */
    const trim = (b, c, w, p0, p1, R, T, n = 48) => b.tube(c, Array.from({ length: n + 1 }, (_, i) => { const p = mix(p0, p1, i / n); return onHead(R(p, T(p)), p, T(p)); }), w, false, n * 2);
    /* 뾰족뾰족한 앞머리 한 가닥 [시작 p, 시작 t, 끝 p, 끝 t, 굵기, 색] */
    const bangs = (b, cols, r, list) => list.forEach(([p, t, q, e, w, d]) =>
        b.lock(cols[d], [onHead(r - 0.07, p, t), onHead(r + 0.03, mix(p, q, 0.3), mix(t, e, 0.4)), onHead(r + 0.04, mix(p, q, 0.65), mix(t, e, 0.74)), onHead(r, q, e)], [0.8, 0.95, 1, 0.88, 0.66, 0.38, 0.03].map(z => z * w), 0.4, 18));

    const heads = {
        6(b) {
            const edge = p => { const a = Math.abs(p); return a < 1.02 ? mix(0.66, 0.9, ss(0, 1.02, a)) : a < 1.32 ? mix(0.9, 1.95, ss(1.02, 1.32, a)) : mix(1.95, 2.42, ss(1.32, 2.2, a)); };
            const R = (p, t) => 0.605 + 0.035 * Math.exp(-(p * p) / 0.03) * ss(0.35, 0.66, t);
            // 후드 모자 (뒤까지 매끈하게 감싼다)
            b.fx(0.5).band(WHITE, R, -PI, PI, 0, edge, 96, 20);
            // 앞테: 한 겹 더 두꺼운 틀 + 파란 빛줄
            const R2 = (p, t) => R(p, t) + 0.026;
            b.fx(0.42).band(WHITE, R2, -1.3, 1.3, p => edge(p) - 0.21, p => edge(p) + 0.02, 48, 4);
            trim(b, WHITE, 0.03, -1.3, 1.3, R, p => edge(p) + 0.01);
            b.fx(0.3, 0.75); trim(b, BLUE, 0.013, -1.3, 1.3, (p, t) => R(p, t) + 0.022, p => edge(p) - 0.215);
            b.pair(s => b.fx(0.3, 0.5).band(BLUE, (p, t) => R2(p, t) + 0.006, s * 0.42, s * 0.62, p => edge(p) - 0.17, p => edge(p) - 0.05, 6, 2).fx(0.3, 0.8).band(CYAN, (p, t) => R2(p, t) + 0.006, s * 0.86, s * 1.0, p => edge(p) - 0.15, p => edge(p) - 0.06, 5, 2));
            // 뒤통수 이음선
            b.fx(0.6); trim(b, SHADE, 0.009, 1.5, PI * 2 - 1.5, () => 0.605, p => 1.52 - 0.14 * Math.cos(p - PI), 40);
            b.tube(SHADE, Array.from({ length: 14 }, (_, i) => onHead(0.605, PI, 0.1 + i * 0.098)), 0.007, false, 28);
            // 헝클어진 흰 앞머리
            b.fx(0.5).band(WHITE, 0.535, -PI, PI, 0.4, p => { const a = Math.abs(p); return a < 0.95 ? 0.95 : mix(0.95, 2.2, ss(0.95, 1.25, a)); }, 72, 12);
            bangs(b, [WHITE, SHADE, PANEL], 0.545, [[-0.98, 0.72, -1.06, 2.12, 0.15, 0], [-0.7, 0.62, -0.9, 1.86, 0.16, 2], [-0.42, 0.55, -0.62, 1.56, 0.18, 0], [-0.2, 0.52, -0.3, 1.7, 0.16, 2], [0.02, 0.5, 0.0, 1.5, 0.17, 0], [0.22, 0.52, 0.28, 1.72, 0.16, 0], [0.42, 0.55, 0.6, 1.54, 0.18, 2], [0.7, 0.62, 0.9, 1.84, 0.16, 0], [0.98, 0.72, 1.06, 2.14, 0.15, 2]]);
            b.pair(s => { b.lock(PANEL, [onHead(0.49, s * 1.05, 1.5), onHead(0.57, s * 1.05, 1.9), onHead(0.55, s * 0.94, 2.3)], [0.1, 0.12, 0.006], 0.5, 12); b.lock(WHITE, [onHead(0.5, s * 1.5, 1.95), onHead(0.57, s * 1.5, 2.25), V(s * 0.5, -0.5, 0.02)], [0.12, 0.14, 0.006], 0.55, 12); });
            [-0.9, -0.45, 0, 0.45, 0.9].forEach((o, i) => b.lock(i % 2 ? PANEL : WHITE, [onHead(0.5, PI + o, 1.95), onHead(0.6, PI + o, 2.28), onHead(0.58, PI + o * 0.95, 2.62)], [0.15, 0.18, 0.008], 0.5, 12));
            // 큼직하고 뾰족한 귀
            b.pair(s => {
                const ear = (g, h0, h1, a0, a1) => (u, v) => {
                    const h = mix(h0, h1, v), a = mix(a0, a1, u), k = Math.pow(Math.max(0, 1 - h), 0.86) * g;
                    return V(Math.cos(a) * 0.2 * k + s * h * h * 0.06, h * 0.41, Math.sin(a) * 0.13 * k + (a > 0 && a < PI ? -0.05 * Math.sin(a) * (1 - h) : 0) + (g > 1 ? 0.007 : 0));
                };
                nest(b, move(s * 0.37, 0.43, 0.04, 0.04, s * 0.24, -s * 0.36), () => {
                    b.fx(0.5).surf(WHITE, ear(1, -0.3, 1, 0, PI * 2), 28, 12);
                    b.fx(0.35, 0.35).surf(DEEP, ear(1.03, 0.08, 0.76, 0.88, PI - 0.88), 14, 10);
                    b.fx(0.3, 0.7).surf(BLUE, ear(1.07, 0.1, 0.62, 1.08, PI - 1.08), 14, 10);
                });
            });
            // 헤드폰: 검은 쿠션 → 흰 컵 → 파란 빛 고리 → 육각 문양
            b.pair(s => {
                const y = -0.1, z = 0.0;
                b.fx(0.6); puck(b, NAVY, 0.235, 0.46, 0.575, s, y, z);
                b.fx(0.28); puck(b, WHITE, 0.225, 0.55, 0.665, s, y, z, 0.045); puck(b, NAVY, 0.165, 0.63, 0.69, s, y, z, 0.02);
                b.fx(0.3, 0.9); ring(b, CYAN, 0.168, 0.016, s, 0.684, y, z);
                b.fx(0.3, 0.75).add(CYAN, poly(hexagon(0.075, 0.95), 0.014, 0.005), s * 0.69, y, z, 0, s * PI / 2, 0);
                b.fx(0.3).add(WHITE, poly(hexagon(0.125, 0.8), 0.03, 0.012), s * 0.615, 0.2, 0.06, 0, s * PI / 2, 0).fx(0.3, 0.6).add(BLUE, poly(hexagon(0.095, 0.8), 0.016, 0.006), s * 0.655, 0.2, 0.06, 0, s * PI / 2, 0).fx(0.3, 1).box(CYAN, 0.02, 0.04, 0.07, s * 0.685, 0.21, 0.06, 0.3);
                b.fx(0.5).limb(NAVY, V(s * 0.57, -0.3, 0.07), V(s * 0.45, -0.42, 0.2), 0.045, 0.035);
            });
        },
        7(b) {
            const H = 0x2b2135, H2 = 0x1c1524, HL = 0x4b3a5e;
            const edge = p => { const a = Math.abs(p); return a < 0.85 ? mix(0.6, 1.0, ss(0, 0.95, a)) + a * 0.05 : a < 1.3 ? mix(1.03, 2.42, ss(0.85, 1.3, a)) : mix(2.42, 2.55, ss(1.3, 2.4, a)); };
            const R = (p, t) => { const a = Math.abs(p); return 0.62 + 0.075 * Math.exp(-(p * p) / 0.05) * ss(0.25, 0.6, t) + 0.05 * ss(1.0, 1.9, t) * (1 - ss(1.5, 2.6, a)); };
            // 넓게 벌어진 후드
            b.fx(0.75).band(COAT2, R, -PI, PI, 0, edge, 100, 22);
            b.band(COAT, (p, t) => R(p, t) + 0.03, -1.36, 1.36, p => edge(p) - 0.24, p => edge(p) + 0.02, 60, 4);
            b.fx(0.6, 0.1).band(0x3a1230, (p, t) => R(p, t) - 0.03, -1.3, 1.3, p => edge(p) - 0.3, p => edge(p) + 0.015, 60, 4);
            b.fx(0.45, 0.35); trim(b, PURPLE, 0.018, -1.36, 1.36, (p, t) => R(p, t) + 0.012, p => edge(p) + 0.02);
            // 뒤쪽: 챙처럼 덮인 위판과 그 아래 그늘
            const brim = p => 1.62 + 0.28 * ss(0.2, 1.5, Math.abs(p - PI));
            b.fx(0.75).band(COAT2, (p, t) => 0.625 + 0.055 * ss(1.0, 1.75, t), 1.42, PI * 2 - 1.42, 0.7, brim, 60, 8);
            b.fx(0.45, 0.25); trim(b, 0x4d2c78, 0.014, 1.42, PI * 2 - 1.42, () => 0.678, brim);
            b.fx(0.5, 0.2); trim(b, PURPLE, 0.012, 1.4, PI * 2 - 1.4, p => R(p > PI ? p - PI * 2 : p, 2.4) + 0.004, p => edge(p > PI ? p - PI * 2 : p));
            b.fx(0.7).tube(COAT, Array.from({ length: 16 }, (_, i) => { const p = i < 5 ? 0 : PI, t = i < 5 ? 0.5 - i * 0.1 : (i - 4) * 0.13; return onHead(R(p, t) + (i < 5 ? 0.004 : 0.012), p, t); }), 0.008, false, 40);
            // 뒤통수의 회색 X
            facing(b, onHead(0.652, PI, 0.98), onHead(1, PI, 0.98), 0, () => b.fx(0.5, 0.15).box(GREY, 0.24, 0.026, 0.02, 0, 0, 0, 0, 0, 0.75).box(GREY, 0.24, 0.026, 0.02, 0, 0, 0, 0, 0, -0.75));
            // 붉은 뿔과 각진 받침
            b.pair(s => {
                b.fx(0.55).add(INK, new THREE.CylinderGeometry(0.095, 0.17, 0.22, 6), s * 0.47, 0.42, 0.08, 0.05, 0.3, -s * 0.85).add(COAT, new THREE.CylinderGeometry(0.12, 0.13, 0.07, 6), s * 0.55, 0.49, 0.085, 0.05, 0.3, -s * 0.75);
                b.fx(0.3, 0.25).lock(WINE, [V(s * 0.52, 0.45, 0.085), V(s * 0.61, 0.56, 0.085), V(s * 0.645, 0.68, 0.08)], [0.104, 0.1, 0.06], 0.85, 10, V(0, 0, 1));
                b.fx(0.28, 0.55).lock(0xff2747, [V(s * 0.602, 0.548, 0.085), V(s * 0.65, 0.66, 0.08), V(s * 0.65, 0.8, 0.06), V(s * 0.61, 0.93, 0.04)], [0.103, 0.09, 0.055, 0.003], 0.85, 14, V(0, 0, 1));
                // 옆 장식: 다이아몬드
                facing(b, V(s * 0.655, -0.03, 0.02), V(s, 0.02, 0), 0, () => {
                    b.fx(0.4).add(INK, poly(hexagon(0.17, 1), 0.035, 0.012)).fx(0.35, 0.3).add(PURPLE, poly(hexagon(0.135, 1), 0.012, 0.005), 0, 0, 0.036).fx(0.4).add(COAT, poly(hexagon(0.115, 1), 0.012, 0.004), 0, 0, 0.048);
                    b.fx(0.2, 0.2).add(0xe9ebf5, poly([[0, 0.088], [0.1, 0], [0, -0.088], [-0.1, 0]], 0.022, 0.008), 0, 0, 0.058).fx(0.3, 0.6).add(RED, poly([[0, 0.034], [0.036, 0], [0, -0.034], [-0.036, 0]], 0.012, 0.003), 0, 0, 0.088);
                    b.fx(0.3, 0.5).box(RED, 0.15, 0.024, 0.014, 0.02, 0.235, 0.0, -0.18, 0, 0.35).box(RED, 0.05, 0.022, 0.014, -0.1, 0.2, 0.0, -0.18, 0, 0.9);
                });
            });
            // 눈을 덮는 짙은 머리
            b.fx(0.42).band(H2, 0.53, -PI, PI, 0.3, p => { const a = Math.abs(p); return a < 0.95 ? 0.98 : mix(0.98, 2.2, ss(0.95, 1.25, a)); }, 72, 12);
            bangs(b, [H, H2, HL], 0.54, [[-1.0, 0.8, -1.06, 1.98, 0.14, 1], [-0.8, 0.66, -0.96, 1.86, 0.16, 0], [-0.5, 0.58, -0.7, 1.58, 0.18, 1], [-0.3, 0.5, -0.36, 1.64, 0.17, 0], [-0.06, 0.48, -0.08, 1.78, 0.15, 0], [0.16, 0.5, 0.16, 1.56, 0.17, 1], [0.38, 0.55, 0.46, 1.64, 0.18, 0], [0.66, 0.62, 0.8, 1.66, 0.17, 1], [0.86, 0.7, 1.0, 1.96, 0.15, 0], [1.02, 0.85, 1.08, 2.02, 0.13, 1]]);
            b.fx(0.25, 0.1).lock(HL, [onHead(0.6, -0.3, 0.9), onHead(0.612, -0.34, 1.05), onHead(0.605, -0.36, 1.2)], [0.006, 0.026, 0.006], 0.3, 8).lock(HL, [onHead(0.6, 0.4, 0.92), onHead(0.612, 0.43, 1.06), onHead(0.605, 0.46, 1.2)], [0.006, 0.026, 0.006], 0.3, 8);
            // 어깨로 삐져나온 머리끝
            b.fx(0.45).pair(s => { b.lock(H, [onHead(0.5, s * 1.1, 1.9), V(s * 0.47, -0.31, 0.2), V(s * 0.53, -0.38, 0.19), V(s * 0.62, -0.4, 0.17)], [0.08, 0.08, 0.055, 0.005], 0.55, 12); b.lock(H2, [onHead(0.49, s * 1.02, 1.8), V(s * 0.43, -0.28, 0.28), V(s * 0.4, -0.42, 0.29)], [0.075, 0.075, 0.005], 0.55, 12); });
        }
    };

    const wear = {
        6: { leg: NAVY, cloth: 0.6, collar: BLUE, bare: true },
        7: { leg: INK, cloth: 0.72, collar: GREY }
    };

    function torso(b, id, pose) {
        const all = (c, off, y0, y1) => b.patch(c, off, -PI, PI, y0, y1, 40, 8);
        const long = pose === 'stand' || pose === 'ride';
        b.fx(wear[id].cloth);
        if (id === 6) {
            // 남색 속옷과 몸판 줄
            all(NAVY, 0, 0.06, 0.47);
            b.fx(0.45).patch(0x2b3350, 0.006, -0.012, 0.012, 0.12, 0.42, 2, 5);
            b.pair(s => b.fx(0.35, 0.4).patch(BLUE, 0.007, s * 0.2, s * 0.42, p => 0.15 + (Math.abs(p) - 0.2) * 0.4, p => 0.2 + (Math.abs(p) - 0.2) * 0.4, 4, 1));
            // 활짝 연 흰 재킷: 아래로 퍼진다
            const op = 0.62, flare = y => 0.03 + 0.075 * ss(0.3, 0.02, y), jac = (c, off, p0, p1, y0, y1, n = 48, m = 8) => b.surf(c, (u, v) => { const p = mix(p0, p1, u), y = mix(y1, y0, v); return onTorso(p, Math.max(0, y), flare(y) + off + (y < 0 ? -y * 0.25 : 0)).setY(y); }, n, m);
            b.fx(0.55); jac(WHITE, 0, op, PI * 2 - op, -0.03, 0.46);
            jac(SHADE, -0.012, op + 0.02, PI * 2 - op - 0.02, -0.025, 0.3, 40, 4);
            b.fx(0.35, 0.6); jac(BLUE, 0.007, op, PI * 2 - op, -0.032, -0.004, 48, 1);
            b.pair(s => {
                const q = (a, c) => (s > 0 ? [a, c] : [PI * 2 - c, PI * 2 - a]);
                b.fx(0.35, 0.6); jac(BLUE, 0.008, ...q(op - 0.01, op + 0.07), -0.032, 0.42, 2, 8);
                b.fx(0.35, 0.35); jac(BLUE, 0.008, ...q(0.86, 1.12), 0.1, 0.17, 5, 2); jac(CYAN, 0.009, ...q(1.75, 2.15), 0.05, 0.11, 6, 2);
            });
            b.fx(0.35, 0.5); jac(BLUE, 0.008, PI - 0.2, PI + 0.2, 0.02, 0.05, 6, 1);
            // 도톰한 파란 목도리와 깃
            b.fx(0.6).add(BLUE, new THREE.TorusGeometry(0.165, 0.075, 12, 30), 0, 0.445, 0.01, PI / 2 + 0.08).add(DEEP, new THREE.TorusGeometry(0.15, 0.05, 10, 30), 0, 0.505, 0.0, PI / 2 + 0.04);
            b.add(WHITE, new THREE.TorusGeometry(0.225, 0.052, 12, 30, PI * 1.35), 0, 0.435, -0.03, PI / 2 + 0.14, 0, PI * 0.825);
            // 등에 늘어진 후드 (아래가 뾰족하다)
            b.lock(WHITE, [V(0, 0.45, -0.12), V(0, 0.38, -0.24), V(0, 0.27, -0.28), V(0, 0.16, -0.27)], [0.2, 0.235, 0.17, 0.01], 0.42, 16, V(1, 0, 0));
            b.fx(0.3, 0.7).box(CYAN, 0.2, 0.034, 0.03, 0, 0.44, -0.262, 0.2);
            // 허리띠와 버클, 옆에 늘어진 끈
            b.fx(0.45).patch(0x0d101c, 0.012, -PI, PI, 0.06, 0.112, 36, 2);
            b.fx(0.25).box(SILVER, 0.12, 0.075, 0.03, 0, 0.088, 0.252).fx(0.3, 0.5).box(BLUE, 0.07, 0.036, 0.034, 0, 0.088, 0.254);
            b.pair(s => b.fx(0.4).box(0x2b3350, 0.05, 0.07, 0.035, s * 0.14, 0.086, 0.225, 0, s * 0.55));
            if (long) b.fx(0.35, 0.45).limb(BLUE, V(0.24, 0.0, 0.2), V(0.3, -0.2, 0.22), 0.026, 0.024).box(CYAN, 0.05, 0.07, 0.03, 0.305, -0.24, 0.222, 0, 0, 0.25);
            // 반바지 허리
            b.fx(0.6).add(NAVY, new THREE.CylinderGeometry(0.262, 0.288, 0.14, 28, 1, true), 0, 0.0, 0, 0, 0, 0, 1, 1, 0.88);
        } else {
            all(INK, 0, 0.04, 0.47);
            b.fx(0.5).patch(COAT2, 0.008, -0.5, 0.5, 0.28, 0.4, 10, 3);
            // 어깨에서 비스듬히 멘 끈
            b.fx(0.45).surf(0x3a3444, (u, v) => { const p = mix(0.62, -0.62, u), y = mix(0.4, 0.16, u) + mix(0.022, -0.022, v); return onTorso(p, y, 0.018); }, 14, 1);
            b.fx(0.25).box(SILVER, 0.05, 0.05, 0.02, 0.015, 0.285, 0.236, -0.18, 0, 0.45);
            // 앞을 연 긴 코트: 허리 아래로 갈라지며 퍼진다
            const op = 0.5, bot = long ? -0.44 : -0.06, zig = p => { const k = Math.abs(((p - op) / (PI * 2 - op * 2) * 7) % 1 - 0.5) * 2; return 0.17 * k; };
            const rad = (p, y) => onTorso(p, Math.max(0.02, y), 0.03 + (y < 0.12 ? (0.12 - y) * 0.46 * (0.75 + 0.35 * ss(0.8, 2.4, Math.min(p, PI * 2 - p))) : 0)).setY(y);
            const low = p => bot + (long ? zig(p) + 0.1 * (1 - ss(0.5, 1.6, Math.min(p, PI * 2 - p))) : 0);
            b.fx(0.72).surf(COAT, (u, v) => { const p = mix(op, PI * 2 - op, u); return rad(p, mix(0.46, low(p), v)); }, 98, 14);
            // 밑단의 보라·붉은 테
            const hem = (c, w, o, g) => b.fx(0.4, g).surf(c, (u, v) => { const p = mix(op, PI * 2 - op, u), y = low(p) + mix(w, 0, v), q = rad(p, y); return V(q.x * (1 + o), y, q.z * (1 + o)); }, 98, 1);
            hem(PURPLE, 0.045, 0.016, 0.3); if (long) hem(RED, 0.018, 0.026, 0.35);
            b.pair(s => {
                const p0 = s > 0 ? op : PI * 2 - op;
                b.fx(0.4, 0.3).tube(PURPLE, Array.from({ length: 10 }, (_, i) => rad(p0, mix(0.42, low(p0), i / 9))), 0.013, false, 20);
                // 붉은 조각과 버클
                b.fx(0.35, 0.4).patch(RED, 0.042, s * 0.72, s * 0.86, p => 0.32 + (Math.abs(p) - 0.72) * 0.3, 0.385, 3, 2).patch(WINE, 0.042, s * 1.35, s * 1.75, p => 0.19 + (Math.abs(p) - 1.35) * 0.12, p => 0.24 + (Math.abs(p) - 1.35) * 0.02, 5, 1);
                b.fx(0.6).patch(COAT2, 0.045, s * 0.5, s * 0.72, 0.2, 0.41, 4, 5);
                if (long) { const q = rad(p0 + s * 0.12, -0.06); b.fx(0.25).add(SILVER, new THREE.TorusGeometry(0.032, 0.009, 6, 4), q.x, q.y, q.z + 0.03, 0, 0, PI / 4).box(SILVER, 0.018, 0.06, 0.012, q.x, q.y + 0.065, q.z + 0.03); }
            });
            // 등의 붉은 날개 문양
            const chev = (w, h, t) => [[0, -h], [w, h * 0.35], [w * 0.86, h * 0.35 + t], [0, -h + t * 1.5], [-w * 0.86, h * 0.35 + t], [-w, h * 0.35]];
            nest(b, move(0, 0.27, -0.245, -0.12, PI, 0), () => { b.fx(0.35, 0.6).add(RED, poly(chev(0.12, 0.1, 0.045), 0.01, 0.003), 0, 0.0, 0).add(RED, poly(chev(0.075, 0.055, 0.036), 0.01, 0.003), 0, 0.055, -0.006); });
            // 회색 깃과 어깨 망토
            b.fx(0.55).add(GREY, new THREE.TorusGeometry(0.135, 0.032, 10, 26), 0, 0.465, 0.012, PI / 2 + 0.12).add(COAT2, new THREE.TorusGeometry(0.175, 0.052, 10, 28, PI * 1.5), 0, 0.44, -0.01, PI / 2 + 0.1, 0, PI * 0.75);
            b.pair(s => b.fx(0.5).box(GREY, 0.075, 0.1, 0.02, s * 0.062, 0.405, 0.185, -0.45, s * 0.35, s * 0.4));
            // 허리띠
            b.fx(0.45).patch(0x2e2838, 0.016, -PI, PI, 0.05, 0.11, 36, 2);
            b.fx(0.2).add(SILVER, new THREE.TorusGeometry(0.055, 0.013, 6, 4), 0, 0.08, 0.262, 0, 0, PI / 4, 1.15, 0.95, 1).box(SILVER, 0.05, 0.014, 0.014, 0.014, 0.08, 0.266);
        }
    }

    /* 고양이 꼬리: 뒤에서 옆으로 늘어졌다가 끝이 살짝 들린다 */
    const tail = b => b.fx(0.5, 0.15).tube(BLUE, [V(0, -0.02, -0.24), V(0.07, -0.1, -0.38), V(0.17, -0.24, -0.45), V(0.3, -0.35, -0.44), V(0.42, -0.36, -0.4)], 0.06, false, 32).fx(0.45, 0.35).tube(0x63b4ff, [V(0.41, -0.362, -0.402), V(0.48, -0.34, -0.375), V(0.53, -0.29, -0.35)], 0.063, false, 12).ball(0x63b4ff, 0.063, 0.53, -0.29, -0.35);

    function sleeve(b, id, sh, el, wr, s) {
        b.fx(wear[id].cloth);
        if (id === 6) {
            // 풍성한 흰 소매 + 파란 완장
            b.limb(WHITE, sh, at(sh, el, 0.5), 0.125, 0.128).fx(0.45, 0.25).limb(BLUE, at(sh, el, 0.46), at(sh, el, 0.72), 0.134, 0.136, false).fx(0.3, 0.8); cuff(b, CYAN, sh, el, 0.6, 0.13, 0.012);
            b.fx(0.55).limb(WHITE, at(sh, el, 0.78), at(el, wr, 0.42), 0.138, 0.148).fx(0.35, 0.6); cuff(b, BLUE, el, wr, 0.5, 0.136, 0.018);
            b.fx(0.55).limb(NAVY, at(el, wr, 0.4), at(el, wr, 1.0), 0.1, 0.108).fx(0.35, 0.6); cuff(b, BLUE, el, wr, 0.92, 0.106, 0.014);
        } else {
            b.limb(COAT, sh, el, 0.128, 0.122).limb(COAT, el, at(el, wr, 0.45), 0.122, 0.128);
            // 어깨 덧판과 붉은 틈
            b.fx(0.6).limb(COAT2, sh, at(sh, el, 0.4), 0.142, 0.15).fx(0.4, 0.3); cuff(b, PURPLE, sh, el, 0.46, 0.142, 0.012);
            const m = at(sh, el, 0.78); b.fx(0.35, 0.5).box(RED, 0.03, 0.075, 0.05, m.x + s * 0.115, m.y + 0.035, m.z + 0.02, 0.3, 0, s * 0.5);
            // 접어 올린 흰 소매단
            b.fx(0.6).limb(0xd9dbe6, at(el, wr, 0.48), at(el, wr, 0.82), 0.142, 0.146); b.fx(0.6); cuff(b, GREY, el, wr, 0.5, 0.138, 0.016);
            b.fx(0.55).limb(INK, at(el, wr, 0.8), wr, 0.1, 0.1);
        }
    }

    /* 손가락 끝이 나온 검은 장갑 */
    function hand(b, id, p, dir, s) {
        const c = id === 6 ? NAVY : INK, k = 1.24, d = dir.clone().normalize(), up = Math.abs(d.y) > 0.8 ? V(0, 0, 1) : V(0, 1, 0);
        const side = up.clone().cross(d).normalize(), n = d.clone().cross(side).normalize();
        const q = (f, w, h) => p.clone().addScaledVector(d, f * k).addScaledVector(side, w * k).addScaledVector(n, h * k), o = q(0.01, 0, 0.005);
        b.fx(0.5).ball(c, 0.11 * k, o.x, o.y, o.z);
        for (let i = 0; i < 4; i++) { const w = (i - 1.5) * 0.05; b.fx(0.5).limb(c, q(0.07, w, 0.045), q(0.112, w, -0.005), 0.036 * k, 0.037 * k).fx(0.55).limb(SKIN, q(0.112, w, -0.012), q(0.078, w, -0.07), 0.034 * k, 0.031 * k); }
        b.fx(0.5).limb(c, q(0.01, -s * 0.085, -0.04), q(0.055, -s * 0.07, -0.075), 0.04 * k, 0.038 * k).fx(0.55).limb(SKIN, q(0.055, -s * 0.07, -0.075), q(0.088, -s * 0.05, -0.1), 0.034 * k, 0.032 * k);
        const g = q(0.02, 0, 0.098); if (id === 6) b.fx(0.3, 0.7).ball(CYAN, 0.045, g.x, g.y, g.z, 1, 0.7, 1); else b.fx(0.35, 0.35).ball(WINE, 0.042, g.x, g.y, g.z, 1, 0.7, 1);
    }

    function shoe(b, id, x, y, z, s) {
        const cat = id === 6;
        scaled(b, 1.12, V(x, y - 0.153, z), () => {
            const out = new THREE.Shape();
            out.moveTo(-0.115, -0.17); out.bezierCurveTo(-0.14, -0.02, -0.17, 0.12, -0.152, 0.24); out.bezierCurveTo(-0.12, 0.37, 0.12, 0.37, 0.152, 0.24); out.bezierCurveTo(0.17, 0.12, 0.14, -0.02, 0.115, -0.17); out.bezierCurveTo(0.08, -0.23, -0.08, -0.23, -0.115, -0.17);
            const slab = d => new THREE.ExtrudeGeometry(out, { depth: d, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 8 }).rotateX(PI / 2);
            // 두툼한 밑창
            b.fx(0.45, cat ? 0.25 : 0).add(cat ? 0x8fd0ff : 0x6d6a78, slab(0.022), x, y - 0.117, z).fx(0.5).add(cat ? WHITE : 0xa3a1ae, slab(0.04), x, y - 0.066, z);
            const up = cat ? 0x1d2747 : INK;
            b.fx(0.5).ball(up, 0.152, x, y + 0.002, z - 0.03, 0.94, 0.86, 1.05).ball(up, 0.145, x, y - 0.03, z + 0.13, 1.0, 0.7, 1.12);
            b.ball(cat ? WHITE : 0x2b2533, 0.128, x, y - 0.05, z + 0.21, 1.0, 0.56, 0.86);
            // 끈과 색 조각
            [0, 1, 2].forEach(i => b.fx(0.4, cat ? 0.2 : 0.35).box(cat ? (i === 1 ? BLUE : WHITE) : RED, 0.16 - i * 0.012, 0.022, 0.034, x, y + 0.088 - i * 0.027, z + 0.085 + i * 0.052, 0.5));
            [-1, 1].forEach(q => { b.fx(0.4, 0.3).box(cat ? BLUE : WINE, 0.024, 0.07, 0.12, x + q * 0.138, y - 0.01, z - 0.02, 0.35); if (cat) b.box(WHITE, 0.022, 0.035, 0.13, x + q * 0.142, y - 0.035, z + 0.08, 0.2); });
            b.fx(0.4, 0.3).box(cat ? BLUE : RED, 0.11, 0.12, 0.03, x, y + 0.01, z - 0.185);
            // 발목 목
            b.fx(0.55).limb(up, V(x, y + 0.03, z - 0.035), V(x, y + 0.13, z - 0.035), 0.12, 0.118, false);
        });
        // 발목 버클 띠
        b.fx(0.5).add(cat ? PANEL : 0x34303e, new THREE.CylinderGeometry(0.146, 0.156, 0.1, 24), x, y + 0.15, z - 0.045).fx(0.4, cat ? 0.5 : 0.3).add(cat ? BLUE : PURPLE, new THREE.TorusGeometry(0.143, 0.012, 6, 28), x, y + 0.2, z - 0.045, PI / 2);
        if (cat) b.fx(0.4).box(0x1d2747, 0.13, 0.1, 0.05, x, y + 0.155, z + 0.108).fx(0.3, 0.8).box(CYAN, 0.06, 0.04, 0.054, x, y + 0.16, z + 0.111);
        else b.fx(0.2).add(SILVER, new THREE.TorusGeometry(0.058, 0.014, 6, 4), x + s * 0.02, y + 0.152, z + 0.115, 0, 0, PI / 4, 1.1, 0.9, 1).box(SILVER, 0.05, 0.014, 0.014, x + s * 0.03, y + 0.152, z + 0.119);
    }

    function leg(b, id, hip, kn, ft) {
        b.fx(wear[id].cloth);
        if (id === 6) {
            // 짧은 반바지 → 맨다리 → 흰 보호대
            b.limb(NAVY, hip, at(hip, kn, 0.62), 0.142, 0.15).fx(0.35, 0.6); cuff(b, BLUE, hip, kn, 0.66, 0.15, 0.014);
            b.fx(0.55).limb(SKIN, hip, kn, 0.094, 0.086);
            if (ft) b.limb(SKIN, kn, at(kn, ft, 0.8), 0.086, 0.08).fx(0.55).limb(WHITE, at(kn, ft, 0.42), at(kn, ft, 0.85), 0.112, 0.12);
        } else {
            b.limb(INK, hip, kn, 0.13, 0.115).fx(0.6);
            if (ft) b.limb(INK, kn, at(kn, ft, 0.8), 0.115, 0.118);
            b.fx(0.5); cuff(b, 0x34303e, hip, kn, 0.55, 0.126, 0.02);
        }
    }
    const spread = { 6: 0.06, 7: 0.06 };
    return { heads, wear, torso, sleeve, hand, shoe, leg, tail, spread };
}
