// 맵 목록: 기존 10개(크기 보정) + 새 맵 6개
import { LAYOUTS, MAPS as BASE, tgBuild } from './tracks.js';
import { REDESIGN, CIRCUITS, HAZARDS } from './circuits.js';
import { TEMPLE } from './temple-map.js';
import { FIVE } from './five-maps.js';

/* 기존 맵: 일반 길을 12% 길게, 지름길은 폭을 좁게 */
const K = 1.12;
const P = a => { if (a) { a[0] *= K; a[1] *= K; } };
const V = v => { P(v); if (v[2]) v[2] *= K; };
Object.values(LAYOUTS).forEach(L => {
    if (L.verts) L.verts.forEach(V);
    if (L.fn) { const f = L.fn; L.fn = t => { const p = f(t); return [p[0] * K, p[1] * K]; }; }
    (L.hkeys || []).forEach(P);
    (L.ramps || []).forEach(r => P(r.at));
    (L.smallRamps || []).forEach(r => { P(r.at); P(r.aim); });
    (L.pads || []).forEach(P);
    (L.pillars || []).forEach(p => { p.x *= K; p.z *= K; });
    (L.branches || []).forEach(b => {
        b.verts.forEach(V);
        if (b.kind === 'cut') b.w = 8.5;
        if (b.kind === 'upper') b.w = 11;
    });
});

/* ---------- 새 맵 레이아웃 ---------- */
const village = t => [Math.cos(t) * (235 + 22 * Math.cos(3 * t)), Math.sin(t) * (170 + 14 * Math.sin(2 * t))];
const beach = t => { const r = 245 + 44 * Math.sin(2 * t + 0.6) + 26 * Math.sin(5 * t); return [Math.cos(t) * r * 1.3, Math.sin(t) * r]; };
const sakura = t => { const r = 250 + 36 * Math.sin(3 * t) + 20 * Math.sin(6 * t + 1); return [Math.cos(t) * r * 1.2, Math.sin(t) * r]; };
const at = (fn, t, h) => { const p = fn(t); return h === undefined ? p : [p[0], p[1], h]; };

