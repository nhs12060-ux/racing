// 아이템전 판정 엔진. 그리기와 분리되어 있다
// ─────────────────────────────────────────────────────────────
// 판정(누가 무엇을 얻고, 누가 맞았나)은 심판(authority) 한 곳에서만 하고, 결과는 모두 '사건'으로 남긴다.
// 상태는 오직 apply(사건) 으로만 바뀌므로, 사건을 같은 순서로 받은 참가자는 모두 같은 상태가 된다.
// 사건마다 번호(q)가 있어 두 번 받아도 한 번만 적용된다. 시각 T 는 출발 신호부터의 초(온라인은 서버 시계 기준).
// ─────────────────────────────────────────────────────────────
import { ITEMS, HITS, SLOTS, BOX, roll } from './item-data.js';
import { newState, judge, applyHit, applyBuff, BLOCKED } from './item-rules.js';
import { placeBoxes } from './item-boxes.js';

const OWN = { shield: 1, super: 1, ghost: 1, star: 1 };          // 나에게 바로 걸리는 것
const KEEP = 5;                                                   // 온라인으로 다시 보내 주는 사건의 보관 시간

export class ItemEngine {
    /* len: 한 바퀴(또는 출발→결승) 길이, onEvent(사건): 화면·소리·차량에 알린다 */
    constructor(world, len, onEvent, random = Math.random) {
        this.W = world; this.len = len; this.onEvent = onEvent; this.random = random;
        this.boxes = placeBoxes(world);
        this.racers = new Map(); this.objs = new Map(); this.log = []; this.rq = {};
        this.T = 0; this.q = 0; this.oid = 0; this.authority = true;
    }
    add(id, name, kind, pet = null) {                                  // pet: 펫 능력 (pet-power.js)
        const r = { id, name, kind, pet, x: 0, y: -999, z: 0, px: 0, pz: 0, dir: 0, v: 0, road: 0, i: 0, lat: 0, g: 0, air: false, done: false, inv: Array(SLOTS).fill(''), last: '', st: newState(), rank: 1, got: -9, used: -9, trail: [] };
        this.racers.set(id, r);
        return r;
    }
    remove(id) { this.racers.delete(id); }
    /* 매 프레임 각 참가자의 위치를 넣는다. g: 출발선부터 달린 거리 */
    put(id, p) {
        const r = this.racers.get(id);
        if (!r) return;
        r.px = r.y < -900 ? p.x : r.x; r.pz = r.y < -900 ? p.z : r.z;
        Object.assign(r, p);
        if (r.kind === 'net' && (!r.trail.length || this.T - r.trail[r.trail.length - 1][3] > 0.08)) { r.trail.push([r.x, r.y, r.z, this.T]); if (r.trail.length > 24) r.trail.shift(); }
    }
    ranks() {
        const list = [...this.racers.values()].sort((a, b) => (a.done !== b.done ? (a.done ? -1 : 1) : b.g - a.g));
        list.forEach((r, i) => { r.rank = i + 1; });
        return list;
    }

    /* ───────── 사건 ───────── */
    emit(e) {
        e.q = ++this.q; e.T = +this.T.toFixed(3);
        this.log.push(e);
        this.apply(e);
    }
    /* 다른 참가자가 보낸 사건들. 이미 처리한 번호는 건너뛴다 */
    receive(list) { list.forEach(e => { if (e.q <= this.q) return; this.q = e.q; this.log.push(e); this.apply(e); }); }
    recent() { return this.log.filter(e => this.T - e.T < KEEP); }
    apply(e) {
        const R = this.racers;
        if (e.rq) this.rq[e.k === 'u' ? e.by : e.to] = e.rq;
        if (e.k === 'g') {                                        // 획득
            const r = R.get(e.to), b = this.boxes[e.box];
            if (b) b.off = e.T + this.boxes.respawn * (e.rs || 1);
            if (r) { r.inv[e.slot] = r.last = e.item; r.got = e.T; }
        } else if (e.k === 'u') {                                 // 사용
            const r = R.get(e.by);
            if (r) { r.inv[e.slot] = ''; r.used = e.T; if (e.until) applyBuff(r.st, e.item, e.until, e.target); }
        } else if (e.k === 'o') this.objs.set(e.oid, { ...e, born: e.T, seen: {}, hits: 0, end: e.T + ITEMS[e.item].life });
        else if (e.k === 'h') { const r = R.get(e.to); if (r) { applyHit(r.st, e.a, e.r, e.until, e.T); if (r.pet && e.r === 'pet') r.pet.blocked(e.T); else if (e.pw && r.pet) r.pet.endured(e.T); } }
        else if (e.k === 'x') this.objs.delete(e.oid);
        this.onEvent(e);
    }

