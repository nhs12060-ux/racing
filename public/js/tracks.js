// 트랙 생성기 + 기본 맵 1~10 (추가 맵은 maps.js)
export const TRACK_SPACING = 5.2;

/* 이웃한 두 코너의 둥글기가 서로 겹치면(도로가 뒤로 접힘) 들어갈 만큼만 줄인다 */
function fitRadii(verts, closed) {
    const n = verts.length, tan = verts.map((p, i) => {
        if (!closed && (i === 0 || i === n - 1)) return 0;
        const a = verts[(i - 1 + n) % n], b = verts[(i + 1) % n];
        const t = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
        return Math.tan(Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) / 2);
    });
    const scale = verts.map(() => 1);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
        const j = (i + 1) % n, len = Math.hypot(verts[j][0] - verts[i][0], verts[j][1] - verts[i][1]) - 2;
        const need = (verts[i][2] || 0) * tan[i] + (verts[j][2] || 0) * tan[j];
        if (need > len) { const s = Math.max(0.05, len / need); scale[i] = Math.min(scale[i], s); scale[j] = Math.min(scale[j], s); }
    }
    return verts.map((p, i) => [p[0], p[1], (p[2] || 0) * scale[i]]);
}

export function tgFillet(verts, closed, arcStep) {
    const n = verts.length;
    const out = [];
    verts = fitRadii(verts, closed);
    const get = (i) => verts[(i + n) % n];
    for (let i = 0; i < n; i++) {
        const P = verts[i];
        const isEnd = !closed && (i === 0 || i === n - 1);
        const r = P[2] || 0;
        if (isEnd || r <= 0) { out.push({ x: P[0], z: P[1], key: i }); continue; }
        const A0 = get(i - 1), B0 = get(i + 1);
        let d1x = P[0] - A0[0], d1z = P[1] - A0[1];
        const l1 = Math.hypot(d1x, d1z); d1x /= l1; d1z /= l1;
        let d2x = B0[0] - P[0], d2z = B0[1] - P[1];
        const l2 = Math.hypot(d2x, d2z); d2x /= l2; d2z /= l2;
        const cross = d1x * d2z - d1z * d2x;
        const dot = d1x * d2x + d1z * d2z;
        const turn = Math.atan2(Math.abs(cross), dot);
        if (turn < 0.02) { out.push({ x: P[0], z: P[1], key: i }); continue; }
        const t = r * Math.tan(turn / 2);
        const ax = P[0] - d1x * t, az = P[1] - d1z * t;
        const s = cross > 0 ? 1 : -1;
        const nx = -d1z * s, nz = d1x * s;
        const cx = ax + nx * r, cz = az + nz * r;
        const rx = ax - cx, rz = az - cz;
        const m = Math.max(2, Math.ceil(turn * r / arcStep));
        for (let k = 0; k <= m; k++) {
            const phi = s * turn * k / m;
            const c = Math.cos(phi), sn = Math.sin(phi);
            out.push({ x: cx + rx * c - rz * sn, z: cz + rx * sn + rz * c, key: k === m >> 1 ? i : undefined });
        }
    }
    return out;
}

export function tgResample(pts, closed, spacing) {
    const P = pts.slice();
    if (closed) P.push(P[0]);
    const cum = [0];
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    const L = cum[cum.length - 1];
    const m = Math.max(2, Math.round(L / spacing));
    const step = L / m;
    const out = [];
    const cnt = closed ? m : m + 1;
    let j = 0;
    for (let k = 0; k < cnt; k++) {
        const s = k * step;
        while (j < cum.length - 2 && cum[j + 1] < s) j++;
        const seg = (cum[j + 1] - cum[j]) || 1e-9;
        const f = (s - cum[j]) / seg;
        out.push({ x: P[j].x + (P[j + 1].x - P[j].x) * f, z: P[j].z + (P[j + 1].z - P[j].z) * f });
    }
    return out;
}

function tgFrames(pts, closed) {
    const n = pts.length;
    return pts.map((p, i) => {
        const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
        const b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
        let tx = b.x - a.x, tz = b.z - a.z;
        const l = Math.hypot(tx, tz) || 1;
        tx /= l; tz /= l;
        return { x: p.x, z: p.z, y: 0, by: 0, b: 0, w: 0, tx, tz, nx: -tz, nz: tx, map: i };
    });
}

/* y 를 주면 위아래로 겹친 도로 중 그 높이의 것을 고른다 */
export function tgNearest(frames, x, z, y) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < frames.length; i++) {
        const dx = frames[i].x - x, dz = frames[i].z - z, dy = y === undefined ? 0 : (frames[i].by - y) * 6;
        const d = dx * dx + dz * dz + dy * dy;
        if (d < bd) { bd = d; best = i; }
    }
    return best;
}

function tgSmooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

