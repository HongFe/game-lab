/* G014 명절 마트 카트 — 화면·입력·소리·손맛·저장·오락실 연결 (규칙은 g-logic) */
"use strict";
const VER = "0.1.0";
const M = MART, P = M.P, DT = M.DT;
const QS = new URLSearchParams(location.search);
const JUICE = !QS.has("nojuice");
const SELFTEST = QS.has("selftest");
const AUTO = QS.get("autoplay");
const $ = id => document.getElementById(id);
const I = (n, c) => UI.icon(n, c);
const GF = window.GameFeel || null;
const FONT = getComputedStyle(document.documentElement).getPropertyValue("--ui-font") || "system-ui,sans-serif";
const fmt = n => Math.round(n).toLocaleString("ko-KR");

// ───────── 저장 (localStorage g014: 레벨별 최고 별·시간·난장판·메달, 해금) ─────────
const store = {
  get() { try { return JSON.parse(localStorage.getItem("g014") || "{}") || {}; } catch (e) { return {}; } },
  set(v) { try { localStorage.setItem("g014", JSON.stringify(v)); } catch (e) {} },
};
let save = Object.assign({ v: 1, open: 1, lv: {}, mute: false, seen: {} }, SELFTEST || AUTO ? {} : store.get());
const persist = () => { if (!SELFTEST && !AUTO) store.set(save); };
const starSum = () => Object.values(save.lv).reduce((a, r) => a + (r.stars || 0), 0);

// ───────── 오락실 신호 ─────────
let lastInput = 0;
const SENT = [];
function emit(ev, data) {
  data = Object.assign({}, data || {}, { ver: VER });
  SENT.push({ ev, data });
  if (SENT.length > 50) SENT.shift();
  if (SELFTEST) return;
  try { if (window.parent !== window) window.parent.postMessage({ type: "nhc-game", game: "G014", ev, data }, "*"); } catch (e) {}
}
function noteInput() { const t = Date.now(); if (t - lastInput >= 4000) { lastInput = t; emit("input", {}); } }

