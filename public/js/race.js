// 레이스 한 판: 카운트다운 → 주행 → 완주. 화면(HUD)과 입력을 물리에 연결한다
import * as THREE from 'three';
import { createWorld, disposeTree, ParticleSystem, makeNameLabel } from './world.js';
import { MAPS, trackShape } from './maps.js';
import { CARS, buildCar, carStats, paintColor } from './cars.js';
import { createKart, stepKart, slipOf, wrap, collide, separate, startBoost, respawn, KMH } from './physics.js';
import { AiField, LEVELS } from './ai.js';
import { ProField } from './pro-ai.js';
import { readInput, clearInput, isMobile } from './input.js';
import { SFX } from './audio.js';
import { ItemMode } from './item-race.js';
import { PetField } from './pet-follow.js';
import { RACERS } from './item-data.js';
import { CarLod } from './car-lod.js';
import { PetPower } from './pet-power.js';
import { AI_STAGE, aiPet, baseSpeed, showValue } from './pet-abilities.js';
import { unpackPet } from './pet-data.js';

const LAUNCH = 0.7;          // 출발 전 이 시간(초) 안에 가속을 누르면 스타트 부스터
const $ = id => document.getElementById(id);
export const fmt = ms => {
    if (ms == null || !isFinite(ms)) return '--:--.---';
    const t = Math.max(0, Math.floor(ms));
    return `${String(Math.floor(t / 60000)).padStart(2, '0')}:${String(Math.floor(t / 1000) % 60).padStart(2, '0')}.${String(t % 1000).padStart(3, '0')}`;
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* 뒷바퀴가 남기는 타이어 자국 */
class SkidMarks {
    constructor(scene, max = 700) {
        this.max = max; this.i = 0; this.prev = [null, null];
        this.pos = new Float32Array(max * 18);
        const g = this.geo = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0b0d14, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }));
        m.frustumCulled = false;
        scene.add(m);
    }
    add(wheel, x, y, z, dir) {
        const w = 0.2, c = Math.cos(dir) * w, s = Math.sin(dir) * w, p = this.prev[wheel];
        const cur = [x - c, y, z + s, x + c, y, z - s];
        if (p) {
            if (Math.hypot(x - (p[0] + p[3]) / 2, z - (p[2] + p[5]) / 2) < 0.55) return;
            this.pos.set([p[0], p[1], p[2], p[3], p[4], p[5], cur[0], cur[1], cur[2], p[3], p[4], p[5], cur[3], cur[4], cur[5], cur[0], cur[1], cur[2]], this.i * 18);
            this.i = (this.i + 1) % this.max;
            this.geo.attributes.position.needsUpdate = true;
        }
        this.prev[wheel] = cur;
    }
    lift() { this.prev = [null, null]; }
}

export class Race {
    /* opt: {mode:'solo'|'ai'|'multi', item: 아이템전인가, bots: 온라인 AI 명단, renderer, map, level, room, me:{id,name,car,char,paint,ups}, best, onFinish, toast} */
    constructor(opt) {
        Object.assign(this, opt);
        this.cfg = MAPS[opt.map];
        this.laps = this.cfg.laps;
        this.scene = new THREE.Scene();
        this.world = createWorld(opt.map, this.scene);
        this.camera = new THREE.PerspectiveCamera(62, 1, 0.5, 2600);
        const uniforms = { uScale: { value: 500 } };
        this.uniforms = uniforms;
        this.smoke = new ParticleSystem(260, false, uniforms);
        this.spark = new ParticleSystem(320, true, uniforms);
        this.scene.add(this.smoke.points, this.spark.points);
        this.skid = new SkidMarks(this.scene);

        let slot = 0;
        if (this.mode === 'multi') slot = Math.max(0, this.room.order.indexOf(this.me.id));
        if (this.mode === 'ai') slot = 4;
        const fair = this.mode === 'multi';                          // 멀티는 업그레이드 없이 공정하게
        this.kart = createKart(carStats(this.me.car, fair ? {} : this.me.ups, this.me.char), this.world.spawn(slot));
        this.car = buildCar(this.me.car, paintColor(this.me.car, this.me.paint), this.me.char);
        this.scene.add(this.car);

        /* 펫: 모습은 카트 상태를 읽어 따라다니기만 하고(pet-follow), 능력은 power 가 따로 맡는다(pet-power).
           온라인에서는 카트 업그레이드처럼 능력도 모두 1단계로 맞춘다 */
        this.power = this.powerOf(this.me.id, this.me.pet, fair ? 1 : this.me.petStage);
        this.kart.pet = this.power;
        const quick = 1 + (this.power ? baseSpeed(this.power.id, fair ? 1 : this.me.petStage) : 0);
        this.kart.c.top *= quick; this.kart.c.boostTop *= quick * (this.power ? this.power.fast() : 1);
        this.pets = new PetField(this);
        this.pets.add(this.me.id, this.me.pet, h => { const k = this.kart; h.x = k.x; h.y = k.y; h.z = k.z; h.yaw = k.yaw; h.dir = k.dir; h.s = k.s; h.air = !!k.air; h.vy = k.vy || 0; h.boost = k.boostT > 0; h.left = k.boostT; h.done = this.state === 'finished'; }, true);

        this.ai = null;
        const Field = LEVELS[this.level] && LEVELS[this.level].pro ? ProField : AiField;         // 프로는 주행을 따로 계산한다
        if (this.mode === 'ai') {
            this.ai = this.item ? new Field(this.world, this.level, RACERS - 1, [0, 1, 2, 3, 5, 6, 7]) : new Field(this.world, this.level, 5, [0, 1, 2, 3, 5]);
        } else if (this.item) {                                        // 온라인 아이템전: 사람 뒤의 빈자리를 AI 가 채운다
            const cast = this.bots || [];
            this.ai = new Field(this.world, this.level, cast.length, cast.map((_, i) => RACERS - cast.length + i), cast);
        }
        if (this.ai) {
            this.ai.list.forEach(a => { a.mesh = this.addRival(a.car, CARS[a.car].color, a.name, a.char); });
            this.ai.list.forEach((a, i) => {
                a.id = 'a' + i;
                const pet = aiPet(a.name, this.item, this.level);
                a.pet = this.powerOf(a.id, pet, fair ? 1 : AI_STAGE[this.level]);
                if (a.pet) a.top *= 1 + baseSpeed(a.pet.id, fair ? 1 : AI_STAGE[this.level]);
                this.pets.add(a.id, pet, h => { const p = a.pose; h.x = p.x; h.y = a.y; h.z = p.z; h.yaw = p.yaw; h.dir = p.dir; h.s = a.v; h.air = a.air; h.vy = a.vy; h.boost = a.boost > 0; h.left = a.boost; h.done = a.done; }, false, true);
            });
        }
        this.remotes = new Map();

        this.state = 'countdown';
        this.elapsed = 0; this.count = 3.6; this.lastLabel = ''; this.paused = false;
        this.lap = 1; this.next = this.world.start + 1; this.mid = false; this.ready = false; this.sPrev = null;
        this.finishTime = null; this.wrong = 0; this.lapStart = 0; this.bestLap = null;
        this.camYaw = this.kart.yaw; this.shake = 0; this.fxT = 0; this.syncT = 0; this.hudT = 0;
        if (this.mode === 'multi') { this.raceNo = this.room.meta.race; this.startsAt = this.room.meta.startsAt; this.syncRemotes(true); }
        this.items = this.item ? new ItemMode(this) : null;
        this.snapCamera();
        this.buildMinimap();
        clearInput();
        $('hud-map').textContent = this.cfg.name;
        $('hud-lap').previousElementSibling.textContent = this.world.open ? '진행' : '랩';
        $('hud-best').textContent = fmt(this.best);
        $('count').className = 'show';
        $('hud-board').classList.toggle('hide', this.mode === 'solo');
        SFX.startBgm(this.map);
        this.pose(0.016, readInput());
        this.drawHud(true);
    }

