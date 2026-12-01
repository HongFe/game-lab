/* G003 폭락 러너 — 출시 빌드 꾸미기(모양만). 게임의 drawPlayer(X, Y, s, tier) 를 감싸 머리 장식을 덧그린다
   게임 원본은 바꾸지 않는다. drawPlayer·ctx·fx·JUICE 이름이 바뀌면 build_release.py 가 'hook needed' 로 알린다 */
(function () {
  "use strict";
  var R = window.NHCRelease; if (!R) return;
  var ITEMS = [
    { id: "hat-gold", name: "황금 안전모", price: 1200 },
    { id: "band-red", name: "빨간 머리띠", price: 1200 },
    { id: "shades", name: "검은 선글라스", price: 2500 },
  ];
  // 머리 중심(0,0) 반지름 6.5, 오른쪽을 본다
  function acc(c, id) {
    c.save(); c.lineJoin = "round";
    if (id === "hat-gold") {
      var g = c.createLinearGradient(0, -14, 0, -3); g.addColorStop(0, "#fff1a8"); g.addColorStop(.45, "#ffcc33"); g.addColorStop(1, "#c98a12");
      c.fillStyle = g; c.strokeStyle = "#6b4a08"; c.lineWidth = 1.2;
      c.beginPath(); c.arc(0, -3.5, 7.2, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(1, -3.2, 10, 2.2, 0, 0, 7); c.fill(); c.stroke();
      c.fillStyle = "rgba(255,255,255,.7)"; c.beginPath(); c.ellipse(-2.5, -8, 2.2, 1.1, -.4, 0, 7); c.fill();
      c.strokeStyle = "#b07810"; c.beginPath(); c.moveTo(0, -10.6); c.lineTo(0, -4.5); c.stroke();
    } else if (id === "band-red") {
      c.fillStyle = "#e23b46"; c.strokeStyle = "#7a1219"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(-6.6, -4.2); c.quadraticCurveTo(0, -6.8, 6.6, -4.2); c.lineTo(6.4, -1.4); c.quadraticCurveTo(0, -4, -6.4, -1.4); c.closePath(); c.fill(); c.stroke();
      var w = (Date.now() / 120) % 6.283;
      c.beginPath(); c.moveTo(-6, -3.2); c.quadraticCurveTo(-11, -5 + Math.sin(w) * 1.5, -15, -2 + Math.sin(w) * 2); c.lineTo(-14, 0 + Math.sin(w) * 2); c.quadraticCurveTo(-10, -2, -6, -1.8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "rgba(255,255,255,.45)"; c.fillRect(-3, -5.4, 5, .9);
    } else if (id === "shades") {
      c.fillStyle = "#11141a"; c.strokeStyle = "#11141a"; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(-4, -2.4); c.lineTo(8.5, -2.4); c.stroke();
      c.beginPath(); c.ellipse(4.4, -.6, 3.6, 2.4, 0, 0, 7); c.fill();
      c.fillStyle = "rgba(160,200,255,.65)"; c.beginPath(); c.ellipse(3.4, -1.5, 1.3, .6, -.3, 0, 7); c.fill();
    }
    c.restore();
  }
  function preview(cv, item) {
    var c = cv.getContext("2d"), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H);
    var bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#1d2533"); bg.addColorStop(1, "#11151c"); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.save(); c.translate(W * .5, H * .6); c.scale(W / 30, W / 30);
    c.fillStyle = "#e8a33d"; c.strokeStyle = "#3b2414"; c.lineWidth = .5; c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.fill(); c.stroke();
    c.fillStyle = "#3b2414"; c.beginPath(); c.arc(3, -1, 1.1, 0, 7); c.fill();
    c.strokeStyle = "#3b2414"; c.lineWidth = .6; c.beginPath(); c.moveTo(1, -6); c.quadraticCurveTo(3, -10, 6, -10); c.stroke();
    c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.ellipse(-2, -3, 2, 1, -.4, 0, 7); c.fill();
    if (item) acc(c, item.id);
    c.restore();
  }
  R.game = { items: ITEMS, preview: preview };
  if (typeof window.drawPlayer !== "function") return;
  var orig = window.drawPlayer;
  window.drawPlayer = function (X, Y, s, tier) {
    orig.apply(this, arguments);
    var M = window.NHCMonetize, id = M && M.store && M.store.equipped();
    if (!id) return;
    try {
      var sq = (typeof JUICE !== "undefined" && JUICE && typeof fx !== "undefined") ? fx.squash || 0 : 0;   // eslint-disable-line no-undef
      var c = ctx; c.save(); c.translate(X, Y);                                                              // eslint-disable-line no-undef
      if (tier >= 4) { c.scale(s * (1 + sq * .6), s * (1 - sq)); c.translate(-4, -36); c.scale(1.7, 1.7); }
      else { var big = 1 + (tier || 0) * .07; c.scale(s * (1 + sq * .6) * big, s * (1 - sq) * big); c.translate(9, -20); }
      acc(c, id); c.restore();
    } catch (e) {}
  };
})();
