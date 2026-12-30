// 공격과 방어의 상호작용, 상태 효과. 화면과 무관한 규칙만 둔다
import { ITEMS, HITS, GRACE, BUFFS } from './item-data.js';

/* 유령이 피할 수 있는 공격: 몸에 닿아야 하는 것. 번개와 얼음은 닿지 않아도 걸린다 */
const GHOST_DODGES = new Set(['missile', 'bomb', 'snow', 'slick']);

export const newState = () => ({ shield: 0, star: 0, ghost: 0, super: 0, magnet: 0, target: '', bad: '', from: '', badT: 0, badEnd: 0, grace: 0 });

/* 공격 하나의 결과. 위에 있을수록 먼저 적용된다
   done 완주함 → star 면역 → ghost 회피 → dup 이미 맞은 상태 → shield 방어(1회) → hit 명중 */
export function judge(attack, st, T, done) {
    if (done) return 'done';
    if (st.star > T) return 'star';
    if (st.ghost > T && GHOST_DODGES.has(attack)) return 'ghost';
    if (st.grace > T) return 'dup';
    if (st.shield > T) return 'shield';
    return 'hit';
}
export const BLOCKED = new Set(['star', 'ghost', 'shield', 'pet']);

/* 결과를 상태에 반영한다. until: 판정한 쪽이 정한 끝나는 시각 */
export function applyHit(st, attack, result, until, T) {
    if (result === 'shield') { st.shield = 0; st.grace = Math.max(st.grace, T + 0.5); }      // 실드가 깨진 직후 잠깐은 안전
    if (result === 'pet') st.grace = Math.max(st.grace, T + 0.5);                            // 펫이 막아 줌 (미니 골렘)
    if (result !== 'hit') return;
    Object.assign(st, { bad: HITS[attack].state, from: attack, badT: T, badEnd: until, grace: until + GRACE, super: 0, magnet: 0, target: '' });
}
/* 내게 쓰는 아이템 */
export function applyBuff(st, item, until, target) {
    st[item] = until;
    if (item === 'magnet') st.target = target;
    if (item === 'star') { st.badEnd = 0; st.bad = ''; }                                     // 별을 쓰면 걸려 있던 방해도 풀린다
}

/* 지금 걸린 효과를 주행 능력 배율로. 효과가 없으면 null → 원래 능력치 그대로 달린다. gap: 자석 대상까지 거리 */
export function modifiers(st, T, gap = 0) {
    let top = 1, acc = 1, grip = 1, on = false;
    if (st.badEnd > T) { const h = HITS[st.from]; top *= h.mul; acc *= h.mul; grip *= h.grip; on = true; }
    if (st.super > T) { top *= BUFFS.super.top; acc *= BUFFS.super.acc; on = true; }
    if (st.star > T) { top *= BUFFS.star.top; acc *= BUFFS.star.acc; on = true; }
    if (st.magnet > T) {
        const m = BUFFS.magnet, u = Math.max(0, Math.min(1, gap / ITEMS.magnet.range));
        top *= m.top + (m.far - m.top) * u; acc *= m.acc; on = true;
    }
    return on ? { top, acc, grip } : null;
}