    powerOf(id, packed, stage) { const p = unpackPet(packed); return p ? new PetPower(p.id, this.item, stage, () => this.pets.react(id, 'skill')) : null; }
    addRival(carId, color, name, char) {
        const m = buildCar(carId, color, char);
        m.userData.lod = new CarLod(m, [carId, color, char].join());
        const l = makeNameLabel(name);
        l.position.y = 3.6;
        m.add(l);
        this.scene.add(m);
        return m;
    }

    /* ───────── 매 프레임 ───────── */
    tick(dt, now) {
        if (this.paused) return;
        const k = this.kart;
        let inp = readInput();
        if (this.state === 'countdown') {
            this.count = this.mode === 'multi' ? (this.startsAt - this.now()) / 1000 : this.count - dt;
            this.showCount();
            if (this.count <= 0) {
                this.state = 'racing';
                $('count').className = '';
                // 스타트 부스터: 출발 직전에 가속을 누르면 튀어 나간다
                this.showLaunch(false);
                if (inp.launch && this.launchAt <= LAUNCH) { startBoost(k, 1); this.toast('스타트 부스터!'); SFX.boost(); }
            } else {
                if (!inp.launch) this.launchAt = undefined; else if (this.launchAt === undefined) this.launchAt = this.count;   // 누른 순간의 남은 시간
                this.showLaunch(true);
                inp = { steer: inp.steer, idle: true };
            }
        }
        if (this.state !== 'countdown') {
            this.elapsed = this.mode === 'multi' ? Math.max(0, (this.now() - this.startsAt) / 1000) : this.elapsed + dt;
            if (this.power) this.power.T = this.elapsed;
            if (this.state === 'finished') inp = this.autopilot();
            if (this.items) { this.items.before(dt); this.items.drive(dt); }
            else if (this.ai) this.ai.update(dt, this.elapsed, this.playerS(), k);
            const bx = k.x, bz = k.z;
            stepKart(k, inp, dt, this.world, (e, v) => this.event(e, v));
            this.hitOthers();
            if (this.state === 'racing') { this.checkPads(now); this.progress(dt, bx, bz); }
            if (this.items) this.items.after(dt);
        }
        this.rivals(dt);
        if (this.mode === 'multi') { this.syncRemotes(); this.send(dt); }
        this.pose(dt, inp);
        if (this.items) this.items.draw(dt, this.camera);
        this.effects(dt);
        this.moveCamera(dt, inp);
        const shadows = this.renderer.shadowMap.enabled, ghosts = this.items && this.items.view.ghosts;
        if (this.ai) this.ai.list.forEach(a => a.mesh.userData.lod.update(this.camera, shadows, ghosts && ghosts.has(a.id)));
        this.remotes.forEach((r, id) => r.mesh.userData.lod.update(this.camera, shadows, ghosts && ghosts.has(id)));
        this.pets.update(dt, this.camera);
        this.world.update(now, dt, this.camera, k);
        const race = this.state === 'racing';
        SFX.engineUpdate(this.state === 'countdown' ? (this.launchAt !== undefined ? 0.7 : 0.15) : Math.min(1.7, Math.abs(k.s) / k.c.top), k.boostT > 0, true);
        SFX.driftUpdate(race && !k.air ? Math.max(k.drifting ? 0.35 : 0, Math.min(1, (Math.abs(slipOf(k)) - 0.15) * 1.6)) * (Math.abs(k.s) > 10 ? 1 : 0) : 0);
        this.drawHud();
    }

