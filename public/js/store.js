// 브라우저 저장소 + 사용자 설정
const mem = {};
export const store = {
    get(key, fallback = null) {
        try { const v = localStorage.getItem('kart_' + key); if (v !== null) return JSON.parse(v); } catch { /* 저장소 차단 시 메모리 사용 */ }
        return key in mem ? mem[key] : fallback;
    },
    set(key, value) {
        mem[key] = value;
        try { localStorage.setItem('kart_' + key, JSON.stringify(value)); } catch { /* 무시 */ }
    }
};
export const settings = Object.assign({ bgm: 70, sfx: 80, autoGas: true, quality: 'high' }, store.get('settings', {}));
export const saveSettings = () => store.set('settings', settings);
