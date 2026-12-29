// 레이스에서 카트를 따라다니는 펫들. 카트의 위치를 읽기만 하고 물리·충돌에는 전혀 끼어들지 않는다
import * as THREE from 'three';
import { PETS, unpackPet } from './pet-data.js';
import { buildPet } from './pet-models.js';
import { PetMotion } from './pet-motion.js';
import { ABILITIES, valuesOf } from './pet-abilities.js';
import { PetGlow, skillBits, sparkleRate, rarityColor } from './pet-fx.js';

const { sin, cos, abs, max, min, exp, hypot, PI } = Math;
const wrap = a => ((a + PI) % (PI * 2) + PI * 2) % (PI * 2) - PI;
const ease = (dt, r) => 1 - exp(-dt * r);
const SIZE = { 1: 1.75, 2: 1.75, 3: 1.45, 4: 1.7, 5: 1.7, 6: 1.75, 7: 1.65, 8: 1.8 };
const SCALE = 0.8;                                                      // 펫 전체 크기 비율
const SIDE = 1.2, WIDE = 3.15, BACK = 3.95;                             // 카트 옆 뒤쪽 자리: 각도, 옆 거리, 뒤 거리
const CLEAR = [2.45, 3.35];                                             // 카트 몸통에 들어가지 않도록 비워 두는 타원 (옆, 앞뒤)
const FAR = 170, NEAR = 27;                                             // 이보다 멀면 숨기고, 이 안쪽만 자세한 모양을 쓴다
const PAWS = 40, MAX = 10;
const CONFETTI = [[1, 0.35, 0.45], [1, 0.85, 0.2], [0.35, 0.9, 0.45], [0.35, 0.65, 1], [0.85, 0.5, 1]];
const STEPS = { 1: 'paw', 2: 'paw', 4: 'paw', 6: 'paw', 3: 'drop', 5: '', 7: '', 8: 'dust' };

/* 발바닥 구름·동그란 그림자 그림 */
const pics = {};
function pic(kind) {
    if (pics[kind]) return pics[kind];
    const c = document.createElement('canvas'), S = c.width = c.height = 128, g = c.getContext('2d');
    if (kind === 'paw') {
        const blob = (x, y, rx, ry, r = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, 7); g.fill(); };
        g.shadowColor = 'rgba(120,150,200,.55)'; g.shadowBlur = 9; g.fillStyle = '#fff';
        blob(64, 82, 30, 24); blob(24, 54, 13, 17, -0.4); blob(48, 30, 13, 18, -0.1); blob(80, 30, 13, 18, 0.1); blob(104, 54, 13, 17, 0.4);
    } else { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.55, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, S, S); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return (pics[kind] = t);
}

