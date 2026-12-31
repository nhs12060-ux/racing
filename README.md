# 레이싱

브라우저에서 바로 즐기는 3D 레이싱 게임. 빌드 과정 없이 `public/` 폴더가 그대로 게임입니다.

- 캐릭터 7명 · 탈것 18종 · 맵 24개 · AI 대전 4단계(초보·중수·고수·프로) · 최대 8인 온라인 멀티
- PC 키보드와 휴대폰 터치 조작, 방 초대 QR코드
- 미끄럼각과 타이어 마찰을 계산하는 드리프트 물리
- Firebase 인증 + Realtime Database (연결하지 않으면 이 기기에만 저장하는 오프라인 모드)

## 내 컴퓨터에서 실행

```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1
```

`http://localhost:5173` 을 엽니다. `index.html` 을 더블클릭하면 브라우저 보안 때문에 열리지 않습니다.

## Firebase 연결

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만들고 **웹 앱**을 추가합니다.
2. **Authentication → 로그인 방법**에서 `익명`, `이메일/비밀번호`, `Google`을 켭니다.
3. **Realtime Database**를 만듭니다. (잠금 모드로 시작)
4. 웹 앱 설정값을 `public/js/firebase-config.js` 에 붙여넣습니다. Firebase Hosting 주소(`*.web.app`)에서는 비워 둬도 자동 연결됩니다.
5. 규칙과 게임을 배포합니다. (아래 자동 배포를 쓰면 생략)

```powershell
npx firebase-tools login
npx firebase-tools deploy --only hosting,database --project 내프로젝트ID
```

## GitHub Pages 배포

`main` 브랜치에 올리면 `.github/workflows/pages.yml` 이 `public/` 폴더를 배포합니다. 저장소 **Settings → Pages → Source** 를 `GitHub Actions` 로 둡니다. Firebase 를 함께 쓰려면 `firebase-config.js` 를 채우고, Firebase 콘솔의 **Authentication → 설정 → 승인된 도메인**에 `내아이디.github.io` 를 추가합니다.

## Firebase Hosting 자동 배포

`main` 브랜치에 올릴 때마다 배포됩니다. 저장소 **Settings → Secrets and variables → Actions** 에 다음을 넣습니다.

| 종류 | 이름 | 값 |
| --- | --- | --- |
| Variable | `FIREBASE_PROJECT_ID` | Firebase 프로젝트 ID |
| Secret | `FIREBASE_SERVICE_ACCOUNT` | 서비스 계정 비공개 키 JSON 전체 (콘솔 → 프로젝트 설정 → 서비스 계정) |

서비스 계정 JSON 은 절대 저장소에 커밋하지 마세요.

## 파일 구조

| 파일 | 역할 |
| --- | --- |
| `js/physics.js` | 차량 물리 (엔진·마찰·드리프트·충돌·점프) |
| `js/cars.js` | 차량 능력치, 3D 모델, 색상, 업그레이드 |
| `js/manta.js` | MANTA RACER 의 3D 모델과 날개·엔진 움직임 |
| `js/thunder.js` | THUNDER BIKE 의 3D 모델과 기울기·추진 장치·탑승자 움직임 |
| `js/characters.js` | 캐릭터 3D 모델과 특성 |
| `js/characters-extra.js` | 카이 · 미유 모델 |
| `js/tracks.js` · `js/maps.js` | 트랙 생성기(스플라인 높이·폭·뱅크), 맵 1~10 · 새 맵과 난이도 |
| `js/circuits.js` | 입체 코스(네온 하이퍼 시티·드래곤 협곡 등)의 경로·지름길·터널 배치 |
| `js/structures.js` | 지형·터널·다리·관문·관중석·도시·움직이는 장애물 |
| `js/audio.js` | 배경음악과 효과음 합성 |
| `js/world.js` | 도로·가드레일·배경·날씨, 지면 조회 |
| `js/race.js` · `js/ai.js` | 레이스 진행과 HUD · AI 레이서(초보·중수·고수) |
| `js/pro-ai.js` | 프로 난이도 AI: 플레이어와 같은 카트 물리로 주행, 드리프트·부스터·추월·지름길 판단 |
| `js/pro-line.js` · `js/pro-items.js` | 프로 AI 의 트랙 분석(레이싱 라인) · 아이템 전략 |
| `js/item-data.js` | 아이템전 설정: 12개 아이템 수치, 순위별 확률, 상자 간격·재생성·맵별 위치, 보상 |
| `js/item-race.js` | 아이템전과 레이스를 잇는 연결부 |
| `js/item-engine.js` · `js/item-rules.js` · `js/item-boxes.js` | 획득·사용·물체 판정 · 방어와 상태 효과 규칙 · 상자 배치 |
| `js/item-ai.js` · `js/item-net.js` | AI 의 아이템 판단 · 온라인 동기화(심판 방식) |
| `js/item-models.js` · `js/item-fx.js` · `js/item-hud.js` · `js/item-sfx.js` | 아이템 3D 모델 · 화면 효과 · 칸과 경고 표시 · 효과음 |
| `js/pet-data.js` | 펫 8종 설정: 이름, 등급, 가격, 설명, 색(스킨) |
| `js/pet-sculpt.js` · `js/pet-models.js` | 매끈한 관절 모델을 만드는 도구 · 펫 8종의 3D 모델 |
| `js/pet-motion.js` · `js/pet-follow.js` | 펫 동작 섞기(주행·점프·부스터·획득·피격·완주) · 레이스에서 따라다니기와 온라인 표시 |
| `js/car-lod.js` | 상대 차를 가볍게 그리기 (먼 차와 그림자는 간단한 모양으로) |
| `js/pet-abilities.js` | 펫 능력 8종의 수치·설명, 등급별 기본 속도, 강화 비용, AI 가 데리고 다니는 펫 (밸런스는 여기서만 조절) |
| `js/pet-power.js` · `js/pet-fx.js` | 레이스 중 능력 발동·대기시간 · 발동할 때의 빛과 알갱이 |
| `js/pet-growth.js` | 펫 경험치·레벨·친밀도·강화 단계 |
| `js/pet-stage.js` | 펫 선택 화면의 큰 모델과 목록 그림 |
| `js/lobby.js` · `js/main.js` | 메인 화면 3D 배경 · 메뉴와 보상 |
| `js/backend.js` | Firebase / 오프라인 저장, 멀티 방 |
| `js/profile-merge.js` | 여러 창·기기에서 저장할 때 프로필 합치기 (더 빠른 기록, 산 물건, 번 코인을 지킨다) |
| `database.rules.json` | 데이터베이스 보안 규칙 |

## 알아 둘 점

- 관리자(코인 무제한, 모든 펫 최고 레벨·최대 친밀도)는 구글 로그인 이메일의 SHA-256 해시로 확인합니다. `js/backend.js` 의 `ADMINS` 에 해시를 추가하면 늘릴 수 있습니다.
- 코인과 기록은 게임 화면에서 계산해 저장합니다. 규칙이 비정상적인 값(한 번에 큰 코인, 20초 미만 기록 등)은 막지만, 작정한 조작까지 완전히 막으려면 Cloud Functions 검증이 필요합니다.
- 예전 구글 시트의 계정과 기록은 옮겨 오지 않았습니다.
