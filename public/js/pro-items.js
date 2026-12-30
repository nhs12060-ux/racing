// PRO 난이도의 아이템 판단. 상자를 고르는 법과 '언제·누구에게' 쓸지를 다른 난이도(item-ai.js)와 따로 정한다
// ─────────────────────────────────────────────────────────────
// 화면에 보이는 것만 쓴다: 서로의 거리, 순위, 걸려 있는 효과, 날아오는 물체, 앞길 모양. 남의 보관함이나 플레이어의 입력은 읽지 않는다.
// ─────────────────────────────────────────────────────────────
import { ItemPilot } from './item-ai.js';

const { min, max, abs, hypot } = Math;
const GUARD = new Set(['shield', 'ghost']);

export class ProPilot extends ItemPilot {
    update(dt) {
        const E = this.E;
        this.F.list.forEach(a => { const r = E.racers.get(a.id); a.hold = !!r && r.st.super > E.T; });      // 슈퍼 부스터 중에는 모아 둔 부스터를 겹쳐 쓰지 않는다
        super.update(dt);
    }
    /* 지금 공격하면 먹히는 상대인가. 보이는 방어 효과와 방금 맞은 상대는 피한다 */
    open(o, item) { const T = this.E.T, s = o.st; return !(s.shield > T || s.star > T || s.grace > T || (s.ghost > T && item !== 'bolt' && item !== 'ice')); }
    /* 부딪히기까지 남은 시간이 가장 짧은 위협. 비켜 갈 수 있는 것은 빼고 센다 */
    threat(a, r) {
        let best = null, t0 = 9;
        for (const d of this.E.dangers(r)) {
            let t;
            if (d.item === 'missile') t = d.d / max(15, d.o.v - a.v * 0.9);
            else if (d.item === 'snow') t = d.d / max(10, d.o.v - a.v);
            else {
                const p = a.pose, lat = (d.o.x - p.x) * p.nx + (d.o.z - p.z) * p.nz;
                if (abs(lat) > d.o.r + 1.8) continue;                                          // 이 줄로 가면 맞지 않는다
                t = d.d / max(15, a.v);
                if (t > 0.45) continue;                                                        // 아직 핸들로 피할 수 있다
            }
            if (t < t0) { t0 = t; best = { ...d, t }; }
        }
        return best;
    }
    steer(a, r, m) {
        const E = this.E, F = this.F;
        super.steer(a, r, m);                                                                  // 함정 피하기는 같은 방법
        if (a.seek == null || E.full(r) || !this.boxes.some(o => o.route === a.road && o.b.lat === a.seek)) return;
        // 상자: 꺾는 양이 적고, 앞차가 먼저 먹지 않을 것을 고른다
        const at = Math.floor(F.at(a)), n = F.routes[a.road].n; let best = null, low = 1e9;
        for (const o of this.boxes) {
            if (o.route !== a.road || o.b.off > E.T + 0.5) continue;
            const d = a.road || F.open ? o.i - at : (o.i - at + n) % n, far = d * F.routes[a.road].ds, side = abs(o.b.lat - a.lat);
            if (d < 0 || d > 22 || side > 3 + far * 0.4) continue;
            let cost = side + far * 0.12;
            for (const q of E.racers.values()) if (q !== r && !q.done && hypot(q.x - o.b.x, q.z - o.b.z) < far - 2 && E.gap(r, q) > 0 && E.gap(r, q) < 90 && abs(q.lat - o.b.lat) < 3.2) cost += 9;
            if (cost < low) { low = cost; best = o; }
        }
        a.seek = best ? best.b.lat : null;
    }
    choose(a, r, m) {
        const E = this.E, T = E.T, F = this.F, st = r.st, safe = st.shield > T || st.star > T || st.ghost > T;
        const foes = [...E.racers.values()].filter(o => o !== r && !o.done), hit = safe ? null : this.threat(a, r), has = id => r.inv.indexOf(id);
        // 1. 방어: 맞기 직전에만 쓴다. 너무 일찍 켜면 시간만 버린다
        if (hit && hit.t < 1.25) for (const id of hit.item === 'missile' || hit.item === 'snow' ? ['shield', 'ghost', 'star'] : ['ghost', 'shield', 'star']) if (has(id) >= 0) return has(id);
        if (T < m.ready) return -1;
        const near = this.outlook(a, 5), far = this.outlook(a, 24), mid = this.outlook(a, 13), road = F.routes[a.road].frames[min(F.routes[a.road].n - 1, max(0, Math.floor(F.at(a))))];
        const back = foes.filter(o => E.gap(o, r) > 0).sort((x, y) => E.gap(x, r) - E.gap(y, r)), behind = back[0] ? E.gap(back[0], r) : 1e9, crowd = back.filter(o => E.gap(o, r) < 70).length;
        const front = E.ahead(r, 400)[0], fgap = front ? E.gap(r, front) : 1e9, held = T - r.got, full = E.full(r), last = F.goal - a.s < 420;
        const slow = a.v < 0.6 * a.base.top && st.badEnd <= T, lead = r.rank === 1, line = !near.jump && !a.air, need = min(1, (r.rank - 1) / 6) * 0.15;
        const target = id => E.targets(r, id), good = id => target(id).filter(o => this.open(o, id)).length;
        const v = id => {
            switch (id) {
                // 2. 공격: 막히지 않을 상대에게, 닿을 거리에서
                case 'missile': return good(id) ? (fgap > 14 && fgap < 135 ? 0.86 : 0.55) + need : 0;
                case 'bolt': { const n = good(id); return n >= 3 ? 1 : n === 2 ? 0.8 + need : n ? (held > 5 ? 0.6 : 0.3) + need : 0; }
                case 'ice': { const n = good(id); return n > 1 ? 0.95 : n ? (target(id)[0] === back[0] ? 0.62 : 0.75) + need : 0; }
                case 'snow': return line && front && fgap > 6 && fgap < 75 && mid.bend < 0.011 && this.open(front, id) && abs(front.lat - a.lat) < 9 ? 0.85 : 0;
                // 뒤에 놓는 것: 뒤차가 피하기 어려운 좁은 길·굽은 길에서
                case 'bomb': case 'slick': return !line ? 0 : behind > 8 && behind < 75 ? 0.5 + (road.w < 11 ? 0.25 : 0) + min(0.2, near.bend * 12) + (crowd > 1 ? 0.12 : 0) + (id === 'bomb' ? 0.05 : 0) : behind < 130 && held > 6 ? 0.52 : 0;
                // 3. 가속: 앞이 트였을 때만. 부스터가 이미 켜져 있으면 끝날 때까지 기다린다
                case 'super': return st.super > T || a.boost > 0.25 || !line ? 0 : far.bend < 0.009 && !far.jump ? 0.93 : slow && near.bend < 0.02 ? 0.88 : mid.bend < 0.009 && held > 4 ? 0.7 : 0;
                case 'magnet': return st.magnet > T || !line || !target(id).length || fgap < 22 ? 0 : mid.bend < 0.016 ? 0.72 + min(0.15, fgap / 800) : 0;
                case 'warp': return a.road || a.plan || !line || lead && !slow ? 0 : slow || mid.bend > 0.012 ? (E.warpSpot(r) ? 0.88 : 0) : held > 3 && E.warpSpot(r) ? 0.66 : 0;        // 커브를 건너뛸 때 가장 이득이다
                case 'star': return safe ? 0 : st.badEnd > T + 0.5 ? 0.98 : fgap < 60 && line ? 0.66 + need : held > 6 && line ? 0.6 : 0;
                // 4. 실드·유령은 아껴 둔다. 뒤가 바짝 붙었고 두 칸이 다 찼을 때만 미리 켠다
                default: return safe ? 0 : full && held > 7 && crowd ? 0.55 : 0;
            }
        };
        let best = -1, top = 0.5;
        r.inv.forEach((id, s) => {
            if (!id) return;
            let p = v(id);
            if (last && p < 0.55 && !GUARD.has(id) && (id !== 'missile' && id !== 'bolt' && id !== 'magnet' && id !== 'ice' || target(id).length) && line) p = p > 0 ? 0.6 : p;      // 결승 앞에서는 남기지 않는다
            if (full && r.inv.every(x => GUARD.has(x)) && held > 5) p = max(p, crowd ? 0.56 : 0);        // 방어만 두 개면 하나는 써서 칸을 비운다
            if (p > top) { top = p; best = s; }
        });
        return best;
    }
}
