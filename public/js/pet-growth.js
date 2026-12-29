// 펫의 성장: 경험치 → 레벨, 친밀도, 능력 강화. 저장된 프로필(petXp·petLove·petUp·petCare)만 읽고 쓴다
import { MAX_STAGE, STAGE_UP } from './pet-abilities.js';

export const MAX_LEVEL = 10, LOVE_MAX = 100, CARE_PER_DAY = 5;
const need = lv => 40 + (lv - 1) * 25;                                            // 다음 레벨까지 필요한 경험치
const TOTAL = Array.from({ length: MAX_LEVEL - 1 }, (_, i) => need(i + 1)).reduce((a, b) => a + b, 0);
const FINISH = 25, PLACE = [25, 18, 12, 8, 5, 3, 0, 0], RECORD = 10, LOVE = 5;     // 완주 기본 경험치, 순위 보너스, 신기록 보너스, 한 판 친밀도

/* 친밀도 단계와 해금되는 반응. act: pet-motion.js 의 몸짓 이름 */
export const BONDS = [
    { at: 0, name: '새 친구', act: 'pat', label: '쓰다듬기' },
    { at: 20, name: '친한 친구', act: 'wave', label: '인사하기' },
    { at: 50, name: '단짝', act: 'trick', label: '재주 보기' },
    { at: 100, name: '영원한 단짝', act: 'dance', label: '같이 춤추기' }
];

export function levelOf(xp = 0) {
    let lv = 1, x = xp;
    while (lv < MAX_LEVEL && x >= need(lv)) x -= need(lv++);
    return { level: lv, now: lv === MAX_LEVEL ? 0 : x, need: lv === MAX_LEVEL ? 0 : need(lv), u: lv === MAX_LEVEL ? 1 : x / need(lv) };
}
export const bondOf = (love = 0) => BONDS.reduce((a, b) => (love >= b.at ? b : a));
export function statusOf(p, id) {
    const love = p.petLove[id] || 0;
    return { ...levelOf(p.petXp[id]), xp: p.petXp[id] || 0, love, bond: bondOf(love), stage: p.petUp[id] || 1 };
}

/* 완주 보상. 순위와 상관없이 기본 경험치는 준다 → 무엇이 얼마나 올랐는지 돌려준다 */
export function gain(p, id, { place = 0, total = 1, record = false } = {}) {
    const before = statusOf(p, id), xp = FINISH + (total > 1 ? PLACE[place - 1] || 0 : 0) + (record ? RECORD : 0);
    p.petXp[id] = Math.min(TOTAL, before.xp + xp);
    p.petLove[id] = Math.min(LOVE_MAX, before.love + LOVE);
    const after = statusOf(p, id);
    return { id, xp: after.xp - before.xp, love: after.love - before.love, before, after, up: after.level > before.level, bond: after.bond !== before.bond ? after.bond : null };
}
/* 화면에서 놀아 주기. 친밀도는 하루에 정해진 만큼만 오른다 */
export function care(p, id, day) {
    const c = p.petCare = p.petCare && p.petCare.day === day ? p.petCare : { day, n: 0 };
    if (c.n >= CARE_PER_DAY || (p.petLove[id] || 0) >= LOVE_MAX) return 0;
    c.n++; p.petLove[id] = (p.petLove[id] || 0) + 1;
    return 1;
}
/* 다음 강화 단계. 끝까지 올렸으면 null */
export function nextStage(p, id) {
    const s = statusOf(p, id);
    if (s.stage >= MAX_STAGE) return null;
    const c = STAGE_UP[s.stage + 1];
    return { stage: s.stage + 1, cost: c.cost, level: c.level, locked: s.level < c.level };
}
/* 관리자용: 모든 펫을 최고 레벨·최대 친밀도로 (아직 데려오지 않은 펫도 미리) */
export function maxGrowth(p, ids) { Object.keys(ids).forEach(id => { p.petXp[id] = TOTAL; p.petLove[id] = LOVE_MAX; }); }
/* 저장된 값이 이상하면 바로잡는다 */
export function fixGrowth(p, ids) {
    const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(v)) || lo));
    [['petXp', 0, TOTAL], ['petLove', 0, LOVE_MAX], ['petUp', 1, MAX_STAGE]].forEach(([k, lo, hi]) => { Object.keys(p[k]).forEach(id => { if (ids[id]) p[k][id] = num(p[k][id], lo, hi); else delete p[k][id]; }); });
}
