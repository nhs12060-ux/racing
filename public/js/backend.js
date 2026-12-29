// 서버 연동: Firebase(인증 + Realtime Database). 설정이 없으면 이 브라우저에만 저장하는 로컬 모드.
import { store } from './store.js';
import { firebaseConfig } from './firebase-config.js';
import { CHARS } from './characters.js';
import { PETS, packPet } from './pet-data.js';
import { fixGrowth, maxGrowth } from './pet-growth.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
const ROOM_MAX = 8;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/* 닉네임 → DB 키/이메일에 쓸 수 있는 16진수 */
const hex = s => Array.from(new TextEncoder().encode(s.trim().toLowerCase()), b => b.toString(16).padStart(2, '0')).join('');
const emailOf = name => 'p' + hex(name) + '@players.kartmini.app';
/* 관리자: 구글로 로그인한 이메일의 SHA-256 과 비교한다. 공개 저장소에 주소가 드러나지 않게 해시만 둔다 */
const ADMINS = ['bb36b5f607748ea76d358c1f291bddc2413131de2a5d705ccef6b68d31191f6f'];
const sha256 = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), b => b.toString(16).padStart(2, '0')).join('');
async function isAdmin(user) {
    const g = (user.providerData || []).find(p => p.providerId === 'google.com');      // 구글이 확인해 준 이메일만 인정
    return !!(g && g.email) && ADMINS.includes(await sha256(g.email.trim().toLowerCase()));
}
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12);
const fail = msg => { const e = new Error(msg); e.userMessage = msg; return e; };

const newProfile = name => ({ name, coins: 50, trophies: 0, cars: { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 13: true }, paints: { 0: true, 1: true }, car: 13, char: 1, login: '', paint: 0, ups: {}, records: {}, itemRecords: {}, pets: { 1: true }, pet: 1, petSkin: {}, petSkins: {}, petXp: {}, petLove: {}, petUp: {} });
/* Realtime Database 는 1,2,3… 키를 배열로 돌려줄 수 있어 항상 객체로 되돌린다 */
const asMap = v => { const o = {}; if (v) Object.keys(v).forEach(k => { if (v[k] !== null && v[k] !== undefined) o[k] = v[k]; }); return o; };
function normalize(p, name) {
    const o = Object.assign(newProfile(name), p || {});
    ['cars', 'paints', 'ups', 'records', 'itemRecords', 'pets', 'petSkin', 'petSkins', 'petXp', 'petLove', 'petUp'].forEach(k => { o[k] = asMap(o[k]); });
    Object.keys(o.ups).forEach(k => { o.ups[k] = asMap(o.ups[k]); });
    [1, 2, 3, 4, 5, 6, 13].forEach(i => { o.cars[i] = true; });
    o.paints[0] = o.paints[1] = o.pets[1] = true;                    // 치즈냥이는 처음부터 함께한다
    delete o.tickets; delete o.ticketDay;                    // 없앤 기능의 옛 저장값
    if (!p || !(p.mapv >= 2)) { [1, 12, 14].forEach(i => { delete o.records[i]; }); }                                     // 코스를 새로 설계한 맵의 옛 기록은 비교할 수 없어 지운다
    if (!p || !(p.mapv >= 3)) { [3, 6, 10, 17, 18].forEach(i => { delete o.records[i]; }); o.mapv = 3; }         // 3바퀴에서 2바퀴로 바뀐 맵의 옛 기록도 지운다
    if (!o.cars[o.car]) o.car = 1;
    if (!o.paints[o.paint]) o.paint = 0;
    if (!CHARS[o.char]) o.char = 1;
    if (o.pet !== 0 && !(PETS[o.pet] && o.pets[o.pet])) o.pet = 1;  // 0: 펫 없이 달리기
    fixGrowth(o, PETS);
    Object.keys(o.petSkin).forEach(id => { if (!PETS[id] || (o.petSkin[id] && !(PETS[id].skins[o.petSkin[id]] && o.petSkins[`${id}_${o.petSkin[id]}`]))) o.petSkin[id] = 0; });
    return o;
}

