// 클래식 아이템전: 레이스(race.js)에 엔진·AI·화면·소리·온라인을 이어 붙인다. 스피드전에서는 만들어지지 않는다
import { ItemEngine } from './item-engine.js';
import { ItemPilot } from './item-ai.js';
import { ProPilot } from './pro-items.js';
import { ItemView } from './item-fx.js';
import { ItemHud } from './item-hud.js';
import { ItemNet } from './item-net.js';
import { itemIcons } from './item-models.js';
import { ITEM_SFX as S } from './item-sfx.js';
import { HITS } from './item-data.js';
import { modifiers } from './item-rules.js';

export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };      // 받침에 따라 조사를 고른다

export class ItemMode {
    constructor(race) {
        this.race = race; this.me = race.me.id; this.base = race.kart.c;
        const E = this.engine = new ItemEngine(race.world, race.ai.len, e => this.event(e));
        this.mine = E.add(this.me, race.me.name, 'me', race.power);
        race.ai.list.forEach((a, i) => { a.id = 'a' + i; E.add(a.id, a.name, 'ai', a.pet); });
        this.ai = new Map(race.ai.list.map(a => [a.id, a]));
        this.pilot = new (race.ai.pro ? ProPilot : ItemPilot)(E, race.ai, race.level);
        this.view = new ItemView(race.scene, E, race.uniforms, id => this.car(id));
        this.hud = new ItemHud(itemIcons(race.renderer), s => this.use(s));
        this.net = race.mode === 'multi' ? new ItemNet(this) : null;
        this.warnT = 0; this.hudT = 0; this.place();
    }
    car(id) { if (id === this.me) return this.race.car; const a = this.ai.get(id); if (a) return a.mesh; const r = this.race.remotes.get(id); return r && !r.gone ? r.mesh : null; }
    name(id) { const r = this.engine.racers.get(id); return r ? r.name : '상대'; }
    /* 유령끼리·유령과는 부딪히지 않는다 */
    passes(id) { const T = this.engine.T, r = this.engine.racers.get(id); return this.mine.st.ghost > T || !!r && r.st.ghost > T; }

    use(slot) {
        const R = this.race, r = this.mine;
        if (R.state !== 'racing' || R.paused) return;
        const item = r.inv[slot];
        if (!item) { S.empty(); this.hud.shake(slot); return; }
        if (this.engine.authority) { this.engine.use(r, slot); return; }
        if (this.asked && this.asked.slot === slot && this.engine.T - this.asked.T < 1) return;        // 답이 오기 전에는 같은 칸을 다시 보내지 않는다
        this.asked = { slot, T: this.engine.T };
        this.net.ask({ k: 'u', s: slot, it: item });
    }

