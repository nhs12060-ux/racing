import { settings } from './store.js';
/* ============================================================
 *  사운드 (Web Audio · 외부 파일 없이 합성)
 * ============================================================ */
export const SFX = (function () {
    let ctx = null, bgmBus = null, sfxBus = null, noiseBuf = null;
    let eng = null, drift = null;
    const bgm = { timer: null, next: 0, step: 0, song: null };

    const SONGS = {
        0: { bpm: 54, root: 60, wave: 'sine', prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [4, 7, 11]], bassRoots: [0, 5, 7, 4], arp: [0, 2, 1, 3, 2, 1, 3, 2] },
        1: { bpm: 58, root: 60, wave: 'sine', prog: [[0, 4, 7], [5, 9, 12], [9, 12, 16], [7, 11, 14]], bassRoots: [0, 5, 9, 7], arp: [0, 2, 4, 2, 5, 4, 2, 1] },
        2: { bpm: 56, root: 57, wave: 'sine', prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], bassRoots: [0, -4, -2, -5], arp: [0, 2, 1, 3, 2, 4, 3, 1] },
        3: { bpm: 52, root: 64, wave: 'sine', prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [4, 7, 11]], bassRoots: [0, 5, 7, 4], arp: [5, 4, 3, 2, 5, 3, 4, 2] },
        4: { bpm: 60, root: 57, wave: 'sine', prog: [[0, 3, 7], [5, 8, 12], [3, 7, 10], [7, 10, 14]], bassRoots: [0, 5, 3, 7], arp: [0, 2, 4, 5, 4, 2, 3, 1] },
        5: { bpm: 60, root: 62, wave: 'sine', prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], bassRoots: [0, 5, 7, 0], arp: [0, 1, 2, 4, 2, 1, 3, 5] },
        6: { bpm: 56, root: 59, wave: 'sine', prog: [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [-5, -1, 2]], bassRoots: [0, -3, 5, -5], arp: [0, 2, 3, 2, 4, 3, 1, 2] },
        7: { bpm: 56, root: 65, wave: 'sine', prog: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], bassRoots: [0, 7, 9, 5], arp: [0, 3, 2, 4, 1, 3, 5, 2] },
        8: { bpm: 54, root: 58, wave: 'sine', prog: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]], bassRoots: [0, 8, 5, 7], arp: [0, 2, 3, 2, 1, 3, 4, 2] },
        9: { bpm: 60, root: 62, wave: 'sine', prog: [[0, 4, 7], [7, 11, 14], [5, 9, 12], [0, 4, 7]], bassRoots: [0, 7, 5, 0], arp: [0, 2, 4, 3, 2, 4, 5, 3] },
        10: { bpm: 56, root: 60, wave: 'sine', prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], bassRoots: [0, 9, 5, 7], arp: [0, 1, 3, 2, 4, 3, 2, 1] }
    };

    const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

    function init() {
        if (ctx) {
            if (ctx.state === 'suspended') ctx.resume();
            return;
        }
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            ctx = new AC();
            const master = ctx.createGain();
            master.gain.value = 0.9;
            master.connect(ctx.destination);
            bgmBus = ctx.createGain();
            bgmBus.connect(master);
            sfxBus = ctx.createGain();
            sfxBus.connect(master);
            const len = ctx.sampleRate;
            noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            apply();
        } catch (e) {
            ctx = null;
        }
    }

    function apply() {
        if (!ctx) return;
        const t = ctx.currentTime;
        bgmBus.gain.setTargetAtTime(0.42 * settings.bgm / 100, t, 0.05);
        sfxBus.gain.setTargetAtTime(0.9 * settings.sfx / 100, t, 0.05);
    }

    function tone(freq, dur, type, vol, delay, slideTo) {
        if (!ctx || !settings.sfx) return;
        const t = ctx.currentTime + (delay || 0);
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g);
        g.connect(sfxBus);
        o.start(t);
        o.stop(t + dur + 0.05);
    }

    function noiseHit(dur, vol, f0, f1, type, delay, bus) {
        if (!ctx) return;
        const t = ctx.currentTime + (delay || 0);
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = type || 'bandpass';
        f.frequency.setValueAtTime(f0, t);
        if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f);
        f.connect(g);
        g.connect(bus || sfxBus);
        src.start(t, Math.random() * 0.5);
        src.stop(t + dur + 0.05);
    }

    /* ---- 엔진 / 드리프트 지속음 ---- */
    function engineUpdate(ratio, boost, on) {
        if (!ctx) return;
        if (!eng) {
            if (!on) return;
            const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
            const o2 = ctx.createOscillator(); o2.type = 'square';
            const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
            const g = ctx.createGain(); g.gain.value = 0;
            o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfxBus);
            o1.start(); o2.start();
            eng = { o1, o2, f, g };
        }
        const t = ctx.currentTime;
        const fr = 62 + ratio * 170 + (boost ? 34 : 0);
        eng.o1.frequency.setTargetAtTime(fr, t, 0.05);
        eng.o2.frequency.setTargetAtTime(fr * 0.5, t, 0.05);
        eng.f.frequency.setTargetAtTime(380 + ratio * 1400, t, 0.08);
        eng.g.gain.setTargetAtTime(on ? (0.03 + 0.045 * Math.min(ratio, 1.2) + (boost ? 0.03 : 0)) : 0, t, 0.08);
    }
    function engineStop() {
        if (!eng || !ctx) { eng = null; return; }
        const e = eng;
        eng = null;
        try {
            e.g.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
            setTimeout(() => { try { e.o1.stop(); e.o2.stop(); } catch (_) { /* ignore */ } }, 400);
        } catch (_) { /* ignore */ }
    }
    function driftUpdate(level) {
        if (!ctx) return;
        if (!drift) {
            if (level <= 0) return;
            const src = ctx.createBufferSource();
            src.buffer = noiseBuf;
            src.loop = true;
            const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 5;
            const g = ctx.createGain(); g.gain.value = 0;
            src.connect(f); f.connect(g); g.connect(sfxBus);
            src.start();
            drift = { src, f, g };
        }
        const t = ctx.currentTime;
        drift.g.gain.setTargetAtTime(level > 0 ? 0.05 + 0.04 * level : 0, t, 0.04);
        drift.f.frequency.setTargetAtTime(2100 + level * 1100, t, 0.1);
    }
    function driftStop() {
        if (!drift || !ctx) { drift = null; return; }
        const d = drift;
        drift = null;
        try {
            d.g.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
            setTimeout(() => { try { d.src.stop(); } catch (_) { /* ignore */ } }, 300);
        } catch (_) { /* ignore */ }
    }

    /* ---- 배경음악 (절차적 생성 루프) ---- */
    function playNote(freq, t, dur, type, vol, dest, lp) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        let node = o;
        if (lp) {
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = lp;
            o.connect(f);
            node = f;
        }
        node.connect(g);
        g.connect(dest);
        o.start(t);
        o.stop(t + dur + 0.05);
    }

    function scheduleStep(S, step, t) {
        const stepDur = 60 / S.bpm / 2;
        const bar = Math.floor(step / 8) % 4;
        const pos = step % 8;
        const chord = S.prog[bar];
        if (pos === 0) {
            chord.forEach(n => playNote(mtof(S.root + n - 12), t, stepDur * 8, 'sine', 0.05, bgmBus, 900));
            playNote(mtof(S.root - 24 + S.bassRoots[bar]), t, stepDur * 7, 'sine', 0.07, bgmBus, 400);
        }
        if (pos === 2 || pos === 5) {
            const notes = chord.concat(chord.map(n => n + 12));
            const idx = S.arp[pos] % notes.length;
            playNote(mtof(S.root + notes[idx]), t, stepDur * 3, 'sine', 0.032, bgmBus, 1800);
        }
    }

    function bgmTick() {
        if (!ctx || !bgm.song) return;
        const S = bgm.song;
        const stepDur = 60 / S.bpm / 2;
        while (bgm.next < ctx.currentTime + 0.25) {
            scheduleStep(S, bgm.step, bgm.next);
            bgm.next += stepDur;
            bgm.step++;
        }
    }

    function startBgm(mapId) {
        init();
        if (!ctx) return;
        stopBgm();
        bgm.song = SONGS[mapId] || SONGS[((mapId - 1) % 10) + 1];
        bgm.step = 0;
        bgm.next = ctx.currentTime + 0.1;
        bgm.timer = setInterval(bgmTick, 60);
        bgmTick();
    }
    function stopBgm() {
        if (bgm.timer) clearInterval(bgm.timer);
        bgm.timer = null;
        bgm.song = null;
    }

    return {
        init, apply, startBgm, stopBgm, engineUpdate, engineStop, driftUpdate, driftStop,
        beep(n) { tone(n === 'go' ? 1320 : 660, n === 'go' ? 0.5 : 0.18, 'square', 0.18); },
        boost() { noiseHit(0.7, 0.35, 400, 4200, 'bandpass'); tone(180, 0.6, 'sawtooth', 0.12, 0, 720); },
        pad() { tone(520, 0.12, 'square', 0.12); tone(780, 0.12, 'square', 0.12, 0.07); tone(1170, 0.2, 'square', 0.12, 0.14); noiseHit(0.35, 0.2, 800, 3500, 'bandpass'); },
        hit() { noiseHit(0.18, 0.4, 500, 120, 'lowpass'); tone(110, 0.15, 'sine', 0.3, 0, 60); },
        jump() { tone(260, 0.4, 'triangle', 0.2, 0, 700); noiseHit(0.4, 0.15, 600, 2500, 'bandpass'); },
        land(power) { noiseHit(0.22, Math.min(0.5, 0.15 + power * 0.5), 600, 100, 'lowpass'); tone(90, 0.2, 'sine', Math.min(0.45, 0.15 + power * 0.4), 0, 50); },
        lap() { tone(880, 0.12, 'triangle', 0.2); tone(1320, 0.25, 'triangle', 0.2, 0.1); },
        finalLap() { [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.14, 'square', 0.14, i * 0.09)); },
        finish() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.22, i * 0.12)); },
        click() { tone(700, 0.06, 'square', 0.08); }
    };
})();

['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, () => SFX.init(), { passive: true })
);
