// 펫 8종의 생김새와 뼈대. 앞은 +z, 키는 약 1. 조형 방법은 pet-sculpt.js, 움직임은 pet-motion.js
import * as THREE from 'three';
import { Sculpt, oval, grin, rrect } from './pet-sculpt.js';
import { PETS } from './pet-data.js';

const { sin, cos, PI, max, min, abs } = Math;
const COMMON = { eye: [0x1d1720, 0.12], hi: [0xffffff, 0.2, 0.7], blush: [0xff8d9c, 0.7], mouth: [0x8a2436, 0.45], tongue: [0xff8593, 0.45], white: [0xf6efe8, 0.62], gold: [0xffb81f, 0.24, 0.1], red: [0xe5282e, 0.45] };

/* ── 함께 쓰는 부품 ── */
/* 두 마디 팔다리: 뼈 name+쪽, name+쪽+'2' */
function limb(S, name, parent, a, b, c, r, key, end) {
    S.pair((s, L) => {
        const m = p => [p[0] * s, p[1], p[2]], n = name + L;
        S.bone(n, ...m(a), parent); S.bone(n + '2', ...m(b), n);
        S.cone(n, key, m(a), m(b), r[0], r[1], 0.045); S.cone(n + '2', key, m(b), m(c), r[1], r[2], 0.03);
        if (end) S.ball(n + '2', end.key || key, m(end.c), end.r, end.k || 0.03);
    });
}
/* 뜬 눈. 눈마다 뼈가 있어 깜빡일 수 있다 */
function eyes(S, x, y, a, b, { iris, tilt = 0, spark = 1, key = 'eye', low = 0.25 } = {}) {
    S.pair((s, L) => {
        const n = 'eye' + L, p = S.front(x * s, y);
        S.bone(n, ...p, 'head');
        S.decal(n, key, x * s, y, oval(a, b), { lift: 0.006, dome: 0.012, tilt: tilt * s });
        if (iris) S.decal(n, iris, x * s, y - b * low, oval(a * 0.72, b * 0.6), { lift: 0.0195, dome: 0.004, tilt: tilt * s });
        S.decal(n, 'hi', x * s - a * 0.26, y + b * 0.4, oval(a * 0.36 * spark, b * 0.3 * spark), { lift: 0.0265, dome: 0.002 });
        if (S.lod < 2) S.decal(n, 'hi', x * s + a * 0.34, y - b * 0.42, oval(a * 0.16 * spark, b * 0.13 * spark), { lift: 0.0265, dome: 0.001 });
    });
}
/* 둥근 안구. 머리 굴곡에 눌리지 않게 제 곡면을 따로 갖고, 그 위에 눈동자와 빛을 얹는다. c: 가운데, r: 반지름, yaw: 바깥을 보는 각 */
function eyeballs(S, [x, y, z], [a, b, c], yaw, layers) {
    const n = [28, 18, 10][S.lod], R = S.lod === 2 ? 2 : 5;
    const cap = (u0, v0, ru, rv, lift) => {                  // 안구 겉면을 따라 휘는 타원 한 장
        const pos = [], nor = [], idx = [], k = 1 + lift, put = (u, v) => { const w = Math.sqrt(max(0.02, 1 - u * u - v * v)), l = Math.hypot(u / a, v / b, w / c); pos.push(u * a * k, v * b * k, w * c * k + lift * 0.02); nor.push(u / a / l, v / b / l, w / c / l); };
        put(u0, v0);
        for (let r = 1; r <= R; r++) for (let i = 0; i < n; i++) put(u0 + cos(i / n * PI * 2) * ru * r / R, v0 + sin(i / n * PI * 2) * rv * r / R);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + i, 1 + j); for (let r = 0; r < R - 1; r++) { const p = 1 + r * n + i, q = 1 + r * n + j; idx.push(p, p + n, q + n, p, q + n, q); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
        return g;
    };
    S.pair((s, L) => {
        S.bone('eye' + L, x * s, y, z, 'head');
        S.geo('eye' + L, 'eye', new THREE.SphereGeometry(1, n, [20, 14, 8][S.lod]).scale(a, b, c), x * s, y, z, 0, yaw * s, 0);
        layers.forEach(([key, u, v, ru, rv, mirror], i) => { if (S.lod === 2 && i > 3) return; S.geo('eye' + L, key, cap(mirror ? u * s : u, v, ru, rv, 0.012 + i * 0.012), x * s, y, z, 0, yaw * s, 0); });
    });
}
/* 벌린 입: 움직임 쪽에서 크기를 바꾼다 */
function mouth(S, y, a, b, { lift = 0.005, key = 'mouth' } = {}) {
    S.bone('mouth', ...S.front(0, y), 'head');
    S.decal('mouth', key, 0, y, grin(a, b), { lift, dome: 0.004 });
    S.decal('mouth', 'tongue', 0, y - b * 0.56, oval(a * 0.52, b * 0.36), { lift: lift + 0.009, dome: 0.004 });
}
const blush = (S, x, y, r, a = 0.75) => S.pair(s => { const p = S.front(x * s, y); S.dab('blush', p, [r * 1.25, r * 0.85, r * 1.6], 0.9, a); });
/* 목걸이와 방울 */
function collar(S, y, tilt, bell, r = 0.02) {
    S.belt('chest', 'collar', y, r, tilt, -0.004);
    S.bone('bell', bell[0], bell[1] + 0.04, bell[2], 'chest');
    S.sphere('bell', 'bell', bell[0], bell[1], bell[2], 0.047);
    if (S.lod < 2) { S.geo('bell', 'eye', new THREE.TorusGeometry(0.047, 0.004, 5, 20), ...bell, PI / 2); S.sphere('bell', 'eye', bell[0], bell[1] - 0.018, bell[2] + 0.041, [0.009, 0.013, 0.008]); S.geo('bell', 'bell', new THREE.TorusGeometry(0.013, 0.005, 5, 12), bell[0], bell[1] + 0.05, bell[2]); }
}
/* 이어진 꼬리. list: [x, y, z, 굵기] 마디들 */
function tail(S, key, list, k = 0.05) {
    list.slice(0, -1).forEach((p, i) => S.bone('tail' + (i + 1), p[0], p[1], p[2], i ? 'tail' + i : 'body'));
    list.slice(0, -1).forEach((p, i) => { const q = list[i + 1]; S.cone('tail' + (i + 1), Array.isArray(key) ? key[i] : key, p.slice(0, 3), q.slice(0, 3), p[3], q[3], k); });
}
const spine = (S, body, chest, head) => { S.bone('body', ...body); S.bone('chest', ...chest, 'body'); S.bone('head', ...head, 'chest'); };
/* 얇은 막의 뼈 비율: 어깨에서 끝으로 갈수록 바깥 뼈를 따른다 */
const span = (S, a, b, x0, x1) => p => { const t = max(0, min(1, (abs(p[0]) - x0) / (x1 - x0))), u = t * t * (3 - 2 * t); return [[S.at[a], S.at[b], 0, 0], [1 - u, u, 0, 0]]; };