    showCount() {
        const label = this.count > 3 ? '준비' : this.count > 0 ? String(Math.ceil(this.count)) : 'GO!';
        if (label === this.lastLabel) return;
        this.lastLabel = label;
        const el = $('count');
        el.innerHTML = `<b>${label}</b>`;
        if (label === 'GO!') { SFX.beep('go'); } else if (label !== '준비') SFX.beep(1);
        if (label === 'GO!') { el.className = 'show'; setTimeout(() => { if (!this.dead) el.className = ''; }, 700); }
    }

    /* 스타트 부스터 안내: 눈금이 초록 칸에 들어오면 누른다 */
    showLaunch(on) {
        const el = $('launch'), at = this.launchAt, open = this.count <= LAUNCH;
        const st = !on ? 'hide' : at === undefined ? (open ? 'go' : 'wait') : at > LAUNCH ? 'early' : 'ok';
        if (on) el.querySelector('i').style.left = `${Math.max(0, Math.min(1, 1 - this.count / 3)) * 100}%`;
        if (st === this.launchSt) return;
        this.launchSt = st;
        el.className = on ? 'l-' + st : 'hide';
        el.querySelector('b').textContent = { wait: '스타트 부스터', go: '지금!', early: '너무 빨라요! 뗐다가 다시', ok: '좋아요!', hide: '' }[st];
        document.querySelector('.tbtn.boost').classList.toggle('cue', st === 'go');
        if (st === 'go') SFX.check(3);
    }

