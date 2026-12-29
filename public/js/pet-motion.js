// 펫의 몸짓. 동작마다 '얼마나 하고 있는지'(0~1)를 부드럽게 오르내리게 하고 모두 더해서 뼈를 움직이므로, 동작이 바뀔 때 자세가 튀지 않는다
const { sin, cos, PI, max, min, abs, exp } = Math;
const smooth = t => { t = max(0, min(1, t)); return t * t * (3 - 2 * t); };
const SIDES = [[1, 'L'], [-1, 'R']];

/* 한 번 하고 끝나는 몸짓의 길이(초) */
const ONCE = { get: 0.95, hit: 1, hop: 0.7, skill: 0.95, pat: 1.5, wave: 1.5, trick: 1.3, dance: 3 };
/* 종마다 다른 성격. hz: 발 구르는 빠르기, hop: 달릴 때 튀는 높이, breath: 숨 빠르기 */
const KIND = {
    1: { run: leap, hz: [2.1, 3.5], hop: 0.13, breath: 2.6 },
    2: { run: jog, hz: [2, 3.2], hop: 0.08, breath: 2.2, wings: true },
    3: { run: bounce, hz: [1.9, 2.9], hop: 0.34, breath: 2.4 },
    4: { run: waddle, hz: [2.2, 3.4], hop: 0.05, breath: 2.3 },
    5: { run: march, hz: [2, 3], hop: 0.05, breath: 1.8 },
    6: { run: leap, hz: [2.3, 3.8], hop: 0.15, breath: 2.7 },
    7: { run: drift, hz: [1.1, 1.6], hop: 0, breath: 1.6, float: 0.16 },
    8: { run: stomp, hz: [1.6, 2.5], hop: 0.07, breath: 1.3 }
};

/* 뼈마다 회전 3 · 위치 3 · 크기 3 을 모아 두었다가 한꺼번에 적용한다 */
export class PetMotion {
    constructor(pet) {
        const B = pet.userData.bones;
        this.id = pet.userData.id; this.kind = KIND[this.id]; this.B = B;
        this.names = Object.keys(B);
        this.at = {}; this.names.forEach((n, i) => { this.at[n] = i * 9; });
        this.v = new Float32Array(this.names.length * 9);
        this.w = { run: 0, fast: 0, air: 0, boost: 0, cheer: 0, idle: 1 };
        this.once = Object.fromEntries(Object.keys(ONCE).map(n => [n, -1]));
        this.t = this.id * 1.7; this.ph = 0; this.k = 1; this.blink = 1.5 + this.id * 0.3; this.step = 0;
        this.sx = this.vx = this.sz = this.vz = 0;                       // 귀·꼬리처럼 늦게 따라오는 부분의 용수철
        this.lift = 0; this.spin = 0; this.fall = 0;
        this.k = 1;
    }
    /* 한 번짜리 몸짓. 같은 몸짓이 한창이면 끝날 때까지 그대로 둔다 */
    play(name) { if (this.once[name] < 0) this.once[name] = 0; }
    r(b, x, y, z, k = 1) { const i = this.at[b]; if (i === undefined) return; const v = this.v; k *= this.k; v[i] += x * k; v[i + 1] += y * k; v[i + 2] += z * k; }
    p(b, x, y, z, k = 1) { const i = this.at[b]; if (i === undefined) return; const v = this.v; k *= this.k; v[i + 3] += x * k; v[i + 4] += y * k; v[i + 5] += z * k; }
    s(b, x, y, z, k = 1) { const i = this.at[b]; if (i === undefined) return; const v = this.v; k *= this.k; v[i + 6] += (x - 1) * k; v[i + 7] += (y - 1) * k; v[i + 8] += (z - 1) * k; }
    limbs(b, f) { for (const [s, L] of SIDES) f(b + L, b + L + '2', s); }