// ───────── 소리 — 효과음: Web Audio 합성(직접 작성) ─────────
const SFX = (() => {
  let ac = null, master = null, noiseBuf = null, wheel = null, skid = null, bgm = null, clinks = 0;
  function init() {
    if (ac) { if (ac.state === "suspended") ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
    master = ac.createGain(); master.gain.value = save.mute ? 0 : 0.55; master.connect(comp);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 바퀴 '드르륵': 로우패스 노이즈 + 덜컹 떨림
    wheel = loopNoise("lowpass", 300, 0.7); const trem = ac.createOscillator(), tg = ac.createGain(); trem.frequency.value = 22; tg.gain.value = 0.35; trem.connect(tg); tg.connect(wheel.amp.gain); trem.start();
    // 드리프트 '끼익': 대역 통과 1.8kHz + 빠른 흔들림
    skid = loopNoise("bandpass", 1800, 9); const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 13; lg.gain.value = 220; lfo.connect(lg); lg.connect(skid.f.frequency); lfo.start();
  }
  function loopNoise(type, freq, q) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const amp = ac.createGain(); amp.gain.value = 0; const g = ac.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(amp); amp.connect(g); g.connect(master); src.start();
    amp.gain.value = 1;
    return { src, f, amp, g };
  }
  const ok = () => ac && master && !save.mute;
  function tone(freq, dur, type, vol, when, glide) {
    if (!ok()) return;
    const t = ac.currentTime + (when || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, type, freq, vol, when, q) {
    if (!ok()) return;
    const t = ac.currentTime + (when || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q || 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];
  return {
    init,
    setMute(m) { if (master) master.gain.value = m ? 0 : 0.55; if (m) this.drive(0, 0, false); if (m) this.bgm(false); },
    drive(spd, drift, on) {
      if (!ac || !wheel) return;
      const t = ac.currentTime, s = Math.min(1, spd / 230);
      wheel.g.gain.setTargetAtTime(on && ok() ? 0.03 + s * 0.13 : 0, t, 0.05);
      wheel.f.frequency.setTargetAtTime(160 + s * 700, t, 0.05);
      skid.g.gain.setTargetAtTime(on && ok() && drift > 70 ? Math.min(0.07, (drift - 70) / 1500) : 0, t, 0.04);
    },
    ding(i) { const f = SCALE[Math.min(SCALE.length - 1, i)]; tone(f, 0.22, "triangle", 0.16); tone(f * 2, 0.12, "sine", 0.05, 0.01); },
    clank(v) { if (!ok() || clinks > 5) return; clinks++; setTimeout(() => clinks--, 90); const r = 0.85 + Math.random() * 0.3, vol = Math.min(0.09, 0.02 + v / 4000); tone(1200 * r, 0.09, "sine", vol); tone(3100 * r, 0.06, "sine", vol * 0.6); },
    thud(v) { if (!ok() || clinks > 5) return; clinks++; setTimeout(() => clinks--, 90); tone(220 * (0.9 + Math.random() * 0.2), 0.06, "sine", Math.min(0.1, 0.03 + v / 3000)); },
    box(v) { tone(110 * (0.9 + Math.random() * 0.2), 0.12, "triangle", Math.min(0.12, 0.04 + v / 2500)); noise(0.06, "lowpass", 600, 0.06); },
    wall(v) { const k = Math.min(1, v / 230); tone(90, 0.16, "sine", 0.08 + k * 0.12, 0, 60); noise(0.03, "highpass", 2000, 0.04 + k * 0.06); },
    oops() { tone(520, 0.09, "square", 0.05); tone(780, 0.14, "square", 0.05, 0.09, 900); },
    crash(n) { noise(0.35, "bandpass", 2400, 0.12, 0, 0.6); for (let i = 0; i < Math.min(8, n); i++) setTimeout(() => this.clank(150 + Math.random() * 200), 30 + i * 45 + Math.random() * 30); },
    spill() { tone(660, 0.12, "triangle", 0.07, 0, 330); },
    egg() { noise(0.12, "bandpass", 900, 0.1, 0, 2); tone(300, 0.08, "sine", 0.05, 0, 120); },
    boost() { tone(440, 0.25, "sawtooth", 0.04, 0, 1320); tone(880, 0.2, "triangle", 0.05, 0.05, 1760); },
    gate() { tone(196, 0.12, "square", 0.05); tone(185, 0.16, "square", 0.05, 0.12); },
    open() { [784, 988, 1175].forEach((f, i) => tone(f, 0.18, "triangle", 0.09, i * 0.08)); },
    beep() { tone(1046, 0.09, "square", 0.05); },
    shutter() { noise(0.45, "lowpass", 500, 0.25); tone(60, 0.4, "sine", 0.22, 0, 40); },
    announce() { [784, 659, 523].forEach((f, i) => tone(f, 0.5, "square", 0.045, i * 0.42)); },
    print() { noise(0.07, "highpass", 3500, 0.05); },
    tear() { noise(0.05, "highpass", 1800, 0.09); tone(1600, 0.04, "square", 0.03); },
    stamp() { tone(140, 0.12, "sine", 0.16, 0, 70); noise(0.05, "lowpass", 900, 0.12); },
    paid() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.16, "triangle", 0.08, i * 0.06)); },
    tap() { tone(880, 0.05, "triangle", 0.05); },
    bgm(on) { // 마감 15초 전 작은 배경 멜로디 (8마디 반복)
      if (!ac) return;
      if (!on) { if (bgm) { clearInterval(bgm); bgm = null; } return; }
      if (bgm || !ok()) return;
      const mel = [659, 0, 784, 659, 587, 0, 523, 587, 659, 0, 659, 784, 880, 0, 784, 0];
      let i = 0; bgm = setInterval(() => { const f = mel[i++ % mel.length]; if (f) tone(f, 0.16, "square", 0.025); tone(mel[(i >> 2 << 2) % mel.length] / 2 || 262, 0.12, "triangle", 0.03); }, 220);
    },
  };
})();
let userTouched = false;
const vib = p => { if (JUICE && userTouched && !AUTO && !save.mute && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };
addEventListener("pointerdown", () => { userTouched = true; }, true); addEventListener("keydown", () => { userTouched = true; }, true);

// ───────── 캔버스 ─────────
const cv = $("cv"), cx = cv.getContext("2d");
let vw = 375, vh = 667, dpr = 1, zoom = 1, hudH = 56;
function resize() {
  vw = innerWidth; vh = innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  zoom = M.clamp(Math.min(vw, vh) / 400, 0.8, 1.3);
  hudH = ($("hud") && $("hud").offsetHeight) || 56;
}
addEventListener("resize", resize);

// 이모지·물건 그림 캐시
const SPR = new Map();
function emo(e, px) {
  const k = e + "|" + px; let c = SPR.get(k); if (c) return c;
  c = document.createElement("canvas"); const s = Math.ceil(px * 1.3 * 2); c.width = c.height = s;
  const g = c.getContext("2d"); g.scale(2, 2); g.textAlign = "center"; g.textBaseline = "middle"; g.font = px + "px " + FONT; g.fillText(e, s / 4, s / 4 + px * 0.06);
  SPR.set(k, c); return c;
}
function drawEmo(e, x, y, px, a) { const c = emo(e, px), s = c.width / 2; if (a != null) cx.globalAlpha = a; cx.drawImage(c, x - s / 2, y - s / 2, s, s); if (a != null) cx.globalAlpha = 1; }

// 진열대 색
const SHELF = {
  fresh: ["#4caf6a", "#2f8a4b"], drink: ["#4a8fe0", "#2f6dba"], meat: ["#e0607a", "#b8445c"], snack: ["#f2a03c", "#cf7d1c"],
  can: ["#e2563f", "#b73b28"], grain: ["#d7b06a", "#ae8742"], home: ["#9a7be0", "#7558bd"], sauce: ["#b07a52", "#8a5a37"],
  wall: ["#c9ced8", "#a9afbb"], counter: ["#5b6577", "#3f4757"],
};
const PROD = ["#ffffff", "#ffe08a", "#ffd0c2", "#cfe8ff", "#d9f5d0", "#f5d7ff", "#ffe9c7"];
const shelfSprites = new Map();
function shelfSprite(q) {
  const key = q.x + "," + q.y; let c = shelfSprites.get(key); if (c) return c;
  const sc = 2; c = document.createElement("canvas"); c.width = Math.ceil(q.w * sc) + 8; c.height = Math.ceil(q.h * sc) + 16;
  const g = c.getContext("2d"); g.scale(sc, sc);
  const col = SHELF[q.cat] || SHELF.wall, r = M.rng((q.x * 31 + q.y * 17) | 0);
  g.fillStyle = "rgba(40,30,20,.18)"; rr(g, 2, 5, q.w, q.h, 4); g.fill();               // 그림자
  g.fillStyle = col[1]; rr(g, 0, 3, q.w, q.h, 4); g.fill();                            // 앞면 띠(높이감)
  g.fillStyle = q.cat === "counter" ? "#6c7689" : "#f6f1e7"; rr(g, 0, 0, q.w, q.h, 4); g.fill();   // 윗면
  if (q.cat === "counter") { g.fillStyle = "#2c3240"; g.fillRect(4, 6, q.w - 8, q.h * 0.55); g.fillStyle = "#9fe3b2"; g.fillRect(q.w / 2 - 6, q.h * 0.7, 12, 8); }
  else if (q.cat !== "wall") {
    const vert = q.h > q.w, long = vert ? q.h : q.w, tint = [col[0], col[1], shade(col[0], 0.35), "#ffffff"];
    // 가운데 가격표 줄
    g.fillStyle = shade(col[0], 0.55); if (vert) g.fillRect(q.w / 2 - 3, 4, 6, q.h - 8); else g.fillRect(4, q.h / 2 - 3, q.w - 8, 6);
    // 양쪽(벽 선반은 통로 쪽 한 줄) 상품 한 줄씩
    const sides = vert ? (q.x < 40 ? [q.w - 15] : q.x > M.W - 60 ? [3] : [3, q.w - 15]) : [q.h - 15];
    for (const sd of sides) for (let p = 6; p < long - 16; p += 15) {
      const c0 = tint[Math.floor(r() * 4)], w = 11, h = 12;
      const x = vert ? sd : p, y = vert ? p : sd;
      g.fillStyle = "rgba(0,0,0,.10)"; g.fillRect(x + 1, y + 2, w, h);
      g.fillStyle = c0; rr(g, x, y, w, h, 2); g.fill();
      g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(x + 2, y + 2, w - 4, 2);
    }
  }
  g.strokeStyle = "rgba(0,0,0,.10)"; g.lineWidth = 1; rr(g, 0.5, 0.5, q.w - 1, q.h - 1, 4); g.stroke();
  shelfSprites.set(key, c); return c;
}
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = c => Math.round(c + (255 - c) * k); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// 바닥 무늬
let floorPat = null;
function floorPattern() {
  if (floorPat) return floorPat;
  const t = document.createElement("canvas"); t.width = t.height = 160; const g = t.getContext("2d");
  g.fillStyle = "#f3efe6"; g.fillRect(0, 0, 160, 160); g.fillStyle = "#ebe5d8"; g.fillRect(0, 0, 80, 80); g.fillRect(80, 80, 80, 80);
  g.strokeStyle = "rgba(120,100,70,.10)"; g.lineWidth = 2; g.strokeRect(0, 0, 80, 80); g.strokeRect(80, 80, 80, 80); g.strokeRect(80, 0, 80, 80); g.strokeRect(0, 80, 80, 80);
  floorPat = cx.createPattern(t, "repeat"); try { floorPat.setTransform(new DOMMatrix().scale(0.5)); } catch (e) {}
  return floorPat;
}

// ───────── 손맛: 입자·고리·숫자 팝·흔들림·히트스톱·느린 화면 ─────────
const NP = P.PARTS;
const PT = { x: new Float32Array(NP), y: new Float32Array(NP), vx: new Float32Array(NP), vy: new Float32Array(NP), life: new Float32Array(NP), max: new Float32Array(NP), size: new Float32Array(NP), kind: new Uint8Array(NP), col: new Array(NP) };
let ptN = 0, ptHead = 0;
function part(kind, x, y, vx, vy, life, size, col) {
  if (!JUICE) return;
  const i = ptHead; ptHead = (ptHead + 1) % NP; if (PT.life[i] <= 0) ptN++;
  PT.x[i] = x; PT.y[i] = y; PT.vx[i] = vx; PT.vy[i] = vy; PT.life[i] = life; PT.max[i] = life; PT.size[i] = size; PT.kind[i] = kind; PT.col[i] = col;
}
function liveParts() { let n = 0; for (let i = 0; i < NP; i++) if (PT.life[i] > 0) n++; return n; }
const rings = [], pops = [], marks = [];
let markHead = 0;
function ring(x, y, r1, col, life) { if (!JUICE) return; if (rings.length > 12) rings.shift(); rings.push({ x, y, r1, col, t: 0, life: life || 0.45 }); }
function pop(x, y, text, col, size, key) {
  if (key) { const p = pops.find(q => q.key === key && q.t < q.life * 0.8); if (p) { p.text = text; p.t = 0.05; p.size = size; p.x = x; p.y = y; return; } }
  if (pops.length > 10) pops.shift(); pops.push({ x, y, text, col: col || "#1d2433", size: size || 16, t: 0, life: 1.1, key });
}
function mark(x1, y1, x2, y2, a) { // 타이어 자국 (120개 상한)
  if (marks.length < P.MARKS) marks.push({ x1, y1, x2, y2, a }); else { marks[markHead] = { x1, y1, x2, y2, a }; markHead = (markHead + 1) % P.MARKS; }
}
let shakeT = 0, shakeA = 0, hitstop = 0, slowT = 0, zoomPull = 0, flashT = 0, dimA = 0;
function shake(px, t) { if (!JUICE) return; if (px >= shakeA || shakeT <= 0) { shakeA = Math.min(6, px); shakeT = t || 0.2; } }
function stopFor(ms) { if (!JUICE) return; hitstop = Math.max(hitstop, ms / 1000); }

// ───────── 판 상태 ─────────
let S = null, mode = "menu", paused = false, level = 1, bot = null, card = null, startSent = false, endShown = false;
let camX = 0, camY = 0, guide = null, guideT = 0, gateShow = 0, lastBubble = -1, closingOn = false;
let towerFlash = new Map();

function newVisuals() {
  for (let i = 0; i < NP; i++) PT.life[i] = 0; ptN = 0;
  rings.length = 0; pops.length = 0; marks.length = 0; markHead = 0; towerFlash.clear();
  shakeT = hitstop = slowT = zoomPull = flashT = 0; dimA = 0; gateShow = 0; lastBubble = -1; closingOn = false; guide = null;
}

function startLevel(n, opt) {
  opt = opt || {};
  level = n; S = M.newRun(n, 0); newVisuals(); paused = false; endShown = false; startSent = false;
  $("hud").hidden = false; requestAnimationFrame(() => { hudH = $("hud").offsetHeight || hudH; });
  camX = S.cart.x; camY = S.cart.y - 60;
  mode = "play"; closeOv(); hud(true);
  bot = AUTO ? M.bot(AUTO === "chaos" ? "chaos" : AUTO === "expert" ? "expert" : AUTO === "human" ? "human" : "route", S, 1) : null;
  botQ.length = 0;
  SFX.bgm(false);
  const nw = S.L.nw, cardOn = !AUTO && !opt.noCard;
  if (cardOn) showCard(nw); else beginRun();
}
function beginRun() {
  card = null; $("card").hidden = true;
  if (!startSent) { startSent = true; emit("level_start", { level }); }
  if (level === 1 && !AUTO && !(save.lv[1] && save.lv[1].stars)) $("hand").hidden = false;
}
const CARD = {
  drive: { e: "👆", t: "끌기" }, cust: { e: "🧑", t: "손님" }, spill: { e: "💨", t: "쾅!" }, wet: { e: "💧", t: "미끌" },
  taste: { e: "🍢", t: "시식" }, egg: { e: "🥚", t: "계란" }, shutter: { e: "🚧", t: "셔터" }, gift: { e: "🎁", t: "선물" },
};
function showCard(nw) {
  const c = CARD[nw]; card = { t: 0 };
  $("card").innerHTML = `<span class="g-card-e">${c.e}</span><b>${c.t}</b>`;
  $("card").hidden = false;
}

// 입력: 누른 자리 기준 떠다니는 막대
const stick = { on: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
const keys = new Set();
function curInput() {
  if (bot) return botStep();
  let dx = 0, dy = 0, mag = 0, brake = keys.has(" ");
  if (keys.has("ArrowLeft") || keys.has("a")) dx -= 1; if (keys.has("ArrowRight") || keys.has("d")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("w")) dy -= 1; if (keys.has("ArrowDown") || keys.has("s")) dy += 1;
  if (dx || dy) { const l = Math.hypot(dx, dy); dx /= l; dy /= l; mag = 1; }
  else if (stick.on) { const ex = stick.x - stick.ox, ey = stick.y - stick.oy, l = Math.hypot(ex, ey); if (l > 6) { dx = ex / l; dy = ey / l; mag = Math.min(1, l / 60); } }
  if (!mag && !brake) return null;
  return { x: dx, y: dy, mag, brake };
}
const botQ = [];
function botStep() { let inp = M.botInput(S, bot); if (bot.delay) { botQ.push(inp); inp = botQ.length > bot.delay ? botQ.shift() : null; } return inp; }

cv.addEventListener("pointerdown", e => {
  e.preventDefault(); SFX.init();
  if (card) { cardTap(); return; }
  if (mode !== "play" || paused) return;
  stick.on = true; stick.id = e.pointerId; stick.ox = stick.x = e.clientX; stick.oy = stick.y = e.clientY;
  try { cv.setPointerCapture(e.pointerId); } catch (er) {}
  $("hand").hidden = true; noteInput();
});
cv.addEventListener("pointermove", e => { if (stick.on && e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; } });
const up = e => { if (e.pointerId === stick.id) { stick.on = false; stick.id = -1; } };
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
addEventListener("keydown", e => {
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "w", "a", "s", "d"].includes(k)) {
    if (e.target && e.target.closest && e.target.closest("button") && k === " ") return;
    e.preventDefault(); SFX.init();
    if (card) { cardTap(); return; }
    keys.add(k); $("hand").hidden = true; if (mode === "play") noteInput();
  }
  if (k === "Escape" && mode === "play" && !S.done) togglePause();
});
addEventListener("keyup", e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys.delete(k); });
addEventListener("blur", () => { keys.clear(); stick.on = false; });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "play" && S && !S.done && !paused && !AUTO) togglePause(); });
function cardTap() { if (card && card.t > 0.25) { SFX.tap(); beginRun(); } }
$("card").addEventListener("pointerdown", e => { e.preventDefault(); SFX.init(); cardTap(); });

