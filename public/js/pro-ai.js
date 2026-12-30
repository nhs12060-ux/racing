// PRO 난이도의 AI 레이서
// ─────────────────────────────────────────────────────────────
// 초보·중수·고수(ai.js)는 정해진 길 위를 미끄러지지만, PRO 는 플레이어와 똑같은 카트를 똑같은 물리(physics.js)로 몬다.
// 할 수 있는 일은 핸들·가속·브레이크·드리프트·부스터 다섯 가지뿐이다. 그래서 벽을 뚫거나 순간이동하지 못하고,
// 부스터도 드리프트로 게이지를 모아야만 쓴다. 뒤처져도 빨라지지 않는다(따라잡기 보정 없음).
// 판단은 초당 15번쯤, 차마다 시각을 어긋나게 해서 한다. 트랙 분석(pro-line.js)은 레이스를 시작할 때 한 번만 한다.
// 다른 파일(race·아이템전·펫)은 AiField 와 똑같은 값(s, lat, road, pose…)을 읽으므로 고칠 것이 없다.
// ─────────────────────────────────────────────────────────────
import { AiField } from './ai.js';
import { CARS, carStats } from './cars.js';
import { createKart, stepKart, startBoost, respawn, wrap } from './physics.js';
import { Lines } from './pro-line.js';

const { min, max, abs, sin, cos, sign, sqrt, hypot, atan2 } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);

export const PRO = {
    ups: { speed: 5, accel: 5, drift: 5, boost: 5 },      // 업그레이드 단계: 플레이어가 살 수 있는 가장 높은 단계. 온라인에서는 쓰지 않는다
    cars: [14, 12, 18, 11, 17, 16, 9],                    // 타는 차: 성능이 좋은 차들. 온라인에서는 방에서 정한 명단을 따른다
    skill: [0.93, 1],                                     // 차마다 다른 실력. 코너를 얼마나 한계까지 도는가
    hold: 2,                                              // 커브에서 버틸 수 있다고 보는 힘의 비율. 낮출수록 일찍 감속한다
    brake: [50, 90], leap: 5, enter: 40,                           // 버틸 속도를 이만큼 넘으면 브레이크 (평소, 부스터 중). 벽에 닿더라도 속도를 지키는 쪽이 빠르다. leap: 뛰기 전에만 쓰는 값
    room: [-1, -1],                                       // 부스터를 쓰는 데 필요한 곧은 길(초). 하나 있을 때, 꽉 찼을 때. 음수면 커브에서도 바로 쓴다
    weave: 0.4, flip: 0.1, wide: 8,                        // 연속 드리프트: 유지할 미끄럼각, 방향을 바꾸는 때, 필요한 도로 폭
    think: 1 / 15,                                        // 판단 간격(초)
    mistake: [40, 90], slip: [0.35, 0.6],                 // 실수 사이의 시간, 실수가 이어지는 시간
    launch: 0.75,                                         // 스타트 부스터 성공률
    cut: 0.95                                             // 이득인 지름길을 탈 확률
};
const NOP = () => {}, struck = k => k.wallCool > 0;                      // 방금 무언가에 부딪혔나
const LAG = 0.2;                                         // 핸들을 꺾고 차가 실제로 돌기까지 걸리는 시간. 이만큼 앞의 자리를 예측해 몬다

export class ProField extends AiField {
    constructor(world, level, count, slots, cast) {
        super(world, level, count, slots, cast);
        this.pro = true; this.sway = new Map(); this.fair = !!cast;
        this.lines = new Lines(this.routes, this.open);
        this.spot = { r: 0, f: 0 };
        this.plans = this.routes.map((R, r) => (r ? this.weigh(r) : null));
        this.gates = this.routes.map((R, r) => ({ r, R })).filter(g => g.r && this.plans[g.r].gain > 0.25).sort((a, b) => a.R.in - b.R.in);
        this.posts = this.routes.map(R => this.fixed(R)); this.steps();
        if (!cast) { const pool = PRO.cars.map(c => [Math.random(), c]).sort((x, y) => x[0] - y[0]); this.list.forEach((a, i) => { const c = CARS[a.car = pool[i % pool.length][1]]; a.weight = c.weight; a.top = 0.5 * c.top + 30.7; }); }
        this.list.forEach((a, i) => {
            a.top0 = a.top;
            a.wait = rnd(0, 0.08);
            a.mind = { cap: 999, t: i / count * PRO.think, skill: rnd(...PRO.skill), off: 0, want: 0, limit: 200, next: 0, drift: false, boost: false, bend: 0, turn: 0, slip: rnd(...PRO.mistake), stuck: 0, gate: -1, launch: Math.random() < PRO.launch, lip: 999, land: 999, arc: 0, jam: 0, free: 0 };
        });
    }

