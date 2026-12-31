// 앱 시작점: 화면 전환 · 메뉴 창 · 보상 · 메인 루프
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { store, settings, saveSettings } from './store.js';
import { backend } from './backend.js';
import { MAPS, MAP_IDS, trackShape, lapText } from './maps.js';
import { CARS, CAR_IDS, PAINTS, PIGMENTS, MIX_MAX, MIX_PRICE, UPGRADES, STAT_LABELS, carRadar, carScore, upCost, paintColor, paintInfo, mixId, setCarEnv } from './cars.js';
import { CHARS, CHAR_IDS, setCharEnv } from './characters.js';
import { setWorldEnv } from './world.js';
import { createLobby } from './lobby.js';
import { Race, fmt, drawTrack } from './race.js';
import { josa } from './item-race.js';
import { LEVELS, makeCast } from './ai.js';
import { REWARD, RACERS } from './item-data.js';
import { PETS, PET_IDS, RARITY, SKIN_PRICE, packPet } from './pet-data.js';
import { ABILITIES, MAX_STAGE, valuesOf, showValue, baseSpeed } from './pet-abilities.js';
import { BONDS, LOVE_MAX, CARE_PER_DAY, statusOf, gain, care, nextStage } from './pet-growth.js';
import { setPetEnv } from './pet-models.js';
import { createPetStage, petIcon, PREVIEWS } from './pet-stage.js';
import { isMobile, bindTouch, onKey, clearInput, setItemKeys } from './input.js';
import { SFX } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = c => '#' + (c >>> 0).toString(16).padStart(6, '0');
const won = n => Number(n).toLocaleString('ko-KR');

let baseRatio = 1, ratio = 1, slow = 0, frames = 0;
let renderer, lobby, petStage, race = null, room = null, panel = '', lastRace = null, seenRace = 0;
const ui = { map: store.get('map', 11), mode: store.get('mode', 'ai:beginner'), item: store.get('item', false), upCar: 0, rank: 11 };
if (!MAPS[ui.map]) ui.map = 11;

/* ───────── 알림·대화상자 ───────── */
let toastT;
function toast(msg, bad) {
    const t = $('toast');
    t.textContent = msg;
    t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.className = bad ? 'bad' : ''; }, bad ? 3600 : 2000);
}
const attempt = async (fn, btn) => {
    if (btn) btn.disabled = true;
    try { return await fn(); } catch (e) { if (!e.userMessage) console.error(e); toast(e.userMessage || '문제가 생겼습니다. 다시 시도해 주세요.', true); return undefined; } finally { if (btn) btn.disabled = false; }
};
/* 페이지 안 확인창. html 안의 input 값들을 돌려주고, 취소하면 null */
function ask(title, html, ok = '확인', cancel = '취소') {
    return new Promise(res => {
        const f = $('d-form');
        f.innerHTML = `<h2>${title}</h2><div>${html}</div><div class="btns" style="margin:0">${cancel ? `<button type="button" class="act ghost" data-x>${cancel}</button>` : ''}<button class="act">${ok}</button></div>`;
        $('dialog').classList.remove('hide');
        const done = v => { $('dialog').classList.add('hide'); f.onsubmit = null; res(v); };
        f.onsubmit = e => { e.preventDefault(); done(Object.fromEntries(new FormData(f))); };
        const x = f.querySelector('[data-x]');
        if (x) x.onclick = () => done(null);
        ask.cancel = () => done(null);
        (f.querySelector('input') || f.querySelector('.act:not(.ghost)')).focus();
    });
}

/* ───────── 메인 화면 ───────── */
const FACE = `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#91bad3"/><circle cx="50" cy="39.5" r="15.9" fill="#c6dcea"/><path d="M17.6 100V79.5C17.6 71 34 63.5 50 63.5S82.5 71 82.5 79.5V100z" fill="#c6dcea"/></svg>`;
function drawAvatar() {
    const a = store.get('avatar'), el = $('avatar-img');
    el.innerHTML = a ? '' : FACE;
    el.style.backgroundImage = a ? `url(${a})` : '';
}
const coins = () => (backend.admin ? '∞' : won(backend.profile.coins));
function refresh() {
    const p = backend.profile;
    if (backend.restored) { toast(`랭킹에서 내 기록 ${backend.restored}개를 되살렸습니다`); backend.restored = 0; }
    $('my-name').firstElementChild.textContent = p.name;
    $('c-trophy').textContent = won(p.trophies);
    $('c-coin').textContent = $('p-coin').textContent = coins();
    $('net').textContent = backend.mode === 'firebase' ? (backend.guest ? '온라인 · 게스트' : '온라인 · 로그인됨') : '오프라인 모드 · 이 기기에만 저장';
    $('net').classList.toggle('on', backend.mode === 'firebase');
    lobby.setCar(p.car, paintColor(p.car, p.paint), p.char);
    lobby.setPet(packPet(p));
    $('b-pet').textContent = p.pet ? PETS[p.pet].name + ' 장착 중' : '장착 안 함';
    $('b-login').textContent = backend.guest ? '로그인' : backend.admin ? '관리자' : '내 계정';
}
const shots = {};                                              // 신규 코스는 실제 게임 화면을 썸네일로 쓴다 (img/maps)
function mapThumb(cv, id) {
    const m = MAPS[id], g = cv.getContext('2d', { willReadFrequently: true }), w = cv.width, h = cv.height;
    if (m.shot) {
        const pic = shots[id] || (shots[id] = Object.assign(new Image(), { src: `img/maps/${id}.jpg` }));
        const paint = () => { g.drawImage(pic, 0, 0, w, h); const c = document.createElement('canvas'); c.width = Math.round(w * 0.36); c.height = Math.round(h * 0.46); const q = c.getContext('2d'); q.shadowColor = 'rgba(0,10,40,.9)'; q.shadowBlur = 5; drawTrack(q, trackShape(id), c.width, c.height, 8, '#fff', 3.4); g.drawImage(c, w - c.width - 4, h - c.height - 2); };
        if (pic.complete && pic.naturalWidth) return paint();
        pic.addEventListener('load', paint, { once: true });
    }
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, css(m.skyTop)); gr.addColorStop(0.3, css(m.sky)); gr.addColorStop(0.42, css(m.horizon)); gr.addColorStop(0.43, css(m.ground)); gr.addColorStop(1, css(m.groundDot));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    drawTrack(g, trackShape(id), w, h, h * 0.13, m.dark ? '#fff' : css(m.road), h * 0.05);
}

/* ───────── 창 ───────── */
const TITLES = { play: '게임 시작', chars: '캐릭터 선택', garage: '자동차 선택', shop: '상점', upgrade: '카트 업그레이드', pets: '펫', settings: '설정', ranking: '랭킹', room: '멀티 레이스', account: '계정' };
const body = $('p-body');
function open(name) {
    panel = name;
    $('p-title').textContent = TITLES[name];
    const side = name === 'chars' || name === 'garage' || name === 'shop' || name === 'upgrade' || name === 'pets';
    $('panel').classList.toggle('side', side);
    $('panel').classList.remove('hide');
    $('home').classList.toggle('hide', side);
    lobby.setView(name === 'chars' ? 'char' : side ? 'garage' : 'home');
    if (name === 'chars') ui.char = backend.profile.char;
    if (name !== 'pets') petStage.hide();
    if (name === 'pets') { ui.pet = backend.profile.pet || 1; ui.petSkin = backend.profile.petSkin[ui.pet] || 0; }
    $('rail').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.open === name));
    if (name === 'upgrade') ui.upCar = backend.profile.car;
    if (side) { ui.look = { car: backend.profile.car, paint: backend.profile.paint }; ui.mix = { mode: 'b', picks: [] }; }
    render();
    body.scrollTop = 0;
}
function close() {
    if (room && panel === 'room') { leaveRoom(); }
    panel = '';
    $('panel').classList.add('hide');
    $('home').classList.remove('hide');
    petStage.hide();
    lobby.setView('home');
    refresh();
}
const render = () => VIEWS[panel] && VIEWS[panel]();
const thumbs = () => body.querySelectorAll('canvas[data-map]').forEach(c => mapThumb(c, c.dataset.map));
const best = id => backend.profile[ui.item ? 'itemRecords' : 'records'][id];
const rules = (on, act) => `<div class="rule">${[[0, 'fa-gauge-high', '스피드전', '드리프트와 부스터로 겨루는 정통 레이스'], [1, 'fa-gift', '클래식 아이템전', `${RACERS}명이 아이템으로 공격·방어·역전`]].map(([v, i, n, d]) => `<button data-act="${act}:${v}" class="${!!v === !!on ? 'on' : ''}"><i class="fa-solid ${i}"></i><span>${n}<small>${d}</small></span></button>`).join('')}</div>`;
const PRO_NOTE = '<p class="pro-note"><b>최고 난이도</b> 나와 똑같은 카트 물리로 달립니다. 트랙을 분석해 최적의 라인과 지름길을 고르고, 드리프트로 모은 부스터를 가장 이득인 곳에서 쓰며, 아이템도 상황을 보고 아껴 씁니다.</p>';
const mapCard = (id, on) => `<button class="mapc ${on ? 'on' : ''}" data-act="map:${id}"><canvas width="320" height="180" data-map="${id}"></canvas><div><b>${MAPS[id].name}</b><p>${MAPS[id].desc}</p>${trackShape(id).forks.length ? `<u><i></i>지름길 ${trackShape(id).forks.length}곳</u>` : ''}<small>${lapText(id)}</small><span><i class="stars">${'★'.repeat(MAPS[id].level)}${'☆'.repeat(5 - MAPS[id].level)}</i><em>${fmt(best(id))}</em></span></div></button>`;