/* ───────── 로컬 DB: Realtime Database 와 같은 모양. 같은 브라우저의 탭끼리 동기화 ───────── */
function localDb() {
    const KEY = 'kart_localdb', subs = new Set();
    const ch = 'BroadcastChannel' in window ? new BroadcastChannel('kart-localdb') : null;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
    const dig = (o, parts) => parts.reduce((a, k) => (a && a[k] !== undefined ? a[k] : null), o);
    const split = p => p.split('/').filter(Boolean);
    const emit = path => subs.forEach(s => { if ((path + '/').startsWith(s.path + '/') || (s.path + '/').startsWith(path + '/')) s.cb(dig(read(), split(s.path))); });
    const write = (path, val) => {
        const root = read(), ps = split(path), last = ps.pop();
        let o = root;
        ps.forEach(k => { if (typeof o[k] !== 'object' || !o[k]) o[k] = {}; o = o[k]; });
        if (val === null) delete o[last]; else o[last] = val;
        try { localStorage.setItem(KEY, JSON.stringify(root)); } catch { /* 저장 불가 */ }
        emit(path);
        if (ch) ch.postMessage(path);
    };
    if (ch) ch.onmessage = e => emit(e.data);
    const leave = [];
    window.addEventListener('pagehide', () => leave.forEach(p => write(p, null)));
    return {
        now: () => Date.now(),
        get: async p => dig(read(), split(p)),
        set: async (p, v) => write(p, v),
        update: async (p, v) => { const cur = dig(read(), split(p)) || {}; write(p, Object.assign({}, cur, v)); },
        remove: async p => write(p, null),
        on(path, cb) { const s = { path, cb }; subs.add(s); queueMicrotask(() => subs.has(s) && cb(dig(read(), split(path)))); return () => subs.delete(s); },
        top: async (p, child, n) => Object.entries(dig(read(), split(p)) || {}).map(([k, v]) => ({ id: k, ...v })).sort((a, b) => a[child] - b[child]).slice(0, n),
        async onLeave(p) { leave.push(p); return () => { const i = leave.indexOf(p); if (i >= 0) leave.splice(i, 1); }; }
    };
}

async function firebaseDb(cfg) {
    const [A, D, U] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-database.js'), import(SDK + 'firebase-auth.js')]);
    const app = A.initializeApp(cfg);
    const db = D.getDatabase(app), auth = U.getAuth(app);
    let offset = 0;
    D.onValue(D.ref(db, '.info/serverTimeOffset'), s => { offset = s.val() || 0; });
    const r = p => D.ref(db, p);
    return {
        auth, U,
        now: () => Date.now() + offset,
        get: async p => (await D.get(r(p))).val(),
        set: (p, v) => D.set(r(p), v),
        update: (p, v) => D.update(r(p), v),
        remove: p => D.remove(r(p)),
        on: (p, cb) => D.onValue(r(p), s => cb(s.val()), err => console.warn('구독 오류', p, err.message)),
        async top(p, child, n) {
            const s = await D.get(D.query(r(p), D.orderByChild(child), D.limitToFirst(n))), out = [];
            s.forEach(c => { out.push({ id: c.key, ...c.val() }); });
            return out;
        },
        async onLeave(p) { const d = D.onDisconnect(r(p)); await d.remove(); return () => d.cancel(); }
    };
}

async function findConfig() {
    if (location.hostname === 'localhost' && new URLSearchParams(location.search).has('offline')) return null;      // 개발용: 서버 없이 시험
    if (firebaseConfig.apiKey && firebaseConfig.databaseURL) return firebaseConfig;
    if (/\.(web\.app|firebaseapp\.com)$/.test(location.hostname)) {
        try { const c = await (await fetch('/__/firebase/init.json')).json(); if (c.databaseURL) return c; } catch { /* 로컬 모드로 */ }
    }
    return null;
}