    /* ───────── 레이스 전 분석 ───────── */
    /* 지름길이 본도로보다 몇 초 빠른가. 급커브·좁은 폭·공중 구간은 위험도로 친다 */
    weigh(r) {
        const R = this.routes[r], T = this.lines.L, M = this.routes[0], pace = (L, i) => min(L === T[0] ? 114 : 106, sqrt(170 / max(1e-4, abs(L.k[i]))));
        let side = 0, main = 0, risk = 0, slow = 99, w = 99;
        for (let i = 0; i < R.n - 1; i++) { const v = pace(T[r], i); side += (R.cum[i + 1] - R.cum[i]) / v; slow = min(slow, v); w = min(w, R.frames[i].w); }
        const span = Math.round(R.adv / this.ds);
        for (let j = 0; j < span; j++) main += M.ds / pace(T[0], (R.in + j) % M.n);
        const join = abs(wrap(T[r].head[0] - T[0].head[R.in % M.n]));                        // 들어갈 때 꺾는 각도
        risk += join * 0.35 + max(0, 5.5 - w) * 0.12 + max(0, 45 - slow) * 0.02 + (R.fly > 0 ? 0.3 : 0);
        if (T[r].jump[R.n - 2] && this.w.hazards.some(h => { const d = h.i - R.out; return d > 0 && d < 16; })) risk += 0.8;      // 뛰어내린 자리에 장애물이 오간다
        let turn = join; for (let i = 1; i < 9 && i < R.n; i++) turn = max(turn, abs(wrap(T[r].head[i] - T[0].head[R.in % M.n])));
        return { gain: main - side - risk, risk, join, turn, w };
    }
    /* 길 위에 서 있는 기둥과 점프대 옆면 */
    fixed(R) {
        const out = [], put = (x, z, y, size, wedge) => {
            let b = 0, bd = 1e9; R.frames.forEach((f, i) => { const d = (f.x - x) ** 2 + (f.z - z) ** 2 + ((f.y - y) * 4) ** 2; if (d < bd) { bd = d; b = i; } });
            const f = R.frames[b], lat = (x - f.x) * f.nx + (z - f.z) * f.nz;
            if (bd < (f.w + 8) ** 2 && abs(lat) < f.w + size) out.push({ i: b, lat, size, wedge });
        };
        this.w.pillars.forEach(p => { if (p.kind !== 'move' && p.x < 1e5) { const f = R.frames.reduce((a, g) => ((g.x - p.x) ** 2 + (g.z - p.z) ** 2 < (a.x - p.x) ** 2 + (a.z - p.z) ** 2 ? g : a)); if (f.y < p.h && !(f.y < p.y0)) put(p.x, p.z, f.y, p.r + 1.8, null); } });
        this.w.wedges.forEach(o => [0, 0.5, 1].forEach(t => put(o.x + o.dx * o.len * t, o.z + o.dz * o.len * t, o.baseY, o.wid + 1.6, o)));
        return out;
    }

    /* 길이 갈라지고 합쳐지는 곳의 가장자리에 있는 턱. 박으면 그대로 멈추므로 기둥처럼 비켜 간다 */
    steps() {
        const M = this.routes[0], F = M.frames, seen = new Set();
        this.routes.forEach((R, r) => { if (r) for (const at of [R.in, R.out]) for (let j = -8; j <= 24; j++) {
            const i = this.idx(at + j), f = F[i], g = F[this.idx(at + j - 1)], lim = f.w - 1.6; if (seen.has(i)) continue; seen.add(i);
            for (let o = -lim; o <= lim; o += 1.5) { const y = f.y + o * f.b, q = this.w.query(f.x + f.nx * o, f.z + f.nz * o, y + 0.2), b = this.w.query(g.x + g.nx * o, g.z + g.nz * o, g.y + o * g.b + 0.2); if (!q.off && !b.off && q.y - b.y - f.y + g.y > 1.75) this.posts[0].push({ i, lat: o, size: 1.6, step: true }); }
        } });
    }