    /* ───────── 매 프레임 ───────── */
    /* 차가 움직이기 전: 걸린 효과를 주행 능력에 반영한다. 효과가 없으면 원래 능력치 그대로 */
    before(dt) {
        const E = this.engine, k = this.race.kart, T = this.race.elapsed, st = this.mine.st, b = this.base;
        const gapOf = r => { const t = E.racers.get(r.st.target); return t ? E.gap(r, t) : 0; };
        const m = this.race.state === 'racing' ? modifiers(st, T, gapOf(this.mine)) : null;
        k.c = m ? Object.assign(this.tuned = this.tuned || {}, b, { top: b.top * m.top, boostTop: b.boostTop * m.top, acc: b.acc * m.acc, boostAcc: b.boostAcc * m.acc, grip: b.grip * m.grip, driftGrip: b.driftGrip * m.grip }) : b;
        if (this.mine.pet) this.mine.pet.shielded = st.shield > T || st.star > T;                 // 실드·스타와 펫 방어는 겹치지 않는다
        if (st.super > T) k.boostT = Math.max(k.boostT, dt * 1.5);
        this.ai.forEach((a, id) => { const r = E.racers.get(id); a.mod = a.done ? null : modifiers(r.st, T, gapOf(r)); a.ghost = r.st.ghost > T; if (a.pet) a.pet.shielded = r.st.shield > T || r.st.star > T; if (r.st.super > T) a.boost = Math.max(a.boost, 0.05); });
    }
    /* AI 움직이기: 심판은 직접 몰고, 나머지는 받은 자리로 부드럽게 맞춘다 */
    drive(dt) {
        const R = this.race, f = R.ai;
        if (this.engine.authority) {
            const human = [this.mine, ...[...R.remotes.keys()].map(id => this.engine.racers.get(id)).filter(Boolean)].filter(r => !r.done);
            f.update(dt, R.elapsed, human.length ? human.reduce((s, r) => s + r.g, 0) / human.length : R.playerS(), R.kart);
            return;
        }
        this.ai.forEach(a => {
            const n = a.net;
            if (!n) return;
            const rt = f.routes[n.road], per = n.road ? rt.adv / rt.total : 1, late = n.v * Math.min(0.6, Math.max(0, R.elapsed - n.T)), e = n.s + late * per - a.s, u = Math.min(1, dt * 6);      // per: 지름길에서는 달린 거리보다 진행도가 빨리 는다
            if (n.road !== a.road || Math.abs(e) > 30) { const near = Math.abs(e) < 30; a.s = n.s; a.u = n.u; a.lat = n.lat; if (near) f.hop(a, n.road); else a.road = n.road; if (n.road) a.u = n.u; f.place(a, 0); a.y = a.pose.gy; }
            else if (a.road) { a.u = Math.max(0, Math.min(rt.total - 0.01, a.u + a.v * dt + (n.u + late - a.u) * u)); a.s = n.s + (a.u - n.u) * per; }
            else a.s += a.v * dt + e * u;
            a.v += (n.v - a.v) * u; a.lat += (n.lat - a.lat) * u; a.slip += (n.slip - a.slip) * u;
            a.boost = n.f & 1 ? 0.1 : 0; a.drift = !!(n.f & 2); a.mis = n.f & 4 ? 0.1 : 0;
            if (n.time && !a.done) { a.done = true; a.time = n.time; }
            f.place(a, dt);
        });
    }
    aiOut() { const r = (v, n) => Math.round(v * n) / n; return { T: r(this.race.elapsed, 1000), a: this.race.ai.list.map(a => [r(a.s, 10), r(a.lat, 10), r(a.v, 10), a.road, r(a.u, 10), r(a.slip, 100), (a.boost > 0 ? 1 : 0) | (a.drift ? 2 : 0) | (a.mis > 0 ? 4 : 0), a.done ? a.time : 0, a.pet ? a.pet.n : 0]) }; }
    aiFrom(d) { this.race.ai.list.forEach((a, i) => { const v = d.a[i]; if (v) a.net = { T: d.T, s: v[0], lat: v[1], v: v[2], road: v[3], u: v[4], slip: v[5], f: v[6], time: v[7] }; if (v && v[8] > (a.petN || 0)) { a.petN = v[8]; this.race.pets.react(a.id, 'skill'); } }); }

