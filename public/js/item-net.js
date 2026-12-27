// 아이템전 온라인 동기화
// ─────────────────────────────────────────────────────────────
// 심판 한 명(보통 방장)이 판정하고 사건 목록을 자기 state 칸에 올린다. 나머지는 '요청'만 보내고 사건을 받아 적용한다.
//   state/내 번호 = { 위치…, rq: 요청들, ep: 심판 번호, ev: 사건들+보관함, ai: AI 자리 }
// 심판이 나가거나 멈추면(2.5초) 들어온 순서대로 다음 사람이 더 큰 ep 로 이어받는다. 상태는 모두 똑같이 갖고 있어 그대로 계속된다.
// ─────────────────────────────────────────────────────────────
const STALE = 2500;

export class ItemNet {
    constructor(mode) {
        this.m = mode; this.room = mode.race.room; this.id = mode.race.me.id; this.no = mode.race.raceNo;
        this.ep = this.room.isHost() ? 1 : 0; this.seen = 1; this.lost = 0;
        this.rq = []; this.ri = 0; this.last = {}; this.sentQ = -1; this.n = 0; this.aiT = -1;
        mode.engine.authority = this.ep > 0;
        mode.engine.epoch = Math.max(1, this.ep);
    }
    ask(m) { m.i = ++this.ri; m.T = this.m.engine.T; this.rq.push(m); this.dirty = true; }
    fresh(s) { return !!s && s.n === this.no && !s.bye && this.m.race.now() - s.t < STALE; }
    /* 지금 따라야 할 심판의 state */
    judge() {
        let best = null;
        Object.entries(this.room.state).forEach(([id, s]) => { if (id === this.id || !(s && s.ep > 0)) return; if (s.n === this.no) this.seen = Math.max(this.seen, s.ep); if (this.fresh(s) && (!best || s.ep > best.s.ep)) best = { id, s }; });
        return best;
    }
    tick(dt) {
        const E = this.m.engine, best = this.judge(), order = this.room.order || [];
        if (E.authority && best && (best.s.ep > this.ep || (best.s.ep === this.ep && order.indexOf(best.id) < order.indexOf(this.id)))) { E.authority = false; this.ep = 0; }
        if (E.authority) {
            Object.entries(this.room.state).forEach(([id, s]) => {
                if (id === this.id || !s || s.n !== this.no || !s.rq || this.last['q' + id] === s.rq) return;
                this.last['q' + id] = s.rq;
                parse(s.rq).forEach(r => E.request(id, r));
            });
            return;
        }
        if (best) { this.lost = 0; this.follow(best.s); return; }
        this.lost += dt;
        if (this.lost < STALE / 1000) return;
        const next = order.find(id => id === this.id || this.fresh(this.room.state[id]));
        if (next !== this.id) return;
        this.ep = E.epoch = this.seen + 1; E.oid = 0; E.q += 1000; E.authority = true; this.sentQ = -1;      // 내가 이어받는다
    }
    follow(s) {
        const E = this.m.engine;
        if (s.ev && s.ev !== this.last.ev) {
            this.last.ev = s.ev;
            const d = parse(s.ev);
            if (d.list) { E.receive(d.list); if (d.q >= E.q) Object.entries(d.inv || {}).forEach(([id, v]) => { const r = E.racers.get(id); if (r) v.forEach((it, i) => { r.inv[i] = it; }); }); }      // 놓친 것이 있어도 보관함은 맞춘다
        }
        if (s.ai && s.ai !== this.last.ai) { this.last.ai = s.ai; const d = parse(s.ai); if (d.a) this.m.aiFrom(d); }
    }
    /* 위치와 함께 보낼 것 */
    out() {
        const E = this.m.engine, o = { ep: this.ep };
        this.rq = this.rq.filter(r => E.T - r.T < 3);
        if (this.dirty) { o.rq = JSON.stringify(this.rq); this.dirty = false; }
        if (!E.authority) return o;
        if (E.q !== this.sentQ) { this.sentQ = E.q; o.ev = JSON.stringify({ q: E.q, list: E.recent(), inv: Object.fromEntries([...E.racers.values()].map(r => [r.id, r.inv])) }); }
        if (++this.n % 2 === 0) o.ai = JSON.stringify(this.m.aiOut());
        return o;
    }
    bye() { if (this.room && !this.room.closed) this.room.patch({ bye: 1 }); }
}
const parse = s => { try { return JSON.parse(s) || {}; } catch { return {}; } };