    /* ───────── 자리 ↔ 카트 ───────── */
    seat(a) {                                             // 밖에서 자리를 바꿨을 때(순간이동 아이템, 온라인에서 심판을 이어받음): 카트를 그 자리에 놓는다
        const p = a.pose, k = a.kart;
        Object.assign(k, { x: p.x, y: a.y, z: p.z, yaw: p.yaw, dir: p.dir, s: a.v, r: 0, slide: 0, drifting: false, air: false, vy: 0, rise: 0, shoveX: 0, shoveZ: 0 });
        k.safe = { x: p.x, y: a.y, z: p.z, angle: p.dir }; k.q = null; a.frac = 0;
        a.hint = Math.floor(this.at(a)); this.base0(a);
    }
    base0(a) { const R = this.routes[a.road]; if (a.road) a.s0 = a.s - a.u / R.total * R.adv; }           // 이 갈림길에 들어선 곳의 진행도
    birth(a) {
        const quick = a.top / a.top0, c = a.base = carStats(a.car, this.fair ? {} : PRO.ups, a.char), p = a.pose;      // top/top0: 펫의 기본 속도
        c.top *= quick; c.boostTop *= quick * (a.pet ? a.pet.fast() : 1);
        a.kart = createKart(c, { x: p.x, y: a.y, z: p.z, angle: p.dir });
        a.kart.pet = a.pet || null;
        a.hint = Math.floor(this.at(a)); a.frac = 0; a.tuned = {}; this.base0(a);
        this.keep(a);
    }
    keep(a) { a.kx = a.pose.x; a.kz = a.pose.z; a.kv = a.v; }
    /* 길 r 에서 카트와 가장 가까운 자리. from 둘레만 본다 */
    find(r, k, from, span) {
        const R = this.routes[r], F = R.frames, n = R.n, loop = !r && !this.open;
        let b = from, bd = 1e12;
        for (let j = -span; j <= span; j++) { let i = from + j; if (loop) i = (i % n + n) % n; else if (i < 0 || i > n - 2) continue; const f = F[i], d = (f.x - k.x) ** 2 + (f.z - k.z) ** 2 + ((f.y - k.y) * 1.2) ** 2; if (d < bd) { bd = d; b = i; } }
        const f = F[b], along = (k.x - f.x) * f.tx + (k.z - f.z) * f.tz, i = b, t = along / R.ds;
        return { i, t: clamp(t, -0.6, 0.999), lat: (k.x - f.x) * f.nx + (k.z - f.z) * f.nz, d: sqrt(bd) };
    }
    settle(a) {
        const k = a.kart, M = this.n;
        let q = this.find(a.road, k, a.hint, 14), R = this.routes[a.road];
        // 고른 갈림길 위에 올라섰는지, 옆길이 끝났는지, 길을 벗어나 다른 길에 내려섰는지
        if (!a.road && a.plan) { const P = this.routes[a.plan], g = this.find(a.plan, k, 2, 8), past = this.open ? q.i - P.in : ((q.i - P.in) % M + M) % M; if (past < 40 && g.i + g.t > 0.4 && abs(g.lat) < P.frames[g.i].w + 1 && abs(k.y - P.frames[g.i].y) < 6) { this.cross(a, a.plan); q = g; R = P; a.plan = 0; } else if (past > 6 && past < 60) a.plan = 0; }
        if (a.road && q.i + q.t >= R.n - 2.2) { this.cross(a, 0); a.hint = R.out % M; q = this.find(0, k, a.hint, 14); R = this.routes[0]; }
        if (k.q && !k.q.off && !k.air) {
            const id = k.q.R.id, mine = R.id || 0;
            if (id !== mine) a.lost = (a.lost || 0) + 1; else a.lost = 0;
            const f = R.frames[clamp(q.i, 0, R.n - 1)];
            if (a.lost > 3 && (abs(q.lat) > f.w + 0.5 || abs(k.y - f.y) > 5) && !(R.fly > 0 && q.i < R.land)) {
                const r = id ? this.routes.findIndex(o => o.id === id) : 0;
                if (r >= 0 && r !== a.road) { this.cross(a, r); q = this.find(r, k, k.q.i + (this.routes[r].off || 0), 3); R = this.routes[r]; a.lost = 0; }
            }
        }
        if (q.d > 40 && k.q && !k.q.off) { const r = k.q.R.id ? this.routes.findIndex(o => o.id === k.q.R.id) : 0; if (r >= 0) { if (r !== a.road) this.cross(a, r); q = this.find(r, k, k.q.i + (this.routes[r].off || 0), 3); R = this.routes[r]; } }
        a.hint = q.i; a.frac = max(0, q.t);
        const pos = q.i + q.t;
        if (!a.road) { const s = (pos - (this.open ? this.start : 0)) * this.ds, d = s - a.s; a.s += this.open ? d : d - Math.round(d / this.len) * this.len; }
        else { const i = clamp(q.i, 0, R.n - 2); a.u = clamp(R.cum[i] + q.t * (R.cum[i + 1] - R.cum[i]), 0, R.total - 0.01); a.s = a.s0 + a.u / R.total * R.adv; }
        const f = R.frames[clamp(q.i, 0, R.n - 1)], head = atan2(f.tx, f.tz), was = a.lat;
        a.latV += ((q.lat - was) * 30 - a.latV) * 0.2;
        a.lat = q.lat; a.v = abs(k.s); a.y = k.y; a.air = k.air; a.vy = k.vy; a.rise = k.rise; a.boost = k.boostT; a.drift = k.drifting; a.slip = wrap(k.yaw - head);
        Object.assign(a.pose, { x: k.x, z: k.z, gy: k.groundY, nx: f.nx, nz: f.nz, dir: k.dir, yaw: k.yaw, tilt: k.air ? 0 : f.b });
        this.keep(a);
    }
    cross(a, r) {
        const R = this.routes[r];
        if (r) { const s = (R.in - (this.open ? this.start : 0)) * this.ds, d = s - a.s; a.s0 = this.open ? s : a.s + d - Math.round(d / this.len) * this.len; a.hint = 0; }
        a.road = r; a.u = 0;
    }
    /* 부딪혔을 때: 플레이어와 같은 방식으로 카트가 밀린다 */
    shove(a, h) {
        const k = a.kart;
        if (!k) return super.shove(a, h);
        k.x += h.nx * h.pen; k.z += h.nz * h.pen;
        if (h.j > 0) { const along = h.nx * sin(k.dir) + h.nz * cos(k.dir); k.s = max(0, k.s + along * h.j * 0.6); k.shoveX += h.nx * h.j * 0.5; k.shoveZ += h.nz * h.j * 0.5; }
        a.pose.x = k.x; a.pose.z = k.z; a.v = abs(k.s);
        this.keep(a);
    }