/* 키(i, v) 사이를 출렁임 없이 매끄럽게 잇는다 (단조 3차 에르미트 스플라인) */
function tgProfile(keys, n, closed) {
    let K = keys.slice().sort((a, b) => a.i - b.i).filter((k, i, a) => !i || k.i - a[i - 1].i > 0.5);
    if (K.length < 2) return Array(n).fill(K[0].v);
    if (closed) K = [...K.slice(-2).map(k => ({ i: k.i - n, v: k.v })), ...K, ...K.slice(0, 2).map(k => ({ i: k.i + n, v: k.v }))];
    const d = K.slice(1).map((k, i) => (k.v - K[i].v) / (k.i - K[i].i));
    const m = K.map((_, i) => { const a = d[i - 1], b = d[i]; return a === undefined || b === undefined || a * b <= 0 ? 0 : 2 * a * b / (a + b); });
    const out = [];
    for (let i = 0, k = 0; i < n; i++) {
        while (k < K.length - 2 && i > K[k + 1].i) k++;
        const h = K[k + 1].i - K[k].i, t = Math.max(0, Math.min(1, (i - K[k].i) / h)), t2 = t * t, t3 = t2 * t;
        out.push((2 * t3 - 3 * t2 + 1) * K[k].v + (t3 - 2 * t2 + t) * h * m[k] + (3 * t2 - 2 * t3) * K[k + 1].v + (t3 - t2) * h * m[k + 1]);
    }
    return out;
}
/* 꼭짓점이 도로의 몇 번째 프레임에 놓이는지 */
function tgKeys(dense, closed, n) {
    const P = closed ? [...dense, dense[0]] : dense, at = [];
    let L = 0;
    P.forEach((p, i) => { if (i) L += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z); if (p.key !== undefined && i < dense.length) at[p.key] = L; });
    return at.map(v => v / L * (closed ? n : n - 1));
}
/* 커브 안쪽을 낮추는 뱅크. 갈림길·점프대·출발선 근처는 평평하게 둔다 */
function tgBank(roads, layout) {
    const R = roads[0], F = R.frames, n = R.n, flat = new Uint8Array(n), idx = i => (R.closed ? (i % n + n) % n : Math.max(0, Math.min(n - 1, i)));
    const mark = (i, r) => { for (let k = -r; k <= r; k++) flat[idx(i + k)] = 1; };
    mark(R.start, 7);
    if (!R.closed) { mark(0, 3); mark(R.finish, 7); mark(n - 1, 3); }
    R.ramps.forEach(r => { for (let k = -3; k <= r.len + 14; k++) flat[idx(r.a + k)] = 1; });
    (layout.smallRamps || []).forEach(s => { mark(tgNearest(F, s.at[0], s.at[1]), 7); mark(tgNearest(F, s.aim[0], s.aim[1]), 5); });
    roads.slice(1).forEach(B => B.frames.forEach(g => F.forEach((f, i) => { if (Math.abs(f.y - g.y) < 6 && (f.x - g.x) ** 2 + (f.z - g.z) ** 2 < (f.w + g.w + 4) ** 2) flat[i] = 1; })));
    const near = Array.from({ length: n }, (_, i) => { for (let k = 0; k < 10; k++) if (flat[idx(i + k)] || flat[idx(i - k)]) return k / 10; return 1; });
    let b = F.map((f, i) => {
        const p = F[idx(i - 2)], q = F[idx(i + 2)], c = (p.tx * q.tz - p.tz * q.tx) / (4 * TRACK_SPACING);
        return -Math.sign(c) * Math.min(0.13, Math.max(0, Math.abs(c) - 0.003) * 7.5);
    });
    for (let r = 0; r < 3; r++) b = b.map((_, i) => { let s = 0; for (let k = -3; k <= 3; k++) s += b[idx(i + k)]; return s / 7; });
    F.forEach((f, i) => { f.b = b[i] * tgSmooth(near[i]); const up = Math.abs(f.b) * f.w; f.y += up; f.by += up; });
}

/* layout → 도로 목록(roads[0] = 본도로, 나머지 = 분기/지름길).
   open: true 면 이어지지 않는 코스. path 는 출발선 조금 뒤에서 시작해 결승선을 지나서 끝나고, start·finish 에 두 선의 좌표를 따로 적는다 */
export function tgBuild(layout, defW) {
    const W = layout.W || defW, closed = !layout.open;
    let dense;
    const K = layout.scale || 1;
    if (layout.path) dense = tgFillet(layout.path.map(p => [p[0] * K, p[1] * K, (p[2] || 0) * K]), closed, 3);
    else if (layout.fn) {
        dense = [];
        for (let k = 0; k < 900; k++) {
            const p = layout.fn(k / 900 * Math.PI * 2);
            dense.push({ x: p[0], z: p[1] });
        }
    } else {
        dense = tgFillet(layout.verts, true, 3);
    }
    const pts = tgResample(dense, closed, TRACK_SPACING);
    const n = pts.length;
    const main = { id: 0, kind: 'main', closed, w: W, n, frames: tgFrames(pts, closed), ramps: [], start: 0, finish: 0 };

    main.frames.forEach(f => { f.w = W; });
    if (layout.path) {
        const at = tgKeys(dense, closed, n);
        const h = tgProfile(at.map((i, q) => ({ i, v: layout.path[q][3] || 0 })), n, closed), w = tgProfile(at.map((i, q) => ({ i, v: layout.path[q][4] || W })), n, closed);
        main.frames.forEach((f, i) => { f.y = f.by = h[i]; f.w = w[i]; });
        if (!closed) ['start', 'finish'].forEach(k => { main[k] = tgNearest(main.frames, layout[k][0] * K, layout[k][1] * K, layout[k][2]); });
    }
    // 언덕 (위치 키 → 부드럽게 보간)
    if (layout.hkeys && layout.hkeys.length) {
        const keys = layout.hkeys.map(k => ({ i: tgNearest(main.frames, k[0], k[1]), h: k[2] })).sort((a, b) => a.i - b.i);
        const m = keys.length;
        for (let i = 0; i < n; i++) {
            let k = -1;
            for (let q = 0; q < m; q++) if (keys[q].i <= i) k = q;
            const k0 = keys[(k + m) % m];
            const k1 = keys[(k + 1 + m) % m];
            const i0 = k < 0 ? k0.i - n : k0.i;
            let i1 = k1.i;
            if (i1 <= i0) i1 += n;
            const t = (i - i0) / ((i1 - i0) || 1);
            const h = k0.h + (k1.h - k0.h) * tgSmooth(t);
            main.frames[i].by = h;
            main.frames[i].y = h;
        }
    }
    // 도로 전체를 가로지르는 점프대
    (layout.ramps || []).forEach(r => {
        const a = tgNearest(main.frames, r.at[0] * K, r.at[1] * K, r.at[2]);
        main.ramps.push({ a, len: r.len, h: r.h });
        for (let k = 0; k <= r.len; k++) {
            const f = main.frames[(a + k) % n];
            f.y = f.by + r.h * k / r.len;
        }
    });

    const roads = [main];
    (layout.branches || []).forEach((bs, bi) => roads.push(layout.path ? tgFork(bs, main, W, bi + 1, K) : tgBranch(bs, main, W, bi + 1)));
    tgBank(roads, layout);
    return { roads, W };
}

