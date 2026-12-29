// 능력이 발동할 때 펫마다 다른 빛과 알갱이. 레이스(pet-follow)와 펫 화면(pet-stage)이 함께 쓴다
import * as THREE from 'three';
import { RARITY } from './pet-data.js';

const j = () => Math.random() - 0.5;
/* 빛나는 자리(펫 키 1 기준)와 색, 크기 */
const GLOW = {
    1: { at: [0, 0.62, 0.42], color: 0xffc24a, size: 0.95, pic: 'paw' }, 2: { at: [0, 0.42, -0.1], color: 0xff6a2a, size: 1.3 }, 3: { at: [0, 0.35, 0], color: 0x59b8ff, size: 1.2 }, 4: { at: [0, 0.4, 0], color: 0x9fe4ff, size: 1.2 },
    5: { at: [0, 0.68, 0.36], color: 0x35e6ff, size: 1.05 }, 6: { at: [0, 0.32, -0.38], color: 0xffd3ea, size: 0.95 }, 7: { at: [0, 0.55, 0], color: 0xdcecff, size: 1.3 }, 8: { at: [0, 0.48, 0.24], color: 0x3dffc8, size: 1.15 }
};
/* [알갱이 수, 색들, 크기, 수명, 퍼지는 속도, 위로 뜨는 속도, 중력, 커지는 정도, 더해지는 빛인가] */
const BITS = {
    1: [6, [[1, 0.78, 0.25], [1, 0.93, 0.6]], 0.28, 26, 0.07, 0.07, 0.0015, -0.3, 1], 2: [12, [[1, 0.35, 0.08], [1, 0.68, 0.15]], 0.5, 22, 0.06, 0.05, -0.002, -0.5, 1],
    3: [11, [[0.35, 0.72, 1], [0.62, 0.88, 1]], 0.26, 28, 0.1, 0.13, 0.009, -0.2, 0], 4: [12, [[1, 1, 1], [0.75, 0.92, 1]], 0.22, 38, 0.07, 0.06, 0.002, -0.1, 0],
    5: [11, [[0.25, 0.92, 1], [0.8, 1, 1]], 0.22, 15, 0.17, 0.05, 0, -0.4, 1], 6: [10, [[1, 0.93, 0.98], [0.85, 0.96, 1]], 0.38, 24, 0.1, 0.02, 0, 0.7, 0],
    7: [9, [[1, 1, 1], [0.86, 0.94, 1]], 0.55, 32, 0.09, 0.015, 0, 1, 0], 8: [10, [[0.6, 0.53, 0.43], [0.45, 0.4, 0.34], [0.3, 0.95, 0.75]], 0.24, 28, 0.1, 0.14, 0.01, 0, 0]
};
/* add: 빛이 더해지는 알갱이 계, soft: 보통 알갱이 계. s: 크기 비율, vx·vz: 함께 흘러갈 속도 */
export function skillBits(id, add, soft, x, y, z, s = 1, vx = 0, vz = 0) {
    const [n, colors, size, life, out, up, grav, grow, glow] = BITS[id], P = glow ? add : soft;
    for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + Math.random() * 0.5, r = 0.35 * s, v = out * 0.55 * s * (0.6 + Math.random() * 0.7);
        P.emit(x + Math.cos(a) * r, y + (0.25 + Math.random() * 0.6) * s, z + Math.sin(a) * r, vx + Math.cos(a) * v, up * s * (0.5 + Math.random()), vz + Math.sin(a) * v, life * (0.8 + Math.random() * 0.4), size * 1.35 * s, ...colors[i % colors.length], 0.95, grow, grav * s, 1);
    }
}

const pics = {};
function pic(kind) {
    if (pics[kind]) return pics[kind];
    const c = document.createElement('canvas'), S = c.width = c.height = 128, g = c.getContext('2d');
    if (kind === 'paw') {
        g.shadowColor = '#fff'; g.shadowBlur = 14; g.fillStyle = '#fff';
        [[64, 80, 27, 22, 0], [28, 55, 11, 15, -0.4], [50, 34, 11, 16, -0.1], [78, 34, 11, 16, 0.1], [100, 55, 11, 15, 0.4]].forEach(p => { g.beginPath(); g.ellipse(...p, 0, 7); g.fill(); });
    } else { const r = g.createRadialGradient(64, 64, 2, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(0.3, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, S, S); }
    return (pics[kind] = new THREE.CanvasTexture(c));
}
/* 펫에 붙는 빛 한 장. show() 로 켜고 update(dt) 로 사그라든다 */
export class PetGlow {
    constructor(pet) {
        const g = GLOW[pet.userData.id], m = this.mat = new THREE.SpriteMaterial({ map: pic(g.pic || 'glow'), color: g.color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
        m.userData.shared = true;
        this.s = new THREE.Sprite(m); this.s.position.set(...g.at); this.s.visible = false; this.size = g.size; this.t = -1;
        pet.add(this.s);
    }
    show() { this.t = 0; }
    update(dt) {
        if (this.t < 0) return;
        this.t += dt / 0.95;
        if (this.t >= 1) { this.t = -1; this.s.visible = false; return; }
        const u = this.t, k = Math.sin(Math.min(1, u * 3) * Math.PI / 2) * (1 - u) ** 0.8;
        this.s.visible = true; this.mat.opacity = k * 0.8; this.s.scale.setScalar(this.size * (0.55 + 0.5 * Math.sqrt(u)));
    }
    dispose() { this.s.removeFromParent(); this.mat.dispose(); }
}
/* 희귀도: 영웅·전설 펫은 가끔 은은하게 반짝인다. 성능과는 상관없다 */
export const sparkleRate = rarity => [0, 0, 0, 1.2, 2.6][rarity] || 0;
export const rarityColor = rarity => new THREE.Color(RARITY[rarity].color).toArray();
