// 펫 능력 수치와 설명을 모아 둔 곳. 밸런스는 이 파일의 숫자만 고치면 된다
// ─────────────────────────────────────────────────────────────
// 새 펫의 능력을 더하려면: ABILITIES 에 한 칸을 쓰고, 효과는 pet-power.js 의 EFFECTS 에 같은 이름(kind)으로 만든다.
// speed / item: 스피드전 / 아이템전 수치. null 이면 그 모드에서는 쉰다. 배열은 강화 1·2·3단계 값
// ─────────────────────────────────────────────────────────────
import { PETS } from './pet-data.js';

export const ABILITIES = {
    1: {
        kind: 'luck', name: '행운의 발바닥', type: '아이템 특화', icon: 'fa-paw', color: '#ffb02e',
        desc: '완주하면 금화를 더 받아요. 아이템전에서는 가끔 더 좋은 아이템이 나와요.', when: '완주했을 때, 아이템 상자를 얻을 때',
        speed: { gold: [0.15, 0.18, 0.21] }, item: { gold: [0.15, 0.18, 0.21], chance: [0.12, 0.14, 0.16], wait: [0.05, 0.06, 0.07] },
        rows: [['완주 금화 증가', 'gold', '%'], ['행운이 터질 확률', 'chance', '%'], ['상자 대기시간 감소', 'wait', '%']]
    },
    2: {
        kind: 'flame', name: '화염 질주', type: '속도 특화', icon: 'fa-fire', color: '#ff5a2c',
        desc: '부스터가 더 빨라지고, 모아 둔 부스터는 조금 더 오래 달려요.', when: '부스터를 쓸 때',
        speed: { fast: [0.03, 0.04, 0.05], boost: [0.05, 0.06, 0.07] }, item: { fast: [0.03, 0.04, 0.05], boost: [0.05, 0.06, 0.07] },
        rows: [['부스터 속도 증가', 'fast', '%'], ['부스터 지속시간 증가', 'boost', '%']]
    },
    3: {
        kind: 'jelly', name: '말랑 보호막', type: '방어 특화', icon: 'fa-droplet', color: '#3f9bff',
        desc: '부딪혔을 때 잃는 속도를 줄여 줘요. 한 번 쓰면 잠깐 쉬어요.', when: '벽이나 다른 카트에 세게 부딪힐 때',
        speed: { guard: [0.15, 0.18, 0.21], cool: [12, 11, 10] }, item: { guard: [0.15, 0.18, 0.21], cool: [16, 15, 14] },
        rows: [['충돌 속도 손실 감소', 'guard', '%'], ['다시 쓰기까지', 'cool', '초']]
    },
    4: {
        kind: 'ice', name: '얼음 발걸음', type: '주행 특화', icon: 'fa-snowflake', color: '#58c7ff',
        desc: '드리프트가 안정되고, 미끄러지는 시간이 짧아져요.', when: '드리프트할 때, 미끄러질 때',
        speed: { slip: [0.10, 0.12, 0.14], stable: [0.03, 0.035, 0.04] }, item: { slip: [0.10, 0.12, 0.14], stable: [0.03, 0.035, 0.04] },
        rows: [['미끄러지는 시간 감소', 'slip', '%'], ['드리프트 안정성 증가', 'stable', '%']]
    },
    5: {
        kind: 'charge', name: '에너지 충전', type: '부스터 특화', icon: 'fa-bolt', color: '#22c7e8',
        desc: '달린 거리만큼 부스터 게이지를 조금씩 채워 줘요.', when: '일정 거리를 달릴 때마다',
        speed: { gauge: [4, 5, 6], every: [450, 450, 450], max: [8, 8, 8] }, item: { gauge: [4, 5, 6], every: [500, 500, 500], max: [6, 6, 6] },
        rows: [['한 번에 채우는 게이지', 'gauge', '점'], ['한 판 최대 횟수', 'max', '번']]
    },
    6: {
        kind: 'agile', name: '날렵한 움직임', type: '조작 특화', icon: 'fa-wind', color: '#ff7fb0',
        desc: '급커브에서 덜 밀리고, 드리프트가 부드럽게 이어져요.', when: '급커브를 돌 때, 드리프트를 시작할 때',
        speed: { grip: [0.03, 0.035, 0.04], ease: [0.15, 0.18, 0.21] }, item: { grip: [0.03, 0.035, 0.04], ease: [0.15, 0.18, 0.21] },
        rows: [['급커브 접지력 증가', 'grip', '%'], ['드리프트 첫 속도 손실 감소', 'ease', '%']]
    },
    7: {
        kind: 'wind', name: '바람의 축복', type: '점프 특화', icon: 'fa-cloud', color: '#8fb8ff',
        desc: '착지가 부드러워요. 점프로 얻은 속도를 덜 잃고 금방 되찾아요.', when: '점프한 뒤 착지할 때',
        speed: { land: [0.30, 0.35, 0.40], acc: [0.06, 0.07, 0.08], time: [0.8, 0.8, 0.8] }, item: { land: [0.30, 0.35, 0.40], acc: [0.06, 0.07, 0.08], time: [0.8, 0.8, 0.8] },
        rows: [['착지 속도 손실 감소', 'land', '%'], ['착지 후 0.8초 가속 증가', 'acc', '%']]
    },
    8: {
        kind: 'rock', name: '단단한 몸', type: '내구성 특화', icon: 'fa-shield-halved', color: '#39c9a0',
        desc: '20초마다 공격 아이템을 한 번 막아 줘요. 쉬는 동안 맞으면 조금 더 빨리 회복해요.', when: '공격 아이템에 맞을 때',
        speed: null, item: { tough: [0.05, 0.06, 0.07], cool: [20, 20, 20] },
        rows: [['공격 막기 대기시간', 'cool', '초'], ['맞았을 때 느려지는 시간 감소', 'tough', '%']]
    }
};
export const MAX_STAGE = 3;
/* 함께 달리면 늘 붙는 기본 속도(최고속·부스터 최고속). 등급이 높을수록, 능력을 강화할수록 빨라진다 */
const SPEED = { 1: 0.01, 2: 0.02, 3: 0.03, 4: 0.04 }, SPEED_UP = 0.005;
export const baseSpeed = (id, stage = 1) => (PETS[id] ? SPEED[PETS[id].rarity] + SPEED_UP * (Math.max(1, Math.min(MAX_STAGE, stage || 1)) - 1) : 0);
/* 강화 단계별 비용과 필요한 펫 레벨. 등급과 상관없이 모두 같다 */
export const STAGE_UP = { 2: { cost: 300, level: 3 }, 3: { cost: 700, level: 6 } };

