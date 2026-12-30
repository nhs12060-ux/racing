// AI 레이서: 중심선을 따라 달리되 코너 감속 · 실수 · 부스터 · 드리프트 자세를 흉내 낸다
import { CARS } from './cars.js';
import { CHAR_IDS } from './characters.js';
import { touch, wrap } from './physics.js';

export const LEVELS = {
    beginner: { label: '초보', en: 'EASY', mul: 0.89, corner: 0.43, minF: 0.66, cut: 0.35, pad: 0.35, boost: [16, 24], mistake: [5, 9], mistakeF: 0.55, catchUp: 1, slow: 0.9, wobble: 5.5, reaction: [0.3, 0.8], coin: 0.6 },
    mid: { label: '중수', en: 'NORMAL', mul: 0.97, corner: 0.3, minF: 0.75, cut: 0.7, pad: 0.75, boost: [8, 13], mistake: [14, 24], mistakeF: 0.78, catchUp: 1.03, slow: 0.97, wobble: 3.5, reaction: [0.1, 0.35], coin: 1 },
    expert: { label: '고수', en: 'HARD', mul: 1.05, corner: 0.2, minF: 0.84, cut: 0.9, pad: 1, boost: [6, 9], mistake: null, mistakeF: 1, catchUp: 1.07, slow: 1, wobble: 2, reaction: [0, 0.12], coin: 1.5 },
    /* 프로는 이 표의 수치로 달리지 않는다. 판단과 주행은 pro-ai.js 가 따로 맡는다 */
    pro: { label: '프로', en: 'PRO', pro: true, mul: 1, corner: 0.2, minF: 0.84, cut: 1, pad: 1, boost: null, mistake: null, mistakeF: 1, catchUp: 1, slow: 1, wobble: 0, reaction: [0, 0.08], coin: 2 }
};
const NAMES = ['도토리', '번개', '토토', '하늘', '마루', '콩이', '제트', '루나', '바람', '초코'];
const PLAIN = { corner: 1, acc: 1 };
const rnd = (a, b) => a + Math.random() * (b - a);
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);

/* 온라인 방의 빈자리를 채울 AI 명단 */
export const makeCast = n => { const cars = shuffle(Object.keys(CARS).map(Number)), names = shuffle(NAMES); return Array.from({ length: n }, (_, i) => ({ name: names[i], car: cars[i], char: CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)] })); };