const NEW = {
    11: {
        name: '초보자의 마을', desc: '넓고 완만한 마을 한 바퀴. 처음이라면 여기부터!', level: 1,
        layout: { W: 20, fn: village, pads: [at(village, 0.6), at(village, 2.4), at(village, 4.2), at(village, 5.4)] },
        skyTop: 0x1668e8, sky: 0x69c0ff, horizon: 0xeaf7ff, ground: 0x59bf4d, groundDot: 0x3f9d3b,
        road: 0x5a6078, rail: 0xffffff, grip: 1, sun: 'rgba(255,250,225,1)', fog: 0.0019,
        trees: [['house', 0xef4444, 0x7dd3fc, 2], ['house', 0x3b82f6, 0xfde68a, 2], ['round', 0x2f9e44, 0x9be35a, 5], ['pine', 0x2b7a3a, 0x8bd45a, 2], ['bush', 0x2f8f46, 0x7fd05a, 3]],
        palette: [0xff6b9d, 0xffd166, 0x60a5fa, 0xffffff],
        mount: { low: 0x4c9a4f, mid: 0x79b86b, high: 0xa5d08d, snow: null }, cloud: 'rgba(255,255,255,', curb: [0x3b82f6, 0xffffff]
    },
    12: {
        name: '해변 리조트', desc: '석호를 가로지르는 큰 다리 · 점프대 2곳 · 지름길 2곳', level: 2,
        layout: { W: 18, fn: beach, ramps: [{ at: at(beach, 1.95), len: 5, h: 5 }, { at: at(beach, 5.0), len: 5, h: 5 }], pads: [at(beach, 0.5), at(beach, 1.7), at(beach, 3.1), at(beach, 4.75), at(beach, 5.8)] },
        skyTop: 0x0a6fe0, sky: 0x5fd3ff, horizon: 0xfff3d6, ground: 0xf3dba0, groundDot: 0xe6c680,
        road: 0x5b6475, rail: 0xffffff, grip: 0.96, sun: 'rgba(255,246,205,1)', fog: 0.0017, sea: 0x18b5d8,
        trees: [['palm', 0x2f9b3a, 0x8fdc5a, 5], ['umbrella', 0xff5470, 0xffffff, 2], ['umbrella', 0x3b82f6, 0xffe066, 2], ['rock', 0xb08d57, 0xf0dcae, 1]],
        palette: [0xff5470, 0xffe066, 0x22d3ee, 0xffffff],
        mount: { low: 0x2f9e63, mid: 0x4fb87a, high: 0x8fd6a0, snow: null }, cloud: 'rgba(255,255,255,', curb: [0xff5470, 0xffffff]
    },
    13: {
        name: '화산 협곡', desc: '연속 ㄷ자 코너 · 점프대 · 뜨거운 노면', level: 4,
        layout: {
            W: 16,
            verts: [[-300, -240, 0], [280, -240, 70], [280, -65, 50], [60, -65, 50], [60, 65, 50], [380, 65, 50], [380, 270, 80], [-60, 270, 50], [-60, 130, 45], [-220, 130, 45], [-220, 270, 45], [-420, 270, 70], [-420, -240, 80]],
            ramps: [{ at: [20, -240], len: 5, h: 5.5 }, { at: [190, 270], len: 5, h: 5.5 }, { at: [-420, 60], len: 5, h: 5 }],
            branches: [{ kind: 'cut', w: 8.5, verts: [[20, 270, 0], [-280, 270, 0]] }],
            pads: [[-180, -240], [180, -65], [220, 65], [320, 270], [-420, 170], [-420, -90]]
        },
        skyTop: 0x1c0710, sky: 0x8c2418, horizon: 0xff9b54, ground: 0x3a2228, groundDot: 0xc2410c,
        road: 0x3a3138, rail: 0xff8a3c, grip: 0.95, dark: true, sunColor: 0xffb27a, sun: 'rgba(255,170,90,1)', fog: 0.0023, weather: 'ember',
        trees: [['rock', 0x2a1a20, 0x7a4038, 5], ['rock', 0x3b1d1a, 0xff6a2b, 2], ['crystal', 0xff4d1a, 0xffd166, 2]],
        palette: [0xff6a2b, 0xffd166, 0xef4444], mount: { low: 0x2b1418, mid: 0x5b231d, high: 0xa33a1c, snow: 0xffa54d, bands: true },
        cloud: 'rgba(120,60,60,', curb: [0xf97316, 0x1f1418]
    },
    14: {
        name: '벚꽃 계곡', desc: '산을 오르는 지그재그 · 계곡 다리 · 지름길 2곳', level: 3,
        layout: {
            W: 17, fn: sakura,
            hkeys: [at(sakura, 0, 0), at(sakura, 0.9, 9), at(sakura, 1.7, 2), at(sakura, 2.6, 11), at(sakura, 3.5, 0), at(sakura, 4.4, 8), at(sakura, 5.4, 0)],
            pads: [at(sakura, 0.4), at(sakura, 1.9), at(sakura, 3.3), at(sakura, 4.8), at(sakura, 5.7)]
        },
        skyTop: 0x5a86ea, sky: 0xbcd9ff, horizon: 0xffe4f0, ground: 0x7fc66a, groundDot: 0xf6a5c8,
        road: 0x5b5566, rail: 0xc2410c, grip: 1, sun: 'rgba(255,240,240,1)', fog: 0.0021, weather: 'petal',
        trees: [['round', 0xe85d9b, 0xffd9ea, 6], ['round', 0xf283b6, 0xffffff, 3], ['bush', 0x2f8f46, 0x9be35a, 2], ['house', 0x7c2d12, 0xfff7ed, 1]],
        palette: [0xff8fc0, 0xffffff, 0xffd166], mount: { low: 0x5c8f5a, mid: 0x7fa39a, high: 0xb7c4dd, snow: 0xffffff },
        cloud: 'rgba(255,240,248,', curb: [0xf472b6, 0xffffff]
    },
    15: {
        name: '우주 정거장', desc: '별빛 아래 오르내리는 공중 도로 · 빠른 코너', level: 4,
        layout: {
            W: 18,
            verts: [[-320, -200, 0], [80, -200, 60], [180, -60, 60], [340, -160, 60], [460, -20, 70], [320, 180, 70], [60, 90, 60], [-120, 240, 60], [-380, 180, 80], [-440, -60, 80], [-400, -200, 50]],
            hkeys: [[-320, -200, 0], [60, -200, 0], [180, -90, 9], [340, -130, 14], [440, -20, 9], [320, 160, 2], [60, 100, 12], [-120, 220, 12], [-370, 170, 0], [-430, -60, 0]],
            pads: [[-180, -200], [270, -115], [200, 135], [-30, 165], [-410, 60]]
        },
        skyTop: 0x04040f, sky: 0x101845, horizon: 0x5b3fa8, ground: 0x232845, groundDot: 0x3d4675,
        road: 0x343a5c, rail: 0x67e8f9, grip: 0.95, gravity: 0.55, dark: true, stars: true, glow: true, sunColor: 0xcfe0ff, sun: 'rgba(180,200,255,1)', fog: 0.0017,
        trees: [['dome', 0x64748b, 0xa5f3fc, 3], ['crystal', 0x8b5cf6, 0xe0c8ff, 3], ['rock', 0x475075, 0x98a3cf, 3], ['neontree', 0x22d3ee, 0xf0abfc, 2]],
        palette: [0x67e8f9, 0xf0abfc, 0xfde047], mount: { low: 0x1d2140, mid: 0x3b3f73, high: 0x6d74b0, snow: null },
        cloud: 'rgba(130,90,210,', curb: [0x22d3ee, 0x1e1b4b]
    },
    16: {
        name: '비 오는 도심', desc: '젖은 노면! 일찍 브레이크를 밟고 길게 미끄러지세요', level: 5,
        layout: {
            W: 17,
            verts: [[-260, -260, 0], [120, -260, 42], [120, -115, 42], [305, -115, 42], [305, -260, 42], [470, -260, 50], [470, 60, 55], [240, 60, 45], [240, 225, 48], [-40, 225, 45], [-40, 60, 42], [-205, 60, 42], [-205, 225, 45], [-410, 225, 65], [-410, -260, 65]],
            ramps: [{ at: [470, -120], len: 5, h: 4.5 }],
            branches: [{ kind: 'cut', w: 8.5, verts: [[-160, 60, 0], [-400, 60, 34], [-410, 0, 0]] }],
            pads: [[-150, -260], [200, -115], [470, -20], [100, 225], [-120, 60], [-410, 60]]
        },
        skyTop: 0x101a30, sky: 0x33496b, horizon: 0x8fa5c2, ground: 0x333d4e, groundDot: 0x28303f,
        road: 0x272d3a, rail: 0xfacc15, grip: 0.8, dark: true, wet: true, sunColor: 0xc7d8f5, sun: 'rgba(190,205,230,1)', fog: 0.0031, weather: 'rain',
        trees: [['tower', 0x263449, 0x6f8fb8, 5], ['tower', 0x3a2f5c, 0xf0abfc, 2], ['tower', 0x0e4a5c, 0x67e8f9, 2], ['bush', 0x234f38, 0x4f8f5a, 2]],
        palette: [0xfacc15, 0x22d3ee, 0xf472b6], mount: { low: 0x1d293d, mid: 0x334760, high: 0x5b7290, snow: null },
        cloud: 'rgba(90,105,130,', curb: [0xfacc15, 0x111827]
    }
};

