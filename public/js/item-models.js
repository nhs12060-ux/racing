// 아이템 3D 모델 12종과 아이템 상자. 한 번 만든 모양과 재질은 판이 바뀌어도 계속 다시 쓴다
import * as THREE from 'three';
import { P, mergeParts, canvasTex } from './world.js';
import { ITEM_IDS } from './item-data.js';

const keep = o => { o.userData.shared = true; return o; };         // disposeTree 가 지우지 않는다
const paint = keep(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0xffffff, shininess: 70 }));
const flat = keep(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0xbfe6ff, shininess: 110, flatShading: true }));
const glow = (color, opacity = 1, add = true) => keep(new THREE.MeshBasicMaterial({ color, transparent: opacity < 1 || add, opacity, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
const solid = color => keep(new THREE.MeshBasicMaterial({ color }));
const mesh = (parts, mat = paint) => new THREE.Mesh(keep(mergeParts(parts)), mat);
const raw = (geo, mat) => new THREE.Mesh(keep(geo), mat);
const group = (...m) => { const g = new THREE.Group(); g.add(...m); return g; };
const { PI } = Math;
/* 가장자리만 빛나는 막 (실드·유령) */
const rim = (color, power, base) => keep(new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 1 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 m = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-m.xyz); vP = position; gl_Position = projectionMatrix*m; }',
    fragmentShader: `uniform vec3 uC; uniform float uA; uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), ${power.toFixed(1)}); float s = .12 * smoothstep(.86, 1., sin(vP.y * 3.4 - uT * 5.)); gl_FragColor = vec4(uC * (f + ${base.toFixed(2)} + s), (f + ${base.toFixed(2)} + s) * uA); }`
}));

function starShape(r, k, pts = 5) {
    const s = new THREE.Shape();
    for (let i = 0; i < pts * 2; i++) { const a = PI / 2 + i * PI / pts, q = i % 2 ? r * k : r; if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(Math.cos(a) * q, Math.sin(a) * q); }
    s.closePath();
    return s;
}
const extrude = (shape, depth, bevel) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 14 }); g.translate(0, 0, -depth / 2); return g; };
const boltShape = () => { const s = new THREE.Shape(); [[0.25, 1.5], [-0.85, -0.2], [-0.12, -0.2], [-0.4, -1.5], [0.85, 0.32], [0.12, 0.32], [0.75, 1.5]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); s.closePath(); return s; };
const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 22);

/* 노면에 붙는 그림 (소용돌이·함정) */
function decal(size, draw) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d', { willReadFrequently: true }), size);
    return canvasTex(c);
}
const swirlTex = (a, b) => decal(256, (g, s) => {
    g.translate(s / 2, s / 2);
    const r = g.createRadialGradient(0, 0, 4, 0, 0, s / 2); r.addColorStop(0, '#fff'); r.addColorStop(0.25, a); r.addColorStop(0.8, b); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, s / 2, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { g.rotate(PI / 2); g.beginPath(); for (let i = 0; i < 40; i++) { const t = i / 40, q = 8 + t * s * 0.42, w = t * 3.4; g.lineWidth = 2 + t * 5; g.lineTo(Math.cos(w) * q, Math.sin(w) * q); } g.stroke(); }
});