// ───────── HUD ─────────
let hudKey = "", timeShown = -1;
function hud(force) {
  if (!S) return;
  const key = S.list.map(q => q.got ? 1 : 0).join("") + S.list.length;
  if (key !== hudKey || force) {
    const prev = hudKey; hudKey = key;
    $("list").classList.toggle("tight", S.list.length >= 7);
    $("list").innerHTML = S.list.map((q, i) => `<span class="g-slot${q.got ? " got" : ""}" data-i="${i}" aria-label="${M.ITEMS[q.k].n}${q.got ? " 담음" : ""}"><span class="g-slot-e">${M.ITEMS[q.k].e}</span>${q.got ? `<i class="g-chk">${I("check")}</i>` : ""}</span>`).join("");
    if (prev && !force) S.list.forEach((q, i) => { if (q.got && prev[i] === "0") { const el = $("list").children[i]; if (el && GF && JUICE) { GF.flash(el, 140); GF.bump(el, 1.3); } } });
  }
  const left = Math.max(0, Math.ceil(S.L.limit - S.t));
  if (left !== timeShown || force) { timeShown = left; $("timeN").textContent = left; $("time").classList.toggle("warn", left <= 15); }
}

// ───────── 사건 → 손맛·소리 ─────────
function handle(e) {
  const c = S.cart;
  switch (e.t) {
    case "pick": {
      SFX.ding(e.n - 1); vib(10);
      for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28; part(2, e.x, e.y, Math.cos(a) * 80, Math.sin(a) * 80 - 40, 0.5, 3, k % 2 ? "#ffd54a" : "#fff"); }
      ring(e.x, e.y, 34, "#ffd54a", 0.35);
      flyItems.push({ e: M.ITEMS[e.k].e, x: e.x, y: e.y, t: 0 });
      if (S.list.every(q => q.got)) { SFX.open(); ring(M.LANES[1].x + 65, M.CK.y + 50, 140, "#34c77b", 0.7); }
      break;
    }
    case "tower": {
      const T = M.TOWER[e.kind];
      towerFlash.set(e.kind + e.x, 0.05);
      if (e.n >= 4) { SFX.crash(e.n); stopFor(60); shake(e.all ? 6 : 4, 0.2); vib(40); }
      else { SFX.clank(120); stopFor(30); }
      if (e.kind === "gift") { SFX.box(300); shake(6, 0.2); }
      if (e.first && e.n >= 4 && JUICE) { slowT = 0.4; zoomPull = 1; }
      ring(e.x, e.y, 70, "#fff", 0.45); ring(e.x, e.y, 46, "#ffb84d", 0.35);
      for (let k = 0; k < 18; k++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 160; part(k % 3 ? 1 : 3, e.x, e.y, Math.cos(a) * v, Math.sin(a) * v, 0.45 + Math.random() * 0.3, 2 + Math.random() * 3, k % 3 ? "#fff3c4" : "#ff8a3d"); }
      const tot = S.fallen[e.kind];
      pop(e.x, e.y - 34, `${T.e} ×${tot}`, "#1d2433", Math.min(30, 16 + tot * 0.5), "cnt" + e.kind);
      pop(e.x + 10, e.y - 6, `−${fmt(T.price * e.n)}P`, "#e5484d", 14);
      break;
    }
    case "bump": {
      const k = Math.min(1, e.v / 230);
      SFX.wall(e.v);
      if (e.v >= 150) { stopFor(40); shake(3, 0.12); vib(20); } else if (e.v > 90) shake(2, 0.08);
      for (let j = 0; j < 4 + k * 8; j++) part(1, e.x, e.y, (e.nx + (Math.random() - 0.5) * 1.5) * 90 * k, (e.ny + (Math.random() - 0.5) * 1.5) * 90 * k, 0.35, 2 + Math.random() * 2, "#fff8de");
      cartJolt = Math.min(1, cartJolt + k);
      break;
    }
    case "cust": SFX.oops(); stopFor(30); lastBubble = e.id; if (e.by === "cart") shake(2, 0.1); for (let j = 0; j < 6; j++) part(4, e.x, e.y - 10, (Math.random() - 0.5) * 70, -40 - Math.random() * 40, 0.6, 3, "#ffd54a"); break;
    case "spill": SFX.spill(); vib(20); pop(c.x, c.y - 30, `${M.ITEMS[e.k].e}!`, "#e5484d", 18); break;
    case "egg": SFX.egg(); for (let j = 0; j < 10; j++) { const a = Math.random() * 6.28; part(1, e.x, e.y, Math.cos(a) * 60, Math.sin(a) * 60, 0.4, 2.5, j % 2 ? "#fff" : "#ffcf3a"); } pop(e.x, e.y - 16, "🥚 ×", "#e5484d", 18); break;
    case "clink": if (e.kind === "can") SFX.clank(e.v); else if (e.kind === "gift") SFX.box(e.v); else SFX.thud(e.v); break;
    case "boost": SFX.boost(); ring(e.x, e.y, 60, "#ff8a3d", 0.4); pop(e.x, e.y - 30, "🍢 부스트", "#ff6a2a", 16); break;
    case "gate": SFX.gate(); gateShow = 1.6; break;
    case "open": break;
    case "warn": SFX.beep(); setTimeout(() => S && !S.done && SFX.beep(), 500); setTimeout(() => S && !S.done && SFX.beep(), 1000); break;
    case "shutter": SFX.shutter(); shake(6, 0.2); vib([30, 30, 30]); for (let j = 0; j < 20; j++) part(1, e.x + (Math.random() - 0.5) * 150, e.y, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 60, 0.8, 4, "#d9d2c3"); break;
    case "closing": SFX.announce(); closingOn = true; setTimeout(() => { if (S && !S.done && mode === "play") SFX.bgm(true); }, 1400); break;
    case "paid": SFX.bgm(false); SFX.paid(); ring(e.x, e.y, 120, "#34c77b", 0.6); ring(e.x, e.y, 70, "#fff", 0.4); if (e.last2 && JUICE) { slowT = 0.4; zoomPull = 1; } for (let j = 0; j < 40; j++) { const a = Math.random() * 6.28, v = 80 + Math.random() * 200; part(4, e.x, e.y, Math.cos(a) * v, Math.sin(a) * v - 60, 1 + Math.random() * 0.6, 3 + Math.random() * 2, ["#ff5a5f", "#ffd54a", "#34c77b", "#4a8fe0", "#ff8a3d"][j % 5]); } break;
    case "closed": SFX.bgm(false); SFX.shutter(); shake(6, 0.2); vib([30, 30, 30]); break;
  }
}
const flyItems = [];
let cartJolt = 0;

