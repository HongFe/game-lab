/* G025 연봉 줄다리기 — 출시 빌드 꾸미기(모양만). 게임의 drawPerson(x, y, s, f, P, st2) 를 감싸 '나'(ME 목록)의 옷만 바꿔 그린다
   게임 원본은 바꾸지 않는다. drawPerson·ME·ctx 이름이 바뀌면 build_release.py 가 'hook needed' 로 알린다 */
(function () {
  "use strict";
  var R = window.NHCRelease; if (!R) return;
  var ITEMS = [
    { id: "hood-mint", name: "민트 후드", price: 1200, patch: { kind: "hood", top: "#4fc3a1", tie: null, vest: null } },
    { id: "suit-gold", name: "금색 넥타이 정장", price: 2500, patch: { kind: "suit", top: "#1f2a44", tie: "#e0b43a" } },
    { id: "glasses", name: "뿔테 안경", price: 1200, patch: { glasses: true } },
  ];
  var byId = {}; ITEMS.forEach(function (x) { byId[x.id] = x; });
  function me() { try { return ME; } catch (e) { return null; } }   // eslint-disable-line no-undef
  function patched(P) { var M = window.NHCMonetize, id = M && M.store && M.store.equipped(); return id && byId[id] ? Object.assign({}, P, byId[id].patch) : P; }
  var orig = typeof window.drawPerson === "function" ? window.drawPerson : null;
  function preview(cv, item) {
    var c = cv.getContext("2d"), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H);
    c.fillStyle = "#242a36"; c.fillRect(0, 0, W, H);
    var L = me(); if (!orig || !L) return;
    var P = L[0]; if (item && byId[item.id]) P = Object.assign({}, P, byId[item.id].patch);
    var old; try { old = ctx; ctx = c; c.save(); c.scale(W / 96, H / 96); orig(44, 40, 1.3, 1, P, { face: "smile", hx: 46, hy: 62 }); c.restore(); }   // eslint-disable-line no-undef
    catch (e) {} finally { if (old) ctx = old; }   // eslint-disable-line no-undef
  }
  R.game = { items: ITEMS, preview: preview };
  if (!orig) return;
  window.drawPerson = function (x, y, s, f, P, st2) {
    var L = me();
    if (L && P && L.indexOf(P) >= 0) P = patched(P);
    return orig.call(this, x, y, s, f, P, st2);
  };
})();
