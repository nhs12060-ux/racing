// MANTA RACER: 가오리 모양 호버 머신의 3D 모델과 움직임. 능력치와 가격은 cars.js 의 CARS[17] 에 있다
// ─────────────────────────────────────────────────────────────
// 몸체와 날개는 한 장으로 이어진 곡면이고, 뼈 7개(몸 · 양 날개 안쪽/끝 · 양 노즐)로 휜다.
// 곡면 위의 은색·남색·빛 무늬는 같은 곡면 함수로 만들어 함께 휜다. 도형과 재질은 한 번만 만들어 모든 차가 나눠 쓴다.
// 앞은 +z, 왼쪽은 +x
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, sin, cos, min, max, abs, pow, sqrt } = Math;
const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const W = 2.6, H = 0.8;                                  // 날개 반폭, 몸체 높이
const CYAN = 0x2fe4ff;

/* 표의 점들을 매끈하게 잇는 곡선 */
function curve(T) {
    const n = T.length, d = T.map((_, i) => { const a = T[max(0, i - 1)], b = T[min(n - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
    return x => {
        let i = 0; while (i < n - 2 && x > T[i + 1][0]) i++;
        const [x0, y0] = T[i], [x1, y1] = T[i + 1], h = x1 - x0, t = max(0, min(1, (x - x0) / h)), t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * d[i] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * d[i + 1];
    };
}
/* u: 가운데 0 → 날개 끝 1 */
const lead = curve([[0, 2.12], [0.06, 2.08], [0.13, 1.92], [0.22, 1.54], [0.34, 1.06], [0.5, 0.58], [0.66, 0.18], [0.8, -0.24], [0.91, -0.76], [1, -1.6]]);
const trail = curve([[0, -1.72], [0.12, -1.7], [0.24, -1.5], [0.38, -1.2], [0.55, -1.02], [0.72, -1.0], [0.86, -1.16], [0.95, -1.4], [1, -1.64]]);
const rise = curve([[0, 0], [0.3, 0], [0.55, 0.05], [0.78, 0.2], [0.92, 0.38], [1, 0.5]]);
const thick = curve([[0, 0.42], [0.1, 0.405], [0.2, 0.35], [0.32, 0.25], [0.48, 0.165], [0.7, 0.115], [0.9, 0.06], [1, 0.004]]);
const COCK = { z: 0.02, rx: 0.52, rz: 0.86 };            // 조종석 구멍
/* 곡면 위의 한 점. v: 앞전 0 → 뒷전 1, side: 1 윗면 / -1 아랫면 */
function at(u, v, s, side, lift = 0, hole = true) {
    const z0 = lead(u), z = z0 + (trail(u) - z0) * v, x = u * W;
    const tail = 0.52 * (1 - smooth(0.08, 0.3, u)), f = max(pow(max(0, sin(PI * pow(min(1, v), 0.74))), 0.72), v > 0.55 ? tail * smooth(0.5, 0.8, v) : 0);
    const nose = -0.17 * (1 - v) * (1 - v) * (1 - smooth(0.05, 0.42, u));
    let y = H + rise(u) + nose + side * thick(u) * f * (side > 0 ? 1 : 0.62);
    if (hole && side > 0) { const r = sqrt((x / COCK.rx) ** 2 + ((z - COCK.z) / COCK.rz) ** 2); y -= 0.34 * (1 - smooth(0.72, 1.0, r)); }
    return [s * x, y + side * lift, z];
}
const vOf = (u, z) => { const a = lead(u); return (a - z) / (a - trail(u)); };
const onTop = (x, z, lift, hole) => { const u = abs(x) / W; return at(u, vOf(u, z), x < 0 ? -1 : 1, 1, lift, hole); };

/* ── 뼈 ── */
const BONES = [[0, 0, 0, -1], [0.66, H, -0.2, 0], [-0.66, H, -0.2, 0], [1.5, H + 0.12, -0.55, 1], [-1.5, H + 0.12, -0.55, 2], [1.02, 0.49, -0.62, 1], [-1.02, 0.49, -0.62, 2]];
const ENGINE = { x: 1.02, y: 0.49 };
function weigh(x) {                                      // 바깥으로 갈수록 날개 뼈를 따른다
    const a = abs(x), tip = smooth(1.15, 2.0, a), wing = smooth(0.5, 1.12, a) - tip, s = x > 0 ? 0 : 1;
    return [[0, 1 + s, 3 + s, 0], [1 - wing - tip, wing, tip, 0]];
}

/* ── 도형 ── */
let kit = null;
function shapes() {
    if (kit) return kit;
    const lists = { paint: [], silver: [], navy: [], glow: [], core: [] };
    /* bone: 뼈 번호. 없으면 자리마다 비율을 계산해 함께 휜다 */
    const add = (key, geo, bone) => {
        const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, si = [], sw = [];
        Object.keys(g.attributes).forEach(k => { if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); });
        for (let i = 0; i < P.count; i++) { const [a, w] = bone === undefined ? weigh(P.getX(i)) : [[bone, 0, 0, 0], [1, 0, 0, 0]]; si.push(...a); sw.push(...w); }
        g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
        lists[key].push(g);
    };
    /* 점들의 격자 → 매끈한 면 */
    const grid = (rows, flip, loop) => {
        const m = rows[0].length, idx = [];
        for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < (loop ? m : m - 1); k++) { const a = i * m + k, b = i * m + (k + 1) % m, c = a + m, d = b + m; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(idx); g.computeVertexNormals();
        return g;
    };
    const both = f => { f(1); f(-1); };
    /* 곡면에 얹는 무늬. path: [u, v 시작, v 끝] 들. 가장자리는 곡면 속으로 묻어 틈이 없다 */
    const patch = (key, path, side = 1, lift = 0.014) => {
        const a = curve(path.map(p => [p[0], p[1]])), b = curve(path.map(p => [p[0], p[2]])), u0 = path[0][0], u1 = path[path.length - 1][0], n = Math.ceil((u1 - u0) * 40), m = 7;
        both(s => add(key, grid(Array.from({ length: n + 1 }, (_, i) => { const u = u0 + (u1 - u0) * i / n, p = a(u), q = b(u); return Array.from({ length: m }, (_, k) => at(u, p + (q - p) * (k === 0 ? 0 : k === m - 1 ? 1 : (k - 1) / (m - 3) * 0.96 + 0.02), s, side, k === 0 || k === m - 1 ? -0.012 : lift)); }), (s > 0) === (side > 0))));
    };
    /* 원통형 부품. pr: [z, 반지름] 들 */
    const lathe = (pr, x, y, seg = 18) => new THREE.LatheGeometry(pr.map(([z, r]) => new THREE.Vector2(r, z)), seg).rotateX(PI / 2).translate(x, y, 0);
    const tube = (pts, r, seg = 7, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), pts.length * 2, r, seg, closed);

    // 몸체와 날개: 왼쪽 끝에서 오른쪽 끝까지 이어진 닫힌 곡면
    const N = 34, A = 20, B = 12, rows = [];
    for (let i = -N; i <= N; i++) {
        const t = abs(i) / N, u = t * (0.72 + 0.28 * t), s = i < 0 ? -1 : 1, row = [];
        for (let k = 0; k <= A; k++) row.push(at(u, 0.5 - 0.5 * cos(PI * pow(k / A, 0.92)), s, 1));
        for (let k = B; k > 0; k--) row.push(at(u, 0.5 - 0.5 * cos(PI * k / B), s, -1));
        rows.push(row);
    }
    add('paint', grid(rows, true, true));

    // 무늬: 은색 앞전, 남색 뒷날개, 그 사이를 흐르는 빛
    patch('silver', [[0.16, 0.13, 0.16], [0.24, 0.03, 0.27], [0.34, 0.03, 0.3], [0.5, 0.03, 0.31], [0.75, 0.03, 0.4], [0.93, 0.04, 0.52], [0.985, 0.2, 0.6]]);
    patch('glow', [[0.15, 0.24, 0.27], [0.2, 0.25, 0.37], [0.27, 0.3, 0.42], [0.35, 0.325, 0.395], [0.55, 0.335, 0.375], [0.75, 0.42, 0.455], [0.9, 0.52, 0.54]], 1, 0.018);
    patch('navy', [[0.4, 0.86, 0.9], [0.5, 0.64, 0.95], [0.7, 0.6, 0.95], [0.9, 0.68, 0.94], [0.97, 0.76, 0.86]]);
    patch('silver', [[0.17, 0.8, 0.83], [0.25, 0.72, 0.9], [0.36, 0.78, 0.92], [0.42, 0.88, 0.92]]);
    patch('navy', [[0.12, 0.14, 0.94], [0.3, 0.12, 0.93], [0.6, 0.14, 0.92], [0.95, 0.24, 0.84]], -1);

    // 코 위의 문양
    both(s => [[[0.03, 1.36], [0.13, 1.52], [0.24, 1.57], [0.33, 1.5]], [[0.03, 1.2], [0.12, 1.34], [0.2, 1.38], [0.28, 1.32]]].forEach(line => {
        const C = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z))), n = 10;
        add('glow', grid(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = C.getPoint(t), w = 0.05 * pow(sin(PI * (0.12 + t * 0.86)), 0.7); return [w, 0, -w].map((d, k) => onTop(s * p.x, p.z + d, k === 1 ? 0.022 : 0.014)); }), s > 0), 0);
    }));

    // 조종석: 어두운 바닥, 은색 테, 등받이 덮개
    add('navy', grid(Array.from({ length: 9 }, (_, i) => Array.from({ length: 28 }, (_, k) => { const a = k / 28 * PI * 2, r = 0.001 + i / 8 * 0.97; return onTop(cos(a) * r * COCK.rx + 1e-5, COCK.z + sin(a) * r * COCK.rz, 0.03); })), false, true), 0);
    const rim = (r, lift) => Array.from({ length: 32 }, (_, k) => { const a = k / 32 * PI * 2; return onTop(cos(a) * r * COCK.rx + 1e-5, COCK.z + sin(a) * r * COCK.rz, lift, false); });
    add('silver', tube(rim(1.03, 0), 0.045, 7, true), 0);
    const dome = (list, n = 14) => grid(list.map(([z, w, y, h]) => Array.from({ length: n + 1 }, (_, k) => { const a = PI * k / n; return [cos(a) * w, y + pow(sin(a), 0.8) * h, z]; })), false);
    const hump = curve([[-1.75, 0.02], [-1.45, 0.13], [-1.1, 0.3], [-0.85, 0.4], [-0.72, 0.36]]), wide = curve([[-1.75, 0.05], [-1.4, 0.19], [-1.0, 0.31], [-0.72, 0.36]]);
    add('paint', dome(Array.from({ length: 11 }, (_, i) => { const z = -1.75 + i / 10 * 1.03; return [z, wide(z), H + 0.12, hump(z) + 0.18]; })), 0);
    add('navy', new THREE.SphereGeometry(1, 16, 12).scale(0.3, 0.24, 0.07).translate(0, H + 0.42, -0.72), 0);

    // 지느러미 한 쌍과 꼬리
    const fin = (key, s, k, fat) => add(key, grid(Array.from({ length: 8 }, (_, i) => {
        const t = i / 7, h = 0.72 * k * t, z = -0.42 - (1 - k) * 0.42 - 1.0 * k * pow(t, 1.35), c = z + (1.2 + 0.24 * t * t) * k + (1 - k) * 0.98 + 0.012, w = (0.062 * (1 - t * 0.75) + 0.004) * fat, x = s * (0.6 + h * 0.34), y = H + 0.17 + (1 - k) * 0.24 + h;
        return Array.from({ length: 12 }, (_, j) => { const a = j / 12 * PI * 2; return [x + sin(a) * w, y, z - c / 2 + cos(a) * c / 2]; });
    }), true, true), 0);
    both(s => { fin('paint', s, 1, 1); fin('glow', s, 0.5, 1.5); });
    add('paint', grid(Array.from({ length: 12 }, (_, i) => { const t = i / 11, r = 0.2 * pow(1 - t, 0.75) + 0.004; return Array.from({ length: 12 }, (_, j) => { const a = j / 12 * PI * 2; return [cos(a) * r, H + 0.12 + t * t * 0.16 + sin(a) * r * 0.75, -1.35 - t * 1.35]; }); }), true, true), 0);

    // 뒤쪽 흡기구와 배 밑의 에너지 코어
    add('navy', new THREE.BoxGeometry(0.62, 0.24, 0.16).translate(0, H - 0.06, -1.72), 0);
    add('navy', new THREE.CapsuleGeometry(0.25, 1.7, 6, 16).rotateX(PI / 2).scale(1, 0.55, 1).translate(0, 0.53, 0.05), 0);
    add('core', new THREE.CapsuleGeometry(0.15, 1.6, 6, 14).rotateX(PI / 2).scale(1, 0.6, 1).translate(0, 0.43, 0.05), 0);

    // 좌우 엔진: 날개 뼈에 매달리고, 노즐은 따로 넓어진다
    both(s => {
        const w = s > 0 ? 1 : 2, x = s * ENGINE.x, y = ENGINE.y, nz = w + 4;
        add('navy', lathe([[-0.62, 0.15], [-0.62, 0.195], [-0.45, 0.225], [-0.1, 0.24], [0.2, 0.225], [0.42, 0.18], [0.42, 0.13]], x, y), w);
        add('silver', lathe([[0.14, 0.23], [0.18, 0.25], [0.42, 0.215], [0.51, 0.18], [0.49, 0.145], [0.42, 0.135]], x, y), w);
        add('glow', new THREE.SphereGeometry(1, 16, 12).scale(0.15, 0.15, 0.1).translate(x, y, 0.44), w);
        add('silver', new THREE.BoxGeometry(0.15, 0.24, 0.66).translate(x, y + 0.24, -0.1), w);
        add('silver', lathe([[-0.88, 0.185], [-0.89, 0.22], [-0.77, 0.23], [-0.62, 0.185]], x, y), nz);
        add('navy', lathe([[-0.88, 0.185], [-0.68, 0.155]], x, y), nz);
        add('core', new THREE.SphereGeometry(1, 16, 10).scale(0.155, 0.155, 0.08).translate(x, y, -0.76), nz);
        add('glow', new THREE.TorusGeometry(0.168, 0.02, 6, 22).translate(x, y, -0.87), nz);
    });

    // 바람막이 (비치므로 따로 그린다)
    const glass = grid(Array.from({ length: 9 }, (_, i) => Array.from({ length: 21 }, (_, k) => {
        const e = i / 8 * 1.12, a = -0.12 + k / 20 * (PI + 0.24), rx = COCK.rx * cos(e), rz = COCK.rz * cos(e), foot = onTop(cos(a) * COCK.rx * 0.99 + 1e-5, COCK.z + sin(a) * COCK.rz * 0.99, 0, false)[1];
        return [cos(a) * rx, foot + sin(e) * 0.5, COCK.z + sin(a) * rz * (1 - e * 0.05)];
    })), true);
    kit = { glass };
    Object.entries(lists).forEach(([k, l]) => { kit[k] = mergeGeometries(l); l.forEach(g => g.dispose()); });
    Object.values(kit).forEach(g => { g.userData.shared = true; });
    return kit;
}