    /* i: { speed 0~1.3, air, vy, boost, cheer, turn(도는 세기 -1~1), jolt(위아래 흔들림) } */
    update(dt, i) {
        const w = this.w, K = this.kind, id = this.id, go = (n, to, rate) => { w[n] += (to - w[n]) * (1 - exp(-dt * rate)); };
        const run = smooth(i.speed / 0.12) * (i.air ? 0.15 : 1) * (i.cheer ? 0.15 : 1);
        go('air', i.air ? 1 : 0, i.air ? 14 : 11); go('run', run, 9); go('fast', smooth((i.speed - 0.45) / 0.5), 4); go('boost', i.boost ? 1 : 0, i.boost ? 9 : 5); go('cheer', i.cheer ? 1 : 0, 5);
        w.idle = max(0, 1 - max(w.run, w.air));
        this.fall += (max(-1, min(1, i.vy / 16)) - this.fall) * (1 - exp(-dt * 10));
        this.t += dt;
        const hz = K.hz[0] + (K.hz[1] - K.hz[0]) * min(1, i.speed) + w.boost * 0.5, was = this.ph;
        this.ph += dt * hz * (0.35 + 0.65 * w.run);
        this.step = w.run > 0.5 && Math.floor(this.ph) !== Math.floor(was) ? 1 : 0;     // 발이 땅을 박찬 순간
        // 늦게 따라오는 부분: 도는 힘과 위아래 움직임에 끌려간다
        const pull = (x, v, to) => { const a = (to - x) * 150 - v * 11; return v + a * dt; };
        const h = min(dt, 0.033);
        this.vx = pull(this.sx, this.vx, max(-1, min(1, -i.vy * 0.05 + i.speed * 0.35 + w.boost * 0.4))); this.sx += this.vx * h;
        this.vz = pull(this.sz, this.vz, max(-1, min(1, i.turn))); this.sz += this.vz * h;

        this.v.fill(0); this.lift = 0; this.spin = 0;
        const a = this.t, br = sin(a * K.breath);
        this.k = 1;
        this.calm(a, br, w);
        this.k = w.run * (1 - w.boost * 0.75); if (this.k > 0.002) K.run(this, this.ph * PI * 2, w.fast, K);
        this.k = w.boost * (1 - w.air * 0.4); if (this.k > 0.002) BOOST[id](this, a);
        this.k = w.air; if (this.k > 0.002) this.jump(a);
        this.k = w.cheer; if (this.k > 0.002) this.cheer(a);
        this.k = 1;
        this.oneshots(dt, i);
        this.trail(a, w, K);
        this.face(dt, w);
        // 도는 쪽으로 몸을 기울인다
        this.r('body', 0, -this.sz * 0.12, this.sz * 0.24 * (0.3 + w.run));
        this.r('head', 0, this.sz * -0.22 + (i.glance || 0) * (1 - w.boost) * (1 - w.cheer), 0);
        this.apply();
    }

