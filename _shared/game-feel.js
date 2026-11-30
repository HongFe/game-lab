/* NHC game-lab 손맛(game-feel) v1 (2026-11-27) — 가볍게 치고 받는 느낌. 과한 연출 금지
   원칙: 흔들림 ≤0.2초·≤6px, 번쩍임은 대상 요소만 0.1초(풀스크린 금지), 파티클 없음(코인 최대 6개)
   transform 을 덮어쓰지 않도록 개별 속성(translate·scale)과 Web Animations 로만 움직인다 → 게임 CSS와 충돌 없음
   prefers-reduced-motion 이면 흔들림·날아가기는 끄고 팝업은 짧은 페이드만

   쓰는 법 (대상은 요소 또는 화면 좌표 {x,y}. 캔버스 좌표는 GameFeel.at(canvas, x, y) 로 바꾼다)
     GameFeel.shake()                    충돌·실패·중요 이벤트 (기본 0.15초 4px). shake({px:3}) 더 약하게
     GameFeel.flash(el)                  성공·점수 대상 0.1초 흰 번쩍임 (brightness 2)
     GameFeel.scorePop(target, "+10")    위로 뜨며 사라지는 숫자 (0.5초). 옵션 {color, size}
     GameFeel.coinFly(from, to, {n:3})   코인이 호를 그리며 HUD로 → Promise (도착하면 to 가 톡 튐)
     GameFeel.stars(el)                  el 안의 채워진 별(.ui-stars 또는 ★ 글자)을 0.3초 간격으로 하나씩 채움
     GameFeel.bump(el)                   HUD 숫자 톡 (scale 1→1.15→1)
     GameFeel.setRoot(el)                흔들 대상 (기본: [data-feel-root] → 첫 canvas 의 부모 → body 첫 요소)
   버튼: 모든 <button>·.ui-btn 에 hover scale(1.05)·누름 scale(.96). 위 1px 하이라이트는 .ui-btn(ghost 제외)과 .gf-hl. 빼려면 data-feel="off" */