/* ───────── 8종 ───────── */
export const MODELS = {
    /* 치즈냥이 */
    1: {
        pal: { base: [0xf4831a, 0.68], dark: [0xc9550c, 0.7], ear: [0xff9d9d, 0.7], whisk: [0x5b3524, 0.7], collar: [0xe5282e, 0.45], bell: [0xffb81f, 0.24, 0.1], line: [0x43241d, 0.5] },
        draw(S) {
            spine(S, [0, 0.2, -0.01], [0, 0.33, 0], [0, 0.45, 0.01]);
            S.ball('head', 'base', [0, 0.655, 0.02], [0.285, 0.23, 0.225], 0.05);
            S.pair(s => S.ball('head', 'base', [0.15 * s, 0.575, 0.075], [0.135, 0.115, 0.13], 0.09));
            S.ball('head', 'white', [0, 0.565, 0.19], [0.1, 0.062, 0.07], 0.07);
            S.ball('chest', 'base', [0, 0.36, 0], [0.135, 0.125, 0.12], 0.07);
            S.ball('body', 'base', [0, 0.215, -0.01], [0.165, 0.135, 0.15], 0.09);
            S.pair((s, L) => { S.bone('ear' + L, 0.17 * s, 0.8, 0, 'head'); S.cone('ear' + L, 'base', [0.17 * s, 0.78, 0], [0.232 * s, 0.985, -0.01], 0.115, 0.014, 0.05, 0.5); });
            limb(S, 'arm', 'chest', [0.115, 0.375, 0.03], [0.185, 0.31, 0.065], [0.215, 0.245, 0.1], [0.052, 0.05, 0.05], 'base', { key: 'white', c: [0.215, 0.235, 0.105], r: [0.058, 0.055, 0.06] });
            limb(S, 'leg', 'body', [0.085, 0.17, 0], [0.095, 0.095, 0.01], [0.097, 0.055, 0.02], [0.075, 0.062, 0.055], 'base', { key: 'white', c: [0.098, 0.042, 0.04], r: [0.066, 0.043, 0.088] });
            tail(S, 'base', [[0, 0.2, -0.13, 0.045], [0.06, 0.2, -0.25, 0.046], [0.13, 0.28, -0.34, 0.05], [0.16, 0.4, -0.36, 0.05]]);
            S.ball('tail3', 'white', [0.163, 0.415, -0.36], [0.055, 0.06, 0.055], 0.03);
            S.floor(0.006, 0.02);
            // 털 무늬: 이마에서 턱으로 퍼지는 흰 얼굴, 흰 배, 등·이마 줄무늬
            S.dab('white', [0, 0, 0], 0, 0, 1, (x, y, z) => (z < 0.08 ? 0 : (t => t * t * (3 - 2 * t))(max(0, min(1, ((y > 0.66 ? max(0.014, 0.05 - (y - 0.66) * 0.21) : 0.05 + (0.66 - y) * 1.75) - abs(x)) / 0.05 + 0.5))) * (y < 0.86 && y > 0.44 ? 1 : 0)));
            S.dab('white', [0, 0.27, 0.13], [0.115, 0.17, 0.12], 0.42);
            S.pair(s => S.dab('ear', [0.205 * s, 0.87, 0.052], [0.058, 0.085, 0.045], 0.35));
            [[0, 0.33], [0, 0.24], [0, 0.42]].forEach(([, y]) => S.dab('dark', [0, y, -0.16], [0.13, 0.018, 0.09], 0.6, 0.85));
            S.pair(s => { S.dab('dark', [0.09 * s, 0.86, 0.09], [0.013, 0.06, 0.12], 0.6, 0.8); S.dab('dark', [0.29 * s, 0.66, -0.03], [0.05, 0.014, 0.08], 0.6, 0.7); });
            blush(S, 0.205, 0.565, 0.042);
            S.skin();
            // 웃는 눈, 코, 활짝 벌린 입, 수염
            S.pair((s, L) => { S.bone('eye' + L, ...S.front(0.122 * s, 0.645), 'head'); S.line('eye' + L, 'line', [-0.056, -0.034, 0, 0.034, 0.056].map((x, i) => [0.122 * s + x, 0.63 + [0, 0.029, 0.04, 0.029, 0][i]]), t => 0.0105 * (0.55 + 0.45 * sin(t * PI)), 0.003); });
            mouth(S, 0.545, 0.048, 0.062);
            S.line('head', 'line', [[-0.064, 0.566], [-0.044, 0.548], [-0.018, 0.55], [0, 0.571], [0.018, 0.55], [0.044, 0.548], [0.064, 0.566]], 0.0065, 0.004);
            S.sphere('head', 'tongue', 0, 0.592, S.front(0, 0.592)[2], [0.02, 0.013, 0.011]);
            if (S.lod < 2) S.pair(s => [[0.585, 0.02], [0.55, -0.025]].forEach(([y, d]) => { const p = S.front(0.2 * s, y); S.tube('head', 'whisk', [[p[0], p[1], p[2] + 0.002], [p[0] + 0.09 * s, y + d * 0.7, p[2] - 0.03], [p[0] + 0.165 * s, y + d, p[2] - 0.085]], t => 0.0052 * (1 - t * 0.7)); }));
            collar(S, 0.437, -0.02, [0, 0.378, 0.15], 0.021);
        }
    },

    /* 아기 드래곤 */
    2: {
        pal: { base: [0xd9282c, 0.5], dark: [0x8f1520, 0.55], cream: [0xffd48c, 0.6], horn: [0x4a2a2c, 0.45], hornb: [0xf6d9a4, 0.5], wing: [0xa3182c, 0.55], spike: [0x7d1420, 0.5], iris: [0x1668d8, 0.25, 0.25], glint: [0x63c4ff, 0.25, 0.45], claw: [0xfff1d2, 0.4], line: [0x9a5a30, 0.6], blush: [0xff7d5c, 0.6] },
        draw(S) {
            spine(S, [0, 0.19, -0.01], [0, 0.33, 0], [0, 0.44, 0.02]);
            S.ball('head', 'base', [0, 0.65, 0.01], [0.225, 0.205, 0.205], 0.05);
            S.ball('head', 'base', [0, 0.575, 0.175], [0.145, 0.088, 0.11], 0.09);
            S.ball('head', 'cream', [0, 0.525, 0.165], [0.135, 0.05, 0.105], 0.03);
            S.pair(s => { S.ball('head', 'base', [0.055 * s, 0.63, 0.255], [0.034, 0.026, 0.03], 0.04); S.ball('head', 'base', [0.112 * s, 0.775, 0.1], [0.07, 0.026, 0.055], 0.06, [0, 0, 0.1 * s]); });
            S.ball('chest', 'base', [0, 0.34, 0], [0.125, 0.12, 0.115], 0.07);
            S.ball('body', 'base', [0, 0.215, -0.01], [0.165, 0.135, 0.15], 0.09);
            S.pair((s, L) => {
                S.bone('ear' + L, 0.2 * s, 0.665, -0.03, 'head'); S.cone('ear' + L, 'base', [0.19 * s, 0.665, -0.03], [0.31 * s, 0.712, -0.085], 0.06, 0.036, 0.035, 0.7);
            });
            limb(S, 'arm', 'chest', [0.11, 0.37, 0.03], [0.185, 0.31, 0.06], [0.215, 0.25, 0.115], [0.048, 0.043, 0.04], 'base', { c: [0.216, 0.245, 0.12], r: [0.048, 0.044, 0.05] });
            limb(S, 'leg', 'body', [0.095, 0.17, 0], [0.11, 0.095, 0.015], [0.112, 0.055, 0.02], [0.082, 0.064, 0.055], 'base', { c: [0.114, 0.042, 0.048], r: [0.068, 0.043, 0.092] });
            tail(S, 'base', [[0, 0.17, -0.11, 0.09], [0.03, 0.12, -0.25, 0.066], [0.1, 0.11, -0.38, 0.045], [0.2, 0.2, -0.46, 0.018]], 0.06);
            // 머리에서 꼬리까지 이어지는 등가시
            const thorns = [['head', 0, 0.88, 0.02, 0, 0.95, -0.03, 0.04], ['head', 0, 0.82, -0.12, 0, 0.89, -0.19, 0.045], ['head', 0, 0.7, -0.19, 0, 0.745, -0.27, 0.042], ['chest', 0, 0.4, -0.11, 0, 0.43, -0.2, 0.04], ['body', 0, 0.27, -0.15, 0, 0.3, -0.25, 0.042], ['tail2', 0.05, 0.16, -0.29, 0.045, 0.23, -0.33, 0.034], ['tail3', 0.13, 0.15, -0.41, 0.115, 0.215, -0.45, 0.026]];
            S.floor(0.006, 0.02);
            S.dab('cream', [0, 0.25, 0.13], [0.105, 0.19, 0.1], 0.4);
            [0.36, 0.3, 0.24, 0.18].forEach(y => S.dab('line', [0, y, 0.15], [0.095, 0.0045, 0.08], 0.9, 0.55));
            S.pair(s => S.dab('hornb', [0.25 * s, 0.69, -0.028], [0.06, 0.022, 0.03], 0.5, 0.8));
            [[0.12, 0.8, 0.13], [0.19, 0.6, 0.06], [0.05, 0.85, 0.13], [0.21, 0.72, 0.07]].forEach(([x, y, z]) => S.pair(s => S.dab('dark', [x * s, y, z], [0.018, 0.014, 0.02], 0.6, 0.5)));
            blush(S, 0.168, 0.592, 0.03, 0.6);
            S.skin();
            const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
            thorns.forEach(([b, x, y, z, X, Y, Z, r]) => S.tube(b, 'spike', [0, 0.35, 0.7, 1].map(t => lerp([x, y, z], [X, Y, Z], -1 + t * 2)), t => r * min(1, 1.55 * (1 - t)) + 0.002));
            // 매끈하게 휘어 오른 뿔: 밝은 밑동과 짙은 끝
            S.pair(s => {
                const at = t => [(0.1 + 0.095 * sin(t * 1.9)) * s, 0.79 + 0.235 * t, -0.005 - 0.075 * sin(t * PI * 0.8)], run = (a, b) => Array.from({ length: 6 }, (_, i) => at(a + (b - a) * i / 5)), r = t => 0.052 * (1 - t) ** 0.8 + 0.003;
                S.tube('head', 'hornb', run(0, 0.62), t => r(t * 0.62)); S.tube('head', 'horn', run(0.6, 1), t => r(0.6 + t * 0.4) * 1.12);
            });
            eyeballs(S, [0.11, 0.706, 0.18], [0.056, 0.067, 0.044], 0.4, [['iris', 0, -0.04, 0.8, 0.82], ['glint', 0, -0.42, 0.56, 0.38], ['eye', 0, 0.0, 0.4, 0.5], ['hi', -0.24, 0.4, 0.27, 0.26], ['hi', 0.3, -0.36, 0.12, 0.11]]);
            S.bone('mouth', 0, 0.55, 0.2, 'head');
            S.line('head', 'dark', [-0.125, -0.09, -0.045, 0, 0.045, 0.09, 0.125].map((x, i) => [x, [0.575, 0.556, 0.548, 0.55, 0.548, 0.556, 0.575][i]]), 0.005, 0.002);
            S.pair(s => { S.decal('head', 'eye', 0.034 * s, 0.622, oval(0.011, 0.008), { lift: 0.004 }); const p = S.front(0.062 * s, 0.543); S.geo('head', 'hi', new THREE.ConeGeometry(0.0115, 0.026, 8), p[0], p[1] - 0.004, p[2], PI); });
            // 손톱·발톱
            if (S.lod < 2) S.pair((s, L) => { [-1, 0, 1].forEach(i => { S.geo('leg' + L + '2', 'claw', new THREE.ConeGeometry(0.0145, 0.034, 8), 0.114 * s + i * 0.034, 0.03, 0.134 - abs(i) * 0.013, PI / 2); S.geo('arm' + L + '2', 'claw', new THREE.ConeGeometry(0.0095, 0.024, 7), 0.216 * s + i * 0.022, 0.232, 0.168 - abs(i) * 0.007, PI / 2 + 0.4); }); });
            // 박쥐 날개: 두 마디로 접힌다
            S.pair((s, L) => {
                const a = 'wing' + L, b = a + '2', m = p => [p[0] * s, p[1], p[2]];
                S.bone(a, 0.06 * s, 0.38, -0.11, 'chest'); S.bone(b, 0.22 * s, 0.53, -0.2, a);
                const pts = [[0.05, 0.42, -0.1], [0.14, 0.52, -0.15], [0.22, 0.6, -0.2], [0.33, 0.61, -0.25], [0.44, 0.545, -0.29], [0.4, 0.485, -0.27], [0.385, 0.415, -0.26], [0.325, 0.42, -0.23], [0.275, 0.335, -0.21], [0.215, 0.36, -0.18], [0.15, 0.285, -0.15], [0.08, 0.32, -0.11]].map(m), w = span(S, a, b, 0.14, 0.3);
                S.sheet('wing', s > 0 ? pts : pts.slice().reverse(), 0.025, w, 'base');
                const W = S.weigh; S.weigh = (x, y, z) => w([x, y, z]);
                S.tube(a, 'dark', [pts[0], pts[1], pts[2], pts[3], pts[4]], t => 0.0165 * (1 - t * 0.6), { skin: true });
                [pts[6], pts[8], pts[10]].forEach(p => S.tube(a, 'dark', [pts[2], p.map((v, i) => (v + pts[2][i]) / 2 + (i === 2 ? -0.012 : 0)), p], t => 0.01 * (1 - t * 0.5), { skin: true }));
                S.weigh = W;
                S.geo(b, 'claw', new THREE.ConeGeometry(0.014, 0.05, 7), 0.225 * s, 0.635, -0.2, 0, 0, 0);
            });
        }
    },

    /* 슬라임: 비치는 겉과 밝은 속 */
    3: {
        pal: { base: [0x1f7dff, 0.08, 0.12], tip: [0x86d2ff, 0.08, 0.15], face: [0x0c2a72, 0.38], core: [0x0b58e6, 0.4, 0.25], bub: [0xd6f1ff, 0.1, 0.5], blush: [0x7fb8ff, 0.3, 0.2] },
        glass: 0.8,
        draw(S) {
            S.soft = 0.12;
            S.bone('body', 0, 0.03, 0); S.bone('chest', 0, 0.26, 0, 'body'); S.bone('head', 0, 0.42, 0, 'chest'); S.bone('tip', 0, 0.68, -0.01, 'head'); S.bone('tip2', 0.03, 0.8, -0.03, 'tip');
            const build = (k, key) => {
                S.ball('body', key, [0, 0.2, 0], [0.4 * k, 0.24 * k, 0.37 * k], 0.12);
                S.ball('chest', key, [0, 0.34, 0], [0.375 * k, 0.29 * k, 0.345 * k], 0.12);
                S.ball('head', key, [0, 0.48, 0], [0.27 * k, 0.23 * k, 0.25 * k], 0.14);
                S.cone('tip', key, [0, 0.62, -0.01], [0.035, 0.8, -0.03], 0.13 * k, 0.05 * k, 0.12);
                S.cone('tip2', key, [0.035, 0.8, -0.03], [0.115, 0.89, -0.05], 0.045 * k, 0.012 * k, 0.06);
            };
            build(1, 'base');
            S.floor(0.012, 0.09);
            S.dab('tip', [0, 0, 0], 0, 0, 1, (x, y) => max(0, min(1, (y - 0.5) / 0.4)) * 0.75);
            S.dab('tip', [0, 0, 0], 0, 0, 1, (x, y) => max(0, min(1, (0.16 - y) / 0.16)) * 0.55);
            S.skin('glass');
            S.pair((s, L) => {
                const n = 'eye' + L; S.bone(n, ...S.front(0.105 * s, 0.4), 'chest');
                S.decal(n, 'face', 0.105 * s, 0.4, oval(0.036, 0.052), { lift: 0.006, dome: 0.012 });
                S.decal(n, 'hi', 0.105 * s - 0.01, 0.423, oval(0.0135, 0.0165), { lift: 0.022 });
                if (S.lod < 2) S.decal(n, 'hi', 0.105 * s + 0.012, 0.378, oval(0.006, 0.007), { lift: 0.022 });
                S.decal('chest', 'blush', 0.185 * s, 0.345, oval(0.036, 0.021), { lift: 0.004 });
            });
            S.bone('mouth', ...S.front(0, 0.345), 'chest');
            S.line('mouth', 'face', [[-0.046, 0.356], [-0.034, 0.343], [-0.018, 0.342], [0, 0.354], [0.018, 0.342], [0.034, 0.343], [0.046, 0.356]], 0.0068, 0.005);
            // 젤리에 비친 하이라이트와 속 기포
            S.decal('head', 'hi', -0.15, 0.6, oval(0.03, 0.062), { lift: 0.003, dome: 0.004, tilt: -0.62 });
            S.decal('head', 'hi', -0.215, 0.5, oval(0.016, 0.02), { lift: 0.003, dome: 0.003 });
            S.prims = []; S.paints = [];
            build(0.74, 'core');
            S.cut.y = 0.05;
            S.skin();
            [[0.2, 0.2, 0.2, 0.022], [-0.22, 0.26, 0.17, 0.016], [0.12, 0.13, 0.27, 0.015], [-0.1, 0.17, 0.27, 0.02], [0.24, 0.42, 0.08, 0.017], [-0.2, 0.45, -0.1, 0.02], [0.05, 0.66, 0.06, 0.014]].forEach(([x, y, z, r]) => S.sphere(y < 0.3 ? 'body' : 'chest', 'bub', x, y, z, r));
        }
    },

    /* 아기 펭귄 */
    4: {
        pal: { base: [0x2a3560, 0.5], dark: [0x1d2547, 0.5], beak: [0xffa51f, 0.4], foot: [0xff9a1a, 0.5], bow: [0xe5282e, 0.45] },
        draw(S) {
            spine(S, [0, 0.16, 0], [0, 0.34, 0], [0, 0.5, 0.01]);
            S.ball('head', 'base', [0, 0.685, 0.005], [0.235, 0.215, 0.215], 0.08);
            S.ball('chest', 'base', [0, 0.41, -0.005], [0.225, 0.2, 0.2], 0.1);
            S.ball('body', 'base', [0, 0.25, -0.005], [0.26, 0.205, 0.225], 0.1);
            S.pair((s, L) => {
                const a = 'arm' + L; S.bone(a, 0.205 * s, 0.47, 0, 'chest'); S.bone(a + '2', 0.29 * s, 0.34, 0, a);
                S.cone(a, 'base', [0.2 * s, 0.465, 0], [0.29 * s, 0.34, 0], 0.055, 0.062, 0.05, 0.5); S.cone(a + '2', 'base', [0.29 * s, 0.34, 0], [0.335 * s, 0.215, 0.005], 0.06, 0.026, 0.03, 0.45);
                S.bone('leg' + L, 0.105 * s, 0.13, 0.01, 'body'); S.bone('leg' + L + '2', 0.11 * s, 0.06, 0.02, 'leg' + L);
                S.cone('leg' + L, 'base', [0.105 * s, 0.13, 0.01], [0.11 * s, 0.07, 0.015], 0.075, 0.05, 0.05);
                S.ball('leg' + L + '2', 'foot', [0.118 * s, 0.033, 0.075], [0.076, 0.033, 0.105], 0.012, [0, 0.16 * s, 0]);
                [-1, 0, 1].forEach(i => S.ball('leg' + L + '2', 'foot', [(0.13 + i * 0.043) * s, 0.027, 0.158 - abs(i) * 0.016], [0.027, 0.026, 0.036], 0.02));
            });
            S.bone('tail1', 0, 0.14, -0.18, 'body'); S.cone('tail1', 'dark', [0, 0.14, -0.18], [0, 0.15, -0.31], 0.055, 0.012, 0.05);
            S.bone('tip', 0, 0.88, 0, 'head');
            [[0, 0.95, -0.05, 0.02], [0.035, 0.935, -0.02, 0.016], [-0.035, 0.94, -0.035, 0.016]].forEach(([x, y, z, r]) => S.cone('tip', 'base', [x * 0.4, 0.88, -0.01], [x, y, z], r, 0.004, 0.02));
            S.floor(0.006, 0.015);
            // 하트 모양 흰 얼굴과 흰 배
            const face = (x, y, z) => { if (z < 0.05) return 0; const s = min(Math.hypot((abs(x) - 0.085) / 0.105, (y - 0.69) / 0.115), Math.hypot(x / 0.15, (y - 0.615) / 0.09)); return max(0, min(1, (1 - s) / 0.4 + 0.5)); };
            S.dab('white', 0, 0, 0, 1, face);
            S.dab('white', [0, 0.29, 0.14], [0.185, 0.245, 0.16], 0.24);
            blush(S, 0.15, 0.622, 0.036, 0.85);
            S.skin();
            eyes(S, 0.083, 0.69, 0.027, 0.036);
            S.bone('mouth', 0, 0.625, 0.2, 'head');
            const f = S.front(0, 0.63)[2];
            S.geo('head', 'beak', new THREE.SphereGeometry(1, 16, 12), 0, 0.64, f + 0.012, 0.12, 0, 0, [0.043, 0.02, 0.05]);
            S.geo('mouth', 'beak', new THREE.SphereGeometry(1, 14, 10), 0, 0.622, f + 0.006, -0.1, 0, 0, [0.033, 0.013, 0.038]);
            S.belt('chest', 'bow', 0.492, 0.018, -0.02, -0.004);
            const b = S.front(0, 0.468);
            S.bone('bell', 0, 0.468, b[2] + 0.02, 'chest');
            S.pair(s => { S.geo('bell', 'bow', new THREE.ConeGeometry(0.052, 0.085, S.lod === 2 ? 8 : 20), 0.045 * s, 0.468, b[2] + 0.024, 0, 0, s * PI / 2, [1, 1, 0.55]); });
            S.sphere('bell', 'bow', 0, 0.468, b[2] + 0.03, [0.022, 0.024, 0.022]);
        }
    },

    /* 로봇 펫 */
    5: {
        pal: { base: [0xe6ebf5, 0.28], navy: [0x2b3a68, 0.35], grey: [0x9fb0d0, 0.3], visor: [0x0b1026, 0.08], light: [0x39e2ff, 0.2, 1.1], ball: [0x2f7dff, 0.18, 0.5], ring: [0x5aa8ff, 0.3, 0.3] },
        draw(S) {
            spine(S, [0, 0.22, 0], [0, 0.32, 0], [0, 0.46, 0]);
            S.box('head', 'base', [0, 0.645, 0], [0.235, 0.18, 0.19], 0.135, 0.01);
            S.ball('chest', 'base', [0, 0.37, 0], [0.145, 0.085, 0.115], 0.03);
            S.cone('chest', 'base', [0, 0.36, 0], [0, 0.3, 0], 0.125, 0.09, 0.02, 0.85);
            S.box('body', 'navy', [0, 0.235, 0], [0.085, 0.045, 0.075], 0.035, 0.006);
            S.box('chest', 'navy', [0, 0.36, -0.125], [0.085, 0.075, 0.045], 0.03, 0.006);
            S.cone('head', 'navy', [0, 0.44, 0], [0, 0.5, 0], 0.06, 0.06, 0.004);
            S.pair((s, L) => {
                const a = 'arm' + L, l = 'leg' + L;
                S.bone(a, 0.165 * s, 0.385, 0, 'chest'); S.bone(a + '2', 0.225 * s, 0.285, 0.01, a);
                S.ball(a, 'navy', [0.17 * s, 0.385, 0], [0.043, 0.043, 0.043], 0.004); S.cone(a, 'navy', [0.175 * s, 0.375, 0], [0.225 * s, 0.285, 0.01], 0.024, 0.024, 0.004);
                S.cone(a + '2', 'base', [0.226 * s, 0.275, 0.012], [0.24 * s, 0.2, 0.03], 0.04, 0.05, 0.004); S.ball(a + '2', 'navy', [0.243 * s, 0.165, 0.038], [0.04, 0.034, 0.042], 0.004);
                S.bone(l, 0.07 * s, 0.215, 0, 'body'); S.bone(l + '2', 0.08 * s, 0.125, 0.005, l);
                S.cone(l, 'navy', [0.07 * s, 0.205, 0], [0.08 * s, 0.125, 0.005], 0.034, 0.03, 0.004);
                S.cone(l + '2', 'base', [0.081 * s, 0.115, 0.005], [0.085 * s, 0.075, 0.01], 0.043, 0.055, 0.004); S.box(l + '2', 'navy', [0.087 * s, 0.034, 0.03], [0.058, 0.032, 0.086], 0.028, 0.008);
            });
            S.soft = 0.006;
            S.skin();
            S.decal('head', 'visor', 0, 0.64, rrect(0.182, 0.118, 4), { lift: 0.007, dome: 0.006 });
            S.pair((s, L) => { S.bone('eye' + L, ...S.front(0.075 * s, 0.65), 'head'); S.decal('eye' + L, 'light', 0.075 * s, 0.65, oval(0.026, 0.038), { lift: 0.018, dome: 0.003 }); S.decal('eye' + L, 'hi', 0.075 * s - 0.006, 0.665, oval(0.009, 0.011), { lift: 0.0245 }); });
            S.bone('mouth', ...S.front(0, 0.585), 'head');
            S.line('mouth', 'light', [[-0.026, 0.59], [-0.012, 0.582], [0.012, 0.582], [0.026, 0.59]], 0.0045, 0.018);
            S.decal('head', 'hi', -0.128, 0.715, oval(0.022, 0.0085), { lift: 0.0165, tilt: 0.5 });
            // 귀 원판, 안테나, 가슴 램프, 등 제트
            const n = [36, 20, 10][S.lod], cyl = (r, h) => new THREE.CylinderGeometry(r, r, h, n);
            S.pair(s => { S.geo('head', 'grey', cyl(0.078, 0.04), 0.24 * s, 0.645, 0, 0, 0, PI / 2); S.geo('head', 'ball', cyl(0.062, 0.022), 0.268 * s, 0.645, 0, 0, 0, PI / 2); S.geo('head', 'base', cyl(0.032, 0.012), 0.284 * s, 0.645, 0, 0, 0, PI / 2); });
            S.geo('head', 'grey', new THREE.CylinderGeometry(0.04, 0.062, 0.03, n), 0, 0.833, 0);
            S.bone('tip', 0, 0.84, 0, 'head'); S.bone('tip2', 0, 0.9, 0, 'tip');
            S.tube('tip', 'navy', [[0, 0.84, 0], [0, 0.93, 0]], 0.013);
            S.geo('tip2', 'grey', new THREE.TorusGeometry(0.052, 0.0095, S.lod === 2 ? 4 : 8, n), 0, 0.945, 0, PI / 2);
            S.sphere('tip2', 'ball', 0, 0.955, 0, 0.044);
            const c = S.front(0, 0.375)[2];
            S.geo('chest', 'light', cyl(0.024, 0.012), 0, 0.375, c + 0.002, PI / 2 - 0.05); S.geo('chest', 'navy', new THREE.TorusGeometry(0.028, 0.006, 6, n), 0, 0.375, c + 0.003);
            S.pair(s => { S.geo('chest', 'grey', new THREE.CylinderGeometry(0.02, 0.032, 0.05, n), 0.045 * s, 0.275, -0.135); S.geo('chest', 'light', cyl(0.022, 0.006), 0.045 * s, 0.249, -0.135); });
        }
    },

    /* 아기 여우 */
    6: {
        pal: { base: [0xf3ecea, 0.72], fluff: [0xf7f2f2, 0.75], tint: [0xffc6cd, 0.75], sock: [0xf6e6e2, 0.7], mark: [0xffc9cf, 0.7], ear: [0xf0545e, 0.7], collar: [0xe5282e, 0.45], bell: [0xffb81f, 0.24, 0.1], line: [0x3a2026, 0.5], iris: [0x8a3b3f, 0.2, 0.25], nose: [0x3a2026, 0.25] },
        draw(S) {
            spine(S, [0, 0.19, -0.01], [0, 0.32, 0], [0, 0.43, 0.01]);
            S.ball('head', 'base', [0, 0.62, 0.005], [0.24, 0.195, 0.2], 0.05);
            S.pair(s => { S.ball('head', 'base', [0.15 * s, 0.555, 0.045], [0.12, 0.09, 0.11], 0.08, [0, 0, 0.3 * s]); S.cone('head', 'base', [0.2 * s, 0.55, 0.02], [0.315 * s, 0.5, -0.02], 0.055, 0.006, 0.05, 0.6); });
            S.cone('head', 'base', [0, 0.565, 0.13], [0, 0.55, 0.255], 0.085, 0.03, 0.07);
            S.ball('chest', 'base', [0, 0.345, 0], [0.12, 0.12, 0.108], 0.07);
            S.ball('chest', 'fluff', [0, 0.365, 0.065], [0.08, 0.075, 0.055], 0.04);
            S.ball('body', 'base', [0, 0.205, -0.01], [0.145, 0.125, 0.132], 0.09);
            S.pair((s, L) => { S.bone('ear' + L, 0.135 * s, 0.76, -0.01, 'head'); S.cone('ear' + L, 'base', [0.135 * s, 0.75, -0.01], [0.205 * s, 1.04, -0.04], 0.112, 0.022, 0.05, 0.42); });
            limb(S, 'arm', 'chest', [0.1, 0.365, 0.03], [0.165, 0.305, 0.065], [0.19, 0.25, 0.11], [0.045, 0.043, 0.042], 'base', { key: 'sock', c: [0.191, 0.24, 0.115], r: [0.049, 0.046, 0.052] });
            limb(S, 'leg', 'body', [0.075, 0.165, 0], [0.085, 0.095, 0.01], [0.087, 0.055, 0.015], [0.068, 0.052, 0.045], 'base', { key: 'sock', c: [0.088, 0.04, 0.036], r: [0.056, 0.041, 0.08] });
            // 풍성한 꼬리
            tail(S, ['base', 'base', 'fluff'], [[0, 0.17, -0.11, 0.045], [-0.08, 0.17, -0.22, 0.085], [-0.19, 0.27, -0.3, 0.125], [-0.26, 0.43, -0.33, 0.085]], 0.07);
            S.bone('tail4', -0.26, 0.43, -0.33, 'tail3'); S.cone('tail4', 'tint', [-0.26, 0.44, -0.33], [-0.235, 0.6, -0.32], 0.075, 0.006, 0.06);
            S.cone('tail3', 'fluff', [-0.24, 0.33, -0.32], [-0.36, 0.44, -0.33], 0.05, 0.006, 0.05); S.cone('tail3', 'fluff', [-0.17, 0.33, -0.36], [-0.13, 0.5, -0.38], 0.05, 0.006, 0.05);
            S.floor(0.006, 0.02);
            S.pair(s => S.dab('ear', 0, 0, 0, 1, (x, y, z) => { const u = (y - 0.775) / 0.21, c = 0.143 + u * 0.05; return z < 0.004 - u * 0.03 || u < 0 || u > 1 ? 0 : max(0, min(1, (0.066 * (1 - u) * min(1, 0.35 + u * 4) - abs(x * s - c)) / 0.036 + 0.5)); }));
            S.dab('mark', [0, 0.755, 0.17], [0.02, 0.05, 0.08], 0.5, 0.9);
            S.pair(s => S.dab('mark', [0.045 * s, 0.75, 0.17], [0.012, 0.03, 0.08], 0.5, 0.8));
            blush(S, 0.165, 0.545, 0.04, 0.85);
            S.skin();
            eyes(S, 0.1, 0.615, 0.035, 0.041, { iris: 'iris', tilt: 0.12 });
            // 눈꼬리가 올라간 속눈썹
            S.pair((s, L) => S.line('eye' + L, 'line', [[0.056, 0.626], [0.075, 0.655], [0.105, 0.665], [0.135, 0.652], [0.162, 0.662]].map(([x, y]) => [x * s, y]), t => 0.0085 * (1.05 - 0.75 * abs(t - 0.45)), 0.011));
            const p = S.ray([0, 0.562, 1], [0, 0, -1]);
            S.sphere('head', 'nose', 0, 0.566, p[2] - 0.002, [0.017, 0.012, 0.012]);
            S.bone('mouth', 0, 0.535, 0.23, 'head');
            S.line('mouth', 'line', [[-0.046, 0.533], [-0.03, 0.522], [-0.012, 0.527], [0, 0.543], [0.012, 0.527], [0.03, 0.522], [0.046, 0.533]], 0.0052, 0.003);
            collar(S, 0.413, -0.01, [0, 0.36, 0.16], 0.022);
            // 목걸이에 달린 작은 스카프
            S.pair(s => S.geo('chest', 'collar', new THREE.ConeGeometry(0.04, 0.085, S.lod === 2 ? 6 : 14), 0.066 * s, 0.368, 0.125, PI - 0.25, 0, 0.35 * s, [1, 1, 0.45]));
        }
    },

    /* 구름 정령 */
    7: {
        pal: { base: [0xeaf3fc, 0.85, 0.08], shade: [0x8fc0f5, 0.8, 0.12], limb: [0xbfe0fb, 0.45, 0.15], eye: [0x2f6fe0, 0.15, 0.25], star: [0xffb41e, 0.3, 0.35], blush: [0xffb3c8, 0.8], line: [0x3a6fc0, 0.5], core: [0x9fd8ff, 0.4, 0.7] },
        draw(S) {
            spine(S, [0, 0.2, 0], [0, 0.32, 0], [0, 0.42, 0]);
            // 뭉게뭉게 머리
            S.ball('head', 'base', [0, 0.625, 0.01], [0.215, 0.175, 0.185], 0.03);
            [[0.2, 0.585, 0.01, 0.12], [-0.2, 0.585, 0.01, 0.12], [0.145, 0.72, 0, 0.125], [-0.145, 0.72, 0, 0.12], [0.015, 0.775, 0, 0.135], [0.1, 0.51, 0, 0.1], [-0.1, 0.51, 0, 0.1], [0.12, 0.6, -0.13, 0.12], [-0.12, 0.6, -0.13, 0.12], [0, 0.7, -0.13, 0.13]].forEach(([x, y, z, r]) => S.ball('head', 'base', [x, y, z], [r, r * 0.94, r * 0.95], 0.028));
            S.cone('chest', 'limb', [0, 0.38, 0], [0, 0.31, 0], 0.075, 0.1, 0.05);
            S.ball('body', 'limb', [0, 0.235, 0], [0.12, 0.1, 0.1], 0.07);
            limb(S, 'arm', 'chest', [0.08, 0.355, 0.01], [0.15, 0.31, 0.03], [0.195, 0.27, 0.05], [0.035, 0.036, 0.038], 'limb', { c: [0.2, 0.267, 0.053], r: [0.043, 0.04, 0.042] });
            limb(S, 'leg', 'body', [0.06, 0.18, 0], [0.072, 0.115, 0.005], [0.08, 0.075, 0.01], [0.06, 0.05, 0.036], 'limb', { c: [0.083, 0.062, 0.014], r: [0.04, 0.04, 0.05] });
            S.dab('shade', 0, 0, 0, 1, (x, y, z, ny) => (y > 0.38 ? max(0, min(1, 0.2 - ny * 0.75)) * 0.75 : 0));
            S.dab('white', [0, 0.25, 0.11], [0.06, 0.055, 0.06], 0.7, 0.9);
            blush(S, 0.15, 0.575, 0.036, 0.8);
            S.skin();
            eyes(S, 0.077, 0.625, 0.03, 0.046);
            S.bone('mouth', ...S.front(0, 0.568), 'head');
            S.line('mouth', 'line', [[-0.022, 0.574], [-0.01, 0.565], [0.01, 0.565], [0.022, 0.574]], 0.0052, 0.004);
            // 떠 있는 별
            S.bone('tip', 0, 0.98, 0, 'head');
            const s = new THREE.Shape(), R = 0.092;
            for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, r = i % 2 ? R * 0.55 : R; if (i) s.lineTo(cos(a) * r, sin(a) * r); else s.moveTo(cos(a) * r, sin(a) * r); }
            s.closePath();
            S.geo('tip', 'star', new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: [4, 3, 1][S.lod], steps: 1 }).translate(0, 0, -0.011), 0, 0.98, 0, 0, 0, 0.16);
            // 곁을 맴도는 조각구름
            S.bone('orbit', 0, 0.3, 0);
            [[0.33, 0.2, 0.05, 0.034], [0.3, 0.215, 0.05, 0.026], [-0.31, 0.38, -0.1, 0.028], [-0.285, 0.37, -0.1, 0.022]].forEach(([x, y, z, r]) => S.sphere('orbit', 'base', x, y, z, r));
        }
    },

    /* 미니 골렘 */
    8: {
        pal: { base: [0x86725e, 0.92], dark: [0x54473b, 0.95], hole: [0x1d1714, 0.95], moss: [0x6d9c3c, 0.95], light: [0x3dffe0, 0.2, 1.3], leaf: [0x63c43a, 0.6, 0.05], stem: [0x4a9430, 0.6], crys: [0x45e6d2, 0.12, 0.65] },
        draw(S) {
            spine(S, [0, 0.25, 0], [0, 0.36, 0], [0, 0.52, 0]);
            S.noise = S.lod === 2 ? 0 : 0.0042;
            const B = (b, key, c, h, r = 0.035, rot) => S.box(b, key, c, h, r, 0.004, rot);
            // 층층이 쌓인 머리
            B('head', 'base', [0, 0.785, 0], [0.165, 0.055, 0.145], 0.035, [0, 0.05, 0.02]);
            B('head', 'base', [0, 0.7, 0.012], [0.195, 0.045, 0.165], 0.03, [0, -0.03, -0.015]);
            B('head', 'hole', [0, 0.625, -0.01], [0.15, 0.055, 0.105], 0.015); B('head', 'base', [0, 0.626, -0.1], [0.17, 0.05, 0.05], 0.025);
            S.pair(s => B('head', 'base', [0.168 * s, 0.628, 0.01], [0.042, 0.052, 0.14], 0.025));
            B('head', 'base', [0, 0.628, 0.115], [0.024, 0.045, 0.028], 0.014);
            B('head', 'base', [0, 0.548, 0.01], [0.18, 0.036, 0.155], 0.026, [0, 0.03, 0.02]);
            B('chest', 'base', [-0.075, 0.43, 0], [0.125, 0.085, 0.14], 0.035, [0, 0.04, 0.05]);
            B('chest', 'base', [0.105, 0.435, 0.005], [0.1, 0.082, 0.135], 0.035, [0, -0.05, -0.04]);
            B('body', 'base', [0.02, 0.29, 0], [0.155, 0.065, 0.12], 0.035, [0, 0.05, 0.02]);
            B('body', 'dark', [0, 0.22, 0], [0.1, 0.045, 0.09], 0.025);
            S.pair((s, L) => {
                const a = 'arm' + L, l = 'leg' + L;
                S.bone(a, 0.215 * s, 0.47, 0, 'chest'); S.bone(a + '2', 0.285 * s, 0.33, 0.01, a);
                B(a, 'base', [0.258 * s, 0.445, 0], [0.068, 0.072, 0.078], 0.034, [0, 0, 0.25 * s]);
                S.cone(a, 'dark', [0.265 * s, 0.4, 0], [0.285 * s, 0.32, 0.01], 0.037, 0.037, 0.004);
                B(a + '2', 'base', [0.3 * s, 0.255, 0.015], [0.073, 0.076, 0.08], 0.034, [0, 0, 0.12 * s]);
                [0, 1].forEach(i => B(a + '2', 'base', [(0.275 + i * 0.056) * s, 0.165, 0.035], [0.025, 0.028, 0.04], 0.016));
                S.bone(l, 0.085 * s, 0.215, 0, 'body'); S.bone(l + '2', 0.1 * s, 0.12, 0.005, l);
                B(l, 'base', [0.095 * s, 0.165, 0], [0.058, 0.045, 0.06], 0.026); B(l + '2', 'base', [0.105 * s, 0.056, 0.018], [0.074, 0.05, 0.092], 0.03, [0, 0.08 * s, 0]);
            });
            S.soft = 0.006;
            // 위쪽을 보는 면에 앉은 이끼와 군데군데 어두운 돌빛
            S.dab('dark', 0, 0, 0, 1, (x, y, z) => max(0, sin(x * 19 + 2) * sin(y * 17) * sin(z * 15 + 1)) * 0.65);
            S.dab('moss', 0, 0, 0, 1, (x, y, z, ny) => (ny > 0.45 && sin(x * 14 + z * 9 + y * 5) > -0.1 && y > 0.4 ? min(1, (ny - 0.45) * 3) * 0.9 : 0));
            S.skin();
            S.noise = 0;
            S.pair((s, L) => { S.bone('eye' + L, 0.078 * s, 0.628, 0.1, 'head'); S.geo('eye' + L, 'light', new THREE.SphereGeometry(1, [20, 14, 8][S.lod], [14, 10, 6][S.lod]), 0.078 * s, 0.628, 0.1, 0, 0, 0, [0.044, 0.034, 0.018]); S.geo('eye' + L, 'hi', new THREE.SphereGeometry(1, 8, 6), 0.078 * s - 0.012, 0.64, 0.115, 0, 0, 0, [0.009, 0.008, 0.004]); });
            S.bone('mouth', 0, 0.55, 0.16, 'head');
            // 가슴 균열의 빛
            S.tube('chest', 'light', [[0.02, 0.5, 0.143], [0.008, 0.455, 0.146], [0.026, 0.42, 0.146], [0.012, 0.37, 0.142]], t => 0.0085 * (1.1 - abs(t - 0.5)));
            // 어깨와 등에 돋은 수정
            const cr = (b, x, y, z, rx, rz, h, r) => S.geo(b, 'crys', (g => { const q = g.toNonIndexed(); q.computeVertexNormals(); return q; })(new THREE.CylinderGeometry(0.72, 1, 1, 6, 1)), x, y, z, rx, 0, rz, [r, h, r]);
            const crystal = (b, x, y, z, rx, rz, h, r) => { cr(b, x, y, z, rx, rz, h, r); const m = new THREE.Vector3(0, h / 2 + r * 0.45, 0).applyEuler(new THREE.Euler(rx, 0, rz)); const c = new THREE.ConeGeometry(0.72 * r, r * 0.9, 6).toNonIndexed(); c.computeVertexNormals(); S.geo(b, 'crys', c, x + m.x, y + m.y, z + m.z, rx, 0, rz); };
            crystal('armL', 0.285, 0.53, -0.02, -0.2, -0.35, 0.1, 0.028); crystal('armL', 0.245, 0.525, -0.045, -0.45, 0.1, 0.07, 0.02); crystal('armR', -0.275, 0.525, -0.03, -0.35, 0.3, 0.075, 0.022);
            crystal('chest', 0.03, 0.47, -0.16, -0.95, 0, 0.13, 0.034); crystal('chest', -0.05, 0.43, -0.155, -1.15, 0.35, 0.09, 0.025); crystal('chest', 0.1, 0.42, -0.15, -1.2, -0.4, 0.08, 0.022);
            // 새싹
            S.bone('tip', 0, 0.83, 0, 'head'); S.bone('tip2', 0, 0.92, 0, 'tip');
            S.tube('tip', 'stem', [[0, 0.825, 0], [0.008, 0.88, 0], [0, 0.94, 0]], t => 0.0125 - t * 0.004);
            const w = () => [[S.at.tip2, 0, 0, 0], [1, 0, 0, 0]];
            S.pair(s => { const n = S.lod === 2 ? 8 : 16, pts = []; for (let i = 0; i < n; i++) { const a = -i / n * PI * 2 * s, u = (1 - cos(a)) / 2, v = sin(a) * 0.05 * (1 - u * 0.35) * (u < 0.98 ? 1 : 0); pts.push([s * u * 0.145, 0.935 + sin(u * PI * 0.9) * 0.055 - u * 0.005, v]); } S.sheet('leaf', pts, 0.006, w, 'moss'); });
        }
    }
};

