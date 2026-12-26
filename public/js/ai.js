// AI 레이서: 중심선을 따라 달리되 코너 감속 · 실수 · 부스터 · 드리프트 자세를 흉내 낸다
import { CARS } from './cars.js';
import { CHAR_IDS } from './characters.js';
import { wrap } from './physics.js';

export const LEVELS = {
    beginner: { label: '초보', mul: 0.84, corner: 0.5, minF: 0.6, boost: null, mistake: [5, 9], mistakeF: 0.55, catchUp: 1, slow: 0.9, wobble: 5.5, reaction: [0.3, 0.8], coin: 0.6 },
    mid: { label: '중수', mul: 0.95, corner: 0.33, minF: 0.72, boost: [9, 14], mistake: [14, 24], mistakeF: 0.78, catchUp: 1.03, slow: 0.97, wobble: 3.5, reaction: [0.1, 0.35], coin: 1 },
    expert: { label: '고수', mul: 1.03, corner: 0.22, minF: 0.82, boost: [6, 9], mistake: null, mistakeF: 1, catchUp: 1.07, slow: 1, wobble: 2, reaction: [0, 0.12], coin: 1.5 }
};
const NAMES = ['도토리', '번개', '토토', '하늘', '마루', '콩이', '제트', '루나', '바람', '초코'];
const rnd = (a, b) => a + Math.random() * (b - a);
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);