const VIEWS = {
    play() {
        if (ui.item && ui.mode === 'solo') ui.mode = 'ai:beginner';          // 아이템전은 상대가 있어야 한다
        const modes = [...(ui.item ? [] : [['solo', '타임어택', '혼자 최고 기록 도전']]), ...Object.entries(LEVELS).map(([k, l]) => ['ai:' + k, `AI 대전 · ${l.label}`, `<em>${l.en}</em> AI ${ui.item ? RACERS - 1 : 5}명 · 코인 ×${l.coin}`])];
        body.innerHTML = `${rules(ui.item, 'rule')}<div class="seg">${modes.map(([k, n, d]) => `<button data-act="mode:${k}" class="${ui.mode === k ? 'on' : ''}${k === 'ai:pro' ? ' pro' : ''}">${n}<small>${d}</small></button>`).join('')}<button data-act="go:room">멀티 레이스<small>친구와 최대 8명</small></button></div>${ui.mode === 'ai:pro' ? PRO_NOTE : ''}
            <h3>트랙 고르기</h3><div class="maps">${MAP_IDS.map(id => mapCard(id, id === ui.map)).join('')}</div>
            <div class="foot go"><span><small>${ui.item ? '아이템전' : '스피드전'} · 고른 트랙</small><b>${MAPS[ui.map].name}</b></span><button class="act main" data-act="race"><i class="fa-solid fa-flag-checkered"></i> 게임 시작</button></div>`;
        thumbs();
    },
    chars() {
        const id = ui.char, c = CHARS[id], using = backend.profile.char === id;
        lobby.setHero(id);
        body.innerHTML = `<h3>${c.name}</h3><dl class="info"><dt>포지션</dt><dd>${c.role}</dd><dt>특징</dt><dd>${c.trait}</dd><dt>컬러</dt><dd>${c.tone}</dd><dt>효과</dt><dd>${c.effect}</dd></dl>
            <div class="cars">${CHAR_IDS.map(i => `<button class="carc ${i === id ? 'on' : ''}" data-act="char:${i}"><i style="background:${css(CHARS[i].color)}"></i><b>${CHARS[i].name}</b><small>${CHARS[i].role} · ${CHARS[i].trait}</small><em>${backend.profile.char === i ? '사용 중' : ''}</em></button>`).join('')}</div>
            <div class="foot"><button class="act wide main" data-act="pickchar" ${using ? 'disabled' : ''}>${using ? '지금 쓰는 캐릭터입니다' : c.name + ' 선택하기'}</button></div>`;
    },
    pets() {
        const p = backend.profile, id = ui.pet, P = PETS[id], own = !!p.pets[id], sk = ui.petSkin, ownSkin = !sk || !!p.petSkins[id + '_' + sk], on = p.pet === id && (p.petSkin[id] || 0) === sk;
        const price = (own ? 0 : P.price) + (ownSkin ? 0 : SKIN_PRICE[P.rarity]), poor = !backend.canPay(price), coin = '<i class="fa-solid fa-coins"></i>';
        petStage.show(id, sk);
        const label = !own ? '데려오기' : `${P.skins[sk].name} 색 얻기`;
        body.innerHTML = `<div class="pet-top"><h3>${P.name}</h3><div class="pet-stars" role="img" aria-label="${RARITY[P.rarity].name} 등급, 별 ${P.rarity}개">${'★'.repeat(P.rarity)}<i>${'★'.repeat(4 - P.rarity)}</i><em style="background:${RARITY[P.rarity].color}">${RARITY[P.rarity].name}</em></div><p>${P.desc}</p>${petGauges(id)}</div>
            <div class="pet-grid">${PET_IDS.map(i => `<button data-act="pet:${i}" class="${i === id ? 'on' : ''}${p.pets[i] ? '' : ' lock'}" aria-label="${PETS[i].name}${p.pets[i] ? '' : ', 잠김'}"><img alt="" data-pet="${i * 10 + (i === id ? sk : p.petSkin[i] || 0)}">${p.pets[i] ? '' : '<i class="fa-solid fa-lock"></i>'}${p.pet === i ? '<b>장착 중</b>' : ''}<span><em style="color:${RARITY[PETS[i].rarity].color}">${RARITY[PETS[i].rarity].name}</em><i class="fa-solid ${ABILITIES[i].icon}" style="color:${ABILITIES[i].color}"></i> ${PETS[i].name}</span></button>`).join('')}</div>
            ${petTabs(id, own)}
            ${ui.petTab === 'look' ? `<h3>색상 · ${P.skins[sk].name}</h3><div class="pet-skins">${P.skins.map((s, i) => `<button data-act="petskin:${i}" class="${i === sk ? 'on' : ''}" title="${s.name}" aria-label="${s.name}" style="background:${s.dot}">${!i || p.petSkins[id + '_' + i] ? '' : `<small>${SKIN_PRICE[P.rarity]}</small>`}</button>`).join('')}</div>
            <h3>움직임 미리 보기</h3><div class="pet-acts">${Object.entries(PREVIEWS).map(([k, [n]]) => `<button data-act="petact:${k}">${n}</button>`).join('')}</div>
            <p class="note">색은 겉모습만 바꿉니다. 왼쪽 펫은 끌어서 돌리고 휠이나 두 손가락으로 확대할 수 있습니다.</p>` : ''}
            <div class="foot"><button class="act wide ${on ? 'ghost' : 'gold'}" data-act="petgo" ${price && poor ? 'disabled' : ''}>${on ? '해제하기' : !price ? '장착하기' : poor ? `코인이 ${won(price - p.coins)}개 부족합니다` : `${coin} ${won(price)} 코인으로 ${label}`}</button></div>`;
        petThumbs();
    },
    garage() { carPanel(false); },
    shop() { carPanel(true); },
    upgrade() {
        const p = backend.profile, id = ui.upCar, up = p.ups[id] || {};
        lobby.setCar(id, paintColor(id, p.paint), p.char);
        body.innerHTML = `<label class="field">강화할 차<select data-change="upcar">${CAR_IDS.filter(i => p.cars[i]).map(i => `<option value="${i}" ${i === id ? 'selected' : ''}>${CARS[i].name}</option>`).join('')}</select></label>
            ${statView(id, up, Object.keys(up).length ? carRadar(id) : null, '업그레이드 전')}
            ${UPGRADES.map(u => { const lv = up[u.id] || 0, c = upCost(lv); return `<div class="up"><div><b>${u.name}</b> <small>${u.desc}</small><div class="pips">${[0, 1, 2, 3, 4].map(i => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div><button class="act gold" data-act="up:${u.id}" ${lv >= 5 || !backend.canPay(c) ? 'disabled' : ''}>${lv >= 5 ? '최대' : `<i class="fa-solid fa-coins"></i> ${c}`}</button></div>`; }).join('')}
            <p class="note">업그레이드는 타임어택과 AI 대전에 적용됩니다. 멀티 레이스는 모두 기본 성능으로 공정하게 달립니다.</p>`;
    },
    settings() {
        body.innerHTML = `<div class="two"><div>
            <label class="field">배경음악 <input type="range" min="0" max="100" value="${settings.bgm}" data-set="bgm"></label>
            <label class="field">효과음 <input type="range" min="0" max="100" value="${settings.sfx}" data-set="sfx"></label>
            ${isMobile() ? '' : `<label class="check"><input type="checkbox" data-set="autoGas" ${settings.autoGas ? 'checked' : ''}>자동 가속 (브레이크로만 감속)</label>`}
            <label class="field">화질<select data-set="quality"><option value="high" ${settings.quality === 'high' ? 'selected' : ''}>높음 (그림자·선명하게)</option><option value="low" ${settings.quality === 'low' ? 'selected' : ''}>낮음 (느린 기기용)</option></select></label>
            <button class="act wide" data-act="go:account"><i class="fa-solid fa-user"></i> ${backend.guest ? '로그인 / 회원가입' : '계정 관리'}</button></div>
            <div><h3>조작법</h3><div class="keys">
            <span><kbd>←</kbd> <kbd>→</kbd></span><span>핸들</span><span><kbd>↑</kbd></span><span>가속</span><span><kbd>↓</kbd></span><span>브레이크 · 후진</span>
            <span><kbd>Shift</kbd> + <kbd>←</kbd><kbd>→</kbd></span><span>드리프트 (게이지가 차면 부스터 충전, 최대 2개 · 그냥 코너를 돌아도 조금씩 충전)</span><span><kbd>Space</kbd></span><span>부스터 (아이템전에서는 <kbd>Z</kbd>)</span><span><kbd>Space</kbd> · <kbd>Ctrl</kbd></span><span>아이템전: 첫째 칸 · 둘째 칸 아이템 쓰기 (휴대폰은 아이템 칸을 누르기)</span>
            <span><kbd>C</kbd></span><span>뒤 보기</span><span><kbd>R</kbd></span><span>조금 뒤에서 원래 방향으로 다시 출발</span><span><kbd>Esc</kbd></span><span>일시정지 (달리는 동안 숨긴 마우스 커서도 다시 나옵니다)</span><span><kbd>M</kbd></span><span>소리 켜기 · 끄기</span></div>
            <p class="note" style="margin-top:1rem"><b>휴대폰</b> · 가속은 자동입니다. 화면 왼쪽 화살표로 핸들, 오른쪽 버튼으로 드리프트·부스터·브레이크를 씁니다. 출발 신호 직전에 부스터 버튼을 누르면 스타트 부스터! 가로로 돌리면 더 넓게 보입니다.</p><p class="note" style="margin-top:.6rem"><b>요령</b> · 드리프트로 게이지를 채우면 부스터가 충전되고 <kbd>Space</kbd>로 씁니다. 노란 점선 지름길과 바닥의 부스터 패드를 노리세요. 출발 신호 직전에 <kbd>↑</kbd>를 누르면 스타트 부스터! 빠를수록 핸들이 덜 꺾이니 급커브 전에는 살짝 감속하세요. Shift 대신 <kbd>K</kbd>도 됩니다.</p></div></div>`;
    },
    account() {
        const off = backend.mode !== 'firebase';
        if (!backend.guest) { body.innerHTML = `<p style="margin-bottom:1rem"><b>${esc(backend.name)}</b> 님으로 로그인되어 있습니다.${backend.admin ? ' <span class="chip">관리자 · 코인 무제한</span>' : ''}</p><div class="btns" style="max-width:26rem"><button class="act" data-act="rename">이름 바꾸기</button><button class="act ghost" data-act="logout">로그아웃</button></div>`; return; }
        body.innerHTML = `${off ? '<p class="note warn"><b>아직 로그인할 수 없습니다.</b> 서버에 연결하지 못해 기록이 이 기기에만 저장됩니다. ${esc(backend.error || "")} 인터넷 연결을 확인하고 페이지를 새로고침해 주세요.</p>' : ''}
            <form id="f-acc" style="max-width:26rem"><fieldset ${off ? 'disabled' : ''}><button type="button" class="act wide google" data-act="google"><svg viewBox="0 0 48 48"><path fill="#4285f4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2.1 5-4.4 6.6v5.5h7.1c4.1-3.8 6.5-9.4 6.5-16.1z"/><path fill="#34a853" d="M24 46c5.9 0 10.9-2 14.5-5.4l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.9-12.3-9.1H4.4v5.7C8 41 15.4 46 24 46z"/><path fill="#fbbc05" d="M11.7 28.1a13 13 0 0 1 0-8.2v-5.7H4.4a22 22 0 0 0 0 19.6z"/><path fill="#ea4335" d="M24 10.8c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.2 29.9 2 24 2 15.4 2 8 7 4.4 14.2l7.3 5.7C13.5 14.7 18.3 10.8 24 10.8z"/></svg>구글로 로그인</button><p class="or">또는</p><label class="field">닉네임<input type="text" name="name" maxlength="12" autocomplete="username" required></label>
            <label class="field">비밀번호 (6자 이상)<input type="password" name="pw" maxlength="40" autocomplete="current-password" required></label>
            <div class="btns" style="margin-top:0"><button class="act" value="login">로그인</button><button class="act ghost" value="register">회원가입</button></div></fieldset></form>
            <p class="note" style="margin-top:1rem">회원가입하면 지금 게스트로 모은 코인과 기록이 그대로 이어집니다. 나중에 이름을 바꿔도 로그인할 때는 처음 가입한 닉네임을 씁니다.</p>`;
        $('f-acc').onsubmit = e => {
            e.preventDefault();
            const f = new FormData(e.target), reg = e.submitter && e.submitter.value === 'register';
            attempt(async () => {
                await (reg ? backend.register : backend.login)(f.get('name'), f.get('pw'));
                toast(`${backend.name}님, 환영합니다!`);
                refresh(); close();
            }, e.submitter);
        };
    },
    async ranking() {
        const id = ui.rank;
        body.innerHTML = `<label class="field">트랙<select data-change="rank">${MAP_IDS.map(i => `<option value="${i}" ${i === id ? 'selected' : ''}>${MAPS[i].name}</option>`).join('')}</select></label><ol class="rows" id="rk"><li>불러오는 중…</li></ol>`;
        try {
            const list = await backend.leaderboard(id);
            if (panel !== 'ranking' || ui.rank !== id) return;
            $('rk').innerHTML = list.length ? list.map((r, i) => `<li class="${r.id === backend.uid || r.id === 'me' ? 'me' : ''}"><i>${['🥇', '🥈', '🥉'][i] || i + 1}</i><span>${esc(r.name)} <small>${CARS[r.car] ? CARS[r.car].name : ''}</small></span><em>${fmt(r.time)}</em></li>`).join('') : '<li>아직 기록이 없습니다. 첫 번째 주인공이 되어 보세요!</li>';
        } catch (e) { if ($('rk')) $('rk').innerHTML = `<li>${esc(e.userMessage || '불러오지 못했습니다.')}</li>`; }
    },
    room() {
        if (!room) {
            body.innerHTML = `<div class="two"><div><h3>방 만들기</h3><label class="field">트랙<select id="rm-map">${MAP_IDS.map(i => `<option value="${i}" ${i === ui.map ? 'selected' : ''}>${MAPS[i].name}</option>`).join('')}</select></label><button class="act wide" data-act="create">방 만들기</button></div>
                <div><h3>코드로 참여</h3><label class="field">6자리 방 코드<input type="text" id="rm-code" maxlength="6" autocapitalize="characters" autocomplete="off" style="text-transform:uppercase;letter-spacing:.3em;font-weight:900;text-align:center"></label><button class="act wide" data-act="join">참여하기</button></div></div>
                ${backend.mode === 'local' ? '<p class="note" style="margin-top:1rem">오프라인 모드에서는 같은 브라우저의 다른 탭끼리만 연결됩니다. 친구와 하려면 Firebase 연결이 필요합니다.</p>' : ''}`;
            return;
        }
        const host = room.isHost(), m = room.meta;
        const link = location.origin + location.pathname + '?room=' + room.code;
        if (body.dataset.room !== room.code || !$('rm-list')) {
            body.dataset.room = room.code;
            body.innerHTML = `<div class="two"><div><small class="note">방 코드</small><div class="code">${room.code}</div>${backend.mode === 'local' ? '<p class="note warn">Firebase에 연결되면 여기에 초대 QR코드가 나타납니다. 지금은 같은 브라우저의 다른 탭에서만 이 코드로 참여할 수 있습니다.</p>' : '<div class="invite"><div id="qr"></div><p class="note">휴대폰 카메라로 QR코드를 찍으면 이 방으로 바로 들어옵니다.</p><button class="act" data-act="copy">초대 링크 복사</button></div>'}</div>
                <div><div id="rm-info"></div><h3 id="rm-cnt"></h3><ul class="rows" id="rm-list"></ul><div class="btns"><button class="act ghost" data-act="leave">나가기</button><button class="act" id="rm-go" data-act="start">레이스 시작</button></div></div></div>`;
            if (backend.mode !== 'local') loadQr(link);
        }
        room.link = link;
        const ai = LEVELS[m.level] ? m.level : 'mid';
        $('rm-info').innerHTML = host ? `${rules(m.item, 'roomrule')}${m.item ? `<label class="field">빈자리를 채울 AI<select data-change="roomlevel">${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}" ${k === ai ? 'selected' : ''}>${l.label} (${l.en})</option>`).join('')}</select></label>` : ''}<label class="field">트랙<select data-change="roommap">${MAP_IDS.map(i => `<option value="${i}" ${i === m.map ? 'selected' : ''}>${MAPS[i].name}</option>`).join('')}</select></label>` : `<p style="margin-bottom:1rem"><b>${m.item ? `클래식 아이템전 (빈자리는 AI ${LEVELS[ai].label})` : '스피드전'}</b><br>트랙 <b>${MAPS[m.map] ? MAPS[m.map].name : ''}</b></p>`;
        $('rm-cnt').textContent = `참가자 ${room.order.length}/${backend.ROOM_MAX}`;
        $('rm-list').innerHTML = room.order.map(id => `<li class="${id === backend.uid ? 'me' : ''}"><i>${id === m.host ? '👑' : '🏎️'}</i><span>${esc(room.players[id].name)}</span><small>${(CARS[room.players[id].car] || CARS[1]).name}</small></li>`).join('');
        $('rm-go').classList.toggle('hide', !host);
    }
};
function loadQr(text) {
    const draw = () => { const q = $('qr'); if (q && window.QRCode) { q.innerHTML = ''; new window.QRCode(q, { text, width: 256, height: 256, correctLevel: window.QRCode.CorrectLevel.M }); } };
    if (window.QRCode) return draw();
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
    s.onload = draw;
    s.onerror = () => $('qr') && $('qr').remove();
    document.head.append(s);
}

/* 능력치: 막대 / 육각형 전환. cmp 가 있으면 점선으로 겹쳐 비교한다 */
function statView(id, up, cmp, cmpName) {
    const v = carRadar(id, up), hex = store.get('statView', 'hex') === 'hex', pct = x => Math.round(x * 100);
    const tabs = `<div class="stat-tabs" role="group" aria-label="능력치 보기 방식"><button data-act="stat:hex" class="${hex ? 'on' : ''}">육각형</button><button data-act="stat:bar" class="${hex ? '' : 'on'}">막대</button></div>`;
    if (!hex) return tabs + `<div class="stats">${STAT_LABELS.map((n, i) => `<div>${n}<span><i style="width:${pct(v[i])}%"></i></span><em>${pct(v[i])}</em></div>`).join('')}</div>`;
    const pt = (i, r) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [150 + Math.cos(a) * r, 118 + Math.sin(a) * r]; };
    const poly = f => STAT_LABELS.map((_, i) => pt(i, 84 * f(i)).map(n => n.toFixed(1)).join()).join(' ');
    return tabs + `<svg class="radar" viewBox="0 0 300 240" role="img" aria-label="${STAT_LABELS.map((n, i) => n + ' ' + pct(v[i])).join(', ')}">
        ${[1, 0.75, 0.5, 0.25].map(k => `<polygon class="grid" points="${poly(() => k)}"/>`).join('')}
        ${STAT_LABELS.map((_, i) => { const p = pt(i, 84); return `<line class="grid" x1="150" y1="118" x2="${p[0]}" y2="${p[1]}"/>`; }).join('')}
        ${cmp ? `<polygon class="cmp" points="${poly(i => cmp[i])}"/>` : ''}<polygon class="val" points="${poly(i => v[i])}"/>
        ${v.map((x, i) => { const p = pt(i, 84 * x); return `<circle cx="${p[0]}" cy="${p[1]}" r="3.4"/>`; }).join('')}
        ${STAT_LABELS.map((n, i) => { const p = pt(i, 97), a = i % 3 === 0 ? 'middle' : i < 3 ? 'start' : 'end'; return `<text x="${p[0]}" y="${p[1] + (i === 0 ? -8 : i === 3 ? 4 : -2)}" text-anchor="${a}">${n}<tspan x="${p[0]}" dy="13">${pct(v[i])}</tspan></text>`; }).join('')}
    </svg>${cmp ? `<p class="legend"><i></i>${cmpName}</p>` : ''}`;
}

/* 색 섞기: 물감을 2개 이상 고르면 바로 차에 칠해 보여 준다 */
function mixBox() {
    const { mode, picks } = ui.mix, id = mixId(mode, picks), info = id && paintInfo(id);
    const hint = info ? `${info.name}${backend.profile.paints[id] ? ' · 이미 만든 색' : ` · ${MIX_PRICE} 코인`}` : picks.length ? '다른 색을 하나 더 고르세요' : `물감을 2~${MIX_MAX}개 고르세요. 같은 색을 두 번 넣으면 더 진해집니다`;
    return `<div class="mix"><div class="mix-top"><h3>색 섞기</h3><div class="stat-tabs" role="group" aria-label="섞는 방식"><button data-act="mixmode:b" class="${mode === 'b' ? 'on' : ''}">한 색으로</button><button data-act="mixmode:g" class="${mode === 'g' ? 'on' : ''}">그라데이션</button></div></div>
        <div class="mix-row">${Array.from({ length: MIX_MAX }, (_, i) => (picks[i] === undefined ? '<i></i>' : `<button data-act="unmix:${i}" style="background:${css(PIGMENTS[picks[i]].color)}" title="빼기" aria-label="${PIGMENTS[picks[i]].name} 빼기">×</button>`)).join('<span>+</span>')}<span>=</span><b style="background:${info ? info.shine : 'none'}"></b></div>
        <p class="note">${hint}</p>
        <div class="paints small">${PIGMENTS.map((q, i) => `<button data-act="mix:${i}" title="${q.name}" aria-label="${q.name} 넣기" style="background:${css(q.color)}" ${picks.length >= MIX_MAX ? 'disabled' : ''}></button>`).join('')}</div></div>`;
}
function remix() {
    const id = mixId(ui.mix.mode, ui.mix.picks), y = body.scrollTop;
    ui.look.paint = id || backend.profile.paint;                           // 아직 한 색뿐이면 지금 쓰는 색으로 보여 준다
    render(); body.scrollTop = y;
}

/* 차고 + 상점 */
function carPanel(shop) {
    const p = backend.profile, L = ui.look, c = CARS[L.car], own = p.cars[L.car], ownP = p.paints[L.paint], paint = paintInfo(L.paint);
    lobby.setCar(L.car, paintColor(L.car, L.paint), p.char);
    const ids = shop ? CAR_IDS.filter(i => !p.cars[i]) : CAR_IDS;
    const need = (own ? 0 : c.price) + (ownP ? 0 : paint.price);
    const using = p.car === L.car && p.paint === L.paint;
    body.innerHTML = `<h3>${c.name}</h3>${statView(L.car, p.ups[L.car], L.car === p.car ? null : carRadar(p.car, p.ups[p.car]), '지금 타는 차 (' + CARS[p.car].name + ')')}
        <h3>색상 · ${paint.name}</h3><div class="paints">${[...PAINTS, ...Object.keys(p.paints).map(paintInfo).filter(q => q.mix)].map(q => `<button data-act="paint:${q.id}" class="${q.id === L.paint ? 'on' : ''}" title="${q.name}" aria-label="${q.name}" style="background:${q.shine || css(q.color === null ? c.color : q.color)}">${p.paints[q.id] ? '' : `<small>${q.price}</small>`}</button>`).join('')}</div>
        ${mixBox()}
        <h3>${shop ? '새 차 구입' : '내 차고'}</h3><div class="cars">${ids.length ? ids.map(i => `<button class="carc ${i === L.car ? 'on' : ''}" data-act="car:${i}"><i style="background:${css(CARS[i].color)}"></i><b>${CARS[i].name}</b><small>${CARS[i].desc}</small><em><span class="score">종합 ${carScore(i)}</span>${p.cars[i] ? (p.car === i ? '사용 중' : '보유') : `<i class="fa-solid fa-coins" style="color:var(--gold)"></i> ${won(CARS[i].price)}`}</em></button>`).join('') : '<p class="note">모든 차를 모았습니다!</p>'}</div>
        <div class="foot"><button class="act wide ${need ? 'gold' : 'main'}" data-act="take" ${!backend.canPay(need) || using ? 'disabled' : ''}>${using ? '지금 타는 차입니다' : need ? (!backend.canPay(need) ? `코인이 ${won(need - p.coins)}개 부족합니다` : `${won(need)} 코인으로 구입하고 타기`) : '이 차 타기'}</button></div>`;
}

/* ── 펫 화면의 조각들 ── */
const again = () => { const y = body.scrollTop; render(); body.scrollTop = y; };
function petGauges(id) {
    const s = statusOf(backend.profile, id);
    return `<div class="pet-gauges"><span><b>Lv.${s.level}</b><div class="pet-bar"><i style="width:${s.u * 100}%"></i></div><small>${s.need ? `${s.now} / ${s.need}` : '최고'}</small></span>
        <span class="love"><b><i class="fa-solid fa-heart"></i> ${s.bond.name}</b><div class="pet-bar"><i style="width:${s.love / LOVE_MAX * 100}%"></i></div><small>${s.love} / ${LOVE_MAX}</small></span></div>`;
}
function petTabs(id, own) {
    const T = ui.petTab ||= 'skill';
    return `<div class="pet-tabs" role="tablist">${[['skill', '능력'], ['bond', '친밀도'], ['look', '꾸미기']].map(([k, n]) => `<button role="tab" aria-selected="${k === T}" class="${k === T ? 'on' : ''}" data-act="pettab:${k}">${n}</button>`).join('')}</div>` + (T === 'skill' ? petSkill(id, own) : T === 'bond' ? petBond(id, own) : '');
}
function petSkill(id, own) {
    const A = ABILITIES[id], s = statusOf(backend.profile, id), n = nextStage(backend.profile, id), poor = n && !backend.canPay(n.cost);
    const [now, to] = [s.stage, n ? n.stage : 0].map(g => (g ? [valuesOf(id, false, g), valuesOf(id, true, g)] : null));
    const both = A.speed && A.item, cell = (v, k, u) => (v ? showValue(v[k], u) : '–');
    const row = ([label, k, u]) => (both && now[0][k] !== now[1][k] ? [0, 1].filter(m => k in now[m]) : [A.speed ? 0 : 1]).map(m => { const a = cell(now[m], k, u), b = to ? cell(to[m], k, u) : ''; return `<li><span>${label}${both && now[0][k] !== now[1][k] ? ` <small>${m ? '아이템전' : '스피드전'}</small>` : ''}</span><b>${a}</b>${to ? (b === a ? '<em class="same">그대로</em>' : `<em>→ ${b}</em>`) : ''}</li>`; }).join('');
    return `<div class="pet-skill" style="--c:${A.color}"><div class="ps-top"><i class="fa-solid ${A.icon}"></i><div><small>${A.type}</small><b>${A.name}</b></div><div class="ps-pips" aria-label="능력 ${s.stage}단계">${Array.from({ length: MAX_STAGE }, (_, i) => `<i class="${i < s.stage ? 'on' : ''}"></i>`).join('')}<small>${s.stage}단계</small></div></div>
        <p>${A.desc}</p><p class="ps-when"><b>발동</b> ${A.when}</p><p class="ps-when"><b>모드</b> ${both ? '스피드전 · 아이템전' : A.item ? '아이템전' : '스피드전'}</p>
        <ul class="ps-rows"><li class="speed"><span>기본 속도 <small>${RARITY[PETS[id].rarity].name} 등급</small></span><b>+${showValue(baseSpeed(id, s.stage), '%')}</b>${n ? `<em>→ +${showValue(baseSpeed(id, n.stage), '%')}</em>` : ''}</li>${A.rows.map(row).join('')}</ul>
        ${n ? `<button class="act wide ps-up" data-act="petup" ${!own || n.locked || poor ? 'disabled' : ''}>${!own ? '데려온 뒤 강화할 수 있어요' : n.locked ? `<i class="fa-solid fa-lock"></i> 펫 레벨 ${n.level}이 되면 강화` : poor ? `강화하려면 코인이 ${won(n.cost - backend.profile.coins)}개 더 필요해요` : `${n.stage}단계로 강화 <i class="fa-solid fa-coins"></i> ${won(n.cost)}`}</button>` : '<p class="ps-max">가장 높은 단계까지 강화했어요!</p>'}</div>
        <p class="note">등급이 높고 강화할수록 기본 속도가 빨라집니다. 온라인에서는 강화 단계만 모두 1단계로 맞춥니다.</p>
        <h3>모든 펫의 능력</h3><ul class="pet-all">${PET_IDS.map(i => `<li><button data-act="pet:${i}" class="${i === id ? 'on' : ''}"><i class="fa-solid ${ABILITIES[i].icon}" style="color:${ABILITIES[i].color}"></i><span><b>${ABILITIES[i].name}</b> <small>${PETS[i].name} · <em style="color:${RARITY[PETS[i].rarity].color}">${RARITY[PETS[i].rarity].name}</em> · 속도 +${showValue(baseSpeed(i), '%')}</small><br>${ABILITIES[i].desc}</span></button></li>`).join('')}</ul>`;
}
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
function petBond(id, own) {
    const s = statusOf(backend.profile, id), c = backend.profile.petCare, left = CARE_PER_DAY - (c && c.day === today() ? c.n : 0);
    return `<div class="pet-bond">${BONDS.map(b => { const open = own && s.love >= b.at; return `<button data-act="petcare:${b.act}" ${open ? '' : 'disabled'}><i class="fa-solid ${open ? 'fa-heart' : 'fa-lock'}"></i><b>${b.label}</b><small>${open ? b.name : own ? `친밀도 ${b.at}` : '데려오면 열려요'}</small></button>`; }).join('')}</div>
        <p class="note">함께 완주하면 친밀도가 5씩 올라요. 놀아 주면 1씩, 하루 ${CARE_PER_DAY}번까지 올라요 (오늘 ${left}번 남음). 친해질수록 새로운 반응이 열립니다.</p>`;
}

/* 펫 그림은 한 프레임에 하나씩 찍어 화면이 멈추지 않게 한다 */
let thumbT = 0;
function petThumbs() {
    clearTimeout(thumbT);
    const next = body.querySelector('img[data-pet]:not([src])');
    if (!next || panel !== 'pets') return;
    next.src = petIcon(renderer, Number(next.dataset.pet));
    thumbT = setTimeout(petThumbs, 0);
}

const ACT = {
    pet(v) { ui.pet = Number(v); ui.petSkin = backend.profile.petSkin[ui.pet] || 0; const y = body.scrollTop; render(); body.scrollTop = y; },
    petskin(v) { ui.petSkin = Number(v); const y = body.scrollTop; render(); body.scrollTop = y; },
    petact(v) { petStage.play(v); },
    pettab(v) { ui.petTab = v; again(); },
    petcare(v) {
        petStage.play(v); petStage.hearts(v === 'pat' ? 9 : 5); SFX.pad();
        const before = statusOf(backend.profile, ui.pet).bond;
        if (!care(backend.profile, ui.pet, today())) return;
        backend.save();
        const b = statusOf(backend.profile, ui.pet).bond;
        if (b !== before) toast(`이제 '${b.name}' 사이! 새 반응: ${b.label}`);
        again();
    },
    petup() {
        const p = backend.profile, id = ui.pet, n = nextStage(p, id);
        if (!p.pets[id] || !n || n.locked || !backend.pay(n.cost)) return;
        p.petUp[id] = n.stage;
        backend.save(); refresh(); again(); petStage.grow(); SFX.charge();
        toast(`${ABILITIES[id].name} ${n.stage}단계로 강화했습니다!`);
        const box = body.querySelector('.pet-skill'); if (box) box.classList.add('done');
    },
    petgo() {
        const p = backend.profile, id = ui.pet, P = PETS[id], sk = ui.petSkin, key = id + '_' + sk, own = p.pets[id], ownSkin = !sk || p.petSkins[key];
        if (p.pet === id && (p.petSkin[id] || 0) === sk) { p.pet = 0; toast('펫을 쉬게 했습니다.'); } else {
            if (!backend.pay((own ? 0 : P.price) + (ownSkin ? 0 : SKIN_PRICE[P.rarity]))) return;
            p.pets[id] = true; if (sk) p.petSkins[key] = true;
            p.pet = id; p.petSkin[id] = sk;
            petStage.play('get'); toast(own ? `이제 ${josa(P.name, '과', '와')} 함께 달립니다!` : `${josa(P.name, '을', '를')} 데려왔습니다!`);
        }
        backend.save(); refresh(); SFX.pad();
        const y = body.scrollTop; render(); body.scrollTop = y;
    },
    map(v) { ui.map = Number(v); store.set('map', ui.map); const y = body.scrollTop; render(); body.scrollTop = y; },
    race() { goFull(); start({ mode: ui.mode.split(':')[0], level: ui.mode.split(':')[1], map: ui.map, item: ui.item }); },
    rule(v) { ui.item = v === '1'; store.set('item', ui.item); render(); body.scrollTop = 0; },
    roomrule(v) { attempt(() => room.setRule({ item: Number(v), level: room.meta.level || 'mid' })); },
    char(v) { ui.char = Number(v); render(); },
    pickchar() { const p = backend.profile; p.char = ui.char; backend.save(); refresh(); render(); SFX.pad(); toast(`이제 ${CHARS[p.char].name}(으)로 달립니다!`); },
    rename() { rename(); },
    google(_, b) { attempt(async () => { await backend.google(); toast(`${backend.name}님, 환영합니다!`); refresh(); close(); }, b); },
    mode(v) { ui.mode = v; store.set('mode', v); const y = body.scrollTop; render(); body.scrollTop = y; },
    go(v) { open(v); },
    stat(v) { store.set('statView', v); const y = body.scrollTop; render(); body.scrollTop = y; },
    car(v) { ui.look.car = Number(v); const y = body.scrollTop; render(); body.scrollTop = y; },
    mix(v) { if (ui.mix.picks.length < MIX_MAX) ui.mix.picks.push(Number(v)); remix(); },
    unmix(v) { ui.mix.picks.splice(Number(v), 1); remix(); },
    mixmode(v) { ui.mix.mode = v; remix(); },
    paint(v) { ui.mix.picks = []; ui.look.paint = PAINTS[v] ? Number(v) : v; const y = body.scrollTop; render(); body.scrollTop = y; },
    take() {
        const p = backend.profile, L = ui.look, need = (p.cars[L.car] ? 0 : CARS[L.car].price) + (p.paints[L.paint] ? 0 : paintInfo(L.paint).price), newCar = !p.cars[L.car];
        if (!backend.pay(need)) return;
        p.cars[L.car] = true; p.paints[L.paint] = true; p.car = L.car; p.paint = L.paint; ui.mix.picks = [];
        backend.save(); refresh(); render(); SFX.pad();
        toast(need ? `${newCar ? CARS[L.car].name : paintInfo(L.paint).name} 구입 완료!` : `${CARS[L.car].name} 출전 준비!`);
    },
    up(k) {
        const p = backend.profile, u = p.ups[ui.upCar] = p.ups[ui.upCar] || {}, lv = u[k] || 0;
        if (lv >= 5 || !backend.pay(upCost(lv))) return;
        u[k] = lv + 1;
        backend.save(); $('p-coin').textContent = $('c-coin').textContent = coins(); render(); SFX.pad();
    },
    logout() { attempt(async () => { await backend.logout(); refresh(); close(); toast('로그아웃했습니다.'); }); },
    create(_, b) { attempt(async () => enterRoom(await backend.createRoom(Number($('rm-map').value))), b); },
    join(_, b) { attempt(async () => enterRoom(await backend.joinRoom($('rm-code').value)), b); },
    leave() { leaveRoom(); render(); },
    start(_, b) { attempt(() => room.start(room.meta.item ? { bots: makeCast(Math.max(0, RACERS - room.order.length)) } : {}), b); },
    async copy() { try { await navigator.clipboard.writeText(room.link); toast('초대 링크를 복사했습니다.'); } catch { await ask('초대 링크', `<p class="note" style="user-select:text;-webkit-user-select:text;word-break:break-all">${esc(room.link)}</p>`, '닫기', ''); } }
};
document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]'), a = e.target.closest('[data-act]');
    if (o) { SFX.click(); open(o.dataset.open); }
    if (a && !a.disabled) { const [k, ...v] = a.dataset.act.split(':'); if (ACT[k]) { SFX.click(); ACT[k](v.join(':'), a); } }
});
body.addEventListener('change', e => {
    const t = e.target, c = t.dataset.change;
    if (c === 'rank') { ui.rank = Number(t.value); render(); }
    if (c === 'upcar') { ui.upCar = Number(t.value); render(); }
    if (c === 'roommap') attempt(() => room.setMap(Number(t.value)));
    if (c === 'roomlevel') attempt(() => room.setRule({ level: t.value }));
});
body.addEventListener('input', e => {
    const k = e.target.dataset.set;
    if (!k) return;
    settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    saveSettings(); SFX.init(); SFX.apply(); muteIcon();
    if (k === 'quality') applyQuality();
});