    /* ───────── 매 프레임 ───────── */
    update(dt, T, playerS, k0) {
        this.watch(dt);
        for (const a of this.list) {
            if (a.pet) a.pet.T = T;
            if (!a.kart) this.birth(a);
            const k = a.kart, m = a.mind;
            if (hypot(a.pose.x - a.kx, a.pose.z - a.kz) > 0.01) this.seat(a);
            if (a.v !== a.kv) { k.s = a.v; if (a.boost <= 0) { k.boostT = 0; k.drifting = false; } }                  // 아이템에 맞아 느려짐
            if (a.boost > k.boostT) k.boostT = a.boost;                                                             // 슈퍼 부스터
            if (T < a.wait && !a.done) continue;
            if (m.launch) { m.launch = false; startBoost(k, 1); }
            k.c = a.mod ? this.tune(a) : a.base;
            if ((m.t -= dt) <= 0) { m.t = m.t < -0.2 ? PRO.think : m.t + PRO.think; if (!a.done) this.think(a, T, k0); }
            stepKart(k, a.done ? this.rest(a) : this.hands(a, dt), dt, this.w, NOP);
            this.settle(a);
            if (!a.done) { this.pads(a, dt); this.rescue(a, dt); }
            if (!a.done && a.s >= this.goal) { a.stop = this.end - 14 - this.list.filter(o => o.done).length * 9; a.done = true; a.time = Math.round((T - (a.s - this.goal) / max(5, a.v)) * 1000); if (a.pet) a.pet.end(); }
        }
        this.bump();
    }
    tune(a) { const b = a.base, m = a.mod; return Object.assign(a.tuned, b, { top: b.top * m.top, boostTop: b.boostTop * m.top, acc: b.acc * m.acc, boostAcc: b.boostAcc * m.acc, grip: b.grip * m.grip, driftGrip: b.driftGrip * m.grip }); }
    pads(a, dt) {
        const k = a.kart; a.padT -= dt;
        if (k.air || a.padT > 0) return;
        for (const p of this.w.pads) if (abs(k.y - p.y) < 3 && (k.x - p.x) ** 2 + (k.z - p.z) ** 2 < 25) { a.padT = 1.2; a.padHit = true; startBoost(k, 1.1); k.s = max(k.s, min(k.c.boostTop, k.s + 14)); }
    }
    /* 막혀서 꼼짝 못 하면 플레이어의 R 키처럼 길 위에서 다시 출발한다 */
    rescue(a, dt) {
        const k = a.kart, m = a.mind;
        if (a.v < 8 && struck(k) && m.jam <= 0 && (m.free -= dt) < 0) { m.jam = 0.8; m.free = 0.5; }
        m.stuck = a.v < 7 && !(a.mod && a.mod.top < 0.7) ? m.stuck + dt : max(0, m.stuck - dt * 2);
        const wrong = !k.air && cos(wrap(k.dir - this.lines.L[a.road].head[clamp(a.hint, 0, this.routes[a.road].n - 1)])) < -0.2;
        m.wrong = wrong ? (m.wrong || 0) + dt : 0;
        if (m.stuck < 1.3 && m.wrong < 1.2) return;
        const R = this.routes[a.road], i = a.road ? clamp(a.hint - 2, 0, R.n - 1) : this.idx(a.hint - 2), f = R.frames[i];
        k.safe = { x: f.x, y: f.y + 0.06, z: f.z, angle: atan2(f.tx, f.tz) };
        respawn(k, NOP); m.stuck = m.wrong = 0; m.drift = false; a.resets = (a.resets || 0) + 1; a.back = (a.back || '') + ' ' + a.road + '@' + a.hint;
        this.settle(a);
    }
    /* 완주한 뒤: 천천히 달리거나 끝에서 줄지어 선다 */
    rest(a) {
        const k = a.kart, top = this.open ? clamp((a.stop - a.s) * 0.9, 0, 40) : 18;
        return { steer: this.aim(a, 14, 0), gas: k.s < top - 1, brake: k.s > top + 3 && k.s > 1, drift: false, boost: false };
    }

