// 저장할 프로필 합치기: 창이나 기기를 여러 개 켜 두어도 서로의 기록을 지우지 않게 한다
// ─────────────────────────────────────────────────────────────
// base: 이 창이 마지막으로 서버와 맞춘 값, mine: 이 창의 지금 값, cur: 서버의 지금 값
// 이 창에서 '바뀐 것'(mine - base)만 서버 값 위에 얹는다. 화면·서버와 무관한 계산만 둔다
// ─────────────────────────────────────────────────────────────
const FASTEST = ['records', 'itemRecords'];                       // 맵마다 더 빠른 기록
const OWNED = ['cars', 'paints', 'pets', 'petSkins'];             // 한 번 산 것은 사라지지 않는다
const EARNED = ['petXp', 'petLove'];                              // 양쪽에서 얻은 만큼 더한다
const META = new Set(['rev', 'sid']);                             // 저장 번호 (backend.js 가 붙인다)

export const clone = v => JSON.parse(JSON.stringify(v));
/* 키 순서나 빈 칸이 달라도 내용이 같으면 같은 글자가 된다 */
const canon = v => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
    const ks = Object.keys(v).filter(k => v[k] !== null && v[k] !== undefined && !(typeof v[k] === 'object' && canon(v[k]) === '{}')).sort();
    return '{' + ks.map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}';
};
export const same = (a, b) => { const cut = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !META.has(k))); return canon(cut(a)) === canon(cut(b)); };

export function merge(base, mine, cur) {
    const out = clone(cur), num = v => Number(v) || 0, map = (o, k) => (o && o[k]) || {}, keys = k => new Set([...Object.keys(map(mine, k)), ...Object.keys(map(cur, k))]);
    const each = (k, f) => { out[k] = {}; keys(k).forEach(i => { const v = f(map(base, k)[i], map(mine, k)[i], map(cur, k)[i]); if (v !== undefined && v !== null) out[k][i] = v; }); };
    ['coins', 'trophies'].forEach(k => { out[k] = Math.max(0, num(cur[k]) + num(mine[k]) - num(base[k])); });
    FASTEST.forEach(k => each(k, (b, m, c) => (m && c ? Math.min(m, c) : m || c)));
    OWNED.forEach(k => each(k, (b, m, c) => m || c));
    EARNED.forEach(k => each(k, (b, m, c) => Math.max(0, num(c) + num(m) - num(b))));
    each('petUp', (b, m, c) => Math.max(num(m), num(c)));
    each('petSkin', (b, m, c) => (m !== undefined && m !== b ? m : c));
    each('ups', (b, m, c) => { const o = { ...c }; Object.keys(m || {}).forEach(u => { o[u] = Math.max(num(m[u]), num(o[u])); }); return o; });
    const a = mine.petCare, z = cur.petCare;
    if (a) out.petCare = z && (z.day > a.day || (z.day === a.day && z.n > a.n)) ? z : a;
    const done = new Set(['coins', 'trophies', ...FASTEST, ...OWNED, ...EARNED, 'petUp', 'petSkin', 'ups', 'petCare']);
    Object.keys(mine).forEach(k => { if (!done.has(k) && !META.has(k) && canon(mine[k]) !== canon(base[k])) out[k] = mine[k]; });      // 고른 차·캐릭터·이름: 이 창에서 바꿨을 때만
    return clone(out);
}