    /* 숨쉬기와 두리번거리기: 언제나 조금씩 */
    calm(a, br, w) {
        const q = 0.35 + 0.65 * w.idle, id = this.id, look = sin(a * 0.7 + id) * sin(a * 0.31);
        this.s('chest', 1 + br * 0.018 * q, 1 + br * 0.026 * q, 1 + br * 0.022 * q);
        this.r('head', br * 0.02 * q, look * 0.34 * q, sin(a * 0.9 + 1) * 0.05 * q);
        this.limbs('arm', (u, d, s) => { this.r(u, 0, 0, s * (br * 0.06 + (id === 4 ? max(0, sin(a * 5.2)) * max(0, sin(a * 0.9)) * 0.6 : 0)) * q); this.r(d, 0, 0, s * br * 0.05 * q); });
        if (id === 3) { const j = sin(a * 2.4) * q; this.s('body', 1 + j * 0.035, 1 - j * 0.045, 1 + j * 0.035); this.r('tip', 0, 0, sin(a * 1.7) * 0.18 * q); this.r('tip2', 0, 0, sin(a * 1.7 - 0.8) * 0.3 * q); }
        else if (id === 5) { this.r('head', 0, 0, smooth(sin(a * 0.8) * 3 - 1.6) * 0.2 * q); this.r('tip', 0, 0, sin(a * 3) * 0.06); }
        else if (id === 7) { this.r('tip', 0, sin(a * 1.3) * 0.6, 0); this.p('tip', 0, sin(a * 2.1) * 0.014, 0); }
        else if (id === 8) { this.r('chest', 0, look * 0.12 * q, 0); this.r('tip', sin(a * 1.4) * 0.05, 0, sin(a * 1.9) * 0.12); }
        else if (id === 2) this.limbs('wing', (u, d, s) => { this.r(u, 0, s * (0.35 + sin(a * 2.2) * 0.16) * q, 0); this.r(d, 0, s * (0.4 + sin(a * 2.2 - 0.7) * 0.14) * q, 0); });
        if (id === 7) this.r('orbit', 0, (a * 0.8) % (PI * 2), 0);
    }
    /* 공중: 오를 때 몸을 펴고 내려올 때 팔다리를 벌린다 */
    jump(a) {
        const f = this.fall, id = this.id, up = max(0, f), dn = max(0, -f);
        if (id === 3) { this.s('body', 1 - 0.14 * abs(f), 1 + 0.26 * abs(f), 1 - 0.14 * abs(f)); this.r('tip', -0.5 * f, 0, 0); return; }
        this.r('body', -0.3 * up + 0.28 * dn + 0.08, 0, 0); this.r('head', -0.12 * up - 0.24 * dn, 0, 0);
        const raise = id === 4 ? 1.5 : id === 8 ? 1.15 : 1.25, flap = id === 4 ? sin(a * 26) * 0.35 : id === 7 ? 0 : sin(a * 13) * 0.08;
        this.limbs('arm', (u, d, s) => { this.r(u, -0.35 * up, 0, s * (raise * (0.65 + 0.35 * dn) + flap)); this.r(d, -0.2, 0, s * 0.3); });
        this.limbs('leg', (u, d, s) => { this.r(u, 0.55 * up - 0.75 * dn + s * 0.22, 0, s * 0.16); this.r(d, 0.5 * up + 0.35 * dn, 0, 0); });
        if (id === 2) this.limbs('wing', (u, d, s) => { const b = sin(a * 22); this.r(u, 0, s * -0.15, s * b * 0.55); this.r(d, 0, 0, s * sin(a * 22 - 0.9) * 0.6); });
    }
    /* 완주: 두 팔을 들고 깡충깡충, 가끔 한 바퀴 돈다 */
    cheer(a) {
        const c = a * (this.id === 8 ? 1.15 : 1.65), u = c % 1, h = sin(u * PI), n = Math.floor(c) % 4, id = this.id, sq = max(0, 1 - h * 3);
        this.lift += h * (id === 8 ? 0.2 : 0.36) * this.k;
        if (n === 3) this.spin += smooth(u) * PI * 2 * (this.k > 0.9 ? 1 : 0);
        this.s('body', 1 + sq * 0.07, 1 - sq * 0.1, 1 + sq * 0.07);
        if (id === 3) { this.s('body', 1 - h * 0.1, 1 + h * 0.2, 1 - h * 0.1); return; }
        this.r('head', -0.16, sin(c * PI) * 0.12, sin(c * PI * 2) * 0.12);
        this.limbs('arm', (m, d, s) => { this.r(m, -0.25, 0, s * (id === 4 ? 1.7 : 2) + sin(a * 12) * 0.22); this.r(d, 0, 0, s * 0.35); });
        this.limbs('leg', (m, d, s) => { this.r(m, -0.25 * h, 0, s * 0.3 * h); this.r(d, 0.45 * h, 0, 0); });
        if (id === 2) this.limbs('wing', (m, d, s) => { this.r(m, 0, 0, s * sin(a * 20) * 0.5); this.r(d, 0, 0, s * sin(a * 20 - 0.9) * 0.5); });
    }
    /* 아이템 획득(폴짝 돌기) · 피격(휘청) · 가볍게 뛰기 */
    oneshots(dt, i) {
        for (const n in this.once) if (this.once[n] >= 0) { this.once[n] += dt / ONCE[n]; if (this.once[n] >= 1) this.once[n] = -1; }
        const { get, hit, hop } = this.once, id = this.id;
        if (get >= 0) {
            const e = sin(get * PI), k = smooth(get * 4) * smooth((1 - get) * 4);
            this.lift += e * 0.42; this.spin += smooth((get - 0.08) / 0.8) * PI * 2;
            this.limbs('arm', (u, d, s) => this.r(u, -0.4, 0, s * 1.7, k)); this.limbs('leg', (u, d, s) => { this.r(u, -0.5 * s, 0, s * 0.2, k); this.r(d, 0.6, 0, 0, k); });
            this.r('head', -0.2, 0, 0, k);
            if (id === 3) this.s('body', 0.9, 1.16, 0.9, k);
        }
        if (hop >= 0) { const e = sin(hop * PI); this.lift += e * 0.3; this.limbs('arm', (u, d, s) => this.r(u, 0, 0, s * 0.9, e)); this.limbs('leg', (u, d) => { this.r(u, -0.4, 0, 0, e); this.r(d, 0.6, 0, 0, e); }); }
        if (hit >= 0) {
            const e = smooth(hit * 9) * (1 - smooth((hit - 0.35) / 0.65)), z = sin(hit * 34) * e;
            this.lift += sin(min(1, hit * 2.4) * PI) * 0.2;
            this.r('body', -0.55 * e, 0, z * 0.3); this.r('head', 0.3 * e, z * 0.35, -z * 0.3);
            this.limbs('arm', (u, d, s) => this.r(u, -0.6, 0, s * 1.2, e)); this.limbs('leg', (u, d, s) => this.r(u, -0.8 + 0.3 * s, 0, 0, e));
            this.s('body', 1 + 0.12 * e, 1 - 0.14 * e, 1 + 0.12 * e);
        }
        const { skill, pat, wave, trick, dance } = this.once, a = this.t;
        if (skill >= 0) SKILL[id](this, smooth(skill * 5) * smooth((1 - skill) * 3), skill, a);
        if (pat >= 0) {                                                  // 쓰다듬기: 눈을 감고 고개를 비빈다
            const e = smooth(pat * 5) * smooth((1 - pat) * 4), w = sin(a * 7);
            this.r('head', 0.14, w * 0.1, w * 0.2, e); this.r('body', 0, 0, w * 0.06, e); this.s('body', 1.04, 0.95 + w * 0.02, 1.04, e);
            this.limbs('arm', (u, d, s) => this.r(u, -0.3, 0, s * 0.35, e)); if (id !== 1) for (const [, L] of SIDES) this.s('eye' + L, 1, 0.12, 1, e);
        }
        if (wave >= 0) {                                                 // 인사: 한 손을 흔든다
            const e = smooth(wave * 5) * smooth((1 - wave) * 5), w = sin(a * 15);
            this.r('armL', -0.2, 0, 2.2 + w * 0.3, e); this.r('armL2', 0, 0, 0.3 + w * 0.3, e); this.r('head', -0.06, 0.1, -0.2, e); this.r('body', 0, 0, -0.08, e); this.r('tip', 0, 0, w * 0.4, e);
            if (id === 3) this.r('body', 0, 0, w * 0.16, e);
        }
        if (trick >= 0) {                                                // 재주: 높이 뛰어 두 바퀴 돈다
            const e = sin(trick * PI), k = smooth(trick * 5) * smooth((1 - trick) * 5);
            this.lift += e * 0.55; this.spin += smooth((trick - 0.1) / 0.8) * PI * 4;
            this.limbs('arm', (u, d, s) => this.r(u, -0.3, 0, s * 1.9, k)); this.limbs('leg', (u, d, s) => { this.r(u, -0.7, 0, s * 0.35, k); this.r(d, 0.9, 0, 0, k); }); this.s('body', 0.95, 1.06, 0.95, k);
        }
        if (dance >= 0) {                                                // 춤: 좌우로 통통
            const e = smooth(dance * 8) * smooth((1 - dance) * 6), b = a * 7.5, w = sin(b);
            this.lift += abs(w) * 0.13 * e; this.spin += smooth((dance - 0.72) / 0.2) * PI * 2;
            this.r('body', 0, w * 0.35, w * 0.16, e); this.r('head', 0, -w * 0.25, -w * 0.22, e); this.limbs('arm', (u, d, s) => { this.r(u, -0.3, 0, s * (1.2 + w * s * 0.8), e); this.r(d, 0, 0, s * 0.4, e); }); this.limbs('leg', (u, d, s) => this.r(u, -max(0, w * s) * 0.7, 0, 0, e));
        }
    }
    /* 귀·꼬리·안테나·새싹·방울이 관성으로 끌려간다 */
    trail(a, w, K) {
        const o = this.once, joy = max(w.cheer, o.pat >= 0 || o.wave >= 0 || o.dance >= 0 ? 0.7 : 0, o.skill >= 0 && this.id === 6 ? sin(o.skill * PI) : 0);
        const x = this.sx, z = this.sz, wag = sin(a * (joy > 0 && !w.cheer ? 11 : 3 + w.cheer * 9)) * (0.16 + 0.3 * joy), id = this.id;
        this.limbs('ear', (u, d, s) => this.r(u, -x * 0.42, 0, -z * 0.16 + s * (0.05 - x * 0.12) + max(0, sin(a * 1.3 + s) - 0.93) * 3 * s));
        if (id === 1) { [1, 2, 3].forEach(n => this.r('tail' + n, x * 0.16, (wag + z * 0.35) * n * 0.55, sin(a * 3 - n * 0.9) * 0.06)); }
        else if (id === 2) [1, 2, 3].forEach(n => this.r('tail' + n, x * 0.1 - 0.02 * n, (wag * 0.8 + z * 0.4) * (0.5 + n * 0.25), 0));
        else if (id === 6) [1, 2, 3, 4].forEach(n => this.r('tail' + n, x * 0.2 + sin(a * 2.2 - n * 0.7) * 0.05, (wag * 0.7 + z * 0.3) * (n === 1 ? 1 : 0.4) + w.run * 0.12, 0));
        else if (id === 4) this.r('tail1', 0, wag * 1.6, 0);
        if (id === 3) { this.r('tip', -x * 0.55, 0, z * 0.5); this.r('tip2', -x * 0.7, 0, z * 0.6); this.r('head', -x * 0.12, 0, z * 0.12); }
        else if (id !== 7) { this.r('tip', -x * 0.3, 0, z * 0.35); this.r('tip2', -x * 0.35, 0, z * 0.4); }
        this.r('bell', x * -0.5 + this.vx * 0.05, 0, z * 0.6 + this.vz * 0.04);
        if (K.float) this.lift += K.float + sin(a * 2.2) * 0.045;
    }
    /* 깜빡임과 입 */
    face(dt, w) {
        const hit = this.once.hit >= 0 ? sin(min(1, this.once.hit * 1.3) * PI) : 0, happy = max(w.cheer, ...['get', 'wave', 'trick', 'dance'].map(n => (this.once[n] >= 0 ? sin(this.once[n] * PI) : 0)), this.id === 1 && this.once.skill >= 0 ? sin(this.once.skill * PI) : 0);
        this.blink -= dt;
        let shut = 0;
        if (this.blink < 0.14) { shut = sin(max(0, this.blink) / 0.14 * PI); if (this.blink <= 0) this.blink = 1.8 + ((this.t * 7.3) % 1) * 2.8; }
        const e = 1 - max(shut * 0.92, hit * 0.75) - w.boost * 0.12;
        if (this.id !== 1) for (const [, L] of SIDES) this.s('eye' + L, 1 + happy * 0.08, e + happy * 0.08, 1);
        const m = this.id === 1 ? 0.72 + 0.4 * max(w.run * 0.4, w.boost, happy) + (hit ? -0.3 * hit : 0) : 1 + happy * 0.25 - hit * 0.3;
        this.s('mouth', 0.5 + m * 0.5, m, 1);
    }
    apply() {
        const v = this.v;
        for (let n = 0, i = 0; n < this.names.length; n++, i += 9) {
            const b = this.B[this.names[n]], o = b.userData.rest;
            b.rotation.set(v[i], v[i + 1], v[i + 2]);
            b.position.set(o.x + v[i + 3], o.y + v[i + 4], o.z + v[i + 5]);
            b.scale.set(1 + v[i + 6], max(0.05, 1 + v[i + 7]), 1 + v[i + 8]);
        }
        this.B.body.position.y += this.lift;
        this.B.body.rotation.y += this.spin;
        if (this.B.orbit) this.B.orbit.position.y += this.lift;
    }
}