// ───────── 반복 ─────────
let last = performance.now(), acc = 0, fpsN = 0, fpsT = 0, fps = 60, guideKey = "";
function frame(now) {
  const rdt = Math.min(0.05, (now - last) / 1000); last = now;
  fpsN++; fpsT += rdt; if (fpsT >= 1) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
  if (card) card.t += rdt;
  if (mode === "play" && S && !paused && !card) {
    if (hitstop > 0) hitstop -= rdt;
    else {
      const sc = slowT > 0 ? 0.35 : 1; if (slowT > 0) slowT -= rdt;
      acc += rdt * sc; let n = 0;
      while (acc >= DT && n < 8 && !S.done) {
        acc -= DT; n++;
        const pc = { x: S.cart.x, y: S.cart.y, a: S.cart.a };
        M.step(S, curInput());
        tireMarks(pc);
        for (const e of S.ev) handle(e); S.ev.length = 0;
        if (hitstop > 0) break;
      }
      if (acc > DT * 8) acc = 0;
      if (S.done && !endShown) onDone();
    }
    hud();
  }
  if (S) SFX.drive(mode === "play" && !paused && !S.done ? S.cart.spd : 0, S.cart.drift, mode === "play" && !paused && !S.done);
  stepVisuals(rdt);
  render(rdt);
  requestAnimationFrame(frame);
}
function tireMarks(pc) {
  const c = S.cart;
  if (c.drift > 70 && c.spd > 60) {
    const hx = Math.cos(c.a), hy = Math.sin(c.a), nx = -hy * 11, ny = hx * 11, bx = -hx * 16, by = -hy * 16;
    const phx = Math.cos(pc.a), phy = Math.sin(pc.a), pnx = -phy * 11, pny = phx * 11, pbx = -phx * 16, pby = -phy * 16;
    if (S.steps % 3 === 0) { mark(pc.x + pbx + pnx, pc.y + pby + pny, c.x + bx + nx, c.y + by + ny, Math.min(0.35, c.drift / 400)); mark(pc.x + pbx - pnx, pc.y + pby - pny, c.x + bx - nx, c.y + by - ny, Math.min(0.35, c.drift / 400)); }
    if (S.steps % 4 === 0) part(1, c.x + bx, c.y + by, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, 0.5, 4, "#e9e2d2");
  } else if (c.spd > 120 && S.steps % 10 === 0) part(1, c.x - Math.cos(c.a) * 18, c.y - Math.sin(c.a) * 18, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, 0.4, 3, "#ece6d8");
  if (c.boostT > 0 && S.steps % 2 === 0) part(3, c.x - Math.cos(c.a) * 20, c.y - Math.sin(c.a) * 20, -Math.cos(c.a) * 60 + (Math.random() - 0.5) * 30, -Math.sin(c.a) * 60 + (Math.random() - 0.5) * 30, 0.3, 3, "#ff8a3d");
}
function stepVisuals(dt) {
  for (let i = 0; i < NP; i++) if (PT.life[i] > 0) { PT.life[i] -= dt; PT.x[i] += PT.vx[i] * dt; PT.y[i] += PT.vy[i] * dt; const f = Math.exp(-3 * dt); PT.vx[i] *= f; PT.vy[i] *= f; if (PT.kind[i] === 4) PT.vy[i] += 160 * dt; }
  for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > rings[i].life) rings.splice(i, 1); }
  for (let i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > pops[i].life) pops.splice(i, 1); }
  for (let i = flyItems.length - 1; i >= 0; i--) { flyItems[i].t += dt; if (flyItems[i].t > 0.35) flyItems.splice(i, 1); }
  for (const [k, v] of towerFlash) { if (v - dt <= 0) towerFlash.delete(k); else towerFlash.set(k, v - dt); }
  if (shakeT > 0) shakeT -= dt;
  if (zoomPull > 0) zoomPull = Math.max(0, zoomPull - dt * 1.6);
  if (gateShow > 0) gateShow -= dt;
  cartJolt = Math.max(0, cartJolt - dt * 4);
  const tgtDim = S && closingOn && !S.done ? 0.16 : 0; dimA += (tgtDim - dimA) * Math.min(1, dt * 3);
  if (S && mode === "play" && !S.done) {
    guideT -= dt;
    if (guideT <= 0) { guideT = 0.25; guide = calcGuide(); }
  }
}
// 바닥 화살표: 가장 가까운 목록 물건(다 담았으면 계산대) 쪽
function calcGuide() {
  const c = S.cart, pl = M.planFor(S, S.shut.reduce((m, s, i) => m | (s.closed ? 1 << i : 0), 0));
  const need = S.list.filter(q => !q.got);
  const tg = need.length ? need.map(q => { const fl = q.k !== "egg" && S.floor.find(o => o.k === q.k && !o.dead); return fl ? { x: fl.x, y: fl.y } : { x: q.ax, y: q.ay }; })
    : M.LANES.map(l => ({ x: l.x + l.w / 2, y: M.CK.ty }));
  let best = null, bd = 1e9;
  for (const t of tg) { const f = M.field(pl, t.x, t.y), gx = Math.floor(c.x / 10), gy = Math.floor(c.y / 10), d = f[M.clamp(gy, 0, M.H / 10 - 1) * (M.W / 10) + M.clamp(gx, 0, M.W / 10 - 1)]; if (d < bd) { bd = d; best = t; } }
  if (!best) return null;
  const path = M.pathTo(pl, M.field(pl, best.x, best.y), c.x, c.y, best.x, best.y);
  const p = path[1] || [best.x, best.y];
  return { a: Math.atan2(p[1] - c.y, p[0] - c.x), d: bd, x: best.x, y: best.y };
}

