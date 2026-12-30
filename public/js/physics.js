// 차량 물리
// ─────────────────────────────────────────────────────────────
// 상태를 "차가 바라보는 방향(yaw)"과 "실제로 움직이는 방향(dir)"으로 나눈다.
// 둘의 차이가 미끄럼각(slip). 타이어 마찰력은 움직이는 방향을 차체 방향으로 끌어당기고,
// 옆으로 미끄러진 만큼 속도를 깎는다. 드리프트를 하면 뒷바퀴 마찰이 풀려
// 차 앞부분이 먼저 안쪽으로 돌고, 차체는 관성 때문에 원래 방향으로 미끄러진다.
// 단위: 거리 u, 시간 초, 각도 rad. (속도 1u/s ≒ HUD 2.13km/h)
// ─────────────────────────────────────────────────────────────
export const KMH = 2.133;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const STEP = 1 / 120;
const PLAIN = { grip: 1, scrub: 1, align: 1, slide: 1, acc: 1, drag: 1 };  // 펫 능력이 없을 때의 배율
const MAX_NITRO = 2, TURN_CHARGE = 0.16;                     // 부스터 최대 개수, 일반 코너링 충전 속도(드리프트의 16%)

export function createKart(stats, pose) {
    return {
        c: stats, x: pose.x, y: pose.y, z: pose.z, yaw: pose.angle, dir: pose.angle,
        s: 0,              // 진행 방향 속력 (음수 = 후진)
        r: 0,              // 회전 속도(yaw rate)
        steer: 0, slide: 0, drifting: false, driftTime: 0, driftDir: 0,
        gauge: 0, nitro: 0, boostT: 0, prevBoost: false,
        air: false, vy: 0, rise: 0, groundY: pose.y,
        shoveX: 0, shoveZ: 0, ax: 0, ay: 0, wallCool: 0, stuck: 0,
        safe: { ...pose }, safeT: 0, q: null, pet: null    // pet: 펫 능력 (pet-power.js)
    };
}

export const slipOf = k => wrap(k.yaw - k.dir);

/* 속도 벡터 ↔ (속력, 방향) */
function setVelocity(k, vx, vz) {
    const v = Math.hypot(vx, vz);
    if (v < 0.01) { k.s = 0; k.dir = k.yaw; return; }
    if (vx * Math.sin(k.yaw) + vz * Math.cos(k.yaw) >= 0) { k.s = v; k.dir = Math.atan2(vx, vz); }
    else { k.s = -v; k.dir = Math.atan2(-vx, -vz); }
}

export function stepKart(k, inp, dt, W, ev) {
    const n = Math.max(1, Math.ceil(dt / STEP));
    const h = dt / n;
    // 버튼을 '누른 순간' 처리
    if (inp.boost && !k.prevBoost && k.nitro > 0) {
        k.nitro--;
        startBoost(k, k.c.boostS * (k.pet ? k.pet.boost() : 1));
        ev('boost');
    }
    const gas = inp.gas && !inp.brake;
    k.prevBoost = inp.boost;
    for (let i = 0; i < n; i++) sub(k, inp, gas, h, W, ev);
}

export function startBoost(k, sec) {
    k.boostT = Math.max(k.boostT, sec);
}