    event(e, v) {
        const k = this.kart;
        if (e === 'wall') { if (v > 14) this.pets.react(this.me.id, 'hit'); SFX.hit(); this.shake = Math.min(1, v / 40); this.burst(k.x, k.y + 0.8, k.z, [1, 0.8, 0.35], 10, 0.28); }
        else if (e === 'bump') { SFX.hit(); this.shake = 0.35; this.burst(k.x, k.y + 0.8, k.z, [1, 1, 0.7], 6, 0.2); }
        else if (e === 'boost') { SFX.boost(); this.shake = 0.3; }
        else if (e === 'charge') { this.pets.react(this.me.id, 'get'); SFX.charge(); this.toast('부스터 충전 완료!'); }
        else if (e === 'jump') SFX.jump();
        else if (e === 'land') { SFX.land(v / 60); this.shake = Math.min(0.6, v / 60); for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28; this.smoke.emit(k.x + Math.cos(a), k.y + 0.3, k.z + Math.sin(a), Math.cos(a) * 0.18, 0.06, Math.sin(a) * 0.18, 30, 2.2, 0.85, 0.82, 0.78, 0.45, 2, 0); } }
        else if (e === 'respawn') { this.snapCamera(); this.skid.lift(); }
        else if (e === 'back') this.skid.lift();
    }

    autopilot() {
        const k = this.kart, q = k.q, W = this.world, left = W.open && q ? (W.frames.length - 1 - q.i) * 5.2 - 8 : 1e9, top = Math.max(0, Math.min(23, left * 0.5));   // 끝이 있는 코스는 끝에서 멈춘다
        const f = q ? q.R.frames[q.i] : this.world.frames[0];
        const inward = q ? wrap(Math.atan2(q.cx - k.x, q.cz - k.z) - k.yaw) : 0;
        const to = wrap(Math.atan2(f.tx, f.tz) - k.yaw) + (q && q.excess > -6 ? Math.sign(inward) * 0.4 : 0);
        return { steer: Math.max(-1, Math.min(1, to * 2.5)), gas: k.s < top - 1, brake: k.s > top + 18 || (top < 8 && k.s > 3) };
    }

    hitOthers() {
        const k = this.kart, ev = (e, v) => this.event(e, v);
        const body = (x, y, z, yaw, dir, v, weight, rel) => ({ x, y, z, yaw, vx: Math.sin(dir) * v, vz: Math.cos(dir) * v, weight, rel });
        const mine = this.items ? this.items.engine.authority : true;        // 온라인에서 심판이 아니면 AI 도 내가 밀 수 없다
        if (this.ai) this.ai.list.forEach(a => {
            if (this.items && this.items.passes(a.id)) { a.rel = null; return; }
            const at = rel => { const p = a.pose; return body(p.x, a.y, p.z, p.yaw, p.dir, a.v, a.weight, rel); };
            const h = collide(k, at(a.rel), ev, mine ? undefined : 1);
            if (h && mine) { this.ai.shove(a, h); separate(k, at()); }
            a.rel = Math.abs(k.y - a.y) > 2.4 ? null : { x: k.x - a.pose.x, z: k.z - a.pose.z };
        });
        // 온라인 상대는 여기서 밀 수 없으므로 겹친 만큼 내가 모두 비켜난다 (상대 화면에서는 상대가 비켜난다)
        this.remotes.forEach((r, id) => {
            const p = r.p;
            if (!p || r.left || r.gone) return;
            if (this.items && this.items.passes(id)) { r.rel = null; return; }
            collide(k, body(p.x, p.y, p.z, p.w, p.d, p.s, (CARS[r.car] || CARS[1]).weight, r.rel), ev, 1);
            r.rel = Math.abs(k.y - p.y) > 2.4 ? null : { x: k.x - p.x, z: k.z - p.z };
        });
    }

    checkPads(now) {
        const k = this.kart;
        if (k.air) return;
        for (const p of this.world.pads) {
            if (Math.abs(k.y - p.y) < 3 && (k.x - p.x) ** 2 + (k.z - p.z) ** 2 < 25 && now - p.last > 1200) {
                p.last = now;
                startBoost(k, 1.1);
                k.s = Math.max(k.s, Math.min(k.c.boostTop, k.s + 14));
                SFX.pad();
                this.burst(p.x, k.y + 0.5, p.z, [1, 0.85, 0.2], 18, 0.35);
            }
        }
    }

    /* R 키: 지금 있는 곳에서 코스 기준으로 조금 뒤로 옮겨, 원래 가야 할 방향을 보고 다시 출발한다 */
    turnBack() {
        if (this.state !== 'racing' || this.paused) return;
        const k = this.kart, W = this.world, from = !k.q || k.q.off || k.air ? k.safe : k;      // 떨어지는 중이면 마지막으로 달리던 곳 기준
        const q = W.query(from.x, from.z, from.y), main = W.roads[0], n = main.n;
        let R = q.R, i = q.i - 3;
        if (R !== main && i < 0) { i += R.a; R = main; }                                          // 갈림길 입구면 본도로로
        const at = () => R.frames[R === main && main.closed ? (i + n * 2) % n : Math.max(0, i)];
        for (let j = 0; j < 8 && W.query(at().x, at().z, at().y).y - at().y > 0.6; j++) i--;     // 점프대 위는 피한다
        const f = at();
        k.safe = { x: f.x, y: f.y + 0.06, z: f.z, angle: Math.atan2(f.tx, f.tz) };
        this.wrong = 0;
        $('wrong').classList.add('hide');
        respawn(k, (e, v) => this.event(e, v));
        this.toast('원래 방향으로 다시 출발!');
    }

    /* 진행도·역주행·랩 */
    progress(dt, bx, bz) {
        const k = this.kart, W = this.world, F = W.frames, n = F.length, q = k.q;
        if (q && !q.off) {
            const pr = ((Math.round(q.R.frames[q.i].map) % n) + n) % n;
            // 점프로 여러 칸을 건너뛰어 내려앉아도 거기서부터 이어서 센다
            if ((pr - this.next + n) % n < n * 0.35) {
                this.next = (pr + 1) % n;
                if (pr > n * 0.4 && pr < n * 0.8) this.mid = true;
                if (this.mid && pr >= (W.open ? W.finish : n) - 60) this.ready = true;
                const g = W.gates[this.gate || 0];                        // 체크포인트 관문
                if (g !== undefined && pr >= g && pr < g + n * 0.36) { this.gate = (this.gate || 0) + 1; SFX.check(this.gate); }
            }
            const f = F[pr];
            const back = Math.sin(k.dir) * f.tx + Math.cos(k.dir) * f.tz < -0.35 && k.s > 8;
            this.wrong = back ? this.wrong + dt : 0;
            $('wrong').classList.toggle('hide', this.wrong < 0.8);
        }
        const f0 = F[W.finish], along                                     // 결승선 (순환 코스는 출발선과 같은 자리)
             = (x, z) => (x - f0.x) * f0.tx + (z - f0.z) * f0.tz;
        const a = along(bx, bz), b = along(k.x, k.z), lat = Math.abs((k.x - f0.x) * f0.nx + (k.z - f0.z) * f0.nz);
        if (!this.ready || !(a < 0 && b >= 0) || lat > this.world.width + 4 || Math.abs(k.y - f0.y) > 8) return;
        const t = (this.elapsed - dt * (b / ((b - a) || 1))) * 1000;      // 프레임 사이 통과 시각을 보간
        this.ready = this.mid = false;
        this.gate = 0;
        if (!W.open) this.next = 1;
        const lapTime = t - this.lapStart;
        this.lapStart = t;
        this.bestLap = this.bestLap === null ? lapTime : Math.min(this.bestLap, lapTime);
        this.lap++;
        if (this.lap > this.laps) this.finish(Math.round(t));
        else if (this.lap === this.laps) { SFX.finalLap(); this.toast(`마지막 바퀴! (${fmt(lapTime)})`); }
        else { SFX.lap(); this.toast(`${this.lap - 1}바퀴 ${fmt(lapTime)}`); }
    }
    finish(t) {
        this.state = 'finished';
        this.finishTime = t;
        if (this.power) this.power.end();                            // 완주하면 능력도 끝난다
        $('wrong').classList.add('hide');
        SFX.finish();
        if (this.mode === 'multi') this.room.finish(this.raceNo, t);
        this.onFinish(t);
    }
    playerS() {
        return this.prog() * (this.ai ? this.ai.len : 1);
    }
    /* 달린 양(바퀴 단위). 출발선 뒤에 있는 첫 순간은 0. 끝이 있는 코스는 출발선 0 → 결승선 1 */
    prog() {
        const W = this.world, span = W.open ? W.finish - W.start : W.frames.length;
        if (this.state === 'finished') return this.laps;
        return this.lap - 1 + Math.max(0, Math.min(1, (this.next - 1 - W.start) / span));
    }

    /* 순위표 (가장 앞선 순) */
    standings() {
        const list = [{ id: this.me.id, name: this.me.name, me: true, time: this.finishTime, prog: this.prog() }];
        if (this.ai) this.ai.list.forEach(a => list.push({ id: a.id, name: a.name, time: a.done ? a.time : null, prog: Math.max(0, a.s / this.ai.len) }));
        this.remotes.forEach((r, id) => list.push({ id, name: r.name, time: r.done ? r.time : null, prog: r.p ? r.p.g : 0, left: r.left }));
        return list.sort((a, b) => (a.time != null && b.time != null ? a.time - b.time : a.time != null ? -1 : b.time != null ? 1 : b.prog - a.prog));
    }

    /* ───────── 다른 차들 ───────── */
    rivals(dt) {
        if (this.ai) this.ai.list.forEach(a => {
            const p = a.pose;
            if (a.padHit) { a.padHit = false; this.burst(p.x, a.y + 0.5, p.z, [1, 0.85, 0.2], 12, 0.35); }
            a.mesh.position.set(p.x, a.y, p.z);
            a.mesh.rotation.y = p.yaw;
            a.mesh.rotation.z += ((a.air ? 0 : -Math.atan(p.tilt)) - a.mesh.rotation.z) * Math.min(1, dt * 9);
            a.mesh.rotation.x += ((a.air ? -a.vy : -(a.rise || 0)) / Math.max(20, a.v) * 0.8 - a.mesh.rotation.x) * Math.min(1, dt * 9);
            a.mesh.userData.animate(dt, { speed: a.v, steer: a.drift ? -Math.sign(a.slip) * 0.3 : a.slip * 0.8, roll: a.slip * (a.mesh.userData.bank ? -0.3 : 0.12), pitch: 0, brake: a.mis > 0, boost: a.boost > 0, air: a.air, drift: a.drift });
            if (a.drift && !a.mesh.userData.hover && Math.random() < dt * 30) this.tireSmoke(p.x, a.y, p.z, p.yaw, 0.25);
        });
        const t = this.now() - 130;                                  // 살짝 과거를 그려 끊김을 없앤다
        this.remotes.forEach(r => {
            const B = r.buf;
            while (B.length > 2 && B[1].t <= t) B.shift();
            if (!B.length) return;
            const a = B[0], b = B[1];
            let p;
            if (b && t >= a.t) {
                const u = Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)), m = (q, w) => q + (w - q) * u;
                p = { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), w: a.w + wrap(b.w - a.w) * u, d: a.d + wrap(b.d - a.d) * u, s: m(a.s, b.s), g: b.g, f: b.f, pa: b.pa, pu: b.pu };
            } else {                                                 // 새 정보가 늦으면 잠깐만 앞으로 예측
                const e = Math.max(0, Math.min(0.35, (t - a.t) / 1000));
                p = { ...a, x: a.x + Math.sin(a.d) * a.s * e, z: a.z + Math.cos(a.d) * a.s * e };
            }
            r.p = p;
            r.gone = !!r.done && t - B[B.length - 1].t > 2000;         // 완주하고 결과 화면으로 나간 차는 길에서 치운다
            r.mesh.visible = !r.gone;
            r.mesh.position.set(p.x, p.y, p.z);
            r.mesh.rotation.y = p.w;
            const slip = wrap(p.w - p.d);
            r.mesh.userData.animate(dt, { speed: p.s, steer: -slip * 0.6, roll: slip * (r.mesh.userData.bank ? -0.3 : 0.12), pitch: 0, brake: !!(p.f & 4), boost: p.f & 2, air: !!(p.f & 8), drift: !!(p.f & 1) });
            if (p.f & 1 && !r.mesh.userData.hover && Math.random() < dt * 30) this.tireSmoke(p.x, p.y, p.z, p.w, 0.25);
        });
    }
    syncRemotes() {
        const { players, state, order } = this.room;
        Object.entries(players).forEach(([id, pl]) => {
            if (id === this.me.id) return;
            let r = this.remotes.get(id);
            if (!r) {
                if (this.state === 'finished' && pl.race !== this.raceNo) return;
                const sp = this.world.spawn(Math.max(0, order.indexOf(id)));
                r = { power: this.powerOf(id, pl.pet, 1), pc: 0, name: pl.name, car: pl.car, buf: [], last: 0, p: { x: sp.x, y: sp.y, z: sp.z, w: sp.angle, d: sp.angle, s: 0, g: 0, f: 0 }, mesh: this.addRival(pl.car, paintColor(CARS[pl.car] ? pl.car : 1, pl.paint), pl.name, pl.char) };
                r.mesh.position.set(sp.x, sp.y, sp.z); r.mesh.rotation.y = sp.angle;
                this.remotes.set(id, r);
                this.pets.add(id, pl.pet, h => { const p = r.p; h.show = !!p && !r.gone; if (!p) return; h.x = p.x; h.y = p.y; h.z = p.z; h.yaw = p.w; h.dir = p.d; h.s = p.s; h.boost = !!(p.f & 2); h.done = !!r.done; h.th = p.pa === undefined ? null : p.pa; h.up = p.pu || 0; });
            }
            if (pl.race === this.raceNo && pl.time) { r.done = true; r.time = pl.time; }
            const s = state[id];
            if (s && s.n === this.raceNo && s.t > r.last) { r.last = s.t; if (s.pc > r.pc) { r.pc = s.pc; this.pets.react(id, 'skill'); } r.buf.push(s); if (r.buf.length > 12) r.buf.shift(); }
        });
        this.remotes.forEach((r, id) => { if (!players[id] && !r.left) { r.left = true; this.pets.remove(id); this.scene.remove(r.mesh); if (!r.done) { r.p = null; this.remotes.delete(id); } } });
    }
    send(dt) {
        this.syncT -= dt;
        if (this.syncT > 0) return;
        this.syncT = 0.08;
        const k = this.kart, r = (v, n = 100) => Math.round(v * n) / n;
        const pack = {
            n: this.raceNo, t: Math.round(this.now()), x: r(k.x), y: r(k.y), z: r(k.z), w: r(wrap(k.yaw), 1000), d: r(wrap(k.dir), 1000), s: r(k.s, 10),
            g: r(this.prog(), 1000), f: (k.drifting ? 1 : 0) | (k.boostT > 0 ? 2 : 0) | (this.braking ? 4 : 0) | (k.air ? 8 : 0)
        };
        const lane = this.pets.lane(this.me.id);                     // 내 펫이 카트의 어느 쪽에 얼마나 떠 있는지
        if (lane) { pack.pa = lane[0]; pack.pu = lane[1]; if (this.power) pack.pc = this.power.n; }      // pc: 능력이 눈에 보이게 발동한 횟수
        if (this.items) this.room.patch({ ...pack, ...this.items.net.out() }); else this.room.sync(pack);
    }

    /* ───────── 그리기 ───────── */
    pose(dt, inp) {
        const k = this.kart, u = this.car.userData, slip = slipOf(k), c = Math.max(-1, Math.min(1, k.ay / 80));
        this.car.position.set(k.x, k.y, k.z);
        this.car.rotation.y = k.yaw;
        const climb = k.air ? -Math.atan2(k.vy, Math.max(25, Math.abs(k.s))) * 0.7 : -Math.atan2(k.rise, Math.max(14, Math.abs(k.s)));
        this.car.rotation.x += (climb - this.car.rotation.x) * Math.min(1, dt * (k.air ? 4 : 14));
        // 뱅크 도로에서는 차체도 노면을 따라 기운다
        const f = k.q && !k.q.off && !k.air ? k.q.R.frames[k.q.i] : null;
        const tilt = f ? -Math.atan(f.b) * (Math.sin(k.yaw) * f.tx + Math.cos(k.yaw) * f.tz) : 0;
        this.car.rotation.z += (tilt - this.car.rotation.z) * Math.min(1, dt * 9);
        this.braking = !!inp.brake && k.s > 1;
        u.animate(dt, {
            speed: k.s, locked: k.drifting,
            steer: (k.steer || 0) * 0.42 - slip * 0.7 * k.slide,      // 드리프트 중엔 앞바퀴가 진행 방향으로 카운터 스티어
            roll: u.bike ? -k.steer * Math.min(1, Math.abs(k.s) / 40) * 0.42 - slip * 0.3 : c * 0.085 + slip * 0.05,   // 원심력에 바깥으로 쏠림
            pitch: Math.max(-0.05, Math.min(0.06, -k.ax * 0.0006)),   // 가속하면 앞이 들리고 브레이크면 숙는다
            brake: this.braking, boost: k.boostT > 0 ? 'nitro' : false, air: k.air, drift: k.drifting
        });
        const sh = u.shadow, h = Math.max(0, k.y - k.groundY);
        sh.position.y = (0.05 - h) / u.scale; sh.material.opacity = 0.55 * Math.max(0.2, 1 - h / 14);
    }
    wheelAt(side) {
        const k = this.kart, [x, z] = this.car.userData.rear[side], s = Math.sin(k.yaw), c = Math.cos(k.yaw);
        return [k.x + x * c + z * s, k.z - x * s + z * c];
    }
    tireSmoke(x, y, z, yaw, a) {
        const bx = x - Math.sin(yaw) * 1.6 + (Math.random() - 0.5) * 2, bz = z - Math.cos(yaw) * 1.6 + (Math.random() - 0.5) * 2;
        const wet = this.cfg.wet || this.cfg.weather === 'snow';
        this.smoke.emit(bx, y + 0.3, bz, (Math.random() - 0.5) * 0.08, 0.05, (Math.random() - 0.5) * 0.08, 34, 1.7, wet ? 0.8 : 0.93, wet ? 0.9 : 0.93, 0.97, a, 2.2, 0);
    }
    effects(dt) {
        const k = this.kart, f = dt * 60;
        this.fxT += f;
        const slip = Math.abs(slipOf(k)), sliding = !k.air && Math.abs(k.s) > 12 && (k.drifting || slip > 0.22);
        const hover = this.car.userData.hover;                      // 떠 있는 탈것은 바퀴 자국과 연기가 없다
        if (sliding && !hover) [0, 1].forEach(i => { const [x, z] = this.wheelAt(i); this.skid.add(i, x, k.y + 0.03, z, k.dir); }); else this.skid.lift();
        while (this.fxT >= 1.5) {
            this.fxT -= 1.5;
            if (sliding) {
                const g = k.gauge, col = k.nitro >= 2 ? [1, 1, 1] : g > 66 ? [0.95, 0.35, 1] : g > 33 ? [1, 0.62, 0.15] : [0.35, 0.75, 1];
                [0, 1].forEach(i => {
                    const [x, z] = this.wheelAt(i);
                    if (!hover) this.smoke.emit(x, k.y + 0.3, z, -Math.sin(k.dir) * 0.06 + (Math.random() - 0.5) * 0.07, 0.04, -Math.cos(k.dir) * 0.06 + (Math.random() - 0.5) * 0.07, 32, 1.4, 0.9, 0.9, 0.93, (0.16 + slip * 0.16) * (k.boostT > 0 ? 0.5 : 1), 2.2, 0);
                    if (k.drifting) this.spark.emit(x, k.y + 0.2, z, -Math.sin(k.dir) * 0.1 + (Math.random() - 0.5) * 0.28, 0.08 + Math.random() * 0.16, -Math.cos(k.dir) * 0.1 + (Math.random() - 0.5) * 0.28, 15 + Math.random() * 9, 0.5, ...col, 1, -0.4, 0.02);
                });
            }
            if (k.boostT > 0) this.car.userData.flameAt.forEach(([x, , z]) => {
                const s = Math.sin(k.yaw), c = Math.cos(k.yaw);
                this.spark.emit(k.x + x * c + z * s, k.y + 0.6, k.z - x * s + z * c, -s * 0.3, 0.02, -c * 0.3, 10, 0.7, ...(this.car.userData.trail || [0.35, 0.6, 1]), 0.45, -0.5, 0);
            });
        }
        this.smoke.update(f); this.spark.update(f);
    }
    burst(x, y, z, [r, g, b], n, v) {
        for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = v * (0.4 + Math.random()); this.spark.emit(x, y, z, Math.cos(a) * s, Math.random() * v, Math.sin(a) * s, 18 + Math.random() * 12, 0.7, r, g, b, 1, -0.5, 0.03); }
    }

    camGoal() {
        // 카메라는 차체가 아니라 '실제로 가는 방향' 쪽을 따라가서, 드리프트 때 차의 옆모습이 보인다
        const k = this.kart;
        return k.dir + slipOf(k) * 0.42;
    }
    snapCamera() { this.camYaw = this.camGoal(); this.camY = this.kart.y; this.moveCamera(0, {}); }
    moveCamera(dt, inp) {
        const k = this.kart, e = r => 1 - Math.exp(-dt * r);
        this.camYaw += wrap(this.camGoal() - this.camYaw) * (dt ? e(6.5) : 1);
        this.camY += (k.y - this.camY) * (dt ? e(k.air ? 5 : 12) : 1);
        let yaw = this.camYaw + (inp.back ? Math.PI : 0), dist = 11.4 + Math.min(2.2, Math.abs(k.s) * 0.018), high = 5.1;
        if (this.state === 'finished') { this.orbit = (this.orbit || 0) + dt * 0.45; yaw += this.orbit; dist = 13; high = 4.2; }
        this.shake *= Math.exp(-dt * 6);
        const sh = () => (Math.random() - 0.5) * this.shake * 0.7, s = Math.sin(yaw), c = Math.cos(yaw);
        this.camera.position.set(k.x - s * dist + sh(), this.camY + high + sh(), k.z - c * dist + sh());
        this.camera.lookAt(k.x + s * 6, this.camY + 1.6, k.z + c * 6);
        const fov = 60 + Math.min(1, Math.max(0, k.s) / 70) * 6 + (k.boostT > 0 ? 13 : 0);
        this.camera.fov += (fov - this.camera.fov) * (dt ? e(5) : 1);
    }
    resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.uniforms.uScale.value = h * devicePixelRatio / (2 * Math.tan(this.camera.fov * Math.PI / 360)); }

    buildMinimap() {
        const cv = $('minimap'), S = 150, d = Math.min(2, devicePixelRatio || 1);
        cv.width = cv.height = S * d;
        const base = document.createElement('canvas');
        base.width = base.height = S * d;
        const g = base.getContext('2d', { willReadFrequently: true });
        this.mm = drawTrack(g, trackShape(this.map), S * d, S * d, 14 * d, '#e8ecff', 5.4 * d);
        const cuts = trackShape(this.map).forks.length;
        $('mm-key').innerHTML = cuts ? `<i></i>지름길 ${cuts}곳` : '';
        this.mmBase = base; this.mmD = d;
    }
    /* 펫 능력 표시: 아이콘, 이름, 지금 상태 */
    petChip(force) {
        const P = this.power, el = $('pet-chip');
        if (force) {
            el.classList.toggle('hide', !P);
            if (!P) return;
            el.querySelector('i').className = 'fa-solid ' + P.a.icon; el.querySelector('b').textContent = P.a.name; el.style.setProperty('--c', P.a.color);
            this.chipText = null;
        }
        if (!P || (P.v === null && this.state === 'finished')) return;
        const wait = Math.max(0, P.readyAt - this.elapsed), v = P.v;
        const text = !v ? '속도 +' + showValue(baseSpeed(P.id, this.mode === 'multi' ? 1 : this.me.petStage), '%') : v.gold && !this.item ? '금화 +' + showValue(v.gold, '%') : wait > 0 ? Math.ceil(wait) + '초 뒤 준비' : v.max ? `${P.count} / ${v.max}번` : '준비됨';
        if (text !== this.chipText) { this.chipText = text; el.querySelector('small').textContent = text; }
        el.classList.toggle('rest', !v || wait > 0 || (!!v.max && P.count >= v.max));
        el.classList.toggle('go', this.elapsed - P.flash < 1.1);
    }
    drawHud(force) {
        const k = this.kart;
        if (++this.hudT % 2 && !force) return;
        this.petChip(force);
        $('hud-time').textContent = fmt((this.finishTime ?? this.elapsed * 1000));
        const open = this.world.open, pct = g => Math.min(100, Math.floor(g * 100)) + '%';
        $('hud-lap').textContent = open ? pct(this.prog()) : `${Math.min(this.lap, this.laps)}/${this.laps}`;
        const kmh = Math.round(Math.abs(k.s) * KMH);
        $('hud-speed').textContent = kmh;
        $('dial').style.setProperty('--v', Math.min(1, kmh / 240));
        $('gauge').style.width = k.gauge + '%';
        $('charge').textContent = k.nitro >= 2 ? 'MAX' : 'DRIFT';
        $('nitro').dataset.n = k.nitro;
        $('hud').classList.toggle('boost', k.boostT > 0);
        $('hud').classList.toggle('drift', k.drifting);
        document.querySelector('[data-touch=boost]').classList.toggle('ready', k.nitro > 0);
        const c = $('minimap').getContext('2d', { willReadFrequently: true }), m = this.mm, d = this.mmD;
        c.clearRect(0, 0, 999, 999);
        c.drawImage(this.mmBase, 0, 0);
        const dot = (x, z, col, r) => { const [a, b] = m(x, z); c.beginPath(); c.arc(a, b, r * d, 0, 7); c.fillStyle = col; c.fill(); c.lineWidth = 1.5 * d; c.strokeStyle = '#120a2c'; c.stroke(); };
        if (this.ai) this.ai.list.forEach(a => dot(a.pose.x, a.pose.z, '#ff8a3c', 3.2));
        this.remotes.forEach(r => r.p && dot(r.p.x, r.p.z, '#34d3ff', 3.2));
        dot(k.x, k.z, '#ffd83d', 4.6);
        if (this.mode !== 'solo' && (force || this.hudT % 20 === 0)) {
            const st = this.standings(), me = st.findIndex(p => p.me) + 1;
            $('hud-rank').innerHTML = `${me}<small>/${st.length}</small>`;
            $('hud-list').innerHTML = st.map((p, i) => `<li class="${p.me ? 'me' : ''}"><i>${i + 1}</i><span>${esc(p.name)}</span>${this.items ? this.items.hud.move(p.id, i + 1, performance.now() / 1000) : ''}<em>${p.time != null ? '완주' : open ? pct(p.prog) : Math.min(this.laps, Math.floor(p.prog) + 1) + '랩'}</em></li>`).join('');
        }
    }

    dispose() {
        this.dead = true;
        if (this.items) this.items.dispose();
        SFX.stopBgm(); SFX.engineStop(); SFX.driftStop();
        $('count').className = '';
        this.showLaunch(false);
        $('wrong').classList.add('hide');
        $('hud').classList.remove('boost', 'drift');
        this.pets.dispose();
        disposeTree(this.scene);
    }
}

