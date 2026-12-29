// 상대 차를 가볍게 그리기: 차 한 대(삼각형 4만~6만 개, 부품 20여 개)를 한 덩어리의 간단한 모양으로 줄여 둔다
// ─────────────────────────────────────────────────────────────
// 가까울 때: 원래 차를 그대로 그리고, 그림자만 간단한 모양이 대신 드리운다 (차는 그림자를 받지 않아 겉모습은 같다)
// 멀 때: 차체와 바퀴 대신 간단한 모양만 그린다. 부스터 불꽃·이름표·바닥 그늘은 그대로 둔다
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';

const CELL = 0.115;                                      // 이 크기 안의 점들을 하나로 모은다
const FAR = 55, NEAR = 49;                               // 멀어질 때와 다가올 때의 경계를 달리해 깜빡이지 않게 한다
const V = new THREE.Vector3(), M = new THREE.Matrix4();
const caster = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });      // 화면에는 안 보이고 그림자만 만든다
const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
caster.userData.shared = solid.userData.shared = true;

/* 가까운 점끼리 합쳐 삼각형을 줄인다. 재질 색은 점 색으로 옮긴다 */
function simplify(parts, base) {
    const at = new Map(), tints = new Map(), pos = [], col = [], cnt = [], idx = [], seen = new Set(), inv = new THREE.Matrix4().copy(base.matrixWorld).invert();
    parts.forEach(o => {
        const g = o.geometry, P = g.attributes.position, vc = o.material.vertexColors && g.attributes.color, c = o.material.color || { r: 1, g: 1, b: 1 }, id = new Int32Array(P.count);
        const hex = c.getHex ? c.getHex() : 0;
        if (!tints.has(hex)) tints.set(hex, tints.size);
        const tint = tints.get(hex);
        M.multiplyMatrices(inv, o.matrixWorld);
        for (let i = 0; i < P.count; i++) {
            if (o.isSkinnedMesh) o.getVertexPosition(i, V); else V.fromBufferAttribute(P, i);
            V.applyMatrix4(M);
            const key = (((tint * 512 + Math.round(V.x / CELL) + 256) * 512) + Math.round(V.y / CELL) + 256) * 512 + Math.round(V.z / CELL) + 256;     // 문자열보다 훨씬 빠르다
            let k = at.get(key);
            if (k === undefined) { k = cnt.length; at.set(key, k); cnt.push(0); pos.push(0, 0, 0); col.push(0, 0, 0); }
            id[i] = k; cnt[k]++;
            pos[k * 3] += V.x; pos[k * 3 + 1] += V.y; pos[k * 3 + 2] += V.z;
            col[k * 3] += c.r * (vc ? vc.getX(i) : 1); col[k * 3 + 1] += c.g * (vc ? vc.getY(i) : 1); col[k * 3 + 2] += c.b * (vc ? vc.getZ(i) : 1);
        }
        const I = g.index, n = I ? I.count : P.count;
        for (let i = 0; i < n; i += 3) {
            const a = id[I ? I.getX(i) : i], b = id[I ? I.getX(i + 1) : i + 1], d = id[I ? I.getX(i + 2) : i + 2];
            if (a === b || b === d || a === d) continue;
            const lo = Math.min(a, b, d), hi = Math.max(a, b, d), key = (lo * 65536 + (a + b + d - lo - hi)) * 65536 + hi;
            if (seen.has(key)) continue;
            seen.add(key); idx.push(a, b, d);
        }
    });
    cnt.forEach((n, k) => { for (let j = 0; j < 3; j++) { pos[k * 3 + j] /= n; col[k * 3 + j] /= n; } });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
}

/* 같은 차는 다음 레이스에서 다시 쓴다. 너무 쌓이면 비운다 (쓰는 중이던 것은 그래픽 쪽에 저절로 다시 올라간다) */
const made = new Map();
function lowOf(key, parts, base) {
    if (made.has(key)) return made.get(key);
    if (made.size >= 32) { made.forEach(g => g.dispose()); made.clear(); }
    const g = simplify(parts, base);
    g.userData.shared = true;
    made.set(key, g);
    return g;
}

export class CarLod {
    /* car: buildCar() 가 돌려준 것. 아직 움직이기 전에 만든다. key: 차·색·캐릭터 */
    constructor(car, key) {
        const u = car.userData, body = u.chassis.parent, parts = [];
        this.car = car;
        this.full = [...u.chassis.children.filter(o => !u.flames.includes(o)), ...u.wheels.filter(w => w.parent === body)];
        car.updateMatrixWorld(true);
        this.full.forEach(top => top.traverse(o => { if (o.isMesh && !o.material.transparent) { parts.push(o); o.castShadow = false; } }));
        this.low = new THREE.Mesh(lowOf(key, parts, body), caster);
        this.low.castShadow = true;
        body.add(this.low);
        this.far = false;
    }
    /* ghost: 아이템 효과로 반투명한 동안에는 재질이 바뀌어 있으므로 손대지 않는다 */
    update(cam, shadows, ghost) {
        if (ghost) return;
        const d = this.car.position.distanceTo(cam.position), far = d > (this.far ? NEAR : FAR);
        if (far !== this.far) { this.far = far; this.full.forEach(o => { o.visible = !far; }); this.low.material = far ? solid : caster; }
        this.low.visible = far || shadows;
    }
}