export class PetField {
    constructor(race) {
        this.race = race; this.list = new Map(); this.time = 0; this.cars = [];
        const plane = new THREE.PlaneGeometry(1, 1), mat = (map, opacity) => { const m = new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.userData.shared = true; return m; };
        this.mats = [mat(pic('shade'), 0.5), mat(pic('paw'), 0.85)];
        this.shade = new THREE.InstancedMesh(plane, this.mats[0], MAX); this.paws = new THREE.InstancedMesh(plane, this.mats[1], PAWS);
        [this.shade, this.paws].forEach((m, i) => { m.frustumCulled = false; m.renderOrder = 1 + i * 2; for (let k = 0; k < m.count; k++) m.setMatrixAt(k, ZERO); race.scene.add(m); });
        this.puffs = Array.from({ length: PAWS }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, size: 1, roll: 0 })); this.puff = 0;
    }
    /* read(h): 카트의 지금 상태를 h 에 채운다. own: 내 펫은 늘 자세한 모양 */
    add(id, packed, read, own = false, ai = false) {          // ai: 수가 많으므로 늘 간단한 모양만 쓴다
        const p = unpackPet(packed);
        if (!p || this.list.has(id) || this.list.size >= MAX) return;
        const f = new Follower(this, p, read, own, id, ai);
        this.list.set(id, f);
        return f;
    }
    remove(id) { const f = this.list.get(id); if (f) { f.dispose(); this.list.delete(id); } }
    react(id, name) { const f = this.list.get(id); if (f) f.react(name); }
    /* 온라인으로 보내는 내 펫의 자리 (카트를 기준으로 한 각도와 높이) */
    lane(id) { const f = this.list.get(id); return f ? [Math.round(f.th * 100) / 100, Math.round((f.y - f.h.y) * 10) / 10] : null; }
    update(dt, cam) {
        this.time += dt;
        const R = this.race, C = this.cars, put = (id, x, y, z, yaw) => { const c = C[n] || (C[n] = {}); n++; c.id = id; c.x = x; c.y = y; c.z = z; c.yaw = yaw; };
        let n = 0, i = 0;
        put(R.me.id, R.kart.x, R.kart.y, R.kart.z, R.kart.yaw);
        if (R.ai) R.ai.list.forEach(a => put(a.id, a.pose.x, a.y, a.pose.z, a.pose.yaw));
        R.remotes.forEach((r, id) => { if (r.p && !r.gone) put(id, r.p.x, r.p.y, r.p.z, r.p.w); });
        C.length = n;
        this.list.forEach(f => { f.update(dt, cam); this.shade.setMatrixAt(i++, f.shown ? f.shadow() : ZERO); });
        while (i < MAX) this.shade.setMatrixAt(i++, ZERO);
        this.shade.instanceMatrix.needsUpdate = true;
        this.puffs.forEach((p, k) => {
            if (p.life <= 0) return;
            p.life -= dt;
            const u = max(0, 1 - p.life / p.max), s = p.life <= 0 ? 0 : p.size * (0.45 + u * 0.75) * (u > 0.6 ? (1 - u) / 0.4 : 1);
            Q.copy(cam.quaternion).multiply(ROLL.setFromAxisAngle(Z, p.roll));
            this.paws.setMatrixAt(k, M.compose(V.set(p.x + p.vx * u, p.y + u * 0.75, p.z + p.vz * u), Q, W.set(s, s, s)));
            this.paws.instanceMatrix.needsUpdate = true;
        });
    }
    paw(x, y, z, vx, vz, size) { const p = this.puffs[this.puff++ % PAWS]; Object.assign(p, { life: 0.55, max: 0.55, x, y, z, vx, vz, size, roll: (this.puff % 5 - 2) * 0.22 }); }
    dispose() { this.list.forEach(f => f.dispose()); this.list.clear(); this.mats.forEach(m => m.dispose()); }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ROLL = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), E = new THREE.Euler(0, 0, 0, 'YXZ');