/* ───────── 그물·재질 창고 (같은 펫은 하나를 나눠 쓴다) ───────── */
const sculpts = {}, geos = {};
let env = null, solid = null;
const glass = {};
export const setPetEnv = t => { env = t; };
function sculpt(id, lod) {
    const k = id + '/' + lod;
    if (sculpts[k]) return sculpts[k];
    const S = new Sculpt(lod);
    MODELS[id].draw(S);
    const parts = ['solid', 'glass'].filter(p => S.parts[p].n).map(p => ({ part: p, geo: S.shape(p) }));
    return (sculpts[k] = { S, parts, inv: S.bones.map(b => new THREE.Matrix4().makeTranslation(-b.x, -b.y, -b.z)) });
}
/* 색을 입힌 그물들. 위치·뼈 정보는 색이 달라도 함께 쓴다 */
export function petGeometry(id, skin, lod) {
    const k = [id, skin, lod].join('/');
    if (geos[k]) return geos[k];
    const { S, parts } = sculpt(id, lod), M = MODELS[id], pal = { ...COMMON, ...M.pal };
    Object.entries(PETS[id].skins[skin].pal || {}).forEach(([n, c]) => { pal[n] = [c, ...(pal[n] || [0, 0.6]).slice(1)]; });
    return (geos[k] = parts.map(({ part, geo }) => {
        const g = new THREE.BufferGeometry(), { color, fx } = S.colors(part, pal);
        ['position', 'normal', 'skinIndex', 'skinWeight'].forEach(n => g.setAttribute(n, geo.attributes[n]));
        g.setAttribute('color', color); g.setAttribute('fx', fx); g.setIndex(geo.index);
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.9);
        g.userData = { shared: true, part };
        return g;
    }));
}
/* 부드러운 피부 느낌: 부위별 광택(fx.x)·은은한 빛(fx.y)에 가장자리 빛을 더한다 */
function material(opacity) {
    const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, envMap: env, envMapIntensity: opacity < 1 ? 1 : 0.6, transparent: opacity < 1, opacity, clearcoat: opacity < 1 ? 0.8 : 0, clearcoatRoughness: 0.08 });
    m.onBeforeCompile = sh => {
        sh.vertexShader = 'attribute vec2 fx; varying vec2 vFx;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFx = fx;');
        sh.fragmentShader = 'varying vec2 vFx;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFx.x;')
            .replace('#include <emissivemap_fragment>', 'float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);\ntotalEmissiveRadiance += diffuseColor.rgb * (0.12 + vFx.y + rim * 0.4);' + (opacity < 1 ? '\ndiffuseColor.a = mix(diffuseColor.a, 1.0, rim);' : ''))
            // 밝은 털이 하얗게 날아가지 않도록 밝은 쪽을 부드럽게 눌러 준다
            .replace('#include <opaque_fragment>', 'vec3 over = max(outgoingLight - 0.55, 0.0);\nvec3 soft = min(outgoingLight, 0.55) + 0.45 * (1.0 - exp(-over / 0.8));\nfloat top = max(max(outgoingLight.r, outgoingLight.g), max(outgoingLight.b, 0.001)), topS = max(max(soft.r, soft.g), soft.b);\noutgoingLight = mix(soft, outgoingLight * topS / top, 0.7);\n#include <opaque_fragment>');
    };
    m.userData.shared = true;
    return m;
}
const matFor = (id, part) => (part === 'glass' ? glass[id] || (glass[id] = material(MODELS[id].glass)) : solid || (solid = material(1)));