(function () {
  if (window.GameFeel) return;
  var RM = false;
  try { RM = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  var root = null, layer = null, live = 0;

  var CSS =   /* 전부 :where() 안 → 명시도 0. 게임이 자기 버튼 스타일을 정하면 게임 쪽이 이긴다 */
    "@media (hover:hover){:where(button:not([data-feel=off]):not(:disabled),.ui-btn:not([data-feel=off])):hover{scale:1.05}}" +
    ":where(button:not([data-feel=off]),.ui-btn:not([data-feel=off])){transition:scale .1s ease-out,filter .1s ease-out}" +
    ":where(button:not(.ui-btn):not(.ui-item):not([data-feel=off]):not(:disabled)):active{scale:.96;transition-duration:.08s}" +
    ":where(.ui-btn,button.ui-item):active{scale:1}" +   /* 키트가 이미 transform 으로 누름 처리 → 겹치지 않게 */
    ":where(.ui-btn:not(.ghost):not([data-feel=off]),.gf-hl){box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}" +
    ".ui-btn.primary:not([data-feel=off]){box-shadow:inset 0 1px 0 rgba(255,255,255,.28),var(--ui-shadow1,0 2px 6px rgba(0,0,0,.25))}" +
    ".gf-layer{position:fixed;inset:0;pointer-events:none;z-index:2147483000;overflow:hidden}" +
    ".gf-pop{position:absolute;left:0;top:0;font:800 18px/1 var(--ui-font,system-ui,-apple-system,'Apple SD Gothic Neo',sans-serif);" +
    "font-variant-numeric:tabular-nums;color:#fff;white-space:nowrap;text-shadow:0 1px 0 rgba(0,0,0,.45),0 0 6px rgba(0,0,0,.35);will-change:transform,opacity}" +
    ".gf-coin{position:absolute;left:0;top:0;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;" +
    "background:radial-gradient(circle at 35% 30%,#fff6c8 0 18%,#ffd34d 19% 62%,#d99a12 63%);box-shadow:inset 0 0 0 1.5px #b9790c,0 1px 2px rgba(0,0,0,.35);will-change:transform}" +
    ".gf-star-wait{opacity:.22;filter:grayscale(1)}";

  function ready(fn) { if (document.body) fn(); else document.addEventListener("DOMContentLoaded", fn); }
  ready(function () {
    var st = document.createElement("style"); st.id = "nhc-game-feel"; st.textContent = CSS;
    (document.head || document.body).appendChild(st);
  });

  function getLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement("div"); layer.className = "gf-layer"; layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer); return layer;
  }
  function pt(t) {   // 요소 → 가운데 좌표, {x,y} → 그대로
    if (!t) return { x: innerWidth / 2, y: innerHeight / 2 };
    if (typeof t.getBoundingClientRect === "function") { var r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    return { x: +t.x || 0, y: +t.y || 0 };
  }
  function anim(el, kf, opt) { try { return el.animate(kf, opt); } catch (e) { return null; } }
  function getRoot() {
    if (root && root.isConnected) return root;
    var r = document.querySelector("[data-feel-root]");
    if (!r) { var c = document.querySelector("canvas"); r = c ? c.parentElement : null; }
    if (!r || r === document.body || r === document.documentElement) r = document.body.firstElementChild;
    return r || document.body;
  }

  var shakeAnim = null;
  function shake(o) {
    if (RM) return;
    o = o || {};
    var px = Math.max(1, Math.min(6, o.px || 4)), ms = Math.max(60, Math.min(200, o.ms || 150));
    var el = o.el || getRoot(), kf = [], n = 6;
    for (var i = 0; i <= n; i++) {
      var k = i === n ? 0 : px * (1 - i / n);
      var a = Math.random() * Math.PI * 2;
      kf.push({ translate: i === n ? "0px 0px" : (Math.cos(a) * k).toFixed(1) + "px " + (Math.sin(a) * k).toFixed(1) + "px" });
    }
    if (shakeAnim) try { shakeAnim.cancel(); } catch (e) {}
    shakeAnim = anim(el, kf, { duration: ms, easing: "linear" });
  }

  function flash(el, ms) {
    if (!el || !el.animate) return;
    anim(el, [{ filter: "brightness(2)" }, { filter: "brightness(1)" }], { duration: ms || 100, easing: "ease-out" });
  }
  function bump(el, s) {
    if (!el || !el.animate || RM) return;
    anim(el, [{ scale: "1" }, { scale: String(s || 1.15) }, { scale: "1" }], { duration: 180, easing: "ease-out" });
  }

  function scorePop(target, text, o) {
    o = o || {};
    if (live > 14) return null;    // 한꺼번에 너무 많이 뜨지 않게
    var p = pt(target), d = document.createElement("div");
    d.className = "gf-pop"; d.textContent = text == null ? "" : String(text);
    if (o.color) d.style.color = o.color;
    if (o.size) d.style.fontSize = o.size + "px";
    getLayer().appendChild(d); live++;
    var x = Math.round(p.x), y = Math.round(p.y + (o.dy || -8));
    var w = d.offsetWidth, h = d.offsetHeight;
    x = Math.max(w / 2 + 4, Math.min(innerWidth - w / 2 - 4, x));
    var b = "translate(" + (x - w / 2) + "px," + (y - h / 2) + "px)";
    var kf = RM ? [{ transform: b, opacity: 1 }, { transform: b, opacity: 0 }]
      : [{ transform: b + " translateY(4px) scale(.8)", opacity: 0 }, { transform: b + " scale(1.08)", opacity: 1, offset: .2 },
         { transform: b + " translateY(-14px) scale(1)", opacity: 1, offset: .55 }, { transform: b + " translateY(-28px)", opacity: 0 }];
    var a = anim(d, kf, { duration: o.ms || 500, easing: "ease-out", fill: "forwards" });
    var done = function () { if (d.parentNode) d.parentNode.removeChild(d); live--; };
    if (a) a.onfinish = done; else setTimeout(done, 500);
    return d;
  }

  function coinFly(from, to, o) {
    o = o || {};
    var n = Math.max(1, Math.min(6, o.n || 1)), toEl = to && to.getBoundingClientRect ? to : null;
    return new Promise(function (res) {
      if (RM) { if (toEl) flash(toEl); res(); return; }
      var a = pt(from), left = n;
      for (var i = 0; i < n; i++) (function (i) {
        setTimeout(function () {
          var b = pt(to), c = document.createElement("div"); c.className = "gf-coin";
          getLayer().appendChild(c);
          var sx = a.x + (Math.random() - .5) * 18, sy = a.y + (Math.random() - .5) * 10;
          var mx = (sx + b.x) / 2 + (sx < b.x ? -40 : 40), my = Math.min(sy, b.y) - 80;   // 위로 솟는 호
          var kf = [];
          for (var k = 0; k <= 10; k++) {
            var t = k / 10, u = 1 - t;
            var x = u * u * sx + 2 * u * t * mx + t * t * b.x, y = u * u * sy + 2 * u * t * my + t * t * b.y;
            var s = t < .15 ? .6 + t * 3 : 1 - t * .35;
            kf.push({ transform: "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) scale(" + s.toFixed(2) + ")" });
          }
          var an = anim(c, kf, { duration: o.ms || 550, easing: "cubic-bezier(.4,0,.7,1)", fill: "forwards" });
          var end = function () {
            if (c.parentNode) c.parentNode.removeChild(c);
            if (toEl) { flash(toEl); bump(toEl, 1.12); }
            if (o.onEach) try { o.onEach(i); } catch (e) {}
            if (--left === 0) res();
          };
          if (an) an.onfinish = end; else setTimeout(end, 550);
        }, i * 70);
      })(i);
    });
  }

  // el 안의 별을 하나씩 채운다. .ui-stars(아이콘) 또는 "★★☆" 글자 둘 다
  function stars(el, o) {
    o = o || {};
    if (!el) return Promise.resolve();
    var step = o.step || 300, list = [];
    var icons = el.querySelectorAll(".ui-icon");
    if (icons.length) {
      for (var i = 0; i < icons.length; i++) if (!icons[i].classList.contains("off")) list.push(icons[i]);
    } else if (!el.children.length && /[★☆]/.test(el.textContent)) {
      var tx = el.textContent; el.textContent = "";
      for (var j = 0; j < tx.length; j++) {
        var sp = document.createElement("span"); sp.textContent = tx[j]; sp.style.display = "inline-block";
        el.appendChild(sp); if (tx[j] === "★") list.push(sp);
      }
    } else {
      for (var m = 0; m < el.children.length; m++) list.push(el.children[m]);
    }
    if (o.count != null) list = list.slice(0, o.count);
    if (RM || !list.length) return Promise.resolve();
    list.forEach(function (s) { s.classList.add("gf-star-wait"); });
    return new Promise(function (res) {
      list.forEach(function (s, k) {
        setTimeout(function () {
          s.classList.remove("gf-star-wait");
          anim(s, [{ scale: ".4", filter: "brightness(2)" }, { scale: "1.25", filter: "brightness(1.5)", offset: .55 }, { scale: "1", filter: "brightness(1)" }],
            { duration: 280, easing: "ease-out" });
          if (o.onEach) try { o.onEach(k); } catch (e) {}
          if (k === list.length - 1) setTimeout(res, 280);
        }, (o.delay || 150) + k * step);
      });
    });
  }

  // 캔버스 안 좌표(그리기 좌표) → 화면 좌표
  function at(canvas, x, y, w, h) {
    var r = canvas.getBoundingClientRect();
    var cw = w || canvas.width, ch = h || canvas.height;
    return { x: r.left + x * r.width / cw, y: r.top + y * r.height / ch };
  }

  window.GameFeel = { shake: shake, flash: flash, bump: bump, scorePop: scorePop, coinFly: coinFly, stars: stars, at: at,
    setRoot: function (el) { root = el; }, reduced: RM, version: 1 };
})();