/* cars.js 의 MODELS 가 부른다. T: { std, mat, dark, sit } 함께 쓰는 재질과 자리 */
export function buildManta(b, paint, tail, T) {
    const K = shapes();
    if (paint.userData.plain) { paint.metalness = 0.42; paint.roughness = 0.24; paint.envMapIntensity = 1.15; }       // 유광 메탈릭
    const glass = T.mat('mantaGlass', () => new THREE.MeshStandardMaterial({ color: 0x2a6cff, metalness: 0.35, roughness: 0.06, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 }));
    const mats = {
        paint, silver: T.std('mantaSilver', 0xd5ddeb, 0.55, 0.26), navy: T.std('mantaNavy', 0x101c4c, 0.45, 0.34, { side: THREE.DoubleSide }),
        glow: T.mat('mantaGlow', () => new THREE.MeshBasicMaterial({ color: CYAN })), core: T.mat('mantaCore', () => new THREE.MeshBasicMaterial({ color: 0x9df8ff }))
    };
    b.box(tail, 0.4, 0.075, 0.05, 0, H - 0.04, -1.8);                                     // 브레이크등
    b.seat = T.sit(0, 0.98, -0.22, 0.72);
    return {
        bike: true, hover: true, bank: true, wheels: [[ENGINE.x, 0.9, 0.4, 0.2], [ENGINE.x, -1.0, 0.4, 0.2]], style: 'neon', fire: 0x25c8ff, shadow: [5.6, 4.6],
        flame: [[ENGINE.x, ENGINE.y, -0.9], [-ENGINE.x, ENGINE.y, -0.9]],
        rig(chassis) {
            const root = new THREE.Group(), bones = BONES.map(() => new THREE.Bone());
            BONES.forEach(([x, y, z, p], i) => { const q = p < 0 ? [0, 0, 0] : BONES[p]; bones[i].position.set(x - q[0], y - q[1], z - q[2]); (p < 0 ? root : bones[p]).add(bones[i]); });
            root.updateMatrixWorld(true);
            const skeleton = new THREE.Skeleton(bones), still = new THREE.Matrix4();
            Object.entries(mats).forEach(([k, m]) => { const o = new THREE.SkinnedMesh(K[k], m); o.bind(skeleton, still); o.castShadow = k !== 'glow' && k !== 'core'; o.frustumCulled = false; root.add(o); });
            root.add(new THREE.Mesh(K.glass, glass));
            chassis.add(root);
            return motion(chassis, bones);
        }
    };
}

