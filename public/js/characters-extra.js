// 추가 캐릭터 2명: 카이(파란 머리 + 헤드폰) · 미유(고양이 모자 + 고글). characters.js 의 도구를 받아 쓴다
import * as THREE from 'three';

const PI = Math.PI;

/* ───────── 얼굴 ───────── */
export function drawExtraFace(g, id) {
    const boy = id === 4;
    const L = boy ? { hi: '#6d7396', mid: '#3d4262', lo: '#1c1f35', ink: '#11121f', brow: '#12132a', pupil: '#0b0c17' }
        : { hi: '#ff62cf', mid: '#c71f9c', lo: '#5b0c52', ink: '#241026', brow: '#c065b4', pupil: '#3a0634' };
    g.lineCap = g.lineJoin = 'round';
    const soft = (x, y, r, col) => { const q = g.createRadialGradient(x, y, 1, x, y, r); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    if (!boy) { soft(112, 268, 44, 'rgba(255,120,150,.38)'); soft(400, 268, 44, 'rgba(255,120,150,.38)'); }
    soft(256, 248, 10, 'rgba(222,140,110,.5)');
    [-1, 1].forEach(s => {
        const x = 256 + s * 98, y = 198;
        g.save(); g.translate(x, y); g.scale(s, 1);                          // +x 가 눈꼬리 쪽
        const eye = () => {
            g.beginPath();
            if (boy) { g.moveTo(-44, -14); g.lineTo(46, -50); g.bezierCurveTo(56, -20, 54, 22, 38, 42); g.bezierCurveTo(22, 58, -16, 58, -30, 40); g.bezierCurveTo(-42, 24, -46, 4, -44, -14); }
            else { g.moveTo(-42, 2); g.bezierCurveTo(-40, -34, -14, -56, 14, -58); g.bezierCurveTo(42, -60, 56, -36, 54, -4); g.bezierCurveTo(50, 40, 28, 58, 4, 58); g.bezierCurveTo(-24, 58, -42, 34, -42, 2); }
            g.closePath();
        };
        eye(); g.fillStyle = '#fff'; g.fill();
        g.save(); eye(); g.clip();
        soft(4, -56, 60, 'rgba(90,80,130,.5)');
        const ir = g.createLinearGradient(0, -48, 0, 54);
        ir.addColorStop(0, L.lo); ir.addColorStop(0.5, L.mid); ir.addColorStop(1, L.hi);
        g.beginPath(); g.ellipse(-4, 3, boy ? 31 : 35, boy ? 48 : 52, 0, 0, 7); g.fillStyle = ir; g.fill();
        g.lineWidth = 5; g.strokeStyle = L.lo; g.stroke();
        g.beginPath(); g.ellipse(-4, 0, boy ? 12 : 11, boy ? 23 : 27, 0, 0, 7); g.fillStyle = L.pupil; g.fill();
        g.beginPath(); g.ellipse(-4, 34, 20, 10, 0, 0, 7); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill();
        g.restore();
        g.fillStyle = L.ink; g.beginPath();
        if (boy) {                                                          // 굵고 곧은 윗눈꺼풀
            g.moveTo(-56, -8); g.lineTo(-48, -26); g.lineTo(52, -66); g.lineTo(68, -58); g.lineTo(58, -32); g.lineTo(46, -44); g.lineTo(-42, -10); g.closePath(); g.fill();
        } else {                                                            // 고양이 눈꼬리
            g.moveTo(-50, 6); g.bezierCurveTo(-48, -44, -18, -72, 16, -74); g.bezierCurveTo(44, -74, 60, -56, 86, -60);
            g.bezierCurveTo(78, -46, 72, -40, 64, -34); g.lineTo(80, -30); g.bezierCurveTo(70, -20, 62, -16, 56, -4);
            g.bezierCurveTo(56, -34, 40, -52, 12, -51); g.bezierCurveTo(-14, -49, -36, -30, -42, 4); g.closePath(); g.fill();
        }
        g.beginPath(); g.moveTo(-20, boy ? 52 : 58); g.quadraticCurveTo(6, 64, 32, boy ? 47 : 48); g.lineWidth = 3.5; g.strokeStyle = L.ink; g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
        g.fillStyle = L.brow; g.beginPath();
        if (boy) { g.moveTo(-62, -32); g.lineTo(-54, -58); g.quadraticCurveTo(10, -84, 66, -112); g.quadraticCurveTo(80, -98, 72, -84); g.quadraticCurveTo(8, -56, -62, -32); }
        else { g.moveTo(-50, -66); g.quadraticCurveTo(0, -90, 54, -104); g.quadraticCurveTo(6, -80, -46, -56); }
        g.closePath(); g.fill();
        g.restore();
        g.fillStyle = 'rgba(255,255,255,.95)';                              // 두 눈 모두 같은 쪽에서 빛난다
        g.beginPath(); g.ellipse(x - 15, y - 20, boy ? 7 : 10, boy ? 10 : 14, -0.3, 0, 7); g.fill();
        if (!boy) { g.beginPath(); g.arc(x + 12, y + 26, 5, 0, 7); g.fill(); }
    });
    g.strokeStyle = boy ? '#7a3f34' : '#a03c5a'; g.lineWidth = 6; g.beginPath();
    if (boy) { g.moveTo(236, 304); g.quadraticCurveTo(256, 295, 276, 304); } else { g.moveTo(230, 296); g.quadraticCurveTo(258, 313, 284, 292); }
    g.stroke();
}

/* characters.js 가 넘겨주는 도구 */
export function extraParts({ V, mix, ss, curve, onHead, onTorso, SKIN, WHITE, BLACK }) {
    const NAVY = 0x14161f, BLUE = 0x1a62ee, DEEP = 0x123aa8, CYAN = 0x35e4ff, SILVER = 0xc9d2e4;
    const PINK = 0xf08fd8, ROSE = 0xff5fa8, COAL = 0x1f1f29, SNOW = 0xfaf5fb, STEEL = 0x74778a;

    /* 모서리가 둥근 원판. 귀 쪽(±x)을 향한다 */
    const puck = (b, c, r, x0, x1, s, y, z, bevel = 0.02) => {
        const p = [[0, x0], [r, x0], [r, x1 - bevel], [r - bevel * 0.35, x1 - bevel * 0.35], [r - bevel, x1], [0, x1]].map(q => new THREE.Vector2(q[0], q[1]));
        return b.add(c, new THREE.LatheGeometry(p, 36), 0, y, z, 0, 0, -s * PI / 2);
    };
    const ring = (b, c, r, w, s, x, y, z) => b.add(c, new THREE.TorusGeometry(r, w, 8, 36), s * x, y, z, 0, PI / 2, 0);
    /* 방향 n 을 바라보는 작은 좌표계 안에서 그린다 */
    const facing = (b, pos, n, roll, fn) => {
        const old = b.m.clone(), z = n.clone().normalize(), x = (Math.abs(z.y) > 0.95 ? V(0, 0, -1) : V(0, 1, 0)).cross(z).normalize(), y = z.clone().cross(x);
        b.m.multiply(new THREE.Matrix4().makeBasis(x, y, z).setPosition(pos)).multiply(new THREE.Matrix4().makeRotationZ(roll));
        fn(); b.m.copy(old);
    };
    /* 팔다리에 두르는 띠 */
    const cuff = (b, c, a, e, k, r, w) => facing(b, a.clone().lerp(e, k), e.clone().sub(a), 0, () => b.add(c, new THREE.TorusGeometry(r, w, 8, 30), 0, 0, 0));
    const poly = (pts, depth, bevel = 0.008) => {
        const s = new THREE.Shape(); pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 });
    };
    /* (cx,cy,cz) 를 기준으로 크기를 키워 그린다 */
    const scaled = (b, k, c, fn) => { const old = b.m.clone(); b.m.multiply(new THREE.Matrix4().makeTranslation(c.x, c.y, c.z)).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z)); fn(); b.m.copy(old); };

    const heads = {
        4(b) {
            const H = 0x1d2c84, H2 = 0x172469, HL = 0x3258d2, r = 0.535;
            const edge = p => { const a = Math.abs(p); return a < 1.0 ? 0.98 : a < 1.35 ? mix(0.98, 2.0, ss(1.0, 1.35, a)) : mix(2.0, 2.4, ss(1.35, PI, a)); };
            b.fx(0.42).band(H, r, -PI, PI, 0, edge, 72, 16);
            // 앞머리: 오른쪽 위 가르마에서 왼쪽으로 크게 쓸어내린다
            [[-0.7, 0.42, -1.2, 1.98, 0.16, 0], [-0.5, 0.4, -0.98, 1.74, 0.19, 1], [-0.2, 0.4, -0.66, 1.62, 0.22, 0], [0.06, 0.42, -0.2, 1.68, 0.22, 0], [0.34, 0.5, 0.16, 1.48, 0.18, 1], [0.66, 0.55, 0.56, 1.22, 0.18, 0], [0.9, 0.62, 0.9, 1.36, 0.16, 0], [1.08, 0.85, 1.1, 1.9, 0.13, 1]].forEach(([p, t, q, e, w, d]) =>
                b.lock(d ? H2 : H, [onHead(0.46, p, t), onHead(0.57, mix(p, q, 0.25), mix(t, e, 0.4)), onHead(0.585, mix(p, q, 0.6), mix(t, e, 0.72)), onHead(0.54, q, e)], [0.8, 0.95, 1, 0.9, 0.7, 0.42, 0.03].map(q => q * w), 0.4, 18));
            // 윤기
            b.fx(0.25, 0.12).lock(HL, [onHead(0.64, 0.06, 0.66), onHead(0.672, -0.06, 0.84), onHead(0.672, -0.2, 1.04)], [0.008, 0.075, 0.008], 0.3, 8).lock(HL, [onHead(0.63, -0.44, 0.74), onHead(0.66, -0.56, 0.9), onHead(0.655, -0.66, 1.06)], [0.006, 0.03, 0.006], 0.3, 8);
            // 위로 뻗친 머리카락: [뿌리, 중간, 끝, 굵기]
            b.fx(0.42);
            [[[0.02, 0.2, 0.12], [-0.05, 0.56, 0.12], [-0.06, 0.76, 0.08], [0.04, 0.93, 0.02], 0.25, 0],
            [[-0.14, 0.2, 0.12], [-0.38, 0.46, 0.14], [-0.54, 0.58, 0.1], [-0.62, 0.78, 0.04], 0.23, 0],
            [[-0.2, 0.08, -0.1], [-0.5, 0.2, -0.16], [-0.62, 0.23, -0.2], [-0.74, 0.37, -0.24], 0.21, 1],
            [[-0.2, -0.05, -0.24], [-0.44, -0.08, -0.32], [-0.56, -0.08, -0.37], [-0.68, 0.02, -0.4], 0.2, 0],
            [[0.14, 0.2, -0.06], [0.34, 0.5, -0.12], [0.46, 0.64, -0.16], [0.5, 0.84, -0.2], 0.22, 0],
            [[0.2, 0.1, -0.2], [0.48, 0.24, -0.28], [0.6, 0.29, -0.32], [0.7, 0.44, -0.34], 0.21, 1],
            [[0.2, -0.05, -0.26], [0.44, -0.08, -0.34], [0.56, -0.08, -0.38], [0.68, 0.02, -0.4], 0.2, 0],
            [[0.0, 0.2, -0.16], [0.0, 0.46, -0.32], [-0.03, 0.56, -0.43], [-0.08, 0.68, -0.52], 0.26, 1],
            [[-0.14, 0.14, -0.2], [-0.3, 0.32, -0.4], [-0.38, 0.4, -0.48], [-0.48, 0.5, -0.54], 0.25, 0],
            [[0.14, 0.14, -0.24], [0.26, 0.28, -0.44], [0.33, 0.35, -0.53], [0.42, 0.47, -0.58], 0.25, 0],
            [[0.0, 0.02, -0.26], [-0.04, 0.08, -0.5], [-0.05, 0.12, -0.6], [-0.08, 0.22, -0.68], 0.25, 0]].forEach(([a, m, n, e, w, d]) => {
                const dir = V(...e).sub(V(...a)).normalize(), fix = Math.abs(dir.z) > 0.6 ? V(1, 0, 0) : dir.clone().cross(V(0, 0, 1)).normalize();
                b.lock(d ? H2 : H, [V(...a), V(...m), V(...n), V(...e)], [1, 0.97, 0.88, 0.74, 0.55, 0.32, 0.03].map(q => q * w), 0.66, 18, fix);
            });
            // 뒷머리: 겹겹이 내려오는 끝
            [-0.95, -0.55, -0.18, 0.18, 0.55, 0.95].forEach((o, i) => b.lock(i % 2 ? H2 : H, [onHead(0.46, PI + o * 0.9, 1.3), onHead(0.585, PI + o, 1.85), onHead(0.55, PI + o * 0.95, 2.25), onHead(0.58, PI + o * 0.9, 2.5)], [0.16, 0.19, 0.12, 0.006], 0.5, 14));
            [-0.6, 0, 0.6].forEach((o, i) => b.lock(i % 2 ? H : H2, [onHead(0.46, PI + o, 0.9), onHead(0.6, PI + o * 1.05, 1.4), onHead(0.62, PI + o * 1.1, 1.8)], [0.17, 0.19, 0.006], 0.45, 12));
            // 헤드폰
            b.fx(0.28).add(WHITE, new THREE.TorusGeometry(0.635, 0.036, 8, 40, PI), 0, 0, -0.02, 0, 0, 0, 1, 1.02, 2.5);
            b.add(SILVER, new THREE.TorusGeometry(0.662, 0.022, 8, 48, PI * 0.62), 0, 0, -0.02, 0, 0, PI * 0.19, 1, 1.02, 2.2);
            b.pair(s => {
                [[0.075, 1], [-0.115, 1]].forEach(([z]) => b.fx(0.3).add(BLUE, new THREE.TorusGeometry(0.64, 0.018, 8, 40, 1.2), 0, 0, z, 0, s > 0 ? 0 : PI, 0));
                b.fx(0.3).box(BLUE, 0.075, 0.15, 0.2, s * 0.625, 0.17, -0.02, 0, 0, s * 0.26).fx(0.25, 0.9).box(CYAN, 0.02, 0.07, 0.11, s * 0.668, 0.18, -0.02, 0, 0, s * 0.26);
                const y = -0.07, z = -0.01;
                b.fx(0.6); puck(b, 0x23305e, 0.2, 0.44, 0.52, s, y, z);
                b.fx(0.25); puck(b, WHITE, 0.245, 0.5, 0.63, s, y, z, 0.05); puck(b, BLUE, 0.2, 0.6, 0.66, s, y, z, 0.03); puck(b, 0x0d2370, 0.15, 0.63, 0.672, s, y, z, 0.012);
                b.fx(0.3, 1.0); ring(b, CYAN, 0.15, 0.012, s, 0.668, y, z);
                const arrow = [[-0.085, -0.03], [-0.02, 0.03], [-0.05, 0.065], [0.075, 0.075], [0.065, -0.05], [0.035, -0.02], [-0.03, -0.085]];
                b.fx(0.3, 1.1).add(CYAN, poly(arrow, 0.012, 0.004), s * 0.672, y, z, 0, s * PI / 2, 0);
            });
        },
        5(b) {
            const P = PINK, D = 0xdc74c6, H = 0xffb4ea;
            // 단발: 볼 옆으로 부풀었다가 안으로 말린다
            const bob = (p, t) => 0.5 + 0.12 * ss(1.35, 1.95, t) - 0.07 * ss(2.15, 2.5, t) + 0.01 * Math.sin(p * 11) * Math.sin(t);
            const hem = p => { const a = Math.abs(p); return a < 0.95 ? 1.0 : mix(1.0, 2.42, ss(0.95, 1.2, a)); };
            b.fx(0.45).band(P, bob, -PI, PI, 0.5, hem, 84, 18);
            [-1.35, -0.8, -0.28, 0.28, 0.8, 1.35].forEach((o, i) => b.lock(i % 2 ? D : P, [onHead(0.48, PI + o, 1.6), onHead(Math.abs(o) > 1 ? 0.54 : 0.61, PI + o, 1.98), onHead(0.55, PI + o * 0.96, 2.4), onHead(0.44, PI + o * 0.85, 2.66)], [0.12, Math.abs(o) > 1 ? 0.13 : 0.2, 0.14, 0.01], 0.5, 14));
            // 앞머리
            [[-0.8, -1.04, 1.85, 0.15, 0], [-0.52, -0.84, 1.66, 0.18, 1], [-0.24, -0.5, 1.5, 0.18, 0], [0.02, 0.03, 1.62, 0.19, 2], [0.28, 0.5, 1.5, 0.18, 0], [0.54, 0.84, 1.66, 0.18, 1], [0.8, 1.04, 1.85, 0.15, 0]].forEach(([p, q, e, w, d]) =>
                b.lock([P, D, H][d], [onHead(0.47, p * 0.9, 0.84), onHead(0.545, mix(p, q, 0.4), 1.16), onHead(0.55, mix(p, q, 0.75), mix(1.16, e, 0.6)), onHead(0.525, q, e)], [0.8, 0.95, 1, 0.9, 0.7, 0.42, 0.03].map(z => z * w), 0.36, 16));
            // 볼 옆으로 내려오는 머리와 바깥으로 뻗친 끝
            b.pair(s => {
                b.lock(P, [onHead(0.5, s * 0.98, 1.25), onHead(0.565, s * 1.0, 1.7), onHead(0.57, s * 0.92, 2.15), onHead(0.5, s * 0.66, 2.42)], [0.11, 0.15, 0.13, 0.008], 0.5, 14);
                b.lock(D, [onHead(0.47, s * 1.35, 1.8), onHead(0.51, s * 1.35, 2.05), V(s * 0.62, -0.36, 0.06), V(s * 0.82, -0.36, 0.04)], [0.13, 0.17, 0.1, 0.006], 0.55, 14);
                b.lock(P, [onHead(0.47, s * 1.7, 1.85), onHead(0.51, s * 1.65, 2.12), V(s * 0.56, -0.46, -0.1), V(s * 0.72, -0.52, -0.12)], [0.13, 0.16, 0.1, 0.006], 0.55, 14);
            });
            // 고양이 모자
            const cap = p => { const a = Math.abs(p); return a < 0.95 ? 1.13 + 0.08 * Math.exp(-(a * a) / 0.02) - 0.05 * Math.exp(-((a - 0.45) ** 2) / 0.04) : a < 1.25 ? mix(1.13, 2.12, ss(0.95, 1.25, a)) : a < 1.75 ? mix(2.12, 2.16, ss(1.25, 1.75, a)) : mix(2.16, 1.82, ss(1.75, 2.4, a)); };
            const R = (p, t) => 0.605 + 0.08 * ss(1.35, 1.95, t) * (1 - ss(1.9, 2.5, Math.abs(p))) + 0.045 * ss(0.8, 1.1, t) * (1 - ss(0.9, 1.2, Math.abs(p)));
            b.fx(0.62).band(SNOW, R, -PI, PI, 0, cap, 96, 20);
            b.tube(WHITE, Array.from({ length: 72 }, (_, i) => { const p = mix(-PI, PI, i / 72), t = cap(p); return onHead(R(p, t) - 0.012, p, t); }), 0.032, true, 84);
            // 귀: 둥근 세모 + 분홍 안쪽
            b.pair(s => {
                const ear = (g, h0, h1, a0, a1) => (u, v) => {
                    const h = mix(h0, h1, v), a = mix(a0, a1, u), k = Math.pow(Math.max(0, 1 - h), 0.72) * g;
                    return V(Math.cos(a) * 0.212 * k + s * h * h * 0.05, h * 0.42, Math.sin(a) * (0.15 * k) + (a > 0 && a < PI ? -0.05 * Math.sin(a) * (1 - h) : 0) + (g > 1 ? 0.006 : 0));
                };
                const old = b.m.clone();
                b.m.multiply(new THREE.Matrix4().compose(V(s * 0.35, 0.42, 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, s * 0.2, -s * 0.42)), V(1, 1, 1)));
                b.fx(0.62).surf(SNOW, ear(1, -0.3, 1, 0, PI * 2), 28, 12);
                b.fx(0.6, 0.05).surf(0xff7fae, ear(1.03, 0.16, 0.8, 0.75, PI - 0.75), 14, 10);
                b.m.copy(old);
            });
            // 고글 끈
            const mid = p => curve([[0, 0.86], [0.9, 0.98], [1.6, 1.38], [PI, 1.62]])(Math.abs(p));
            b.fx(0.6).band(0x24242e, 0.632, -PI, PI, p => mid(p) - 0.105, p => mid(p) + 0.105, 80, 3);
            b.fx(0.5).band(0x393a48, 0.638, -PI, PI, p => mid(p) - 0.085, p => mid(p) - 0.065, 80, 1).band(0x393a48, 0.638, -PI, PI, p => mid(p) + 0.065, p => mid(p) + 0.085, 80, 1);
            // 고글 렌즈
            b.pair(s => {
                const n = onHead(1, s * 0.46, 0.84), at = onHead(0.66, s * 0.46, 0.84);
                facing(b, at, n, s * -0.1, () => {
                    const T = (c, r, w, z, sx = 1.2, sy = 0.94) => b.add(c, new THREE.TorusGeometry(r, w, 9, 30), 0, 0, z, 0, 0, 0, sx, sy, 1);
                    b.fx(0.45); T(0x24242e, 0.19, 0.05, -0.015);
                    b.fx(0.24); T(STEEL, 0.178, 0.036, 0.03); T(0xb7bac9, 0.168, 0.014, 0.062);
                    b.fx(0.35); T(0x2b2136, 0.15, 0.018, 0.052);
                    b.fx(0.05, 0.12).add(0x8a1fc4, new THREE.SphereGeometry(0.16, 20, 8), 0, 0, 0.028, 0, 0, 0, 1.2, 0.94, 0.3);
                    b.fx(0.05, 0.4).add(0xd75cf5, new THREE.SphereGeometry(0.125, 16, 8), 0.0, -0.035, 0.044, 0, 0, 0, 1.18, 0.72, 0.28);
                    b.fx(0.05, 0.5).add(0xf9d4ff, new THREE.SphereGeometry(0.05, 14, 10), -0.07, 0.065, 0.062, 0, 0, 0.6, 1.5, 0.55, 0.3).ball(0xffffff, 0.016, 0.03, 0.09, 0.066);
                });
                b.fx(0.4);
                facing(b, onHead(0.655, s * 0.95, 1.0), onHead(1, s * 0.95, 1.0), s * -0.1, () => b.box(STEEL, 0.075, 0.2, 0.05, 0, 0, 0).box(0x24242e, 0.05, 0.14, 0.066, s * 0.02, 0, 0));
            });
            b.fx(0.35).limb(0x3b3c4a, onHead(0.7, -0.11, 0.85), onHead(0.7, 0.11, 0.85), 0.042).fx(0.24).limb(STEEL, onHead(0.72, -0.07, 0.82), onHead(0.72, 0.07, 0.82), 0.022);
        }
    };

    const wear = {
        4: { leg: NAVY, cloth: 0.6, collar: DEEP },
        5: { leg: COAL, cloth: 0.62, collar: COAL, bare: true }
    };

    /* 고양이 얼굴 장식 (앞쪽 +z) */
    const kitty = (b, c, k, eyes) => {
        b.ball(c, 0.06 * k, 0, 0, 0, 1.15, 0.92, 0.4);
        b.pair(s => { b.add(c, poly([[-0.026 * k, 0], [0.026 * k, 0], [s * 0.012 * k, 0.05 * k]], 0.012 * k, 0.004), s * 0.038 * k, 0.034 * k, -0.006 * k); b.ball(eyes, 0.011 * k, s * 0.026 * k, 0.002, 0.024 * k, 1, 1.3, 0.5); });
    };
    function torso(b, id) {
        const all = (c, off, y0, y1) => b.patch(c, off, -PI, PI, y0, y1, 40, 8);
        b.fx(wear[id].cloth);
        if (id === 4) {
            all(SKIN, -0.012, 0.05, 0.14); all(WHITE, 0, 0.115, 0.47);
            // 앞을 연 파란 재킷
            const open = y => 0.52 + (y < 0.25 ? 0.05 : 0);
            b.patch(BLUE, 0.026, open(0.3), PI * 2 - open(0.3), 0.1, 0.46, 44, 8);
            b.patch(DEEP, 0.03, 0.52, PI * 2 - 0.52, 0.095, 0.14, 44, 2);
            b.pair(s => {
                b.patch(NAVY, 0.036, s * 0.46, s * 0.66, 0.1, 0.45, 4, 7);                    // 멜빵
                b.fx(0.35).patch(WHITE, 0.045, s * 0.44, s * 0.68, 0.3, 0.345, 4, 2).fx(0.3, 0.7).patch(CYAN, 0.05, s * 0.5, s * 0.62, 0.31, 0.334, 2, 1);
                b.fx(0.6).patch(0x4b93ff, 0.034, s * 0.78, s * 1.15, 0.2, 0.24, 5, 1);
                b.patch(BLUE, 0.045, s * 0.24, s * 0.56, p => 0.4 + (Math.abs(p) - 0.24) * -0.12, 0.465, 5, 3);
            });
            // 티셔츠 세모 무늬와 안쪽 깃
            const tr = onTorso(0, 0.305, 0.006);
            b.fx(0.5).add(NAVY, poly([[-0.052, 0.034], [0.052, 0.034], [0, -0.05]], 0.006, 0.003), 0, tr.y, tr.z, -0.18).add(WHITE, poly([[-0.022, 0.016], [0.022, 0.016], [0, -0.022]], 0.004, 0), 0, tr.y + 0.002, tr.z + 0.01, -0.18);
            b.fx(0.6).add(0x232a4a, new THREE.TorusGeometry(0.13, 0.036, 10, 24), 0, 0.452, 0.01, PI / 2);
            // 후드
            b.add(BLUE, new THREE.TorusGeometry(0.205, 0.062, 12, 30, PI * 1.5), 0, 0.44, -0.035, PI / 2 + 0.16, 0, PI * 0.75);
            b.ball(BLUE, 0.2, 0, 0.34, -0.2, 1.15, 0.95, 0.52, 0.25).ball(DEEP, 0.15, 0, 0.42, -0.2, 1.15, 0.5, 0.5, 0.25);
            // 허리띠
            all(NAVY, 0.004, -0.01, 0.05);
            b.fx(0.35).patch(WHITE, 0.02, -PI, PI, 0.03, 0.082, 36, 2);
            b.box(SILVER, 0.12, 0.075, 0.03, 0, 0.055, 0.25).box(0x59627a, 0.07, 0.036, 0.034, 0, 0.055, 0.252);
            b.pair(s => b.box(WHITE, 0.075, 0.085, 0.05, s * 0.2, 0.045, 0.17, 0, s * 0.8));
            b.fx(0.4).box(NAVY, 0.2, 0.15, 0.06, 0, 0.02, -0.235).fx(0.3, 0.6).add(BLUE, poly([[-0.05, 0.035], [0.05, 0.035], [0, -0.05]], 0.006, 0.003), 0, 0.02, -0.268, 0, PI, 0).fx(0.4).add(NAVY, poly([[-0.024, 0.018], [0.024, 0.018], [0, -0.024]], 0.004, 0), 0, 0.02, -0.28, 0, PI, 0);
        } else {
            all(SKIN, -0.03, -0.02, 0.47);
            // 짧은 흰 상의
            const low = p => 0.205 + 0.02 * Math.cos(p);
            b.patch(SNOW, 0.012, -PI, PI, low, 0.47, 44, 8);
            b.patch(0x7cc4f5, 0.017, -PI, PI, p => low(p) + 0.012, p => low(p) + 0.026, 44, 1);
            b.pair(s => {
                b.patch(COAL, 0.022, s * 0.5, s * 0.76, p => low(p) - 0.005, 0.45, 4, 7);
                b.fx(0.35).box(0x3b3c4a, 0.075, 0.045, 0.03, s * 0.142, 0.29, 0.2, -0.15, s * 0.6).fx(0.5).box(ROSE, 0.036, 0.03, 0.034, s * 0.146, 0.34, 0.187, -0.2, s * 0.6).fx(0.62);
                b.patch(ROSE, 0.018, s * 0.02, s * 0.2, p => 0.35 + Math.abs(p) * 0.35, p => 0.375 + Math.abs(p) * 0.35, 4, 1);
            });
            b.patch(COAL, 0.016, -0.3, 0.3, p => 0.4 + Math.abs(p) * 0.1, 0.46, 8, 2);
            const nav = onTorso(0, 0.125, -0.028); b.fx(0.6).ball(0xe2a48c, 0.011, nav.x, nav.y, nav.z, 0.8, 1.3, 0.4);
            // 검은 후드 깃
            b.fx(0.7).add(COAL, new THREE.TorusGeometry(0.165, 0.055, 12, 28), 0, 0.45, -0.01, PI / 2 + 0.1).ball(SNOW, 0.17, 0, 0.375, -0.19, 1.2, 0.8, 0.45, 0.25);
            // 고양이 가방
            b.fx(0.5).box(COAL, 0.24, 0.17, 0.07, 0, 0.245, -0.245).ball(COAL, 0.13, 0, 0.255, -0.262, 1, 0.75, 0.42);
            const old = b.m.clone(); b.m.multiply(new THREE.Matrix4().makeRotationY(PI).setPosition(0, 0.25, -0.318)); b.fx(0.45); kitty(b, ROSE, 1.15, COAL); b.m.copy(old);
            // 반바지와 고양이 장식
            b.fx(0.5).add(COAL, new THREE.CylinderGeometry(0.268, 0.292, 0.14, 28, 1, true), 0, 0.005, 0, 0, 0, 0, 1, 1, 0.88);
            b.fx(0.4).add(0x3b3c4a, new THREE.TorusGeometry(0.268, 0.02, 8, 36), 0, 0.072, 0, PI / 2, 0, 0, 1, 0.88, 1);
            const o2 = b.m.clone(); b.m.multiply(new THREE.Matrix4().makeRotationY(0.72).setPosition(0.2, -0.035, 0.225)); b.fx(0.4); kitty(b, SNOW, 1.1, ROSE); b.m.copy(o2);
        }
    }
    /* 고양이 꼬리: 뒤로 나와 동그랗게 말린다 (앉으면 좌석에 가려져 그리지 않는다) */
    const tail = b => b.fx(0.55).tube(0xf6c6ea, [V(0, -0.03, -0.22), V(-0.05, -0.12, -0.4), V(-0.16, -0.12, -0.56), V(-0.26, 0.04, -0.66), V(-0.26, 0.22, -0.62), V(-0.18, 0.28, -0.52), V(-0.12, 0.2, -0.46)], 0.056, false, 36).ball(0xf6c6ea, 0.056, -0.12, 0.2, -0.46);

    function sleeve(b, id, sh, el, wr, s) {
        const at = (a, c, k) => a.clone().lerp(c, k);
        b.fx(wear[id].cloth);
        if (id === 4) {
            b.limb(BLUE, sh, at(sh, el, 0.42), 0.118, 0.112).limb(NAVY, at(sh, el, 0.42), at(sh, el, 0.62), 0.106, 0.104, false).limb(BLUE, at(sh, el, 0.62), el, 0.115, 0.112);
            b.fx(0.3, 0.45); cuff(b, 0x67b7ff, sh, el, 0.8, 0.104, 0.02);
            // 큼직한 손목 보호대
            const a = at(el, wr, 0.28), c = at(el, wr, 0.96), m = at(a, c, 0.55);
            b.fx(0.55).limb(NAVY, el, a, 0.1, 0.1).fx(0.4).limb(BLUE, a, at(a, c, 0.5), 0.128, 0.142).limb(WHITE, at(a, c, 0.5), c, 0.146, 0.132);
            b.fx(0.3).ball(DEEP, 0.085, m.x + s * 0.1, m.y + 0.03, m.z, 0.62, 1.15, 1).fx(0.3, 0.9).ball(CYAN, 0.05, m.x + s * 0.142, m.y + 0.035, m.z, 0.5, 1.25, 0.8);
        } else {
            b.limb(SNOW, sh, at(sh, el, 0.62), 0.118, 0.135).fx(0.5); cuff(b, 0x7cc4f5, sh, el, 0.6, 0.13, 0.012); b.fx(0.55).limb(SKIN, at(sh, el, 0.6), el, 0.078, 0.076);
            b.fx(0.6).limb(COAL, el, at(el, wr, 0.5), 0.112, 0.118).limb(0x34343f, at(el, wr, 0.55), at(el, wr, 0.95), 0.12, 0.112);
            const m = at(el, wr, 0.7); b.fx(0.5).ball(ROSE, 0.036, m.x + s * 0.108, m.y + 0.02, m.z, 0.4, 1, 1);
        }
    }
    /* 큼직한 장갑 낀 주먹 */
    function hand(b, id, at, dir, s) {
        const c = id === 4 ? WHITE : SNOW, k = id === 4 ? 1.36 : 1.26, d = dir.clone().normalize(), up = Math.abs(d.y) > 0.8 ? V(0, 0, 1) : V(0, 1, 0);
        const side = up.clone().cross(d).normalize(), n = d.clone().cross(side).normalize();
        const q = (f, w, h) => at.clone().addScaledVector(d, f * k).addScaledVector(side, w * k).addScaledVector(n, h * k), o = q(0.01, 0, 0.005);
        b.fx(0.55).ball(c, 0.112 * k, o.x, o.y, o.z);
        for (let i = 0; i < 4; i++) { const w = (i - 1.5) * 0.05; b.limb(c, q(0.07, w, 0.045), q(0.112, w, -0.005), 0.036 * k, 0.037 * k).limb(c, q(0.112, w, -0.005), q(0.078, w, -0.07), 0.036 * k, 0.033 * k); }
        b.limb(c, q(0.01, -s * 0.085, -0.04), q(0.085, -s * 0.05, -0.1), 0.04 * k, 0.036 * k);
        if (id === 5) { const g = q(0.015, 0, 0.1); b.fx(0.45).ball(COAL, 0.066, g.x, g.y, g.z, 1, 0.8, 1); }
    }

    function shoe(b, id, x, y, z, s) {
        const boy = id === 4, k = boy ? 1.32 : 1.2;
        scaled(b, k, V(x, y - 0.153, z), () => {
            const out = new THREE.Shape();
            out.moveTo(-0.115, -0.17); out.bezierCurveTo(-0.14, -0.02, -0.17, 0.12, -0.152, 0.24); out.bezierCurveTo(-0.12, 0.37, 0.12, 0.37, 0.152, 0.24); out.bezierCurveTo(0.17, 0.12, 0.14, -0.02, 0.115, -0.17); out.bezierCurveTo(0.08, -0.23, -0.08, -0.23, -0.115, -0.17);
            const slab = d => new THREE.ExtrudeGeometry(out, { depth: d, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2, curveSegments: 8 }).rotateX(PI / 2);
            b.fx(0.5).add(boy ? BLUE : COAL, slab(0.018), x, y - 0.121, z).add(boy ? WHITE : SNOW, slab(0.035), x, y - 0.072, z);
            const up = boy ? DEEP : COAL;
            b.fx(0.45).ball(up, 0.15, x, y + 0.0, z - 0.03, 0.92, 0.84, 1.05);
            b.ball(WHITE, 0.15, x, y - 0.048, z + 0.17, 1.02, 0.62, 1.05);                     // 둥근 앞코
            b.ball(boy ? BLUE : COAL, 0.13, x, y - 0.02, z + 0.1, 1.02, 0.72, 0.95);
            // 발등 덮개와 띠
            b.box(WHITE, 0.17, 0.035, 0.17, x, y + 0.062, z + 0.1, 0.52).box(boy ? BLUE : ROSE, 0.1, 0.02, 0.07, x, y + 0.084, z + 0.105, 0.52);
            b.box(boy ? SILVER : 0x34343f, 0.262, 0.045, 0.062, x, y + 0.03, z + 0.11, 0.52);
            [-1, 1].forEach(q => { b.box(boy ? WHITE : ROSE, 0.024, 0.055, 0.13, x + q * 0.136, y - 0.005, z - 0.01, 0.35); b.box(boy ? 0x4b93ff : SNOW, 0.024, 0.03, 0.12, x + q * 0.139, y - 0.045, z - 0.06); });
            b.ball(boy ? WHITE : ROSE, 0.07, x, y + 0.0, z - 0.165, 1.1, 1.1, 0.5);
            // 발목
            b.fx(0.55).limb(boy ? NAVY : COAL, V(x, y + 0.03, z - 0.035), V(x, y + 0.12, z - 0.035), 0.118, 0.114, false);
            b.fx(0.45).add(boy ? BLUE : SNOW, new THREE.TorusGeometry(0.108, 0.036, 10, 24), x, y + 0.125, z - 0.035, PI / 2 - 0.08);
        });
    }
    function leg(b, id, hip, kn, ft, s) {
        const at = (a, c, k) => a.clone().lerp(c, k);
        b.fx(wear[id].cloth);
        if (id === 4) {
            b.limb(NAVY, hip, kn, 0.135, 0.118);
            const e = ft || at(hip, kn, 1);
            if (ft) {
                b.limb(NAVY, kn, at(kn, ft, 0.7), 0.116, 0.112);
                b.fx(0.45).limb(BLUE, at(kn, ft, 0.08), at(kn, ft, 0.42), 0.138, 0.146).fx(0.35); cuff(b, WHITE, kn, ft, 0.05, 0.128, 0.024);
                const m = at(kn, ft, 0.22); b.fx(0.35).box(WHITE, 0.1, 0.09, 0.04, m.x, m.y, m.z + 0.132).fx(0.3, 0.9).box(CYAN, 0.045, 0.045, 0.045, m.x, m.y, m.z + 0.136, 0, 0, PI / 4);
            } else b.fx(0.45).limb(BLUE, at(hip, e, 0.86), e, 0.134, 0.13);
        } else {
            b.limb(COAL, hip, at(hip, kn, 0.42), 0.138, 0.142).fx(0.55).limb(SKIN, hip, kn, 0.09, 0.08);
            if (ft) { b.limb(SKIN, kn, ft, 0.082, 0.076); b.fx(0.7).limb(SNOW, at(kn, ft, 0.4), ft, 0.1, 0.104); }
        }
    }
    /* 발이 커서 서 있을 때 서로 겹치지 않게 벌린다 */
    const spread = { 4: 0.075, 5: 0.03 };
    return { heads, wear, torso, sleeve, hand, shoe, leg, tail, spread, tools: { puck, ring, facing, cuff, poly, scaled } };
}