/* ───────── 멀티 방 ───────── */
function enterRoom(r) {
    room = r;
    seenRace = r.meta.status === 'race' ? r.meta.race : 0;
    body.dataset.room = '';
    r.onChange = () => {
        if (!room) return;
        const m = room.meta;
        if (m && m.status === 'race' && m.race !== seenRace && m.startsAt > backend.now() - 5000 && room.players[backend.uid]) {
            seenRace = m.race;
            endRace();
            start({ mode: 'multi', map: m.map, item: !!m.item, level: LEVELS[m.level] ? m.level : 'mid', bots: m.item ? Object.values(m.bots || {}) : null });
        } else if (panel === 'room' && !race && m) render();
    };
    open('room');
    r.onChange();
}
function leaveRoom() { if (room) { const r = room; room = null; r.leave(); } }

/* ───────── 레이스 시작·종료 ───────── */
/* 휴대폰에서는 전체 화면 + 가로 고정 (지원하지 않는 브라우저는 그대로 진행) */
function goFull() {
    if (!matchMedia('(pointer: coarse)').matches || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
}
/* 달리는 동안 마우스 커서를 붙잡아 숨긴다. Esc 를 누르면 풀리면서 일시정지 */
const driving = () => race && race.state !== 'finished' && !race.paused && $('dialog').classList.contains('hide');
function holdCursor(again = true) {
    if (!driving() || document.pointerLockElement || !document.body.requestPointerLock || !matchMedia('(pointer: fine)').matches) return;
    // 방금 Esc 로 푼 직후에는 브라우저가 거절하므로 조금 뒤 한 번 더 시도한다. 그래도 안 되면 숨기기만 한다(CSS)
    const retry = () => { if (again) setTimeout(() => holdCursor(false), 1400); };
    try { const p = document.body.requestPointerLock(); if (p && p.catch) p.catch(retry); } catch { retry(); }
}
let holder = null;                                                       // 커서를 붙잡은 레이스. 게임이 스스로 풀 때는 먼저 비워 일시정지하지 않는다
const freeCursor = () => { holder = null; if (document.pointerLockElement) document.exitPointerLock(); };
document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) { holder = race; if (!driving()) freeCursor(); return; }
    const mine = holder && holder === race;
    holder = null;
    if (mine && driving() && (race.mode !== 'multi' || document.hasFocus())) pause();
});
$('view').addEventListener('click', () => holdCursor(false));
function start(opt) {
    lastRace = opt;
    petStage.hide();
    $('panel').classList.add('hide');
    $('home').classList.add('hide');
    $('result').classList.add('hide');
    $('loading').innerHTML = `<div class="spin"></div><p>${MAPS[opt.map].name}<br><small>${MAPS[opt.map].desc} · ${lapText(opt.map)}</small></p>`;
    $('loading').classList.remove('hide');
    panel = '';
    const p = backend.profile;
    setTimeout(() => {                                                   // 로딩 화면이 먼저 그려지도록 한 박자 쉰다
        try {
            if (opt.mode === 'multi' && !room) throw new Error('방이 닫혔습니다');
            race = new Race({
                ...opt, room, renderer, best: (opt.item ? p.itemRecords : p.records)[opt.map], toast, now: () => backend.now(),
                me: { id: backend.uid, name: p.name, car: p.car, char: p.char, paint: p.paint, ups: p.ups[p.car] || {}, pet: packPet(p), petStage: p.petUp[p.pet] || 1 },
                onFinish: t => finished(race, t)
            });
            setItemKeys(!!opt.item);
            race.resize(innerWidth, innerHeight);
            renderer.compile(race.scene, race.camera);
            $('hud').classList.remove('hide');
            document.body.classList.add('racing');
            last = performance.now();
            holdCursor();
        } catch (e) {
            console.error(e);
            race = null;
            toast('레이스를 시작하지 못했습니다: ' + e.message, true);
            goHome();
        }
        $('loading').classList.add('hide');
    }, 60);
}
function endRace() {
    if (race) { race.dispose(); race = null; }
    setItemKeys(false);
    freeCursor();
    clearInterval(resultT);
    $('hud').classList.add('hide');
    $('result').classList.add('hide');
    document.body.classList.remove('racing');
    clearInput();
}
function goHome() {
    endRace();
    $('home').classList.remove('hide');
    lobby.setView('home');
    refresh();
    SFX.startBgm(0);
    if (room) { if (room.isHost()) room.backToLobby(); body.dataset.room = ''; open('room'); }
}