function sub(k, inp, gas, dt, W, ev) {
    const c = k.c, mu = W.gripOn && k.q && !k.q.off ? W.gripOn(k.q.R.id, k.q.i) : W.grip, s0 = k.s, dir0 = k.dir, P = k.pet ? k.pet.drive(k, dt) : PLAIN;
    k.boostT = Math.max(0, k.boostT - dt);
    k.wallCool = Math.max(0, k.wallCool - dt);
    const boosting = k.boostT > 0;

    /* ── 1. 앞뒤 힘: 엔진, 브레이크, 구름저항, 공기저항 ── */
    if (!k.air) {
        const top = boosting ? c.boostTop : c.top;
        if (inp.brake) {
            k.s = k.s > 0.5 ? k.s - 62 * Math.sqrt(mu) * dt : Math.max(-20, k.s - 26 * dt);
        } else if (gas || boosting) {
            const want = (boosting ? c.boostAcc : c.acc) * P.acc;
            const traction = 175 * mu;                       // 노면이 미끄러우면 헛바퀴 → 힘이 덜 전달됨
            if (k.s < top) k.s += Math.min(traction, want) * Math.max(0.06, 1 - Math.pow(Math.max(0, k.s) / top, 3)) * dt;
        } else {
            const drag = (4 + Math.abs(k.s) * 0.22) * dt;
            k.s = Math.abs(k.s) <= drag ? 0 : k.s - Math.sign(k.s) * drag;
        }
        if (k.s > top) k.s = Math.max(top, k.s - (3 + (k.s - top) * 1.5) * P.drag * dt);
        k.s -= clamp(k.rise, -30, 30) * 0.28 * dt;           // 경사로에서 중력
    }
    const v = Math.abs(k.s);

    /* ── 2. 조향: 무거운 차일수록 핸들과 차체가 천천히 반응 ── */
    k.steer += (inp.steer - k.steer) * Math.min(1, dt * (inp.steer ? c.resp : c.resp * 1.5));
    if (!k.drifting && !k.air && inp.drift && Math.abs(inp.steer) > 0.2 && k.s > 20) {
        k.drifting = true;
        k.driftTime = 0;
        k.driftDir = Math.sign(inp.steer);
        k.r += k.driftDir * 0.9;                             // 뒷바퀴가 풀리며 차 앞부분이 안쪽으로 휙 돈다
        ev('drift');
    }
    if (k.drifting) {
        k.driftTime += dt;
        if (!inp.drift || k.s < 13 || k.air || (Math.abs(slipOf(k)) < 0.05 && k.driftTime > 0.5)) k.drifting = false;
    }
    k.slide += ((k.drifting ? 1 : 0) - k.slide) * Math.min(1, dt * (k.drifting ? 11 : 4.2 * P.slide));

    /* ── 3. 차체 회전(yaw) ── */
    let slip = slipOf(k);
    const gripMax = c.grip * mu * P.grip;                             // 최대 정지 마찰 (u/s²)
    const back = k.s < -0.5 ? -1 : 1;
    let want;
    if (k.air) want = k.steer * 0.5;
    else {
        // 원심력(v·ω)이 마찰 한계를 넘지 못한다 → 빠를수록 덜 꺾이고(언더스티어), 감속하면 잘 꺾인다
        const rGrip = k.steer * back * Math.min(c.turn, gripMax / Math.max(v, 6)) * Math.min(1, v / 8) - slip * 1.6;
        const rDrift = k.steer * c.driftYaw - slip * c.align * P.align;
        want = rGrip + (rDrift - rGrip) * k.slide;
    }
    k.r += (want - k.r) * (1 - Math.exp(-dt * (k.slide > 0.5 ? 7.5 : 11) * c.inertia));
    k.yaw += k.r * dt;
    if (k.drifting) {
        // 회전축을 앞바퀴 쪽으로: 앞은 버티고 꽁무니가 바깥으로 돈다
        const pivot = 0.9 * k.slide * k.r * dt;
        k.x -= Math.cos(k.yaw) * pivot;
        k.z += Math.sin(k.yaw) * pivot;
    }
    slip = slipOf(k);
    if (Math.abs(slip) > c.maxSlip) {                        // 스핀 방지
        k.yaw = k.dir + Math.sign(slip) * c.maxSlip;
        k.r *= 0.6;
        slip = Math.sign(slip) * c.maxSlip;
    }

    /* ── 4. 옆 방향 타이어 마찰: 진행 방향을 차체 방향으로 끌어온다 ── */
    if (!k.air) {
        if (v < 3) k.dir += slip * Math.min(1, dt * 14);
        else {
            const aGrip = clamp(v * slip * 14, -gripMax * 1.25, gripMax * 1.25);       // 정지 마찰(한계 있음)
            const aSlide = mu * c.driftGrip * Math.sin(slip);                          // 운동 마찰
            const a = aGrip + (aSlide - aGrip) * k.slide;
            k.dir += clamp(a / v * dt, -Math.abs(slip), Math.abs(slip));
            k.s -= Math.sign(k.s) * Math.min(v, Math.abs(a * Math.sin(slip)) * c.scrub * P.scrub * dt);   // 미끄러진 만큼 속도 손실
        }
    }

    /* ── 5. 드리프트 게이지 → 부스터 충전 ── */
    if (k.nitro >= MAX_NITRO) k.gauge = 0;                   // 꽉 찼으면 더 모으지 않는다. 하나 쓰면 0 부터 다시
    else {
        if (k.drifting) k.gauge += c.gauge * Math.min(1, Math.abs(slip) / 0.45) * dt;
        else if (!k.air && k.s > 20) {                       // 드리프트 없이도 타이어가 버틸 만큼 세게 돌면 조금씩 모인다
            const load = Math.abs(k.r) * v / gripMax;
            k.gauge += c.gauge * TURN_CHARGE * clamp((load - 0.4) / 0.5, 0, 1) * dt;
        }
        if (k.gauge >= 100) { k.nitro++; k.gauge = k.nitro >= MAX_NITRO ? 0 : k.gauge - 100; ev('charge'); }
    }

    /* ── 6. 이동 + 지면 ── */
    const decay = Math.exp(-dt * 7);
    k.shoveX *= decay; k.shoveZ *= decay;
    const px = k.x, pz = k.z;
    k.x += (Math.sin(k.dir) * k.s + k.shoveX) * dt;
    k.z += (Math.cos(k.dir) * k.s + k.shoveZ) * dt;
    let q = W.query(k.x, k.z, k.y);

    // 점프대 옆면·높은 단차에 부딪힘
    if (!q.off && q.y - k.y > (k.air ? 2.4 : 1.1)) {
        const w = (W.wedges || []).find(o => { const rx = k.x - o.x, rz = k.z - o.z, a = rx * o.dx + rz * o.dz; return a >= 0 && a <= o.len && Math.abs(rx * o.nx + rz * o.nz) <= o.wid; });
        if (w) {                                             // 점프대: 가까운 면으로 밀려나 옆으로 미끄러진다
            const rx = k.x - w.x, rz = k.z - w.z, a = rx * w.dx + rz * w.dz, t = rx * w.nx + rz * w.nz, sd = t < 0 ? -1 : 1;
            const side = w.wid - Math.abs(t) + 0.05, back = w.len - a + 0.05;
            if (side < back + 1.5) { k.x += w.nx * sd * side; k.z += w.nz * sd * side; hit(k, -w.nx * sd, -w.nz * sd, ev); }
            else { k.x += w.dx * back; k.z += w.dz * back; hit(k, -w.dx, -w.dz, ev); }
        } else if (k.air || q.y - k.y > 1.75) {              // 갈림길이 갈라지는 곳의 낮은 턱(1.75 이하)은 그냥 타고 넘는다
            k.x = px; k.z = pz;
            hit(k, Math.sin(k.dir) * Math.sign(k.s || 1), Math.cos(k.dir) * Math.sign(k.s || 1), ev);
        }
        q = W.query(k.x, k.z, k.y);
    }
    // 가드레일: 벽에 수직인 속도만 튕기고, 나머지는 벽을 따라 미끄러진다
    // 멀리 날아가 떨어졌으면 나간 길로 돌아온다
    if (!W.tall && q.off && k.air && k.y < 1 && q.excess > 8) { comeBack(k, W, ev); q = W.query(k.x, k.z, k.y); }
    const over = q.off ? k.y - q.ny : k.y - q.y;
    const wall = W.tall ? !k.air || (over > -2.5 && over < 16) : q.off ? !k.air || k.y < 1 : (!k.air || Math.abs(over) < 2.5);
    if (wall && q.excess > 0) {
        const dx = k.x - q.cx, dz = k.z - q.cz, d = Math.hypot(dx, dz) || 1;
        k.x = q.cx + dx / d * q.lim;
        k.z = q.cz + dz / d * q.lim;
        hit(k, dx / d, dz / d, ev);
        q = W.query(k.x, k.z, k.y);
    }
    // 장식 기둥
    for (const p of W.pillars) {
        const R = p.r + 1.7, dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz);
        if (d < R && d > 0.01 && k.y < p.h && !(k.y < p.y0)) { k.x = p.x + dx / d * R; k.z = p.z + dz / d * R; hit(k, -dx / d, -dz / d, ev); }
    }

    /* ── 7. 높이·점프 ── */
    let gh = q.off ? (k.air ? -1 : k.y) : q.y;
    k.groundY = q.off ? 0 : q.y;
    if (!k.air) {
        const dy = gh - k.y;
        if (dy < -24 * dt && k.s > 20) {
            k.air = true;
            k.vy = Math.max(0, k.rise) * 1.25;
            // 좁은 점프대: 부스터로 달려와도 도로 밖까지 날아가지 않게 솟는 속도에 상한을 둔다
            if ((W.wedges || []).some(o => { const rx = px - o.x, rz = pz - o.z, s = rx * o.dx + rz * o.dz; return s > 0 && s < o.len + 3 && Math.abs(rx * o.nx + rz * o.nz) <= o.wid + 1; })) k.vy = Math.min(k.vy, 28);
            if (k.rise > 3) ev('jump');
        } else {
            k.rise += (dy / dt - k.rise) * Math.min(1, dt * 30);
            k.y = gh;
        }
    } else {
        k.vy -= W.gravity * dt;
        k.y += k.vy * dt;
        if (!q.off && k.y <= gh && k.vy < 0) {
            const impact = -k.vy;
            k.air = false; k.y = gh; k.rise = 0; k.vy = 0;
            if (impact > 12) ev('land', impact);
            const soft = k.pet ? k.pet.land() : 1;
            if (impact > 32) k.s *= 1 - 0.06 * soft;
        }
    }
    if (k.y < -6 || (W.tall && q.off && k.air && k.y < q.ny - 7)) { comeBack(k, W, ev); q = W.query(k.x, k.z, k.y); }

    if (!k.air && !q.off && q.excess < -1.5) {
        k.safeT -= dt;
        if (k.safeT <= 0) { k.safeT = 0.5; k.safe = { x: k.x, y: k.y, z: k.z, angle: k.dir }; }
    }
    k.q = q;

    // 차체 기울기 표현용 가속도 (앞뒤 / 좌우)
    const e = Math.min(1, dt * 9);
    k.ax += (((k.s - s0) / dt) - k.ax) * e;
    k.ay += ((v * wrap(k.dir - dir0) / dt) - k.ay) * e;
}

