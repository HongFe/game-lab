# 공용 부품

두 게임 이상에서 쓴 코드만 여기 올린다. 게임에는 복사해서 넣는다(게임 폴더만 떼어 내도 돌아가게).

| 파일 | 하는 일 | 처음 쓴 게임 | 쓰는 게임 |
|---|---|---|---|
| `game-feel.js` | 손맛: shake·flash·scorePop·coinFly·stars·bump + 버튼 hover/누름/하이라이트. 넣기 `python3 tools/game_feel.py G### …` / `--all` | 2026-11-27 공통 | G001·G003·G012·G021·G022·G024·G025·G031·G032·G038·G040 |
| `coin-system.js`·`rewarded-ad.js` | 코인·보상형 광고. 넣기 `python3 tools/shared_js.py G###` (아이 게임 제외) | G003 | G003·G038 |
| `monetize/` (폴더) | 출시 빌드 전용 수익화 어댑터: 공급자(mock·crazygames)·전면 광고 한도·보상형·꾸미기 시험 상점·만든 사람(AI 공시). 게임 원본에는 넣지 않음. 만들기 `python3 tools/build_release.py G###`, 점검 `python3 tools/test_release.py`. 자세히 `monetize/README.md` | 2026-12-01 | 출시 빌드 G003·G025·G001(보상형만) |
