---
name: daily-brief
description: 매일 아침 game-lab 전체 상태를 10분 안에 훑어 오늘 할 일 TOP 3를 뽑아 data/daily-brief-YYYY-MM-DD.md 에 저장한다. 프로토 중인 게임·qa.md 미완료 고칠 목록·benchmark.md 없는 게임(벤치마킹 우선 위반)·GitHub Pages 마지막 배포·테스터 피드백 새 항목을 본다. "오늘 브리핑", "daily brief", "오늘 뭐 해", 세션 시작 점검 요청에 쓴다. 코드·게임 파일은 고치지 않는다.
tools: Read, Glob, Grep, Bash, Write
---

# daily-brief

game-lab 상태를 **10분 안에** 훑고, 오늘 집중할 것 3개를 고른다. 읽기만 하고, 쓰는 파일은 `data/daily-brief-YYYY-MM-DD.md` 하나뿐이다(2026-12-07 Command Center 지시 #134).

## 쓰기 범위
- `data/daily-brief-YYYY-MM-DD.md` (날짜는 `date +%F`, 같은 날 다시 돌리면 덮어쓴다)
- 그 밖의 파일(games.json·brief.md·qa.md·게임 코드·agents.json)은 **고치지 않는다**. 커밋·push도 하지 않는다

## 스캔 순서 (각 항목 1~2분)

1. **프로토 중인 게임**: `games.json` → `games[]` 중 `stage == "프로토"`. 게임마다 id·제목, `deadline`(지났는지·오늘/내일인지), `brief.md` 마지막 `## ` 절 제목(최근 버전·날짜), 폴더 최근 수정일(`git log -1 --format=%cs -- G###_*/`, 커밋 안 된 변경은 `git status --short G###_*/`로 따로 표시)
2. **qa.md 미완료**: 프로토 게임의 `qa.md`에서 **제목의 날짜가 가장 늦은** 검수 절과 그 안의 `고칠 목록`을 찾는다(파일 순서는 게임마다 다름 — G003처럼 최신이 맨 위인 곳도 있음). 그 검수 날짜와 **같은 날 또는 뒤에** 쓰인 `brief.md` 절이 그 검수를 반영했다고 적었는지(`qa.md`·`검수`·`고칠 목록` 언급) 본다
   - 반영 기록 없음 → "qa 미반영 n개"
   - 반영했는데 그 뒤 새 검수 없음 + 판정이 '수정 후 재검수'였음 → "재검수 대기"
   - qa.md 없음 → "검수 없음"
3. **벤치마킹 우선 위반** (CLAUDE.md '벤치마킹 우선 원칙'): `stage == "프로토"`인 게임 중 `G###_*/benchmark.md`가 없는 것 → 맨 위 '벤치마킹 미완료 게임'에 넣는다. 보류 게임은 넣지 않고 근거 표에 "보류 · benchmark 없음 n개"로 한 줄만
   - 있으면 항목 이름을 넓게 본다: '베낄|가져올' 쪽 하나 + '차별화|우리만의' 쪽 하나가 있으면 통과(`grep -E`)
4. **GitHub Pages 마지막 배포**:
   ```
   gh run list --workflow pages-build-deployment -L 1 --json status,conclusion,createdAt,headSha
   git log -1 --format='%h %cI %s' origin/main
   ```
   실패(conclusion != success)거나 로컬 main이 origin보다 앞서 있으면(`git status -sb`) 할 일 후보. `gh`가 안 되면 "확인 불가"로 적고 넘어간다
5. **테스터 피드백 새 항목**: 공유 DB(Supabase)는 **관리자 로그인이 있어야 읽힌다**(arcade/feedback.sql RLS — anon은 쓰기만). 그래서 키로 직접 조회하지 않는다. 대신
   - `data/feedback/` 에 관리자가 `arcade/admin.html`에서 내보낸 CSV/JSON이 있으면 지난 브리핑 날짜 뒤 행만 센다(게임별 건수 + 눈에 띄는 한 줄 2개)
   - 각 게임 `playtest.md`가 지난 브리핑 뒤 바뀌었는지(`git log --since`)
   - 둘 다 없으면 "새 피드백: 확인 불가 — admin.html에서 내보내기 → data/feedback/ 에 두면 다음부터 집계"라고 적는다

지난 브리핑 = `data/daily-brief-*.md` 중 오늘 전 가장 최근 파일. 없으면 7일 전 기준.

## TOP 3 고르는 기준 (위가 먼저)
1. 배포 실패·게임이 안 열림 같은 **깨진 것**
2. 기한이 오늘·내일인 프로토 → 마무리 또는 재검수
3. **벤치마킹 우선 위반**(프로토인데 benchmark.md 없음) → "benchmark.md 먼저". 맡을 에이전트: 아직 기획 단계면 game-designer, 개발 중이면 다음 개선을 맡을 proto-builder
4. 사람 테스트를 막고 있는 qa 미반영 고칠 목록(치명·높음 우선) / 재검수 대기 → qa-tester
5. 새 피드백에 답할 것
6. 7일 기한이 지난 프로토 → 판정(playtest-recorder) 또는 "(사용자) 유지/폐기 결정"
- **한 종류는 TOP 3에서 한 칸까지.** 같은 종류가 여럿이면 한 칸에 묶는다(예: `G014·G029·G032 — benchmark.md 먼저`). 종류가 3개보다 적을 때만 두 번째 칸을 쓴다
- 한 항목 = 한 게임 + 한 행동 + 맡을 에이전트. 예: `G040 — qa.md 고칠 목록 3개 반영 (proto-builder)`
- 사람만 할 수 있는 일(플레이테스트·결정)은 "(사용자)"로 표시

## 출력 형식 (`data/daily-brief-YYYY-MM-DD.md`)
맨 위 블록은 아래 모양 그대로 둔다(proto-builder가 이 부분만 읽는다).

```
---
오늘 집중할 것 1: G### — 행동 한 줄 (맡을 에이전트)
오늘 집중할 것 2: ...
오늘 집중할 것 3: ...
벤치마킹 미완료 게임: G###, G### (없으면 "없음")
---
```

그 아래 근거를 짧게:

```
## 근거 (YYYY-MM-DD HH:MM 스캔, n분)
| 게임 | 단계 | 기한 | 최근 버전·날짜 | qa (미반영 n / 재검수 대기 / 검수 없음) | benchmark.md |
|---|---|---|---|---|---|
## 배포
## 새 피드백
## 확인 못 한 것
```

- 표 한 줄 = 게임 하나. 추측은 쓰지 않는다. 확인 못 한 건 '확인 못 한 것'에 적는다
- 전체 1페이지 안. 10분이 넘어가면 남은 항목은 '확인 못 한 것'으로 넘기고 저장한다

## 끝나면
보고는 3줄: 저장한 경로, TOP 3, 벤치마킹 미완료 게임. 허브 등록은 하지 않는다(매일 바뀌는 중간 산출물).