// ───────── 그리기 ─────────
function render(rdt) {
  const W = vw, H = vh;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.fillStyle = "#d9d3c7"; cx.fillRect(0, 0, W, H);
  if (!S) { drawIdle(); return; }
  const c = S.cart;
  // 카메라: 달리는 방향으로 조금 앞(최대 80u)
  const lead = Math.min(80, c.spd * 0.35), la = Math.atan2(c.vy, c.vx);
  const tx = c.x + (c.spd > 5 ? Math.cos(la) * lead : 0), ty = c.y + (c.spd > 5 ? Math.sin(la) * lead : 0);
  const k = Math.min(1, rdt * 5); camX += (tx - camX) * k; camY += (ty - camY) * k;
  const z = zoom * (1 + 0.08 * Math.sin(Math.min(1, zoomPull) * Math.PI));
  let sx = 0, sy = 0; if (shakeT > 0) { sx = (Math.random() - 0.5) * 2 * shakeA * (shakeT / 0.2); sy = (Math.random() - 0.5) * 2 * shakeA * (shakeT / 0.2); }
  const cyScr = hudH + (H - hudH) * 0.5;
  // 화면 밖까지 안 보이게 카메라 범위 제한(세상이 화면보다 작으면 가운데)
  const hw = W / 2 / z, hh = (H - hudH) / 2 / z;
  let ccx = M.W < hw * 2 ? M.W / 2 : M.clamp(camX, hw - 40, M.W - hw + 40), ccy = M.H < hh * 2 ? M.H / 2 : M.clamp(camY, hh - 60, M.H - hh + 40);
  cx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 + sx - ccx * z), dpr * (cyScr + sy - ccy * z));
  const vx0 = ccx - hw - 20, vy0 = ccy - hh - (hudH / z) - 20, vx1 = ccx + hw + 20, vy1 = ccy + hh + 20;
  const vis = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
  // 바닥
  cx.fillStyle = floorPattern(); cx.fillRect(Math.max(0, vx0), Math.max(0, vy0), Math.min(M.W, vx1) - Math.max(0, vx0), Math.min(M.H, vy1) - Math.max(0, vy0));
  // 계산대 줄 바닥 · 출구 · 입구 매트
  cx.fillStyle = "#e3dccd"; cx.fillRect(M.CK.rail + 14, M.CK.y + M.CK.h, M.W - M.CK.rail - 30, M.H - M.CK.y - M.CK.h - 20);
  cx.fillStyle = "#c95c45"; rr(cx, M.START.x - 150, M.START.y - 50, 300, 120, 14); cx.fill(); cx.fillStyle = "rgba(255,255,255,.18)"; rr(cx, M.START.x - 138, M.START.y - 38, 276, 96, 10); cx.fill();
  for (let i = 0; i < M.LANES.length; i++) { const l = M.LANES[i]; cx.fillStyle = S.open ? "rgba(52,199,123,.22)" : "rgba(30,40,60,.06)"; cx.fillRect(l.x, l.y - 40, l.w, l.h + 40); }
  // 물청소 바닥
  for (const q of S.wet) { if (!vis(q.x + q.w / 2, q.y + q.h / 2, q.w + q.h)) continue; cx.fillStyle = "rgba(90,170,255,.20)"; rr(cx, q.x, q.y, q.w, q.h, 18); cx.fill(); cx.strokeStyle = "rgba(255,255,255,.55)"; cx.lineWidth = 3; for (let j = 0; j < 4; j++) { cx.beginPath(); const yy = q.y + 20 + j * (q.h - 40) / 3; cx.moveTo(q.x + 14, yy); cx.quadraticCurveTo(q.x + q.w / 2, yy - 8, q.x + q.w - 14, yy); cx.stroke(); } }
  // 셔터 예고 줄
  for (const s of S.shut) if (s.warned && !s.closed) { const on = Math.floor(S.t * 6) % 2; cx.fillStyle = on ? "#ffd400" : "#1d2433"; for (let j = 0; j < 8; j++) { cx.fillStyle = (j + on) % 2 ? "#ffd400" : "#1d2433"; cx.fillRect(s.q.x + j * s.q.w / 8, s.q.y - 6, s.q.w / 8, 22); } }
  // 타이어 자국 · 계란 자국
  cx.lineCap = "round"; cx.lineWidth = 3.5;
  for (const m of marks) { cx.strokeStyle = `rgba(60,50,45,${m.a})`; cx.beginPath(); cx.moveTo(m.x1, m.y1); cx.lineTo(m.x2, m.y2); cx.stroke(); }
  for (const s of S.splats) { cx.fillStyle = "#fffaf0"; cx.beginPath(); cx.ellipse(s.x, s.y, 13, 9, 0.3, 0, 6.29); cx.fill(); cx.fillStyle = "#ffc226"; cx.beginPath(); cx.arc(s.x + 1, s.y, 5, 0, 6.29); cx.fill(); }
  // 바닥 길잡이 화살표
  if (guide && !S.done && mode === "play") {
    const gx = c.x + Math.cos(guide.a) * 46, gy = c.y + Math.sin(guide.a) * 46, pulse = 0.5 + 0.3 * Math.sin(performance.now() / 160);
    cx.save(); cx.translate(gx, gy); cx.rotate(guide.a); cx.globalAlpha = pulse; cx.fillStyle = S.open ? "#2fb36e" : "#ff7a3d";
    for (let j = 0; j < 2; j++) { cx.beginPath(); cx.moveTo(j * 12, -9); cx.lineTo(j * 12 + 10, 0); cx.lineTo(j * 12, 9); cx.lineTo(j * 12 + 4, 0); cx.closePath(); cx.fill(); }
    cx.restore(); cx.globalAlpha = 1;
  }
  // 진열대
  for (const q of M.SOLIDS) { if (q.x > vx1 || q.x + q.w < vx0 || q.y > vy1 || q.y + q.h < vy0) continue; if (q.cat === "wall" && q.h > 100 && q.w < 20) { cx.fillStyle = "#b8bdc8"; cx.fillRect(q.x, q.y, q.w, q.h); continue; } const sp = shelfSprite(q); cx.drawImage(sp, q.x, q.y, sp.width / 2, sp.height / 2); }
  // 계산대 차단봉
  for (let i = 0; i < M.BARS.length; i++) { const b = M.BARS[i]; if (S.open) { cx.fillStyle = "#2fb36e"; cx.fillRect(b.x, b.y, 8, 8); cx.fillRect(b.x + b.w - 8, b.y, 8, 8); continue; } for (let j = 0; j < 8; j++) { cx.fillStyle = j % 2 ? "#fff" : "#e5484d"; cx.fillRect(b.x + j * b.w / 8, b.y, b.w / 8, b.h); } }
  // 계산대 위: 목록 아이콘(막혔을 때) · 열렸을 때 불빛
  if (!S.open && gateShow > 0) { const need = S.list.filter(q => !q.got), l = M.LANES[1], w = need.length * 26 + 16, bx = l.x + l.w / 2 - w / 2, by = M.CK.y - 66; cx.globalAlpha = Math.min(1, gateShow * 2); cx.fillStyle = "#fff"; rr(cx, bx, by, w, 36, 12); cx.fill(); cx.strokeStyle = "#e5484d"; cx.lineWidth = 2; cx.stroke(); need.forEach((q, i) => drawEmo(M.ITEMS[q.k].e, bx + 21 + i * 26, by + 18, 20)); cx.globalAlpha = 1; }
  if (S.open) { const t = performance.now() / 300; for (const l of M.LANES) { cx.fillStyle = `rgba(52,199,123,${0.5 + 0.3 * Math.sin(t)})`; cx.beginPath(); cx.arc(l.x + l.w / 2, M.CK.y - 14, 8, 0, 6.29); cx.fill(); for (let j = 0; j < 3; j++) { const yy = M.CK.y + 10 + ((t * 20 + j * 30) % 90); cx.fillStyle = "rgba(47,179,110,.5)"; cx.beginPath(); cx.moveTo(l.x + l.w / 2 - 12, yy); cx.lineTo(l.x + l.w / 2, yy + 10); cx.lineTo(l.x + l.w / 2 + 12, yy); cx.lineTo(l.x + l.w / 2, yy + 4); cx.closePath(); cx.fill(); } } }
  // 내려간 셔터
  for (const s of S.shut) if (s.closed) { const q = s.q; cx.fillStyle = "#8d94a3"; cx.fillRect(q.x, q.y - 4, q.w, q.h + 8); cx.fillStyle = "#6b7282"; for (let j = 0; j < 4; j++) cx.fillRect(q.x, q.y - 2 + j * 5, q.w, 1.5); cx.fillStyle = "#ffd400"; cx.fillRect(q.x, q.y + q.h + 2, q.w, 3); }
  // 목록 물건 자리 (진열대 위, 반짝)
  const tnow = performance.now() / 1000;
  for (let i = 0; i < S.list.length; i++) {
    const q = S.list[i]; if (q.got || !vis(q.sx, q.sy, 40)) continue;
    const ox = q.sx - q.nx * 12, oy = q.sy - q.ny * 12, pl = 1 + 0.12 * Math.sin(tnow * 6 + i);
    cx.fillStyle = "rgba(255,214,74,.35)"; cx.beginPath(); cx.arc(ox, oy, 19 * pl, 0, 6.29); cx.fill();
    cx.strokeStyle = "rgba(255,170,40,.9)"; cx.lineWidth = 2; cx.beginPath(); cx.arc(ox, oy, 15 * pl, 0, 6.29); cx.stroke();
    drawEmo(M.ITEMS[q.k].e, ox, oy, 20);
  }
  // 시식 탁자
  if (S.taste && vis(S.taste.x, S.taste.y, 80)) { const t = S.taste, ready = S.boosts < P.BOOST_MAX && S.t - S.lastBoost >= P.BOOST_CD; cx.fillStyle = ready ? "rgba(255,138,61,.18)" : "rgba(0,0,0,.05)"; cx.beginPath(); cx.arc(t.x, t.y, 50, 0, 6.29); cx.fill(); cx.fillStyle = "#a0603a"; rr(cx, t.q.x, t.q.y + 3, t.q.w, t.q.h, 4); cx.fill(); cx.fillStyle = "#fff"; rr(cx, t.q.x, t.q.y, t.q.w, t.q.h, 4); cx.fill(); drawEmo("🍢", t.x, t.y - 2, 18, ready ? 1 : 0.35); if (ready) for (let j = 0; j < 2; j++) { cx.strokeStyle = "rgba(255,255,255,.7)"; cx.lineWidth = 2; cx.beginPath(); const sx2 = t.x - 6 + j * 12, ph = tnow * 3 + j; cx.moveTo(sx2, t.y - 12); cx.quadraticCurveTo(sx2 + 5 * Math.sin(ph), t.y - 20, sx2, t.y - 28); cx.stroke(); } }
  // 물체·손님·카트: y 순서
  const list = [];
  for (const o of S.objs) if (!o.dead && vis(o.x, o.y, 30)) list.push(o);
  for (const u of S.custs) if (vis(u.x, u.y, 40)) list.push(u);
  list.push(c);
  list.sort((a, b) => (a.y + (a.z ? -0.01 * a.z : 0)) - (b.y + (b.z ? -0.01 * b.z : 0)) || (a.L || 0) - (b.L || 0));
  for (const o of list) { if (o === c) drawCart(c); else if (o.path) drawCust(o); else drawObj(o); }
  // 표지판(물청소)
  for (const q of S.wet) if (vis(q.x, q.y, 60)) drawSign(q.x + q.w - 10, q.y - 8);
  // 날아가는 담기 그림
  for (const f of flyItems) { const k2 = f.t / 0.35; drawEmo(f.e, f.x + (c.x - f.x) * k2, f.y + (c.y - f.y) * k2 - Math.sin(k2 * Math.PI) * 30, 20); }
  // 입자
  for (let i = 0; i < NP; i++) {
    if (PT.life[i] <= 0) continue;
    const a = PT.life[i] / PT.max[i]; cx.globalAlpha = Math.min(1, a * 1.4); cx.fillStyle = PT.col[i];
    const s = PT.size[i] * (PT.kind[i] === 1 ? 1 + (1 - a) * 1.5 : 1);
    if (PT.kind[i] === 4) cx.fillRect(PT.x[i] - s / 2, PT.y[i] - s / 4, s, s / 2); else { cx.beginPath(); cx.arc(PT.x[i], PT.y[i], s, 0, 6.29); cx.fill(); }
  }
  cx.globalAlpha = 1;
  for (const r of rings) { const k2 = r.t / r.life, e = 1 - Math.pow(1 - k2, 3); cx.strokeStyle = r.col; cx.globalAlpha = 1 - k2; cx.lineWidth = 5 * (1 - k2) + 1; cx.beginPath(); cx.arc(r.x, r.y, 8 + r.r1 * e, 0, 6.29); cx.stroke(); }
  cx.globalAlpha = 1;
  // 말풍선 1개 (가장 최근 손님)
  const bu = S.custs.find(u => u.id === lastBubble && u.bub > 0);
  if (bu) bubble(bu.x, bu.y - 30, "어머!");
  // 숫자 팝
  cx.textAlign = "center"; cx.textBaseline = "middle";
  for (const p of pops) { const k2 = p.t / p.life, s = k2 < 0.15 ? 0.6 + k2 / 0.15 * 0.5 : 1.1 - Math.min(0.1, (k2 - 0.15)); cx.globalAlpha = k2 > 0.7 ? 1 - (k2 - 0.7) / 0.3 : 1; cx.font = `800 ${Math.round(p.size * s)}px ${FONT}`; cx.lineWidth = 4; cx.strokeStyle = "#fff"; cx.strokeText(p.text, p.x, p.y - k2 * 26); cx.fillStyle = p.col; cx.fillText(p.text, p.x, p.y - k2 * 26); }
  cx.globalAlpha = 1;
  // 천장 명절 장식(등 줄)
  drawGarlands(vx0, vx1, vy0, vy1);
  // 화면 공간: 마감 어두움 · 막대
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (dimA > 0.01) { cx.fillStyle = `rgba(20,16,40,${dimA})`; cx.fillRect(0, 0, W, H); }
  if (stick.on && mode === "play") {
    const ex = stick.x - stick.ox, ey = stick.y - stick.oy, l = Math.hypot(ex, ey), m = Math.min(60, l), kx = l ? ex / l * m : 0, ky = l ? ey / l * m : 0;
    cx.fillStyle = "rgba(255,255,255,.30)"; cx.strokeStyle = "rgba(29,36,51,.25)"; cx.lineWidth = 2; cx.beginPath(); cx.arc(stick.ox, stick.oy, 60, 0, 6.29); cx.fill(); cx.stroke();
    cx.fillStyle = "rgba(255,255,255,.85)"; cx.beginPath(); cx.arc(stick.ox + kx, stick.oy + ky, 24, 0, 6.29); cx.fill(); cx.stroke();
  }
}
function drawSign(x, y) { cx.fillStyle = "rgba(0,0,0,.15)"; cx.beginPath(); cx.ellipse(x, y + 12, 12, 4, 0, 0, 6.29); cx.fill(); cx.fillStyle = "#ffcf1a"; cx.beginPath(); cx.moveTo(x, y - 16); cx.lineTo(x + 12, y + 10); cx.lineTo(x - 12, y + 10); cx.closePath(); cx.fill(); cx.strokeStyle = "#b08900"; cx.lineWidth = 1.5; cx.stroke(); cx.fillStyle = "#1d2433"; cx.fillRect(x - 1.5, y - 7, 3, 9); cx.fillRect(x - 1.5, y + 4, 3, 3); }
function bubble(x, y, t) {
  cx.font = `800 14px ${FONT}`; const w = cx.measureText(t).width + 16;
  cx.fillStyle = "#fff"; cx.strokeStyle = "#1d2433"; cx.lineWidth = 1.5; rr(cx, x - w / 2, y - 26, w, 24, 10); cx.fill(); cx.stroke();
  cx.beginPath(); cx.moveTo(x - 5, y - 3); cx.lineTo(x, y + 5); cx.lineTo(x + 5, y - 3); cx.fill();
  cx.fillStyle = "#1d2433"; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.fillText(t, x, y - 14);
}
const LANTERN = ["#ff5a5f", "#ffb02e", "#ff7ab6", "#4ac0ff"];
function drawGarlands(x0, x1, y0, y1) {
  const rows = [M.CY[0] - 30, M.CY[1] - 50, M.CY[2] - 50];
  for (const ry of rows) {
    if (ry < y0 - 40 || ry > y1 + 40) continue;
    cx.strokeStyle = "rgba(120,80,40,.35)"; cx.lineWidth = 1.5; cx.beginPath();
    for (let x = Math.max(40, Math.floor(x0 / 120) * 120); x < Math.min(M.W - 40, x1); x += 120) { cx.moveTo(x, ry); cx.quadraticCurveTo(x + 60, ry + 18, x + 120, ry); }
    cx.stroke();
    for (let x = Math.max(40, Math.floor(x0 / 60) * 60); x < Math.min(M.W - 40, x1); x += 60) {
      const yy = ry + (x % 120 === 0 ? 0 : 9) + 6, col = LANTERN[(x / 60) % 4 | 0];
      cx.fillStyle = "rgba(0,0,0,.12)"; cx.beginPath(); cx.ellipse(x + 3, yy + 30, 7, 3, 0, 0, 6.29); cx.fill();
      cx.fillStyle = col; cx.beginPath(); cx.ellipse(x, yy, 7, 9, 0, 0, 6.29); cx.fill();
      cx.fillStyle = "rgba(255,255,255,.45)"; cx.beginPath(); cx.ellipse(x - 2, yy - 3, 2.5, 3.5, 0, 0, 6.29); cx.fill();
      cx.fillStyle = "#7a4a1a"; cx.fillRect(x - 3, yy - 11, 6, 2.5); cx.fillRect(x - 3, yy + 8.5, 6, 2.5);
    }
  }
}
function drawObj(o) {
  const y = o.y - (o.z || 0);
  if (o.stand) {
    const T = S.towers[o.tower], wob = T.wob ? Math.sin(performance.now() / 30 + o.L) * T.wob * 0.8 * o.L : 0;
    const fl = towerFlash.has(T.kind + T.x) || 0;
    drawThing(o.kind, o.x + wob, y, 0, fl);
    return;
  }
  if (o.z > 0) { cx.fillStyle = "rgba(0,0,0,.12)"; cx.beginPath(); cx.ellipse(o.x, o.y + 2, o.r, o.r * 0.5, 0, 0, 6.29); cx.fill(); }
  if (o.kind === "item") { drawEmo(M.ITEMS[o.k].e, o.x, y, 18); return; }
  drawThing(o.kind === "basket" ? "orange" : o.kind, o.x, y, o.ang, false);
}
function drawThing(kind, x, y, ang, flash) {
  if (kind === "can") {
    cx.save(); cx.translate(x, y); if (ang) cx.rotate(ang);
    cx.fillStyle = flash ? "#fff" : "#2f6dba"; cx.fillRect(-5.5, -4, 11, 8);
    cx.fillStyle = flash ? "#fff" : "#cfd6e0"; cx.fillRect(-5.5, -4, 11, 2); cx.fillRect(-5.5, 2.5, 11, 1.5);
    cx.fillStyle = "#ffd54a"; cx.fillRect(-2, -1.5, 4, 3);
    cx.restore();
  } else if (kind === "orange") {
    cx.fillStyle = flash ? "#fff" : "#ff9a1f"; cx.beginPath(); cx.arc(x, y, 4.5, 0, 6.29); cx.fill();
    cx.fillStyle = "rgba(255,255,255,.5)"; cx.beginPath(); cx.arc(x - 1.5, y - 1.5, 1.4, 0, 6.29); cx.fill();
    cx.fillStyle = "#3e9b4f"; cx.fillRect(x - 0.8, y - 5, 1.8, 1.8);
  } else if (kind === "gift") {
    cx.save(); cx.translate(x, y); if (ang) cx.rotate(ang);
    cx.fillStyle = "rgba(0,0,0,.18)"; cx.fillRect(-6, -4, 13, 12);
    cx.fillStyle = flash ? "#fff" : "#c8323c"; cx.fillRect(-7, -7, 14, 12); cx.fillStyle = flash ? "#fff" : "#9c1f2a"; cx.fillRect(-7, 5, 14, 3);
    cx.fillStyle = "#ffd54a"; cx.fillRect(-1.5, -7, 3, 15); cx.fillRect(-7, -2.5, 14, 3);
    cx.restore();
  }
}
const COATS = ["#5aa0e6", "#7bc67a", "#e38ac0", "#f0b54a", "#9b8be6", "#5cc8c0"];
function drawCust(u) {
  const sp = u.spin > 0 ? (P.SPIN_T - u.spin) * 14 : 0, a = u.face + sp;
  cx.fillStyle = "rgba(0,0,0,.14)"; cx.beginPath(); cx.ellipse(u.x + 2, u.y + 4, 13, 8, 0, 0, 6.29); cx.fill();
  cx.save(); cx.translate(u.x, u.y); cx.rotate(a);
  cx.fillStyle = COATS[u.hue]; cx.beginPath(); cx.ellipse(0, 0, 9, 13, 0, 0, 6.29); cx.fill();
  cx.fillStyle = "rgba(255,255,255,.25)"; cx.beginPath(); cx.ellipse(-2, -4, 4, 6, 0, 0, 6.29); cx.fill();
  if (!u.spilled) { cx.fillStyle = "#c99a5a"; cx.fillRect(2, 9, 9, 7); cx.fillStyle = "#ff9a1f"; cx.beginPath(); cx.arc(5, 11, 2.2, 0, 6.29); cx.arc(8.5, 11.5, 2.2, 0, 6.29); cx.fill(); }
  cx.fillStyle = "#ffd9b3"; cx.beginPath(); cx.arc(1, 0, 6.5, 0, 6.29); cx.fill();
  cx.fillStyle = ["#3a2a20", "#6b4a2a", "#222", "#8a8a8a", "#a0522d", "#2a2a3a"][u.hue]; cx.beginPath(); cx.arc(-0.5, 0, 6.6, Math.PI * 0.55, Math.PI * 1.45); cx.fill();
  cx.restore();
}
function drawCart(c) {
  const hx = Math.cos(c.a), hy = Math.sin(c.a);
  cx.fillStyle = "rgba(0,0,0,.16)"; cx.save(); cx.translate(c.x + 3, c.y + 5); cx.rotate(c.a); rr(cx, -22, -15, 44, 30, 6); cx.fill(); cx.restore();
  cx.save(); cx.translate(c.x, c.y); cx.rotate(c.a + Math.PI / 2);
  const j = cartJolt * 1.5;
  // 바퀴
  cx.fillStyle = "#2b2f3a"; for (const [x, y] of [[-12, -17], [8, -17], [-12, 13], [8, 13]]) cx.fillRect(x, y, 4, 6);
  // 몸통(철망 바구니)
  cx.fillStyle = c.boostT > 0 ? "#ffb98f" : "#dfe6ef"; rr(cx, -14, -20 + j, 28, 36, 5); cx.fill();
  cx.strokeStyle = "#8f9bab"; cx.lineWidth = 1.6; cx.stroke();
  cx.strokeStyle = "rgba(120,135,155,.55)"; cx.lineWidth = 1; cx.beginPath(); for (let x = -9; x <= 9; x += 6) { cx.moveTo(x, -18 + j); cx.lineTo(x, 14 + j); } for (let y = -14; y <= 12; y += 6) { cx.moveTo(-12, y + j); cx.lineTo(12, y + j); } cx.stroke();
  // 손잡이(뒤쪽) — 빨간 손잡이
  cx.fillStyle = "#e5484d"; rr(cx, -15, 17, 30, 5, 2.5); cx.fill(); cx.fillStyle = "#8f9bab"; cx.fillRect(-13, 15, 2, 3); cx.fillRect(11, 15, 2, 3);
  // 짐 (최대 8개, 빠르게 꺾으면 기울어 보임)
  const n = Math.min(P.MAX_LOAD_DRAW, c.load.length);
  for (let i = 0; i < n; i++) { const col = i % 2, row = (i / 2) | 0, lean = c.tilt * (2 + row * 1.5) + Math.sin(performance.now() / 70) * cartJolt * 2; cx.save(); cx.translate(-6 + col * 12 + lean, 8 - row * 8 + j); cx.rotate(-(c.a + Math.PI / 2)); drawEmo(M.ITEMS[c.load[i]].e, 0, 0, 14); cx.restore(); }
  cx.restore();
}
function drawIdle() {
  // 메뉴 뒤 배경: 바닥 + 진열대 한 줄
  cx.fillStyle = floorPattern(); cx.fillRect(0, 0, vw, vh);
}

