// 앱 시작점: 화면 전환 · 메뉴 창 · 보상 · 메인 루프
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { store, settings, saveSettings } from './store.js';
import { backend } from './backend.js';
import { MAPS, MAP_IDS } from './maps.js';
import { CARS, CAR_IDS, PAINTS, UPGRADES, STAT_LABELS, carRadar, upCost, paintColor, setCarEnv } from './cars.js';
import { createLobby } from './lobby.js';
import { Race, fmt, drawTrack } from './race.js';
import { LEVELS } from './ai.js';
import { bindTouch, onKey, clearInput } from './input.js';
import { respawn } from './physics.js';
import { SFX } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = c => '#' + (c >>> 0).toString(16).padStart(6, '0');
const won = n => Number(n).toLocaleString('ko-KR');

let baseRatio = 1, ratio = 1, slow = 0, frames = 0;
let renderer, lobby, race = null, room = null, panel = '', lastRace = null, seenRace = 0;
const ui = { map: store.get('map', 11), mode: store.get('mode', 'ai:beginner'), upCar: 0, rank: 11 };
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
const FACE = `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="#dff1ff"/><path d="M12 100q4-26 38-26t38 26z" fill="#4c1d95"/><circle cx="50" cy="46" r="27" fill="#ffe0c7"/><path d="M20 48q-2-34 30-34t30 34q-6-14-16-17-22 6-34-2-8 7-10 19z" fill="#6b3f22"/><circle cx="40" cy="50" r="3.6" fill="#2b1a12"/><circle cx="60" cy="50" r="3.6" fill="#2b1a12"/><path d="M44 61q6 5 12 0" stroke="#b4523a" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M24 30q26-20 52 0l-3 7q-23-13-46 0z" fill="#8b3ff0"/></svg>`;
function drawAvatar() {
    const a = store.get('avatar'), el = $('avatar-img');
    el.innerHTML = a ? '' : FACE;
    el.style.backgroundImage = a ? `url(${a})` : '';
}
function tickets() {
    const p = backend.profile, today = new Date().toLocaleDateString('sv');
    if (p.ticketDay !== today) { p.ticketDay = today; p.tickets = 3; }
    return p.tickets;
}
function refresh() {
    const p = backend.profile;
    $('my-name').firstElementChild.textContent = p.name;
    $('c-trophy').textContent = won(p.trophies);
    $('c-ticket').textContent = tickets() + '/3';
    $('c-coin').textContent = $('p-coin').textContent = won(p.coins);
    $('net').textContent = backend.mode === 'firebase' ? (backend.guest ? '온라인 · 게스트' : '온라인 · 로그인됨') : '오프라인 모드 · 이 기기에만 저장';
    $('net').classList.toggle('on', backend.mode === 'firebase');
    const rec = MAP_IDS.find(id => !p.records[id]) || ui.map;           // 아직 안 달려 본 쉬운 맵을 추천
    $('pick').dataset.map = rec;
    $('pick').querySelector('b').textContent = MAPS[rec].name;
    mapThumb($('pick').querySelector('canvas'), rec);
    lobby.setCar(p.car, paintColor(p.car, p.paint));
}
const outline = {};
function mapPoints(id) {
    if (outline[id]) return outline[id];
    const L = MAPS[id].layout;
    if (L.fn) return (outline[id] = Array.from({ length: 160 }, (_, i) => L.fn(i / 160 * Math.PI * 2)));
    // 꼭짓점을 곡률 반경만큼 둥글게
    const V = L.verts, out = [];
    V.forEach((p, i) => {
        const a = V[(i - 1 + V.length) % V.length], b = V[(i + 1) % V.length], r = p[2] || 0;
        const cut = q => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(0.5, r / d); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
        const s = cut(a), e = cut(b);
        for (let k = 0; k <= 6; k++) { const t = k / 6, m = (x, y, z) => (1 - t) ** 2 * x + 2 * (1 - t) * t * y + t * t * z; out.push([m(s[0], p[0], e[0]), m(s[1], p[1], e[1])]); }
    });
    return (outline[id] = out);
}
function mapThumb(cv, id) {
    const m = MAPS[id], g = cv.getContext('2d', { willReadFrequently: true }), w = cv.width, h = cv.height;
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, css(m.skyTop)); gr.addColorStop(0.3, css(m.sky)); gr.addColorStop(0.42, css(m.horizon)); gr.addColorStop(0.43, css(m.ground)); gr.addColorStop(1, css(m.groundDot));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    drawTrack(g, mapPoints(id), w, h, h * 0.13, m.dark ? '#fff' : css(m.road), h * 0.055);
}