const AUTH_MSG = {
    'auth/email-already-in-use': '이미 사용 중인 닉네임입니다.', 'auth/credential-already-in-use': '이미 사용 중인 닉네임입니다.',
    'auth/invalid-credential': '닉네임 또는 비밀번호가 맞지 않습니다.', 'auth/wrong-password': '닉네임 또는 비밀번호가 맞지 않습니다.', 'auth/user-not-found': '닉네임 또는 비밀번호가 맞지 않습니다.',
    'auth/weak-password': '비밀번호는 6자 이상이어야 합니다.', 'auth/too-many-requests': '시도가 너무 많습니다. 잠시 후 다시 해 주세요.',
    'auth/popup-closed-by-user': '구글 로그인 창이 닫혔습니다.', 'auth/cancelled-popup-request': '구글 로그인 창이 이미 열려 있습니다.', 'auth/popup-blocked': '브라우저가 로그인 창을 막았습니다. 팝업을 허용하고 다시 눌러 주세요.',
    'auth/unauthorized-domain': 'Firebase 콘솔의 승인된 도메인에 이 사이트 주소를 추가해 주세요.', 'auth/operation-not-supported-in-this-environment': '이 브라우저에서는 구글 로그인을 쓸 수 없습니다. Chrome 이나 Safari 로 열어 주세요.',
    'auth/network-request-failed': '인터넷 연결을 확인해 주세요.', 'auth/operation-not-allowed': 'Firebase 콘솔에서 익명·이메일·Google 로그인을 켜 주세요.', 'auth/configuration-not-found': 'Firebase 콘솔에서 Authentication 을 시작해 주세요.'
};
const guard = async fn => {
    try { return await fn(); } catch (e) {
        if (e.userMessage) throw e;
        console.warn(e);
        throw fail(AUTH_MSG[e.code] || (/permission/i.test(e.message + e.code) ? '서버 권한이 없습니다. 데이터베이스 규칙을 배포했는지 확인해 주세요.' : '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.'));
    }
};