/* (nx,nz) = 벽 안쪽으로 향하는 방향 */
function hit(k, nx, nz, ev) {
    let vx = Math.sin(k.dir) * k.s + k.shoveX, vz = Math.cos(k.dir) * k.s + k.shoveZ;
    k.shoveX = k.shoveZ = 0;
    const vn = vx * nx + vz * nz;
    if (vn <= 0) { setVelocity(k, vx, vz); return; }
    const v = Math.hypot(vx, vz);
    vx -= nx * vn * 1.15; vz -= nz * vn * 1.15;              // 반발계수 0.15
    // 벽면 마찰: 정면에 가까울수록 크게 잃고, 부딪히는 순간 한 번 더 깎인다.
    // 이미 벽에 붙어 미끄러지는 중(vn 이 작음)이면 약하게만 걸어 핸들로 빠져나올 수 있게 한다
    const f = (1 - Math.min(0.72, (vn > 3 ? 0.9 : 0.35) * vn / (v || 1))) * (vn > 4 && k.wallCool <= 0 ? 0.9 : 1);
    const fwd = k.s >= 0;
    setVelocity(k, vx * f, vz * f);
    if (vn > 9 && k.wallCool <= 0) cushion(k, v);
    // 차 앞부분이 벽을 따라 돌아간다
    if (fwd && k.s > 0) k.yaw += wrap(k.dir - k.yaw) * Math.min(0.6, Math.max(0, vn - 1.5) / 28);
    if (vn > 9 && k.wallCool <= 0) { k.wallCool = 0.3; k.drifting = false; ev('wall', vn); }
}