    /* ───────── 손: 핸들과 페달 ───────── */
    /* 앞쪽 목표점을 향해 돌아야 하는 빠르기(rad/s) */
    yawRate(a, L, off) {
        const k = a.kart, m = a.mind, fly = m.lip < abs(k.s) * 0.75 && m.land > 8 && !k.air, go = fly ? 0 : abs(k.s) * LAG, o = this.lines.ahead(a.road, a.hint + a.frac, fly ? max(12, m.land) : L + go, a.plan, this.spot), R = this.routes[o.r], G = this.lines.L[o.r], i = Math.floor(o.f), j = o.r ? min(R.n - 1, i + 1) : this.idx(i + 1), t = o.f - i;
        const slip = wrap(k.yaw - k.dir), turn = k.slide > 0.45 ? this.w.grip * k.c.driftGrip * sin(slip) / max(12, abs(k.s)) : k.r * 0.7 + slip * 3, hd = k.dir + clamp(turn * LAG, -0.5, 0.5);
        const f = R.frames[i], g = R.frames[j]; let h = max(0.4, f.w - 3.2), lat = clamp(this.lateral(a, o, G.o[i] + (G.o[j] - G.o[i]) * t, off), -h, h);
        if (fly && abs(m.arc) < 0.25) lat *= 0.6;                                              // 곧은 길로 내려앉을 때는 벽에서 떨어져서
        if (fly && !o.r) for (const b of this.w.hazards) {                                      // 내려앉자마자 장애물이 있으면 비어 있을 쪽으로 뛴다
            const d = this.open ? b.i - i : ((b.i - i + 3) % this.n + this.n) % this.n - 3;
            if (d < -2 || d > 16) continue;
            const at = this.meet(b, (m.land + d * this.ds) / max(30, abs(k.s)));
            if (abs(lat - at) < 7) lat = clamp(at + (at > 0 ? -7.5 : 7.5), -h, h);
        }
        const x = f.x + (g.x - f.x) * t + f.nx * lat - k.x - sin(hd) * go, z = f.z + (g.z - f.z) * t + f.nz * lat - k.z - cos(hd) * go, d = max(4, hypot(x, z));
        if (fly) {                                                                             // 곧 뛴다: 공중에서는 못 꺾으므로 내려앉을 곳을 똑바로 겨눈다
            let e = wrap(atan2(x, z) - hd);
            if (m.lip > 7) {                                                                  // 뛰기 전에 안쪽 벽을 긁지 않게: 끝자락 안쪽 모서리보다 더 꺾지 않는다
                const p = this.lines.ahead(a.road, a.hint + a.frac, m.lip, a.plan, this.spot), P = this.routes[p.r].frames[Math.floor(p.f)], sg = sign(e), e2 = wrap(atan2(P.x - P.nx * sg * (P.w - 3.4) - k.x, P.z - P.nz * sg * (P.w - 3.4) - k.z) - hd);
                if (e2 * sg < e * sg) e = e2;
            }
            return clamp(e * 5, -2, 2);
        }
        if (abs(k.s) < 30) { const e = wrap(atan2(x, z) - k.yaw); if (abs(e) > 0.8) return sign(e) * 3; }      // 엉뚱한 곳을 보고 느려졌으면 힘껏 돌린다
        return 2 * max(6, abs(k.s)) * sin(clamp(wrap(atan2(x, z) - hd), -1.5, 1.5)) / d;
    }
    /* 목표점의 좌우 자리: 레이싱 라인 + 피할 거리. 갈림길로 들어갈 때는 그 입구로 모인다 */
    lateral(a, o, line, off) {
        if (o.r !== a.road) return o.r ? line : line + off * 0.3;
        if (!a.plan) return line + off;
        const P = this.routes[a.plan], d = this.open ? P.in - o.f : ((P.in - o.f) % this.n + this.n) % this.n, u = clamp(1.25 - d / 24, 0, 1);
        return line + off + (P.lat - line - off) * u * u * (3 - 2 * u);
    }
    /* 목표점까지의 거리. 급한 커브일수록 가까이 본다 */
    reach(a, v) { return clamp(v * 0.36 / (1 + max(0, a.mind.bend - 0.014) * 24), 9, 32); }
    aim(a, L, off) {
        const k = a.kart, m = a.mind, c = k.c, v = max(6, abs(k.s)), w = this.yawRate(a, L, off), slip = wrap(k.yaw - k.dir), mu = this.mu(a);
        if (k.air) return clamp(-slip * 3 - k.r, -1, 1);                                      // 공중: 내려앉을 때 비뚤지 않게 몸을 맞춘다
        if (k.slide > 0.45) {                                                                  // 미끄러지는 동안: 필요한 미끄럼각을 계산해 맞춘다
            let need = Math.asin(clamp(w * v / (mu * c.driftGrip), -0.93, 0.93));
            if (m.keep && abs(need) < PRO.weave) { if (abs(need) > PRO.flip || !m.side) m.side = sign(need) || 1; need = m.side * PRO.weave; }
            return clamp((w + (need - slip) * 5 + slip * c.align) / c.driftYaw, -1, 1);
        }
        if (m.keep && !k.drifting) return m.side = sign(w) || 1;
        return clamp(w * 1.12 / min(c.turn, c.grip * mu / v), -1, 1);
    }
    mu(a) { return a.road ? this.w.grip : this.w.gripOn(0, a.hint); }
    hands(a, dt) {
        const k = a.kart, m = a.mind, v = abs(k.s);
        m.off += clamp(m.want - m.off, -dt * 15, dt * 15);                                    // 라인을 갑자기 바꾸지 않는다
        m.slip -= dt; a.mis -= dt; m.lip -= v * dt; m.land -= v * dt;
        if (m.land < 0) m.lip = m.land = 999;
        if (m.slip <= 0) { m.slip = rnd(...PRO.mistake); a.mis = rnd(...PRO.slip); }
        let steer = this.aim(a, this.reach(a, v), m.off);
        const over = v - m.limit;
        let gas = over < PRO.brake[0] - 3, brake = over > PRO.brake[0] && !k.air && k.boostT <= 0;
        if (over > PRO.brake[1] && !k.air || v > m.cap + 4) brake = true;
        if (m.jam > 0) { m.jam -= dt; return { steer: -steer, gas: false, brake: true, drift: false, boost: false }; }       // 장애물에 막혔다: 잠깐 물러나며 차머리를 돌린다
        if (a.mis > 0) { steer *= 0.55; gas = false; brake = false; }                          // 드문 실수: 핸들이 늦고 가속을 놓친다
        return { steer, gas, brake, drift: m.drift, boost: m.boost && !k.prevBoost };
    }

