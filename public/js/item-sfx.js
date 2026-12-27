// 아이템전 효과음. 외부 파일 없이 audio.js 의 기본 음색으로 합성한다. v: 거리에 따른 크기(0~1)
import { SFX } from './audio.js';

const { tone, noise } = SFX;
const notes = (list, dur, type, vol, gap, o) => list.forEach((f, i) => tone(f, dur, type, vol, i * gap, 0, o));

export const ITEM_SFX = {
    /* ── 획득 ── */
    get() { notes([784, 988, 1175, 1568, 1976], 0.13, 'square', 0.07, 0.05, { lp: 5200 }); noise(0.35, 0.06, 6000, 11000, 'highpass', 0.1); },
    box(v) { notes([1319, 1760], 0.1, 'triangle', 0.1 * v, 0.04); noise(0.18, 0.12 * v, 3200, 7000, 'bandpass', 0, 1); },
    empty() { tone(196, 0.16, 'square', 0.09, 0, 147, { lp: 1400 }); },
    /* ── 사용 ── */
    missile(v) { noise(0.9, 0.42 * v, 500, 3200, 'bandpass', 0, 0.8, 0.02); tone(180, 0.7, 'sawtooth', 0.16 * v, 0, 720, { lp: 2200 }); tone(80, 0.25, 'sine', 0.4 * v, 0, 38); },
    bolt(v) { noise(0.12, 0.5 * v, 6500, 2500, 'highpass'); [0, 0.07, 0.15].forEach(d => { noise(0.09, 0.34 * v, 4200, 900, 'bandpass', d, 2); tone(1500, 0.08, 'sawtooth', 0.1 * v, d, 220); }); noise(1.2, 0.4 * v, 260, 60, 'lowpass', 0.1, 1, 0.02); },
    bomb(v) { notes([330, 247], 0.14, 'square', 0.1 * v, 0.1, { lp: 1800 }); tone(1200, 0.4, 'sine', 0.08 * v, 0.2, 400); },
    snow(v) { noise(0.7, 0.36 * v, 240, 900, 'lowpass', 0, 1, 0.05); notes([1568, 2093, 2637], 0.16, 'triangle', 0.06 * v, 0.05); },
    shield(v) { [392, 587, 880].forEach((f, i) => tone(f, 0.55, 'sine', 0.14 * v, i * 0.06, f * 1.5)); noise(0.5, 0.08 * v, 2000, 8000, 'bandpass', 0.05, 2, 0.1); },
    super(v) { noise(1.5, 0.45 * v, 260, 6500, 'bandpass', 0, 0.7, 0.05); tone(70, 1.1, 'sawtooth', 0.24 * v, 0, 620, { lp: 2400 }); notes([523, 784, 1047, 1568, 2093], 0.22, 'square', 0.07 * v, 0.06, { lp: 4600 }); tone(60, 0.5, 'sine', 0.5 * v, 0, 30); },
    warp(v) { tone(220, 0.35, 'sine', 0.24 * v, 0, 1760); tone(1760, 0.4, 'sine', 0.18 * v, 0.28, 330); noise(0.6, 0.14 * v, 900, 7000, 'bandpass', 0, 4, 0.1); },
    magnet(v) { [0, 0.12, 0.24, 0.36].forEach((d, i) => tone(140 + i * 45, 0.2, 'sawtooth', 0.12 * v, d, 240 + i * 60, { lp: 1300 })); tone(70, 0.6, 'sine', 0.24 * v, 0, 110); },
    ghost(v) { tone(520, 0.9, 'sine', 0.15 * v, 0, 300, { attack: 0.12 }); tone(780, 0.9, 'sine', 0.09 * v, 0.08, 410, { attack: 0.15 }); noise(0.9, 0.07 * v, 1200, 500, 'bandpass', 0, 3, 0.2); },
    slick(v) { tone(300, 0.2, 'sine', 0.22 * v, 0, 120); tone(420, 0.18, 'sine', 0.16 * v, 0.12, 160); noise(0.25, 0.14 * v, 700, 260, 'lowpass', 0.03); },
    ice(v) { notes([2093, 2637, 3136, 4186], 0.3, 'triangle', 0.09 * v, 0.035); noise(0.7, 0.2 * v, 7000, 3000, 'highpass', 0.04, 1, 0.02); tone(330, 0.4, 'sine', 0.13 * v, 0, 880); },
    star(v) { notes([659, 784, 1047, 1319, 1568, 2093], 0.2, 'square', 0.075 * v, 0.07, { lp: 5000 }); notes([330, 392, 523], 0.35, 'triangle', 0.1 * v, 0.14); },
    /* ── 명중·방어·위험 ── */
    boom(v) { noise(0.75, 0.6 * v, 1400, 70, 'lowpass'); tone(130, 0.55, 'sine', 0.55 * v, 0, 30); noise(0.18, 0.25 * v, 4200, 1500, 'bandpass'); },
    crack(v) { noise(0.3, 0.36 * v, 5200, 1600, 'highpass'); notes([1760, 1319, 988], 0.12, 'triangle', 0.1 * v, 0.03); tone(150, 0.2, 'sine', 0.3 * v, 0, 60); },
    slip(v) { tone(900, 0.5, 'sine', 0.13 * v, 0, 260); noise(0.5, 0.2 * v, 1500, 700, 'bandpass', 0, 6); },
    block(v) { notes([1175, 1760, 2349], 0.4, 'triangle', 0.14 * v, 0.03); noise(0.4, 0.24 * v, 6000, 2400, 'highpass'); tone(220, 0.25, 'sine', 0.3 * v, 0, 440); },
    warn() { tone(988, 0.09, 'square', 0.085, 0, 0, { lp: 3200 }); }
};