let resultT = 0;
/* 완주 화면의 펫 성장 줄 */
function petResult(g) {
    const { id, before, after } = g;
    return `<div class="pet-res${g.up ? ' up' : ''}"><img alt="" src="${petIcon(renderer, id * 10 + (backend.profile.petSkin[id] || 0))}"><div><p><b>${PETS[id].name}</b> Lv.${after.level}${g.up ? '<em>레벨 업!</em>' : ''}<small>${g.xp ? '경험치 +' + g.xp : '최고 레벨'}${g.love ? ' · 친밀도 +' + g.love : ''}</small></p>
        <div class="pet-bar pr-xp"><i style="width:${g.up ? 0 : before.u * 100}%" data-to="${after.u * 100}"></i></div>${g.bond ? `<p class="pr-bond"><i class="fa-solid fa-heart"></i> 이제 '${g.bond.name}' 사이! 새 반응: ${g.bond.label}</p>` : ''}</div></div>`;
}
async function finished(r, time) {
    const p = backend.profile, map = r.map, prev = (r.item ? p.itemRecords : p.records)[map];
    const st = r.standings(), place = st.findIndex(s => s.me) + 1, total = st.length, record = !prev || time < prev;
    let coin = r.mode === 'solo' ? 40 + (record ? 60 : 0) : r.mode === 'ai' ? Math.round([0, 100, 70, 50, 35, 25, 20][place] * LEVELS[r.level].coin) : total > 1 ? 40 + (total - place) * 15 : 20;
    let trophy = r.mode === 'solo' ? 0 : Math.max(0, r.mode === 'ai' ? [0, 5, 3, 2, 1, 0, 0][place] : total > 1 ? (total - place) * 3 + (place === 1 ? 3 : 0) : 0);
    if (r.item) { coin = Math.round(REWARD.coin[place - 1] * LEVELS[r.level].coin); trophy = REWARD.trophy[place - 1]; if (record) p.itemRecords[map] = time; }
    const petId = Math.floor((r.me.pet || 0) / 10), skill = petId && valuesOf(petId, !!r.item, r.mode === 'multi' ? 1 : r.me.petStage), extra = skill && skill.gold ? Math.max(1, Math.round(coin * skill.gold)) : 0;   // 치즈냥이: 완주 금화 증가
    coin += extra; p.coins += coin; p.trophies += trophy;
    const grew = petId ? gain(p, petId, { place, total, record }) : null;
    // 아이템전 기록은 따로 간직하고, 스피드전 온라인 랭킹에는 올리지 않는다
    const saving = (r.item ? backend.save(true) : backend.submitRecord(map, time, p.car)).then(ok => (!ok ? '저장하지 못했습니다. 자동으로 다시 시도할게요' : backend.mode === 'firebase' ? '온라인에 저장됨' : '이 기기에 저장됨'), e => e.userMessage || '저장하지 못했습니다');
    const slow = setTimeout(() => { if (race === r && $('r-save')) $('r-save').textContent = '인터넷 연결을 기다리는 중… 연결되면 저장됩니다'; }, 8000);
    $('r-body').innerHTML = `<p class="res-place">${MAPS[map].name}${r.item ? ' · 클래식 아이템전' : ''}</p><p class="res-title">${r.mode === 'solo' ? (record ? '신기록!' : '완주!') : place === 1 ? '우승!' : place + '위 완주'}</p>
        <p class="res-time">${fmt(time)}</p><p class="res-place">${record ? '내 최고 기록을 갈아치웠습니다' : '내 최고 기록 ' + fmt(prev)}${r.laps > 1 ? ' · 베스트 랩 ' + fmt(r.bestLap) : ''}</p>
        <div class="res-coin"><span class="chip"><i class="fa-solid fa-coins"></i>+${coin}${extra ? `<small>${PETS[petId].name} +${extra}</small>` : ''}</span>${trophy ? `<span class="chip"><i class="fa-solid fa-trophy"></i>+${trophy}</span>` : ''}</div>
        ${grew ? petResult(grew) : ''}
        ${r.mode === 'solo' ? '' : '<ol class="rows" id="r-list"></ol>'}<p class="note" id="r-save" style="text-align:center;margin-top:.7rem">저장 중…</p>
        <div class="btns"><button class="act ghost" id="r-home">${r.mode === 'multi' ? '방으로' : '메인으로'}</button>${r.mode === 'multi' ? '' : '<button class="act" id="r-again">다시 하기</button>'}</div>`;
    $('r-home').onclick = goHome;
    if ($('r-again')) $('r-again').onclick = () => { endRace(); start(lastRace); };
    const list = () => { if ($('r-list') && race === r) $('r-list').innerHTML = r.standings().map((s, i) => `<li class="${s.me ? 'me' : ''}"><i>${i + 1}</i><span>${esc(s.name)}</span><em>${s.time != null ? fmt(s.time) : s.left ? '퇴장' : '주행 중'}</em></li>`).join(''); };
    list();
    clearInterval(resultT);
    resultT = setInterval(list, 500);
    setTimeout(() => { if (race === r) { freeCursor(); $('result').classList.remove('hide'); if (grew) requestAnimationFrame(() => requestAnimationFrame(() => { const b = $('r-body').querySelector('.pr-xp i'); if (b) b.style.width = b.dataset.to + '%'; })); if (grew && grew.up) SFX.charge(); } }, 1300);
    const msg = await saving;
    clearTimeout(slow);
    if (race === r && $('r-save')) $('r-save').textContent = msg;
}