    /* 모두의 자리를 엔진에 알린다 */
    place() {
        const R = this.race, E = this.engine, k = R.kart, W = R.world;
        const spot = (x, y, z, q, dir, v) => { const f = q.R.frames[q.i]; return { x, y, z, dir, v, road: q.R.id, i: q.i, lat: (x - f.x) * f.nx + (z - f.z) * f.nz }; };
        const q = k.q && !k.q.off ? k.q : W.query(k.x, k.z, k.y);
        E.put(this.me, { ...spot(k.x, k.y, k.z, q, k.dir, k.s), g: R.prog() * E.len, air: k.air, done: R.state === 'finished' });
        this.ai.forEach((a, id) => {
            const p = a.pose, rt = R.ai.routes[a.road], i = Math.floor(R.ai.at(a));
            E.put(id, { x: p.x, y: a.y, z: p.z, dir: p.dir, v: a.v, road: rt.id || 0, i: Math.max(0, i - (rt.off || 0)), lat: a.lat, g: a.s, air: a.air, done: a.done });
        });
        R.remotes.forEach((r, id) => {
            if (!E.racers.has(id)) E.add(id, r.name, 'net', r.power);
            const p = r.p;
            if (!p) return;
            const s = r.spot && Math.hypot(r.spot.x - p.x, r.spot.z - p.z) < 2.5 ? r.spot.q : W.query(p.x, p.z, p.y);
            r.spot = r.spot && s === r.spot.q ? r.spot : { x: p.x, z: p.z, q: s };
            E.put(id, { ...spot(p.x, p.y, p.z, s, p.d, p.s), g: p.g * E.len, air: false, done: !!r.done || !!r.left });
        });
        E.racers.forEach((r, id) => { if (r.kind === 'net' && !R.remotes.has(id)) E.remove(id); });
    }
    after(dt) {
        const E = this.engine, T = this.race.elapsed;
        this.place();
        E.step(T, dt);
        if (E.authority) this.pilot.update(dt);
        else if (this.race.state === 'racing') {                      // 참가자: 상자에 닿으면 심판에게 요청하고, 답이 올 때까지 감춘다
            const b = !(this.mine.ask > T) && E.boxAt(this.mine);
            if (b && !(b.ask > T)) { b.ask = this.mine.ask = T + 0.9; this.net.ask({ k: 'p', b: b.id }); }
        }
        if (this.net) this.net.tick(dt);
    }
    draw(dt, cam) {
        const E = this.engine, R = this.race, T = R.elapsed, race = R.state === 'racing';
        this.view.update(T, dt, cam);
        // 8대가 몰리므로 카메라 바로 앞을 지나는 차의 이름표는 잠깐 숨긴다
        E.racers.forEach((r, id) => { const c = this.car(id), tag = c && (c.userData.tag ||= c.children.find(o => o.isSprite)); if (tag) tag.visible = Math.hypot(c.position.x - cam.position.x, c.position.z - cam.position.z) > 9; });
        this.hud.slots(this.mine.inv);
        this.hud.buffs(this.mine.st, race ? T : 1e9);
        const d = race ? E.dangers(this.mine)[0] : null;
        this.hud.warn(d);
        if (d && (this.warnT -= dt) <= 0) { S.warn(); this.warnT = Math.max(0.12, Math.min(0.7, d.d / 90)); }
        if (++this.hudT % 6 === 0) { const all = R.laps * E.len; this.hud.progress([...E.racers.values()].map(r => ({ id: r.id, me: r.id === this.me, u: r.done ? 1 : Math.max(0, Math.min(1, r.g / all)) }))); }
    }