export class AiField {
    constructor(world, level, count, slots, cast) {      // cast: 온라인에서 모두 같은 AI 를 보도록 정해 둔 명단 [{name, car, char}]
        const F = world.frames, n = F.length, open = world.open;
        this.w = world; this.L = LEVELS[level]; this.gapB = this.L.boost ? (this.L.boost[0] + this.L.boost[1]) / 2 : 0; this.F = F; this.n = n; this.open = open; this.laps = world.cfg.laps;
        let len = 0;
        F.forEach((f, i) => { if (open && i === n - 1) return; const g = F[(i + 1) % n]; len += Math.hypot(g.x - f.x, g.z - f.z); });
        this.ds = len / (open ? n - 1 : n);
        this.start = world.start;                                        // s = 0 인 프레임 (출발선)
        this.len = open ? (world.finish - world.start) * this.ds : len;  // 한 바퀴, 또는 출발선에서 결승선까지
        this.goal = this.laps * this.len;
        this.end = open ? (n - 1 - world.start) * this.ds : Infinity;    // 도로가 끝나는 곳
        this.idx = i => (open ? Math.max(0, Math.min(n - 1, i)) : ((i % n) + n) % n);
        const bend = (P, ds, closed) => { const ang = P.map(f => Math.atan2(f.tx, f.tz)), m = P.length; return ang.map((a, i) => wrap(ang[closed ? (i + 5) % m : Math.min(m - 1, i + 5)] - a) / (5 * ds)); };
        this.curv = bend(F, this.ds, !open);                              // + 왼쪽으로 굽음
        // 달릴 수 있는 길: 0 = 본도로, 나머지 = 갈림길·지름길·점프대 길. {in: 들어가는 프레임, lat: 들어갈 때의 좌우 위치, adv: 본도로로 친 거리}
        const side = (f, x, z) => (x - f.x) * f.nx + (z - f.z) * f.nz;
        const near = (P, x, z, y) => { let b = 0, bd = 1e9; P.forEach((f, i) => { const d = (f.x - x) ** 2 + (f.z - z) ** 2 + ((f.y - y) * 5) ** 2; if (d < bd) { bd = d; b = i; } }); return { i: b, d: Math.sqrt(bd) }; };
        this.routes = [{ frames: F, n, ds: this.ds, curv: this.curv }];
        world.roads.slice(1).forEach(R => {
            let P = R.frames, at = R.a, fly = -1, off = 0;
            if (R.kind === 'upper') {
                // 좁은 점프대를 타고 날아서 올라가는 길: 점프대와 공중 구간을 앞에 이어 붙인다
                const g = P[0], wd = world.wedges.filter(o => { const l = (g.x - o.x) * o.dx + (g.z - o.z) * o.dz; return l > 0 && l < 170 && Math.abs((g.x - o.x) * o.nx + (g.z - o.z) * o.nz) < 6; }).sort((p, q) => Math.hypot(p.x - g.x, p.z - g.z) - Math.hypot(q.x - g.x, q.z - g.z))[0];
                if (!wd) return;
                const L = (g.x - wd.x) * wd.dx + (g.z - wd.z) * wd.dz, step = wd.len / 3, pre = [];
                for (let l = 0, i = 0; l < L - step * 0.5; l = ++i * step) {
                    if (l > wd.len + 0.01 && fly < 0) fly = i;
                    pre.push({ x: wd.x + wd.dx * l, z: wd.z + wd.dz * l, y: wd.baseY + (i <= 3 ? wd.h * l / wd.len : 0), b: 0, w: wd.wid + 2.5, tx: wd.dx, tz: wd.dz, nx: -wd.dz, nz: wd.dx });
                }
                off = pre.length;
                P = pre.concat(P);
                at = near(F, wd.x, wd.z, wd.baseY).i;
            }
            const cum = [0];
            for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
            const total = cum[P.length - 1], adv = ((R.b - at + n) % n) * this.ds;
            this.routes.push({ id: R.id, off, frames: P, n: P.length, cum, total, ds: total / (P.length - 1), curv: bend(P, total / (P.length - 1), false), in: at, out: R.b, adv, lat: side(F[at], P[0].x, P[0].z), fly, land: fly < 0 ? 0 : P.findIndex((f, i) => i > fly && f.y > P[3].y), saves: adv - total > 12 });
        });
        this.routes.forEach((R, r) => { R.pads = world.pads.map(p => { const q = near(R.frames, p.x, p.z, p.y); return { p, i: q.i, lat: side(R.frames[q.i], p.x, p.z), d: q.d, r }; }).filter(o => o.d < 14 && Math.abs(o.lat) < R.frames[o.i].w); });
        // 본도로 위에서 비켜 가야 할 것: 움직이는 장애물, 점프대 옆면
        this.blocks = world.hazards.map(h => ({ i: h.i, lat: h.lat, size: h.size })).concat(...world.wedges.map(o => [0, 0.5, 1].map(t => { const x = o.x + o.dx * o.len * t, z = o.z + o.dz * o.len * t, q = near(F, x, z, o.baseY); return { i: q.i, lat: side(F[q.i], x, z), size: o.wid, wedge: true }; })));
        const cars = cast ? cast.map(c => c.car) : shuffle(Object.keys(CARS).map(Number)), names = cast ? cast.map(c => c.name) : shuffle(NAMES);
        this.list = Array.from({ length: count }, (_, i) => {
            const slot = slots[i], L = this.L;
            return {
                name: names[i], car: cars[i], char: cast ? cast[i].char : CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)], weight: CARS[cars[i]].weight, top: 0.5 * CARS[cars[i]].top + 30.7,
                s: -(5 + Math.floor(slot / 2) * 7.5), lat: slot % 2 ? 4.2 : -4.2, latT: 0, latV: 0, v: 0,
                wait: rnd(...L.reaction), tLat: 1, tMis: L.mistake ? rnd(...L.mistake) : 1e9, mis: 0, tBoost: L.boost ? rnd(...L.boost) * 0.7 : 1e9, boost: 0,
                slip: 0, vy: 0, y: 0, air: false, done: false, time: 0, pose: null, road: 0, u: 0, s0: 0, plan: 0, seen: -1, padT: 0, padSeen: null, padGo: false, fix: { x: 0, z: 0, yaw: 0 }
            };
        });
        this.list.forEach(a => { this.place(a, 0); a.y = a.pose.gy; });
    }
    /* 지금 달리는 길에서의 (소수점 포함) 프레임 번호 */
    at(a) {
        if (!a.road) return this.open ? Math.max(0, Math.min(this.n - 1.001, this.start + a.s / this.ds)) : ((a.s / this.ds) % this.n + this.n) % this.n;
        const R = this.routes[a.road], C = R.cum;
        let i = Math.min(R.n - 2, Math.max(0, Math.floor(a.u / R.ds)));
        while (i > 0 && C[i] > a.u) i--;
        while (i < R.n - 2 && C[i + 1] <= a.u) i++;
        return i + Math.max(0, Math.min(0.9999, (a.u - C[i]) / ((C[i + 1] - C[i]) || 1)));
    }
    k(a, off = 0) {
        const R = this.routes[a.road], i = Math.floor(this.at(a)) + off;
        if (a.road && i >= R.n - 3) return this.curv[(R.out + Math.max(0, i - R.n + 1)) % this.n];
        return a.road ? R.curv[i] : this.curv[this.idx(i)];
    }
    /* 앞으로 나아가며, 고른 갈림길 입구에서 길을 갈아타고 끝나면 본도로로 돌아온다 */
    advance(a, dt) {
        const step = a.v * dt, R = this.routes[a.road];
        if (a.road) {
            a.u += step;
            a.s = a.s0 + Math.min(1, a.u / R.total) * R.adv;
            if (a.u >= R.total) { a.s += a.u - R.total; this.hop(a, 0); }
            return;
        }
        const to = a.plan ? this.routes[a.plan] : null, gap = to ? (to.in * this.ds - a.s % this.len + this.len) % this.len : Infinity;
        a.s += step;
        if (to && a.s > 0 && gap <= step) { a.s0 = a.s - (step - gap); a.u = step - gap; this.hop(a, a.plan); a.plan = 0; }
    }
    hop(a, road) {
        const p = a.pose, x = p.x, z = p.z, dir = p.dir;
        a.road = road; a.latV = 0; a.fix = { x: 0, z: 0, yaw: 0 };
        const q = this.at(a), f = this.routes[road].frames[Math.floor(q)], h = f.w - 4.5;
        a.lat = Math.max(-Math.max(1, h), Math.min(Math.max(1, h), (x - f.x) * f.nx + (z - f.z) * f.nz));
        this.place(a, 0);
        a.fix = { x: x - a.pose.x, z: z - a.pose.z, yaw: wrap(dir - a.pose.dir) };     // 갈아타는 순간의 차이는 서서히 없앤다
        a.pose.gy = p.gy;
        a.launch = false;
    }
    place(a, dt) {
        const R = this.routes[a.road], f = this.at(a), i = Math.floor(f), t = f - i, A = R.frames[i], B = R.frames[(i + 1) % R.n];
        const mix = (p, q) => p + (q - p) * t;
        const nx = mix(A.nx, B.nx), nz = mix(A.nz, B.nz), tilt = mix(A.b, B.b), gy = (i === R.fly - 1 ? B.y : i === R.land - 1 ? A.y : mix(A.y, B.y)) + a.lat * tilt + 0.06, e = Math.exp(-dt * 3.6);
        a.fix.x *= e; a.fix.z *= e; a.fix.yaw *= e;
        const heading = Math.atan2(mix(A.tx, B.tx), mix(A.tz, B.tz)) + a.fix.yaw;
        // 점프대에서 자연스럽게 날아갔다 내려온다
        if (dt > 0) {
            const prev = a.pose.gy, rise = (gy - prev) / dt;
            if (R.fly > 0 && !a.launch && i >= R.fly - 1 && i < R.land) {         // 점프대 끝: 위쪽 길에 닿을 만큼 뛰어오른다
                const T = Math.max(0.3, (R.cum[R.land] - a.u) / Math.max(25, a.v)) + 0.12, g = this.w.gravity;
                a.launch = a.air = true; a.vy = (R.frames[R.land].y + 0.3 - a.y) / T + g * T / 2;
            }
            if (!a.air) { if (rise < -20 && a.v > 20) { a.air = true; a.vy = Math.max(0, a.rise || 0) * 1.1; } else { a.y = gy; a.rise = rise; } }
            if (a.air) { a.vy -= this.w.gravity * dt; a.y += a.vy * dt; if (a.y <= gy && (a.vy < 0 || gy - a.y > 1.5)) { a.y = gy; a.air = false; a.rise = 0; } }
        }
        a.pose = { x: mix(A.x, B.x) + nx * a.lat + a.fix.x, z: mix(A.z, B.z) + nz * a.lat + a.fix.z, gy, nx, nz, dir: heading, yaw: heading + a.slip, tilt };
    }
    /* k: 플레이어 카트 (앞에 있으면 비켜 간다) */
    update(dt, elapsed, playerS, k0) {
        const L = this.L, w = this.w;
        this.list.forEach(a => {
            if (a.pet) a.pet.T = elapsed;
            if (elapsed < a.wait && !a.done) return;
            const R = this.routes[a.road], F = R.frames, n = R.n, at = Math.floor(this.at(a)), ahead = i => (a.road ? i - at : this.open ? (i < at ? n : i - at) : (i - at + n) % n);
            const k = this.k(a), half = Math.max(0.6, Math.min(F[at].w, F[a.road ? Math.min(n - 1, at + 5) : this.idx(at + 5)].w) - 4.5);
            let kMax = 0;
            for (let j = 0; j <= 10; j += 2) kMax = Math.max(kMax, Math.abs(this.k(a, j)));
            const P = a.pet && !a.done ? a.pet.ai(a, dt, kMax, this.gapB) : PLAIN;           // 펫 능력
            let goal = a.top * L.mul * Math.max(L.minF, 1 - L.corner * P.corner * kMax * 32 / Math.pow(w.gripOn ? w.gripOn(a.road, at) : w.grip, 0.4));
            if (a.done) goal = this.open ? Math.max(0, Math.min(40, (a.stop - a.s) * 0.9)) : 18;   // 끝이 있는 코스는 들어온 순서대로 줄지어 선다
            else {
                a.tMis -= dt; a.tBoost -= dt; a.mis -= dt; a.boost -= dt;
                if (a.tMis <= 0) { a.mis = rnd(0.7, 1.2); a.tMis = rnd(...L.mistake); }
                if (a.tBoost <= 0 && kMax < 0.012) { a.boost = 1.5 * (a.pet ? a.pet.boost() : 1); a.tBoost = rnd(...L.boost); }
                if (a.boost > 0) goal *= 1.34 * (a.pet ? a.pet.fast() : 1);
                if (a.mis > 0) goal *= L.mistakeF;
                const gap = playerS - a.s;                             // + 면 플레이어가 앞
                if (gap > 80) goal *= L.catchUp; else if (gap < -100) goal *= L.slow;
                if (a.mod) goal *= a.mod.top;                          // 아이템전: 걸려 있는 효과 (없으면 null)
            }
            a.v += (goal - a.v) * Math.min(1, (goal > a.v ? 1.5 * P.acc * (a.mod ? a.mod.acc : 1) : 3.2) * dt);
            const road = a.road;
            this.advance(a, dt);
            if (a.road !== road) { this.place(a, dt); return; }         // 길을 갈아탄 순간에는 새 길 위에 자리만 잡는다
            // 지름길: 입구가 가까워지면 한 번만 고른다. 실력이 좋을수록 자주 탄다
            if (!a.road && !a.done && !a.plan && a.s > 0) {
                const r = this.routes.findIndex((q, i) => i && ahead(q.in) > 0 && ahead(q.in) < 18), tag = r < 0 ? -1 : r;
                if (tag !== a.seen) { a.seen = tag; if (r > 0 && Math.random() < (this.routes[r].saves ? L.cut : 0.5)) a.plan = r; }
            }
            // 부스터 패드: 밟으면 플레이어와 똑같이 튀어 나간다
            a.padT -= dt;
            if (!a.air && a.padT <= 0 && !a.done) for (const p of w.pads) if (Math.abs(a.y - p.y) < 3 && (a.pose.x - p.x) ** 2 + (a.pose.z - p.z) ** 2 < 25) {
                a.padT = 1.2; a.padHit = true; a.boost = Math.max(a.boost, 1.1);
                a.v = Math.max(a.v, Math.min(a.top * L.mul * 1.34, a.v + 14));
            }
            a.tLat -= dt;
            if (a.tLat <= 0) { a.tLat = rnd(0.8, 1.8); a.latT = rnd(-1, 1) * L.wobble; }
            const inside = -Math.sign(k) * Math.min(half * 0.6, Math.abs(k) * 340);   // 코너 안쪽을 파고든다 (nx 는 오른쪽 방향)
            // 앞차를 피해 옆으로
            const block = this.list.find(o => o !== a && o.road === a.road && o.s > a.s && o.s - a.s < 9 && Math.abs(o.lat - a.lat) < 3);
            const dodge = block ? (a.lat >= block.lat ? 5 : -5) : 0;
            let want = a.latT + inside + dodge;
            if (k0 && !a.ghost && Math.abs(k0.y - a.y) < 2.4) {
                const p = a.pose, dx = k0.x - p.x, dz = k0.z - p.z, gap = dx * Math.sin(p.dir) + dz * Math.cos(p.dir), off = dx * p.nx + dz * p.nz;
                if (gap > 0 && gap < 18 && Math.abs(off) < 3.4 && k0.s < a.v + 3) {
                    const at = a.lat + off, s = off > 0 ? -1 : 1;
                    want = Math.abs(at + s * 4) <= half || Math.abs(at + s * 4) < Math.abs(at - s * 4) ? at + s * 4 : at - s * 4;
                }
            }
            const pad = R.pads.find(o => ahead(o.i) >= 0 && ahead(o.i) < 15);          // 앞에 부스터 패드가 있으면 노린다
            if (pad) { if (a.padSeen !== pad) { a.padSeen = pad; a.padGo = Math.random() < L.pad; } if (a.padGo) want = pad.lat + dodge * 0.4; } else a.padSeen = null;
            if (a.seek != null) want = a.seek + dodge * 0.3;            // 아이템전: 상자로 가거나 함정을 피한다
            if (a.plan) want = this.routes[a.plan].lat;                 // 고른 갈림길 입구 쪽으로 붙는다
            if (!a.road) for (const h of this.blocks) {                 // 장애물은 넓은 쪽으로 돌아간다
                const d = ahead(h.i), r = h.size + 2.5;
                if (h.wedge && a.plan && this.routes[a.plan].fly > 0) continue;
                if (d < 13 && Math.abs(want - h.lat) < r) want = h.lat + (h.lat > 0 || (h.lat === 0 && a.lat < 0) ? -r : r);
            }
            const target = Math.max(-half, Math.min(half, want));
            a.latV += ((target - a.lat) * (a.plan ? 2.4 : 1.7) - a.latV) * Math.min(1, dt * 4);
            const lim = Math.max(half, Math.abs(a.lat));                // 밀려난 차는 순간이동하지 않고 스스로 돌아온다
            a.lat = Math.max(-lim, Math.min(lim, a.lat + a.latV * dt));
            const drifting = Math.abs(k) > 0.016 && a.v > 30 && !a.air;
            a.drift = drifting;
            a.slip += ((drifting ? Math.sign(k) * Math.min(0.86, Math.abs(k) * 27.5) : -a.latV / Math.max(20, a.v) * 0.8) - a.slip) * Math.min(1, dt * 5);
            this.place(a, dt);
            if (!a.done && a.s >= this.goal) { a.stop = this.end - 14 - this.list.filter(o => o.done).length * 9; a.done = true; a.time = Math.round((elapsed - (a.s - this.goal) / a.v) * 1000); }
        });
        this.bump();
    }
    /* AI 끼리도 서로 뚫지 못한다 */
    bump() {
        const A = this.list;
        for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
            const a = A[i], b = A[j], p = a.pose, q = b.pose;
            if (Math.abs(a.y - b.y) > 2.4 || a.ghost || b.ghost) continue;
            const t = touch(p.x - q.x, p.z - q.z, p.yaw, q.yaw);
            if (!t) continue;
            const rel = (Math.sin(p.dir) * a.v - Math.sin(q.dir) * b.v) * t.nx + (Math.cos(p.dir) * a.v - Math.cos(q.dir) * b.v) * t.nz, w = b.weight / (a.weight + b.weight), J = Math.max(0, -1.3 * rel);
            this.shove(a, { nx: t.nx, nz: t.nz, j: J * w, pen: t.pen * w });
            this.shove(b, { nx: -t.nx, nz: -t.nz, j: J * (1 - w), pen: t.pen * (1 - w) });
        }
    }
    /* 부딪혔을 때 받은 충격: 옆으로도 앞뒤로도 밀려난다 */
    shove(a, hit) {
        const p = a.pose, side = hit.nx * p.nx + hit.nz * p.nz, along = hit.nx * Math.sin(p.dir) + hit.nz * Math.cos(p.dir);
        const R = this.routes[a.road], f = R.frames[Math.floor(this.at(a))], lim = Math.max(0.6, f.w - 1.8), push = along * hit.pen;
        a.latV += side * Math.min(20, hit.j * 0.7 + 3); a.lat = Math.max(-lim, Math.min(lim, a.lat + side * hit.pen));
        const kick = along * hit.j * 0.8;
        a.v = Math.max(0, a.v + kick + (a.pet && kick < 0 ? a.pet.impact(-kick) : 0));
        if (a.road) a.u = Math.max(0, Math.min(R.total, a.u + push)); else a.s += push;
        this.place(a, 0);
    }
}