async function pause() {
    if (!race || race.state === 'finished' || !$('dialog').classList.contains('hide')) return;
    const r = race, multi = r.mode === 'multi';
    if (!multi) { r.paused = true; SFX.engineUpdate(0, false, false); SFX.driftUpdate(0); }
    setTimeout(freeCursor);
    const v = await ask(multi ? '레이스 메뉴' : '일시정지', multi ? '<p class="note">멀티 레이스는 멈추지 않습니다.</p>' : `<button type="button" class="act ghost wide" id="d-retry">처음부터 다시</button>`, '계속하기', '그만두기').catch(() => null);
    if (race !== r) return;
    if (v === null) { if (multi) leaveRoom(); goHome(); return; }
    r.paused = false;
    clearInput();
    holdCursor();
}
document.addEventListener('click', e => { if (e.target.id === 'd-retry') { $('dialog').classList.add('hide'); endRace(); start(lastRace); } });
$('b-pause').onclick = pause;
onKey('Escape', () => { if (!$('dialog').classList.contains('hide')) { if (!race) ask.cancel(); return; } if (race) pause(); else if (panel) close(); });
onKey('KeyR', () => race && race.turnBack());
[['Space', 0], ['ControlLeft', 1], ['ControlRight', 1]].forEach(([k, slot]) => onKey(k, () => race && race.items && race.items.use(slot)));
$('wrong').onclick = () => race && race.turnBack();
let vol = null;
function mute() { if (settings.bgm || settings.sfx) { vol = [settings.bgm, settings.sfx]; settings.bgm = settings.sfx = 0; } else [settings.bgm, settings.sfx] = vol || [70, 80]; saveSettings(); SFX.init(); SFX.apply(); muteIcon(); }
const muteIcon = () => { $('b-mute').firstElementChild.className = 'fa-solid ' + (settings.bgm || settings.sfx ? 'fa-volume-high' : 'fa-volume-xmark'); };
$('b-mute').onclick = mute;
onKey('KeyM', () => race && mute());

