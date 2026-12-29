// 펫 화면의 무대: 빛나는 받침대 위에서 펫을 돌려 보고, 확대하고, 동작을 미리 본다. 목록에 쓰는 작은 그림도 여기서 찍는다
import * as THREE from 'three';
import { PETS, unpackPet } from './pet-data.js';
import { buildPet } from './pet-models.js';
import { PetMotion } from './pet-motion.js';
import { ParticleSystem } from './world.js';
import { PetGlow, skillBits, sparkleRate, rarityColor } from './pet-fx.js';

const { sin, cos, PI, max, min, exp } = Math;
/* 미리 보기 동작: 이름과 길이(초) */
export const PREVIEWS = { skill: ['능력', 1.5], run: ['주행', 3.6], jump: ['점프', 2.7], boost: ['부스터', 3], get: ['아이템', 1], hit: ['피격', 1.1], cheer: ['완주', 4.8] };
const CONFETTI = [[1, 0.35, 0.45], [1, 0.85, 0.2], [0.35, 0.9, 0.45], [0.35, 0.65, 1], [0.85, 0.5, 1]];

function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function createPetStage() {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
    scene.background = canvas(512, 512, (g, w, h) => { const r = g.createRadialGradient(w * 0.42, h * 0.5, 20, w * 0.42, h * 0.5, w * 0.8); r.addColorStop(0, '#5fb0ff'); r.addColorStop(0.4, '#2f78ea'); r.addColorStop(1, '#0f3aa6'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
    scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x7f8fd8, 2.1));
    const sun = new THREE.DirectionalLight(0xfff3df, 2.6); sun.position.set(-2.6, 5.5, 4.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { near: 1, far: 14, left: -2, right: 2, top: 2.4, bottom: -1.6 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
    const back = new THREE.DirectionalLight(0x8fd0ff, 1.5); back.position.set(3, 2.5, -4);
    scene.add(sun, back);

    /* 희귀도 고리: 희귀할수록 밝고, 전설은 두 겹으로 돈다 */
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const rings = [0.5, 0.43].map((r, i) => { const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.025, 60, 1, 0, PI * (i ? 1.5 : 1.7)).rotateX(-PI / 2), ringMat); m.position.y = 0.012 + i * 0.004; scene.add(m); return m; });
    let rarity = 1, tint = [1, 1, 1], halo = null;
    /* 받침대 */
    const std = (color, roughness, metalness, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
    const add = (g, m, y, parent = scene) => { const o = new THREE.Mesh(g, m); o.position.y = y; parent.add(o); return o; };
    const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 72);
    const base = new THREE.Group(); base.scale.set(0.84, 1, 0.84); scene.add(base);
    add(lathe([[0, 0], [0.98, 0], [1.06, -0.035], [1.1, -0.08], [1.1, -0.13]]), std(0xa9c2f2, 0.35, 0.15), 0, base).receiveShadow = true;
    add(lathe([[1.1, -0.13], [1.34, -0.15], [1.4, -0.2], [1.4, -0.3], [1.3, -0.36], [0, -0.36]]), std(0x55699f, 0.42, 0.25), 0, base).receiveShadow = true;
    const glow = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    add(new THREE.TorusGeometry(0.93, 0.022, 10, 90).rotateX(PI / 2), glow(0xc9f1ff), 0.004, base); add(new THREE.TorusGeometry(1.115, 0.018, 8, 90).rotateX(PI / 2), glow(0x5fd0ff), -0.13, base); add(new THREE.TorusGeometry(0.62, 0.009, 8, 80).rotateX(PI / 2), glow(0x8fdcff), 0.004, base);
    for (let i = 0; i < 6; i++) { const a = i * PI / 3, m = add(new THREE.BoxGeometry(0.3, 0.035, 0.03), glow(0xffcf4a), -0.25, base); m.position.x = sin(a) * 1.395; m.position.z = cos(a) * 1.395; m.rotation.y = a; }
    /* 빛기둥과 떠다니는 발자국 */
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.78, 1.25, 64, 1, true), new THREE.MeshBasicMaterial({ map: canvas(4, 128, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(160,225,255,0)'); r.addColorStop(1, 'rgba(160,225,255,.55)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, opacity: 0.5 }));
    beam.position.y = 0.625; scene.add(beam);
    const pawMat = new THREE.SpriteMaterial({ map: canvas(128, 128, g => { g.fillStyle = '#fff'; [[64, 82, 30, 24, 0], [24, 54, 13, 17, -0.4], [48, 30, 13, 18, -0.1], [80, 30, 13, 18, 0.1], [104, 54, 13, 17, 0.4]].forEach(p => { g.beginPath(); g.ellipse(...p, 0, 7); g.fill(); }); }), transparent: true, opacity: 0.16, depthWrite: false });
    const paws = Array.from({ length: 12 }, (_, i) => { const s = new THREE.Sprite(pawMat); s.userData = { x: ((i * 37) % 100 / 100 - 0.5) * 9, y: (i * 0.618 % 1) * 6 - 2.4, v: 0.1 + (i % 4) * 0.04, r: (i % 5 - 2) * 0.3 }; s.scale.setScalar(0.35 + (i % 3) * 0.16); scene.add(s); return s; });
    const uniforms = { uScale: { value: 500 } }, spark = new ParticleSystem(180, true, uniforms), smoke = new ParticleSystem(220, false, uniforms);
    scene.add(spark.points, smoke.points);

    let pet = null, motion = null, key = '', play = '', left = 0, hopIn = 2.4, t = 0, drag = 0, spinV = 0, tilt = 0.16, zoom = 1, zoomTo = 1, fx = 0, y = 0;
    const inp = { speed: 0, air: false, vy: 0, boost: false, cheer: false, turn: 0 }, j = () => Math.random() - 0.5;
    const api = {
        scene, camera,
        show(id, skin) {
            const k = id + '/' + skin;
            if (k === key) return;
            const same = pet && pet.userData.id === id;
            key = k;
            if (pet) pet.userData.dispose();
            if (halo) halo.dispose();
            pet = buildPet(id, skin, 0); scene.add(pet); halo = new PetGlow(pet);
            rarity = PETS[id].rarity; tint = rarityColor(rarity); ringMat.color.fromArray(tint); ringMat.opacity = [0, 0, 0.3, 0.55, 0.8][rarity]; rings[1].visible = rarity > 3;
            if (!same) { motion = null; play = ''; drag = -0.35; spinV = 0; y = 0; }
            const old = motion; motion = new PetMotion(pet);
            if (old) { motion.t = old.t; motion.ph = old.ph; }
            if (!same && rarity > 2) { motion.play(rarity > 3 ? 'trick' : 'get'); hopIn = 3; }              // 영웅·전설은 등장도 특별하게
            for (let i = 0; i < 12; i++) spark.emit(j() * 1.2, 0.3 + Math.random() * 0.9, j() * 1.2, j() * 0.012, 0.008, j() * 0.012, 34, 0.1, ...PETS[id].trail, 0.9, -0.5, 0);
        },
        hide() { if (halo) halo.dispose(); if (pet) pet.userData.dispose(); pet = motion = halo = null; key = ''; },
        play(name) {
            if (!motion) return;
            hopIn = 3.4;
            if (PREVIEWS[name]) { play = name; left = PREVIEWS[name][1]; }
            if (name in motion.once) motion.play(name);
            if (name === 'skill') { halo.show(); skillBits(pet.userData.id, smoke, smoke, 0, 0, 0, 0.75); }
        },
        /* 하트(쓰다듬기)·별(성장) 뿌리기 */
        hearts(n = 7) { for (let i = 0; i < n; i++) smoke.emit(j() * 0.7, 0.75 + Math.random() * 0.4, 0.2 + j() * 0.3, j() * 0.006, 0.011, 0, 50, 0.1, 1, 0.45, 0.62, 0.95, -0.1, 0); },
        grow() { this.play('skill'); motion.play('trick'); for (let i = 0; i < 34; i++) { const a = i * 0.6; smoke.emit(cos(a) * 0.55, 0.05 + i * 0.012, sin(a) * 0.55, cos(a) * 0.004, 0.014, sin(a) * 0.004, 58, 0.09, 1, 0.84, 0.3, 1, -0.2, 0); } },
        get playing() { return play; },
        rotate(dx, dy = 0) { drag += dx * 0.011; spinV = dx * 0.35; tilt = max(-0.12, min(0.75, tilt + dy * 0.005)); },
        zoom(k) { zoomTo = max(0.52, min(1.45, zoomTo * k)); },
        /* area: 창에 가려지지 않은 화면 영역 (픽셀) */
        update(dt, w, h, area) {
            t += dt;
            if (!pet) return;
            if (play && (left -= dt) <= 0) play = '';
            const vis = Math.min(area.h / h, area.w / h * 0.95), R = 4.5 / max(0.3, vis) * (zoom += (zoomTo - zoom) * (1 - exp(-dt * 9)));
            spinV *= exp(-dt * 4); drag += spinV * dt;
            const a = drag + sin(t * 0.35) * 0.1, look = 0.43 + (zoom < 1 ? (1 - zoom) * 0.6 : 0);
            camera.position.set(-sin(a) * cos(tilt) * R, look + sin(tilt) * R, cos(a) * cos(tilt) * R); camera.lookAt(0, look, 0);
            camera.aspect = w / h; camera.setViewOffset(w, h, w / 2 - (area.x + area.w / 2), h / 2 - (area.y + area.h / 2), w, h);
            uniforms.uScale.value = h * (window.devicePixelRatio || 1) / (2 * Math.tan(15 * PI / 180));
            /* 동작 */
            if (!play && (hopIn -= dt) < 0) { motion.play('hop'); hopIn = 3.4 + Math.random() * 2; }
            const run = play === 'run' || play === 'boost', jt = play === 'jump' ? (PREVIEWS.jump[1] - left) % 0.9 : 1, air = jt < 0.62, was = y;
            y = air ? 4 * 0.62 * (jt / 0.62) * (1 - jt / 0.62) : 0;
            Object.assign(inp, { speed: play === 'run' ? 0.75 + 0.35 * min(1, (PREVIEWS.run[1] - left) / 2) : run ? 1.15 : 0, air, vy: air ? (y - was) / dt * 6 : 0, boost: play === 'boost', cheer: play === 'cheer', turn: run ? sin(t * 1.3) * 0.25 : 0 });
            motion.update(dt, inp); halo.update(dt);
            rings[0].rotation.y = t * 0.7; rings[1].rotation.y = -t * 1.1;
            if (Math.random() < dt * sparkleRate(rarity) * 2) smoke.emit(j() * 1.3, 0.15 + Math.random() * 1, j() * 0.9, 0, 0.004, 0, 50, 0.055, ...tint, 0.9, -0.3, 0);
            pet.position.y = y;
            fx += dt * (play === 'boost' ? 42 : play === 'cheer' ? 26 : 0);
            while (fx >= 1) {
                fx -= 1;
                if (play === 'boost') smoke.emit(j() * 0.5, 0.2 + Math.random() * 0.65, -0.3 + j() * 0.2, j() * 0.004, 0, -0.045, 24, 0.13, ...PETS[pet.userData.id].trail, 0.75, -0.5, 0);
                else smoke.emit(j() * 1.9, 1.25 + Math.random() * 0.4, j() * 1.4, j() * 0.012, 0.014, j() * 0.012, 66, 0.075, ...CONFETTI[Math.floor(Math.random() * 5)], 1, 0, 0.0009);
            }
            if (motion.step && play === 'run') for (let i = 0; i < 3; i++) smoke.emit(j() * 0.3, 0.05, -0.12, j() * 0.012, 0.007, -0.018, 26, 0.22, 1, 1, 1, 0.55, 1.4, 0);
            if (Math.random() < dt * 5) { const b = Math.random() * 6.28; spark.emit(sin(b) * 0.78, 0.02, cos(b) * 0.78, 0, 0.007, 0, 70, 0.06, 0.7, 0.92, 1, 0.8, -0.3, 0); }
            spark.update(dt * 60); smoke.update(dt * 60);
            beam.material.opacity = 0.3 + sin(t * 2) * 0.06; base.rotation.y = t * 0.12;
            paws.forEach(p => { const u = p.userData; u.y += u.v * dt; if (u.y > 3.4) u.y = -2.6; V.set(u.x + sin(t * 0.4 + u.x) * 0.2, u.y, -5).applyAxisAngle(UP, -a); p.position.copy(V); p.material.rotation = 0; });
        }
    };
    return api;
}
const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/* ───────── 목록 그림: 실제 3D 모델을 찍는다 (한 번 찍은 것은 다시 쓴다) ───────── */
const shots = {};
let booth = null;
export function petIcon(renderer, packed) {
    if (shots[packed]) return shots[packed];
    const S = 192;
    if (!booth) {
        const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff3df, 2.7); sun.position.set(-2, 4, 5);
        scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x8a94d8, 2.2), sun);
        booth = { scene, cam: new THREE.PerspectiveCamera(24, 1, 0.1, 20), rt: new THREE.WebGLRenderTarget(S, S, { samples: 4 }), buf: new Uint8Array(S * S * 4), curve: Array.from({ length: 256 }, (_, i) => { const v = i / 255; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }) };
    }
    const { scene, cam, rt, buf, curve } = booth, { id, skin } = unpackPet(packed), pet = buildPet(id, skin, 1), wide = id === 3 || id === 8;
    new PetMotion(pet).update(0.016, { speed: 0, air: false, vy: 0, boost: false, cheer: false, turn: 0 });
    scene.add(pet);
    const top = { 3: 0.44, 7: 0.74, 8: 0.62, 6: 0.68, 2: 0.66 }[id] || 0.62;
    cam.position.set(0.75, top + 0.12, wide ? 2.95 : 2.45); cam.lookAt(0, top, 0);
    const back = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
    renderer.setRenderTarget(back); renderer.setClearColor(color, alpha);
    pet.userData.dispose();
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'), im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const s = ((S - 1 - y) * S + x) * 4, d = (y * S + x) * 4, a = buf[s + 3] || 1; for (let k = 0; k < 3; k++) im.data[d + k] = curve[min(255, Math.round(buf[s + k] * 255 / a))]; im.data[d + 3] = buf[s + 3]; }
    g.putImageData(im, 0, 0);
    return (shots[packed] = cv.toDataURL());
}