const BUILD = {
    missile() {                                                    // 유선형 미사일
        const red = 0xf23b3b, body = [
            P(lathe([[0, -1.5], [0.36, -1.45], [0.46, -1.0], [0.5, 0], [0.47, 0.7], [0.36, 1.2], [0.18, 1.6], [0, 1.78]]), 0, 0, 0, { rx: PI / 2, color: 0xf4f7ff }),
            P(lathe([[0.485, 0.66], [0.365, 1.21], [0.19, 1.62], [0, 1.8]]), 0, 0, 0, { rx: PI / 2, color: red, sx: 1.03, sz: 1.03 }),
            P(new THREE.TorusGeometry(0.5, 0.05, 8, 24), 0, 0, 0.15, { color: 0x27355c }), P(new THREE.TorusGeometry(0.47, 0.05, 8, 24), 0, 0, -0.85, { color: 0xffc928 }),
            P(new THREE.CylinderGeometry(0.3, 0.38, 0.3, 16), 0, 0, -1.55, { rx: PI / 2, color: 0x39425e }), P(new THREE.SphereGeometry(0.15, 12, 8), 0, 0.42, 0.55, { color: 0x3fd0ff, sz: 1.5 })];
        const fin = new THREE.Shape(); fin.moveTo(0, 0); fin.lineTo(0.62, -0.28); fin.lineTo(0.62, -0.72); fin.lineTo(0, -0.55); fin.closePath();
        for (let i = 0; i < 4; i++) { const g = extrude(fin, 0.07, 0.015); g.rotateX(PI / 2); g.translate(0.42, 0, -0.72); g.rotateZ(PI / 4 + i * PI / 2); body.push(P(g, 0, 0, 0, { color: red })); }
        const f = raw(new THREE.ConeGeometry(0.3, 1.3, 12, 1, true).rotateX(-PI / 2).translate(0, 0, -2.3), glow(0xff9a2e, 0.9)); f.name = 'flame';
        return group(mesh(body), f);
    },
    bolt() {                                                       // 빛나는 전기 에너지
        const core = raw(extrude(boltShape(), 0.3, 0.07), solid(0xffe14a)), aura = raw(extrude(boltShape(), 0.34, 0.26), glow(0xffb300, 0.4)), ring = raw(new THREE.TorusGeometry(1.55, 0.045, 6, 40), glow(0x9fe8ff, 0.9)), ring2 = ring.clone();
        ring.rotation.x = 1.15; ring2.rotation.set(1.9, 0.6, 0); ring.name = ring2.name = 'spin';
        return group(core, aura, ring, ring2);
    },
    bomb() {                                                       // 둥근 에너지 코어
        const parts = [];
        for (let i = 0; i < 3; i++) parts.push(P(new THREE.TorusGeometry(1.12, 0.11, 8, 30), 0, 0, 0, { ry: i * PI / 3, color: 0x3a2a66 }));
        parts.push(P(new THREE.TorusGeometry(1.12, 0.14, 8, 30), 0, 0, 0, { rx: PI / 2, color: 0x5a3fa0 }));
        [1, -1].forEach(s => parts.push(P(new THREE.CylinderGeometry(0.3, 0.42, 0.28, 16), 0, s * 1.12, 0, { color: 0xffc928, rx: s < 0 ? PI : 0 })));
        const core = raw(new THREE.SphereGeometry(0.82, 24, 16), solid(0xd05cff)), halo = raw(new THREE.SphereGeometry(1.02, 20, 14), glow(0x8a2bff, 0.45));
        core.name = 'pulse';
        return group(mesh(parts), core, halo);
    },
    snow() {                                                       // 눈 결정이 박힌 눈덩이
        const g = new THREE.IcosahedronGeometry(1.25, 3), a = g.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const n = Math.sin(v.x * 4.1) * Math.sin(v.y * 3.7 + 1) * Math.sin(v.z * 4.4 + 2); v.multiplyScalar(1 + n * 0.07); a.setXYZ(i, v.x, v.y, v.z); }
        const parts = [P(g, 0, 0, 0, { grad: [-1.3, 1.1, 0xa9d4f5, 0xffffff] })], flake = [], up = new THREE.Vector3(0, 0, 1);
        [[0, 0.35, 1], [1, 0.3, -0.2], [-0.9, 0.5, 0.1], [0.1, 0.2, -1], [0.1, 1, 0.1]].forEach(d => {          // 여섯 갈래 결정
            const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(...d).normalize());
            for (let k = 0; k < 3; k++) { const b = new THREE.BoxGeometry(1.05, 0.1, 0.1); b.rotateZ(k * PI / 3); b.translate(0, 0, 1.28); b.applyQuaternion(q); flake.push(P(b, 0, 0, 0, { color: 0x4db8ff })); for (const s of [1, -1]) { const t = new THREE.BoxGeometry(0.3, 0.07, 0.08); t.translate(s * 0.34, 0, 0); t.rotateZ(PI / 2 + k * PI / 3); t.translate(0, 0, 1.29); t.applyQuaternion(q); flake.push(P(t, 0, 0, 0, { color: 0x8fd4ff })); } }
        });
        return group(mesh(parts), mesh(flake));
    },
    shield() {                                                     // 투명한 구형 보호막
        const s = raw(new THREE.SphereGeometry(1.35, 32, 20), rim(0x4fc3ff, 1.6, 0.14)), w = raw(new THREE.IcosahedronGeometry(1.37, 1), keep(new THREE.MeshBasicMaterial({ color: 0x9fe4ff, wireframe: true, transparent: true, opacity: 0.4, depthWrite: false })));
        const badge = new THREE.Shape(); badge.moveTo(0, 0.7); badge.quadraticCurveTo(0.35, 0.55, 0.6, 0.52); badge.quadraticCurveTo(0.62, -0.25, 0, -0.72); badge.quadraticCurveTo(-0.62, -0.25, -0.6, 0.52); badge.quadraticCurveTo(-0.35, 0.55, 0, 0.7);
        return group(mesh([P(extrude(badge, 0.16, 0.06), 0, 0, 0, { grad: [-0.7, 0.7, 0x1668e8, 0x6fd6ff] })]), s, w);
    },
    super() {                                                      // 에너지 캡슐
        const cap = 0x2b3557, parts = [P(lathe([[0, -1.45], [0.5, -1.4], [0.62, -1.15], [0.62, -0.75], [0.52, -0.7]]), 0, 0, 0, { color: cap }), P(lathe([[0.52, 0.7], [0.62, 0.75], [0.62, 1.15], [0.5, 1.4], [0, 1.45]]), 0, 0, 0, { color: cap }),
            P(new THREE.TorusGeometry(0.63, 0.07, 8, 24), 0, 0.92, 0, { rx: PI / 2, color: 0xff7a1a }), P(new THREE.TorusGeometry(0.63, 0.07, 8, 24), 0, -0.92, 0, { rx: PI / 2, color: 0xff7a1a })];
        for (let i = 0; i < 3; i++) parts.push(P(new THREE.CylinderGeometry(0.055, 0.055, 1.5, 6), Math.cos(i * 2.094) * 0.56, 0, Math.sin(i * 2.094) * 0.56, { color: 0xd8e2ff }));
        const core = raw(new THREE.CylinderGeometry(0.4, 0.4, 1.4, 18), solid(0xffa02e)), halo = raw(new THREE.CylinderGeometry(0.54, 0.54, 1.45, 18, 1, true), glow(0xff5a1a, 0.55)), g = group(mesh(parts), core, halo);
        core.name = 'pulse'; g.rotation.z = -0.5;
        return group(g);
    },
    warp() {                                                       // 회전하는 포털
        const ring = mesh([P(new THREE.TorusGeometry(1.25, 0.16, 10, 40), 0, 0, 0, { color: 0x4a35b8 }), ...[0, 1, 2, 3, 4, 5].map(i => P(new THREE.OctahedronGeometry(0.24), Math.cos(i * PI / 3) * 1.27, Math.sin(i * PI / 3) * 1.27, 0, { color: 0x9ff0ff }))]);
        const disc = raw(new THREE.CircleGeometry(1.2, 32), keep(new THREE.MeshBasicMaterial({ map: swirlTex('#b79bff', 'rgba(70,40,220,.85)'), transparent: true, side: THREE.DoubleSide, depthWrite: false })));
        disc.name = 'spinz';
        return group(ring, disc);
    },
    magnet() {                                                     // 금속 재질의 미래형 자석
        const s = new THREE.Shape(); s.moveTo(-1.1, -1.1); s.lineTo(-1.1, 0.1); s.absarc(0, 0.1, 1.1, PI, 0, true); s.lineTo(1.1, -1.1); s.lineTo(0.5, -1.1); s.lineTo(0.5, 0.1); s.absarc(0, 0.1, 0.5, 0, PI, false); s.lineTo(-0.5, -1.1); s.closePath();
        const tip = x => P(new THREE.BoxGeometry(0.66, 0.5, 0.66), x, -1.12, 0, { grad: [-1.4, -0.85, 0xaab6cf, 0xffffff] });
        const body = mesh([P(extrude(s, 0.42, 0.07), 0, 0, 0, { grad: [-1.1, 1.3, 0xc3123f, 0xff5c8a] }), tip(-0.8), tip(0.8), P(new THREE.TorusGeometry(0.82, 0.06, 6, 24, PI), 0, 0.12, 0.29, { color: 0x9ff0ff }), P(new THREE.TorusGeometry(0.82, 0.06, 6, 24, PI), 0, 0.12, -0.29, { color: 0x9ff0ff })]);
        const arc = raw(new THREE.TorusGeometry(0.8, 0.06, 6, 20, PI), glow(0x6fe3ff, 0.95)); arc.position.y = -1.42; arc.rotation.x = PI; arc.name = 'pulse';
        return group(body, arc);
    },
    ghost() {                                                      // 반투명한 에너지 형상
        const g = lathe([[0, 1.35], [0.45, 1.25], [0.82, 0.9], [0.98, 0.35], [1.0, -0.4], [1.12, -1.05]]), a = g.attributes.position;
        for (let i = 0; i < a.count; i++) if (a.getY(i) < -0.9) { const w = Math.atan2(a.getZ(i), a.getX(i)); a.setY(i, -1.0 - 0.28 * Math.cos(w * 6)); }
        g.computeVertexNormals();
        const skin = raw(g, keep(new THREE.MeshPhongMaterial({ color: 0xdfe9ff, emissive: 0x6f86c8, transparent: true, opacity: 0.62, side: THREE.DoubleSide, shininess: 90 }))), veil = raw(g.clone().scale(1.08, 1.05, 1.08), rim(0x9fc4ff, 1.8, 0.05));
        const face = mesh([[-0.33], [0.33]].map(([x]) => P(new THREE.SphereGeometry(0.17, 12, 10), x, 0.5, 0.82, { color: 0x1a2350, sy: 1.45, sz: 0.5 })).concat(P(new THREE.SphereGeometry(0.13, 12, 8), 0, 0.12, 0.95, { color: 0x1a2350, sz: 0.5 }), P(new THREE.SphereGeometry(0.2, 10, 8), -1.05, 0.1, 0.35, { color: 0xc9d9ff }), P(new THREE.SphereGeometry(0.2, 10, 8), 1.05, 0.1, 0.35, { color: 0xc9d9ff })));
        return group(skin, veil, face);
    },
    slick() {                                                      // 바닥에 설치되는 함정
        const parts = [P(new THREE.CylinderGeometry(1.25, 1.45, 0.18, 8), 0, 0.09, 0, { color: 0x27355c }), P(new THREE.TorusGeometry(1.3, 0.08, 6, 8), 0, 0.17, 0, { rx: PI / 2, rz: PI / 8, color: 0xffc928 })];
        for (let i = 0; i < 4; i++) parts.push(P(new THREE.ConeGeometry(0.16, 0.4, 4), Math.cos(i * PI / 2 + 0.4) * 1.32, 0.28, Math.sin(i * PI / 2 + 0.4) * 1.32, { color: 0x2ee6a0 }));
        const goo = raw(new THREE.SphereGeometry(1.08, 24, 8, 0, PI * 2, 0, PI / 2), keep(new THREE.MeshPhongMaterial({ color: 0x1fd08f, emissive: 0x0a7a55, specular: 0xffffff, shininess: 160, transparent: true, opacity: 0.88 })));
        goo.scale.y = 0.24; goo.position.y = 0.16;
        return group(mesh(parts), goo);
    },
    ice() {                                                        // 푸른 결정체
        const c = (r, h, x, y, z, rx, rz) => [new THREE.CylinderGeometry(r * 0.02, r, h * 0.42, 6).translate(0, h * 0.5, 0), new THREE.CylinderGeometry(r, r * 0.72, h * 0.58, 6)].map(g => P(g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz))), x, y, z, { grad: [-1.2, 1.7, 0x1f7be8, 0xe6f8ff] }));
        const m = mesh([...c(0.52, 2.3, 0, 0, 0, 0, 0), ...c(0.34, 1.5, 0.62, -0.35, 0.1, 0, -0.55), ...c(0.34, 1.4, -0.62, -0.4, 0.05, 0.1, 0.6), ...c(0.28, 1.2, 0.1, -0.45, 0.6, 0.6, 0), ...c(0.28, 1.1, -0.1, -0.45, -0.6, -0.6, 0)], flat), h = raw(new THREE.IcosahedronGeometry(1.5, 1), rim(0x66c8ff, 2.2, 0));
        return group(m, h);
    },
    star() {                                                       // 빛나는 별 장식
        const body = mesh([P(extrude(starShape(1.35, 0.52), 0.34, 0.16), 0, 0, 0, { grad: [-1.2, 1.4, 0xffa000, 0xfff06a] }), ...[-0.3, 0.3].flatMap(x => [1, -1].map(s => P(new THREE.SphereGeometry(0.11, 10, 8), x, 0.12, 0.35 * s, { color: 0x3a2200, sy: 1.7 })))]);
        const aura = raw(extrude(starShape(1.72, 0.5), 0.2, 0.1), glow(0xffd34a, 0.38)); aura.name = 'pulse';
        return group(body, aura);
    }
};
const made = {};
/* 모델 한 벌. 모양은 함께 쓰고 자리만 따로 가진다 */
export function itemModel(id) { return (made[id] = made[id] || BUILD[id]()).clone(); }
/* 돌고 고동치는 부분 */
export function animateModel(g, t) {
    g.traverse(o => {
        if (o.name === 'pulse') { o.scale.setScalar(1 + 0.1 * Math.sin(t * 7)); }
        else if (o.name === 'spin') o.rotation.z = t * 2.4 * (o.rotation.y ? -1 : 1);
        else if (o.name === 'spinz') o.rotation.z = -t * 3;
        else if (o.name === 'flame') o.scale.z = 0.8 + 0.35 * Math.sin(t * 50);
        if (o.material && o.material.uniforms && o.material.uniforms.uT) o.material.uniforms.uT.value = t;
    });
}

