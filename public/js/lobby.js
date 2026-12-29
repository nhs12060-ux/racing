// 메인 화면의 3D 배경: 출발선 아치 · 타워 · 도시 · 화살표 방호벽 + 선택한 차
import * as THREE from 'three';
import { buildArch, chevronTex, checkerTex, canvasTex, mergeParts, treeParts, P } from './world.js';
import { buildCar } from './cars.js';
import { buildCharacter } from './characters.js';
import { unpackPet } from './pet-data.js';
import { buildPet } from './pet-models.js';
import { PetMotion } from './pet-motion.js';

const REST = { speed: 0, air: false, vy: 0, boost: false, cheer: false, turn: 0 };

export function createLobby() {
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbfe2ff, 130, 620);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1500);
    scene.add(new THREE.HemisphereLight(0xe6f3ff, 0x8a88c0, 2.2));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.7);
    sun.position.set(-16, 26, -14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { near: 1, far: 90, left: -16, right: 16, top: 16, bottom: -16 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    scene.add(sun);

    const std = (color, roughness = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
    const add = (geo, mat, x = 0, y = 0, z = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };

    // 하늘
    const sky = document.createElement('canvas');
    sky.width = 8; sky.height = 256;
    const g = sky.getContext('2d', { willReadFrequently: true }), gr = g.createLinearGradient(0, 0, 0, 256);
    [[0, '#0a4fd0'], [0.22, '#1a78ee'], [0.4, '#56b2ff'], [0.5, '#c9ecff'], [1, '#c9ecff']].forEach(s => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
    add(new THREE.SphereGeometry(900, 24, 24), new THREE.MeshBasicMaterial({ map: canvasTex(sky), side: THREE.BackSide, fog: false, depthWrite: false }));

    // 뭉게구름 (둥근 덩어리를 합친 만화풍)
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9db8dd, emissiveIntensity: 0.55, fog: false });
    const clouds = [];
    [[-210, 62, 420, 1.5], [-95, 78, 500, 1.25], [60, 66, 520, 1.1], [175, 84, 430, 1.35], [300, 66, 420, 1.5], [-330, 90, 400, 1.7], [10, 40, 560, 1.5]].forEach(([x, y, z, s], ci) => {
        const parts = [];
        for (let i = 0; i < 9; i++) {
            const t = i / 8 - 0.5, r = 15 * (1 - Math.abs(t) * 1.05) + 5 + ((i * 7 + ci * 3) % 5);
            parts.push(P(new THREE.IcosahedronGeometry(r, 3), t * 78, r * 0.55 + ((i * 5 + ci) % 4) * 1.5, ((i * 3) % 4) * 3, { sy: 0.85, color: 0xffffff }));
        }
        const m = new THREE.Mesh(mergeParts(parts), cloudMat);
        m.geometry.deleteAttribute('normal'); m.geometry.computeVertexNormals();
        m.position.set(x, y, z); m.scale.setScalar(s);
        scene.add(m); clouds.push(m);
    });

    // 땅과 도로 (+z 방향으로 뻗음)
    const ground = add(new THREE.PlaneGeometry(1600, 1600), std(0x6fc35d, 1), 0, -0.06, 300); ground.rotation.x = -Math.PI / 2;
    const RW = 11;
    const road = add(new THREE.PlaneGeometry(RW * 2, 520), std(0x6b7290, 0.62, { metalness: 0.05 }), 0, 0, 230); road.rotation.x = -Math.PI / 2; road.receiveShadow = true;
    const line = (x, w, c) => { const m = add(new THREE.PlaneGeometry(w, 520), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }), x, 0.012, 230); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; };
    line(RW - 2.6, 0.32, 0xffc53d); line(-RW + 2.6, 0.32, 0xffc53d); line(RW - 1.9, 0.14, 0xffffff); line(-RW + 1.9, 0.14, 0xffffff);
    const start = add(new THREE.PlaneGeometry(RW * 2 - 4.4, 2.6), new THREE.MeshStandardMaterial({ map: checkerTex(20, 3, '#f3f5ff', '#39406b'), roughness: 0.6 }), 0, 0.02, 3.6); start.rotation.x = -Math.PI / 2; start.receiveShadow = true;

    // 연석 + 방호벽 + 화살표
    const curbA = [], curbB = [], wallParts = [], capParts = [];
    [-1, 1].forEach(s => {
        for (let i = 0; i < 62; i++) (i % 2 ? curbA : curbB).push(P(new THREE.BoxGeometry(1.3, 1.25, 2.95), s * (RW + 0.6), 0.62, -14 + i * 3, { color: i % 2 ? 0x3d6fe0 : 0xf6f8ff }));
        wallParts.push(P(new THREE.BoxGeometry(1.4, 3.3, 200), s * (RW + 2.1), 1.65, 80, { color: 0x8e94c4 }));
        capParts.push(P(new THREE.BoxGeometry(1.9, 0.45, 200), s * (RW + 2.1), 3.4, 80, { color: 0xc6cbee }));
        [4.4, 5.3].forEach(y => capParts.push(P(new THREE.CylinderGeometry(0.13, 0.13, 200, 8), s * (RW + 2.1), y, 80, { color: 0xdfe3fb, rx: Math.PI / 2 })));
        for (let i = 0; i < 21; i++) capParts.push(P(new THREE.CylinderGeometry(0.13, 0.13, 2, 8), s * (RW + 2.1), 4.4, -18 + i * 10, { color: 0xdfe3fb }));
        const tex = chevronTex(s > 0 ? 1 : -1);
        [2, 13, 24, 40, 60].forEach(z => {
            const m = add(new THREE.PlaneGeometry(8, 2.6), std(0xffffff, 0.5, { map: tex, emissive: 0x443a10 }), s * (RW + 1.36), 1.75, z);
            m.rotation.y = -s * Math.PI / 2;
        });
    });
    const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    [...[curbA, curbB, wallParts, capParts]].forEach(p => { const m = new THREE.Mesh(mergeParts(p), vc); m.receiveShadow = true; scene.add(m); });

    // 출발 아치
    const arch = buildArch(RW + 1.5);
    arch.position.z = 58;
    arch.scale.setScalar(1.02);
    scene.add(arch);

    // 관제 타워 (오른쪽 뒤)
    const tower = [
        P(new THREE.CylinderGeometry(4.2, 6, 34, 20), 0, 17, 0, { grad: [0, 34, 0x8d93c9, 0xd5daf6] }),
        P(new THREE.CylinderGeometry(12, 6, 5, 28), 0, 36, 0, { color: 0x9ea6dd }), P(new THREE.CylinderGeometry(12.6, 12.4, 3.4, 28), 0, 40, 0, { color: 0x2d62b8 }),
        P(new THREE.CylinderGeometry(9.5, 13, 3, 28), 0, 43.2, 0, { color: 0xe7eafc }), P(new THREE.CylinderGeometry(4.5, 6.5, 5, 20), 0, 47, 0, { color: 0xaab1e4 }),
        P(new THREE.ConeGeometry(4.6, 3, 20), 0, 51, 0, { color: 0xe7eafc }), P(new THREE.CylinderGeometry(0.25, 0.5, 16, 8), 0, 60, 0, { color: 0x7078b8 }), P(new THREE.SphereGeometry(0.9, 10, 8), 0, 68, 0, { color: 0xff5a6e })
    ];
    const tw = new THREE.Mesh(mergeParts(tower), vc); tw.position.set(-34, 0, 118); scene.add(tw);

    // 도시
    const city = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 74; i++) {
        const far = i < 44, x = far ? -300 + i * 14 : (i % 2 ? 1 : -1) * (46 + rnd() * 120);
        const z = far ? 330 + rnd() * 130 : 130 + rnd() * 170, w = 9 + rnd() * 12, h = (far ? 14 : 16) + rnd() * (x > 0 ? 42 : 26);
        if (Math.abs(x) < 26 && !far) continue;
        const c = [0x5b86d8, 0x7fa8ea, 0xa9c4f2, 0x6f79c9, 0xcfd9f7][Math.floor(rnd() * 5)];
        city.push(P(new THREE.BoxGeometry(w, h, w), x, h / 2, z, { grad: [0, h, c, 0xe3efff] }));
        for (let y = 5; y < h - 3; y += 4.2) city.push(P(new THREE.BoxGeometry(w + 0.3, 1.5, w + 0.3), x, y, z, { color: 0x3e74c9 }));
    }
    scene.add(new THREE.Mesh(mergeParts(city), vc));

    // 고가도로 + 전광판
    const sideRoad = [];
    [-1, 1].forEach(s => { sideRoad.push(P(new THREE.BoxGeometry(150, 2.2, 9), s * 100, 19, 92, { color: 0x8e94c4, ry: s * 0.3 })); for (let i = 0; i < 5; i++) sideRoad.push(P(new THREE.CylinderGeometry(1.4, 1.7, 19, 10), s * (46 + i * 27), 9.5, 108 - i * 8, { color: 0x7a80b4 })); });
    scene.add(new THREE.Mesh(mergeParts(sideRoad), vc));
    const sc = document.createElement('canvas'); sc.width = 512; sc.height = 256;
    const c2 = sc.getContext('2d', { willReadFrequently: true }), cg = c2.createLinearGradient(0, 0, 512, 256);
    cg.addColorStop(0, '#2aa8ff'); cg.addColorStop(1, '#7c3aed'); c2.fillStyle = cg; c2.fillRect(0, 0, 512, 256);
    c2.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 6; i++) { c2.beginPath(); c2.moveTo(i * 110 - 60, 256); c2.lineTo(i * 110 + 40, 0); c2.lineTo(i * 110 + 80, 0); c2.lineTo(i * 110 - 20, 256); c2.fill(); }
    c2.fillStyle = '#fff'; c2.font = 'italic 900 92px sans-serif'; c2.textAlign = 'center'; c2.fillText('READY?', 256, 158);
    const screen = new THREE.Group();
    screen.add(new THREE.Mesh(new THREE.BoxGeometry(17, 9.4, 1), std(0x676ea8, 0.5)));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 8), new THREE.MeshBasicMaterial({ map: canvasTex(sc), fog: false })); face.position.z = -0.52; face.rotation.y = Math.PI; screen.add(face);
    [-7, 7].forEach(x => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 9, 8), std(0x676ea8)); p.position.set(x, -8, 0); screen.add(p); });
    screen.position.set(-23, 12.5, 30); screen.rotation.y = 0.42; scene.add(screen);

    // 나무
    const trees = [];
    [['round', 0x2c9a4a, 0x8fe06a], ['pine', 0x1f8a55, 0x6fd58a]].forEach(([k, a, b], ki) => {
        const list = [];
        for (let i = 0; i < 20; i++) { const s = i % 2 ? 1 : -1; list.push([s * (19 + rnd() * 15), 8 + (i + ki * 0.5) * 7 + rnd() * 4, 0.75 + rnd() * 0.6]); }
        const inst = new THREE.InstancedMesh(mergeParts(treeParts(k, a, b)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), list.length);
        const o = new THREE.Object3D();
        list.forEach(([x, z, s], i) => { o.position.set(x, 0, z); o.rotation.y = i; o.scale.setScalar(s); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); });
        inst.frustumCulled = false; scene.add(inst); trees.push(inst);
    });

    let pet = null, petMove = null, petKey = 0, petHop = 3;
    let car = null, hero = null, heroId = 0, key = '', drag = 0, view = 'home', t = 0, cut = false;   // cut: 카메라가 캐릭터를 뚫고 지나가지 않게 바로 옮긴다
    const cur = { pos: new THREE.Vector3(0, 3.6, -9), look: new THREE.Vector3(0, 2, 0) };
    const goal = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    const api = {
        scene, camera,
        setCar(id, color, char = 1) {
            const k = [id, color, char].join('|');
            if (key === k) return;
            key = k;
            if (car) { scene.remove(car); car.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material && !o.material.userData.shared) o.material.dispose(); }); }
            car = buildCar(id, color, char);
            car.visible = view !== 'char';
            scene.add(car);
        },
        /* 메인 화면에서 차 옆에 앉아 기다리는 펫 */
        setPet(packed) {
            if (petKey === packed) return;
            petKey = packed;
            if (pet) { pet.userData.dispose(); pet = petMove = null; }
            const p = unpackPet(packed);
            if (!p) return;
            pet = buildPet(p.id, p.skin, 1); petMove = new PetMotion(pet);
            pet.scale.setScalar(1.4); pet.position.set(3.35, 0, 1.5); pet.rotation.y = 2.9; pet.visible = view === 'home';
            scene.add(pet);
        },
        /* 캐릭터 고르기 화면에 서 있는 모습 */
        setHero(id) {
            if (heroId === id) return;
            if (hero) scene.remove(hero);
            heroId = id;
            hero = buildCharacter(id, 'stand');
            hero.scale.setScalar(1.9); hero.position.y = 1.2; hero.visible = view === 'char';
            scene.add(hero);
        },
        setView(v) { if ((v === 'char') !== (view === 'char')) cut = true; view = v; drag = 0; if (car) car.visible = v !== 'char'; if (hero) hero.visible = v === 'char'; if (pet) pet.visible = v === 'home'; },
        rotate(dx) { drag += dx * 0.01; },
        update(dt, aspect) {
            t += dt;
            const wide = Math.min(1, aspect / 1.5);
            if (view === 'char') {
                const a = Math.sin(t * 0.5) * 0.35 + drag, R = aspect < 1 ? 14 : 11.5, side = aspect < 1 ? 0 : 2.4;
                goal.pos.set(Math.sin(a) * R, 2.5, Math.cos(a) * R);
                goal.look.set(Math.cos(a) * side, aspect < 1 ? -0.4 : 1.7, -Math.sin(a) * side);
            } else if (view === 'garage') {
                const a = 0.75 + t * 0.25 + drag, R = aspect < 1 ? 11 : 8.8;
                goal.pos.set(Math.sin(a) * R, 3.3, Math.cos(a) * R);
                const side = aspect < 1 ? 0 : 1.9;                                 // 오른쪽 패널 자리를 비워 둔다
                goal.look.set(Math.cos(a) * side, aspect < 1 ? -0.8 : 0.9, -Math.sin(a) * side);
            } else {
                const a = Math.sin(t * 0.3) * 0.05 + drag;
                const R = 10.4 + (1 - wide) * 7;
                goal.pos.set(-Math.sin(a) * R + 0.2, 3.5 + Math.sin(t * 0.5) * 0.08, -Math.cos(a) * R);
                goal.look.set(aspect < 1 ? 0 : -1.5, aspect < 1 ? 0.2 : 2.5, 2);
            }
            const e = cut ? 1 : 1 - Math.exp(-dt * 5);
            cut = false;
            cur.pos.lerp(goal.pos, e); cur.look.lerp(goal.look, e);
            camera.position.copy(cur.pos); camera.lookAt(cur.look);
            if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
            clouds.forEach((c, i) => { c.position.x += dt * (0.5 + i * 0.08); if (c.position.x > 460) c.position.x = -460; });
            if (pet && pet.visible) { if ((petHop -= dt) < 0) { petHop = 4 + Math.random() * 3; petMove.play('hop'); } petMove.update(dt, REST); }
            if (car) {
                car.userData.animate(dt, { speed: 0, steer: view === 'garage' ? 0.35 : Math.sin(t * 0.8) * 0.15, roll: 0, pitch: Math.sin(t * 34) * 0.0012, brake: Math.sin(t * 1.4) > 0.7, boost: false });
                car.position.y = Math.sin(t * 30) * 0.004;
            }
        }
    };
    return api;
}