class Follower {
    constructor(field, { id, skin }, read, own, key, ai) {
        this.key = key; this.field = field; this.race = field.race; this.id = id; this.own = own; this.read = read;
        this.ai = ai; this.pet = buildPet(id, skin, ai ? 2 : 1); this.motion = new PetMotion(this.pet); this.size = SIZE[id] * SCALE;
        this.kind = valuesOf(id, !!field.race.item) ? ABILITIES[id].kind : '';                       // 이 모드에서 쉬는 능력이면 ''
        this.glow = new PetGlow(this.pet); this.shine = sparkleRate(PETS[id].rarity) * (ai ? 0 : 1); this.tint = rarityColor(PETS[id].rarity); this.sp = 0; this.fire = 0; this.end = false;
        this.pet.rotation.order = 'YXZ';
        this.race.scene.add(this.pet);
        this.h = { x: 0, y: 0, z: 0, yaw: 0, dir: 0, s: 0, air: null, vy: 0, boost: false, left: null, done: false, show: true, th: null, up: null };
        this.i = { speed: 0, air: false, vy: 0, boost: false, cheer: false, turn: 0 };
        this.side = 1; this.th = SIDE; this.thv = 0; this.fallen = true; this.wait = 0; this.shown = true; this.skip = 0; this.pop = 1; this.fx = 0; this.lod = ai ? 2 : 1;
        this.snap();
    }
    react(name) {
        this.motion.play(name);
        if (!this.shown || !this.pet.visible) return;
        const R = this.race, y = this.y + 1, h = this.h;
        if (name === 'skill') {
            const go = max(0, h.s) / 60 * 0.985, vx = sin(h.dir) * go, vz = cos(h.dir) * go;
            this.glow.show(); skillBits(this.id, R.spark, R.smoke, this.x, this.y, this.z, this.size, vx, vz);
        }
        else if (name === 'get' && this.kind === 'luck') { this.glow.show(); [-0.5, 0.1, 0.6].forEach((o, n) => this.field.paw(this.x + o, this.y + 1.1 + n * 0.25, this.z + o * 0.4, sin(h.dir) * h.s * 0.5, cos(h.dir) * h.s * 0.5, 0.6)); }
        else if (name === 'get') R.burst(this.x, y, this.z, [1, 0.88, 0.35], 7, 0.18); else if (name === 'hit') R.burst(this.x, y + 0.5, this.z, [1, 1, 0.5], 6, 0.16);
    }
    /* 순간이동·복귀: 카트 옆으로 바로 옮기고 뿅 하고 나타난다 */
    snap() {
        const h = this.h; this.read(h);
        this.yaw = this.face = this.last = abs(h.s) > 3 ? h.dir : h.yaw; this.lag = 0; this.ps = h.s; this.fixX = this.fixZ = 0; this.turn = 0; this.vy = this.rise = 0; this.y = h.y; this.ground = h.y; this.hx = h.x; this.hz = h.z; this.pop = 0.02;
        this.x = h.x; this.z = h.z; this.rel = false;
    }
    update(dt, cam) {
        const h = this.h, W = this.race.world;
        this.read(h);
        this.shown = h.show;
        if (!h.show) { this.pet.visible = false; return; }
        const moved = hypot(h.x - this.hx, h.z - this.hz);
        if (moved > 7 + abs(h.s) * dt * 3) { this.puffAt(); this.snap(); this.puffAt(true); }
        this.hx = h.x; this.hz = h.z;
        this.pop = min(1, this.pop + dt * 3.2);

        /* 자리: 카트가 실제로 나아가는 방향을 조금 늦게 따라가므로 커브와 드리프트에서 바깥으로 자연스럽게 밀린다 */
        const head = abs(h.s) > 3 ? h.dir : h.yaw, rate = wrap(head - this.last) / max(dt, 0.004);
        this.last = head;
        this.turn += (max(-1, min(1, -rate * 0.55)) - this.turn) * ease(dt, 7);
        this.yaw += wrap(head - this.yaw) * ease(dt, 7);
        const pull = max(-0.5, min(1.5, (h.s - this.ps) / max(dt, 0.004) * 0.022)); this.ps = h.s;
        this.lag += (pull + (h.boost ? 0.35 : 0) - this.lag) * ease(dt, 3);
        this.wait -= dt;
        const want = h.th !== null ? h.th : this.side * SIDE;
        const slow = min(dt, 0.033); this.thv += ((want - this.th) * 15 - this.thv * 7.4) * slow; this.th += this.thv * slow;   // 자리를 바꿀 때는 카트 뒤로 돌아간다
        const t = this.field.time, lx = sin(this.th) * WIDE + sin(t * 0.8 + this.id) * 0.12, lz = -(cos(this.th) * BACK + this.lag) + sin(t * 1.1) * 0.12;
        const fx = sin(this.yaw), fz = cos(this.yaw);
        let x = h.x + fz * lx + fx * lz, z = h.z - fx * lx + fz * lz;
        /* 길 밖이나 벽 쪽이면 안으로 당기고, 좁으면 반대편으로 돌아간다 */
        const q = W.query(x, z, max(h.y, this.y) + 0.4), over = (q.off && h.air ? 0 : q.excess - 0.35), close = !q.off && abs(q.y - h.y) < 4;
        let ox = 0, oz = 0;
        if (over > 0 && over < 14) { const dx = q.cx - x, dz = q.cz - z, d = hypot(dx, dz) || 1; ox = dx / d * over; oz = dz / d * over; }
        if (over > 0.5 && this.wait <= 0 && h.th === null) {
            this.wait = 0.3;
            const X = h.x - fz * lx + fx * lz, S = h.z + fx * lx + fz * lz, o = W.query(X, S, h.y + 0.4);
            if (!o.off && o.excess < q.excess - 1) { this.side *= -1; this.wait = 1.8; }
        }
        /* 다른 카트가 가까이 오면 비켜선다 */
        this.field.cars.forEach(c => {
            if (c.id === this.key || abs(c.y - h.y) > 2.2) return;
            const dx = x + ox - c.x, dz = z + oz - c.z;
            if (dx * dx + dz * dz > 20) return;
            const s = sin(c.yaw), k = cos(c.yaw), r = hypot((dx * k - dz * s) / CLEAR[0], (dx * s + dz * k) / CLEAR[1]);
            if (r < 1) { const m = 1 / max(r, 0.25) - 1; ox += dx * m; oz += dz * m; }
        });
        const e = ease(dt, over > 0 ? 14 : 8);
        this.fixX += (ox - this.fixX) * e; this.fixZ += (oz - this.fixZ) * e;
        x += this.fixX; z += this.fixZ;
        /* 카트 몸통과 겹치면 밖으로 밀어낸다 */
        const s = sin(h.yaw), c = cos(h.yaw), dx = x - h.x, dz = z - h.z, u = dx * c - dz * s, v = dx * s + dz * c, r = hypot(u / CLEAR[0], v / CLEAR[1]);
        let rx = dx, rz = dz;
        if (r < 1) { const k = 1 / max(r, 0.05); rx *= k; rz *= k; }
        /* 카트 기준으로 너무 빨리 옮겨 가지 않게 해서 순간적으로 튀지 않는다 */
        if (this.rel) { const mx = rx - this.rx, mz = rz - this.rz, m = hypot(mx, mz), top = 26 * dt; if (m > top) { rx = this.rx + mx / m * top; rz = this.rz + mz / m * top; const q = hypot((rx * c - rz * s) / 1.95, (rx * s + rz * c) / 2.9); if (q < 1) { rx /= max(q, 0.05); rz /= max(q, 0.05); } } }
        this.rel = true; this.rx = rx; this.rz = rz;
        this.x = x = h.x + rx; this.z = z = h.z + rz;

        /* 높이: 카트가 뜨면 같이 뛰고, 내려오면 스스로 떨어져 땅을 딛는다 */
        const was = this.y, ground = close ? q.y - 0.06 : h.air ? -1e3 : h.y, air = h.air === null ? h.y - ground > 0.9 : h.air;
        if (air) { this.y += (max(h.y + (h.up || 0) * 0.3, ground) - this.y) * ease(dt, 15); this.vy = min(0, h.vy); this.y = max(this.y, ground); }
        else if (this.y > ground + 0.12 && this.fallen === false) { this.vy -= 62 * dt; this.y = max(ground, this.y + this.vy * dt); }
        else { this.y = this.y < ground ? ground : this.y + (ground - this.y) * ease(dt, 26); this.vy = 0; }
        this.fallen = !air && this.y <= ground + 0.12;
        this.ground = ground > -900 ? ground : this.y - 6;
        const climb = (this.y - was) / max(dt, 0.004); this.rise += (max(-40, min(40, climb)) - this.rise) * ease(dt, 12);

        /* 그리기: 멀면 간단한 모양, 더 멀면 몸짓도 두 프레임에 한 번 */
        const far = hypot(x - cam.position.x, this.y - cam.position.y, z - cam.position.z);
        this.pet.visible = far < (this.ai ? 95 : FAR);
        if (!this.pet.visible) return;
        const lod = this.ai ? 2 : this.own ? 1 : far > NEAR + (this.lod === 2 ? -3 : 3) ? 2 : 1;
        if (lod !== this.lod) { this.lod = lod; this.pet.userData.setLod(lod); }
        const floating = !this.fallen, look = -this.th * (abs(h.s) < 3 ? 0.35 : 0.17);         // 카트 쪽을 살짝 바라본다
        const to = h.done ? Math.atan2(cam.position.x - x, cam.position.z - z) : this.yaw + this.turn * -0.12 + look;   // 완주하면 화면을 보고 기뻐한다
        this.face += wrap(to - this.face) * ease(dt, h.done ? 4 : 9);
        this.pet.position.set(x, this.y, z);
        const slope = floating ? 0 : -Math.atan2(this.rise, max(14, abs(h.s)));
        this.pet.rotation.set(this.pet.rotation.x + (slope - this.pet.rotation.x) * ease(dt, 10), this.face, 0);
        const g = this.pop < 1 ? 1 + sin(this.pop * PI) * 0.22 : 1; this.pet.scale.setScalar(this.size * min(1, this.pop * 1.6) * g);
        this.skip += dt;
        if (far > 70 && (this.odd = !this.odd)) return;
        const i = this.i, d = min(0.066, this.skip); this.skip = 0;
        i.speed = min(1.25, abs(h.s) / 58); i.air = floating; i.vy = floating ? this.rise : this.rise * 0.2; i.boost = !!h.boost && !h.done; i.cheer = h.done; i.turn = this.turn; i.glance = -max(-1, min(1, this.th)) * 0.42;
        this.motion.update(d, i); this.glow.update(d);
        if (far < 60) this.effects(d, i, h, fx, fz);
    }
    /* 능력 때문에 이어지는 효과: 드래곤의 불꽃, 구름이 공중에서 남기는 구름, 희귀한 펫의 반짝임 */
    aura(dt, i, h, fx, fz) {
        const R = this.race, j = () => Math.random() - 0.5, go = max(0, h.s) / 60;
        if (this.kind === 'flame') {
            if (h.boost && !h.done) {
                this.fire += dt * 26;
                while (this.fire >= 1) { this.fire -= 1; const c = Math.random(); R.spark.emit(h.x - fx * 2.3 + j() * 1.3, h.y + 0.4 + Math.random() * 0.3, h.z - fz * 2.3 + j() * 1.3, fx * go * 0.68, 0.025, fz * go * 0.68, 13, 0.62, 1, 0.28 + c * 0.45, 0.06, 0.6, -0.5, 0); }
            }
            const last = h.left === null ? this.lit && !h.boost : h.boost && h.left < 0.16;
            if (last && !this.end) for (let n = 0; n < 9; n++) { const a = n * 0.7; R.spark.emit(h.x - fx * 2.4, h.y + 0.6, h.z - fz * 2.4, fx * go * 0.8 + sin(a) * 0.1, 0.03 + cos(a) * 0.05, fz * go * 0.8 + cos(a) * 0.1, 18, 0.7, 1, 0.5, 0.1, 0.75, -0.5, 0); }
            this.end = last; this.lit = h.boost;
        } else if (this.kind === 'wind' && i.air) {
            this.fire += dt * 12;
            while (this.fire >= 1) { this.fire -= 1; R.smoke.emit(this.x + j() * 0.9, this.y + 0.2, this.z + j() * 0.9, fx * go * 0.82, 0, fz * go * 0.82, 28, 0.6, 0.95, 0.98, 1, 0.45, 0.9, 0); }
        }
        if (this.shine && (this.sp += dt * this.shine) >= 1) { this.sp = 0; R.spark.emit(this.x + j() * 1.3, this.y + 0.3 + Math.random() * 1.2, this.z + j() * 1.3, fx * go * 0.95, 0.012, fz * go * 0.95, 26, 0.3, ...this.tint, 0.8, -0.3, 0); }
    }
    dispose() { this.glow.dispose(); this.pet.userData.dispose(); }
    effects(dt, i, h, fx, fz) {
        const j = () => Math.random() - 0.5;
        this.aura(dt, i, h, fx, fz);
        if (this.ai && !i.cheer && !i.boost) return;                    // AI 의 펫은 발자국을 남기지 않는다
        const R = this.race, F = this.field, x = this.x - fx * 0.7, z = this.z - fz * 0.7, kind = STEPS[this.id], go = max(0, h.s) / 60;   // 카트 속도의 일부를 물려받아 곧바로 화면 밖으로 사라지지 않는다
        if (this.motion.step && this.fallen && i.speed > 0.2 && !i.boost) {
            if (kind === 'paw' && !(this.id === 4 && i.speed > 0.7)) F.paw(x, this.y + 0.35, z, fx * h.s * 0.44, fz * h.s * 0.44, 0.8 * SCALE);
            else if (kind === 'drop') for (let n = 0; n < 4; n++) R.smoke.emit(x, this.y + 0.2, z, fx * go * 0.75 + j() * 0.14, 0.05 + Math.random() * 0.06, fz * go * 0.75 + j() * 0.14, 20, 0.35, 0.45, 0.75, 1, 0.75, 0.2, 0.006);
            else if (kind === 'dust') for (let n = 0; n < 3; n++) R.smoke.emit(x, this.y + 0.15, z, fx * go * 0.75 + j() * 0.1, 0.03, fz * go * 0.75 + j() * 0.1, 26, 0.9, 0.72, 0.64, 0.54, 0.4, 1.4, 0);
        }
        this.fx += dt * (i.boost ? 34 : i.cheer ? 16 : this.id === 7 || (this.id === 5 && i.speed > 0.4) ? 11 : 0);
        while (this.fx >= 1) {
            this.fx -= 1;
            if (i.boost) R.spark.emit(x + j() * 0.7, this.y + 0.28 + Math.random() * 0.72, z + j() * 0.7, fx * go * 0.72, 0.01, fz * go * 0.72, 17, 0.5, ...PETS[this.id].trail, 0.6, -0.4, 0);
            else if (i.cheer) R.smoke.emit(this.x + j() * 1.6, this.y + 2.1 + Math.random() * 0.6, this.z + j() * 1.6, fx * go * 0.9 + j() * 0.1, 0.07 + Math.random() * 0.07, fz * go * 0.9 + j() * 0.1, 46, 0.34, ...CONFETTI[Math.floor(Math.random() * 5)], 1, 0, 0.0065);
            else if (this.id === 7) R.smoke.emit(x + j() * 0.5, this.y + 0.75, z + j() * 0.5, fx * go * 0.8, 0.012, fz * go * 0.8, 30, 0.5, 0.95, 0.98, 1, 0.32, 0.7, 0);
            else R.spark.emit(x + fx * 0.25 + j() * 0.15, this.y + 0.75, z + fz * 0.25 + j() * 0.15, fx * go * 0.86, -0.035, fz * go * 0.86, 12, 0.42, 0.3, 0.85, 1, 0.55, -0.4, 0);
        }
    }
    puffAt(shine) { if (this.x === undefined || !this.shown) return; const R = this.race; if (shine) R.burst(this.h.x, this.h.y + 1.2, this.h.z, PETS[this.id].trail, 8, 0.2); else for (let n = 0; n < 5; n++) R.smoke.emit(this.x, this.y + 0.8, this.z, (Math.random() - 0.5) * 0.12, 0.04, (Math.random() - 0.5) * 0.12, 26, 1.1, 1, 1, 1, 0.5, 1.6, 0); }
    shadow() {
        const up = max(0, this.y + this.motion.lift * this.size - this.ground), s = this.pet.visible ? this.size * 1.12 * max(0.35, 1 - up / 9) * min(1, this.pop * 1.6) : 0;
        E.set(this.pet.rotation.x - PI / 2, this.face, 0);
        return M.compose(V.set(this.x, this.ground + 0.07, this.z), Q.setFromEuler(E), W.set(s, s, 1));
    }
}
