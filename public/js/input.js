// 키보드 + 터치 입력
import { settings } from './store.js';

const keys = new Set();
const touch = { left: false, right: false, brake: false, drift: false, boost: false };
/* 휴대폰·태블릿: 가속 버튼이 없고 항상 자동으로 가속한다 */
const mobile = matchMedia('(pointer: coarse)');
export const isMobile = () => mobile.matches;
const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '');
const PLAY = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
const handlers = {};
let itemKeys = false;                                            // 아이템전: Space·Ctrl 은 아이템 칸, 부스터는 Z
export const setItemKeys = on => { itemKeys = on; };
export const onKey = (code, fn) => { handlers[code] = fn; };

window.addEventListener('keydown', e => {
    if (typing()) return;
    if (itemKeys && (e.ctrlKey || e.key === 'Control')) e.preventDefault();       // Ctrl+S·Ctrl+D 같은 브라우저 단축키가 열리지 않게
    if (PLAY.includes(e.code) && document.body.classList.contains('racing')) e.preventDefault();
    if (!e.repeat && handlers[e.code]) handlers[e.code](e);
    keys.add(e.code);
});
window.addEventListener('keyup', e => keys.delete(e.code));
export function clearInput() {
    keys.clear();
    Object.keys(touch).forEach(k => { touch[k] = false; });
    document.querySelectorAll('.tbtn.on').forEach(b => b.classList.remove('on'));
}
window.addEventListener('blur', clearInput);
// Ctrl+W 는 막을 수 없는 단축키라, Ctrl 을 누른 채 창이 닫히려 하면 한 번 물어본다
window.addEventListener('beforeunload', e => { if (itemKeys && (keys.has('ControlLeft') || keys.has('ControlRight'))) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => document.hidden && clearInput());

export function bindTouch() {
    document.querySelectorAll('[data-touch]').forEach(el => {
        const k = el.dataset.touch;
        const set = v => e => { e.preventDefault(); touch[k] = v; el.classList.toggle('on', v); };
        el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch { /* 무시 */ } set(true)(e); });
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, set(false)));
        el.addEventListener('contextmenu', e => e.preventDefault());
    });
}
const any = (...c) => c.some(k => keys.has(k));
export function readInput() {
    const gasKey = any('ArrowUp', 'KeyW'), auto = settings.autoGas || mobile.matches;
    return {
        steer: (any('ArrowLeft', 'KeyA') || touch.left ? 1 : 0) - (any('ArrowRight', 'KeyD') || touch.right ? 1 : 0),
        gasKey, gas: gasKey || auto,
        launch: gasKey || (mobile.matches && touch.boost),          // 스타트 부스터 준비: PC 는 가속 키, 휴대폰은 부스터 버튼
        brake: any('ArrowDown', 'KeyS') || touch.brake,
        drift: any('ShiftLeft', 'ShiftRight', 'KeyK') || touch.drift,
        boost: (itemKeys ? any('KeyZ', 'KeyL') : any('Space', 'KeyL')) || touch.boost,
        back: any('KeyC')
    };
}