/* ───────── 창 ───────── */
const TITLES = { play: '게임 시작', garage: '자동차 선택', shop: '상점', upgrade: '카트 업그레이드', settings: '설정', ranking: '랭킹', room: '멀티 레이스', account: '계정' };
const body = $('p-body');
function open(name) {
    panel = name;
    $('p-title').textContent = TITLES[name];
    const side = name === 'garage' || name === 'shop' || name === 'upgrade';
    $('panel').classList.toggle('side', side);
    $('panel').classList.remove('hide');
    $('home').classList.toggle('hide', side);
    lobby.setView(side ? 'garage' : 'home');
    if (name === 'upgrade') ui.upCar = backend.profile.car;
    if (side) ui.look = { car: backend.profile.car, paint: backend.profile.paint };
    render();
    body.scrollTop = 0;
}
function close() {
    if (room && panel === 'room') { leaveRoom(); }
    panel = '';
    $('panel').classList.add('hide');
    $('home').classList.remove('hide');
    lobby.setView('home');
    refresh();
}
const render = () => VIEWS[panel] && VIEWS[panel]();
const thumbs = () => body.querySelectorAll('canvas[data-map]').forEach(c => mapThumb(c, c.dataset.map));
const mapCard = (id, on) => `<button class="mapc ${on ? 'on' : ''}" data-act="map:${id}"><canvas width="320" height="180" data-map="${id}"></canvas><div><b>${MAPS[id].name}</b><p>${MAPS[id].desc}</p><span><i class="stars">${'★'.repeat(MAPS[id].level)}${'☆'.repeat(5 - MAPS[id].level)}</i><em>${fmt(backend.profile.records[id])}</em></span></div></button>`;