    /* ───────── 사건 → 차·화면·소리 ───────── */
    vol(x, z) { const k = this.race.kart, d = Math.hypot(x - k.x, z - k.z); return d < 12 ? 1 : d > 190 ? 0 : Math.max(0, (1 - d / 190) ** 1.6 * 0.8); }
    event(e) {
        const E = this.engine, R = this.race, H = this.hud, V = this.view, me = this.me, k = R.kart;
        if (!V) return;
        V.on(e);
        const snd = (fn, id) => { const r = E.racers.get(id), v = id === me ? 1 : r ? this.vol(r.x, r.z) : 0; if (v > 0.03) S[fn](v); };
        if (e.k === 'g') { R.pets.react(e.to, e.lk ? 'skill' : 'get'); if (e.lk) { const r = E.racers.get(e.to); if (r && r.pet) { r.pet.uses++; r.pet.flash = E.T; } } if (e.to === me) { S.get(); H.got(e.item); this.mine.ask = 0; } else snd('box', e.to); }
        else if (e.k === 'u') {
            snd(e.item, e.by);
            if (e.by === me) { this.asked = null; if (e.item === 'super') { R.shake = 0.35; H.flash('#ff7a1a'); } }
            if (e.item === 'warp') this.warp(e);
            if (e.item === 'bolt' && e.to.includes(me)) H.say(`${josa(this.name(e.by), '이', '가')} 번개를 떨어뜨렸다!`, 'hit');
        } else if (e.k === 'h') this.struck(e, snd);
        else if (e.k === 'x') { if (e.why === 'wall') { const g = V.live.get(e.oid); if (g) { const v = this.vol(g.position.x, g.position.z); if (v > 0.03) S.crack(v); } } else if (e.why === 'lost' && this.last === e.oid) H.say('미사일이 대상을 놓쳤습니다'); }
        else if (e.k === 'o') { if (e.item === 'missile' && e.by === me) this.last = e.oid; }
        else if (e.k === 'n' && e.to === me) {
            this.asked = null;
            if (e.why === 'late') return;
            S.empty();
            H.say({ target: '앞쪽 사거리 안에 대상이 없습니다', warp: '지금은 순간이동할 안전한 길이 없습니다', road: '여기에는 놓을 수 없습니다' }[e.why] || '지금은 쓸 수 없습니다');
        }
    }
    struck(e, snd) {
        const R = this.race, H = this.hud, k = R.kart, h = HITS[e.a], mine = e.to === this.me, by = e.by === this.me, a = this.ai.get(e.to);
        if (e.r === 'hit') {
            R.pets.react(e.to, e.pw ? 'skill' : 'hit');
            snd({ missile: 'boom', bomb: 'boom', bolt: 'bolt', snow: 'crack', ice: 'crack', slick: 'slip' }[e.a], e.to);
            if (mine) {
                k.s *= h.cut; k.boostT = 0; k.drifting = false; k.shoveX = k.shoveZ = 0;
                R.shake = Math.max(R.shake, h.state === 'stun' ? 0.7 : 0.35);                               // 흔들림은 벽 충돌보다 작게
                H.flash({ stun: '#ff5a2a', shock: '#ffe14a', frost: '#7fd0ff', slip: '#25c48a' }[h.state]);
                H.say(`${this.name(e.by)}의 ${h.label}에 맞았습니다!`, 'hit');
            } else if (by) H.say(`${this.name(e.to)}에게 ${h.label} 명중!`, 'good');
            if (a) { a.v *= h.cut; a.boost = 0; }
        } else if (e.r === 'pet') {
            R.pets.react(e.to, 'skill'); snd('block', e.to);
            if (mine) { H.say(`방어 성공! 미니 골렘이 ${josa(h.label, '을', '를')} 막았습니다`, 'good'); H.flash('#39c9a0'); }
            else if (by) H.say(`${this.name(e.to)}의 미니 골렘이 ${josa(h.label, '을', '를')} 막았습니다`);
        } else if (e.r === 'shield' || e.r === 'star' || e.r === 'ghost') {
            R.pets.react(e.to, 'hop');
            if (e.r !== 'ghost') snd('block', e.to);
            const how = { shield: '실드로 막았습니다', star: '스타 모드로 막았습니다', ghost: '유령으로 피했습니다' }[e.r];
            if (mine) { H.say(`방어 성공! ${josa(h.label, '을', '를')} ${how}`, 'good'); if (e.r === 'shield') H.flash('#4fc3ff'); }
            else if (by) H.say(`${josa(this.name(e.to), '이', '가')} ${josa(h.label, '을', '를')} ${{ shield: '실드로 막았습니다', star: '스타 모드로 막았습니다', ghost: '유령으로 피했습니다' }[e.r]}`);
        }
    }
    /* 순간이동. 랩·순위는 진행도(progress)가 새 자리에서 그대로 이어서 센다 */
    warp(e) {
        const R = this.race, t = e.to, k = R.kart, a = this.ai.get(e.by);
        if (e.by === this.me) {
            Object.assign(k, { x: t.x, y: t.y, z: t.z, yaw: t.a, dir: t.a, s: Math.max(k.s, 45), r: 0, slide: 0, drifting: false, air: false, vy: 0, rise: 0, shoveX: 0, shoveZ: 0 });
            k.safe = { x: t.x, y: t.y, z: t.z, angle: t.a };
            k.q = R.world.query(k.x, k.z, k.y);
            R.skid.lift(); R.snapCamera(); R.ai.list.forEach(o => { o.rel = null; });
            this.hud.flash('#7a5cff');
        } else if (a && this.engine.authority) {
            const f = R.ai, n = f.n, d = f.open ? t.i - f.at(a) : ((t.i - f.at(a)) % n + n) % n;
            a.s += d * f.ds; a.lat = t.lat; a.latV = 0; a.plan = 0; a.fix = { x: 0, z: 0, yaw: 0 }; a.rel = null; a.air = false;
            f.place(a, 0); a.y = a.pose.gy;
        }
    }
    dispose() {
        if (this.net) this.net.bye();
        this.race.kart.c = this.base;
        this.hud.dispose(); this.view.dispose();
    }
}