const META = {
    1: ['언덕을 오르내리는 숲길 · 넓은 광장 · 지름길 2곳', 2, 1], 2: ['급 유턴 2연속 · 바위 기둥 갈림길 · 지름길', 3, 0.92], 3: ['미끄러운 빙판 · 지그재그 헤어핀', 4, 0.74],
    4: ['계단식 급커브 · 네온 기둥 갈림길', 3, 1], 5: ['언덕 · 점프대 3곳 · 헤어핀', 3, 1], 6: ['좁은 점프대로 날아가는 위쪽 지름길 2곳', 4, 1],
    7: ['중앙 타워를 도는 원형 서킷 · 갈림길', 3, 1], 8: ['8자 코스 · 다리 위아래로 교차', 3, 0.98], 9: ['긴 직선 · S자 · 헤어핀', 3, 1.04], 10: ['긴 직선 두 개 · 지그재그 · 샛길', 3, 1.02]
};
Object.entries(META).forEach(([id, [desc, level, grip]]) => Object.assign(BASE[id], { desc, level, grip }));
BASE[3].weather = 'snow';
BASE[4].dark = BASE[8].dark = true;

export const MAPS = Object.assign({}, BASE, NEW, CIRCUITS, TEMPLE, FIVE);
Object.entries(REDESIGN).forEach(([id, layout]) => { MAPS[id].layout = layout; });
Object.entries(HAZARDS).forEach(([id, h]) => { MAPS[id].hazards = h; });
// 바퀴 수: 한 바퀴가 3,300 이 넘는 긴 맵은 2바퀴, 출발과 도착이 다른 코스는 한 번, 나머지는 3바퀴
export const LONG = [3, 6, 10, 17, 18];
Object.entries(MAPS).forEach(([id, m]) => { m.laps = m.layout.open ? 1 : LONG.includes(+id) ? 2 : 3; });
export const lapText = id => (MAPS[id].layout.open ? '한 번 완주' : MAPS[id].laps + '바퀴');
export const MAP_IDS = [11, 1, 12, 14, 2, 5, 4, 7, 8, 9, 10, 3, 6, 13, 15, 19, 20, 23, 16, 17, 18, 21, 22, 24];   // 쉬운 순서

/* 지도에 그릴 모양: 본도로와 지름길 */
const shapes = {};
export function trackShape(id) {
    if (shapes[id]) return shapes[id];
    const roads = tgBuild(MAPS[id].layout, 17).roads, pts = R => R.frames.map(f => [f.x, f.z, f.y]);
    return (shapes[id] = { open: !roads[0].closed, finish: roads[0].finish, start: roads[0].start, main: pts(roads[0]), forks: roads.slice(1).map(R => ({ kind: R.kind, pts: pts(R) })) });
}