/* 펫 능력: 세게 부딪혀 잃은 속도를 조금 되돌려 준다. 튕겨서 뒤로 가는 중이면 쓰지 않는다 */
function cushion(k, before) { if (k.pet && k.s > 0) k.s += k.pet.impact(before - k.s); }

/* 도로 밖으로 떨어지면 나간 길의 가장 가까운 가장자리로 바로 올려 준다. 뒤로 보내지 않고, 옆을 지나는 다른 구간에 붙지도 않는다 */
function comeBack(k, W, ev) {
    const q = W.query(k.safe.x, k.safe.z, k.safe.y);
    const nearest = (R, from) => {
        let best = 0, bd = Infinity;
        for (let j = 0; j <= 30; j++) { const i = R.closed ? (from + j) % R.n : Math.min(R.n - 1, from + j), g = R.frames[i], d = (g.x - k.x) ** 2 + (g.z - k.z) ** 2; if (d < bd) { bd = d; best = i; } }
        return best;
    };
    let i = nearest(q.R, q.i), f = q.R.frames[i];
    // 갈림길 끝에서 떨어졌으면 그 끝에 다시 세우지 않고(또 떨어진다) 이어지는 본도로로 올린다
    if (q.R.id && i > q.R.n - 10) f = W.roads[0].frames[nearest(W.roads[0], q.R.b % W.roads[0].n)];
    const lim = Math.max(0, f.w - 3.5), o = Math.max(-lim, Math.min(lim, (k.x - f.x) * f.nx + (k.z - f.z) * f.nz)), dir = Math.atan2(f.tx, f.tz);
    k.x = f.x + f.nx * o; k.z = f.z + f.nz * o; k.y = W.query(k.x, k.z, f.y).y;
    Object.assign(k, { yaw: dir, dir, s: Math.min(Math.abs(k.s), 40), r: 0, slide: 0, drifting: false, air: false, vy: 0, rise: 0, shoveX: 0, shoveZ: 0 });
    ev('back');
}

