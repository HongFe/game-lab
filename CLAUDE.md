# game-lab — 게임 공장 (1주 1프로토, 만들고 버리기 반복)

- 프로젝트명: `game-lab` · 타입: 게임 실험 공장 (game-hypercasual 템플릿 변형)
- 시작일: 2026-11-25 · 출처: business 아이디어 `I01`, business 실험 `E01`
- 목표: 작은 게임을 7일 단위로 만들고, 플레이테스트 숫자로 유지/폐기를 가른다. '한 판 더'가 나오는 게임 하나를 찾는다
- KPI (가설): 테스터 5명 중 3명이 시키지 않았는데 재플레이, 또는 플레이 시간 중앙값 10분 이상
- Kill 판단: 게임마다 프로토 7일 + 플레이테스트. 프로젝트 전체는 3개 연속 폐기 시 기준을 고쳐 business에 보고(E02)
- 규칙 원문: `README.md` · 단일 출처: `games.json` · 관리 보드: `board.html`, 오락실: `arcade/index.html` (`python3 tools/build_board.py && python3 tools/build_arcade.py`로 생성, 직접 고치지 않음)

## 에이전트 역할 분담 (`.claude/agents/`)

| 에이전트 | 맡는 일 | 쓰기 범위 |
|---|---|---|
| `game-designer` | 아이디어 한 문장 → 심사 점수, 승격된 게임의 `brief.md`(보상·성장 설계 포함) | `games.json`(아이디어·점수), `G###_*/brief.md` |
| `proto-builder` | `brief.md` → `game/index.html` 단일 파일 프로토 제작 | `G###_*/game/`, `_shared/` |
| `game-visual` | 비주얼 퀄리티(2026-12-04 지시 #119): 셰이더·텍스처·파티클·UI 스타일링, 장르별 방향 표. 로직(충돌·점수·AI) 수정 금지 → proto-builder와 병렬 | `G###_*/game/assets/`, `G###_*/game/shaders/`, `game/index.html`·`src/`의 비주얼 파트만 |
| `qa-tester` | 사람 테스트 전 자동 검수: 풀림 검사·난이도/보상 곡선·화면·오류·오락실 연결 → `qa.md` (코드 수정 안 함) | `G###_*/qa.md` |
| `tester-first-timer` · `tester-grinder` · `tester-critic` · `tester-kid` | 페르소나 테스터(2026-12-02): 처음 보는 눈·꼼수/후반·손맛/완성도·아이 눈높이 점수 → qa-tester 기준 v2의 평가 관문 | `G###_*/qa.md` |
| `daily-brief` | 매일 아침 10분 스캔(2026-12-07 지시 #134): 프로토 게임·qa 미반영·benchmark.md 없는 게임·Pages 배포·새 피드백 → 오늘 할 일 TOP 3. proto-builder가 세션 시작 때 먼저 읽음 | `data/daily-brief-YYYY-MM-DD.md` |
| `playtest-recorder` | 테스트 기록 정리, 판정 계산, 폐기 시 `result.md`·살릴 부품 정리 | `G###_*/playtest.md`, `result.md`, `games.json`(단계·판정) |

## 작업 흐름

```
game-designer (아이디어·점수 → 18점 이상 승격 → brief.md)
  → proto-builder (7일 안에 game/index.html, 품질 기준·자체 검사·오락실 연결)
  → qa-tester (자동 검수: 밸런스 3단계·꼼수 탐색·anti-slop 치명 신호, README §7 → '사람 테스트 가능' 판정)
  → 오락실(GitHub Pages)에 올려 사람 플레이테스트 (사용자 + 지인 5명, 피드백은 오락실에서)
  → playtest-recorder (판정: 유지 / 폐기)
  → 보드 재생성: python3 tools/build_board.py
  → 유지: 외부 공개(itch.io·스팀) 계획은 사용자 확인 후 별도
  → 폐기: result.md + 레슨 → business에 전달 (business/domains/game/lessons.md는 business의 lesson-keeper가 반영)
```

## 절대 규칙

- 동시 진행 10개까지(프로토 + 플레이테스트 합산, 2026-11-26 8개 → 2026-11-27 9개 → 2026-11-30 10개로 사용자 결정). 유지 최대 1개
- 게임 하나 = `G###_<slug>/` 폴더 하나 = `game/index.html` 하나. 실행 때 CDN·웹 글꼴 금지(오프라인 동작). 2026-12-01 사용자 결정: 외부 라이브러리(Three.js 등)·Blender 사용 허용 — 라이브러리는 `tools/js`(버전 고정)에서 묶어 HTML에 인라인, Blender 모델은 .glb로 내보내 HTML에 넣는다(README §2-3). 글꼴은 `~/Desktop/NHC/command-center/docs/FONTS.md` 표준
- ID 재사용 금지, 폐기해도 폴더 삭제 금지
- 원작 게임 복제 금지(이름·캐릭터·그림·레벨). 장르·메커닉 참고만
- 재미 판정은 사람이 한다. 에이전트는 만들고, 검수하고, 기록하고, 센다
- 공개 배포: GitHub `HongFe/game-lab` → GitHub Pages(오락실). push는 사용자가 요청할 때만

### 회귀 테스트 필수 (2026-12-09 사용자 지시)

**매 커밋 전, 회귀 목록이 있는 게임은 그 목록을 반드시 통과해야 한다.**

- 회귀 목록: `G###_*/REGRESSION-TESTS.md`(사람이 읽는 표) + `G###_*/game/test/regression.mjs`(자동 검사). 항목 ID(R01…)는 둘이 1:1. 현재 G038
- 커밋 전: `node G###_*/game/test/regression.mjs` → `FAIL 0`. pre-commit 훅(`tools/git-hooks/pre-commit`, `git config core.hooksPath tools/git-hooks`)이 그 게임 파일을 커밋할 때 자동으로 돌리고, FAIL이면 커밋을 막는다
- 버그를 고치면 **같은 커밋에서** 표에 1행, 검사에 1개를 더한다. 그 검사가 고치기 전 빌드에서 FAIL이 나는지도 확인한다. 증상(타이머·강제 표시)만 막지 말고 원인에 검사를 건다
- 커밋 메시지에 `회귀 OK n · FAIL 0 · WARN n`. 자동 검사가 없는 '사람' 항목을 건드렸으면 `사람확인 R##`
- 훅 건너뛰기(`SKIP_REGRESSION=1`)는 사용자 허락이 있을 때만. 사유를 커밋 메시지에 적는다

### 벤치마킹 우선 원칙 (2026-12-07, Command Center 지시 #127)

**새 게임 기획 / 기존 게임 개선 시 항상 벤치마킹을 먼저 한다.**

- 세상에 없는 것을 만들려 하지 않는다. 검증된 루프에 우리만의 twist 1개를 더하는 방향
- brief.md 작성 전: 레퍼런스 게임 2–3개 플레이 → '베낄 것 / 차별화할 것' 항목 필수
- 기존 게임 개선 시: 상위 경쟁 게임 불만 리뷰 → 차별화 포인트 발굴 먼저
- 모든 개선 dispatch에는 벤치마킹 단계를 첫 번째 항목으로 포함할 것
- benchmark.md 없이 proto-builder 착수 금지

## 이관·보류 (2026-11-30)
- **「소금 갱도 등불지기」 이관 대기** (Fe 승인, ops-HQ 2026-11-29 예고): 턴제 도트 RPG. 이관 패키지(게임 아티팩트 링크 + 기획·테스트·검수 3회·사람 플레이 2회·한계 목록)가 노션 우편(studio-game = game-lab)으로 오면 새 ID로 받아 새 검수자 1회 → 사람 플레이테스트. 도착 전에는 ID를 만들지 않는다
- **G033 부장 RPG 보류**: 같은 턴제 RPG라 소금 갱도와 겹침 → 이관 패키지를 본 뒤 Fe가 착수 여부 결정. 그때까지 brief만 보관(stage 아이디어). 착수하면 README §7(플레이북 보강·anti-slop) 반드시 적용, 완성 후 처음 보는 눈 1명 플레이 필수

## 오락실: 사용자와 관리자 (2026-11-26)
- 사용자(테스터) `arcade/index.html`: 첫 방문에 테스터 번호(T-XXXXX)를 이 브라우저에 발급 → 다음에 와도 같은 번호로 플레이 기록(sessions)·의견(feedback)·비교 투표가 쌓인다. B 버튼 = 내 기록(닉네임, 다른 기기에서 번호 입력해 이어 가기)
- 관리자 `arcade/admin.html`: 게임별 판정(테스터 5명부터), 테스터 표, 의견 표, 비교 투표, CSV/JSON 내보내기, 카톡으로 받은 피드백 텍스트 붙여넣기
- 저장: `arcade/config.js` feedback=local(기본: 이 기기 + 텍스트 공유) / supabase(공유 DB). `arcade/feedback.sql` — 테스터는 쓰기만, 읽기는 로그인한 관리자만(RLS)
- IP·이메일·실명은 받지 않는다
- **기록은 리셋하지 않고 쌓는다** (2026-11-27 사용자 결정): 게임·오락실을 업데이트해도 sessions·feedback·compare_votes(로컬 `nhcpocket_*`, 공유 DB 둘 다)는 지우거나 키를 바꾸지 않는다. 행마다 `version`이 붙어 있으니 빌드별 비교는 집계에서 나눈다. 표 구조 변경은 열 추가만(drop·truncate 금지)
- 외부 업로드·계정·결제·새 패키지 설치는 사용자에게 먼저 묻는다
- Git: `~/Desktop/NHC/shared/git/standard.md`. 작업 완료 후 자동으로 커밋·push·GitHub Pages 재배포한다 (사용자 별도 요청 불필요)

## business와의 관계

- business(`~/Desktop/NHC/agents/business/`)가 아이디어를 검증하고 이 프로젝트로 승격했다. 단방향: business 조사 → 여기 실행
- 이 프로젝트의 상태는 business의 아이디어 파이프라인 보드(`ideas.html`)가 `games.json`을 읽어 요약한다
- 참고 조사: business `research/2026-11-25_게임_인디게임_AI개발_사업분석.md`, `research/2026-11-24_1인AI게임_사업구조.md`, `domains/game/playbook.md`

## 공통 인프라

- 디자인 토큰: `../../shared/design/tokens.css`
- Phaser 보일러(필요 시): `../../shared/templates/game-phaser/`
- 배포 체크리스트: `../../shared/deploy/poki-checklist.md`

## 범위 외 요청 처리 규칙 (2026-11-26)

내 역할 범위를 벗어난 요청이 오면 처리하지 말고 올바른 에이전트를 안내한다.

**판단 기준**: 이 `CLAUDE.md`의 역할 설명과 직접 관련이 없으면 범위 외
**거절 형식**:
```
⚠️ 이 요청은 제 역할 범위 밖입니다.
→ [올바른 에이전트] 에 말씀해 주세요.
```
**라우팅 전체 표**: `~/Desktop/NHC/shared/routing/ROUTING.md`
**절대 처리 금지**: http://127.0.0.1:8770/hub UI 수정 · agents.json 변경 · 다른 에이전트 폴더 파일 수정 → 이 세 가지는 반드시 **command-center(Master)** 로 돌려보낸다
