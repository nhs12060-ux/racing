// 클래식 아이템전 설정값 모음. 밸런스는 이 파일의 숫자만 고치면 된다 (거리 u, 시간 초)

export const RACERS = 8;                 // 한 판 참가 인원. 모자란 자리는 AI 가 채운다
export const SLOTS = 2;                  // 보관 칸 수

/* 아이템 12종. kind: attack 공격 / guard 방어 / assist 보조, hue: 슬롯 배경색 */
export const ITEMS = {
    missile: { name: '추적 미사일', kind: 'attack', hue: '#ff5a4d', range: 170, speed: 118, life: 6, hitR: 3.4 },
    bolt: { name: '번개', kind: 'attack', hue: '#ffc928', range: 260, max: 4 },
    bomb: { name: '에너지 폭탄', kind: 'attack', hue: '#b14dff', behind: 7.5, life: 14, r: 3.6, arm: 0.35 },
    snow: { name: '스노볼', kind: 'attack', hue: '#6fd0ff', speed: 88, plus: 26, life: 6, r: 3, turn: 1.15, hits: 3 },
    shield: { name: '에너지 실드', kind: 'guard', hue: '#2fb6ff', time: 8 },
    super: { name: '슈퍼 부스터', kind: 'assist', hue: '#ff7a1a', time: 2.6 },
    warp: { name: '순간이동', kind: 'assist', hue: '#7a5cff', far: 70, near: 32 },
    magnet: { name: '자석', kind: 'assist', hue: '#ff3d7a', range: 130, time: 3, stop: 8 },
    ghost: { name: '유령', kind: 'guard', hue: '#9fb4d8', time: 5 },
    slick: { name: '미끄럼 함정', kind: 'attack', hue: '#25c48a', behind: 6.5, life: 18, r: 3.1, hits: 3, arm: 0.35 },
    ice: { name: '아이스 크리스털', kind: 'attack', hue: '#39a0ff', r: 48 },
    star: { name: '스타 모드', kind: 'guard', hue: '#ffb300', time: 6 }
};
export const ITEM_IDS = Object.keys(ITEMS);

/* 공격에 맞았을 때 걸리는 상태. cut: 맞는 순간 남는 속도 비율, mul: 지속시간 동안의 최고 속도 비율, grip: 접지력 비율 */
export const HITS = {
    missile: { state: 'stun', time: 1.4, cut: 0.35, mul: 0.5, grip: 1, label: '미사일' },
    bolt: { state: 'shock', time: 2.1, cut: 0.75, mul: 0.62, grip: 1, label: '번개' },
    bomb: { state: 'stun', time: 1.5, cut: 0.3, mul: 0.45, grip: 1, label: '폭탄' },
    snow: { state: 'frost', time: 1.6, cut: 0.5, mul: 0.58, grip: 0.8, label: '스노볼' },
    slick: { state: 'slip', time: 1.2, cut: 0.9, mul: 0.8, grip: 0.3, label: '미끄럼 함정' },
    ice: { state: 'frost', time: 2.4, cut: 0.8, mul: 0.62, grip: 0.85, label: '얼음' }
};
export const GRACE = 1.2;                // 공격 효과가 끝난 뒤 이 시간 동안은 다시 맞지 않는다 (연속 공격 방지)

/* 좋은 효과: 최고 속도·가속 비율 */
export const BUFFS = {
    super: { top: 1.12, acc: 1.35 },
    star: { top: 1.08, acc: 1.2 },
    magnet: { top: 1.12, far: 1.3, acc: 1.5 }      // 가까우면 top, 사거리 끝이면 far 배까지
};

/* 순위별 획득 확률(가중치). 한 칸이 순위 구간 하나이고, 숫자가 클수록 잘 나온다 */
export const ODDS = [
    { upTo: 2, w: { shield: 24, ghost: 17, slick: 11, bomb: 9, super: 11, star: 5, ice: 6, snow: 6, magnet: 4, missile: 3, warp: 3, bolt: 1 } },
    { upTo: 5, w: { shield: 11, ghost: 8, slick: 8, bomb: 8, super: 12, star: 5, ice: 9, snow: 10, magnet: 9, missile: 13, warp: 5, bolt: 4 } },
    { upTo: 8, w: { shield: 4, ghost: 4, slick: 3, bomb: 4, super: 13, star: 9, ice: 8, snow: 9, magnet: 10, missile: 17, warp: 8, bolt: 11 } }
];
export const REPEAT = 0.35;              // 방금 얻은 것·들고 있는 것과 같은 아이템이 또 나올 확률을 이 비율로 줄인다