const VIEWS = {
    play() {
        const modes = [['solo', '타임어택', '혼자 최고 기록 도전'], ...Object.entries(LEVELS).map(([k, l]) => ['ai:' + k, 'AI 대전 · ' + l.label, `AI 5명 · 코인 ×${l.coin}`])];
        body.innerHTML = `<div class="seg">${modes.map(([k, n, d]) => `<button data-act="mode:${k}" class="${ui.mode === k ? 'on' : ''}">${n}<small>${d}</small></button>`).join('')}<button data-act="go:room">멀티 레이스<small>친구와 최대 8명</small></button></div>
            <h3>트랙을 누르면 바로 출발합니다</h3><div class="maps">${MAP_IDS.map(id => mapCard(id, id === ui.map)).join('')}</div>`;
        thumbs();
    },
    garage() { carPanel(false); },
    shop() { carPanel(true); },
    upgrade() {
        const p = backend.profile, id = ui.upCar, up = p.ups[id] || {};
        lobby.setCar(id, paintColor(id, p.paint));
        body.innerHTML = `<label class="field">강화할 차<select data-change="upcar">${CAR_IDS.filter(i => p.cars[i]).map(i => `<option value="${i}" ${i === id ? 'selected' : ''}>${CARS[i].name}</option>`).join('')}</select></label>
            ${statView(id, up, Object.keys(up).length ? carRadar(id) : null, '업그레이드 전')}
            ${UPGRADES.map(u => { const lv = up[u.id] || 0, c = upCost(lv); return `<div class="up"><div><b>${u.name}</b> <small>${u.desc}</small><div class="pips">${[0, 1, 2, 3, 4].map(i => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div><button class="act gold" data-act="up:${u.id}" ${lv >= 5 || p.coins < c ? 'disabled' : ''}>${lv >= 5 ? '최대' : `<i class="fa-solid fa-coins"></i> ${c}`}</button></div>`; }).join('')}
            <p class="note">업그레이드는 타임어택과 AI 대전에 적용됩니다. 멀티 레이스는 모두 기본 성능으로 공정하게 달립니다.</p>`;
    },
    settings() {
        body.innerHTML = `<div class="two"><div>
            <label class="field">배경음악 <input type="range" min="0" max="100" value="${settings.bgm}" data-set="bgm"></label>
            <label class="field">효과음 <input type="range" min="0" max="100" value="${settings.sfx}" data-set="sfx"></label>
            <label class="check"><input type="checkbox" data-set="autoGas" ${settings.autoGas ? 'checked' : ''}>자동 가속 (브레이크로만 감속)</label>
            <label class="field">화질<select data-set="quality"><option value="high" ${settings.quality === 'high' ? 'selected' : ''}>높음 (그림자·선명하게)</option><option value="low" ${settings.quality === 'low' ? 'selected' : ''}>낮음 (느린 기기용)</option></select></label>
            <button class="act wide" data-act="go:account"><i class="fa-solid fa-user"></i> ${backend.guest ? '로그인 / 회원가입' : '계정 관리'}</button></div>
            <div><h3>조작법</h3><div class="keys">
            <span><kbd>←</kbd> <kbd>→</kbd></span><span>핸들</span><span><kbd>↑</kbd></span><span>가속</span><span><kbd>↓</kbd></span><span>브레이크 · 후진</span>
            <span><kbd>Shift</kbd> + <kbd>←</kbd><kbd>→</kbd></span><span>드리프트 (게이지가 차면 부스터 충전, 최대 2개)</span><span><kbd>Space</kbd></span><span>부스터</span>
            <span><kbd>C</kbd></span><span>뒤 보기</span><span><kbd>R</kbd></span><span>트랙으로 복귀</span><span><kbd>Esc</kbd></span><span>일시정지</span></div>
            <p class="note" style="margin-top:1rem"><b>요령</b> · 드리프트를 끝낸 직후 <kbd>↑</kbd>를 다시 누르면 순간 부스터가 나갑니다. 출발 신호 직전에 <kbd>↑</kbd>를 누르면 스타트 부스터! 빠를수록 핸들이 덜 꺾이니 급커브 전에는 살짝 감속하세요. Shift 대신 <kbd>K</kbd>도 됩니다.</p></div></div>`;
    },
    account() {
        if (backend.mode !== 'firebase') { body.innerHTML = `<p class="note">지금은 오프라인 모드라 기록이 이 기기에만 저장됩니다.<br>Firebase에 연결해 배포하면 로그인, 전체 랭킹, 온라인 멀티를 쓸 수 있습니다.</p>`; return; }
        if (!backend.guest) { body.innerHTML = `<p style="margin-bottom:1rem"><b>${esc(backend.name)}</b> 님으로 로그인되어 있습니다.</p><button class="act ghost" data-act="logout">로그아웃</button>`; return; }
        body.innerHTML = `<form id="f-acc" style="max-width:26rem"><label class="field">닉네임<input type="text" name="name" maxlength="12" autocomplete="username" required></label>
            <label class="field">비밀번호 (6자 이상)<input type="password" name="pw" maxlength="40" autocomplete="current-password" required></label>
            <div class="btns" style="margin-top:0"><button class="act" value="login">로그인</button><button class="act ghost" value="register">회원가입</button></div></form>
            <p class="note" style="margin-top:1rem">회원가입하면 지금 게스트로 모은 코인과 기록이 그대로 이어집니다.</p>`;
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
            body.innerHTML = `<div class="two"><div><small class="note">방 코드</small><div class="code">${room.code}</div>${backend.mode === 'local' ? '<p class="note">같은 브라우저의 다른 탭에서 이 코드를 입력하면 참여할 수 있습니다.</p>' : '<div style="display:flex;gap:1rem;align-items:center;margin:.6rem 0 1rem"><div id="qr"></div><button class="act ghost" data-act="copy">초대 링크<br>복사</button></div>'}</div>
                <div><div id="rm-info"></div><h3 id="rm-cnt"></h3><ul class="rows" id="rm-list"></ul><div class="btns"><button class="act ghost" data-act="leave">나가기</button><button class="act" id="rm-go" data-act="start">레이스 시작</button></div></div></div>`;
            if (backend.mode !== 'local') loadQr(link);
        }
        room.link = link;
        $('rm-info').innerHTML = host ? `<label class="field">트랙<select data-change="roommap">${MAP_IDS.map(i => `<option value="${i}" ${i === m.map ? 'selected' : ''}>${MAPS[i].name}</option>`).join('')}</select></label>` : `<p style="margin-bottom:1rem">트랙 <b>${MAPS[m.map] ? MAPS[m.map].name : ''}</b></p>`;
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

/* 차고 + 상점 */
function carPanel(shop) {
    const p = backend.profile, L = ui.look, c = CARS[L.car], own = p.cars[L.car], ownP = p.paints[L.paint], paint = PAINTS[L.paint];
    lobby.setCar(L.car, paintColor(L.car, L.paint));
    const ids = shop ? CAR_IDS.filter(i => !p.cars[i]) : CAR_IDS;
    const need = (own ? 0 : c.price) + (ownP ? 0 : paint.price);
    const using = p.car === L.car && p.paint === L.paint;
    body.innerHTML = `<h3>${c.name}</h3>${statView(L.car, p.ups[L.car], L.car === p.car ? null : carRadar(p.car, p.ups[p.car]), '지금 타는 차 (' + CARS[p.car].name + ')')}
        <h3>색상 · ${paint.name}</h3><div class="paints">${PAINTS.map(q => `<button data-act="paint:${q.id}" class="${q.id === L.paint ? 'on' : ''}" title="${q.name}" aria-label="${q.name}" style="background:${css(q.color === null ? c.color : q.color)}">${p.paints[q.id] ? '' : `<small>${q.price}</small>`}</button>`).join('')}</div>
        <h3>${shop ? '새 차 구입' : '내 차고'}</h3><div class="cars">${ids.length ? ids.map(i => `<button class="carc ${i === L.car ? 'on' : ''}" data-act="car:${i}"><i style="background:${css(CARS[i].color)}"></i><b>${CARS[i].name}</b><small>${CARS[i].desc}</small><em>${p.cars[i] ? (p.car === i ? '사용 중' : '보유') : `<i class="fa-solid fa-coins" style="color:var(--gold)"></i> ${won(CARS[i].price)}`}</em></button>`).join('') : '<p class="note">모든 차를 모았습니다!</p>'}</div>
        <div class="foot"><button class="act wide ${need ? 'gold' : ''}" data-act="take" ${(need && p.coins < need) || using ? 'disabled' : ''}>${using ? '지금 타는 차입니다' : need ? (p.coins < need ? `코인이 ${won(need - p.coins)}개 부족합니다` : `${won(need)} 코인으로 구입하고 타기`) : '이 차 타기'}</button></div>`;
}

const ACT = {
    map(v) { ui.map = Number(v); store.set('map', ui.map); start({ mode: ui.mode.split(':')[0], level: ui.mode.split(':')[1], map: ui.map }); },
    mode(v) { ui.mode = v; store.set('mode', v); const y = body.scrollTop; render(); body.scrollTop = y; },
    go(v) { open(v); },
    stat(v) { store.set('statView', v); const y = body.scrollTop; render(); body.scrollTop = y; },
    car(v) { ui.look.car = Number(v); const y = body.scrollTop; render(); body.scrollTop = y; },
    paint(v) { ui.look.paint = Number(v); const y = body.scrollTop; render(); body.scrollTop = y; },
    take() {
        const p = backend.profile, L = ui.look, need = (p.cars[L.car] ? 0 : CARS[L.car].price) + (p.paints[L.paint] ? 0 : PAINTS[L.paint].price);
        if (p.coins < need) return;
        p.coins -= need; p.cars[L.car] = true; p.paints[L.paint] = true; p.car = L.car; p.paint = L.paint;
        backend.save(); refresh(); render(); SFX.pad();
        toast(need ? `${CARS[L.car].name} 구입 완료!` : `${CARS[L.car].name} 출전 준비!`);
    },
    up(k) {
        const p = backend.profile, u = p.ups[ui.upCar] = p.ups[ui.upCar] || {}, lv = u[k] || 0;
        if (lv >= 5 || p.coins < upCost(lv)) return;
        p.coins -= upCost(lv); u[k] = lv + 1;
        backend.save(); $('p-coin').textContent = $('c-coin').textContent = won(p.coins); render(); SFX.pad();
    },
    logout() { attempt(async () => { await backend.logout(); refresh(); close(); toast('로그아웃했습니다.'); }); },
    create(_, b) { attempt(async () => enterRoom(await backend.createRoom(Number($('rm-map').value))), b); },
    join(_, b) { attempt(async () => enterRoom(await backend.joinRoom($('rm-code').value)), b); },
    leave() { leaveRoom(); render(); },
    start(_, b) { attempt(() => room.start(), b); },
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
            start({ mode: 'multi', map: m.map });
        } else if (panel === 'room' && !race && m) render();
    };
    open('room');
    r.onChange();
}
function leaveRoom() { if (room) { const r = room; room = null; r.leave(); } }

/* ───────── 레이스 시작·종료 ───────── */
function start(opt) {
    lastRace = opt;
    $('panel').classList.add('hide');
    $('home').classList.add('hide');
    $('result').classList.add('hide');
    $('loading').innerHTML = `<div class="spin"></div><p>${MAPS[opt.map].name}<br><small>${MAPS[opt.map].desc}</small></p>`;
    $('loading').classList.remove('hide');
    panel = '';
    const p = backend.profile;
    setTimeout(() => {                                                   // 로딩 화면이 먼저 그려지도록 한 박자 쉰다
        try {
            if (opt.mode === 'multi' && !room) throw new Error('방이 닫혔습니다');
            race = new Race({
                ...opt, room, best: p.records[opt.map], toast, now: () => backend.now(),
                me: { id: backend.uid, name: p.name, car: p.car, paint: p.paint, ups: p.ups[p.car] || {} },
                onFinish: t => finished(race, t)
            });
            race.resize(innerWidth, innerHeight);
            renderer.compile(race.scene, race.camera);
            $('hud').classList.remove('hide');
            document.body.classList.add('racing');
            last = performance.now();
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
async function finished(r, time) {
    const p = backend.profile, map = r.map, prev = p.records[map];
    const st = r.standings(), place = st.findIndex(s => s.me) + 1, total = st.length, record = !prev || time < prev;
    let coin = r.mode === 'solo' ? 40 + (record ? 60 : 0) : r.mode === 'ai' ? Math.round([0, 100, 70, 50, 35, 25, 20][place] * LEVELS[r.level].coin) : total > 1 ? 40 + (total - place) * 15 : 20;
    const trophy = r.mode === 'solo' ? 0 : Math.max(0, r.mode === 'ai' ? [0, 5, 3, 2, 1, 0, 0][place] : total > 1 ? (total - place) * 3 + (place === 1 ? 3 : 0) : 0);
    const ticket = tickets() > 0;
    if (ticket) { p.tickets--; coin *= 2; }
    p.coins += coin; p.trophies += trophy;
    const saving = backend.submitRecord(map, time, p.car).then(() => (backend.mode === 'firebase' ? '온라인에 저장됨' : '이 기기에 저장됨'), e => e.userMessage || '저장하지 못했습니다');
    backend.save();
    $('r-body').innerHTML = `<p class="res-place">${MAPS[map].name}</p><p class="res-title">${r.mode === 'solo' ? (record ? '신기록!' : '완주!') : place === 1 ? '우승!' : place + '위 완주'}</p>
        <p class="res-time">${fmt(time)}</p><p class="res-place">${record ? '내 최고 기록을 갈아치웠습니다' : '내 최고 기록 ' + fmt(prev)} · 베스트 랩 ${fmt(r.bestLap)}</p>
        <div class="res-coin"><span class="chip"><i class="fa-solid fa-coins"></i>+${coin}${ticket ? ' (티켓 ×2)' : ''}</span>${trophy ? `<span class="chip"><i class="fa-solid fa-trophy"></i>+${trophy}</span>` : ''}</div>
        ${r.mode === 'solo' ? '' : '<ol class="rows" id="r-list"></ol>'}<p class="note" id="r-save" style="text-align:center;margin-top:.7rem">저장 중…</p>
        <div class="btns"><button class="act ghost" id="r-home">${r.mode === 'multi' ? '방으로' : '메인으로'}</button>${r.mode === 'multi' ? '' : '<button class="act" id="r-again">다시 하기</button>'}</div>`;
    $('r-home').onclick = goHome;
    if ($('r-again')) $('r-again').onclick = () => { endRace(); start(lastRace); };
    const list = () => { if ($('r-list') && race === r) $('r-list').innerHTML = r.standings().map((s, i) => `<li class="${s.me ? 'me' : ''}"><i>${i + 1}</i><span>${esc(s.name)}</span><em>${s.time != null ? fmt(s.time) : s.left ? '퇴장' : '주행 중'}</em></li>`).join(''); };
    list();
    clearInterval(resultT);
    resultT = setInterval(list, 500);
    setTimeout(() => { if (race === r) $('result').classList.remove('hide'); }, 1300);
    const msg = await saving;
    if (race === r && $('r-save')) $('r-save').textContent = msg;
}

async function pause() {
    if (!race || race.state === 'finished' || !$('dialog').classList.contains('hide')) return;
    const r = race, multi = r.mode === 'multi';
    if (!multi) { r.paused = true; SFX.engineUpdate(0, false, false); SFX.driftUpdate(0); }
    const v = await ask(multi ? '레이스 메뉴' : '일시정지', multi ? '<p class="note">멀티 레이스는 멈추지 않습니다.</p>' : `<button type="button" class="act ghost wide" id="d-retry">처음부터 다시</button>`, '계속하기', '그만두기').catch(() => null);
    if (race !== r) return;
    if (v === null) { if (multi) leaveRoom(); goHome(); return; }
    r.paused = false;
    clearInput();
}
document.addEventListener('click', e => { if (e.target.id === 'd-retry') { $('dialog').classList.add('hide'); endRace(); start(lastRace); } });
$('b-pause').onclick = pause;
onKey('Escape', () => { if (!$('dialog').classList.contains('hide')) { if (!race) ask.cancel(); return; } if (race) pause(); else if (panel) close(); });
onKey('KeyR', () => { if (race && race.state === 'racing' && !race.paused) respawn(race.kart, (e, v) => race.event(e, v)); });
let vol = null;
function mute() { if (settings.bgm || settings.sfx) { vol = [settings.bgm, settings.sfx]; settings.bgm = settings.sfx = 0; } else [settings.bgm, settings.sfx] = vol || [70, 80]; saveSettings(); SFX.init(); SFX.apply(); muteIcon(); }
const muteIcon = () => { $('b-mute').firstElementChild.className = 'fa-solid ' + (settings.bgm || settings.sfx ? 'fa-volume-high' : 'fa-volume-xmark'); };
$('b-mute').onclick = mute;
onKey('KeyM', () => race && mute());

/* ───────── 메인 화면 버튼 ───────── */
$('p-close').onclick = close;
$('panel').onclick = e => { if (e.target === $('panel') && !(room && panel === 'room')) close(); };
$('pick').onclick = () => { ui.map = Number($('pick').dataset.map); open('play'); body.querySelector('.mapc.on')?.scrollIntoView({ block: 'center' }); };
$('my-name').onclick = async () => {
    if (!backend.guest) { open('account'); return; }
    const v = await ask('이름 바꾸기', `<label class="field">새 이름 (2~12자)<input type="text" name="name" maxlength="12" value="${esc(backend.name)}"></label>`, '저장');
    if (v && v.name !== backend.name) attempt(async () => { await backend.rename(v.name); refresh(); toast('이름을 바꿨습니다.'); });
};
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
// 차를 끌어서 돌려 보기
let dragX = null;
$('view').addEventListener('pointerdown', e => { dragX = e.clientX; });
window.addEventListener('pointermove', e => { if (dragX !== null && !race) { lobby.rotate(e.clientX - dragX); dragX = e.clientX; } });
window.addEventListener('pointerup', () => { dragX = null; });

/* ───────── 렌더링 ───────── */
function applyQuality() {
    const hi = settings.quality === 'high';
    baseRatio = hi ? Math.min(devicePixelRatio || 1, 2) : 0.8;
    ratio = baseRatio;
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = hi;
    [lobby && lobby.scene, race && race.scene].forEach(s => s && s.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); }));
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
let last = 0;
function frame(now) {
    requestAnimationFrame(frame);
    adapt(now - last);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (race) { race.tick(dt, now); if (race) { race.camera.updateProjectionMatrix(); renderer.render(race.scene, race.camera); } }
    else { lobby.update(dt, innerWidth / Math.max(1, innerHeight)); renderer.render(lobby.scene, lobby.camera); }
}

async function boot() {
    renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    setCarEnv(pm.fromScene(new RoomEnvironment(), 0.04).texture);
    lobby = createLobby();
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
addEventListener('pagehide', () => { if (backend.mode === 'firebase' && backend.profile) backend.save(true); });
boot().catch(e => {
    console.error(e);
    $('loading').innerHTML = `<p>${/WebGL/i.test(e.message) ? '이 기기나 브라우저에서 3D 그래픽(WebGL)을 쓸 수 없습니다.' : '게임을 시작하지 못했습니다. 새로고침해 주세요.'}<br><small>${esc(e.message)}</small></p>`;
});
// 개발·테스트용
export const debug = { get race() { return race; }, get room() { return room; }, get renderer() { return renderer; }, start, lobby: () => lobby, backend, open, close, goHome };
if (location.hostname === 'localhost') window.kart = debug;