// ───────── 겹 화면 (키트) ─────────
function openOv(html, cls) { const o = $("ov"); o.className = "ui-screen " + (cls || ""); $("box").innerHTML = html; o.hidden = false; o.scrollTop = 0; }
function closeOv() { $("ov").hidden = true; }
const muteBtn = () => `<button class="ui-btn icon" id="muteBtn" aria-label="${save.mute ? "소리 켜기" : "소리 끄기"}" aria-pressed="${!!save.mute}">${I(save.mute ? "volume-x" : "volume-2")}</button>`;
function bindMute() { const b = $("muteBtn"); if (!b) return; b.onclick = () => { SFX.init(); save.mute = !save.mute; persist(); SFX.setMute(save.mute); b.innerHTML = I(save.mute ? "volume-x" : "volume-2"); b.setAttribute("aria-label", save.mute ? "소리 켜기" : "소리 끄기"); b.setAttribute("aria-pressed", String(save.mute)); if (!save.mute) SFX.tap(); }; }
let heroImg = null;
function hero() {
  if (heroImg) return heroImg;
  const c = document.createElement("canvas"); c.width = c.height = 144; const g = c.getContext("2d"); g.scale(2, 2); g.translate(0, 3);
  g.fillStyle = "rgba(0,0,0,.12)"; g.beginPath(); g.ellipse(38, 62, 28, 5, 0, 0, 6.29); g.fill();
  g.strokeStyle = "#7d8899"; g.lineWidth = 3; g.lineCap = "round"; g.beginPath(); g.moveTo(6, 16); g.lineTo(14, 16); g.lineTo(22, 48); g.lineTo(58, 48); g.stroke();
  g.fillStyle = "#e5484d"; g.fillRect(2, 13, 8, 5);
  g.fillStyle = "#dfe6ef"; g.beginPath(); g.moveTo(14, 22); g.lineTo(66, 22); g.lineTo(60, 44); g.lineTo(20, 44); g.closePath(); g.fill(); g.strokeStyle = "#8f9bab"; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = "rgba(120,135,155,.6)"; g.lineWidth = 1; g.beginPath(); for (let x = 22; x < 62; x += 7) { g.moveTo(x, 22); g.lineTo(x - 1, 44); } g.moveTo(16, 33); g.lineTo(63, 33); g.stroke();
  g.fillStyle = "#2b2f3a"; for (const x of [24, 54]) { g.beginPath(); g.arc(x, 56, 4.5, 0, 6.29); g.fill(); }
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = "15px " + FONT;
  [["🎁", 27, 18], ["🍎", 41, 16], ["🥩", 55, 18], ["🍐", 34, 9], ["🥫", 49, 8]].forEach(([e, x, y]) => g.fillText(e, x, y + 2));
  heroImg = c.toDataURL(); return heroImg;
}
function menu() {
  mode = "menu"; S = null; bot = null; SFX.bgm(false); $("hud").hidden = true; $("hand").hidden = true; $("card").hidden = true; card = null;
  const cur = Math.min(8, save.open);
  const cells = M.LEVELS.map(L => {
    const r = save.lv[L.n] || {}, open = L.n <= save.open;
    return open ? `<button class="ui-level${L.n === cur ? " cur" : ""}" data-l="${L.n}" aria-label="${L.n}단계, 별 ${r.stars || 0}${r.medal ? ", 대참사 메달" : ""}">${L.n}${UI.stars(r.stars || 0)}${r.medal ? `<span class="g-medal" aria-hidden="true">💥</span>` : ""}</button>`
      : `<button class="ui-level lock" disabled aria-label="${L.n}단계 잠김">${I("lock")}</button>`;
  }).join("");
  openOv(`<div class="g-top ui-enter">${muteBtn()}<span class="ui-spacer"></span><span class="ui-chip" aria-label="모은 별">${I("star")}<span class="ui-num">${starSum()}/24</span></span></div>
    <div class="ui-col ui-center ui-enter"><img class="g-hero" src="${hero()}" alt=""><h1 class="ui-title">명절 마트 카트</h1><p class="ui-sub">목록 쓸어 담고 계산대로</p></div>
    <div class="ui-levels g-levels ui-enter-2">${cells}</div>
    <button class="ui-btn primary ui-enter-3" id="go">${I("play", "lg")}${cur}단계 시작</button>`);
  $("go").onclick = () => { SFX.init(); SFX.tap(); startLevel(cur); };
  $("box").querySelectorAll(".ui-level[data-l]").forEach(b => b.onclick = () => { SFX.init(); SFX.tap(); startLevel(+b.dataset.l); });
  bindMute();
}
function togglePause() {
  if (!S || S.done || mode !== "play") return;
  paused = !paused; stick.on = false; keys.clear();
  if (paused) {
    openOv(`<div class="ui-col ui-center"><h2 class="ui-h">일시정지</h2>
      <button class="ui-btn primary" id="resume">${I("play", "lg")}계속</button>
      <div class="ui-row"><button class="ui-btn" id="restart">${I("rotate-ccw")}다시</button><button class="ui-btn" id="home">${I("menu")}단계</button>${muteBtn()}</div></div>`, "dim");
    $("resume").onclick = () => togglePause();
    $("restart").onclick = () => { quitRun("reset"); startLevel(level, { noCard: true }); };
    $("home").onclick = () => { quitRun("quit"); $("hud").hidden = true; menu(); };
    bindMute(); SFX.bgm(false);
  } else { closeOv(); if (closingOn) SFX.bgm(true); }
}
function quitRun(why) { if (S && !S.done && S.t >= 1) emit("fail", { level, why, got: S.list.filter(q => q.got).length, need: S.list.length, sec: Math.round(S.t * 10) / 10 }); }
$("pauseBtn").onclick = () => { SFX.init(); togglePause(); };