/* ───────── 메인 화면 버튼 ───────── */
$('p-close').onclick = close;
$('panel').onclick = e => { if (e.target === $('panel') && !(room && panel === 'room')) close(); };
async function rename() {
    if (backend.guest) { toast('로그인해야 이름을 바꿀 수 있습니다.', true); open('account'); return; }
    const v = await ask('이름 바꾸기', `<label class="field">새 이름 (2~12자)<input type="text" name="name" maxlength="12" value="${esc(backend.name)}"></label>`, '저장');
    if (v && v.name !== backend.name) attempt(async () => { await backend.rename(v.name); refresh(); if (panel) render(); toast('이름을 바꿨습니다.'); });
}
$('my-name').onclick = rename;
$('avatar').onclick = () => $('avatar-file').click();
$('avatar-file').onchange = async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
        const img = await createImageBitmap(f), s = Math.min(img.width, img.height), c = document.createElement('canvas');
        c.width = c.height = 160;
        c.getContext('2d', { willReadFrequently: true }).drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
        store.set('avatar', c.toDataURL('image/jpeg', 0.85));
        drawAvatar();
    } catch { toast('이 사진은 열 수 없습니다. JPG나 PNG로 시도해 주세요.', true); }
};
// 차·펫을 끌어서 돌려 보기 (펫은 두 손가락이나 휠로 확대)
let dragX = null, dragY = 0, pinch = 0;
const touches = new Map(), spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
$('view').addEventListener('pointerdown', e => { dragX = e.clientX; dragY = e.clientY; touches.set(e.pointerId, [e.clientX, e.clientY]); if (touches.size === 2) pinch = spread(); });
window.addEventListener('pointermove', e => {
    if (dragX === null || race) return;
    if (touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (panel !== 'pets') { lobby.rotate(e.clientX - dragX); dragX = e.clientX; return; }
    if (touches.size === 2) { const d = spread(); if (pinch > 0 && d > 0) petStage.zoom(pinch / d); pinch = d; return; }
    petStage.rotate(e.clientX - dragX, e.clientY - dragY); dragX = e.clientX; dragY = e.clientY;
});
['pointerup', 'pointercancel'].forEach(n => window.addEventListener(n, e => { touches.delete(e.pointerId); const [p] = touches.values(); dragX = p ? p[0] : null; if (p) dragY = p[1]; }));
$('view').addEventListener('wheel', e => { if (panel === 'pets') { e.preventDefault(); petStage.zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); } }, { passive: false });

