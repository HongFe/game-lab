/* NHC game-lab 수익화 어댑터 v0.1 (2026-12-01) — 출시 빌드 전용. 오락실 게임(G###/game)에는 넣지 않는다
   효과음 없음(광고 중에는 게임 소리를 끈다). 그림은 CSS 도형. 외부 파일 없음
   - 공급자(provider): "mock"(기본, 가짜 광고·가짜 결제 시트 — 실제 광고·결제 없음) / "crazygames"(SDK v3, 출시 빌드에서 SDK 태그가 있을 때만) / "none"
   - 광고가 막히거나 SDK가 없으면 조용히 '광고 없음' 상태 → 게임은 그대로 진행, 보상형 버튼은 숨김, 보상 없음
   - 보상은 공급자의 '끝까지 봄' 콜백에서만. 닫기·실패·창 전환이면 false
   - 전면 광고 한도: 판 3번에 최대 1번, 직전 전면 광고와 90초 이상, 보상형 직후 30초 안·보상형 제안이 화면에 있을 때는 띄우지 않음
   - 상점: 꾸미기(모양)만, 뽑기 없음, 가격 표시, 현금화·양도 없음. 산 것은 이 브라우저(localStorage)에만
   쓰는 법: NHCMonetize.init(cfg) → Promise<{ads, rewarded, store}> (거절하지 않음)
     showInterstitial() → Promise<bool>, showRewarded({label}) → Promise<bool>, rewardedAvailable() → bool
     roundStart(info) / roundEnd(info) → 한도 판정 후 전면 광고
     store.list() / store.buy(id) → Promise<bool> / store.owned() / store.equip(id|null) / store.equipped() / store.open()
   핵심 계산(Core: 한도·장부)은 DOM 없이 node 에서 돈다: _shared/monetize/test/core.test.js */