/* 펫 한 마리. userData: bones(이름 → 뼈) · rest · setLod() · dispose() */
export function buildPet(id, skin = 0, lod = 1) {
    const { S, inv } = sculpt(id, lod), root = new THREE.Group(), bones = S.bones.map(b => { const o = new THREE.Bone(); o.name = b.name; return o; }), B = {};
    S.bones.forEach((b, i) => { const p = S.bones[b.parent]; bones[i].position.set(b.x - (p ? p.x : 0), b.y - (p ? p.y : 0), b.z - (p ? p.z : 0)); if (p) bones[b.parent].add(bones[i]); else root.add(bones[i]); B[b.name] = bones[i]; bones[i].userData.rest = bones[i].position.clone(); });
    const skel = new THREE.Skeleton(bones, inv), sphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.1), zero = new THREE.Matrix4();
    const meshes = petGeometry(id, skin, lod).map(g => {
        const m = new THREE.SkinnedMesh(g, matFor(id, g.userData.part));
        m.bind(skel, zero); m.boundingSphere = sphere; m.castShadow = g.userData.part === 'solid' || id === 3; m.receiveShadow = false; m.renderOrder = g.userData.part === 'glass' ? 2 : 0;
        root.add(m);
        return m;
    });
    let now = lod;
    Object.assign(root.userData, {
        id, skin, bones: B, meshes,
        setLod(l) { if (l === now) return; now = l; petGeometry(id, skin, l).forEach((g, i) => { meshes[i].geometry = g; }); },
        dispose() { root.removeFromParent(); skel.dispose(); }
    });
    return root;
}