/* 움직임: 대기 부유 · 주행 물결 · 좌우 날개 엇갈림 · 활공 · 노즐 확장 · 착지 출렁임. 값은 모두 서서히 따라가 동작끼리 이어진다 */
function motion(chassis, B) {
    let t = Math.random() * 9, run = 0, turn = 0, glide = 0, boost = 0, drift = 0, bob = 0, bobV = 0, was = false;
    return (dt, o, u) => {
        const k = r => 1 - Math.exp(-dt * r), air = !!o.air;
        t += dt;
        run += (min(1, abs(o.speed) / 60) - run) * k(4);
        turn += (max(-1, min(1, u.steer / 0.42)) - turn) * k(8);
        glide += ((air ? 1 : 0) - glide) * k(air ? 5 : 7);
        boost += ((o.boost ? 1 : 0) - boost) * k(o.boost ? 12 : 5);
        drift += ((o.drift ? 1 : 0) - drift) * k(6);
        if (was && !air) bobV -= 3.4 * glide;                 // 착지: 살짝 눌렸다가 원래 높이로
        was = air;
        const h = min(dt, 0.04); bobV += (-90 * bob - 12 * bobV) * h; bob = max(-0.16, min(0.16, bob + bobV * h));
        const idle = 1 - run, wave = sin(t * 2.1) * 0.05 * idle + sin(t * 9) * 0.014 * run + sin(t * 3.4) * 0.05 * glide;
        [1, -1].forEach((s, i) => {
            const inner = B[1 + i], tip = B[3 + i], nozzle = B[5 + i], skew = turn * (0.13 + drift * 0.05);
            inner.rotation.z = s * (wave + 0.07 * glide - 0.03 * boost) - skew;            // 도는 쪽 날개는 내려가고 바깥 날개는 올라간다
            inner.rotation.y = s * (0.05 * boost - 0.1 * glide);                          // 활공할 때 앞으로 펼치고, 부스터 때 뒤로 접는다
            inner.rotation.x = -s * skew * 0.45;
            tip.rotation.z = s * (sin(t * 2.1 - 0.9) * 0.07 * idle + sin(t * 9 - 1) * 0.022 * run + sin(t * 3.4 - 0.8) * 0.08 * glide - 0.24 * glide) - skew * 0.8;
            tip.scale.x = 1 + 0.1 * glide;
            const open = 1 + boost * (0.32 + sin(t * 47 + i) * 0.03); nozzle.scale.set(open, open, 1 + boost * 0.35);
            const f = u.flames[i]; if (f && f.visible) f.position.y = ENGINE.y + (ENGINE.x - BONES[1][0]) * s * inner.rotation.z;
        });
        const roll = u.roll * 0.78 + sin(t * 1.3) * 0.018 * idle;
        chassis.rotation.z = roll;
        chassis.position.y = 0.06 + sin(t * 2.1 + 0.6) * (0.07 * idle + 0.025) + bob + abs(sin(roll)) * 1.28;       // 많이 기울어도 날개 끝이 바닥에 닿지 않는다
    };
}
