// 펫 목록과 가격. 새 펫이나 색을 늘릴 때는 여기에 한 줄 더하고, 모양은 pet-models.js 에 그린다
export const RARITY = { 1: { name: '일반', color: '#7fd08a' }, 2: { name: '희귀', color: '#4fb4ff' }, 3: { name: '영웅', color: '#b57bff' }, 4: { name: '전설', color: '#ffb52e' } };
export const SKIN_PRICE = { 1: 150, 2: 200, 3: 300, 4: 400 };

/* skins: 색만 바꾼 모습. 첫 번째는 기본이고 pal 에는 바뀌는 색만 적는다 (모델 파일의 pal 과 같은 이름).
   trail: 부스터 때 남기는 빛의 색 */
export const PETS = {
    1: { name: '치즈냥이', rarity: 3, price: 0, desc: '언제나 함께하는 행복한 치즈냥이!', trail: [1, 0.72, 0.25], skins: [{ name: '치즈', dot: '#f8a23c' }, { name: '고등어', dot: '#8f9bb3', pal: { base: 0x98a4bc, dark: 0x5d6882, collar: 0x2f7bff } }, { name: '까망', dot: '#33343f', pal: { base: 0x3a3b48, dark: 0x25262f, whisk: 0xe8e8f0, collar: 0xffc02e, bell: 0xf4f4ff } }] },
    2: { name: '아기 드래곤', rarity: 4, price: 1500, desc: '작지만 용감해요. 부스터를 쓰면 날개를 활짝 펴요!', trail: [1, 0.35, 0.12], skins: [{ name: '화염', dot: '#dd2f2f' }, { name: '비취', dot: '#2fae72', pal: { base: 0x2ba76c, dark: 0x176a49, wing: 0xb8e35a, spike: 0xffe066, iris: 0xe06a10, glint: 0xffd257 } }, { name: '밤하늘', dot: '#5b45c9', pal: { base: 0x5a46c8, dark: 0x372a8a, wing: 0xff7fd0, spike: 0x7fe3ff, iris: 0x18a9e0, glint: 0xa8f3ff } }] },
    3: { name: '슬라임', rarity: 1, price: 300, desc: '말랑말랑 통통! 뛸 때마다 온몸이 출렁거려요.', trail: [0.3, 0.7, 1], skins: [{ name: '블루', dot: '#3f9bff' }, { name: '라임', dot: '#6fdc4a', pal: { base: 0x5fd23a, tip: 0xc6ff8a, face: 0x1d4a18, bub: 0xe9ffd0 } }, { name: '딸기', dot: '#ff6fae', pal: { base: 0xff5fa4, tip: 0xffc0dd, face: 0x6b1840, bub: 0xffe3f0 } }] },
    4: { name: '아기 펭귄', rarity: 2, price: 450, desc: '빨간 나비넥타이가 자랑! 빨라지면 배로 미끄러져요.', trail: [0.65, 0.9, 1], skins: [{ name: '네이비', dot: '#2c3a66' }, { name: '하늘', dot: '#6fb6ee', pal: { base: 0x5fa8e6, dark: 0x3f7fc0, bow: 0xffc02e } }, { name: '벚꽃', dot: '#f59ac0', pal: { base: 0xf08ab6, dark: 0xd3628f, bow: 0x6a5cff } }] },
    5: { name: '로봇 펫', rarity: 3, price: 1000, desc: '최신형 레이싱 도우미. 등에 달린 제트로 날아다녀요.', trail: [0.25, 0.9, 1], skins: [{ name: '화이트', dot: '#eef3ff' }, { name: '옐로', dot: '#ffc12e', pal: { base: 0xffc12e, navy: 0x33363f, light: 0xffffff, ball: 0xff5a3c } }, { name: '블랙', dot: '#2b2f3d', pal: { base: 0x343a4b, navy: 0x15181f, light: 0xff4d6d, ball: 0xff4d6d } }] },
    6: { name: '아기 여우', rarity: 3, price: 800, desc: '눈처럼 하얀 여우. 풍성한 꼬리가 바람에 살랑여요.', trail: [1, 0.6, 0.8], skins: [{ name: '설원', dot: '#fbf8ff' }, { name: '노을', dot: '#f0792c', pal: { base: 0xf07c30, fluff: 0xfff3e2, tint: 0xfff3e2, sock: 0x4a2a22, mark: 0xffe6b0 } }, { name: '달빛', dot: '#8d8fe0', pal: { base: 0x9294e4, fluff: 0xe9e8ff, tint: 0xd5f2ff, sock: 0x4b4aa8, mark: 0xffe36e } }] },
    7: { name: '구름 정령', rarity: 2, price: 600, desc: '머리 위 별이 길을 밝혀 줘요. 둥실둥실 떠다녀요.', trail: [0.85, 0.93, 1], skins: [{ name: '흰 구름', dot: '#f2f9ff' }, { name: '솜사탕', dot: '#ffc3e4', pal: { base: 0xffd3ec, shade: 0xf39ad0, limb: 0xffe6f5, star: 0x7fe0ff } }, { name: '먹구름', dot: '#7f8aa8', pal: { base: 0x98a3c0, shade: 0x59658a, limb: 0xaab6d2, eye: 0xffe14a, star: 0xffe14a } }] },
    8: { name: '미니 골렘', rarity: 4, price: 1500, desc: '돌과 수정으로 태어났어요. 머리의 새싹을 아껴요.', trail: [0.25, 1, 0.8], skins: [{ name: '숲', dot: '#94876f' }, { name: '용암', dot: '#4a3a3c', pal: { base: 0x54464a, dark: 0x2e2427, moss: 0xff7a2a, light: 0xffa22e, crys: 0xff6a2a } }, { name: '얼음', dot: '#a9d6f2', pal: { base: 0x9fc8e6, dark: 0x5d8fb8, moss: 0xffffff, light: 0x4d7bff, crys: 0x9a7bff } }] }
};
/* 화면에 늘어놓는 순서: 일반 → 희귀 → 영웅 → 전설, 같은 등급은 싼 것부터 */
export const PET_IDS = Object.keys(PETS).map(Number).sort((a, b) => PETS[a].rarity - PETS[b].rarity || PETS[a].price - PETS[b].price);
/* 저장·전송용 표기: 펫 번호 × 10 + 색 번호. 0 은 장착하지 않음 */
export const packPet = p => (PETS[p.pet] ? p.pet * 10 + ((p.petSkin || {})[p.pet] || 0) : 0);
export const unpackPet = n => { const id = Math.floor(n / 10), skin = n % 10; return PETS[id] ? { id, skin: PETS[id].skins[skin] ? skin : 0 } : null; };