/* ───────── 달리는 모습 (q: 0~1 빠를수록 큰 동작) ───────── */
/* 고양이·여우: 몸을 앞으로 뻗어 폴짝폴짝 */
function leap(m, p, q, K) {
    const s = sin(p), c = cos(p), up = max(0, s), lean = 0.34 + q * 0.42;
    m.lift += up * K.hop * (0.7 + q * 0.6) * m.k;
    m.r('body', lean - s * 0.05 + c * 0.13, 0, 0); m.r('chest', -c * 0.16, 0, 0); m.r('head', -lean * 0.86 - c * 0.06, 0, 0);
    m.limbs('arm', (u, d, k) => { const a = sin(p + k * 0.35 + 0.5); m.r(u, -lean * 0.75 - a * (0.6 + q * 0.4), 0, k * 0.1); m.r(d, -0.3 - a * 0.3, 0, 0); });
    m.limbs('leg', (u, d, k) => { const a = sin(p + k * 0.4 + 2.6); m.r(u, -lean * 0.45 - a * (0.65 + q * 0.4), 0, 0); m.r(d, 0.35 + 0.5 * max(0, -cos(p + k * 0.4 + 2.6)), 0, 0); });
    m.s('body', 1 - up * 0.03, 1 - up * 0.02, 1 + up * 0.07);
}
/* 드래곤: 두 발로 다다다 + 날갯짓 */
function jog(m, p, q, K) {
    const s = sin(p), lean = 0.2 + q * 0.22;
    m.lift += abs(s) * K.hop * m.k;
    m.r('body', lean, s * 0.12, s * 0.05); m.r('head', -lean * 0.8, -s * 0.1, -s * 0.05);
    m.limbs('arm', (u, d, k) => { m.r(u, k * s * 0.7 - 0.3, 0, k * 0.15); m.r(d, -0.5, 0, 0); });
    m.limbs('leg', (u, d, k) => { m.r(u, -k * s * (0.75 + q * 0.3) - lean, 0, 0); m.r(d, 0.3 + max(0, k * cos(p)) * 0.7, 0, 0); });
    m.limbs('wing', (u, d, k) => { m.r(u, 0, k * 0.1, k * s * 0.32); m.r(d, 0, k * 0.15, k * sin(p - 0.8) * 0.35); });
}
/* 슬라임: 눌렸다 튀어 오르기 */
function bounce(m, p, q, K) {
    const u = (p / (PI * 2)) % 1, h = sin(u * PI), hit = exp(-((min(u, 1 - u) / 0.11) ** 2)), v = cos(u * PI) * (1 - hit);
    m.lift += h * K.hop * (0.6 + q * 0.4) * m.k;
    const y = 1 - hit * 0.3 + abs(v) * 0.16;
    m.s('body', 1 / Math.sqrt(y), y, 1 / Math.sqrt(y)); m.r('body', v * -0.12 + 0.1 + q * 0.08, 0, 0);
    m.r('tip', v * 0.45, 0, 0); m.r('tip2', v * 0.6, 0, 0);
}
/* 펭귄: 뒤뚱뒤뚱, 빨라지면 배로 미끄러진다 */
function waddle(m, p, q, K) {
    const s = sin(p), g = 1 - smooth(q * 1.5 - 0.3), f = 1 - g, k0 = m.k;
    m.k = k0 * g;
    m.lift += abs(s) * K.hop * m.k; m.r('body', 0.1, s * 0.2, s * 0.2); m.r('head', 0, -s * 0.15, -s * 0.14);
    m.limbs('arm', (u, d, k) => m.r(u, 0, 0, k * (0.55 + 0.2 * cos(p * 2)))); m.limbs('leg', (u, d, k) => { m.r(u, -k * s * 0.7, 0, 0); m.r(d, max(0, k * cos(p)) * 0.4, 0, 0); });
    m.k = k0 * f;
    m.p('body', 0, 0.075, 0); m.r('body', 1.32 + sin(p * 0.5) * 0.03, 0, sin(p * 0.5) * 0.09); m.r('head', -1.02, 0, sin(p * 0.5) * -0.08); m.r('chest', -0.1, 0, 0);
    m.limbs('arm', (u, d, k) => { m.r(u, 0.45, 0, k * (0.75 + sin(p) * 0.18)); m.r(d, 0.2, 0, k * 0.15); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.5 + k * sin(p) * 0.2, 0, 0); m.r(d, 0.9, 0, 0); });
    m.k = k0;
}
/* 로봇: 각 잡힌 달리기, 빨라지면 등 제트로 떠서 간다 */
function march(m, p, q, K) {
    const s = sin(p), f = smooth(q * 1.4 - 0.35), g = 1 - f, k0 = m.k;
    m.k = k0 * g;
    m.lift += abs(s) * K.hop * m.k; m.r('body', 0.16, s * 0.1, 0); m.r('head', -0.12, -s * 0.1, 0);
    m.limbs('arm', (u, d, k) => { m.r(u, k * s * 0.85, 0, 0); m.r(d, -0.9, 0, 0); }); m.limbs('leg', (u, d, k) => { m.r(u, -k * s * 0.85 - 0.1, 0, 0); m.r(d, 0.25 + max(0, k * cos(p)) * 0.8, 0, 0); });
    m.k = k0 * f;
    m.lift += (0.17 + sin(p * 0.5) * 0.03) * m.k; m.r('body', 0.55, 0, 0); m.r('head', -0.42, 0, 0);
    m.limbs('arm', (u, d, k) => { m.r(u, 0.55, 0, k * 0.25); m.r(d, 0.15, 0, 0); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.35 + k * sin(p * 0.5) * 0.12, 0, k * 0.06); m.r(d, 0.45, 0, 0); });
    m.k = k0;
}
/* 구름: 앞으로 기울어 둥실둥실, 팔다리는 뒤로 흐른다 */
function drift(m, p, q) {
    const s = sin(p);
    m.lift += (0.05 + s * 0.06) * m.k; m.r('body', 0.35 + q * 0.4, 0, s * 0.08); m.r('head', -0.28 - q * 0.3, 0, -s * 0.07); m.s('head', 1 + s * 0.025, 1 - s * 0.03, 1 + s * 0.025);
    m.limbs('arm', (u, d, k) => { m.r(u, 0.5 + q * 0.3, 0, k * (0.3 + s * 0.25)); m.r(d, 0.2, 0, k * s * 0.2); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.3 + k * s * 0.22, 0, 0); m.r(d, 0.35 + k * cos(p) * 0.2, 0, 0); });
}
/* 골렘: 쿵쿵 */
function stomp(m, p, q, K) {
    const s = sin(p), lean = 0.16 + q * 0.16;
    m.lift += Math.pow(abs(s), 0.7) * K.hop * m.k;
    m.r('body', lean, s * 0.2, s * 0.09); m.r('chest', 0, s * 0.12, 0); m.r('head', -lean * 0.7, -s * 0.28, -s * 0.06);
    m.limbs('arm', (u, d, k) => { m.r(u, k * s * 0.95, 0, k * 0.12); m.r(d, -0.35 - max(0, -k * s) * 0.5, 0, 0); }); m.limbs('leg', (u, d, k) => { m.r(u, -k * s * 0.8 - lean, 0, 0); m.r(d, 0.2 + max(0, k * cos(p)) * 0.65, 0, 0); });
}

