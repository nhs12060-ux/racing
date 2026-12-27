import { settings } from './store.js';
/* ============================================================
 *  사운드 (Web Audio · 외부 파일 없이 합성)
 *  배경음악: 맵 분위기별 테마를 드럼·베이스·화음·멜로디로 연주한다. 마지막 바퀴엔 빨라진다
 * ============================================================ */
export const SFX = (function () {
    let ctx = null, bgmBus = null, sfxBus = null, echo = null, noiseBuf = null;
    let eng = null, drift = null;
    const bgm = { timer: null, next: 0, step: 0, song: null, rate: 1 };

    /* 멜로디 표기: "음계도수:길이"(16분음표 단위, r = 쉼표). 마디마다 합이 16 */
    const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], PHRY = [0, 1, 4, 5, 7, 8, 10], LYD = [0, 2, 4, 6, 7, 9, 11], PENTA = [0, 2, 4, 7, 9];
    const THEMES = {
        circuit: {                                             // 밝고 신나는 서킷
            scale: MAJOR, lead: 'square', bass: 'drive', drums: 'race',
            A: [[0, '4:2 4:1 5:1 4:2 2:2 4:4 r:2 7:2'], [4, '8:3 7:3 6:2 4:4 r:2 4:2'], [5, '5:2 5:1 6:1 5:2 4:2 7:4 r:2 7:2'], [3, '9:3 8:3 7:2 5:4 r:4']],
            B: [[3, '7:2 r:1 7:1 9:2 7:2 10:4 9:4'], [4, '8:2 r:1 8:1 6:2 8:2 11:4 r:4'], [2, '9:2 8:2 7:2 6:2 4:4 6:4'], [5, '7:6 5:2 4:4 r:4']]
        },
        neon: {                                                // 신스웨이브
            scale: MINOR, lead: 'sawtooth', bass: 'pulse', drums: 'four',
            A: [[0, '7:3 7:3 6:2 4:4 2:4'], [5, '5:3 5:3 4:2 2:4 r:4'], [2, '4:3 4:3 6:2 9:4 8:4'], [6, '8:3 6:3 8:2 10:4 r:4']],
            B: [[3, '10:2 9:2 7:2 5:2 7:4 r:4'], [4, '11:2 10:2 8:2 6:2 8:4 r:4'], [0, '7:2 9:2 11:2 9:2 14:6 r:2'], [6, '13:4 11:4 8:4 r:4']]
        },
        desert: {                                              // 사막·협곡의 이국적인 가락
            scale: PHRY, lead: 'sawtooth', bass: 'gallop', drums: 'tribal',
            A: [[0, '7:2 8:2 9:4 8:2 7:2 r:4'], [1, '10:2 9:2 8:4 9:2 8:2 r:4'], [0, '11:2 12:2 11:2 9:2 10:2 9:2 8:4'], [6, '7:4 8:2 6:2 7:4 r:4']],
            B: [[3, '10:3 11:3 12:2 11:4 10:4'], [0, '9:3 10:3 11:2 9:4 7:4'], [1, '8:2 9:2 10:2 9:2 8:2 7:2 8:4'], [0, '7:6 r:2 7:2 7:2 7:2 r:2']]
        },
        ice: {                                                 // 종소리 같은 겨울 테마
            scale: LYD, lead: 'triangle', bass: 'drive', drums: 'light',
            A: [[0, '7:2 9:2 11:2 9:2 13:4 11:4'], [1, '8:2 10:2 12:2 10:2 14:4 r:4'], [5, '9:2 11:2 12:2 11:2 9:4 7:4'], [4, '8:3 9:3 8:2 6:4 r:4']],
            B: [[3, '10:4 9:2 7:2 10:4 12:4'], [4, '11:4 10:2 8:2 11:4 13:4'], [2, '14:3 13:3 11:2 9:4 11:4'], [0, '7:8 r:8']]
        },
        festa: {                                               // 마을·벚꽃의 통통 튀는 5음계
            scale: PENTA, lead: 'square', bass: 'bounce', drums: 'light',
            A: [[0, '5:2 6:2 7:2 8:2 7:4 5:4'], [3, '6:2 7:2 8:2 9:2 8:4 r:4'], [4, '9:2 8:2 7:2 8:2 6:4 5:4'], [0, '5:3 6:3 7:2 5:4 r:4']],
            B: [[3, '8:3 9:3 10:2 9:4 8:4'], [0, '7:3 8:3 9:2 8:4 7:4'], [4, '6:2 7:2 6:2 5:2 7:4 8:4'], [0, '10:6 r:2 10:4 r:4']]
        },
        danger: {                                              // 화산·빗길의 긴장감
            scale: MINOR, lead: 'sawtooth', bass: 'gallop', drums: 'race',
            A: [[0, '7:1 7:1 r:2 7:2 9:2 8:2 7:2 6:4'], [5, '5:1 5:1 r:2 5:2 7:2 6:2 5:2 4:4'], [3, '5:2 7:2 9:2 10:2 9:4 7:4'], [4, '8:2 6:2 4:2 6:2 8:4 r:4']],
            B: [[0, '14:4 12:2 11:2 9:4 11:4'], [6, '13:4 11:2 10:2 8:4 10:4'], [5, '12:2 11:2 9:2 7:2 9:4 11:4'], [4, '11:3 10:3 8:2 11:6 r:2']]
        },
        lobby: {                                               // 대기실: 가볍게 몸을 풀듯
            scale: MAJOR, lead: 'triangle', bass: 'bounce', drums: 'shuffle',
            A: [[0, '9:4 7:2 8:2 9:2 11:2 9:4'], [5, '7:4 5:2 7:2 9:4 r:4'], [3, '10:4 9:2 7:2 8:2 10:2 7:4'], [4, '8:4 6:2 7:2 8:4 r:4']],
            B: [[3, '12:3 11:3 10:2 9:4 7:4'], [4, '11:3 10:3 8:2 6:4 8:4'], [2, '9:2 11:2 13:2 11:2 9:4 r:4'], [5, '7:4 8:4 9:4 r:4']]
        }
    };
    /* 맵 → [테마, 빠르기, 으뜸음] */
    const SONGS = {
        0: ['lobby', 116, 60], 1: ['festa', 142, 62], 2: ['desert', 144, 57], 3: ['ice', 140, 64], 4: ['neon', 146, 57], 5: ['circuit', 150, 60], 6: ['desert', 148, 59],
        7: ['circuit', 146, 65], 8: ['neon', 140, 62], 9: ['circuit', 156, 62], 10: ['circuit', 152, 58], 11: ['festa', 134, 60], 12: ['festa', 146, 65], 13: ['danger', 152, 57],
        14: ['festa', 140, 67], 19: ['circuit', 154, 67], 15: ['neon', 136, 64], 16: ['danger', 148, 60], 17: ['neon', 154, 59], 18: ['danger', 156, 62],
        20: ['festa', 150, 64], 21: ['ice', 148, 60], 22: ['danger', 158, 55], 23: ['festa', 144, 57], 24: ['neon', 150, 64]
    };
    const DRUMS = {                                            // 16칸: k 킥, s 스네어, h 하이햇, o 열린 하이햇, t 탐
        race: ['k.h.s.hkk.h.s.ho', 'k.h.s.hkk.khs.ss'], four: ['k.h.kshok.h.ksho', 'k.h.kshok.h.kshs'], tribal: ['k.tkt.s.k.ttt.sh', 'k.tkt.s.k.t.tsts'],
        light: ['k.h.h.s.k.k.h.sh', 'k.h.h.s.k.k.s.sh'], shuffle: ['k..hs..hk.kh s.h'.replace(' ', ''), 'k..hs..hk.khs.sh']
    };
    const BASS = { drive: 'x.xxx.x.x.xxx.X.', pulse: 'xXxXxXxXxXxXxXxX', gallop: 'x.xxx.xxx.xxx.xX', bounce: 'x...X.x.x...X...' };
    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
    const compiled = {};
    function song(id) {
        const [name, bpm, root] = SONGS[id] || SONGS[9];
        const T = THEMES[name];
        if (!compiled[name]) {
            const bar = ([deg, s]) => { const ev = []; let p = 0; s.split(' ').forEach(x => { const [n, l] = x.split(':'); if (n !== 'r') ev[p] = [+n, +l]; p += +l; }); return { deg, ev }; };
            const A = T.A.map(bar), B = T.B.map(bar);
            compiled[name] = [...A, ...A, ...B, ...A, ...B];
        }
        return { T, bpm, root, bars: compiled[name] };
    }

    function init() {
        if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            ctx = new AC();
            const comp = ctx.createDynamicsCompressor();       // 여러 소리가 겹쳐도 찢어지지 않게
            comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
            comp.connect(ctx.destination);
            bgmBus = ctx.createGain(); bgmBus.connect(comp);
            sfxBus = ctx.createGain(); sfxBus.connect(comp);
            echo = ctx.createDelay(1);
            const fb = ctx.createGain(), wet = ctx.createGain(); fb.gain.value = 0.3; wet.gain.value = 0.32;
            echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(bgmBus);
            const len = ctx.sampleRate;
            noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            apply();
        } catch (e) { ctx = null; }
    }
    function apply() {
        if (!ctx) return;
        const t = ctx.currentTime;
        bgmBus.gain.setTargetAtTime(0.5 * settings.bgm / 100, t, 0.05);
        sfxBus.gain.setTargetAtTime(0.9 * settings.sfx / 100, t, 0.05);
    }

    /* ---- 기본 음색 ---- */
    function voice(bus, freq, t, dur, type, vol, o = {}) {
        const s = ctx.createOscillator(), g = ctx.createGain();
        s.type = type;
        s.frequency.setValueAtTime(freq, t);
        if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
        if (o.detune) s.detune.value = o.detune;
        const a = o.attack || 0.006;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + a);
        if (o.hold) g.gain.setValueAtTime(vol, t + Math.max(a, dur * o.hold));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        let n = s;
        if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur); f.Q.value = o.q || 1; n.connect(f); n = f; }
        n.connect(g); g.connect(bus);
        if (o.echo) g.connect(echo);
        s.start(t); s.stop(t + dur + 0.05);
    }
    function hiss(bus, t, dur, vol, type, f0, f1, q = 1, attack = 0.004) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noiseBuf; s.loop = true;
        f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
        if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f); f.connect(g); g.connect(bus);
        s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    }
    const on = () => ctx && settings.sfx > 0;
    const tone = (f, dur, type, vol, delay = 0, to, o = {}) => { if (on()) voice(sfxBus, f, ctx.currentTime + delay, dur, type, vol, { to, ...o }); };
    const noise = (dur, vol, f0, f1, type = 'bandpass', delay = 0, q, attack) => { if (on()) hiss(sfxBus, ctx.currentTime + delay, dur, vol, type, f0, f1, q, attack); };

    /* ---- 엔진: 기어가 바뀌며 음이 떨어졌다 다시 오른다 + 바람 소리 ---- */
    function engineUpdate(ratio, boost, run) {
        if (!ctx) return;
        if (!eng) {
            if (!run) return;
            const o = ['sawtooth', 'square', 'sawtooth'].map(type => { const x = ctx.createOscillator(); x.type = type; return x; });
            const lfo = ctx.createOscillator(), lg = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain(), w = ctx.createBufferSource(), wf = ctx.createBiquadFilter(), wg = ctx.createGain();
            lfo.type = 'triangle'; lfo.frequency.value = 24; lg.gain.value = 5; lfo.connect(lg); o.forEach(x => { lg.connect(x.frequency); x.connect(f); });
            f.type = 'lowpass'; f.Q.value = 2.5; g.gain.value = 0; f.connect(g); g.connect(sfxBus);
            w.buffer = noiseBuf; w.loop = true; wf.type = 'bandpass'; wf.frequency.value = 700; wf.Q.value = 0.6; wg.gain.value = 0; w.connect(wf); wf.connect(wg); wg.connect(sfxBus);
            [...o, lfo, w].forEach(x => x.start());
            eng = { o, lfo, f, g, w, wf, wg };
        }
        const t = ctx.currentTime, r = Math.max(0, Math.min(1.5, ratio)), gear = Math.min(4, Math.floor(r * 4.2)), part = r * 4.2 - gear;
        const fr = 58 + gear * 17 + Math.min(1.4, part) * (62 - gear * 6) + (boost ? 38 : 0);
        eng.o[0].frequency.setTargetAtTime(fr, t, 0.045); eng.o[1].frequency.setTargetAtTime(fr * 0.5, t, 0.045); eng.o[2].frequency.setTargetAtTime(fr * 1.506, t, 0.045);
        eng.lfo.frequency.setTargetAtTime(20 + r * 26, t, 0.1);
        eng.f.frequency.setTargetAtTime(330 + r * 900 + (boost ? 700 : 0), t, 0.07);
        eng.g.gain.setTargetAtTime(run ? 0.026 + 0.026 * Math.min(r, 1.2) + (boost ? 0.018 : 0) : 0, t, 0.08);
        eng.wf.frequency.setTargetAtTime(500 + r * 1300, t, 0.1);
        eng.wg.gain.setTargetAtTime(run ? Math.max(0, r - 0.45) * 0.075 + (boost ? 0.06 : 0) : 0, t, 0.12);
    }
    function engineStop() {
        const e = eng; eng = null;
        if (!e || !ctx) return;
        [e.g, e.wg].forEach(g => g.gain.setTargetAtTime(0, ctx.currentTime, 0.04));
        setTimeout(() => [...e.o, e.lfo, e.w].forEach(x => { try { x.stop(); } catch (_) { /* 이미 멈춤 */ } }), 400);
    }
    /* ---- 드리프트: 타이어 비명(두 갈래 공명) ---- */
    function driftUpdate(level) {
        if (!ctx) return;
        if (!drift) {
            if (level <= 0) return;
            const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = noiseBuf; src.loop = true; g.gain.value = 0;
            const f = [[1150, 14], [1780, 18], [420, 1]].map(([v, q], i) => { const x = ctx.createBiquadFilter(), m = ctx.createGain(); x.type = 'bandpass'; x.frequency.value = v; x.Q.value = q; m.gain.value = [1.5, 1, 0.35][i]; src.connect(x); x.connect(m); m.connect(g); return x; });
            const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 9; lg.gain.value = 45; lfo.connect(lg); lg.connect(f[0].frequency); lg.connect(f[1].frequency);
            g.connect(sfxBus); src.start(); lfo.start();
            drift = { src, lfo, f, g };
        }
        const t = ctx.currentTime;
        drift.g.gain.setTargetAtTime(level > 0 ? 0.13 + 0.13 * level : 0, t, 0.05);
        drift.f[0].frequency.setTargetAtTime(1050 + level * 260, t, 0.12); drift.f[1].frequency.setTargetAtTime(1650 + level * 420, t, 0.12);
    }
    function driftStop() {
        const d = drift; drift = null;
        if (!d || !ctx) return;
        d.g.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        setTimeout(() => [d.src, d.lfo].forEach(x => { try { x.stop(); } catch (_) { /* 이미 멈춤 */ } }), 300);
    }

    /* ---- 배경음악 연주 ---- */
    function drum(c, t, v = 1) {
        if (c === 'k') { voice(bgmBus, 155, t, 0.2, 'sine', 0.5 * v, { to: 42, glide: 0.11, attack: 0.002 }); hiss(bgmBus, t, 0.02, 0.1 * v, 'highpass', 2500); }
        else if (c === 's') { hiss(bgmBus, t, 0.15, 0.24 * v, 'highpass', 1500); voice(bgmBus, 215, t, 0.09, 'triangle', 0.2 * v, { to: 150 }); }
        else if (c === 'h') hiss(bgmBus, t, 0.04, 0.085 * v, 'highpass', 8000);
        else if (c === 'o') hiss(bgmBus, t, 0.2, 0.08 * v, 'highpass', 7000);
        else if (c === 't') voice(bgmBus, 190, t, 0.17, 'sine', 0.27 * v, { to: 95 });
    }
    function play(S, step, t) {
        const T = S.T, len = 60 / (S.bpm * bgm.rate) / 4, n = step % 16, bi = Math.floor(step / 16), intro = bi < 2 && S.T !== THEMES.lobby, b = S.bars[(bi - (intro ? 0 : S.T === THEMES.lobby ? 0 : 2) + S.bars.length) % S.bars.length], sec = Math.floor(((bi - 2) % 20) / 4), soft = S.T === THEMES.lobby ? 0.6 : 1;
        const deg = d => { const L = T.scale.length; return S.root + T.scale[((d % L) + L) % L] + 12 * Math.floor(d / L); };
        // 5음계 테마도 화음은 장음계에서 쌓는다
        const chordScale = T.scale.length === 5 ? MAJOR : T.scale, cd = d => S.root + chordScale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
        const pat = DRUMS[T.drums][bi % 4 === 3 ? 1 : 0][n];
        if (pat && pat !== '.') drum(pat, t, soft);
        if (n % 4 === 2 && T.drums !== 'shuffle') drum('h', t, 0.7);
        if (n === 0 && !intro && (bi - 2) % 8 === 0) hiss(bgmBus, t, 1.1, 0.13 * soft, 'highpass', 5200);
        const bs = BASS[T.bass][n];
        if (bs !== '.') { const r = cd(b.deg) - 24 + (bs === 'X' ? 12 : 0); voice(bgmBus, mtof(r < 36 ? r + 12 : r), t, len * 1.5, 'sawtooth', 0.2 * soft, { lp: 900, lpTo: 220, q: 5 }); voice(bgmBus, mtof(r < 36 ? r : r - 12), t, len * 1.5, 'sine', 0.17 * soft); }
        if (intro) { if (n % 2 === 0) voice(bgmBus, mtof(cd(b.deg + [0, 2, 4, 2][(n / 2) % 4]) + 12), t, len * 1.6, T.lead, 0.03 + step * 0.0011, { lp: 500 + step * 110, echo: true }); return; }
        // 화음: 엇박으로 짧게 (네온은 길게 깔린다)
        const stab = T.drums === 'four' ? n === 0 : [3, 6, 11, 14].includes(n);
        if (stab) [0, 2, 4].forEach((k, i) => { let m = cd(b.deg + k); while (m > S.root + 12) m -= 12; voice(bgmBus, mtof(m), t, T.drums === 'four' ? len * 15 : len * 1.3, 'sawtooth', (T.drums === 'four' ? 0.032 : 0.05) * soft, { lp: 1500, detune: (i - 1) * 7, attack: T.drums === 'four' ? 0.08 : 0.005 }); });
        // 빠른 분산화음 (B 부분에서만)
        if (n % 2 === 1 && (sec === 2 || sec === 4)) voice(bgmBus, mtof(cd(b.deg + [0, 2, 4, 7][((n - 1) / 2) % 4]) + 12), t, len, 'square', 0.02 * soft, { lp: 3000, echo: true });
        // 멜로디: 두 오실레이터를 살짝 어긋나게
        const e = b.ev[n];
        if (e) {
            const f = mtof(deg(e[0]) + (T.scale === PENTA ? 0 : 0)), d = len * e[1] * 0.94, v = (T.lead === 'triangle' ? 0.19 : 0.082) * (soft < 1 ? 0.7 : 1);
            [-6, 6].forEach(dt => voice(bgmBus, f, t, d, T.lead, v, { detune: dt, lp: T.lead === 'triangle' ? 6000 : 3400, lpTo: 1500, hold: 0.55, echo: true }));
            if (T.lead === 'triangle') voice(bgmBus, f * 2, t, Math.min(d, 0.25), 'sine', 0.05, { echo: true });
        }
    }
    function bgmTick() {
        if (!ctx || !bgm.song) return;
        if (ctx.state !== 'running') { bgm.next = ctx.currentTime + 0.1; return; }
        if (bgm.next < ctx.currentTime - 0.3) bgm.next = ctx.currentTime + 0.05;   // 탭이 멈췄다 돌아오면 밀린 음을 건너뛴다
        while (bgm.next < ctx.currentTime + 0.25) {
            if (settings.bgm > 0) play(bgm.song, bgm.step, bgm.next);
            bgm.next += 60 / (bgm.song.bpm * bgm.rate) / 4;
            bgm.step++;
        }
    }
    function startBgm(mapId) {
        init();
        if (!ctx) return;
        stopBgm();
        bgm.song = song(mapId); bgm.step = 0; bgm.rate = 1;
        bgm.next = ctx.currentTime + 0.1;
        echo.delayTime.value = 60 / bgm.song.bpm * 0.75;
        bgm.timer = setInterval(bgmTick, 60);
        bgmTick();
    }
    function stopBgm() {
        if (bgm.timer) clearInterval(bgm.timer);
        bgm.timer = bgm.song = null;
    }

    return {
        tone, noise,                                           // 아이템전 효과음(item-sfx.js)이 쓴다
        init, apply, startBgm, stopBgm, engineUpdate, engineStop, driftUpdate, driftStop,
        beep(n) {                                              // 3·2·1·GO!
            if (n === 'go') { [784, 988, 1175].forEach(f => tone(f, 0.75, 'sawtooth', 0.09, 0, 0, { lp: 4200, hold: 0.4 })); noise(0.5, 0.16, 3000, 9000, 'highpass'); tone(98, 0.4, 'sine', 0.3, 0, 49); }
            else { [392, 494].forEach(f => tone(f, 0.24, 'square', 0.09, 0, 0, { lp: 2600, hold: 0.5 })); tone(130, 0.18, 'sine', 0.25, 0, 65); }
        },
        boost() { noise(0.95, 0.42, 300, 5200, 'bandpass', 0, 0.8, 0.05); tone(95, 0.55, 'sawtooth', 0.2, 0, 480, { lp: 1800 }); tone(70, 0.35, 'sine', 0.42, 0, 38); [660, 990, 1320].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, 0.05 + i * 0.05, f * 1.5)); },
        pad() { [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.15, 'square', 0.09, i * 0.045, 0, { lp: 4500 })); noise(0.5, 0.26, 700, 4600, 'bandpass', 0.02, 0.8); },
        charge() { [880, 1175, 1760].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, i * 0.06)); noise(0.35, 0.05, 6000, 11000, 'highpass', 0.08); },
        hit() { noise(0.2, 0.55, 900, 130, 'lowpass'); tone(125, 0.2, 'sine', 0.45, 0, 45); [523, 811, 1390].forEach(f => tone(f, 0.13, 'square', 0.035, 0.005, f * 0.94)); },
        jump() { tone(240, 0.42, 'triangle', 0.24, 0, 820); noise(0.5, 0.16, 500, 2800, 'bandpass', 0, 0.7, 0.08); },
        land(p) { noise(0.25, Math.min(0.5, 0.18 + p * 0.5), 700, 90, 'lowpass'); tone(100, 0.24, 'sine', Math.min(0.5, 0.2 + p * 0.4), 0, 42); noise(0.16, 0.05, 1500, 1100, 'bandpass', 0.03, 9); },
        check(n) { [784, 1175].forEach((f, i) => tone(f * Math.pow(2, (n - 1) / 6), 0.2, 'triangle', 0.17, i * 0.08)); },
        lap() { [659, 784, 1047, 1319].forEach((f, i) => tone(f, i === 3 ? 0.4 : 0.14, 'square', 0.085, i * 0.09, 0, { lp: 4000 })); },
        finalLap() {                                           // 팡파르 후 곡이 빨라진다
            [784, 784, 784, 1047, 1319].forEach((f, i) => { const d = [0, 0.11, 0.22, 0.33, 0.5][i]; tone(f, i > 2 ? 0.34 : 0.1, 'square', 0.1, d, 0, { lp: 4200 }); tone(f / 2, i > 2 ? 0.34 : 0.1, 'sawtooth', 0.06, d, 0, { lp: 2400 }); });
            if (bgm.song) { bgm.rate = 1.13; echo && (echo.delayTime.value = 60 / (bgm.song.bpm * 1.13) * 0.75); }
        },
        finish() {
            stopBgm();
            [[523, 0], [523, 0.13], [523, 0.26], [698, 0.4], [880, 0.62], [784, 0.84], [880, 1.0], [1047, 1.18]].forEach(([f, d], i, a) => { const l = i === a.length - 1 ? 1.4 : 0.2; tone(f, l, 'square', 0.1, d, 0, { lp: 4200, hold: 0.5 }); tone(f * 0.75, l, 'sawtooth', 0.05, d, 0, { lp: 2600, hold: 0.5 }); tone(f / 2, l, 'triangle', 0.13, d, 0, { hold: 0.5 }); });
            noise(3.4, 0.17, 900, 1500, 'bandpass', 0.35, 0.5, 0.6); noise(2.8, 0.08, 2600, 2000, 'bandpass', 0.5, 0.8, 0.5);   // 관중 함성
        },
        click() { tone(620, 0.07, 'triangle', 0.17, 0, 980); }
    };
})();

['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
    window.addEventListener(ev, () => SFX.init(), { passive: true })
);