/* ───────── 렌더링 ───────── */
function applyQuality() {
    const hi = settings.quality === 'high';
    baseRatio = hi ? Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.6 : 2) : 0.8;   // 휴대폰은 화소가 촘촘해 1.6배면 충분하다
    ratio = baseRatio;
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = hi;
    [lobby && lobby.scene, petStage && petStage.scene, race && race.scene].forEach(s => s && s.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }));
    resize();
}
function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    if (race) race.resize(innerWidth, innerHeight);
}
/* 프레임이 느리면 해상도를 조금씩 낮추고, 여유가 생기면 되돌린다 */
function adapt(ms) {
    if (ms > 200) return;                                                // 탭 전환 등은 무시
    slow += ms; frames++;
    if (frames < 90) return;
    const avg = slow / frames;
    slow = frames = 0;
    const next = avg > 23 ? Math.max(0.7, ratio * 0.82) : avg < 14 ? Math.min(baseRatio, ratio * 1.1) : ratio;
    if (Math.abs(next - ratio) > 0.01) { ratio = next; renderer.setPixelRatio(ratio); if (race) race.resize(innerWidth, innerHeight); }
}
/* 오른쪽(세로 화면은 아래쪽) 창에 가려지지 않은 자리 */
function petArea() {
    const b = $('panel').querySelector('.sheet').getBoundingClientRect(), w = innerWidth, h = innerHeight;
    return b.width > w * 0.8 ? { x: 0, y: 0, w, h: Math.max(80, b.top) } : { x: 0, y: 0, w: Math.max(80, b.left), h };
}
let last = 0;
function frame(now) {
    requestAnimationFrame(frame);
    adapt(now - last);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (race) { race.tick(dt, now); if (race) { race.camera.updateProjectionMatrix(); renderer.render(race.scene, race.camera); } }
    else if (panel === 'pets') { petStage.update(dt, innerWidth, Math.max(1, innerHeight), petArea()); renderer.render(petStage.scene, petStage.camera); }
    else { lobby.update(dt, innerWidth / Math.max(1, innerHeight)); renderer.render(lobby.scene, lobby.camera); }
}