/* 지금 모드·단계의 수치. 그 모드에서 쉬는 능력이면 null */
export function valuesOf(id, item, stage = 1) {
    const src = ABILITIES[id] && ABILITIES[id][item ? 'item' : 'speed'], n = Math.max(1, Math.min(MAX_STAGE, stage || 1)) - 1;
    return src ? Object.fromEntries(Object.entries(src).map(([k, v]) => [k, v[n]])) : null;
}
/* 화면에 쓰는 표기: 0.05 → 5% */
export const showValue = (v, unit) => (unit === '%' ? Math.round(v * 1000) / 10 + '%' : v + unit);

/* AI 가 데리고 다니는 펫. [스피드전, 아이템전] 순서이고 0 이면 펫이 없다 */
export const AI_PETS = { 도토리: [6, 1], 번개: [2, 2], 토토: [3, 3], 하늘: [7, 7], 마루: [5, 8], 콩이: [4, 4], 제트: [2, 5], 루나: [6, 6], 바람: [7, 1], 초코: [3, 8] };
export const AI_STAGE = { beginner: 1, mid: 1, expert: 2, pro: 3 };                     // 난이도별 AI 펫의 강화 단계
/* 프로는 희귀 등급이 높은 펫만 데리고 다닌다 */
const PRO_PETS = { 도토리: [6, 1], 번개: [2, 2], 토토: [5, 8], 하늘: [2, 5], 마루: [5, 8], 콩이: [6, 6], 제트: [2, 5], 루나: [6, 2], 바람: [5, 1], 초코: [2, 8] };
export const aiPet = (name, item, level) => (((level === 'pro' ? PRO_PETS : AI_PETS)[name] || [0, 0])[item ? 1 : 0]) * 10;