export class AiField {
    constructor(world, level, count, slots) {
        const F = world.frames, n = F.length;
        this.w = world; this.L = LEVELS[level]; this.F = F; this.n = n;
        let len = 0;
        F.forEach((f, i) => { const g = F[(i + 1) % n]; len += Math.hypot(g.x - f.x, g.z - f.z); });
        this.len = len; this.ds = len / n;
        const ang = F.map(f => Math.atan2(f.tx, f.tz));
        this.curv = ang.map((a, i) => wrap(ang[(i + 5) % n] - a) / (5 * this.ds));   // + 왼쪽으로 굽음
        const cars = shuffle(Object.keys(CARS).map(Number)), names = shuffle(NAMES);
        this.list = Array.from({ length: count }, (_, i) => {
            const slot = slots[i], L = this.L;
            return {
                name: names[i], car: cars[i], char: CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)], weight: CARS[cars[i]].weight, top: 0.5 * CARS[cars[i]].top + 32,
                s: -(5 + Math.floor(slot / 2) * 7.5), lat: slot % 2 ? 4.2 : -4.2, latT: 0, latV: 0, v: 0,
                wait: rnd(...L.reaction), tLat: 1, tMis: L.mistake ? rnd(...L.mistake) : 1e9, mis: 0, tBoost: L.boost ? rnd(...L.boost) * 0.7 : 1e9, boost: 0,
                slip: 0, vy: 0, y: 0, air: false, done: false, time: 0, pose: null
            };
        });
        this.list.forEach(a => { this.place(a, 0); a.y = a.pose.gy; });
    }
    k(s, off = 0) { return this.curv[((Math.floor(s / this.ds) + off) % this.n + this.n) % this.n]; }
    place(a, dt) {
        const f = ((a.s / this.ds) % this.n + this.n) % this.n, i = Math.floor(f), t = f - i, A = this.F[i], B = this.F[(i + 1) % this.n];
        const mix = (p, q) => p + (q - p) * t;
        const nx = mix(A.nx, B.nx), nz = mix(A.nz, B.nz), tilt = mix(A.b, B.b), gy = mix(A.y, B.y) + a.lat * tilt + 0.06;
        const heading = Math.atan2(mix(A.tx, B.tx), mix(A.tz, B.tz));
        // 점프대에서 자연스럽게 날아갔다 내려온다
        if (dt > 0) {
            const prev = a.pose.gy, rise = (gy - prev) / dt;
            if (!a.air) { if (rise < -20 && a.v > 20) { a.air = true; a.vy = Math.max(0, a.rise || 0) * 1.1; } else { a.y = gy; a.rise = rise; } }
            if (a.air) { a.vy -= this.w.gravity * dt; a.y += a.vy * dt; if (a.y <= gy) { a.y = gy; a.air = false; a.rise = 0; } }
        }
        a.pose = { x: mix(A.x, B.x) + nx * a.lat, z: mix(A.z, B.z) + nz * a.lat, gy, nx, nz, dir: heading, yaw: heading + a.slip, tilt };
    }
    update(dt, elapsed, playerS) {
        const L = this.L, w = this.w, F = this.F, n = this.n;
        this.list.forEach(a => {
            if (elapsed < a.wait && !a.done) return;
            const k = this.k(a.s), at = ((Math.floor(a.s / this.ds) % n) + n) % n, half = Math.min(F[at].w, F[(at + 5) % n].w) - 4.5;
            let kMax = 0;
            for (let j = 0; j <= 10; j += 2) kMax = Math.max(kMax, Math.abs(this.k(a.s, j)));
            let goal = a.top * L.mul * Math.max(L.minF, 1 - L.corner * kMax * 32 / Math.pow(w.grip, 0.4));
            if (a.done) goal = 18;
            else {
                a.tMis -= dt; a.tBoost -= dt; a.mis -= dt; a.boost -= dt;
                if (a.tMis <= 0) { a.mis = rnd(0.7, 1.2); a.tMis = rnd(...L.mistake); }
                if (a.tBoost <= 0 && kMax < 0.012) { a.boost = 1.5; a.tBoost = rnd(...L.boost); }
                if (a.boost > 0) goal *= 1.34;
                if (a.mis > 0) goal *= L.mistakeF;
                const gap = playerS - a.s;                             // + 면 플레이어가 앞
                if (gap > 80) goal *= L.catchUp; else if (gap < -100) goal *= L.slow;
            }
            a.v += (goal - a.v) * Math.min(1, (goal > a.v ? 1.5 : 3.2) * dt);
            a.s += a.v * dt;
            a.tLat -= dt;
            if (a.tLat <= 0) { a.tLat = rnd(0.8, 1.8); a.latT = rnd(-1, 1) * L.wobble; }
            const inside = -Math.sign(k) * Math.min(half * 0.6, Math.abs(k) * 340);   // 코너 안쪽을 파고든다 (nx 는 오른쪽 방향)
            // 앞차를 피해 옆으로
            const block = this.list.find(o => o !== a && o.s > a.s && o.s - a.s < 9 && Math.abs(o.lat - a.lat) < 3);
            const dodge = block ? (a.lat >= block.lat ? 5 : -5) : 0;
            let want = a.latT + inside + dodge;
            for (const h of w.hazards) {                                // 움직이는 장애물은 넓은 쪽으로 돌아간다
                const d = (h.i - at + n) % n, r = h.size + 2.5;
                if (d < 13 && Math.abs(want - h.lat) < r) want = h.lat + (h.lat > 0 || (h.lat === 0 && a.lat < 0) ? -r : r);
            }
            const target = Math.max(-half, Math.min(half, want));
            a.latV += ((target - a.lat) * 1.4 - a.latV) * Math.min(1, dt * 3);
            a.lat = Math.max(-half, Math.min(half, a.lat + a.latV * dt));
            const drifting = Math.abs(k) > 0.016 && a.v > 30 && !a.air;
            a.drift = drifting;
            a.slip += ((drifting ? Math.sign(k) * Math.min(0.62, Math.abs(k) * 20) : -a.latV / Math.max(20, a.v) * 0.8) - a.slip) * Math.min(1, dt * 5);
            this.place(a, dt);
            if (!a.done && a.s >= 3 * this.len) { a.done = true; a.time = Math.round((elapsed - (a.s - 3 * this.len) / a.v) * 1000); }
        });
    }
    /* 플레이어와 부딪혔을 때 받은 충격 */
    shove(a, hit) {
        const p = a.pose, side = hit.nx * p.nx + hit.nz * p.nz, along = hit.nx * Math.sin(p.dir) + hit.nz * Math.cos(p.dir);
        a.latV += side * Math.min(20, hit.j * 0.7 + 3); a.lat += side * hit.pen;
        a.v = Math.max(0, a.v + along * hit.j * 0.7);
    }
}