async function boot() {
    renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    setCarEnv(env); setCharEnv(env); setWorldEnv(env); setPetEnv(env);
    lobby = createLobby();
    petStage = createPetStage();
    applyQuality();
    addEventListener('resize', resize);
    bindTouch(); muteIcon(); drawAvatar();
    await backend.init();
    refresh();
    window.__booted = true;
    $('loading').classList.add('hide');
    $('home').classList.remove('hide');
    SFX.startBgm(0);
    last = performance.now();
    requestAnimationFrame(frame);
    if (backend.error) toast(backend.error, true);
    const code = new URLSearchParams(location.search).get('room');
    if (code) { history.replaceState(null, '', location.pathname); attempt(async () => enterRoom(await backend.joinRoom(code))); }
}
addEventListener('pagehide', () => backend.leave());
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });          // 되살아난 옛 창은 새로 받는다
document.addEventListener('visibilitychange', () => { if (document.hidden && backend.dirty) backend.save(true); });
boot().catch(e => {
    console.error(e);
    $('loading').innerHTML = `<p>${/WebGL/i.test(e.message) ? '이 기기나 브라우저에서 3D 그래픽(WebGL)을 쓸 수 없습니다.' : '게임을 시작하지 못했습니다. 새로고침해 주세요.'}<br><small>${esc(e.message)}</small></p>`;
});
// 개발·테스트용
export const debug = { get race() { return race; }, get room() { return room; }, get renderer() { return renderer; }, start, lobby: () => lobby, stage: () => petStage, backend, open, close, goHome };
if (location.hostname === 'localhost') window.kart = debug;