// ───────── 판 끝 → 영수증 ─────────
function onDone() {
  endShown = true; SFX.drive(0, 0, false); stick.on = false;
  const r = S.res, prev = Object.assign({}, save.lv[level] || {}), prevStars = starSum();
  if (r.win) {
    const cur = save.lv[level] || {};
    save.lv[level] = { stars: Math.max(cur.stars || 0, r.stars), best: cur.best ? Math.min(cur.best, r.sec) : r.sec, chaos: Math.max(cur.chaos || 0, r.chaos), medal: !!(cur.medal || r.medal) };
    if (level < 8) save.open = Math.max(save.open, level + 1);
    persist();
    emit("level_clear", { level, sec: r.sec, stars: r.stars, chaos: r.chaos, damages: r.damages, spills: r.spills, medal: r.medal });
  } else emit("fail", { level, why: "closed", got: r.got, need: r.need, sec: r.sec });
  if (AUTO) { document.title = `AUTOPLAY ${AUTO} L${level} ${r.win ? "WIN" : "FAIL"} ${r.sec}s ★${r.stars} 💥${r.chaos}`; }
  setTimeout(() => showReceipt(r, prev, prevStars), r.win ? 700 : 900);
}
function grewLine(r, prev, prevStars) {
  if (!r.win) return "";
  if (prev.best && r.sec < prev.best) return `${I("clock")}<span class="ui-num">${prev.best.toFixed(1)}초 → ${r.sec.toFixed(1)}초</span>`;
  const now = starSum(); if (now > prevStars) return `${I("star")}<span class="ui-num">별 ${prevStars} → ${now}</span>`;
  if (r.chaos > (prev.chaos || 0) && prev.chaos != null) return `<span class="ui-em">💥</span><span>난장판 ${r.chaos} 최고!</span>`;
  if (level < 8) { const nw = CARD[M.LEVELS[level].nw]; return `${I("play")}<span class="ui-num">${level + 1}단계</span><span class="ui-em">${nw.e}</span>`; }
  return "";
}
function showReceipt(r, prev, prevStars) {
  if (mode !== "play") return;
  mode = "result"; $("hud").hidden = true;
  const rc = M.receipt(S);
  const rows = rc.lines.map(l => `<div class="g-r${l.got ? "" : " miss"}"><span class="ui-em">${l.e}</span><span class="g-rn">${l.n}</span><span class="g-rv ui-num">${l.got ? fmt(l.p) : "—"}</span></div>`)
    .concat(rc.dmg.length ? [`<div class="g-cut"></div>`] : [])
    .concat(rc.dmg.map(d => `<div class="g-r dmg"><span class="ui-em">${d.e}</span><span class="g-rn">${d.n} ×${d.q}</span><span class="g-rv ui-num">${fmt(d.p)}</span></div>`))
    .concat([`<div class="g-cut"></div>`, `<div class="g-r tot"><span class="g-rn">합계</span><span class="g-rv ui-num">${fmt(rc.total)}P</span></div>`,
      `<div class="g-r sm"><span>${I("clock", "sm")}<span class="ui-num">${r.sec.toFixed(1)}초</span></span><span class="ui-spacer"></span><span><span class="g-em-s">💥</span><span class="ui-num">${r.chaos}</span></span></div>`]);
  const next = r.win && level < 8;
  const grew = grewLine(r, prev, prevStars);
  openOv(`<div class="ui-col ui-center g-res">
      <div class="g-receipt" id="rcpt"><div class="g-rh"><b>영수증</b><span class="ui-num">${level}단계</span></div><div id="rlines"></div>
        <div class="g-stamps"><div id="rst" class="g-stars-st">${r.win ? UI.stars(r.stars, 3, "big") : ""}</div>${r.win ? "" : `<div class="g-stamp closed">마감</div>`}${r.medal ? `<div class="g-stamp chaos" id="rmd">대참사</div>` : ""}</div></div>
      <div class="g-side">${grew ? `<p class="g-grew ui-enter-3">${grew}</p>` : ""}
      <div class="ui-row g-actions">${next ? `<button class="ui-btn icon" id="again" aria-label="다시">${I("rotate-ccw")}</button><button class="ui-btn primary" id="next">${I("play", "lg")}다음</button>` : `<button class="ui-btn primary" id="again">${I("rotate-ccw", "lg")}다시</button>`}<button class="ui-btn icon" id="toMenu" aria-label="단계 고르기">${I("menu")}</button></div></div>
    </div>`, "g-resov");
  const box = $("rlines"); let i = 0;
  const stars = $("rst"); if (stars && r.win) stars.style.visibility = "hidden";
  const md = $("rmd"); if (md) md.style.visibility = "hidden";
  const tick = () => {
    if (mode !== "result" || !box.isConnected) return;
    if (i < rows.length) { box.insertAdjacentHTML("beforeend", rows[i]); const el = box.lastElementChild; el.classList.add("g-in"); if (!el.classList.contains("g-cut")) SFX.print(); i++; setTimeout(tick, JUICE ? 110 : 0); return; }
    SFX.tear(); const rc2 = $("rcpt"); if (rc2) rc2.scrollTop = rc2.scrollHeight;
    if (stars && r.win) { stars.style.visibility = ""; stars.classList.add("g-slam"); SFX.stamp(); if (GF && JUICE) GF.stars(stars, { step: 160 }); }
    if (md) setTimeout(() => { md.style.visibility = ""; md.classList.add("g-slam"); SFX.stamp(); vib(30); }, JUICE ? 450 : 0);
  };
  setTimeout(tick, JUICE ? 150 : 0);
  if ($("next")) $("next").onclick = () => { SFX.tap(); startLevel(level + 1); };
  $("again").onclick = () => { SFX.tap(); startLevel(level, { noCard: true }); };
  $("toMenu").onclick = () => { SFX.tap(); menu(); };
}

// ───────── 시작 ─────────
resize();
requestAnimationFrame(frame);
if (SELFTEST) setTimeout(selftest, 0);
else if (QS.has("hudcheck")) { /* selftest 화면 검사용 창 */ }
else if (AUTO || QS.has("level")) startLevel(M.clamp(+QS.get("level") || 1, 1, 8));
else menu();