/* ───────── 능력 발동 (e: 세기 0~1, u: 진행 0~1) ───────── */
const SKILL = {
    1(m, e, u) { m.lift += sin(u * PI) * 0.32; m.limbs('arm', (a, d, k) => { m.r(a, -0.7, 0, k * 1.9, e); m.r(d, -0.4, 0, 0, e); }); m.limbs('leg', (a, d, k) => { m.r(a, -0.4, 0, k * 0.25, e); m.r(d, 0.6, 0, 0, e); }); m.r('head', -0.22, 0, sin(u * 18) * 0.14, e); },
    2(m, e, u, t) { m.lift += e * 0.16; m.limbs('wing', (a, d, k) => { m.r(a, 0, k * -0.45, k * (0.35 + sin(t * 18) * 0.25), e); m.r(d, 0, k * -0.3, k * 0.25, e); m.s(a, 1.45, 1.45, 1.45, e); }); m.limbs('arm', (a, d, k) => m.r(a, 0.4, 0, k * 0.7, e)); m.r('head', -0.2, 0, 0, e); },
    3(m, e, u) { const q = Math.exp(-u * 3.2) * Math.cos(u * 21), y = 1 - q * 0.5; m.s('body', 1 / Math.sqrt(y), y, 1 / Math.sqrt(y), smooth(u * 14)); m.r('tip', q * 0.7, 0, 0); },
    4(m, e, u, t) { m.limbs('arm', (a, d, k) => { m.r(a, -0.1, 0, k * (1.55 + sin(t * 9) * 0.1), e); m.r(d, 0, 0, k * 0.2, e); }); m.r('head', -0.16, 0, 0, e); m.s('chest', 1.05, 1.03, 1.07, e); },
    5(m, e, u, t) { m.limbs('arm', (a, d, k) => { m.r(a, -0.5, 0, k * 1.15, e); m.r(d, -1.1, 0, 0, e); }); m.r('head', -0.12, 0, sin(t * 60) * 0.03, e); m.s('body', 1 + sin(t * 45) * 0.015, 1.05, 1, e); for (const [, L] of SIDES) m.s('eye' + L, 1.22, 1.22, 1, e); m.r('tip', sin(t * 50) * 0.25, 0, 0, e); },
    6(m, e, u, t) { [1, 2, 3, 4].forEach(n => m.r('tail' + n, -0.12, sin(t * 13 - n * 0.7) * 0.5, 0, e)); m.r('body', 0.1, 0, sin(u * PI * 2) * 0.24, e); m.r('head', 0, 0, -sin(u * PI * 2) * 0.18, e); },
    7(m, e, u) { m.lift += sin(u * PI) * 0.2; m.spin += smooth(u) * PI * 2; m.limbs('arm', (a, d, k) => m.r(a, 0, 0, k * 1.35, e)); m.s('head', 1.06, 1.03, 1.06, e); m.s('tip', 1.35, 1.35, 1.35, e); },
    8(m, e, u, t) { m.limbs('arm', (a, d, k) => { m.r(a, -1.15, -k * 0.5, k * 0.12, e); m.r(d, -0.9, 0, 0, e); }); m.limbs('leg', (a, d, k) => m.r(a, 0, 0, k * 0.24, e)); m.r('body', 0.1, 0, sin(t * 48) * 0.02, e); m.r('head', 0.14, 0, 0, e); m.s('chest', 1.1, 0.97, 1.1, e); }
};

