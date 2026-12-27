// AI 의 아이템 판단: 상자 찾아가기, 함정 피하기, 언제 무엇을 쓸지 고르기
import { AI_SKILL, tierOf } from './item-data.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class ItemPilot {
    constructor(engine, field, level) {
        this.E = engine; this.F = field; this.S = AI_SKILL[level] || AI_SKILL.mid;
        this.mind = new Map();
        // 상자마다 AI 가 쓰는 길 번호와 프레임으로 바꿔 둔다
        this.boxes = engine.boxes.map(b => { const r = field.routes.findIndex(R => (R.id || 0) === b.road); return { b, route: r, i: b.i + (r > 0 ? field.routes[r].off || 0 : 0) }; });
    }
    /* 앞으로 n 프레임 동안 가장 크게 굽은 정도와, 점프 구간이 있는지 */
    outlook(a, n) {
        let bend = 0, jump = a.air;
        const R = this.F.routes[a.road], at = Math.floor(this.F.at(a));
        for (let j = 0; j <= n; j += 2) {
            bend = Math.max(bend, Math.abs(this.F.k(a, j)));
            const i = a.road ? Math.min(R.n - 2, at + j) : this.F.idx(at + j), f = R.frames[i], g = R.frames[a.road ? i + 1 : this.F.idx(i + 1)];
            if (Math.abs(g.y - f.y) / 5.2 > 0.17) jump = true;
        }
        return { bend, jump };
    }
    update(dt) {
        const E = this.E;
        this.F.list.forEach(a => {
            const r = E.racers.get(a.id);
            if (!r || r.done) { a.seek = null; return; }
            let m = this.mind.get(a.id);
            if (!m) this.mind.set(a.id, m = { t: rnd(...this.S.think), ready: 0, had: 0, avoid: {}, want: {}, missed: 0 });
            const has = r.inv.filter(Boolean).length;
            if (has > m.had) m.ready = E.T + rnd(...this.S.wait);                       // 얻자마자 쓰지 않고 잠깐 상황을 본다
            m.had = has;
            this.steer(a, r, m);
            if ((m.t -= dt) > 0) return;
            m.t = rnd(...this.S.think);
            if (!has || a.wait > E.T) return;
            const slot = this.choose(a, r, m);
            if (slot >= 0) E.use(r, slot);
        });
    }
    /* 가야 할 좌우 위치: 함정을 피하는 것이 먼저, 그다음 상자 */
    steer(a, r, m) {
        const E = this.E, F = this.F, at = Math.floor(F.at(a)), n = F.routes[a.road].n, ahead = i => (a.road || F.open ? i - at : (i - at + n) % n);
        a.seek = null;
        for (const o of E.objs.values()) {
            if (o.by === r.id || (o.item !== 'bomb' && o.item !== 'slick') || Math.abs(o.y - a.y) > 4) continue;
            const p = a.pose, dx = o.x - p.x, dz = o.z - p.z, front = dx * Math.sin(p.dir) + dz * Math.cos(p.dir);
            if (front < 0 || front > 48) continue;
            const lat = a.lat + dx * p.nx + dz * p.nz, room = o.r + 2.6;
            if (m.avoid[o.oid] === undefined) m.avoid[o.oid] = Math.random() < this.S.dodge;      // 알아챘는지는 함정마다 한 번만 정한다
            if (!m.avoid[o.oid] || Math.abs(lat - a.lat) > room) continue;
            const half = F.routes[a.road].frames[Math.min(n - 1, at)].w - 4.5;
            a.seek = lat + (a.lat >= lat ? room : -room);
            if (Math.abs(a.seek) > half) a.seek = lat - (a.lat >= lat ? room : -room);
            return;
        }
        if (E.full(r)) return;
        let best = null, bd = 1e9;
        for (const o of this.boxes) {
            if (o.route !== a.road || o.b.off > E.T + 0.4) continue;
            const d = ahead(o.i);
            if (d < 0 || d > 20) continue;
            const row = o.route + ':' + o.i;
            if (m.want[row] === undefined || m.want[row].T < E.T - 9) m.want[row] = { T: E.T, go: Math.random() < this.S.seek };
            if (!m.want[row].go) continue;
            const cost = d * 1.5 + Math.abs(o.b.lat - a.lat);
            if (cost < bd) { bd = cost; best = o; }
        }
        if (best) a.seek = best.b.lat;
    }
    /* 칸마다 지금 쓰는 게 얼마나 좋은지 점수를 매겨 고른다. 0.5 를 넘지 못하면 아껴 둔다 */
    choose(a, r, m) {
        const E = this.E, S = this.S, tier = tierOf(r.rank), list = [...E.racers.values()].filter(o => o !== r && !o.done);
        const danger = E.dangers(r)[0], alarm = danger && danger.d < (danger.item === 'missile' ? 70 : 32) && Math.random() < S.guard ? danger : null;
        if (E.T < m.ready && !alarm) return -1;
        const near = this.outlook(a, 6), far = this.outlook(a, 16), straight = far.bend < 0.007 && !near.jump, calm = near.bend < 0.014 && !near.jump;
        const behind = list.map(o => E.gap(o, r)).filter(g => g > 0).sort((x, y) => x - y)[0] ?? 1e9, front = E.ahead(r, 400)[0], fgap = front ? E.gap(r, front) : 1e9;
        const hungry = tier === 2 ? 0.2 : tier === 1 ? 0.08 : 0, full = E.full(r), safe = r.st.shield > E.T || r.st.star > E.T || r.st.ghost > E.T;
        const left = E.W.open || this.F.laps * this.F.len - a.s < 400 ? this.F.goal - a.s : 1e9;             // 결승이 가까우면 아끼지 않는다
        const score = {
            missile: () => (E.targets(r, 'missile').length ? (fgap < 110 ? 0.75 : 0.5) + hungry : 0),
            bolt: () => Math.min(1, E.targets(r, 'bolt').length * 0.28 + hungry + (r.rank > 2 ? 0.15 : 0)),
            bomb: () => (near.jump || r.air ? 0 : behind < 14 ? 0.7 : behind < 60 ? 0.85 : behind < 110 ? 0.45 : 0.1),
            slick: () => (near.jump || r.air ? 0 : behind < 60 ? 0.6 + Math.min(0.3, near.bend * 14) : 0.15),
            snow: () => (fgap < 80 && near.bend < 0.012 && !near.jump && !r.air ? 0.8 : 0),
            shield: () => (safe ? 0 : alarm ? 1 : tier === 0 && behind < 45 && E.T - r.got > 4 ? 0.62 : 0.1),
            ghost: () => (safe ? 0 : alarm ? 0.95 : tier === 0 && behind < 30 && E.T - r.got > 5 ? 0.58 : 0.1),
            star: () => (safe ? 0 : r.st.badEnd > E.T ? 0.95 : alarm ? 0.8 : tier > 0 && calm ? 0.7 + hungry : 0.3),
            super: () => (r.st.super > E.T || a.boost > 0.4 || near.jump ? 0 : straight ? 0.92 : calm ? 0.35 + hungry : 0),
            warp: () => (a.road || r.air || near.jump ? 0 : r.rank === 1 ? 0.35 : E.warpSpot(r) ? 0.75 + hungry : 0),
            magnet: () => (r.st.magnet > E.T || near.jump || !E.targets(r, 'magnet').length ? 0 : fgap < 20 ? 0.3 : 0.8),
            ice: () => { const t = E.targets(r, 'ice').length; return t > 1 ? 0.9 : t ? 0.6 + hungry * 0.5 : 0; }
        };
        let best = -1, top = 0.5;
        r.inv.forEach((id, s) => {
            if (!id) return;
            let v = score[id]();
            if (v > 0.05 && v < 0.55 && ((full && E.T - r.got > 9) || left < 260)) v = 0.56;                    // 두 칸이 오래 찼거나 결승 앞이면 쓴다
            if (v > top) { top = v; best = s; }
        });
        // 실력이 모자라면 좋은 때를 놓친다. 위험을 막는 것은 guard 확률로 이미 따졌다
        if (best >= 0 && !alarm && Math.random() > S.skill) { m.t += 0.6; return -1; }
        return best;
    }
}