/* 아이템 상자. every: 줄 간격, respawn: 다시 생기는 시간, r: 닿는 거리 */
export const BOX = {
    every: 430, minRows: 4, maxRows: 12, respawn: 5, r: 3.1,
    minWidth: 7,                         // 본도로 반폭이 이보다 좁으면 놓지 않는다
    cutWidth: 4.5,                       // 지름길 반폭이 이보다 좁으면 놓지 않는다
    /* 맵별 조정: {respawn, every, rows: [[도로 번호, 프레임], …]}. rows 를 주면 자동 배치 대신 그 자리에 놓는다 */
    maps: {
        15: { respawn: 5.5 }, 19: { every: 480 }, 20: { every: 480 }, 21: { every: 470 }, 22: { every: 480 }, 23: { every: 480 }, 24: { every: 440 }
    }
};

/* AI 난이도별 판단력. think: 판단 간격, wait: 얻은 뒤 쓰기까지 최소 시간, skill: 상황에 맞게 쓸 확률, dodge: 함정을 피할 확률, guard: 위험을 알아챌 확률 */
export const AI_SKILL = {
    beginner: { think: [0.9, 1.6], wait: [2.5, 5], skill: 0.45, seek: 0.55, dodge: 0.25, guard: 0.3 },
    mid: { think: [0.45, 0.9], wait: [1.2, 3], skill: 0.75, seek: 0.8, dodge: 0.55, guard: 0.65 },
    expert: { think: [0.2, 0.4], wait: [0.5, 1.5], skill: 0.95, seek: 0.95, dodge: 0.85, guard: 0.92 },
    pro: { think: [0.12, 0.2], wait: [0.35, 0.8], skill: 1, seek: 1, dodge: 0.97, guard: 0.97 }      // 무엇을 언제 쓸지는 pro-items.js
};

/* 완주 보상 (1위 → 8위) */
export const REWARD = { coin: [100, 80, 65, 50, 40, 32, 26, 20], trophy: [6, 4, 3, 2, 1, 0, 0, 0] };

export const tierOf = rank => { const i = ODDS.findIndex(o => rank <= o.upTo); return i < 0 ? ODDS.length - 1 : i; };
/* 순위와 지금 들고 있는 것을 보고 하나 뽑는다 */
/* lucky: 펫의 행운. 한 단계 뒤 순위의 표를 쓰되, 강한 아이템(STRONG)은 원래 확률보다 잘 나오지 않게 묶는다 */
export const STRONG = ['star', 'bolt', 'missile'];
const TOTALS = ODDS.map(o => Object.values(o.w).reduce((a, b) => a + b, 0));
export function luckyOdds(rank) {
    const t = tierOf(rank), n = Math.min(ODDS.length - 1, t + 1), w = { ...ODDS[n].w };
    const part = STRONG.map(k => Math.min(w[k] / TOTALS[n], ODDS[t].w[k] / TOTALS[t])), rest = TOTALS[n] - STRONG.reduce((a, k) => a + w[k], 0), all = part.reduce((a, b) => a + b, 0);
    STRONG.forEach((k, i) => { w[k] = part[i] * rest / (1 - all); });                       // 나머지와 합쳤을 때 이 비율이 되는 값
    return w;
}
export function roll(rank, has = [], last = '', rand = Math.random, lucky = false) {
    const w = lucky ? luckyOdds(rank) : ODDS[tierOf(rank)].w, again = lucky ? 0 : REPEAT, list = ITEM_IDS.map(id => [id, w[id] * (has.includes(id) || id === last ? again : 1)]);
    let p = rand() * list.reduce((a, b) => a + b[1], 0);
    for (const [id, v] of list) if ((p -= v) < 0) return id;
    return ITEM_IDS[0];
}