/* ───────── 부스터 반응 ───────── */
const zoom = (m, a, lean, lift) => { m.lift += (lift + sin(a * 9) * 0.02) * m.k; m.r('body', lean, 0, sin(a * 7) * 0.05); m.r('head', -lean * 0.86, 0, 0); };
const BOOST = {
    1(m, a) { zoom(m, a, 1.12, 0.2); m.limbs('arm', (u, d, k) => { m.r(u, -1.75 + sin(a * 22 + k) * 0.1, 0, k * 0.15); m.r(d, -0.2, 0, 0); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.45 + sin(a * 24 + k * 1.5) * 0.3, 0, 0); m.r(d, 0.3, 0, 0); }); },
    2(m, a) { zoom(m, a, 0.95, 0.42); const b = sin(a * 16); m.limbs('wing', (u, d, k) => { m.r(u, 0, k * -0.35, k * (0.2 + b * 0.5)); m.r(d, 0, k * -0.2, k * sin(a * 16 - 0.9) * 0.55); m.s(u, 1.25, 1.25, 1.25); }); m.limbs('arm', (u, d, k) => m.r(u, 0.8, 0, k * 0.2)); m.limbs('leg', (u, d) => { m.r(u, 0.5, 0, 0); m.r(d, 0.5, 0, 0); }); },
    3(m, a) { const j = sin(a * 24) * 0.04; m.lift += 0.1 * m.k; m.s('body', 0.86 + j, 0.84 - j, 1.3); m.r('body', 0.1, 0, 0); m.r('tip', -1, 0, sin(a * 20) * 0.1); m.r('tip2', -0.6, 0, sin(a * 20 - 1) * 0.2); },
    4(m, a) { m.p('body', 0, 0.1, 0); m.r('body', 1.36, 0, sin(a * 11) * 0.12); m.r('head', -1.08, 0, 0); m.limbs('arm', (u, d, k) => { m.r(u, 0.75, 0, k * (0.35 + sin(a * 30) * 0.12)); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.6 + k * sin(a * 26) * 0.35, 0, 0); m.r(d, 0.8, 0, 0); }); },
    5(m, a) { zoom(m, a, 1.2, 0.34); m.limbs('arm', (u, d, k) => { m.r(u, k > 0 ? -2.3 : 0.7, 0, k * 0.1); m.r(d, 0.05, 0, 0); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.2, 0, k * 0.05); m.r(d, 0.2, 0, 0); }); },
    6(m, a) { zoom(m, a, 1.12, 0.22); m.limbs('arm', (u, d, k) => { m.r(u, -1.7 + sin(a * 20 + k * 2) * 0.12, 0, k * 0.1); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.5 + sin(a * 22 + k * 1.5) * 0.25, 0, 0); m.r(d, 0.3, 0, 0); }); [2, 3, 4].forEach(n => m.r('tail' + n, sin(a * 14 - n) * 0.13, sin(a * 11 - n) * 0.12, 0)); },
    7(m, a) { zoom(m, a, 0.98, 0.14); m.s('head', 0.92, 0.94, 1.16); m.s('tip', 1.25, 1.25, 1.25); m.limbs('arm', (u, d, k) => m.r(u, 1, 0, k * (0.5 + sin(a * 13) * 0.15))); m.limbs('leg', (u, d, k) => { m.r(u, 0.4 + sin(a * 15 + k) * 0.15, 0, 0); m.r(d, 0.4, 0, 0); }); },
    8(m, a) { m.lift += 0.1 * m.k; m.r('body', 0.72, 0, sin(a * 12) * 0.06); m.r('head', -0.5, 0, 0); m.limbs('arm', (u, d, k) => { m.r(u, -1.9 + sin(a * 18 + k * 1.6) * 0.14, 0, k * 0.1); m.r(d, -0.2, 0, 0); }); m.limbs('leg', (u, d, k) => { m.r(u, 0.1 + sin(a * 24 + k * 1.57) * 0.7, 0, 0); m.r(d, 0.45, 0, 0); }); }
};
