/* NHC game-lab 출시 빌드 연결부 v0.1 (2026-12-01) — tools/build_release.py 가 게임 스크립트 뒤에 넣는다
   - window.NHC_RELEASE(빌드 설정) + NHCRelease.game(게임별 꾸미기, _shared/monetize/games/G###.js) → NHCMonetize.init
   - 게임 신호(level_start / fail / level_clear) → 판 시작·끝 → 전면 광고 한도 판정
   - 게임의 RewardedAd(_shared/rewarded-ad.js)가 있으면 어댑터 "nhc" 로 연결(자체 시험 광고 대신 공급자 광고)
   - 게임이 window.NHCGame 규약(README)을 열어 두었으면 결과 화면에 '이어 하기'·'코인 ×2' 보상형 버튼
   - 결과·메뉴 화면 아래에 '꾸미기'·'만든 사람' 줄 */
(function () {
  "use strict";
  var C = window.NHC_RELEASE || {}, M = window.NHCMonetize, R = window.NHCRelease;
  if (!M || !M.ok || !R) return;   // 어댑터가 막혔으면 아무것도 하지 않는다(게임은 그대로)
  var G = R.game || {}, doc = document;

  M.init({
    game: C.game, provider: C.provider, version: C.version,
    interstitial: !!C.interstitial, rewarded: !!C.rewarded, store: !!C.store && !!(G.items && G.items.length),
    items: G.items || [], preview: G.preview, caps: C.caps || {}, mock: C.mock || {},
  }).then(function () { dock(); });

  // ── 보상형: 게임 안 RewardedAd → 공급자 광고 ──
  if (window.RewardedAd && window.RewardedAd.register) {
    window.RewardedAd.register("nhc", {
      available: function () { return M.rewardedAvailable(); },
      play: function (sec, coins, done) { M.showRewarded({ label: "보상: 이어 하기 +" + coins + "코인" }).then(function (ok) { done(ok, ok ? null : "skipped"); }); },
    });
  }

  // ── 게임별 훅 객체(예: window.G025Hooks.offerContinue(info) → Promise<bool>) → 보상형 '이어 하기' ──
  var HK = C.hooksObj && window[C.hooksObj];
  if (HK && C.rewarded) {
    HK.offerContinue = function () { return M.rewardedAvailable() ? M.showRewarded({ label: "보상: 이어 하기" }) : Promise.resolve(false); };
  }

  // ── 판 신호 ──
  function visible(sel) { var e = sel && doc.querySelector(sel); return !!(e && !e.disabled && e.getClientRects().length); }
  function offerVisible() { return (C.offerSel || []).some(visible) || !!doc.querySelector(".nm-offer:not([disabled])"); }
  function whenResult(fn) {   // 결과 화면이 뜬 뒤(최대 4초) 판정 — 그 화면에 보상형 제안이 있는지 봐야 한다
    var t0 = Date.now();
    (function tick() { if (!C.resultSel || visible(C.resultSel) || Date.now() - t0 > 4000) setTimeout(fn, 400); else setTimeout(tick, 150); })();
  }
  R.handle = function (msg) {
    var ev = msg.ev;
    if (ev === "level_start") M.roundStart(msg.data);
    else if (ev === "fail" || ev === "level_clear") whenResult(function () { offers(ev); M.roundEnd({ offerVisible: offerVisible() }); });
  };
  R.queue.splice(0).forEach(R.handle);

  // ── NHCGame 규약(선택): 이어 하기 · 코인 ×2 ──
  function offers(ev) {
    var NG = window.NHCGame, panel = C.panel && doc.querySelector(C.panel);
    if (!NG || !panel || !M.rewardedAvailable()) return;
    var btns = [];
    if (ev === "fail" && NG.canContinue && NG.canContinue()) btns.push(["이어 하기", function () { NG.continueRun(); }]);
    var rc = NG.roundCoins ? +NG.roundCoins() || 0 : 0;
    if (rc > 0 && NG.addCoins) btns.push(["코인 ×2 (+" + rc + ")", function () { NG.addCoins(rc); }]);
    btns.forEach(function (b) {
      var e = doc.createElement("button"); e.className = "ui-btn nm-offer"; e.textContent = b[0];
      e.onclick = function () { e.disabled = true; M.showRewarded({ label: "보상: " + b[0] }).then(function (ok) { if (ok) { b[1](); e.remove(); } else e.disabled = false; }); };
      panel.insertBefore(e, panel.querySelector(".nm-dock"));
    });
  }

  // ── 결과·메뉴 화면 아래 줄: 꾸미기 · 만든 사람 ──
  function dock() {
    var panel = C.panel && doc.querySelector(C.panel); if (!panel) return;
    function ensure() {
      if (panel.querySelector(".nm-dock")) return;
      var d = doc.createElement("div"); d.className = "nm-dock";
      var ic = function (n) { return doc.getElementById("i-" + n) ? '<svg class="ui-icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>' : ""; };
      if (M.state().store) d.innerHTML += '<button class="nm-btn" data-nm="store">' + ic("sparkles") + "꾸미기</button>";
      d.innerHTML += '<button class="nm-btn" data-nm="info" aria-label="만든 사람">' + ic("info") + "만든 사람</button>";
      panel.appendChild(d);
      var s = d.querySelector('[data-nm="store"]'); if (s) s.onclick = function () { M.store.open(); };
      d.querySelector('[data-nm="info"]').onclick = function () { M.openInfo(); };
    }
    ensure();
    new MutationObserver(ensure).observe(panel, { childList: true });
  }
})();
