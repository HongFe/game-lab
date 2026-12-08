# G038 FightShip 빌드 검증 기록

## 검증일: 2026-12-08

### 환경
- Node: v22.13.1
- 빌드 명령: `node build.mjs` (G038_broadside/ 에서)
- 게임 서버: `python3 -m http.server 8780` (game-lab/ 에서)
- 게임 URL: http://127.0.0.1:8780/G038_broadside/game/

### 현재 상태 (미커밋 v1.4)
| 파일 | MD5 | 비고 |
|---|---|---|
| src/template.html | 7eaae5bc04ffffea20f7826c5779272c | v1.4 소스 (4859줄) |
| src/view3d.js | d973710797f08a539007007afa898f76 | 3D 뷰어 |
| game/index.html | 23c5467ea3122fc59b5dd16e3f8ee6fa | 빌드 출력 (1983KB) |

### 빌드 재현성
- 빌드 전/후 game/index.html MD5 **일치** ✅
- 빌드 출력: `1935KB (3D 묶음 626KB · 모델 8개 · 그림 17장 195KB · 배 질감 4장 224KB)`

### v1.4 기능 스모크 체크
| 기능 | 확인 |
|---|---|
| `bismarck` (전설 함선) | ✅ 4회 |
| `비밀 항구` (맵 중간 상점) | ✅ 11회 |
| `v1.4.0` 버전 표기 | ✅ |
| 게임 서버 HTTP 200 | ✅ |

### 미커밋 변경 내역
- game/index.html: 173라인 변경 (v1.4 빌드 반영)
- src/template.html: 171라인 변경 (v1.4 소스)
- src/view3d.js: 6라인 변경

### 다음 단계
1. 미커밋 변경 커밋 (사용자 요청 시)
2. 사람 플레이테스트 (5명, 첫 10분 관찰)
3. CrazyGames/Poki 플랫폼 요구사항 확인
