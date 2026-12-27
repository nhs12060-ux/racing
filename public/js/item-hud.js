// 아이템전 화면 표시: 슬롯 2칸, 획득·공격·방어 알림, 걸린 효과, 진행 막대
import { ITEMS } from './item-data.js';

const KEYS = ['SPACE', 'CTRL'];
const BUFF = { shield: '실드', star: '스타', ghost: '유령', super: '슈퍼 부스터', magnet: '자석' };
const BAD = { stun: '충격!', shock: '감전!', frost: '얼어붙음!', slip: '미끄러짐!' };

export class ItemHud {
    /* onUse(칸): 슬롯을 눌렀을 때 (휴대폰) */
    constructor(icons, onUse) {
        this.icons = icons;
        const el = this.el = document.createElement('div');
        el.id = 'it';
        el.innerHTML = `<div class="it-flash"></div>
            <div class="it-prog"><i></i></div>
            <div class="it-warn"><img alt=""><span></span></div>
            <div class="it-msg"></div>
            <div class="it-get"><img alt=""><b></b></div>
            <div class="it-side"><div class="it-buffs"></div><div class="it-slots">${KEYS.map((k, i) => `<button class="it-slot" data-s="${i}" aria-label="아이템 ${i + 1}번 칸"><img alt=""><kbd>${k}</kbd></button>`).join('')}</div></div>`;
        document.getElementById('hud').append(el);
        document.getElementById('hud').classList.add('item');
        const q = s => el.querySelector(s);
        this.d = { flash: q('.it-flash'), prog: q('.it-prog'), warn: q('.it-warn'), msg: q('.it-msg'), get: q('.it-get'), buffs: q('.it-buffs'), slots: [...el.querySelectorAll('.it-slot')] };
        this.d.slots.forEach((b, i) => b.addEventListener('pointerdown', e => { e.preventDefault(); onUse(i); }));
        this.held = ['', '']; this.timers = {}; this.dots = new Map(); this.buffKey = ''; this.moves = new Map(); this.ranks = new Map();
    }
    replay(el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); clearTimeout(this.timers[cls]); this.timers[cls] = setTimeout(() => el.classList.remove(cls), ms); }
    slots(inv) {
        inv.forEach((id, i) => {
            if (id === this.held[i]) return;
            const b = this.d.slots[i];
            this.held[i] = id;
            clearTimeout(this.timers['s' + i]);
            b.classList.remove('in', 'out');
            void b.offsetWidth;
            if (id) { b.firstElementChild.src = this.icons[id]; b.style.setProperty('--hue', ITEMS[id].hue); b.classList.add('on', 'in'); b.title = ITEMS[id].name; }
            else { b.classList.add('out'); b.title = '빈 칸'; this.timers['s' + i] = setTimeout(() => b.classList.remove('on', 'out'), 260); }
        });
    }
    got(id) { const g = this.d.get; g.firstElementChild.src = this.icons[id]; g.lastElementChild.textContent = ITEMS[id].name; g.style.setProperty('--hue', ITEMS[id].hue); this.replay(g, 'show', 1150); }
    /* kind: hit 당함 / good 방어·명중 성공 / info */
    say(text, kind = 'info') { const m = this.d.msg; m.textContent = text; m.dataset.kind = kind; this.replay(m, 'say', 1700); }
    flash(color) { this.d.flash.style.setProperty('--c', color); this.replay(this.d.flash, 'go', 420); }
    shake(slot) { this.replay(this.d.slots[slot], 'no', 300); }
    warn(danger) {
        const w = this.d.warn;
        w.classList.toggle('on', !!danger);
        if (!danger) return;
        if (w.dataset.item !== danger.item) { w.dataset.item = danger.item; w.firstElementChild.src = this.icons[danger.item]; }
        w.classList.toggle('near', danger.d < 30);
        w.lastElementChild.textContent = `${{ missile: '미사일 접근!', snow: '뒤에서 스노볼!', bomb: '앞에 폭탄!', slick: '앞에 함정!' }[danger.item]} ${Math.round(danger.d)}m`;
    }
    buffs(st, T) {
        const list = Object.keys(BUFF).filter(k => st[k] > T).map(k => [k, BUFF[k], st[k] - T, ITEMS[k].time]);
        if (st.badEnd > T) list.push(['bad', BAD[st.bad], st.badEnd - T, st.badEnd - st.badT]);
        const key = list.map(l => l[0] + l[1]).join();
        if (key !== this.buffKey) {
            this.buffKey = key;
            this.d.buffs.innerHTML = list.map(([k, n]) => `<div class="it-buff ${k}" style="--hue:${k === 'bad' ? '#e11d48' : ITEMS[k].hue}">${k === 'bad' ? '<i class="fa-solid fa-triangle-exclamation"></i>' : `<img src="${this.icons[k]}" alt="">`}<span>${n}</span><u></u></div>`).join('');
        }
        [...this.d.buffs.children].forEach((c, i) => c.style.setProperty('--p', Math.max(0, Math.min(1, list[i][2] / list[i][3]))));
    }
    /* 참가자 8명의 진행 위치. list: {id, me, u: 0~1} */
    progress(list) {
        const seen = new Set();
        list.forEach(p => {
            let d = this.dots.get(p.id);
            if (!d) { d = document.createElement('b'); if (p.me) d.className = 'me'; this.d.prog.append(d); this.dots.set(p.id, d); }
            d.style.left = p.u * 100 + '%';
            if (p.me) this.d.prog.firstElementChild.style.width = p.u * 100 + '%';
            seen.add(p.id);
        });
        this.dots.forEach((d, id) => { if (!seen.has(id)) { d.remove(); this.dots.delete(id); } });
    }
    /* 순위표 이름 옆의 ▲▼: 최근 2초 안에 바뀐 만큼 */
    move(id, rank, now) {
        const old = this.ranks.get(id);
        if (old !== undefined && old !== rank) this.moves.set(id, { n: old - rank + (this.moves.has(id) && now - this.moves.get(id).t < 2 ? this.moves.get(id).n : 0), t: now });
        this.ranks.set(id, rank);
        const m = this.moves.get(id);
        return m && m.n && now - m.t < 2 ? `<small class="${m.n > 0 ? 'mv-up' : 'mv-dn'}">${m.n > 0 ? '▲' : '▼'}${Math.abs(m.n)}</small>` : '';
    }
    dispose() { Object.values(this.timers).forEach(clearTimeout); this.el.remove(); document.getElementById('hud').classList.remove('item'); }
}