/* R 키: 정해 둔 자리(k.safe)에서 다시 출발 */
export function respawn(k, ev) {
    const s = k.safe;
    Object.assign(k, { x: s.x, y: s.y, z: s.z, yaw: s.angle, dir: s.angle, s: 12, r: 0, slide: 0, drifting: false, air: false, vy: 0, rise: 0, boostT: 0, shoveX: 0, shoveZ: 0 });
    ev('respawn');
}

/* ───────── 카트끼리 충돌 ─────────
   차 모양은 앞뒤로 긴 알약: 가운데 선분(앞뒤 BODY.h)에서 BODY.r 만큼 부푼 모양 */
export const BODY = { h: 1.05, r: 1.35 };
/* b 에서 본 a 의 위치 (dx,dz) 와 두 차의 방향 → 겹쳤으면 {nx,nz: b→a 로 미는 방향, pen: 겹친 깊이} */
export function touch(dx, dz, ya, yb) {
    const D = BODY.r * 2, reach = D + BODY.h * 2, d2 = dx * dx + dz * dz;
    if (d2 >= reach * reach) return null;
    const ax = Math.sin(ya) * BODY.h, az = Math.cos(ya) * BODY.h, bx = Math.sin(yb) * BODY.h, bz = Math.cos(yb) * BODY.h, h2 = BODY.h * BODY.h;
    let best = 1e9, nx = 0, nz = 0;
    const near = (px, pz, sx, sz, sign) => {                       // 점 (px,pz) 와 원점 중심 선분 ±(sx,sz)
        const t = Math.max(-1, Math.min(1, (px * sx + pz * sz) / h2)), x = px - sx * t, z = pz - sz * t, d = Math.hypot(x, z);
        if (d < best) { best = d; nx = x * sign; nz = z * sign; }
    };
    near(dx + ax, dz + az, bx, bz, 1); near(dx - ax, dz - az, bx, bz, 1);
    near(bx - dx, bz - dz, ax, az, -1); near(-bx - dx, -bz - dz, ax, az, -1);
    if (best >= D) return null;
    const det = ax * bz - az * bx;
    if (best < 0.02 || (Math.abs(det) > 1e-4 && Math.abs((dx * bz - dz * bx) / det) < 1 && Math.abs((dx * az - dz * ax) / det) < 1)) {   // 가운데 선끼리 겹칠 만큼 깊다
        const d = Math.sqrt(d2);
        return d > 0.05 ? { nx: dx / d, nz: dz / d, pen: D } : { nx: bz / BODY.h, nz: -bx / BODY.h, pen: D };
    }
    return { nx: nx / best, nz: nz / best, pen: D - best };
}
/* 지난 프레임의 상대 위치(rel)부터 지금까지 훑어, 한 프레임 사이에 뚫고 지나간 충돌도 잡는다 */
function contact(k, o) {
    const x = k.x - o.x, z = k.z - o.z, now = touch(x, z, k.yaw, o.yaw), p = o.rel;
    if (!p) return now;
    const mx = x - p.x, mz = z - p.z, len = Math.hypot(mx, mz);
    if (len < 0.4 || len > 14) return now;                          // 순간이동(복귀)은 훑지 않는다
    const n = Math.ceil(len / 0.4);
    for (let i = 0; i < n; i++) {
        const qx = p.x + mx * i / n, qz = p.z + mz * i / n, t = touch(qx, qz, k.yaw, o.yaw);
        if (!t) continue;
        if (now ? now.nx * t.nx + now.nz * t.nz > 0.3 : x * t.nx + z * t.nz > 0) return now;      // 같은 쪽에 있으면 뚫은 것이 아니다
        const pen = t.pen - ((x - qx) * t.nx + (z - qz) * t.nz);
        return pen > 0 ? { nx: t.nx, nz: t.nz, pen } : now;
    }
    return now;
}
/* 운동량 교환: 가벼울수록 많이 밀린다. o = {x,y,z,yaw,vx,vz,weight,rel}, share: 겹친 깊이 중 내가 비켜날 몫 → 상대가 받을 충격을 돌려준다 */
export function collide(k, o, ev, share) {
    if (Math.abs(k.y - o.y) > 2.4) return null;
    const t = contact(k, o);
    if (!t) return null;
    const { nx, nz, pen } = t, mine = o.weight / (k.c.weight + o.weight), move = share === undefined ? mine : share;
    k.x += nx * pen * move; k.z += nz * pen * move;
    const vx = Math.sin(k.dir) * k.s, vz = Math.cos(k.dir) * k.s;
    const rel = (vx - o.vx) * nx + (vz - o.vz) * nz, hit = { nx: -nx, nz: -nz, j: 0, pen: pen * (1 - move) };
    if (rel < 0) {
        const j = -1.5 * rel, before = Math.abs(k.s);
        setVelocity(k, vx + nx * j * mine * 0.6, vz + nz * j * mine * 0.6);
        k.shoveX += nx * j * mine * 0.5; k.shoveZ += nz * j * mine * 0.5;
        if (rel < -6 && k.wallCool <= 0) { cushion(k, before); k.wallCool = 0.3; ev('bump', -rel); }
        hit.j = j * (1 - mine);
    }
    return hit;
}
/* 상대가 벽에 막혀 덜 비켜났으면 남은 깊이만큼 내가 마저 물러난다 */
export function separate(k, o) {
    const t = Math.abs(k.y - o.y) > 2.4 ? null : touch(k.x - o.x, k.z - o.z, k.yaw, o.yaw);
    if (t) { k.x += t.nx * t.pen; k.z += t.nz * t.pen; }
}