(function (root) {
  "use strict";

  // ───────── Core (DOM 없음) ─────────
  var DEF_CAPS = { roundsBetween: 3, minGapMs: 90000, afterRewardedMs: 30000 };
  function memStore() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); } }; }
  function readJSON(st, k, d) { try { var v = JSON.parse(st.getItem(k) || "null"); return v && typeof v === "object" ? v : d; } catch (e) { return d; } }
  function writeJSON(st, k, v) { try { st.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // 전면 광고 한도. storage 는 sessionStorage(새로고침해도 한도 유지, 탭을 닫으면 초기화)
  function createCaps(opt, storage, key) {
    var c = {}, k; for (k in DEF_CAPS) c[k] = opt && opt[k] != null ? opt[k] : DEF_CAPS[k];
    storage = storage || memStore(); key = key || "nm_caps";
    function get() { var s = readJSON(storage, key, null); return s && typeof s.rounds === "number" ? s : { rounds: 0, lastInter: 0, lastRew: 0 }; }
    function set(s) { writeJSON(storage, key, s); }
    return {
      caps: c,
      state: get,
      // 판이 끝날 때 1번 부른다. ctx = {enabled, busy, offerVisible}. 반환 {show, reason}
      roundEnd: function (now, ctx) {
        ctx = ctx || {}; var s = get(); s.rounds++; set(s);
        if (ctx.enabled === false) return { show: false, reason: "disabled" };
        if (ctx.busy) return { show: false, reason: "busy" };
        if (ctx.offerVisible) return { show: false, reason: "rewarded_offer" };
        if (s.lastRew && now - s.lastRew < c.afterRewardedMs) return { show: false, reason: "after_rewarded" };
        if (s.rounds < c.roundsBetween) return { show: false, reason: "rounds" };
        if (s.lastInter && now - s.lastInter < c.minGapMs) return { show: false, reason: "gap" };
        return { show: true, reason: "ok" };
      },
      interShown: function (now) { var s = get(); s.rounds = 0; s.lastInter = now; set(s); },
      rewardedShown: function (now) { var s = get(); s.lastRew = now; set(s); },
    };
  }

  // 꾸미기 장부. items = [{id, name, price(원), slot?}] — 모양만, 같은 slot 은 하나만 착용
  function createLedger(items, storage, key) {
    storage = storage || memStore(); key = key || "nm_store";
    var byId = {}; (items || []).forEach(function (it) { byId[it.id] = it; });
    function get() {
      var s = readJSON(storage, key, null) || {}, owned = (s.owned || []).filter(function (id) { return byId[id]; }), eq = {};
      Object.keys(s.eq || {}).forEach(function (sl) { var id = s.eq[sl]; if (byId[id] && owned.indexOf(id) >= 0 && (byId[id].slot || "look") === sl) eq[sl] = id; });
      return { owned: owned, eq: eq, receipts: Array.isArray(s.receipts) ? s.receipts.slice(-50) : [] };
    }
    function set(s) { writeJSON(storage, key, s); }
    return {
      items: function () { return (items || []).slice(); },
      owned: function () { return get().owned; },
      isOwned: function (id) { return get().owned.indexOf(id) >= 0; },
      equipped: function (slot) { var e = get().eq; return slot ? e[slot] || null : e; },
      grant: function (id, receipt) {   // 결제 성공 뒤에만 부른다
        if (!byId[id]) return false; var s = get();
        if (s.owned.indexOf(id) < 0) s.owned.push(id);
        s.eq[byId[id].slot || "look"] = id;
        if (receipt) s.receipts.push(receipt);
        set(s); return true;
      },
      equip: function (id, slot) {   // id=null 이면 그 slot 벗기
        var s = get();
        if (id == null) { delete s.eq[slot || "look"]; set(s); return true; }
        if (!byId[id] || s.owned.indexOf(id) < 0) return false;
        s.eq[byId[id].slot || "look"] = id; set(s); return true;
      },
    };
  }
  function won(n) { return "₩" + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  var Core = { createCaps: createCaps, createLedger: createLedger, won: won, DEF_CAPS: DEF_CAPS };
  if (typeof module !== "undefined" && module.exports) { module.exports = Core; return; }

  // ───────── 브라우저 ─────────
  var doc = root.document, now = function () { return Date.now(); };
  function sstore() { try { var t = "__nm"; root.sessionStorage.setItem(t, "1"); root.sessionStorage.removeItem(t); return root.sessionStorage; } catch (e) { return memStore(); } }
  function lstore() { try { var t = "__nm"; root.localStorage.setItem(t, "1"); root.localStorage.removeItem(t); return root.localStorage; } catch (e) { return memStore(); } }

  // 광고 중 게임 소리 끄기: 게임이 만드는 AudioContext 를 기억해 두었다가 suspend/resume (head 맨 앞에서 실행되어야 함)
  var audios = [];
  (function () {
    var A = root.AudioContext || root.webkitAudioContext; if (!A) return;
    function W(o) { var c = o === undefined ? new A() : new A(o); audios.push(c); return c; }
    W.prototype = A.prototype;
    try { root.AudioContext = W; if (root.webkitAudioContext) root.webkitAudioContext = W; } catch (e) {}
  })();
  var muted = [];
  function mute(on) {
    if (on) { muted = audios.filter(function (c) { return c.state === "running"; }); muted.forEach(function (c) { try { c.suspend(); } catch (e) {} }); }
    else { muted.forEach(function (c) { try { c.resume(); } catch (e) {} }); muted = []; }
  }

  // ── 화면 부품 (ui-kit 변수가 있으면 따르고, 없으면 기본값) ──
  var CSS = [
    ".nm-layer{position:fixed;inset:0;z-index:2147483000;font:400 16px/1.5 var(--ui-font,-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif);color:var(--ui-text,#f2f4f8);-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:manipulation;word-break:keep-all}",
    ".nm-layer *{box-sizing:border-box}",
    ".nm-layer canvas{position:static!important;inset:auto!important;transform:none!important;display:block!important;max-width:none!important;touch-action:auto}",
    ".nm-ad{background:#0b0d12;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;padding-top:max(56px,env(safe-area-inset-top));padding-bottom:max(24px,env(safe-area-inset-bottom));animation:nm-in 200ms cubic-bezier(0,0,.2,1)}",
    "@keyframes nm-in{from{opacity:0}}@keyframes nm-up{from{transform:translateY(100%)}}",
    ".nm-top{position:absolute;left:16px;right:16px;top:max(16px,env(safe-area-inset-top));display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;color:#9aa3b2}",
    ".nm-tag{display:inline-flex;align-items:center;height:24px;padding:0 10px;border-radius:999px;background:#2a2f3a;color:#f2f4f8;font-weight:700;font-size:12px;letter-spacing:.02em}",
    ".nm-tag.test{background:#ffc83d;color:#1a1406}",
    ".nm-box{width:min(300px,100%);aspect-ratio:9/14;max-height:52vh;border-radius:20px;background:radial-gradient(120% 80% at 30% 20%,#3a4152 0,#1d222c 60%),#1d222c;box-shadow:inset 0 0 0 1px rgba(255,255,255,.06),0 12px 32px rgba(0,0,0,.45);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#cfd5df;text-align:center;padding:20px}",
    ".nm-box b{font-size:28px;letter-spacing:.12em;color:#f2f4f8}.nm-box span{font-size:14px;color:#9aa3b2}",
    ".nm-ring{position:relative;width:56px;height:56px}.nm-ring svg{width:56px;height:56px;transform:rotate(-90deg)}.nm-ring circle{fill:none;stroke-width:5}.nm-ring b{position:absolute;inset:0;display:grid;place-items:center;font-weight:700;font-size:18px;font-variant-numeric:tabular-nums}",
    ".nm-msg{min-height:24px;color:#9aa3b2;font-size:14px;text-align:center}",
    ".nm-btn{appearance:none;border:0;margin:0;min-height:48px;min-width:160px;padding:0 24px;border-radius:12px;font:700 16px/1 inherit;font-family:inherit;background:#2a2f3a;color:#f2f4f8;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;transition:transform 90ms,opacity 150ms}",
    ".nm-btn:active{transform:scale(.96)}.nm-btn:disabled{opacity:.4;pointer-events:none}",
    ".nm-btn.pri{background:var(--ui-accent,#ffc83d);color:var(--ui-on-accent,#1a1406);box-shadow:0 4px 14px rgba(0,0,0,.3)}",
    ".nm-btn.ghost{background:transparent;color:#9aa3b2;min-width:0}",
    ".nm-scrim{background:rgba(5,7,10,.62);animation:nm-in 180ms ease-out;display:flex;align-items:flex-end;justify-content:center}",
    ".nm-sheet{width:100%;max-width:420px;max-height:86vh;overflow:auto;background:var(--ui-surface,#1a1f29);border-radius:20px 20px 0 0;padding:20px 20px max(20px,env(safe-area-inset-bottom));box-shadow:0 -8px 32px rgba(0,0,0,.4);animation:nm-up 225ms cubic-bezier(0,0,.2,1);display:flex;flex-direction:column;gap:12px}",
    ".nm-head{display:flex;align-items:center;gap:8px}.nm-head h2{margin:0;font-size:20px;line-height:1.3;flex:1}",
    ".nm-x{appearance:none;border:0;background:var(--ui-surface2,#242a36);color:inherit;width:40px;height:40px;border-radius:12px;font:700 18px/1 inherit;cursor:pointer;display:grid;place-items:center}",
    ".nm-cap{margin:0;font-size:12px;color:var(--ui-muted,#9aa3b2)}",
    ".nm-list{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}",
    ".nm-item{appearance:none;border:0;margin:0;width:100%;min-height:64px;display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:12px;background:var(--ui-surface2,#242a36);color:inherit;font:inherit;text-align:left;cursor:pointer}",
    ".nm-item.on{box-shadow:inset 0 0 0 2px var(--ui-accent,#ffc83d)}",
    ".nm-item canvas{width:48px!important;height:48px!important;border-radius:10px;background:#11151c;flex:none}",
    ".nm-item .nm-n{flex:1;font-weight:700;font-size:16px;line-height:1.3}",
    ".nm-val{font-weight:700;font-size:14px;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--ui-muted,#9aa3b2)}.nm-val.price{color:var(--ui-text,#f2f4f8)}.nm-val.on{color:var(--ui-accent,#ffc83d)}",
    ".nm-pay{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}",
    ".nm-pay canvas{width:96px!important;height:96px!important;border-radius:16px;background:#11151c}",
    ".nm-price{font-size:30px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.1}",
    ".nm-row{display:flex;gap:8px;width:100%}.nm-row .nm-btn{flex:1;min-width:0}",
    ".nm-info p{margin:0;font-size:14px;line-height:1.6}.nm-info dl{margin:0;display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:14px}.nm-info dt{color:var(--ui-muted,#9aa3b2)}.nm-info dd{margin:0}",
    ".nm-dock{display:flex;justify-content:center;gap:8px;margin-top:4px}",
    ".nm-dock .nm-btn{min-width:0;min-height:40px;padding:0 14px;font-size:14px;background:transparent;color:var(--ui-muted,#9aa3b2);box-shadow:inset 0 0 0 1px var(--ui-line,rgba(255,255,255,.1))}",
    ".nm-dock svg{width:16px;height:16px}",
  ].join("");
  function css() { if (doc.getElementById("nm-css")) return; var s = doc.createElement("style"); s.id = "nm-css"; s.textContent = CSS; (doc.head || doc.documentElement).appendChild(s); }
  function el(tag, cls, html) { var e = doc.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function icon(n) { return doc.getElementById("i-" + n) ? '<svg class="ui-icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>' : ""; }

  // 가짜 광고 화면. kind = "inter" | "rewarded". done(ok)
  function mockAd(kind, opt, done) {
    css();
    var sec = kind === "inter" ? opt.interSec : opt.rewardSec, C = 2 * Math.PI * 24;
    var root2 = el("div", "nm-layer nm-ad");
    root2.setAttribute("role", "dialog"); root2.setAttribute("aria-label", "광고 시험"); root2.dataset.kind = kind;
    root2.innerHTML = '<div class="nm-top"><span class="nm-tag test">광고 · 시험</span><span>' + (kind === "inter" ? "판 사이 광고" : esc(opt.label || "보상형 광고")) + '</span></div>' +
      '<div class="nm-box"><b>AD</b><span>실제 광고 자리<br>(시험 화면 · 수익 없음)</span></div>' +
      '<div class="nm-ring"><svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="24" stroke="#2a2f3a"/><circle class="nm-arc" cx="28" cy="28" r="24" stroke="#ffc83d" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="' + C + '"/></svg><b>' + sec + '</b></div>' +
      '<div class="nm-msg">' + (kind === "inter" ? "잠시 뒤 닫을 수 있어요" : "끝까지 보면 보상") + '</div>' +
      '<button class="nm-btn" data-nm="close">' + (kind === "inter" ? "닫기" : "그만 보기") + '</button>';
    doc.body.appendChild(root2);
    var arc = root2.querySelector(".nm-arc"), num = root2.querySelector(".nm-ring b"), btn = root2.querySelector("button"), msg = root2.querySelector(".nm-msg");
    if (kind === "inter") btn.disabled = true;
    var t0 = Date.now(), p0 = root.performance ? performance.now() : t0, need = sec * 1000, ready = false, over = false, iv;
    function el2() { var a = Date.now() - t0, b = root.performance ? performance.now() - p0 : a; return Math.min(a, b); }
    function end(ok) {
      if (over) return; over = true; clearInterval(iv); doc.removeEventListener("visibilitychange", vis);
      root2.remove(); done(ok);
    }
    function vis() { if (doc.visibilityState === "hidden" && !ready && kind === "rewarded") end(false); }
    doc.addEventListener("visibilitychange", vis);
    iv = setInterval(function () {
      var e = el2(), left = Math.max(0, Math.ceil((need - e) / 1000));
      num.textContent = left; arc.setAttribute("stroke-dashoffset", String(C * (1 - Math.min(1, e / need))));
      if (e >= need && !ready) {
        ready = true; clearInterval(iv); num.textContent = "0";
        btn.disabled = false;
        if (kind === "rewarded") { btn.className = "nm-btn pri"; btn.textContent = "보상 받기"; msg.textContent = "다 봤어요"; }
        else msg.textContent = "";
      }
    }, 100);
    btn.onclick = function () {
      if (kind === "inter") { if (ready) end(true); return; }
      end(ready && el2() >= need);   // 끝나기 전에 닫으면 보상 없음
    };
  }

  function sheet(build) {   // 아래에서 올라오는 시트. build(sheetEl, close)
    css();
    var scrim = el("div", "nm-layer nm-scrim"), sh = el("div", "nm-sheet");
    sh.setAttribute("role", "dialog"); scrim.appendChild(sh); doc.body.appendChild(scrim);
    var closed = false, onClose = null;
    function close(v) { if (closed) return; closed = true; scrim.remove(); if (onClose) onClose(v); }
    scrim.addEventListener("click", function (e) { if (e.target === scrim) close(false); });
    build(sh, close, function (f) { onClose = f; });
    return close;
  }
  function headHtml(title) { return '<div class="nm-head"><h2>' + esc(title) + '</h2><button class="nm-x" data-nm="x" aria-label="닫기">' + (icon("x") || "×") + "</button></div>"; }

  function mockPurchase(item, preview, done) {
    sheet(function (sh, close, onClose) {
      sh.setAttribute("aria-label", "구매 확인");
      sh.innerHTML = headHtml("구매 확인") +
        '<div class="nm-pay"><span class="nm-tag test">시험(실제 결제 없음)</span><canvas width="192" height="192"></canvas><b style="font-size:18px">' + esc(item.name) + '</b>' +
        '<div class="nm-price">' + won(item.price) + '</div><p class="nm-cap">모양만 바뀌어요 · 능력 차이 없음 · 이 기기에만 저장</p></div>' +
        '<div class="nm-row"><button class="nm-btn" data-nm="no">취소</button><button class="nm-btn pri" data-nm="yes">시험 구매</button></div>';
      preview(sh.querySelector("canvas"), item);
      sh.querySelector('[data-nm="x"]').onclick = function () { close(false); };
      sh.querySelector('[data-nm="no"]').onclick = function () { close(false); };
      sh.querySelector('[data-nm="yes"]').onclick = function () { close(true); };
      onClose(function (v) { done(!!v); });
    });
  }

  // ── 공급자 ──
  function Providers(cfg) {
    return {
      mock: {
        init: function () { return Promise.resolve({ ads: true, store: true }); },
        interstitial: function () { return new Promise(function (r) { mockAd("inter", cfg.mock, r); }); },
        rewarded: function (o) { return new Promise(function (r) { mockAd("rewarded", Object.assign({}, cfg.mock, o), r); }); },
        purchase: function (item, preview) { return new Promise(function (r) { mockPurchase(item, preview, r); }); },
      },
      // CrazyGames HTML5 SDK v3 — 출시 빌드가 SDK <script> 를 넣었을 때만. 함수 이름은 2026-11 기준 알려진 형태(확인 필요)
      crazygames: {
        sdk: function () { return root.CrazyGames && root.CrazyGames.SDK; },
        init: function () {
          var S = this.sdk(); if (!S) return Promise.reject(new Error("sdk_missing"));
          return Promise.resolve(S.init ? S.init() : null).then(function () {          // SDK.init() — 확인 필요
            var env = S.environment;                                                     // "local" | "crazygames" | "disabled" — 확인 필요
            if (env === "disabled") throw new Error("sdk_disabled");
            var ab = S.ad && S.ad.hasAdblock ? Promise.resolve(S.ad.hasAdblock()).catch(function () { return false; }) : Promise.resolve(false);   // 확인 필요
            return ab.then(function (blocked) { return { ads: !blocked && !!(S.ad && S.ad.requestAd), store: false }; });   // 인앱 결제: CrazyGames 쪽 지원 범위 확인 필요 → 꺼 둠
          });
        },
        ad: function (type) {
          var S = this.sdk();
          return new Promise(function (res) {
            var fin = false, end = function (ok) { if (!fin) { fin = true; res(ok); } };
            try { S.ad.requestAd(type, { adStarted: function () { mute(true); }, adFinished: function () { end(true); }, adError: function () { end(false); } }); }   // "midgame" | "rewarded" — 확인 필요
            catch (e) { end(false); }
          });
        },
        interstitial: function () { return this.ad("midgame"); },
        rewarded: function () { return this.ad("rewarded"); },
        purchase: function () { return Promise.resolve(false); },
        gameplay: function (on) { var S = this.sdk(); try { if (S && S.game) on ? S.game.gameplayStart() : S.game.gameplayStop(); } catch (e) {} },   // 확인 필요
      },
      none: {
        init: function () { return Promise.resolve({ ads: false, store: false }); },
        interstitial: function () { return Promise.resolve(false); }, rewarded: function () { return Promise.resolve(false); }, purchase: function () { return Promise.resolve(false); },
      },
    };
  }

  // ───────── 공개 API ─────────
  var M = {
    ok: true, Core: Core,
    _cfg: null, _p: null, _caps: null, _ledger: null, _busy: false, _ready: null,
    _st: { provider: "none", ads: false, rewarded: false, store: false, interShown: 0, rewardedShown: 0, rewardedGranted: 0, rounds: 0, lastSkip: "" },
    _ls: {},
    on: function (ev, fn) { (this._ls[ev] = this._ls[ev] || []).push(fn); },
    _emit: function (ev, d) { (this._ls[ev] || []).forEach(function (f) { try { f(d); } catch (e) {} }); },
    state: function () { return Object.assign({}, this._st, { busy: this._busy, caps: this._caps ? this._caps.state() : null }); },

    init: function (cfg) {
      if (this._ready) return this._ready;
      try { css(); } catch (e) {}
      cfg = this._cfg = Object.assign({ game: "G000", provider: "mock", interstitial: true, rewarded: true, store: true, items: [], caps: {}, mock: {} }, cfg || {});
      cfg.mock = Object.assign({ interSec: 5, rewardSec: 10 }, cfg.mock);
      this._caps = createCaps(cfg.caps, sstore(), "nm_caps_" + cfg.game);
      this._ledger = createLedger(cfg.items, lstore(), "nm_store_" + cfg.game);
      var P = Providers(cfg), p = this._p = P[cfg.provider] || P.none, self = this;
      this._st.provider = cfg.provider;
      var to = new Promise(function (r) { setTimeout(function () { r({ ads: false, store: false, timeout: true }); }, 6000); });
      this._ready = Promise.race([Promise.resolve().then(function () { return p.init(); }), to])
        .catch(function () { return { ads: false, store: false }; })
        .then(function (r) {
          if (r.timeout || (!r.ads && !r.store)) { self._p = P.none; self._st.provider = r.timeout ? "none(timeout)" : cfg.provider === "mock" ? "mock" : "none"; }
          self._st.ads = !!r.ads && (cfg.interstitial || cfg.rewarded);
          self._st.rewarded = !!r.ads && !!cfg.rewarded;
          self._st.store = !!r.store && !!cfg.store && cfg.items.length > 0;
          try { doc.documentElement.classList.toggle("nm-ads", self._st.rewarded); } catch (e) {}   // 보상형 버튼은 이 class 가 있을 때만 보인다(빌드가 넣는 기본 CSS)
          self._emit("ready", self.state());
          return { ads: self._st.ads, rewarded: self._st.rewarded, store: self._st.store };
        });
      return this._ready;
    },

    rewardedAvailable: function () { return this._st.rewarded && !this._busy; },

    showInterstitial: function () {
      var self = this;
      if (!this._cfg || !this._cfg.interstitial || !this._st.ads || this._busy) return Promise.resolve(false);
      this._busy = true; mute(true); this._emit("adstart", "inter");
      return Promise.resolve().then(function () { return self._p.interstitial(); }).catch(function () { return false; }).then(function (ok) {
        self._busy = false; mute(false); self._emit("adend", "inter");
        if (ok) { self._st.interShown++; self._caps.interShown(now()); }
        return !!ok;
      });
    },

    showRewarded: function (opt) {
      var self = this;
      if (!this.rewardedAvailable()) return Promise.resolve(false);
      this._busy = true; mute(true); this._emit("adstart", "rewarded");
      return Promise.resolve().then(function () { return self._p.rewarded(opt || {}); }).catch(function () { return false; }).then(function (ok) {
        self._busy = false; mute(false); self._emit("adend", "rewarded");
        self._st.rewardedShown++; self._caps.rewardedShown(now());
        if (ok) self._st.rewardedGranted++;
        return ok === true;   // 끝까지 본 경우만
      });
    },

    roundStart: function () { if (this._p && this._p.gameplay) this._p.gameplay(true); },
    // ctx.offerVisible: 지금 화면에 보상형 제안(이어 하기 등)이 떠 있는가
    roundEnd: function (ctx) {
      if (!this._caps) return Promise.resolve(false);
      if (this._p && this._p.gameplay) this._p.gameplay(false);
      this._st.rounds++;
      var d = this._caps.roundEnd(now(), { enabled: !!(this._cfg.interstitial && this._st.ads), busy: this._busy, offerVisible: !!(ctx && ctx.offerVisible) });
      this._st.lastSkip = d.show ? "" : d.reason;
      return d.show ? this.showInterstitial() : Promise.resolve(false);
    },

    preview: function (cv, item) { var f = this._cfg && this._cfg.preview; if (f) try { f(cv, item); } catch (e) {} },

    openInfo: function () {
      var c = this._cfg || {};
      sheet(function (sh, close) {
        sh.setAttribute("aria-label", "만든 사람");
        sh.innerHTML = headHtml("만든 사람") + '<div class="nm-info"><dl>' +
          "<dt>만든 곳</dt><dd>NHC game-lab</dd><dt>기획·재미 판정</dt><dd>사람</dd><dt>코드·글</dt><dd>AI(Claude) 보조</dd><dt>그림</dt><dd>코드로 그림</dd><dt>소리</dt><dd>실시간 합성</dd>" +
          "</dl></div>" + (c.version ? '<p class="nm-cap">' + esc(c.version) + "</p>" : "");
        sh.querySelector('[data-nm="x"]').onclick = function () { close(); };
      });
    },
  };

  M.store = {
    list: function () {
      var L = M._ledger; if (!L) return [];
      var eq = L.equipped(), own = L.owned();
      return L.items().map(function (it) { var sl = it.slot || "look"; return { id: it.id, name: it.name, price: it.price, priceLabel: won(it.price), slot: sl, owned: own.indexOf(it.id) >= 0, equipped: eq[sl] === it.id }; });
    },
    owned: function () { return M._ledger ? M._ledger.owned() : []; },
    equipped: function (slot) { return M._ledger ? M._ledger.equipped(slot || "look") : null; },
    equip: function (id, slot) { if (!M._ledger) return false; var ok = M._ledger.equip(id, slot); if (ok) M._emit("equip", M.store.equipped(slot)); return ok; },
    buy: function (id) {
      if (!M._st.store || !M._ledger) return Promise.resolve(false);
      var item = M._ledger.items().filter(function (x) { return x.id === id; })[0];
      if (!item) return Promise.resolve(false);
      if (M._ledger.isOwned(id)) { M.store.equip(id); return Promise.resolve(true); }
      return Promise.resolve().then(function () { return M._p.purchase(item, function (cv, it) { M.preview(cv, it); }); }).catch(function () { return false; }).then(function (ok) {
        if (ok !== true) return false;
        M._ledger.grant(id, { id: id, price: item.price, provider: M._st.provider, at: Date.now() });
        M._emit("equip", M.store.equipped(item.slot)); M._emit("bought", id);
        return true;
      });
    },
    open: function () {
      if (!M._st.store) return;
      sheet(function (sh, close) {
        sh.setAttribute("aria-label", "꾸미기");
        function render() {
          var items = M.store.list(), anyOn = items.some(function (x) { return x.equipped; });
          sh.innerHTML = headHtml("꾸미기") + '<p class="nm-cap"><span class="nm-tag test">시험 상점</span> 실제 결제 없음 · 모양만 바뀌어요</p><ul class="nm-list">' +
            '<li><button class="nm-item' + (anyOn ? "" : " on") + '" data-id=""><canvas width="96" height="96"></canvas><span class="nm-n">기본</span><span class="nm-val' + (anyOn ? "" : " on") + '">' + (anyOn ? "" : "착용 중") + "</span></button></li>" +
            items.map(function (x) {
              return '<li><button class="nm-item' + (x.equipped ? " on" : "") + '" data-id="' + esc(x.id) + '"><canvas width="96" height="96"></canvas><span class="nm-n">' + esc(x.name) + '</span><span class="nm-val' + (x.equipped ? " on" : x.owned ? "" : " price") + '">' + (x.equipped ? "착용 중" : x.owned ? "보유" : x.priceLabel) + "</span></button></li>";
            }).join("") + "</ul>";
          var all = [{ id: "" }].concat(items);
          [].forEach.call(sh.querySelectorAll(".nm-item"), function (b, i) {
            M.preview(b.querySelector("canvas"), all[i].id ? all[i] : null);
            b.onclick = function () {
              var id = b.dataset.id;
              if (!id) { M.store.equip(null); render(); return; }
              var x = items.filter(function (y) { return y.id === id; })[0];
              if (x.owned) { M.store.equip(id); render(); return; }
              M.store.buy(id).then(function (ok) { render(); if (ok && root.UI && root.UI.toast) root.UI.toast(x.name + " 착용", 1600); });
            };
          });
          sh.querySelector('[data-nm="x"]').onclick = function () { close(); };
        }
        render();
      });
    },
  };

  // ── 게임 신호 받기 (출시 빌드에서 게임의 오락실 신호 postMessage 가 여기로 바뀐다) ──
  var R = root.NHCRelease = root.NHCRelease || {};
  R.queue = R.queue || [];
  R.signal = function (msg) { if (!msg || msg.type !== "nhc-game") return; if (R.handle) R.handle(msg); else R.queue.push(msg); };

  root.NHCMonetize = M;
})(typeof window !== "undefined" ? window : this);