let db = null, saveTimer = null;
export const backend = {
    mode: 'local', uid: '', guest: true, admin: false, profile: null, ROOM_MAX, error: '',
    get name() { return this.profile.name; },
    now: () => (db ? db.now() : Date.now()),
    /* 코인: 관리자는 줄지 않는다 */
    canPay(n) { return this.admin || this.profile.coins >= n; },
    pay(n) { if (!this.canPay(n)) return false; if (!this.admin) this.profile.coins -= n; return true; },

    async init() {
        const cfg = await findConfig();
        const local = normalize(store.get('profile'), store.get('guest_name') || 'Guest' + (1000 + Math.floor(Math.random() * 9000)));
        store.set('guest_name', local.name);
        if (cfg) {
            try {
                db = await firebaseDb(cfg);
                await db.auth.authStateReady();
                if (!db.auth.currentUser) await db.U.signInAnonymously(db.auth);
                this.mode = 'firebase';
                await this._load(local);
                return;
            } catch (e) {
                console.warn('Firebase 연결 실패 → 로컬 모드', e);
                this.error = AUTH_MSG[e.code] || 'Firebase 연결에 실패해 이 기기에만 저장합니다.';
            }
        }
        db = localDb();
        this.mode = 'local';
        this.uid = 'local-' + Math.random().toString(36).slice(2, 9);     // 탭마다 다른 플레이어
        this.profile = local;
    },

    async _load(seed) {
        const u = db.auth.currentUser;
        this.uid = u.uid;
        this.guest = u.isAnonymous;
        this.admin = !u.isAnonymous && await isAdmin(u);
        const saved = await db.get('users/' + u.uid);
        const p = normalize(saved || seed, (saved || seed || {}).name || 'Guest' + (1000 + Math.floor(Math.random() * 9000)));
        if (!saved) { p.coins = Math.min(p.coins, 1000); p.trophies = 0; }
        if (this.admin) maxGrowth(p, PETS);
        this.profile = p;
        if (!saved) await db.set('users/' + u.uid, p);
    },

    /* 코인·차고 등은 잠깐 모아서 저장 */
    save(now = false) {
        if (this.mode === 'local') { store.set('profile', this.profile); return Promise.resolve(); }
        clearTimeout(saveTimer);
        const uid = this.uid, run = () => db.set('users/' + uid, this.profile).catch(e => console.warn('저장 실패', e.message));
        if (now) return run();
        saveTimer = setTimeout(run, 500);
        return Promise.resolve();
    },

    register: (name, pw) => guard(async () => {
        if (backend.mode !== 'firebase') throw fail('회원가입은 Firebase 연결 후 사용할 수 있습니다.');
        name = cleanName(name);
        if (name.length < 2) throw fail('닉네임은 2~12자로 입력해 주세요.');
        if (pw.length < 6) throw fail('비밀번호는 6자 이상이어야 합니다.');
        const taken = await db.get('names/' + hex(name));
        if (taken && taken !== backend.uid) throw fail('이미 사용 중인 닉네임입니다.');
        const U = db.U, u = db.auth.currentUser;
        if (u && u.isAnonymous) await U.linkWithCredential(u, U.EmailAuthProvider.credential(emailOf(name), pw));   // 게스트 기록을 그대로 계정으로
        else await U.createUserWithEmailAndPassword(db.auth, emailOf(name), pw);
        await db.set('names/' + hex(name), db.auth.currentUser.uid);
        await backend._load(backend.profile);
        backend.guest = false;
        backend.profile.name = name;
        backend.profile.login = hex(name);
        await backend.save(true);
    }),
    google: () => guard(async () => {
        if (backend.mode !== 'firebase') throw fail('구글 로그인은 Firebase 연결 후 사용할 수 있습니다.');
        const U = db.U, provider = new U.GoogleAuthProvider(), u = db.auth.currentUser;
        provider.setCustomParameters({ prompt: 'select_account' });
        if (u && u.isAnonymous) {
            try { await U.linkWithPopup(u, provider); await backend.save(true); }              // 게스트 기록을 그대로 구글 계정으로
            catch (e) {
                const cred = /credential-already-in-use|email-already-in-use/.test(e.code) && U.GoogleAuthProvider.credentialFromError(e);
                if (!cred) throw e;
                await backend.save(true);
                await U.signInWithCredential(db.auth, cred);                               // 이미 가입한 계정이면 그 계정으로
            }
        } else await U.signInWithPopup(db.auth, provider);
        await backend._load(backend.profile);
        backend.guest = false;
    }),
    login: (name, pw) => guard(async () => {
        if (backend.mode !== 'firebase') throw fail('로그인은 Firebase 연결 후 사용할 수 있습니다.');
        await backend.save(true);
        await db.U.signInWithEmailAndPassword(db.auth, emailOf(name), pw);
        await backend._load({ name: cleanName(name) });
    }),
    logout: () => guard(async () => {
        await backend.save(true);
        await db.U.signOut(db.auth);
        await db.U.signInAnonymously(db.auth);
        await backend._load(null);
    }),
    rename: name => guard(async () => {
        name = cleanName(name);
        if (name.length < 2) throw fail('이름은 2~12자로 입력해 주세요.');
        if (backend.guest) throw fail('로그인해야 이름을 바꿀 수 있습니다.');
        const p = backend.profile, key = hex(name), old = hex(p.name), owner = await db.get('names/' + key);
        if (owner && owner !== backend.uid) throw fail('이미 사용 중인 닉네임입니다.');
        if (!owner) await db.set('names/' + key, backend.uid);
        // 예전 이름은 돌려놓는다. 단, 비밀번호 로그인에 쓰는 처음 닉네임은 계속 내 것으로 둔다
        if (old !== key && old !== p.login && await db.get('names/' + old) === backend.uid) await db.remove('names/' + old);
        p.name = name;
        await backend.save(true);
        await Promise.all(Object.keys(p.records).map(m => db.update(`boards/m${m}/${backend.uid}`, { name }).catch(() => {})));   // 랭킹에도 새 이름으로
    }),

    /* 기록: 더 빠를 때만 갱신 */
    async submitRecord(mapId, time, carId) {
        const old = this.profile.records[mapId], best = !old || time < old;
        if (best) this.profile.records[mapId] = time;
        this.save();
        if (best) await guard(() => db.set(`boards/m${mapId}/${this.mode === 'local' ? 'me' : this.uid}`, { name: this.name, time, car: carId, at: this.now() }));
        return best;
    },
    leaderboard: mapId => guard(() => db.top('boards/m' + mapId, 'time', 20)),

    /* ───────── 멀티 방 ───────── */
    async createRoom(mapId) {
        return guard(async () => {
            for (let i = 0; i < 20; i++) {
                const code = Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
                if (await db.get(`rooms/${code}/meta`)) continue;
                await db.set(`rooms/${code}/meta`, { host: this.uid, map: mapId, status: 'waiting', race: 0, startsAt: 0, at: this.now() });
                return this._enter(code);
            }
            throw fail('방 코드를 만들지 못했습니다. 다시 시도해 주세요.');
        });
    },
    async joinRoom(code) {
        return guard(async () => {
            code = String(code).toUpperCase().trim();
            if (!/^[A-Z0-9]{6}$/.test(code)) throw fail('6자리 방 코드를 입력해 주세요.');
            const meta = await db.get(`rooms/${code}/meta`);
            const ps = Object.keys(await db.get(`rooms/${code}/players`) || {});
            if (!meta || (!ps.length && this.now() - meta.at > 60000)) throw fail('방을 찾을 수 없습니다. 코드를 확인해 주세요.');
            if (meta.status === 'race' && !ps.includes(this.uid) && this.now() < meta.startsAt + 600000 && ps.length) throw fail('이미 경주가 시작된 방입니다.');
            if (ps.length >= ROOM_MAX && !ps.includes(this.uid)) throw fail('방이 가득 찼습니다.');
            return this._enter(code);
        });
    },
    async _enter(code) {
        const me = `rooms/${code}/players/${this.uid}`, st = `rooms/${code}/state/${this.uid}`;
        const cancel = [await db.onLeave(me), await db.onLeave(st)];
        await db.set(me, { name: this.name, car: this.profile.car, char: this.profile.char, paint: this.profile.paint, pet: packPet(this.profile), at: this.now() });
        const room = { code, meta: null, players: {}, state: {}, onChange: null, closed: false };
        const offs = [], ready = {};
        const wait = new Promise(res => { ready.res = res; });
        const changed = () => {
            if (room.closed) return;
            if (room.meta && room.players[this.uid]) ready.res();
            // 방장이 나가면 가장 먼저 들어온 사람이 이어받는다
            const ids = Object.keys(room.players).sort((a, b) => room.players[a].at - room.players[b].at || (a < b ? -1 : 1));
            room.order = ids;
            if (room.meta && ids.length && !room.players[room.meta.host] && ids[0] === this.uid) db.update(`rooms/${code}/meta`, { host: this.uid }).catch(() => {});
            if (room.onChange) room.onChange(room);
        };
        offs.push(db.on(`rooms/${code}/meta`, v => { room.meta = v; changed(); }));
        offs.push(db.on(`rooms/${code}/players`, v => { room.players = v || {}; changed(); }));
        offs.push(db.on(`rooms/${code}/state`, v => { room.state = v || {}; }));
        await Promise.race([wait, new Promise((_, rej) => setTimeout(() => rej(fail('방 연결 시간이 초과되었습니다.')), 10000))]);
        Object.assign(room, {
            isHost: () => room.meta && room.meta.host === this.uid,
            setRule: v => guard(() => db.update(`rooms/${code}/meta`, { ...v, status: 'waiting' })),            // 스피드전/아이템전, AI 난이도
            patch: s => db.update(st, s).catch(() => {}),                                                     // 바뀐 칸만 보낸다 (아이템전)
            setMap: m => guard(() => db.update(`rooms/${code}/meta`, { map: m, status: 'waiting' })),
            start: (extra = {}) => guard(async () => {
                await db.remove(`rooms/${code}/state`).catch(() => {});
                await db.update(`rooms/${code}/meta`, { status: 'race', race: (room.meta.race || 0) + 1, startsAt: this.now() + 6500, ...extra });
            }),
            backToLobby: () => db.update(`rooms/${code}/meta`, { status: 'waiting' }).catch(() => {}),
            sync: s => db.set(st, s).catch(() => {}),
            finish: (race, time) => db.update(me, { race, time }).catch(e => console.warn(e.message)),
            leave: async () => {
                if (room.closed) return;
                room.closed = true;
                offs.forEach(f => f());
                cancel.forEach(f => f());
                const last = Object.keys(room.players).filter(id => id !== this.uid).length === 0;
                try { await db.remove(st); await db.remove(me); if (last) await db.remove(`rooms/${code}/meta`); } catch (e) { console.warn(e.message); }
            }
        });
        return room;
    }
};