/* ───────── 아이템 상자: 물음표가 빛나는 투명한 보석 상자 ───────── */
let boxKit = null;
export function boxModel() {
    if (boxKit) return boxKit;
    const tex = decal(256, (g, s) => {
        const b = g.createLinearGradient(0, 0, s, s); b.addColorStop(0, '#38d0ff'); b.addColorStop(0.5, '#6a7bff'); b.addColorStop(1, '#ff6fd0');
        g.fillStyle = b; g.fillRect(0, 0, s, s);
        g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(s * 0.75, 0); g.lineTo(0, s * 0.75); g.fill();
        g.lineWidth = 20; g.strokeStyle = '#fff'; g.strokeRect(10, 10, s - 20, s - 20);
        g.font = '900 190px "Noto Sans KR", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 22; g.lineJoin = 'round'; g.strokeStyle = '#2a2f9c'; g.strokeText('?', s / 2, s / 2 + 12); g.fillStyle = '#ffe94a'; g.fillText('?', s / 2, s / 2 + 12);
    });
    const halo = decal(128, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(190,235,255,.95)'); r.addColorStop(0.45, 'rgba(110,150,255,.4)'); r.addColorStop(1, 'rgba(90,90,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); });
    boxKit = {
        cube: keep(new THREE.BoxGeometry(2.5, 2.5, 2.5)), cubeMat: keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.93 })),
        ring: keep(new THREE.PlaneGeometry(6.4, 6.4).rotateX(-PI / 2)), ringMat: keep(new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }))
    };
    return boxKit;
}