/* 경로형 맵의 갈림길: 본도로와 겹치는 양 끝은 본도로 높이를 그대로 따르고 가운데만 따로 오르내린다. verts: [x, z, r, 높이] */
function tgFork(bs, main, W, id, K) {
    const V = bs.verts, dense = tgFillet(V.map(p => [p[0] * K, p[1] * K, (p[2] || 0) * K]), false, 3);
    const frames = tgFrames(tgResample(dense, false, TRACK_SPACING), false), n = frames.length, w = bs.w || W, F = main.frames, nm = main.n;
    const a = tgNearest(F, frames[0].x, frames[0].z, V[0][3]), b = tgNearest(F, frames[n - 1].x, frames[n - 1].z, V[V.length - 1][3]), d = (b - a + nm) % nm;
    const on = (f, from, dir) => {                                       // 본도로 위에 있는 동안의 높이
        let best = null;
        for (let k = -6; k <= n + 12; k++) { const g = F[((from + dir * k) % nm + nm) % nm], q = (g.x - f.x) ** 2 + (g.z - f.z) ** 2; if (!best || q < best.q) best = { q, y: g.by, w: g.w }; }
        return Math.sqrt(best.q) < best.w + w * 0.5 ? best.y : null;
    };
    let i0 = 0, i1 = n - 1;
    for (let i = 0, y; i < n && (y = on(frames[i], a, 1)) !== null; i++) { frames[i].y = y; i0 = i; }
    for (let i = n - 1, y; i > i0 && (y = on(frames[i], b, -1)) !== null; i--) { frames[i].y = y; i1 = i; }
    const at = tgKeys(dense, false, n), keys = [{ i: i0, v: frames[i0].y }, { i: i1, v: frames[i1].y }];
    V.forEach((p, q) => { if (q && q < V.length - 1 && p[3] !== undefined && at[q] > i0 + 2 && at[q] < i1 - 2) keys.push({ i: at[q], v: p[3] }); });
    const prof = i1 > i0 ? tgProfile(keys, n, false) : null;
    frames.forEach((f, i) => { if (prof && i > i0 && i < i1) f.y = prof[i]; f.by = f.y; f.w = w; f.map = (a + d * i / (n - 1)) % nm; });
    return { id, kind: bs.kind || 'split', closed: false, w, n, frames, a, b, d, len: (n - 1) * TRACK_SPACING, spec: bs };
}

function tgBranch(bs, main, W, id) {
    const dense = tgFillet(bs.verts, false, 3);
    const pts = tgResample(dense, false, TRACK_SPACING);
    const frames = tgFrames(pts, false);
    const n = frames.length;
    const kind = bs.kind || 'split';
    const a = tgNearest(main.frames, pts[0].x, pts[0].z);
    const b = tgNearest(main.frames, pts[n - 1].x, pts[n - 1].z);
    const nm = main.n;
    const d = (b - a + nm) % nm;
    const ha = main.frames[a].by, hb = main.frames[b].by;
    const acc = [0];
    for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(frames[i].x - frames[i - 1].x, frames[i].z - frames[i - 1].z));
    const total = acc[n - 1] || 1;
    const hold = bs.hold || 0.7;
    frames.forEach((f, i) => {
        const v = acc[i] / total;
        let h = ha + (hb - ha) * tgSmooth(v);
        if (kind === 'upper') h += (bs.lift || 10);   // 내려오는 경사 없이 높이를 유지 → 끝에서 그대로 끊김
        f.y = h; f.by = h; f.w = bs.w || W;
        f.map = (a + d * v) % nm;
    });
    return { id, kind, closed: false, w: bs.w || W, n, frames, a, b, d, len: total, spec: bs };
}