    /* ───────── 매 프레임 ───────── */
    step(T, dt) {
        this.T = T;
        if (this.log.length > 300) this.log = this.log.filter(e => T - e.T < KEEP);
        this.ranks();
        this.objs.forEach(o => { if (o.item === 'missile') this.fly(o, dt); else if (o.item === 'snow') this.rollOn(o, dt); });
        if (!this.authority) return;
        this.racers.forEach(r => {
            if (r.kind !== 'net') { const b = this.boxAt(r); if (b) this.grant(r, b); }
            if (r.st.magnet > T) { const t = R(this, r.st.target); if (!t || t.done || this.gap(r, t) < ITEMS.magnet.stop) r.st.magnet = 0; }
        });
        this.objs.forEach(o => {
            if (T > o.end) { this.emit({ k: 'x', oid: o.oid, why: 'end' }); return; }
            this.touching(o);
        });
    }

    /* ───────── 상자 ───────── */
    full(r) { return r.inv.every(Boolean); }
    boxAt(r) {
        if (r.done || this.full(r) || this.T - r.got < 0.7 * (r.pet ? r.pet.wait() : 1)) return null;
        return this.boxes.find(b => b.off <= this.T && Math.abs(r.y - b.y) < 3 && near(r, b) < BOX.r) || null;
    }
    grant(r, b, rq) {
        const slot = r.inv.indexOf('');
        if (slot < 0 || b.off > this.T || r.done) return false;
        const lucky = !!r.pet && r.pet.luck(this.random), rs = r.pet ? r.pet.wait() : 1;
        this.emit({ k: 'g', to: r.id, box: b.id, slot, item: roll(r.rank, r.inv, r.last, this.random, lucky), ...(lucky && { lk: 1 }), ...(rs < 1 && { rs: +rs.toFixed(3) }), ...(rq && { rq }) });
        return true;
    }
    /* 온라인 참가자의 요청. 심판이 다시 확인한다: 상자가 살아 있는지, 근처를 지나간 적이 있는지, 정말 가진 아이템인지 */
    request(id, m) {
        const r = this.racers.get(id);
        if (!r || !(m.i > (this.rq[id] || 0))) return;
        this.rq[id] = m.i;
        if (m.k === 'p') {
            const b = this.boxes[m.b];
            if (!b || !r.trail.some(p => this.T - p[3] < 2 && Math.hypot(p[0] - b.x, p[2] - b.z) < 16 && Math.abs(p[1] - b.y) < 5) || !this.grant(r, b, m.i)) this.emit({ k: 'n', to: id, why: 'late', rq: m.i });
        } else if (m.k === 'u') { if (r.inv[m.s] !== m.it || !this.use(r, m.s, m.i)) this.emit({ k: 'n', to: id, why: 'use', rq: m.i }); }
    }

