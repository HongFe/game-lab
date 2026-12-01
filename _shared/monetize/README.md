# 수익화 어댑터 (출시 빌드 전용, 2026-12-01 v0.1)

오락실 게임(`G###_*/game/`)에는 넣지 않는다. `tools/build_release.py`가 만드는 사본(`release/G###/index.html`)에만 들어간다.

| 파일 | 하는 일 |
|---|---|
| `monetize.js` | 공급자 인터페이스 + 전면 광고 한도 + 꾸미기 장부 + 가짜 광고·가짜 결제 화면. head 에 들어감 |
| `release-glue.js` | 게임 신호(판 시작·끝) → 한도 판정, 게임의 `RewardedAd` → 공급자 광고, '꾸미기'·'만든 사람' 줄. body 끝 |
| `games/G###.js` | 게임별 꾸미기 상품과 그리기(게임의 그리기 함수를 감싼다. 원본 수정 없음) |
| `test/core.test.js` | 한도·장부 단위 테스트 — `node _shared/monetize/test/core.test.js` |

## API
```
NHCMonetize.init(cfg) → Promise<{ads, rewarded, store}>   // 실패해도 거절하지 않음. 6초 안에 답이 없으면 '광고 없음'
NHCMonetize.showInterstitial() → Promise<bool>
NHCMonetize.showRewarded({label}) → Promise<bool>          // 공급자의 '끝까지 봄' 콜백일 때만 true
NHCMonetize.rewardedAvailable() → bool
NHCMonetize.roundStart() / roundEnd({offerVisible})         // 한도 판정 후 전면 광고
NHCMonetize.store.list() / buy(id) / owned() / equip(id|null) / equipped() / open()
NHCMonetize.openInfo()                                      // 만든 사람(AI 공시 4-5)
```

## 공급자
| 이름 | 상태 | 광고 | 구매 |
|---|---|---|---|
| `mock` (기본) | 동작 | 가짜 화면 '광고 · 시험'. 전면 5초 뒤 닫기, 보상형 10초(중간에 닫으면 보상 없음) | 가짜 확인 시트 '시험(실제 결제 없음)' |
| `crazygames` | 코드만, **실제 SDK로 확인 안 함** | `CrazyGames.SDK.init()` → `ad.requestAd("midgame"/"rewarded", {adStarted, adFinished, adError})`, `ad.hasAdblock()`, `game.gameplayStart/Stop()` — 전부 **확인 필요**(2026-11 기준 알려진 형태) | 꺼 둠(CrazyGames 쪽 인앱 결제 범위 확인 필요) |
| `none` | 동작 | 없음 | 없음 |

SDK 태그(`https://sdk.crazygames.com/crazygames-sdk-v3.js`, 확인 필요)는 `--provider crazygames` 빌드에만 들어간다. SDK가 막히면(광고 차단·오프라인) '광고 없음'으로 게임은 그대로 돈다.

### 앱(Android) — 문서만, 코드 없음
Capacitor 로 감쌀 때 공급자 하나를 더 붙인다(`Providers()`에 `admob` 추가):
- 광고: `@capacitor-community/admob` — `AdMob.initialize()` → `prepareInterstitial/showInterstitial`, `prepareRewardVideoAd/showRewardVideoAd` + 보상 이벤트(`RewardAdPluginEvents.Rewarded`)에서만 true. 아동 대상 표시(`tagForChildDirectedTreatment`)는 G001에서 사용자 결정에 따름. 이름·옵션은 확인 필요
- 결제: Google Play Billing — Capacitor 플러그인(예: RevenueCat `@revenuecat/purchases-capacitor` 또는 `cordova-plugin-purchase`) 중 고르기. 꾸미기는 '비소모성 상품', 영수증 검증은 서버(지금 없음)에서 — 확인 필요
- 설치·계정(구글 플레이 개발자 $25, AdMob)은 사용자 확인 뒤

## 지키는 것
- 전면 광고: 판 3번에 최대 1번, 직전 전면 광고와 90초 이상, 보상형 직후 30초 안 금지, 보상형 제안(이어 하기 버튼 등)이 켜져 보이는 결과 화면에서는 금지 → 다음 판으로 넘김
- 광고 중 게임 소리 끔(게임이 만든 AudioContext suspend), 판 중에는 광고 없음(결과 화면이 뜬 뒤에만)
- 보상형 버튼은 `html.nm-ads`일 때만 보인다(광고가 없으면 숨김, 보상 없음)
- 꾸미기만(능력 차이 없음), 뽑기·랜덤 상자 없음, 가격을 원화로 표시, 현금화·양도 없음, 이 기기에만 저장
- 아이 게임(G021·G022)은 빌드 자체를 거절. G001은 보상형만(전면·구매 없음)

## 게임이 열어 줄 수 있는 연결점 `window.NHCGame` (선택)
게임 원본에 아래를 두면(오락실에서는 아무 일도 안 함) 출시 빌드가 결과 화면에 보상형 버튼을 자동으로 단다.
```
window.NHCGame = {
  canContinue() { return 지금 실패 판을 이어 갈 수 있나 },   // fail 결과 화면에서 '이어 하기'
  continueRun() { 실패 직전으로 되돌려 이어 가기 },
  roundCoins() { return 이번 판에 번 코인 },                  // 0보다 크면 '코인 ×2'
  addCoins(n) { 코인 n 더하기 },
};
```
게임별 훅 객체도 받는다: 원본에 `window.G###Hooks = window.G###Hooks || {}` 가 있고 `offerContinue(info) → Promise<bool>` 를 부르면(G025 방식), 빌드가 자동 감지해 공급자 보상형으로 연결한다.
`build_release.py`가 둘 다 못 찾으면 'hook needed'로 알려 준다.