/* ───────── 슬롯 아이콘: 위의 3D 모델을 그대로 찍는다 ───────── */
let icons = null;
export function itemIcons(renderer) {
    if (icons) return icons;
    const S = 144, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50), rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }), buf = new Uint8Array(S * S * 4);
    const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(3, 5, 6);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6a7ab0, 2.1), sun);
    const back = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(), out = {};
    const curve = Array.from({ length: 256 }, (_, i) => { const v = i / 255; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); });
    ITEM_IDS.forEach(id => {
        const m = itemModel(id);
        m.updateMatrixWorld(true); m.rotation.set({ slick: 0.75, missile: -0.35, warp: 0.1 }[id] ?? 0.22, { missile: 0.95, warp: 0.45, star: -0.25, bolt: -0.35, ghost: -0.2, magnet: -0.4 }[id] ?? 0.35, id === 'missile' ? 0.35 : 0);
        m.traverse(o => { if (o.name === 'flame') o.scale.setScalar(0.001); });
        scene.add(m);
        const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2;
        cam.position.set(c.x, c.y, c.z + r / Math.sin(14 * PI / 180) * 0.86); cam.lookAt(c);
        renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam);
        renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
        scene.remove(m);
        const cv = document.createElement('canvas'); cv.width = cv.height = S;
        const g = cv.getContext('2d'), im = g.createImageData(S, S);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const s = ((S - 1 - y) * S + x) * 4, d = (y * S + x) * 4, a = Math.max(buf[s + 3], buf[s], buf[s + 1], buf[s + 2]) || 1;      // 더하기 섞기로 그린 빛도 보이게
            for (let k = 0; k < 3; k++) im.data[d + k] = curve[Math.min(255, Math.round(buf[s + k] * 255 / a))];
            im.data[d + 3] = a > 1 ? a : 0;
        }
        g.putImageData(im, 0, 0);
        out[id] = cv.toDataURL();
    });
    renderer.setRenderTarget(back); renderer.setClearColor(color, alpha);
    rt.dispose();
    return (icons = out);
}