/* 트랙 모양 그리기 (미니맵·맵 카드 공용). 높은 도로일수록 나중에 그려 겹친 층이 보이고, 지름길은 노란 점선.
   월드 좌표 → 캔버스 좌표 함수를 돌려준다 */
export const CUT_COLOR = '#ffd21f';
export function drawTrack(g, shape, w, h, pad, color, width) {
    const pts = shape.main, all = pts.concat(...shape.forks.map(f => f.pts)), n = pts.length;
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    all.forEach(p => { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); });
    const s = Math.min((w - pad * 2) / (b - a), (h - pad * 2) / (d - c)), ox = (w - (b - a) * s) / 2, oz = (h - (d - c) * s) / 2;
    const to = (x, z) => [w - (ox + (x - a) * s), h - (oz + (z - c) * s)];
    const loop = !shape.open, path = (P, closed) => { g.beginPath(); P.forEach((p, i) => { const q = to(p[0], p[1]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); if (closed) g.closePath(); };
    const stroke = (col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.stroke(); };
    g.save();
    g.lineJoin = g.lineCap = 'round';
    path(pts, loop); stroke('rgba(12,6,34,.65)', width * 1.9); stroke(color, width);
    // 입체 교차: 위층 구간만 테두리를 다시 둘러 위로 지나가는 것처럼 보이게
    for (let i = 0; i < n; i += 2) {
        const p = pts[i];
        if (!pts.some((q, j) => Math.min(Math.abs(j - i), loop ? n - Math.abs(j - i) : 1e9) > 12 && p[2] - q[2] > 7 && Math.hypot(q[0] - p[0], q[1] - p[1]) < 14)) continue;
        const seg = [-3, -2, -1, 0, 1, 2, 3].map(k => pts[loop ? (i + k + n) % n : Math.max(0, Math.min(n - 1, i + k))]);
        g.lineCap = 'butt'; path(seg); stroke('rgba(12,6,34,.8)', width * 1.9); g.lineCap = 'round'; path(seg); stroke(color, width);
    }
    shape.forks.forEach(f => {
        path(f.pts); stroke('rgba(12,6,34,.75)', width * 1.25);
        g.setLineDash([width * 0.9, width * 0.95]); path(f.pts); stroke(CUT_COLOR, width * 0.62); g.setLineDash([]);
    });
    // 출발선은 빨간 점, 따로 있는 결승선은 체크무늬 네모
    const mark = i => to(pts[i][0], pts[i][1]), q = mark(shape.start);
    g.beginPath(); g.arc(q[0], q[1], width * 0.95, 0, 7); g.fillStyle = '#ff4d6d'; g.fill();
    if (shape.open) { const e = mark(shape.finish), c = width * 0.62; [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(k => { g.fillStyle = k % 2 ? '#fff' : '#16122e'; g.fillRect(e[0] + (k % 3 - 1.5) * c, e[1] + (Math.floor(k / 3) - 1.5) * c, c, c); }); }
    g.restore();
    return to;
}