    /* ───────── 대상 찾기 ───────── */
    /* b 가 a 보다 얼마나 앞에 있나 */
    gap(a, b) { return b.g - a.g; }
    ahead(r, range) {
        return [...this.racers.values()].filter(o => o !== r && !o.done && this.gap(r, o) > 1 && this.gap(r, o) < range).sort((a, b) => a.g - b.g);
    }
    /* 지금 쓰면 누구에게 가는가. 대상이 필요한 아이템인데 없으면 빈 배열 */
    targets(r, item) {
        const c = ITEMS[item];
        if (item === 'missile' || item === 'magnet') return this.ahead(r, c.range).slice(0, 1);
        if (item === 'bolt') return this.ahead(r, c.range).slice(0, c.max);
        if (item === 'ice') return [...this.racers.values()].filter(o => o !== r && !o.done && Math.abs(o.y - r.y) < 12 && Math.hypot(o.x - r.x, o.z - r.z) < c.r);
        return [];
    }
    /* 순간이동할 안전한 자리. 앞에서부터 멀리 → 가까이 찾고, 없으면 null */
    warpSpot(r) {
        const W = this.W, c = ITEMS.warp, main = W.roads[0], F0 = main.frames, ds = Math.hypot(F0[11].x - F0[10].x, F0[11].z - F0[10].z) || 5;
        let R = W.roads[r.road] || main, i0 = r.i;
        for (let d = c.far; d >= c.near; d -= 5) {
            let S = R, i = i0 + Math.round(d / ds);
            if (S !== main && i > S.n - 6) { i = S.b + i - S.n; S = main; }                        // 지름길을 지나쳐 본도로로
            if (S === main) {
                const a = R === main ? i0 : R.b, fin = W.finish || 0;
                if (W.open) { if (i > fin - 4) continue; } else if (Math.floor((a + 4) / main.n) !== Math.floor((i + 4) / main.n)) continue;   // 결승선은 직접 지나야 한다
                i = ((i % main.n) + main.n) % main.n;
            }
            const f = S.frames[i], half = f.w - 4;
            if (half < 0.5) continue;
            for (const lat of [Math.max(-half, Math.min(half, r.lat)), 0, half * 0.6, -half * 0.6]) {
                const x = f.x + f.nx * lat, z = f.z + f.nz * lat, q = W.query(x, z, f.y + 0.5);
                if (q.off || q.excess > -2 || Math.abs(q.y - f.y - lat * f.b) > 0.6) continue;       // 도로 밖, 점프대 위
                if (W.pillars.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 5 && q.y < p.h && !(q.y < p.y0))) continue;
                if (S === main && W.hazards.some(h => Math.abs(h.i - i) < 3)) continue;
                if ([...this.racers.values()].some(o => o !== r && Math.abs(o.y - q.y) < 3 && Math.hypot(o.x - x, o.z - z) < 5)) continue;
                if ([...this.objs.values()].some(o => o.by !== r.id && Math.hypot(o.x - x, o.z - z) < 7)) continue;
                const n = S.frames[Math.min(S.n - 1, i + 2)];
                if (Math.abs(n.y - f.y) > 2) continue;
                return { road: S.id, i, lat: +lat.toFixed(2), x: +x.toFixed(2), y: +q.y.toFixed(2), z: +z.toFixed(2), a: +Math.atan2(f.tx, f.tz).toFixed(3), d };
            }
        }
        return null;
    }

    /* ───────── 사용 ───────── */
    use(r, slot, rq) {
        const item = r.inv[slot], c = ITEMS[item], T = this.T, e = { k: 'u', by: r.id, slot, item, ...(rq && { rq }) };
        if (!item || r.done || T - r.used < 0.25) return false;
        const none = why => { if (r.kind !== 'ai') this.emit({ k: 'n', to: r.id, why, item, ...(rq && { rq }) }); return !!rq; };   // 쓸 수 없으면 아이템을 잃지 않는다
        if (OWN[item]) { this.emit({ ...e, until: T + c.time }); return true; }
        if (item === 'warp') { const to = this.warpSpot(r); if (!to) return none('warp'); this.emit({ ...e, to, from: [r.x, r.y, r.z] }); return true; }
        if (item === 'bomb' || item === 'slick') {
            const at = this.dropSpot(r, c.behind);
            if (!at) return none('road');
            this.emit(e);
            this.emit({ k: 'o', item, by: r.id, oid: this.newOid(), ...at, r: item === 'slick' ? Math.min(c.r, at.w * 0.38) : c.r });
            return true;
        }
        if (item === 'snow') {
            const at = this.dropSpot(r, -6);
            if (!at) return none('road');
            this.emit(e);
            this.emit({ k: 'o', item, by: r.id, oid: this.newOid(), ...at, dir: +r.dir.toFixed(3), v: +Math.max(c.speed, r.v + c.plus).toFixed(1), r: c.r });
            return true;
        }
        const list = this.targets(r, item);
        if (!list.length) return none('target');
        if (item === 'magnet') { this.emit({ ...e, until: T + c.time, target: list[0].id }); return true; }
        this.emit({ ...e, to: list.map(o => o.id) });
        if (item === 'missile') this.emit({ k: 'o', item, by: r.id, oid: this.newOid(), target: list[0].id, x: r.x + Math.sin(r.dir) * 3.5, y: r.y + 1.7, z: r.z + Math.cos(r.dir) * 3.5, dir: +r.dir.toFixed(3), v: Math.max(c.speed, r.v + 30) });
        else list.forEach(o => this.hit(o, item, r.id));
        return true;
    }
    newOid() { return this.id0 + (++this.oid); }
    get id0() { return (this.epoch || 1) * 10000; }
    /* 차 뒤(음수면 앞) 노면 위의 자리 */
    dropSpot(r, back) {
        for (const k of [1, 0.4, 0]) {
            const x = r.x - Math.sin(r.dir) * back * k, z = r.z - Math.cos(r.dir) * back * k, q = this.W.query(x, z, r.y + 0.5);
            if (q.off || Math.abs(q.y - r.y) > 4) continue;
            const f = q.R.frames[q.i], half = Math.max(0, f.w - 2.6), lat = (x - f.x) * f.nx + (z - f.z) * f.nz, d = Math.max(-half, Math.min(half, lat)) - lat;
            return { x: +(x + f.nx * d).toFixed(2), y: +q.y.toFixed(2), z: +(z + f.nz * d).toFixed(2), road: q.R.id, i: q.i, lat: +(lat + d).toFixed(2), w: +f.w.toFixed(1) };
        }
        return null;
    }
    hit(r, a, by, oid) {
        let res = judge(a, r.st, this.T, r.done);
        if (res === 'done') return res;
        if (res === 'hit' && r.pet && r.pet.block(this.T)) res = 'pet';                               // 실드가 없을 때만 펫이 막는다
        const cut = res === 'hit' && r.pet ? r.pet.endure(HITS[a].state, this.T) : 1;               // 펫이 견디는 만큼 짧아진다
        this.emit({ k: 'h', a, to: r.id, by, r: res, ...(res === 'hit' && { until: +(this.T + HITS[a].time * cut).toFixed(3) }), ...(cut < 1 && { pw: 1 }), ...(oid && { oid }) });
        return res;
    }

    /* ───────── 움직이는 것 (모든 참가자의 화면에서 똑같이 계산하고, 맞았는지는 심판만 본다) ───────── */
    fly(o, dt) {
        const W = this.W, t = this.racers.get(o.target);
        o.px = o.x; o.pz = o.z;
        if (o.h === undefined) { o.h = [Math.sin(o.dir), 0, Math.cos(o.dir)]; }
        let ax = o.x + o.h[0] * 20, ay = o.y, az = o.z + o.h[2] * 20, rate = 5;
        if (t && !t.done) {
            const d = Math.hypot(t.x - o.x, t.z - o.z), q = W.query(o.x, o.z, o.y), n = W.roads[0].n;
            const mine = q.R.frames[q.i].map, his = (W.roads[t.road] || W.roads[0]).frames[t.i]?.map ?? 0, left = W.open ? his - mine : ((his - mine) % n + n) % n;
            o.dist = d;
            if (d < 45 || left < 2 || left > n / 2) { ax = t.x; ay = t.y + 1.2; az = t.z; rate = 10; }        // 가까우면 곧장
            else {                                                                                  // 멀면 도로를 따라
                const R = q.R, j = q.i + 5, f = R.id && j >= R.n ? W.roads[0].frames[(R.b + j - R.n) % n] : R.frames[R.closed ? j % R.n : Math.min(R.n - 1, j)];
                ax = f.x; ay = f.y + 2; az = f.z;
            }
        }
        const l = Math.hypot(ax - o.x, ay - o.y, az - o.z) || 1, u = 1 - Math.exp(-dt * rate), w = [ax - o.x, ay - o.y, az - o.z].map((v, i) => o.h[i] + (v / l - o.h[i]) * u), m = Math.hypot(...w) || 1;
        o.h = w.map(v => v / m);
        o.x += o.h[0] * o.v * dt; o.y += o.h[1] * o.v * dt; o.z += o.h[2] * o.v * dt;
    }
    rollOn(o, dt) {
        const W = this.W, q = W.query(o.x, o.z, o.y + 0.5), f = q.R.frames[q.i];
        o.px = o.x; o.pz = o.z;
        const g = q.R.id && q.i + 4 >= q.R.n ? W.roads[0].frames[(q.R.b + q.i + 4 - q.R.n) % W.roads[0].n] : q.R.frames[q.R.closed ? (q.i + 4) % q.R.n : Math.min(q.R.n - 1, q.i + 4)];
        const lat = (o.x - f.x) * f.nx + (o.z - f.z) * f.nz, keep = -lat * 0.02;
        const want = Math.atan2(g.tx + g.nx * keep, g.tz + g.nz * keep), turn = Math.atan2(Math.sin(want - o.dir), Math.cos(want - o.dir)), lim = ITEMS.snow.turn * dt;
        o.dir += Math.max(-lim, Math.min(lim, turn));                                              // 무거워서 급커브는 돌지 못하고 난간에 부딪힌다
        o.x += Math.sin(o.dir) * o.v * dt; o.z += Math.cos(o.dir) * o.v * dt;
        const p = W.query(o.x, o.z, o.y + 0.5);
        o.wall = p.off || p.excess > -o.r * 0.35 || p.y - o.y > 2.5 || W.pillars.some(c => Math.hypot(c.x - o.x, c.z - o.z) < c.r + o.r * 0.7 && o.y < c.h && !(o.y < c.y0));
        if (!p.off) { o.vy = (o.vy || 0) - W.gravity * dt; o.y += o.vy * dt; if (o.y <= p.y) { o.y = p.y; o.vy = 0; } }
    }
    /* 길 위의 물체와 닿았나 */
    touching(o) {
        const c = ITEMS[o.item], T = this.T;
        if (o.item === 'missile') {
            const t = this.racers.get(o.target);
            if (!t || t.done) { this.emit({ k: 'x', oid: o.oid, why: 'lost' }); return; }
            if (seg(o, t) < c.hitR && Math.abs(o.y - t.y - 1.2) < 4.5) { const r = this.hit(t, 'missile', o.by, o.oid); this.emit({ k: 'x', oid: o.oid, why: r }); }
            return;
        }
        if (o.wall) { this.emit({ k: 'x', oid: o.oid, why: 'wall' }); return; }
        for (const r of this.racers.values()) {
            if (r.id === o.by || r.done || T < o.born + (c.arm || 0) || Math.abs(r.y - o.y) > 2.6 || (o.seen[r.id] || -9) > T - 1.5) continue;
            if (Math.min(seg(r, o), o.item === 'snow' ? seg(o, r) : 99) > o.r + 1) continue;
            o.seen[r.id] = T;
            const res = this.hit(r, o.item, o.by, o.oid);
            if (res === 'ghost' || res === 'dup') continue;                                          // 그냥 지나간다
            o.hits++;
            if (o.item === 'bomb' || o.hits >= c.hits) { this.emit({ k: 'x', oid: o.oid, why: res }); return; }
        }
    }
    /* 나에게 다가오는 위험. 거리가 가까운 순 */
    dangers(r) {
        const out = [];
        this.objs.forEach(o => {
            if (o.by === r.id) return;
            const d = Math.hypot(o.x - r.x, o.z - r.z), front = (o.x - r.x) * Math.sin(r.dir) + (o.z - r.z) * Math.cos(r.dir);
            if (o.item === 'missile') { if (o.target === r.id) out.push({ item: o.item, d, o }); }
            else if (Math.abs(o.y - r.y) > 5) return;
            else if (o.item === 'snow') { if (front < 4 && d < 75) out.push({ item: o.item, d, o }); }
            else if (front > 0 && d < 60) out.push({ item: o.item, d, o });
        });
        return out.sort((a, b) => a.d - b.d);
    }
    blocked(res) { return BLOCKED.has(res); }
}
const R = (e, id) => e.racers.get(id);
const near = (r, b) => seg(r, b);
/* 한 프레임 동안 r 이 지나온 선분에서 점 p 까지의 거리 (빠른 차도 놓치지 않는다) */
function seg(r, p) {
    const px = r.px ?? r.x, pz = r.pz ?? r.z, dx = r.x - px, dz = r.z - pz, l = dx * dx + dz * dz;
    if (l < 1e-6 || l > 200) return Math.hypot(r.x - p.x, r.z - p.z);                                 // 순간이동한 프레임은 도착한 자리만 본다
    const t = Math.max(0, Math.min(1, ((p.x - px) * dx + (p.z - pz) * dz) / l));
    return Math.hypot(px + dx * t - p.x, pz + dz * t - p.z);
}
