// 레이스 중의 펫 능력 하나. 수치는 pet-abilities.js 에서 읽고, 물리·AI·아이템 엔진이 정해진 순간에 물어본다
// ─────────────────────────────────────────────────────────────
// 레이스마다 참가자 한 명에 하나씩 새로 만들고 끝나면 버리므로, 효과가 다음 판으로 새지 않는다.
// 능력은 늘 원래 능력치에 곱하는 값으로만 돌려주어 겹쳐 쌓이지 않는다. 플레이어와 AI 는 같은 조건·같은 대기시간을 쓴다.
// ─────────────────────────────────────────────────────────────
import { ABILITIES, valuesOf } from './pet-abilities.js';

const HARD = 6;                                          // 이만큼 속도를 잃어야 '세게 부딪힘' 으로 본다
const TIGHT = 0.016;                                     // AI: 이보다 굽은 길이 급커브
const AIR = 0.35;                                        // 이보다 오래 떠 있어야 점프로 친다

/* 능력별 효과. p: PetPower, v: 지금 단계의 수치, m: 이번 순간의 배율 */
const EFFECTS = {
    luck: {
        luck: (p, v, rand) => rand() < v.chance,
        wait: (p, v) => 1 - v.wait
    },
    flame: { boost(p, v) { p.fire(); return 1 + v.boost; } },
    jelly: {
        /* 잃은 속도의 일부를 되돌려 준다. 실드·스타가 켜져 있으면 겹치지 않게 쉰다 */
        impact(p, v, lost) { if (lost < HARD || p.shielded || !p.ready) return 0; p.spend(v.cool); p.fire(); return lost * v.guard; }
    },
    ice: {
        drive(p, v, k, dt, m) {
            if (k.drifting) { m.align = 1 + v.stable; m.scrub = 1 - v.stable; if (!p.was) p.fire(); } else m.slide = 1 / (1 - v.slip);
            p.was = k.drifting;
        },
        ai(p, v, a, dt, bend, m) { if (a.drift) { m.corner = 1 - v.stable * 3; if (!p.was) p.fire(); } p.was = a.drift; },
        endure: (p, v, state) => (state === 'slip' ? 1 - v.slip : 1)
    },
    charge: {
        run(p, v, dist, full) {
            if (p.count >= v.max) return 0;
            p.dist = Math.min(v.every, p.dist + dist);
            if (p.dist < v.every || full) return 0;       // 부스터가 꽉 찼으면 버리지 않고 기다린다
            p.dist = 0; p.count++; p.fire();
            return v.gauge;
        },
        drive(p, v, k, dt) { if (k.s > 5) k.gauge += this.run(p, v, k.s * dt, k.nitro >= 2); },
        ai(p, v, a, dt, bend, m, gap) { a.tBoost -= this.run(p, v, a.v * dt, a.boost > 0) / 100 * gap; }
    },
    agile: {
        drive(p, v, k, dt, m) {
            if (k.drifting) { if (!p.was) p.fire(); if (k.driftTime < 0.5) m.scrub = 1 - v.ease; } else if (!k.air && Math.abs(k.steer) > 0.55 && k.s > 30) { m.grip = 1 + v.grip; m.scrub = 1 - v.grip; }   // 더 꺾이는 만큼 마찰로 잃는 속도는 늘지 않게
            p.was = k.drifting;
        },
        ai(p, v, a, dt, bend, m) { if (bend > TIGHT && a.v > 30) m.corner = 1 - v.grip * 3; if (a.drift && !p.was) p.fire(); p.was = a.drift; }
    },
    wind: {
        drive(p, v, k, dt, m) { p.airT = k.air ? p.airT + dt : 0; if (!k.air && p.T < p.until) { m.acc = 1 + v.acc; m.drag = m.scrub = 1 - v.land; } },
        land(p, v) { if (p.airT < AIR) return 1; p.airT = 0; p.until = p.T + v.time; p.fire(); return 1 - v.land; },
        ai(p, v, a, dt, bend, m) { if (a.air) p.airT += dt; else { if (p.airT >= AIR) this.land(p, v); p.airT = 0; } if (p.T < p.until) m.acc = 1 + v.acc; }
    },
    rock: { block: (p, v, T) => T >= p.readyAt, endure: (p, v) => 1 - v.tough }       // 준비됐으면 공격을 통째로 막고, 쉬는 동안에는 짧게만 느려진다
};

export class PetPower {
    /* id: 펫 번호, item: 아이템전인가, onFire: 눈에 보이는 발동 순간 */
    constructor(id, item, stage, onFire = null) {
        this.id = id; this.a = ABILITIES[id]; this.v = valuesOf(id, item, stage); this.e = this.v ? EFFECTS[this.a.kind] : {}; this.onFire = onFire;
        this.T = 0; this.readyAt = 0; this.uses = 0; this.n = 0; this.shown = -9; this.flash = -9;
        this.was = false; this.dist = 0; this.count = 0; this.airT = 0; this.until = -9; this.shielded = false;
        this.m = { grip: 1, scrub: 1, align: 1, slide: 1, acc: 1, drag: 1, corner: 1 };
    }
    get active() { return !!this.v; }
    get ready() { return this.T >= this.readyAt; }
    spend(sec) { this.readyAt = this.T + sec; }
    /* 발동. 화면 효과는 2.2초에 한 번까지만 보여 준다 (효과 자체는 그대로 걸린다) */
    fire() {
        this.uses++;
        if (this.T - this.shown < 2.2) return;
        this.shown = this.flash = this.T; this.n++;
        if (this.onFire) this.onFire();
    }
    clear() { const m = this.m; m.grip = m.scrub = m.align = m.slide = m.acc = m.drag = m.corner = 1; return m; }
    /* 물리가 매 순간 묻는다 */
    drive(k, dt) { const m = this.clear(); if (this.e.drive) this.e.drive(this, this.v, k, dt, m); return m; }
    ai(a, dt, bend, gap) { const m = this.clear(); if (this.e.ai) this.e.ai(this, this.v, a, dt, bend, m, gap); return m; }
    boost() { return this.e.boost ? this.e.boost(this, this.v) : 1; }
    fast() { return 1 + (this.v && this.v.fast || 0); }                 // 부스터 최고속 배율
    impact(lost) { return this.e.impact ? this.e.impact(this, this.v, lost) : 0; }
    land() { return this.e.land ? this.e.land(this, this.v) : 1; }
    /* 아이템전 심판이 묻는다 */
    luck(rand) { return !!this.e.luck && this.e.luck(this, this.v, rand); }
    wait() { return this.e.wait ? this.e.wait(this, this.v) : 1; }
    endure(state, T) { return this.e.endure ? this.e.endure(this, this.v, state, T) : 1; }
    block(T) { return !!this.e.block && this.e.block(this, this.v, T); }
    /* 심판이 '견뎌 냈다'·'막아 냈다' 고 알린 순간 */
    endured(T) { this.uses++; this.flash = T; }
    blocked(T) { this.endured(T); if (this.v) this.readyAt = T + this.v.cool; }
    end() { this.v = null; this.e = {}; this.clear(); }
}