    /* ───────── 머리: 앞을 내다보고 정한다 ───────── */
    think(a, T, k0) {
        const k = a.kart, m = a.mind, c = k.c, mu = this.mu(a), v = max(12, abs(k.s)), L = this.lines, S = this.spot;
        this.choose(a);
        // 1. 앞길: 곡률마다 버틸 수 있는 속도 → 지금 낼 수 있는 속도 (미리 감속)
        const hold = c.driftGrip * mu * PRO.hold * m.skill, lineH = L.L[a.road].head[clamp(a.hint, 0, this.routes[a.road].n - 1)], step = 5.2;
        let limit = 200, free = 0, open = true, near = 0, sum = 0, peak = 0, done = false, jump = 999, prev = lineH, narrow = 99, lip = null, tight = 0, leap = 999;
        const reach = clamp(v * 2.1, 60, 190);
        for (let d = 0; d < reach; d += step) {
            L.ahead(a.road, a.hint, d, a.plan, S);
            const G = L.L[S.r], R = this.routes[S.r], i = Math.floor(S.f), h = G.head[i], kap = abs(G.k[i]), dh = wrap(h - prev); prev = h;
            const w = R.frames[i].w, vm = sqrt(hold / max(1e-4, kap)) * (w < 10 ? 0.82 : 1) * (a.road && !S.r ? 0.84 : 1), can = sqrt(vm * vm + 2 * 44 * mu * d);
            if (can < limit) limit = can;
            if (G.jump[i] && jump > 900) { jump = d; lip = G.lips[i] || null; }
            if (open && vm < 88) open = false; if (open) free = d;
            if (d < v * 0.6) tight = max(tight, kap); if (d < v * 0.55) { narrow = min(narrow, w); }
            if (d < v * 1.15) { if (abs(sum) > 0.1 && dh * sum < 0 && abs(dh) > 0.015) done = true; if (!done) { sum += dh; if (d < v * 0.55) near += dh; peak = max(peak, kap); } }      // 첫 굽이만 센다. S자의 다음 굽이는 그때 다시 본다
        }
        if (lip && !k.air) { const g = this.w.gravity, vy = lip[0] * v * 1.25, t = (vy + sqrt(vy * vy + 2 * g * lip[1])) / g; m.lip = jump; m.land = jump + v * t + 5;
            L.ahead(a.road, a.hint, m.land, a.plan, S); const to = L.L[S.r].head[Math.floor(S.f)]; L.ahead(a.road, a.hint, jump, a.plan, S); m.arc = wrap(to - L.L[S.r].head[Math.floor(S.f)]);
            const calm = v * min(1, 0.5 / max(0.01, abs(m.arc))); if (calm < v) leap = sqrt(max(38, calm) ** 2 + 80 * jump); } else m.arc = 0;   // 뛰는 곳과 내려앉을 곳
        m.cap = 999;
        if (a.plan) { const P = this.routes[a.plan], d = max(0, this.gapTo(a, P.in, this.n)) * this.ds; if (d < 200) m.cap = sqrt((PRO.enter / max(0.1, this.plans[a.plan].turn)) ** 2 + 90 * mu * d); }      // 지름길 입구를 놓치지 않을 속도
        m.limit = min(limit, leap + PRO.leap - PRO.brake[0]); m.bend = tight;
        // 2. 드리프트: 타이어만으로 버티기 어렵고, 충분히 길게 도는 커브에서만
        const slip = wrap(k.yaw - k.dir), grip = c.grip * mu, load = v * v * abs(sum) / max(20, v * 1.15) / grip, to = wrap(lineH - k.dir) + near, w = this.yawRate(a, this.reach(a, v), m.off);
        if (k.drifting) {
            L.ahead(a.road, a.hint, v * 0.42, a.plan, S);
            const rest = wrap(L.L[S.r].head[Math.floor(S.f)] - k.dir) * k.driftDir;             // 놓은 뒤에도 미끄럼각만큼은 더 돈다. 그만큼 남았을 때 미리 놓는다
            L.ahead(a.road, a.hint, v * 0.85, a.plan, S);
            const later = wrap(L.L[S.r].head[Math.floor(S.f)] - k.dir) * k.driftDir;
            const more = sign(w) === k.driftDir ? abs(w) * v / grip : -abs(w) * v / grip;       // 커브가 끝나거나 다음 커브가 반대쪽이면 놓는다
            m.drift = more > 0.3 && rest > abs(slip) * 0.7 && later > abs(slip) * 0.35 && jump > v * 0.5 && !(k.driftTime > 0.35 && sign(near) !== k.driftDir && abs(near) > 0.12);
        } else m.drift = !k.air && v > 32 && (load > 0.5 && abs(sum) > 0.42 || v * v * peak > grip * 1.1 && abs(sum) > 0.25) && abs(near) > 0.1 && sign(near) === sign(sum) && sign(w) === sign(sum) && abs(w) * v / grip > 0.42 && jump > v * 0.7 && (narrow > 6.5 || load > 0.95) && abs(slip) < 0.5;
        // 굽은 길에서 뛰기 직전: 타이어만으로 방향을 못 맞추면 드리프트로 차머리를 돌려 놓고 뛴다
        if (!k.air && m.lip < v * 0.75 && abs(m.arc) > 0.35) m.drift = m.lip > 3 && abs(w) > (k.drifting ? 0.9 : 1.5) && v > 32 && (!k.drifting || sign(w) === k.driftDir);
        m.keep = PRO.weave > 0 && !k.air && v > 45 && k.nitro < 2 && jump > v * 0.9 && m.lip > v * 0.9 && narrow > PRO.wide && !a.plan && a.mis <= 0 && !(a.mod && a.mod.top < 0.9);
        if (m.keep) m.drift = true;
        // 3. 부스터: 앞이 트였을 때, 커브를 빠져나올 때. 두 개가 차면 아끼지 않는다
        const full = k.nitro > 1, last = this.goal - a.s < 420, room = free > v * (full || last ? PRO.room[1] : PRO.room[0]), clear = !this.wall(a, v * 1.2);
        m.boost = k.nitro > 0 && !a.hold && k.boostT < 0.08 && !k.air && room && clear && v < m.cap - 8 && (jump > v * 1.1 || jump > 900) && abs(slip) < 0.55 && a.mis <= 0 && !(a.mod && a.mod.top < 0.9);
        // 4. 다른 차·장애물·상자·부스터 발판을 보고 어느 쪽으로 달릴지
        m.want = this.lane(a, v, k0, T);
    }
    /* 갈림길: 입구 앞에서 한 번만 정한다 */
    choose(a) {
        if (a.road || a.plan) return;
        const m = a.mind;
        for (const g of this.gates) {
            const d = this.open ? g.R.in - a.hint : ((g.R.in - a.hint) % this.n + this.n) % this.n;
            if (d > 34 || d < 5) { if (m.gate === g.r) m.gate = -1; continue; }
            if (m.gate === g.r) continue;
            m.gate = g.r;
            if (Math.random() < PRO.cut) { a.plan = g.r; return; }
        }
    }
    gapTo(a, i, n) { return a.road || this.open ? i - a.hint : (i - a.hint + n) % n; }
    /* 움직이는 장애물이 t 초 뒤에 있을 자리. 지금 자리와 빠르기를 보고 왕복 운동을 이어 그린다 */
    meet(h, t) {
        const m = this.sway.get(h), v = m ? m.v : 0, w = h.kind === 'slider' ? 0.75 : 1.25;
        if (h.kind === 'slider') return h.lat * cos(w * t) + v / w * sin(w * t);
        const len = 11.2, a = Math.asin(clamp(h.lat / len, -0.95, 0.95)), b = a * cos(w * t) + v / (len * cos(a)) / w * sin(w * t);      // 흔들리는 추
        return sin(clamp(b, -1, 1)) * len;
    }
    watch(dt) { for (const h of this.w.hazards) { let m = this.sway.get(h); if (!m) this.sway.set(h, m = { lat: h.lat, v: 0 }); m.v += (clamp((h.lat - m.lat) / dt, -16, 16) - m.v) * min(1, dt * 12); m.lat = h.lat; } }
    /* 앞쪽 길 한가운데를 막은 것이 있나 */
    wall(a, far) {
        const n = this.routes[a.road].n, G = this.lines.L[a.road];
        if (!a.road) for (const h of this.w.hazards) { const d = this.gapTo(a, h.i, n) * this.ds; if (d > 0 && d < far && abs(this.meet(h, d / max(20, a.v)) - (G.o[h.i] + a.mind.want)) < 6) return true; }
        return false;
    }
    /* 도로를 가로로 나눠 자리마다 점수를 매기고 가장 좋은 쪽을 고른다. 돌려주는 값은 레이싱 라인에서 벗어날 거리 */
    lane(a, v, k0, T) {
        const R = this.routes[a.road], G = this.lines.L[a.road], n = R.n, m = a.mind, k = a.kart, foes = this.foes ||= [], half = max(0, R.frames[clamp(a.hint, 0, n - 1)].w - 3.4);
        foes.length = 0;
        const see = (x, y, z, dir, s) => {
            if (abs(y - k.y) > 3) return;
            const dx = x - k.x, dz = z - k.z, along = dx * sin(k.dir) + dz * cos(k.dir);
            if (along < -3 || along > 42) return;
            const p = a.pose, rel = v - s * cos(wrap(dir - k.dir));
            if (rel < -2 && along > 5) return;
            const t = clamp(along / max(4, rel), 0, 1.3), f = R.frames[clamp(a.hint, 0, n - 1)], side = s * (sin(dir) * f.nx + cos(dir) * f.nz), mine = abs(k.s) * (sin(k.dir) * f.nx + cos(k.dir) * f.nz);
            foes.push({ lat: a.lat + dx * p.nx + dz * p.nz + (side - mine) * t * 0.6, near: 1 - max(0, along) / 46 });     // 만날 때쯤 있을 자리
        };
        if (!a.ghost) { for (const o of this.list) if (o !== a && !o.ghost) see(o.pose.x, o.y, o.pose.z, o.pose.dir, o.v); if (k0) see(k0.x, k0.y, k0.z, k0.dir, k0.s); }
        const look = a.road ? min(n - 1, a.hint + 4) : this.idx(a.hint + 4), base = G.o[look];
        let goal = base, pull = 1;
        if (!a.plan && !k.drifting) for (const p of R.pads) { const d = this.gapTo(a, p.i, n); if (d > 2 && d < 16 && abs(p.lat - a.lat) < d * 1.6) { goal = p.lat; pull = 1.6; break; } }
        if (abs(m.arc) > 0.2 && m.lip > v * 0.6 && m.lip < v * 2.4) { goal = sign(m.arc) * min(5, half * 0.4); pull = 1.8; }   // 날아가는 동안 길이 굽는다: 바깥쪽에서 안쪽을 겨누며 뛴다
        if (a.seek != null && !a.plan) { goal = a.seek; pull = 2.2; }
        const far = v * 1.25 / this.ds, blocks = [];
        for (const h of this.posts[a.road]) { const d = this.gapTo(a, h.i, n); if (d >= -1 && d < far && !(h.step && a.plan) && !(h.wedge && a.plan && this.routes[a.plan].fly > 0 && d > 2)) blocks.push(h); }
        if (!a.road) for (const h of this.w.hazards) { const d = this.gapTo(a, h.i, n); if (d >= 0 && d < far * 1.5) blocks.push({ lat: this.meet(h, d * this.ds / max(20, v)), size: 4.2 }); }
        if (!foes.length && !blocks.length) return clamp(goal, -half, half) - base;
        let best = goal, low = 1e9;
        for (let j = -5; j <= 6; j++) {
            const x = j === 6 ? clamp(goal, -half, half) : j / 5 * half;
            let cost = abs(x - goal) * 0.16 * pull + abs(x - (base + m.want)) * 0.05 + abs(x - a.lat) * 0.03;
            for (const f of foes) { const g = abs(x - f.lat); if (g < 4.2) cost += (4.2 - g) * 1.1 * f.near; }
            for (const h of blocks) { const g = abs(x - h.lat); if (g < h.size + 1.4) cost += 6 + (h.size + 1.4 - g) * 2; }
            if (cost < low) { low = cost; best = x; }
        }
        return best - base;
    }
}