function tgPolar(fn, a0, a1, count) {
    const out = [];
    for (let k = 0; k <= count; k++) {
        const a = a0 + (a1 - a0) * k / count;
        const r = fn(a);
        out.push([Math.cos(a) * r, Math.sin(a) * r, 0]);
    }
    return out;
}
const ringAngDiff = (a, c) => ((a - c + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const ringG = (a, c) => Math.exp(-Math.pow(ringAngDiff(a, c) / 0.30, 2));
const ringBump = (a, a0, a1, w) => {
    // a1 < a0 (반시계 방향 진행). 구간 안에서 0→1→0 으로 부드럽게
    const u = (a0 - ringAngDiff(a0, a)) ;
    const d = ringAngDiff(a, (a0 + a1) / 2);
    const half = Math.abs(a0 - a1) / 2;
    const x = (half - Math.abs(d)) / w;
    return Math.max(0, Math.min(1, x)) * Math.max(0, Math.min(1, x)) * (3 - 2 * Math.max(0, Math.min(1, x)));
};
const ringBase = (a) => 250 + 26 * Math.sin(3 * a + 0.5) + 10 * Math.sin(7 * a) + 9 * Math.sin(9 * a + 1) - 70 * ringG(a, 1.2) - 64 * ringG(a, 3.9);
const RING_SPLIT_A0 = 6.0, RING_SPLIT_A1 = 5.0, RING_SPLIT_OFF = 40;
const ringR = (a) => ringBase(a) + RING_SPLIT_OFF * ringBump(a, RING_SPLIT_A0, RING_SPLIT_A1, 0.28);
const ringRInner = (a) => ringBase(a) - RING_SPLIT_OFF * ringBump(a, RING_SPLIT_A0, RING_SPLIT_A1, 0.28);
const ringPt = (a, r) => [Math.cos(a) * ringBase(a), Math.sin(a) * ringBase(a), r || 0];

        /* 8번 맵용: 8자(리무니스케이트) 곡선 — 가운데에서 다리로 교차 */
const lemA = 470;
const lemPt = (t) => {
    const s = Math.sin(t), c = Math.cos(t), d = 1 + s * s;
    return [lemA * c / d + 22 * Math.sin(3 * t), lemA * s * c / d + 26 * Math.sin(2 * t + 0.6)];
};
const LEM_SHIFT = 0.80;
const lemFn = (t) => lemPt(t + LEM_SHIFT);
const lemK = (t, h) => { const p = lemPt(t); return [Math.round(p[0]), Math.round(p[1]), h]; };

/* 위쪽 지름길로 뛰어오르는 좁은 점프대. aim(위쪽 길이 시작되는 곳) 앞 48 지점에 완만한(18도) 경사를 둔다.
   가속 패드 없이 보통 속도로 달려오면 위쪽 길에 닿고, 부스터를 써도 지나치게 높이 뜨지 않는다 */
const TOWN = 1.12;          // maps.js 가 이 파일의 좌표에 곱하는 배율
const hop = (from, aim, branch) => {
    const l = Math.hypot(aim[0] - from[0], aim[1] - from[1]), s = 48 / TOWN / l;
    return { at: [aim[0] + (from[0] - aim[0]) * s, aim[1] + (from[1] - aim[1]) * s], len: 22, wid: 3.4, h: 7, aim, branch };
};

export const LAYOUTS = {
    1: {
        W: 18,
        fn: (t) => {
            const r = 158 + 40 * Math.sin(3 * t);
            return [Math.cos(t) * r * 1.18, Math.sin(t) * r];
        }
    },

    /* 2. 사막 캐니언 — 반시계 / 급 유턴 2연속 · 바위 기둥 양옆 갈림길 · 점프(위/아래) · 샛길 */
    2: {
        W: 16,
        verts: [
            [-130, 330, 0], [56, 330, 30], [104, 286, 30], [250, 286, 30], [298, 330, 30], [440, 330, 100],
            [440, 200, 36], [120, 200, 46], [120, 106, 46], [360, 106, 46], [360, 0, 46],
            [-60, 0, 50], [-380, 0, 90], [-380, 120, 36], [-300, 160, 36], [-300, 330, 90]
        ],
        branches: [
            { kind: 'split', verts: [[24, 330, 0], [56, 330, 0], [104, 374, 30], [250, 374, 30], [298, 330, 30], [330, 330, 0]] },
            { kind: 'cut', w: 10, verts: [[300, 200, 0], [262, 200, 24], [262, 106, 24], [300, 106, 0]] },
            { kind: 'upper', lift: 10, hold: 0.7, verts: [[40, 0, 0], [-90, 0, 40], [-300, 200, 60], [-300, 270, 0]] }
        ],
        smallRamps: [hop([88, 0], [40, 0], 2)],
        pads: [[-200, 330], [380, 330], [440, 260], [200, 200], [250, 0], [-200, 0], [-380, 60]],
        pillars: [{ x: 177, z: 330, r: 24, h: 46, kind: 'rock' }]
    },

    /* 3. 아이스 — 시계 / 헤어핀 지그재그 · 얼음 기둥 양옆 갈림길 · 점프 · 샛길 */
    3: {
        W: 16,
        verts: [
            [-250, -300, 0], [440, -300, 90], [440, -190, 44], [250, -190, 44], [250, -60, 44],
            [440, -60, 44], [440, 220, 90], [300, 220, 30], [256, 176, 30], [124, 176, 30], [80, 220, 30], [-380, 220, 90], [-380, 100, 36], [-300, 60, 36],
            [-300, -110, 36], [-380, -150, 36], [-380, -300, 90]
        ],
        ramps: [{ at: [-60, -300], len: 5, h: 5 }, { at: [440, 20], len: 5, h: 5 }, { at: [-300, 220], len: 5, h: 5 }],
        branches: [
            { kind: 'split', verts: [[330, 220, 0], [300, 220, 30], [256, 264, 30], [124, 264, 30], [80, 220, 30], [50, 220, 0]] },
            { kind: 'cut', w: 10, verts: [[330, -190, 0], [310, -190, 24], [310, -60, 24], [350, -60, 0]] },
            { kind: 'upper', lift: 10, hold: 0.74, verts: [[200, -300, 0], [320, -300, 30], [395, -170, 60], [395, 50, 60], [440, 120, 50], [440, 190, 0]] }
        ],
        smallRamps: [hop([131, -300], [200, -300], 2)],
        pads: [[-130, -300], [330, -300], [440, 20], [440, 150], [20, 220], [-100, 220], [-340, 20], [-380, -200]],
        pillars: [{ x: 190, z: 220, r: 26, h: 52, kind: 'ice' }]
    },

    /* 4. 네온 와인딩 — 계단식 급커브 · 지그재그 · 네온 기둥 양옆 갈림길 · 점프로 올라가는 위쪽 지름길 */
    4: {
        W: 15,
        verts: [
            [-220, -260, 0], [20, -260, 30], [60, -300, 30], [160, -300, 30], [200, -260, 30], [330, -260, 45],
            [330, -170, 28], [190, -170, 28], [190, -80, 28],
            [30, -80, 28], [30, 10, 28], [-130, 10, 28], [-130, 100, 28], [-340, 100, 40],
            [-340, 10, 36], [-250, -30, 36], [-250, -130, 36], [-340, -170, 36], [-340, -260, 45]
        ],
        branches: [
            { kind: 'split', verts: [[-20, -260, 0], [20, -260, 30], [60, -220, 30], [160, -220, 30], [200, -260, 30], [240, -260, 0]] },
            { kind: 'upper', lift: 11, hold: 0.72, verts: [[216, -170, 0], [120, -170, 45], [-110, 100, 60], [-210, 100, 0]] }
        ],
        smallRamps: [hop([285, -170], [216, -170], 1)],
        pads: [[-100, -260], [270, -260], [260, -170], [110, -80], [-40, 10], [-250, 100], [-340, -60]],
        pillars: [{ x: 110, z: -260, r: 20, h: 70, kind: 'tower' }]
    },

    /* 5. 스카이 점프 — 언덕 · 점프 3곳 · 헤어핀 · 지그재그 · 샛길 */
    5: {
        W: 17,
        verts: [
            [-100, -240, 0], [380, -240, 70], [380, 60, 26], [324, 60, 26], [324, -110, 40],
            [110, -110, 40], [110, 180, 55],
            [-60, 180, 40], [-120, 236, 40], [-190, 236, 40], [-250, 180, 40],
            [-380, 180, 50], [-380, 70, 36], [-300, 30, 36], [-300, -100, 36], [-380, -140, 36], [-380, -240, 60]
        ],
        hkeys: [[-100, -240, 0], [140, -240, 0], [250, -240, 9], [380, -120, 12], [380, 30, 5], [324, 30, 5], [324, -70, 5],
            [200, -110, 0], [110, -30, 0], [110, 120, 9], [-20, 180, 9], [-250, 180, 0], [-380, 110, 0], [-300, -30, 7], [-380, -190, 0]],
        ramps: [{ at: [20, -240], len: 5, h: 5.5 }, { at: [110, -20], len: 5, h: 5.5 }, { at: [-380, 130], len: 5, h: 5.5 }],
        branches: [{
            kind: 'cut', w: 10,
            verts: [[250, -110, 0], [210, -110, 30], [110, -30, 40], [110, 20, 0]]
        }],
        pads: [[-60, -240], [330, -240], [324, -40], [180, -110], [110, 100], [-300, 180], [-300, -50]]
    },

    6: {
        W: 16,
        verts: [
            [-250, 240, 0], [100, 240, 34], [100, 140, 34], [300, 140, 34], [300, 240, 34], [470, 240, 60],
            [470, 110, 36], [420, 50, 36], [420, -30, 36], [470, -70, 36], [470, -140, 36], [420, -180, 36], [420, -250, 60],
            [100, -250, 34], [100, -150, 34], [-100, -150, 34], [-100, -250, 34],
            [-380, -250, 60], [-380, -130, 30], [-300, -130, 30], [-300, -30, 30], [-380, -30, 30], [-380, 240, 60]
        ],
        hkeys: [[470, 120, 0], [430, -40, 7], [420, -200, 0], [250, -250, 0], [-250, -250, 0], [-380, -190, 0], [-300, -80, 8], [-380, 90, 0], [-250, 240, 0]],
        branches: [
            { kind: 'upper', lift: 10, hold: 0.7, verts: [[110, 240, 0], [380, 240, 0]] },
            { kind: 'upper', lift: 10, hold: 0.7, verts: [[140, -250, 0], [-220, -250, 0]] }
        ],
        smallRamps: [
            hop([62, 240], [110, 240], 0),
            hop([262, -250], [140, -250], 1)
        ],
        pads: [[-150, 240], [380, 240], [440, 0], [250, -250], [-250, -250], [-380, 120]]
    },

    7: {
        W: 16,
        fn: (t) => {
            const a = -t;
            const r = ringR(a);
            return [Math.cos(a) * r, Math.sin(a) * r];
        },
        branches: [
            { kind: 'split', verts: tgPolar(ringRInner, RING_SPLIT_A0 + 0.04, RING_SPLIT_A1 - 0.04, 40).map((p, i, arr) => [p[0], p[1], 0]) },
            { kind: 'upper', lift: 10, hold: 0.7, verts: [ringPt(1.5), ringPt(1.0, 120), ringPt(0.6)] },
            { kind: 'upper', lift: 10, hold: 0.7, verts: [ringPt(4.2), ringPt(3.7, 120), ringPt(3.3)] }
        ],
        smallRamps: [
            hop(ringPt(1.78), ringPt(1.5), 1),
            hop(ringPt(4.48), ringPt(4.2), 2)
        ],
        pads: [ringPt(0.0), ringPt(2.7), ringPt(5.6 - 0.9), ringPt(3.1)],
        pillars: [{ x: 0, z: 0, r: 70, h: 160, kind: 'tower' }]
    },

    /* 8. 나이트 브릿지 — 8자 코스, 가운데에서 다리(위)와 아래 도로가 교차 */
    8: {
        W: 16,
        fn: lemFn,
        hkeys: [
            lemK(Math.PI / 2 - 0.95, 0), lemK(Math.PI / 2 - 0.50, 10), lemK(Math.PI / 2 + 0.50, 10), lemK(Math.PI / 2 + 0.95, 0),
            lemK(Math.PI * 0.95, 0), lemK(Math.PI * 1.5 - 0.6, 0), lemK(Math.PI * 1.5 + 0.6, 0),
            lemK(Math.PI * 1.9, 0), lemK(0.05, 0), lemK(0.35, 0)
        ],
        ramps: [{ at: lemPt(0.2 - LEM_SHIFT + 0.0), len: 5, h: 5 }, { at: lemPt(Math.PI * 1.2), len: 5, h: 5 }],
        branches: [],
        pads: [lemPt(0.1), lemPt(Math.PI * 0.62), lemPt(Math.PI * 0.95), lemPt(Math.PI * 1.35), lemPt(Math.PI * 1.7), lemPt(Math.PI * 1.9)],
        pillars: []
    },

    /* 9. 그랑프리 서킷 — 긴 직선 · S자 · 헤어핀 · 안쪽 지름길 · 점프 위쪽 길 */
    9: {
        W: 17,
        verts: [
            [-140, 250, 0], [440, 250, 70], [370, 30, 44], [450, -130, 44], [310, -270, 60],
            [-130, -270, 54], [-350, -130, 40], [-170, -40, 40], [-110, 50, 40], [-300, 120, 40],
            [-370, 250, 60]
        ],
        ramps: [{ at: [160, 250], len: 5, h: 5 }],
        branches: [
            { kind: 'cut', w: 10, verts: [[-60, -270, 0], [-80, -270, 30], [-150, -210, 40], [-180, -90, 40], [-170, -40, 0]] },
            { kind: 'upper', lift: 10, hold: 0.7, verts: [[150, -270, 0], [70, -270, 45], [-120, -200, 60], [-260, -20, 60], [-300, 120, 0]] }
        ],
        smallRamps: [hop([218, -270], [150, -270], 1)],
        pads: [[-60, 250], [300, 250], [410, 120], [400, -80], [90, -270], [-300, -60], [-100, 20]],
        pillars: []
    },

    /* 10. 트윈 스트레이트 서킷 — 긴 직선 두 개 · 큰 U턴 · 지그재그 · 점프 · 샛길 */
    10: {
        W: 17,
        verts: [
            [-330, -290, 0], [420, -290, 80], [420, -120, 60], [220, -120, 44], [220, -20, 44],
            [440, -20, 50], [440, 250, 90], [100, 250, 44], [100, 150, 44], [-120, 150, 44],
            [-120, 250, 44], [-420, 250, 70], [-420, 90, 40], [-330, 20, 40], [-330, -120, 40],
            [-420, -180, 40], [-420, -290, 70]
        ],
        ramps: [{ at: [-120, -290], len: 5, h: 5 }, { at: [440, 100], len: 5, h: 5 }],
        branches: [
            { kind: 'cut', w: 10, verts: [[170, 250, 0], [-170, 250, 0]] },
            { kind: 'upper', lift: 10, hold: 0.74, verts: [[160, -290, 0], [290, -290, 30], [330, -190, 60], [330, -20, 60], [430, -20, 0]] }
        ],
        smallRamps: [hop([91, -290], [160, -290], 1)],
        pads: [[-200, -290], [320, -290], [330, -120], [440, 130], [250, 250], [-20, 150], [-300, 250], [-420, 150]],
        pillars: []
    }
};
export const MAPS = {
    1: {
        name: '포레스트 스네이크', layout: LAYOUTS[1],
        skyTop: 0x1f63d8, sky: 0x74c7ff, horizon: 0xffe6f2,
        ground: 0x2f9e63, groundDot: 0x1f7a4d,
        road: 0x414b5c, rail: 0xdbe3ec,
        friction: 0.982,
        sun: 'rgba(255,250,225,1)', fog: 0.0024,
        trees: [['pine', 0x1d6b48, 0x57b96e, 3], ['pine', 0x2b7a3a, 0x8bd45a, 2], ['round', 0x2f9e44, 0x9be35a, 3], ['round', 0xe0782a, 0xffc94d, 1], ['round', 0xe879a9, 0xffd3e4, 1], ['bush', 0x2f8f46, 0x7fd05a, 3]],
        palette: [0x22c55e, 0xf59e0b, 0xf472b6, 0xa78bfa],
        mount: { low: 0x2e7d4f, mid: 0x5d7b92, high: 0x9aa8c2, snow: 0xffffff },
        cloud: 'rgba(255,255,255,', curb: [0xef4444, 0xffffff],
        pads: [[180, 0], [-100, 120], [0, -190]]
    },
    2: {
        name: '사막 캐니언 서킷', layout: LAYOUTS[2],
        skyTop: 0x7a3fd1, sky: 0xff9a5c, horizon: 0xffe7a8,
        ground: 0xe0a35a, groundDot: 0xcf8f45,
        road: 0x7c4a24, rail: 0xf2ddbc,
        friction: 0.986,
        sun: 'rgba(255,236,180,1)', fog: 0.0022,
        trees: [['cactus', 0x2f7d3a, 0x72c35f, 3], ['cactus', 0x3e8e41, 0x9bd66b, 2], ['rock', 0x8c4a2f, 0xd9915a, 3], ['rock', 0xa0522d, 0xe8a76b, 2], ['palm', 0x2f9b3a, 0x8fdc5a, 2], ['bush', 0x9a8a3a, 0xd9c75a, 3]],
        palette: [0xf97316, 0xfb7185, 0xfacc15, 0x22d3ee],
        mount: { low: 0xb4552a, mid: 0xe08a3c, high: 0xf6c177, snow: null, bands: true },
        pillarColors: [0x8c4a2f, 0xe8a76b],
        cloud: 'rgba(255,205,180,', curb: [0xfacc15, 0x7c2d12]
    },
    3: {
        name: '아이스 샤프 스파이럴', layout: LAYOUTS[3],
        skyTop: 0x4f7fe0, sky: 0xb9a8ff, horizon: 0xfff0fb,
        ground: 0xe9f4ff, groundDot: 0xcfe3f4,
        road: 0x2c5570, rail: 0xcfe6f5,
        friction: 0.9935,
        sun: 'rgba(235,245,255,1)', fog: 0.0030,
        trees: [['snowpine', 0x2f6f8f, 0xffffff, 4], ['snowpine', 0x3b7fa6, 0xe8f6ff, 3], ['crystal', 0x7fd8ff, 0xe6f7ff, 3], ['crystal', 0xb7a4ff, 0xf3ecff, 2], ['rock', 0x7d93ad, 0xeaf3fb, 2]],
        palette: [0x93c5fd, 0xc4b5fd, 0xf9a8d4, 0x99f6e4],
        mount: { low: 0x5f86c7, mid: 0xa4c3ee, high: 0xdce9ff, snow: 0xffffff },
        pillarColors: [0x6fc8ff, 0xf3fbff],
        cloud: 'rgba(240,230,255,', curb: [0x38bdf8, 0xffffff]
    },
    4: {
        name: '네온 와인딩 로드', layout: LAYOUTS[4],
        skyTop: 0x120a3a, sky: 0x5b2a9e, horizon: 0xff7ac8,
        ground: 0x1c1546, groundDot: 0x3b2f8a,
        road: 0x2b2450, rail: 0xff4fd8,
        friction: 0.988, glow: true,
        sun: 'rgba(255,230,255,1)', fog: 0.0023,
        trees: [['crystal', 0xff2bd6, 0xffb3f3, 3], ['crystal', 0x22d3ee, 0xb6f6ff, 3], ['crystal', 0xa3e635, 0xe5ffb0, 2], ['neontree', 0x8b5cf6, 0xe0c8ff, 3]],
        palette: [0xff2bd6, 0x22d3ee, 0xa3e635, 0xfacc15, 0x8b5cf6, 0xfb7185],
        mount: { low: 0x2a1068, mid: 0x6d28d9, high: 0xdb2777, snow: 0xff9bf0 },
        cloud: 'rgba(255,150,255,', curb: [0xff2bd6, 0x22d3ee]
    },
    5: {
        name: '스카이 점프 파크', layout: LAYOUTS[5],
        skyTop: 0x2563eb, sky: 0x7dd3fc, horizon: 0xfff1d6,
        ground: 0x6cc24a, groundDot: 0x4ea03a,
        road: 0x3b4252, rail: 0xffffff,
        friction: 0.985,
        sun: 'rgba(255,244,200,1)', fog: 0.0022,
        trees: [['pine', 0x1d6b48, 0x57b96e, 3], ['round', 0xd9531e, 0xffb347, 3], ['round', 0xc9302c, 0xff8a5c, 2], ['round', 0xe8b923, 0xfff08a, 2], ['round', 0x2f9e44, 0x9be35a, 2], ['bush', 0xd9531e, 0xffc94d, 3]],
        palette: [0xfacc15, 0xf97316, 0xef4444, 0x38bdf8],
        mount: { low: 0x3e7b3a, mid: 0x8a6a4a, high: 0xb9ad9f, snow: 0xf4f7ff },
        cloud: 'rgba(255,255,255,', curb: [0xfacc15, 0x111827]
    },
    6: {
        name: '하이랜드 점프 베이', layout: LAYOUTS[6],
        skyTop: 0x1d4ed8, sky: 0xfda4af, horizon: 0xfff4e0,
        ground: 0x9aa13a, groundDot: 0x7c8a2a,
        road: 0x3d3a4a, rail: 0xfde68a,
        friction: 0.985,
        sun: 'rgba(255,230,190,1)', fog: 0.0022,
        trees: [['pine', 0x24603f, 0x58a35c, 3], ['round', 0xc2410c, 0xfbbf24, 4], ['round', 0xb91c1c, 0xfb923c, 3], ['round', 0xca8a04, 0xfde047, 3], ['rock', 0x78716c, 0xd6d3d1, 2], ['bush', 0xb45309, 0xfbbf24, 3]],
        palette: [0xfacc15, 0xf97316, 0xef4444, 0xa855f7],
        mount: { low: 0x7c4a2a, mid: 0x9a6b4a, high: 0xc2a58a, snow: 0xfff7ed },
        cloud: 'rgba(255,225,215,', curb: [0xf97316, 0xfef3c7]
    },
    7: {
        name: '센트럴 플라자 링', layout: LAYOUTS[7],
        skyTop: 0x1e2a5e, sky: 0xe879a9, horizon: 0xffd9a0,
        ground: 0x586174, groundDot: 0x4a5366,
        road: 0x2b303b, rail: 0xfacc15,
        friction: 0.986,
        sun: 'rgba(255,225,190,1)', fog: 0.0021,
        trees: [['tower', 0x475569, 0x94a3b8, 4], ['tower', 0x6d28d9, 0xc4b5fd, 2], ['tower', 0x0e7490, 0x67e8f9, 2], ['tower', 0x9f1239, 0xfda4af, 2], ['bush', 0x2f8f46, 0x7fd05a, 2]],
        palette: [0xfacc15, 0xf472b6, 0x22d3ee, 0xa3e635],
        mount: { low: 0x3b3f6b, mid: 0x6b5b95, high: 0xb08bb8, snow: null },
        cloud: 'rgba(255,200,210,', curb: [0xfacc15, 0x1f2937]
    },
    8: {
        name: '나이트 브릿지', layout: LAYOUTS[8],
        skyTop: 0x070b24, sky: 0x1f4f8f, horizon: 0xff9ac1,
        ground: 0x17304a, groundDot: 0x244a6b,
        road: 0x262b3a, rail: 0xfff1a8,
        friction: 0.987, glow: true,
        sun: 'rgba(255,210,235,1)', fog: 0.0024,
        trees: [['tower', 0x1e3a5f, 0x5aa0d8, 4], ['tower', 0x4a2a6b, 0xc99bff, 3], ['crystal', 0x22d3ee, 0xb6f6ff, 2], ['neontree', 0x38bdf8, 0xbae6fd, 2]],
        palette: [0x38bdf8, 0xf472b6, 0xfacc15, 0xa78bfa],
        mount: { low: 0x14264a, mid: 0x2b4a7e, high: 0x6d7fb8, snow: 0xffd1e8 },
        cloud: 'rgba(255,170,210,', curb: [0xfacc15, 0x1f2937]
    },
    9: {
        name: '그랑프리 서킷', layout: LAYOUTS[9],
        skyTop: 0x1f5fd0, sky: 0x8fd0ff, horizon: 0xfff6df,
        ground: 0x3f8a3a, groundDot: 0x2f7430,
        road: 0x30343c, rail: 0xffffff,
        friction: 0.985,
        sun: 'rgba(255,248,220,1)', fog: 0.0021,
        trees: [['pine', 0x1d6b48, 0x57b96e, 3], ['round', 0x2f9e44, 0x9be35a, 3], ['bush', 0x2f8f46, 0x7fd05a, 3], ['round', 0xe0782a, 0xffc94d, 1]],
        palette: [0xef4444, 0xffffff, 0x2563eb, 0xfacc15],
        mount: { low: 0x2e7d4f, mid: 0x5d7b92, high: 0x9aa8c2, snow: 0xffffff },
        cloud: 'rgba(255,255,255,', curb: [0xef4444, 0xffffff]
    },
    10: {
        name: '트윈 스트레이트 서킷', layout: LAYOUTS[10],
        skyTop: 0x2a62d8, sky: 0xffc98a, horizon: 0xfff0c8,
        ground: 0xb89a5a, groundDot: 0xa58546,
        road: 0x383b45, rail: 0xf8fafc,
        friction: 0.985,
        sun: 'rgba(255,236,190,1)', fog: 0.0022,
        trees: [['bush', 0x7c8a2a, 0xd6d36b, 3], ['round', 0x5e7d2a, 0xa9c95a, 3], ['rock', 0x8c6a4a, 0xd8b48a, 2], ['palm', 0x2f9b3a, 0x8fdc5a, 2], ['cactus', 0x3e8e41, 0x9bd66b, 1]],
        palette: [0xf97316, 0xfacc15, 0x38bdf8, 0xef4444],
        mount: { low: 0x8a6a3a, mid: 0xc59a5a, high: 0xe8cf9a, snow: null, bands: true },
        cloud: 'rgba(255,225,190,', curb: [0xef4444, 0xfacc15]
    }
};
