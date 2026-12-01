// G040 잿불 원정대 v2 — 2D 캔버스 화면 (외부 라이브러리 없음). build.mjs 가 이 파일을 game/index.html 에 그대로 넣는다
// 판·규칙은 logic 구간이 맡고, 여기는 '보이는 것'만.
//   논리 화면: 높이 540 고정, 너비 = 540 × 화면비. 세계 x 1 = 1.6px, 깊이 z 1 = 1.3px(앞 z0 → y 506), 높이 y 1 = 1.6px 위
//   캐릭터 = 종이 인형(관절마다 부품 그림). 그림은 art/manifest.json(빌드 때 window.G040_ART 로 들어옴) → 없으면 코드가 칠한 자리표시 그림
//   마법 = 큰 효과(자리표시는 코드로, 시트가 있으면 시트 프레임으로). 시전 때 잠깐 멈춤(판 규칙 S.freeze) + 시전자 둘레만 어둡게(화면 전체 번쩍임 없음)
//   성능: 모든 부품·배경은 처음에 한 번 캔버스로 굽고 매 프레임은 drawImage 만. 필터·shadowBlur 안 씀. 입자 CPU 풀 300(가볍게 150)
(function () {
"use strict";
const GV = { ok: false, err: "" };
const LH = 540, KX = 1.6, KZ = 1.3, KY = 1.6, GY0 = 506;   // 2.1: 깊이 띠를 넓힘(1.1 → 1.3) — 무리가 앞뒤로 퍼져 보이게
let cv, cx, LW = 960, VS = 1, PR = 1, lite = false, now = 0, simT = 0, camX = 0, camShake = 0, draws = 0, frameNo = 0, NJ = false;
const ART = { man: null, img: {}, ready: false };
const D2R = Math.PI / 180, lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = k => k * k * (3 - 2 * k), sat = k => k < 0 ? 0 : k > 1 ? 1 : k;
function mk(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return [c, c.getContext("2d")]; }
function rnd(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
const sx = x => (x - camX) * KX + LW / 2, gy = z => GY0 - z * KZ;

// ───────── 그림 불러오기 (manifest + base64) ─────────
function loadArt() {
  const A = window.G040_ART; if (!A || !A.manifest) { ART.ready = true; return Promise.resolve(); }
  ART.man = A.manifest; const jobs = [];
  for (const k in A.img) jobs.push(new Promise(res => { const im = new Image(); im.onload = () => { ART.img[k] = im; res(); }; im.onerror = () => res(); im.src = A.img[k]; }));
  return Promise.all(jobs).then(() => { ART.ready = true; });
}
const artImg = f => f && ART.img[f] || null;

// ───────── 자리표시 그림 붓 (평평하게 칠한 벡터 + 어두운 외곽선 + 위 하이라이트) ─────────
function grad(x, x0, y0, x1, y1, stops) { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; }
function shape(x, path, fill, line, lw) { x.beginPath(); path(x); x.closePath(); x.fillStyle = fill; x.fill(); if (line) { x.lineWidth = lw || 4; x.strokeStyle = line; x.lineJoin = "round"; x.stroke(); } }
function capsule(x, cx0, y0, w0, w1, len, fill, line) {   // 위 폭 w0 → 아래 폭 w1, 아래로 len
  shape(x, p => { p.moveTo(cx0 - w0 / 2, y0); p.quadraticCurveTo(cx0 - w0 / 2 - 2, y0 + len * .5, cx0 - w1 / 2, y0 + len); p.arc(cx0, y0 + len, w1 / 2, Math.PI, 0, true); p.quadraticCurveTo(cx0 + w0 / 2 + 2, y0 + len * .5, cx0 + w0 / 2, y0); p.arc(cx0, y0, w0 / 2, 0, Math.PI, true); }, fill, line, 4);
}
function hl(x, x0, y0, x1, y1, col, w) { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.strokeStyle = col; x.lineWidth = w || 3; x.lineCap = "round"; x.stroke(); }
function shade(c, k) { const n = parseInt(c.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return "#" + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1); }

// 사람형 기본 관절 (ART_SPEC 1-1, 2배 기준 픽셀)
const HUMAN = {
  head: { w: 140, h: 150, pivot: [70, 140] },
  torso: { w: 150, h: 190, pivot: [75, 180], joints: { neck: [75, 12], shoulder_front: [105, 30], shoulder_back: [48, 30] } },
  pelvis: { w: 130, h: 70, pivot: [65, 14], joints: { hip_front: [85, 40], hip_back: [45, 40] } },
  arm_upper: { w: 54, h: 120, pivot: [27, 12], joints: { end: [27, 108] } },
  arm_lower: { w: 48, h: 112, pivot: [24, 12], joints: { end: [24, 100] } },
  hand: { w: 48, h: 48, pivot: [24, 12], joints: { grip: [24, 32] } },
  leg_upper: { w: 62, h: 124, pivot: [31, 12], joints: { end: [31, 112] } },
  leg_lower: { w: 56, h: 120, pivot: [28, 12], joints: { end: [28, 108] } },
  foot: { w: 84, h: 40, pivot: [22, 12] },
  cape: { w: 140, h: 230, pivot: [70, 14] },
};
// 캐릭터별 색·모양 (자리표시 그림)
const LOOK = {
  hero_iron: { skin: "#e8b08a", a: "#8ea4bc", a2: "#4e5e74", cloth: "#b8392e", gold: "#e3b34a", boot: "#4a3a30", hair: "#6a4a30", helm: 1, plume: "#d83a2e", cape: "#a8302a", weapon: "hammer", off: "shield", offFront: 1, bulk: 1.18, h: 184 },
  hero_gale: { skin: "#f0c09a", a: "#7a5434", a2: "#4a321e", cloth: "#3f8a5a", gold: "#c8a060", boot: "#3a2a1c", hair: "#8a5a2a", hood: "#2f7a4c", cape: "#2c6a44", weapon: "dagger", off: "dagger", bulk: .92, h: 180 },
  hero_star: { skin: "#f6c8a2", a: "#2e3a9e", a2: "#1c2468", cloth: "#4a58d0", gold: "#f0c24a", boot: "#3a2a4a", hair: "#f2d890", hat: "#2e3a9e", robe: 1, weapon: "staff", off: "book", bulk: .95, h: 182 },
  enemy_goblin: { skin: "#3a3034", a: "#2a2226", a2: "#1a1416", cloth: "#7a3a1a", gold: "#ff7a2a", boot: "#1e1618", horn: "#e6d8bc", ember: 1, eye: "#ffd23a", weapon: "club", bulk: 1.05, h: 134 },
  enemy_shroom: { skin: "#efe2c8", a: "#5a7a3a", a2: "#38522a", cloth: "#4a6a30", gold: "#9cf27a", boot: "#5a4030", cap: "#d8462a", weapon: "spore", bulk: .9, h: 148 },
  enemy_armor: { skin: "#2a2a30", a: "#9a6440", a2: "#5a3a26", cloth: "#6a2a20", gold: "#c88a4a", boot: "#3a2618", helm: 2, eye: "#7fe3ff", weapon: "spear", off: "tower", offFront: 1, bulk: 1.25, h: 200 },
  boss_witch: { skin: "#e6ecf6", a: "#9fd8ea", a2: "#4a8aa8", cloth: "#c8f0fa", gold: "#bff4ff", boot: "#6aa8c8", hair: "#e8f4ff", crown: 1, robe: 1, weapon: "crystal", bulk: 1, h: 228 },
};
function paintHuman(L, part, side) {
  const P = HUMAN[part.replace(/_(front|back)$/, "")] || HUMAN[part], back = side === "back";
  const [c, x] = mk(P.w, P.h), O = "#1c1420", dk = k => shade(k, back ? -.28 : 0);
  const A = dk(L.a), A2 = dk(L.a2), SK = dk(L.skin), CL = dk(L.cloth), B = L.bulk;
  if (part === "head") {
    if (L.cap) { shape(x, p => p.ellipse(70, 70, 66, 44, 0, 0, Math.PI * 2), grad(x, 20, 30, 120, 110, [shade(L.cap, .25), L.cap, shade(L.cap, -.35)]), O); for (const [a, b, r] of [[40, 60, 9], [80, 44, 11], [104, 74, 8], [60, 88, 6]]) shape(x, p => p.ellipse(a, b, r, r * .8, 0, 0, 7), "#fff4e0", null);
      capsule(x, 70, 100, 50, 44, 26, grad(x, 40, 100, 100, 140, [SK, shade(SK, -.25)]), O); shape(x, p => p.ellipse(92, 116, 5, 7, 0, 0, 7), "#1a1010"); return c; }
    shape(x, p => p.ellipse(72, 88, 40, 46, 0, 0, Math.PI * 2), grad(x, 40, 50, 110, 130, [shade(SK, .2), SK, shade(SK, -.3)]), O);   // 얼굴
    if (L.ember) { shape(x, p => p.ellipse(72, 86, 46, 50, 0, 0, 7), grad(x, 30, 40, 110, 130, [shade(L.skin, .2), L.skin, "#141012"]), O); hl(x, 52, 92, 64, 104, "#ff7a2a", 4); hl(x, 84, 70, 96, 78, "#ff9a3a", 3);
      shape(x, p => { p.moveTo(56, 48); p.lineTo(44, 4); p.lineTo(70, 44); }, L.horn, O, 3); shape(x, p => { p.moveTo(84, 46); p.lineTo(100, 8); p.lineTo(98, 50); }, shade(L.horn, -.15), O, 3);
      shape(x, p => p.ellipse(96, 80, 9, 7, 0, 0, 7), L.eye, "#6a2a00", 2); shape(x, p => p.ellipse(110, 82, 6, 5, 0, 0, 7), L.eye, "#6a2a00", 2);
      shape(x, p => { p.moveTo(86, 108); p.lineTo(116, 104); p.lineTo(112, 116); p.lineTo(90, 118); }, "#2a0a08", O, 2); for (let i = 0; i < 4; i++) shape(x, p => { p.moveTo(90 + i * 6, 107); p.lineTo(93 + i * 6, 113); p.lineTo(96 + i * 6, 106); }, L.horn, null); return c; }
    // 눈·코·입 (오른쪽 3/4)
    shape(x, p => p.ellipse(96, 86, 6, 8, 0, 0, 7), "#ffffff", O, 2); shape(x, p => p.ellipse(98, 87, 3.5, 5, 0, 0, 7), L.helm === 2 ? L.eye : "#2a2040"); shape(x, p => p.ellipse(76, 86, 4, 6, 0, 0, 7), "#ffffff", O, 2); shape(x, p => p.ellipse(77, 87, 2, 4, 0, 0, 7), "#2a2040");
    hl(x, 110, 96, 114, 106, shade(SK, -.35), 3); hl(x, 92, 116, 104, 115, "#9a4a3a", 3);
    if (L.helm === 1) { shape(x, p => { p.moveTo(26, 96); p.quadraticCurveTo(24, 30, 72, 30); p.quadraticCurveTo(122, 30, 118, 80); p.lineTo(116, 74); p.lineTo(84, 74); p.lineTo(84, 100); p.lineTo(60, 112); p.lineTo(30, 112); }, grad(x, 20, 30, 120, 110, ["#e8f2ff", L.a, L.a2]), O, 5);
      shape(x, p => { p.moveTo(56, 34); p.quadraticCurveTo(40, -6, 4, 14); p.quadraticCurveTo(30, 20, 46, 40); }, grad(x, 0, 0, 60, 40, [shade(L.plume, .3), L.plume]), O, 3); hl(x, 40, 50, 90, 44, "#ffffff", 3); hl(x, 86, 76, 116, 76, L.a2, 4); }
    else if (L.helm === 2) { shape(x, p => { p.moveTo(24, 120); p.lineTo(26, 40); p.quadraticCurveTo(72, 16, 120, 40); p.lineTo(124, 120); }, grad(x, 20, 30, 120, 120, [shade(L.a, .3), L.a, L.a2]), O, 5); shape(x, p => { p.rect(70, 78, 54, 10); }, "#0c1418", null); shape(x, p => p.rect(92, 80, 26, 6), L.eye, null); hl(x, 40, 60, 40, 108, shade(L.a, .45), 4); }
    else if (L.hood) { shape(x, p => { p.moveTo(20, 130); p.quadraticCurveTo(6, 40, 60, 26); p.quadraticCurveTo(30, 0, 2, 8); p.quadraticCurveTo(110, 4, 122, 70); p.lineTo(112, 74); p.quadraticCurveTo(96, 44, 66, 56); p.quadraticCurveTo(58, 100, 70, 136); }, grad(x, 10, 10, 120, 130, [shade(L.hood, .3), L.hood, shade(L.hood, -.4)]), O, 4); hl(x, 30, 50, 52, 36, shade(L.hood, .5), 3); }
    else if (L.hat) { shape(x, p => { p.moveTo(14, 66); p.quadraticCurveTo(70, 50, 132, 64); p.quadraticCurveTo(70, 80, 14, 66); }, grad(x, 0, 50, 140, 80, [shade(L.hat, .3), L.hat, shade(L.hat, -.4)]), O, 4); shape(x, p => { p.moveTo(34, 62); p.quadraticCurveTo(40, 10, 10, 2); p.quadraticCurveTo(70, 4, 106, 60); }, grad(x, 0, 0, 110, 60, [shade(L.hat, .35), L.hat, shade(L.hat, -.3)]), O, 4); shape(x, p => p.rect(36, 52, 64, 8), L.gold, O, 2); shape(x, p => { const cx0 = 70, cy0 = 56; for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9, a = i / 10 * Math.PI * 2 - Math.PI / 2; i ? p.lineTo(cx0 + Math.cos(a) * r, cy0 + Math.sin(a) * r) : p.moveTo(cx0 + Math.cos(a) * r, cy0 + Math.sin(a) * r); } }, "#fff3a8", "#8a5a10", 2);
      shape(x, p => { p.moveTo(30, 70); p.quadraticCurveTo(26, 110, 44, 120); p.quadraticCurveTo(40, 90, 56, 74); }, L.hair, O, 3); }
    else if (L.crown) { shape(x, p => { p.moveTo(24, 100); p.quadraticCurveTo(14, 40, 70, 36); p.quadraticCurveTo(120, 40, 116, 72); p.lineTo(90, 66); p.quadraticCurveTo(50, 70, 40, 130); }, grad(x, 0, 30, 120, 130, ["#ffffff", L.hair, "#a8c8e0"]), O, 3);
      for (const [a, h] of [[44, 50], [66, 64], [88, 52]]) shape(x, p => { p.moveTo(a - 8, 40); p.lineTo(a, 40 - h); p.lineTo(a + 8, 40); }, grad(x, a - 8, 0, a + 8, 40, ["#ffffff", "#7fe3ff", "#3a8ab0"]), "#2a4a6a", 2); }
    else shape(x, p => { p.moveTo(26, 104); p.quadraticCurveTo(14, 36, 72, 34); p.quadraticCurveTo(118, 34, 118, 66); p.quadraticCurveTo(90, 52, 70, 66); p.quadraticCurveTo(52, 80, 50, 118); }, grad(x, 20, 30, 120, 110, [shade(L.hair, .25), L.hair, shade(L.hair, -.35)]), O, 3);
    return c;
  }
  if (part === "torso") {
    const w0 = 64 * B, w1 = 48 * B;
    if (L.robe) { shape(x, p => { p.moveTo(75 - w0, 26); p.quadraticCurveTo(75, 8, 75 + w0, 26); p.lineTo(75 + w1, 186); p.lineTo(75 - w1, 186); }, grad(x, 0, 0, 150, 190, [shade(L.a, .3), L.a, L.a2]), O, 5); hl(x, 75, 30, 75, 180, L.gold, 6); shape(x, p => p.ellipse(75, 34, 34, 14, 0, 0, 7), L.robe && L.crown ? "#ffffff" : "#f2f2ff", O, 3); hl(x, 52, 40, 48, 170, shade(L.a, .4), 4); return c; }
    shape(x, p => { p.moveTo(75 - w0, 30); p.quadraticCurveTo(75, 4, 75 + w0, 30); p.lineTo(75 + w1 * 1.1, 120); p.lineTo(75 + w1, 186); p.lineTo(75 - w1, 186); p.lineTo(75 - w1 * 1.1, 120); }, grad(x, 0, 0, 150, 190, [shade(CL, .2), CL, shade(CL, -.4)]), O, 5);
    if (L.ember) { for (const [a, b, d, e] of [[60, 70, 80, 100], [90, 60, 84, 90], [70, 130, 90, 150]]) hl(x, a, b, d, e, "#ff7a2a", 5); hl(x, 66, 110, 86, 104, "#ffd04a", 3); return c; }
    if (L.helm || L.hood) { shape(x, p => { p.moveTo(75 - w0 * .9, 36); p.quadraticCurveTo(75, 18, 75 + w0 * .9, 36); p.lineTo(75 + w1, 130); p.quadraticCurveTo(75, 146, 75 - w1, 130); }, grad(x, 20, 20, 130, 140, [shade(A, .45), A, A2]), O, 4); hl(x, 50, 50, 56, 116, shade(A, .6), 4); hl(x, 75, 40, 75, 136, A2, 3); }
    shape(x, p => p.rect(75 - w1, 136, w1 * 2, 18), shade(L.boot, .1), O, 3); shape(x, p => p.rect(68, 134, 16, 22), L.gold, O, 2);
    return c;
  }
  if (part === "pelvis") { shape(x, p => { p.moveTo(20, 10); p.lineTo(110, 10); p.lineTo(118, 60); p.lineTo(12, 60); }, grad(x, 0, 0, 130, 70, [shade(CL, .1), CL, shade(CL, -.45)]), O, 4); if (L.robe) shape(x, p => { p.moveTo(14, 8); p.lineTo(116, 8); p.lineTo(124, 66); p.lineTo(6, 66); }, grad(x, 0, 0, 130, 70, [shade(L.a, .2), L.a, L.a2]), O, 4); return c; }
  if (part === "arm_upper") { if (L.robe) capsule(x, 27, 12, 40, 34, 96, grad(x, 0, 0, 54, 120, [shade(L.a, .25), L.a, L.a2]), O); else { capsule(x, 27, 12, 34 * B, 30 * B, 96, grad(x, 0, 0, 54, 120, [shade(SK, .15), SK, shade(SK, -.3)]), O); if (L.helm || L.hood) shape(x, p => p.ellipse(27, 22, 26 * B, 22, 0, 0, 7), grad(x, 0, 0, 54, 44, [shade(A, .5), A, A2]), O, 4); } return c; }
  if (part === "arm_lower") { capsule(x, 24, 12, 30 * B, 26 * B, 88, grad(x, 0, 0, 48, 112, [shade(SK, .15), SK, shade(SK, -.3)]), O); if (L.helm || L.robe) capsule(x, 24, 40, 34 * B, 30 * B, 56, grad(x, 0, 30, 48, 112, [shade(L.robe ? L.a : A, .4), L.robe ? L.a : A, L.robe ? L.a2 : A2]), O); if (L.ember) hl(x, 20, 40, 26, 70, "#ff7a2a", 3); return c; }
  if (part === "hand") { shape(x, p => p.ellipse(24, 26, 16 * B, 15, 0, 0, 7), grad(x, 8, 10, 40, 42, [shade(SK, .2), SK, shade(SK, -.3)]), O, 3); return c; }
  if (part === "leg_upper") { capsule(x, 31, 12, 44 * B, 36 * B, 100, grad(x, 0, 0, 62, 124, [shade(L.robe ? L.a2 : CL, .15), L.robe ? L.a2 : CL, shade(L.robe ? L.a2 : CL, -.4)]), O); if (L.helm) shape(x, p => p.ellipse(31, 104, 20, 14, 0, 0, 7), grad(x, 10, 90, 50, 118, [shade(A, .5), A, A2]), O, 3); return c; }
  if (part === "leg_lower") { capsule(x, 28, 12, 34 * B, 30 * B, 96, grad(x, 0, 0, 56, 120, [shade(L.boot, .3), L.boot, shade(L.boot, -.4)]), O); if (L.helm) capsule(x, 28, 16, 38 * B, 32 * B, 60, grad(x, 0, 10, 56, 80, [shade(A, .5), A, A2]), O); return c; }
  if (part === "foot") { shape(x, p => { p.moveTo(8, 6); p.lineTo(40, 6); p.quadraticCurveTo(78, 12, 80, 34); p.lineTo(4, 34); }, grad(x, 0, 0, 84, 40, [shade(L.boot, .25), L.boot, shade(L.boot, -.4)]), O, 4); return c; }
  if (part === "cape") { shape(x, p => { p.moveTo(40, 10); p.lineTo(100, 10); p.quadraticCurveTo(130, 120, 120, 224); p.lineTo(70, 210); p.lineTo(20, 226); p.quadraticCurveTo(10, 120, 40, 10); }, grad(x, 0, 0, 140, 230, [shade(L.cape, .1), L.cape, shade(L.cape, -.45)]), O, 4); return c; }
  return c;
}
function paintWeapon(kind, L) {
  const O = "#1c1420"; let c, x, pivot;
  if (kind === "hammer") { [c, x] = mk(110, 300); pivot = [55, 250]; capsule(x, 55, 70, 12, 12, 220, grad(x, 45, 0, 65, 0, ["#a07040", "#6a4420", "#3a2410"]), O); shape(x, p => { p.rect(8, 10, 94, 66); }, grad(x, 0, 0, 110, 80, ["#e8f0f8", "#9aa8b8", "#4a5868"]), O, 5); shape(x, p => p.rect(8, 34, 94, 12), L.gold, O, 3); hl(x, 18, 18, 52, 18, "#ffffff", 4); }
  else if (kind === "dagger") { [c, x] = mk(44, 150); pivot = [22, 120]; shape(x, p => { p.moveTo(22, 4); p.lineTo(34, 90); p.lineTo(10, 90); }, grad(x, 0, 0, 44, 90, ["#ffffff", "#c8d8e0", "#6a7a88"]), O, 3); shape(x, p => p.rect(4, 90, 36, 10), L.gold, O, 3); capsule(x, 22, 100, 12, 10, 36, "#5a3a22", O); }
  else if (kind === "staff") { [c, x] = mk(70, 360); pivot = [35, 250]; capsule(x, 35, 60, 10, 12, 290, grad(x, 25, 0, 45, 0, ["#b07a44", "#7a4a22", "#4a2a12"]), O); shape(x, p => p.ellipse(35, 40, 26, 30, 0, 0, 7), grad(x, 10, 10, 60, 70, ["#ffffff", "#fff0a0", "#ffb43a"]), "#8a5a10", 4); for (const a of [-1, 1]) shape(x, p => { p.moveTo(35 + a * 20, 60); p.quadraticCurveTo(35 + a * 34, 30, 35 + a * 12, 6); p.lineTo(35 + a * 10, 14); p.quadraticCurveTo(35 + a * 24, 34, 35 + a * 12, 62); }, L.gold, O, 2); }
  else if (kind === "club") { [c, x] = mk(70, 180); pivot = [35, 160]; shape(x, p => { p.moveTo(26, 176); p.lineTo(18, 60); p.quadraticCurveTo(10, 6, 36, 4); p.quadraticCurveTo(64, 6, 54, 60); p.lineTo(44, 176); }, grad(x, 0, 0, 70, 180, ["#9a6a3a", "#6a4220", "#3a2210"]), O, 4); hl(x, 30, 30, 36, 50, "#ff7a2a", 5); hl(x, 46, 70, 42, 90, "#ffb43a", 4); }
  else if (kind === "spore") { [c, x] = mk(50, 220); pivot = [25, 190]; capsule(x, 25, 40, 8, 8, 176, "#6a4a2a", O); shape(x, p => p.ellipse(25, 28, 22, 22, 0, 0, 7), grad(x, 5, 5, 45, 50, ["#eaffc8", "#9cf27a", "#4a8a2a"]), "#2a4a1a", 3); }
  else if (kind === "spear") { [c, x] = mk(60, 380); pivot = [30, 300]; capsule(x, 30, 50, 9, 9, 324, grad(x, 22, 0, 38, 0, ["#8a5a32", "#5a3a20", "#3a2412"]), O); shape(x, p => { p.moveTo(30, 0); p.lineTo(46, 60); p.lineTo(14, 60); }, grad(x, 0, 0, 60, 60, ["#e8f0f0", "#9aa8a8", "#5a6868"]), O, 3); }
  else if (kind === "crystal") { [c, x] = mk(90, 480); pivot = [45, 380]; capsule(x, 45, 90, 10, 10, 380, grad(x, 35, 0, 55, 0, ["#d8f4ff", "#7aa8c8", "#3a5a7a"]), O); shape(x, p => { p.moveTo(45, 0); p.lineTo(78, 60); p.lineTo(45, 110); p.lineTo(12, 60); }, grad(x, 10, 0, 80, 110, ["#ffffff", "#7fe3ff", "#2a7aa8"]), "#1a3a5a", 4); }
  else if (kind === "shield") { [c, x] = mk(170, 170); pivot = [85, 85]; shape(x, p => p.ellipse(85, 85, 78, 80, 0, 0, 7), grad(x, 10, 10, 160, 160, [shade(L.cloth, .3), L.cloth, shade(L.cloth, -.45)]), O, 6); shape(x, p => p.ellipse(85, 85, 78, 80, 0, 0, 7), "rgba(0,0,0,0)", L.gold, 8); shape(x, p => p.ellipse(85, 85, 22, 22, 0, 0, 7), grad(x, 60, 60, 110, 110, ["#fff4c0", L.gold, "#8a5a10"]), O, 4); hl(x, 40, 40, 70, 24, "rgba(255,255,255,.6)", 6); }
  else if (kind === "tower") { [c, x] = mk(120, 220); pivot = [60, 110]; shape(x, p => { p.moveTo(10, 10); p.lineTo(110, 10); p.lineTo(110, 170); p.quadraticCurveTo(60, 214, 10, 170); }, grad(x, 0, 0, 120, 220, ["#b88050", "#8a5a32", "#4a2a14"]), O, 6); hl(x, 20, 40, 100, 40, "#c8a070", 6); hl(x, 20, 120, 100, 120, "#5a3a1a", 6); }
  else if (kind === "book") { [c, x] = mk(90, 90); pivot = [45, 45]; shape(x, p => p.rect(10, 16, 70, 60), grad(x, 0, 0, 90, 90, ["#8a3a8a", "#5a1e5a", "#30102a"]), O, 4); shape(x, p => p.rect(16, 20, 56, 50), "#f8f0d8", null); hl(x, 44, 20, 44, 70, "#c8b890", 3); shape(x, p => p.ellipse(56, 44, 8, 8, 0, 0, 7), "#ffe07a", "#8a5a10", 2); }
  else { [c, x] = mk(10, 10); pivot = [5, 5]; }
  return { img: c, pivot, w: c.width, h: c.height };
}

// ───────── 인형 (뼈대 + 부품) ─────────
// 뼈 정의: [이름, 부모, 부모의 관절 이름, 부품, 방향(+1 위를 향한 부품 / −1 아래로 늘어진 부품), 그리는 층]
const HUMAN_BONES = [
  ["pelvis", null, null, "pelvis", 1, 40],
  ["torso", "pelvis", "pivot", "torso", 1, 60],
  ["head", "torso", "neck", "head", 1, 70],
  ["cape", "torso", "neck", "cape", -1, 5],
  ["arm_upper_back", "torso", "shoulder_back", "arm_upper", -1, 10], ["arm_lower_back", "arm_upper_back", "end", "arm_lower", -1, 11], ["hand_back", "arm_lower_back", "end", "hand", -1, 12],
  ["offhand", "hand_back", "grip", "offhand", 1, 13],
  ["leg_upper_back", "pelvis", "hip_back", "leg_upper", -1, 20], ["leg_lower_back", "leg_upper_back", "end", "leg_lower", -1, 21], ["foot_back", "leg_lower_back", "end", "foot", -1, 22],
  ["leg_upper_front", "pelvis", "hip_front", "leg_upper", -1, 30], ["leg_lower_front", "leg_upper_front", "end", "leg_lower", -1, 31], ["foot_front", "leg_lower_front", "end", "foot", -1, 32],
  ["arm_upper_front", "torso", "shoulder_front", "arm_upper", -1, 80], ["arm_lower_front", "arm_upper_front", "end", "arm_lower", -1, 81], ["hand_front", "arm_lower_front", "end", "hand", -1, 83], ["weapon", "hand_front", "grip", "weapon", 1, 82],
];
const RIGS = {};
function partFromArt(char, name) {
  const M = ART.man && ART.man.chars && ART.man.chars[char]; const P = M && M.parts && M.parts[name]; if (!P) return null;
  const im = artImg(P.file); if (!im) return null; const base = HUMAN[name.replace(/_(front|back)$/, "")] || {};
  return { img: im, pivot: P.pivot || base.pivot || [im.width / 2, 12], joints: P.joints || base.joints || {}, w: im.width, h: im.height };
}
function buildRig(char) {
  if (RIGS[char]) return RIGS[char];
  const L = LOOK[char], parts = {};
  for (const b of HUMAN_BONES) {
    const nm = b[0], base = b[3]; let p = partFromArt(char, nm);
    if (!p) {
      if (nm === "weapon") { if (!L.weapon) continue; p = paintWeapon(L.weapon, L); p.joints = {}; }
      else if (nm === "offhand") { if (!L.off) continue; p = paintWeapon(L.off, L); p.joints = {}; }
      else if (nm === "cape" && !L.cape) continue;
      else { const D = HUMAN[base]; p = { img: paintHuman(L, base, nm.endsWith("_back") ? "back" : "front"), pivot: D.pivot, joints: D.joints || {}, w: D.w, h: D.h }; }
    }
    parts[nm] = p;
  }
  // 엉덩이 높이 = 다리 길이 (바닥에 발이 닿게)
  const lu = parts.leg_upper_front, ll = parts.leg_lower_front, f = parts.foot_front;
  const hipY = (lu.joints.end ? lu.joints.end[1] - lu.pivot[1] : 100) + (ll.joints.end ? ll.joints.end[1] - ll.pivot[1] : 96) + (f ? f.h - f.pivot[1] - 6 : 22) + 30;
  const height = (ART.man && ART.man.chars && ART.man.chars[char] && ART.man.chars[char].height) || 340;
  const rig = { char, parts, hipY, scale: (L ? L.h : 170) / height, offFront: !!(L && L.offFront), sheets: (ART.man && ART.man.chars && ART.man.chars[char] && ART.man.chars[char].sheets) || {} };
  RIGS[char] = rig; return rig;
}
// 자세: 각도(도), +는 앞으로 / 위로. rx,ry = 몸 전체 이동(원본 픽셀), lean = 몸 전체 기울기
const P0 = { torso: 0, head: 0, cape: 8, arm_upper_front: 10, arm_lower_front: 20, hand_front: 0, weapon: 0, arm_upper_back: -8, arm_lower_back: 10, hand_back: 0, offhand: 0, leg_upper_front: 6, leg_lower_front: -6, foot_front: 0, leg_upper_back: -6, leg_lower_back: -6, foot_back: 0, rx: 0, ry: 0, lean: 0 };
function pz(o) { return Object.assign({}, P0, o); }
const POSE = {
  idle: [pz({ ry: 0 }), pz({ ry: 4, torso: 2, arm_upper_front: 13, cape: 12 })],
  walk: [pz({ leg_upper_front: 28, leg_lower_front: -10, leg_upper_back: -24, leg_lower_back: -30, arm_upper_front: -6, arm_upper_back: 20, ry: -2 }), pz({ leg_upper_front: 4, leg_lower_front: -40, leg_upper_back: 2, leg_lower_back: 0, ry: 6 }), pz({ leg_upper_front: -24, leg_lower_front: -30, leg_upper_back: 28, leg_lower_back: -10, arm_upper_front: 26, arm_upper_back: -20, ry: -2 }), pz({ leg_upper_front: 2, leg_lower_front: 0, leg_upper_back: 4, leg_lower_back: -40, ry: 6 })],
  run: [pz({ torso: 14, leg_upper_front: 50, leg_lower_front: -20, leg_upper_back: -40, leg_lower_back: -60, arm_upper_front: -30, arm_lower_front: 60, arm_upper_back: 40, ry: -6, cape: 40 }), pz({ torso: 14, leg_upper_front: -40, leg_lower_front: -60, leg_upper_back: 50, leg_lower_back: -20, arm_upper_front: 40, arm_lower_front: 40, arm_upper_back: -30, ry: 2, cape: 50 })],
  // 공격: [준비, 때림, 마무리]
  atk0: [pz({ torso: -10, arm_upper_front: -70, arm_lower_front: 40, weapon: -40, leg_upper_front: 20, leg_upper_back: -20 }), pz({ torso: 16, arm_upper_front: 100, arm_lower_front: 10, weapon: 30, leg_upper_front: 30, leg_lower_front: -20, leg_upper_back: -26, rx: 14 }), pz({ torso: 8, arm_upper_front: 70, arm_lower_front: 20, weapon: 20, leg_upper_front: 20, rx: 8 })],
  atk1: [pz({ torso: 10, arm_upper_front: 130, arm_lower_front: 30, weapon: 40 }), pz({ torso: -6, arm_upper_front: -10, arm_lower_front: 30, weapon: -60, rx: 10, leg_upper_front: 24, leg_upper_back: -20 }), pz({ torso: 0, arm_upper_front: 10, arm_lower_front: 30, weapon: -30, rx: 6 })],
  atk2: [pz({ torso: -14, arm_upper_front: 170, arm_lower_front: 10, weapon: 10, arm_upper_back: 150, ry: 6, leg_upper_front: 10 }), pz({ torso: 24, arm_upper_front: 60, arm_lower_front: 10, weapon: 60, arm_upper_back: 50, ry: -10, rx: 20, leg_upper_front: 40, leg_lower_front: -30, leg_upper_back: -30 }), pz({ torso: 20, arm_upper_front: 50, arm_lower_front: 10, weapon: 50, rx: 16, leg_upper_front: 34, leg_upper_back: -26 })],
  cast: [pz({ torso: -8, arm_upper_front: 160, arm_lower_front: 0, weapon: 0, arm_upper_back: 130, arm_lower_back: 20, head: -10, cape: 30 }), pz({ torso: -12, arm_upper_front: 170, arm_lower_front: -10, arm_upper_back: 140, head: -14, ry: -8, cape: 40 })],
  hit: [pz({ torso: -22, head: -18, arm_upper_front: -30, arm_upper_back: -40, rx: -8, leg_upper_front: 16, leg_upper_back: -16 })],
  down: [pz({ lean: -84, ry: 150, torso: -6, head: -10, arm_upper_front: 120, arm_upper_back: 150, leg_upper_front: 20, leg_lower_front: -10 })],
  jump: [pz({ leg_upper_front: 60, leg_lower_front: -90, leg_upper_back: 30, leg_lower_back: -70, arm_upper_front: 40, arm_upper_back: 60, cape: 30 })],
  jatk: [pz({ torso: 20, leg_upper_front: 80, leg_lower_front: -10, leg_upper_back: 20, leg_lower_back: -80, arm_upper_front: 100, weapon: 60, arm_upper_back: -30 })],
  dstab: [pz({ torso: 30, leg_upper_front: 40, leg_lower_front: -80, leg_upper_back: 50, leg_lower_back: -90, arm_upper_front: 170, arm_lower_front: 0, weapon: 180, arm_upper_back: 120 })],
  launch: [pz({ torso: 4, arm_upper_front: -30, weapon: -40, leg_upper_front: 40, leg_lower_front: -40, ry: 10 }), pz({ torso: -10, arm_upper_front: 170, arm_lower_front: 0, weapon: 0, leg_upper_front: 10, ry: -16, rx: 6 })],
  slide: [pz({ lean: -26, ry: 60, torso: -10, leg_upper_front: 84, leg_lower_front: 0, leg_upper_back: 30, leg_lower_back: -60, arm_upper_front: 60, arm_upper_back: -60, rx: 10 })],
  block: [pz({ torso: 6, arm_upper_back: 70, arm_lower_back: 60, offhand: 0, arm_upper_front: 20, leg_upper_front: 24, leg_lower_front: -30, leg_upper_back: -20, ry: 8 })],
  roll: [pz({ lean: 360, ry: 80, leg_upper_front: 100, leg_lower_front: -120, leg_upper_back: 100, leg_lower_back: -120, arm_upper_front: 90, arm_upper_back: 90, torso: 30 })],
  wind: [pz({ torso: -14, arm_upper_front: 160, arm_lower_front: 10, weapon: 20, head: -6, ry: 4, leg_upper_front: 16 })],
  rec: [pz({ torso: 18, arm_upper_front: 70, arm_lower_front: 10, weapon: 50, rx: 10, leg_upper_front: 30, leg_upper_back: -24 })],
  roar: [pz({ torso: -16, head: -20, arm_upper_front: 140, arm_upper_back: 140, arm_lower_front: -30, arm_lower_back: -30 }), pz({ torso: -12, head: -14, arm_upper_front: 150, arm_upper_back: 130 })],
  float: [pz({ arm_upper_front: 30, arm_lower_front: 40, arm_upper_back: -10, ry: 0, leg_upper_front: 10, leg_upper_back: 0 }), pz({ arm_upper_front: 36, arm_lower_front: 50, ry: -8, leg_upper_front: 14 })],
};
function mixPose(a, b, k) { const o = {}; for (const key in a) o[key] = lerp(a[key], b[key] ?? a[key], k); return o; }
function cycle(keys, u) { const n = keys.length, f = ((u % 1) + 1) % 1 * n, i = Math.floor(f); return mixPose(keys[i], keys[(i + 1) % n], ease(f - i)); }
function strike(keys, u, hitAt) { u = sat(u); if (u < hitAt) return mixPose(P0, keys[0], ease(u / hitAt)); const v = (u - hitAt) / (1 - hitAt); return v < .3 ? mixPose(keys[0], keys[1], ease(v / .3)) : mixPose(keys[1], keys[2] || keys[1], ease((v - .3) / .7)); }

// 상태 → 자세
function heroPose(p, H, combo, t) {
  const st = p.st;
  if (st === "walk") return cycle(p.runT > .1 ? POSE.run : POSE.walk, t * (p.runT > .1 ? 2.6 : 1.8));
  if (st === "atk") { const c = combo % 3, d = H.dur[combo] || .3; return strike(POSE["atk" + (combo === H.hits.length - 1 ? 2 : c)], p.stT / d, .42); }
  if (st === "launch") return strike(POSE.launch, p.stT / .34, .3);
  if (st === "slide") return POSE.slide[0];
  if (st === "dstab") return POSE.dstab[0];
  if (st === "jump" || (p.y > 0 && st !== "atk")) return p.jhit ? POSE.jatk[0] : POSE.jump[0];
  if (st === "dash") return POSE.atk0[1];
  if (st === "cast") return cycle(POSE.cast, t * 4);
  if (st === "hurt") return POSE.hit[0];
  if (st === "down" || st === "dead") return POSE.down[0];
  if (st === "getup") return mixPose(POSE.down[0], P0, sat(p.stT / .4));
  if (st === "block") return POSE.block[0];
  if (st === "roll") return Object.assign({}, POSE.roll[0], { lean: -360 * sat(p.stT / .38) });
  return cycle(POSE.idle, t * .8);
}
function enemyPose(e, t, wind) {
  const st = e.dead ? "down" : e.st;
  if (st === "move" || st === "enter" || st === "walk") return cycle(POSE.walk, t * 1.6 + e.id * .37);
  if (st === "wind" || st === "slamW" || st === "throwW" || st === "beamW") return mixPose(P0, POSE.wind[0], ease(sat(e.stT / (wind || .4))));
  if (st === "rec" || st === "slamR" || st === "throwF" || st === "beamF") return POSE.rec[0];
  if (st === "hurt" || st === "stagger") return POSE.hit[0];
  if (st === "down" || st === "air" || st === "sit") return st === "air" ? Object.assign({}, POSE.down[0], { lean: -40 - sat(e.stT * 2) * 40, ry: 60 }) : POSE.down[0];
  if (st === "getup") return mixPose(POSE.down[0], P0, sat(e.stT / .4));
  if (st === "intro" || st === "roar" || st === "summon" || st === "pump" || st === "split" || st === "iceW" || st === "floorW") return cycle(POSE.roar, t * 3);
  if (st === "float" || st === "vanish") return cycle(POSE.float, t * .6);
  return cycle(POSE.idle, t * .8 + e.id * .2);
}
// 인형 그리기: (화면 x, 발바닥 y), 배율, 방향, 자세, 흰 번쩍임
const TM = new Map();
function drawRig(x, rig, X, Y, s, face, pose, o) {
  o = o || {};
  const P = rig.parts, M = TM; M.clear();
  x.save(); x.translate(X, Y); x.scale(face * s, s);
  x.translate(pose.rx, -rig.hipY + pose.ry); x.rotate(pose.lean * D2R);
  // 뼈마다 변환을 구해 층 순서대로 그린다
  const list = [];
  for (const b of HUMAN_BONES) {
    const [nm, par, joint, , dir, layer] = b, part = P[nm]; if (!part) continue;
    let T;
    if (!par) T = new DOMMatrix();
    else { const pm = M.get(par); if (!pm) continue; const pp = P[par]; const j = joint === "pivot" ? pp.pivot : (pp.joints && pp.joints[joint]) || pp.pivot; T = pm.translate(j[0] - pp.pivot[0], j[1] - pp.pivot[1]); }
    T = T.rotate((dir > 0 ? 1 : -1) * (pose[nm] || 0));
    M.set(nm, T);
    let L = layer; if (nm === "offhand" && rig.offFront) L = 75;
    list.push([L, nm, T]);
  }
  list.sort((a, b) => a[0] - b[0]);
  const base = x.getTransform();
  for (const [, nm, T] of list) { const part = P[nm]; x.setTransform(base.multiply(T)); x.drawImage(o.white && part.white ? part.white : part.img, -part.pivot[0], -part.pivot[1]); draws++; }
  x.restore();
}
function whiteOf(img) { const [c, x] = mk(img.width, img.height); x.drawImage(img, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height); return c; }
function prepWhite(rig) { for (const k in rig.parts) { const p = rig.parts[k]; if (!p.white) p.white = whiteOf(p.img); } }

// ───────── 포즈 그림 방식 (1단계 기본): 동작마다 통째 그림 1장 + 코드로 움직임 ─────────
// manifest.chars[c].poses[pose] = { file, bbox:[x,y,w,h], foot:[x,y], height, scale?, flipX? } — import_art.mjs 가 잰다
const ALIAS = { enemy_goblin: ["enemy_charimp", "enemy_goblin"], enemy_hound: ["enemy_ashhound", "enemy_hound"], enemy_shroom: ["enemy_sporecaster", "enemy_shroom"], enemy_armor: ["enemy_rustarmor", "enemy_armor"], enemy_bat: ["enemy_icebat", "enemy_bat"], enemy_mole: ["enemy_frostmole", "enemy_mole"], boss_kiln: ["boss_kiln"], boss_witch: ["boss_witch"] };
const FALL = { idle: ["idle"], walk: ["walk", "idle"], run: ["run", "walk", "idle"], attack: ["attack", "idle"], attack2: ["attack2", "attack", "idle"], attack3: ["attack3", "attack", "idle"], cast: ["cast", "attack", "idle"], hit: ["hit", "idle"], down: ["down", "hit", "idle"], jump: ["jump", "idle"], block: ["block", "idle"] };
const PSETS = {};
// 다리 나누기(프레임이 없을 때): hip = 발에서 자를 높이(키 비율), spread = 그림 속 두 발 사이 반 폭(키 비율), split = 가르는 x(발 기준, 키 비율)
const LEGS = { hero_iron: { hip: .34, spread: .17, split: .02 }, enemy_charimp: { hip: .36, spread: .19, split: .02 }, enemy_goblin: { hip: .36, spread: .19, split: .02 } };
function poseSet(char) {
  if (char in PSETS) return PSETS[char];
  let C = null; for (const k of ALIAS[char] || [char]) { const c = ART.man && ART.man.chars && ART.man.chars[k]; if (c && c.poses) { C = c; break; } }
  if (!C) return (PSETS[char] = null);
  const set = { imgs: {}, refH: 0 };
  for (const name in C.poses) { const P = C.poses[name], im = artImg(P.file); if (!im) continue;
    const bb = P.bbox || [0, 0, im.width, im.height], [c, x] = mk(bb[2] + 4, bb[3] + 4); x.drawImage(im, bb[0], bb[1], bb[2], bb[3], 2, 2, bb[2], bb[3]);
    if (P.feather !== 0) featherEdges(c, 1);
    const foot = P.foot ? [P.foot[0] - bb[0] + 2, P.foot[1] - bb[1] + 2] : [c.width / 2, c.height - 2];
    set.imgs[name] = { img: c, white: whiteOf(c), foot, h: P.height || bb[3], scale: P.scale || 0, flip: P.flipX ? -1 : 1 }; }
  const ref = set.imgs.idle || Object.values(set.imgs)[0]; if (!ref) return (PSETS[char] = null);
  set.refH = ref.h;
  // 걷기: 프레임 묶음(walk_a·walk_b …)이 있으면 프레임을 돌리고, 없으면 walk 한 장을 다리 두 조각으로 나눠 번갈아 흔든다
  const cyc = (C.walkCycle || ["walk_a", "walk", "walk_b", "walk"]).filter(n => set.imgs[n]);
  set.walkFrames = set.imgs.walk_a && set.imgs.walk_b ? cyc : null;
  set.legs = Object.assign({ hip: .36, spread: .16, split: 0, swing: 1 }, LEGS[char] || {}, C.legs || {});
  return (PSETS[char] = set);
}
function pickPose(set, want) { for (const k of FALL[want] || [want, "idle"]) if (set.imgs[k]) return [set.imgs[k], k]; const k = Object.keys(set.imgs)[0]; return [set.imgs[k], k]; }
// 거친 배경 제거 가장자리 정리: 투명과 닿은 테두리 1px 의 알파를 줄인다(mode 1 = 반으로, 2 = 지움)
function featherEdges(c, mode) {
  const x = c.getContext("2d"), W = c.width, H = c.height; if (W * H > 9e6) return; const im = x.getImageData(0, 0, W, H), D = im.data, a0 = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) a0[i] = D[i * 4 + 3];
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const i = y * W + xx; if (!a0[i]) continue; if ((xx && !a0[i - 1]) || (xx < W - 1 && !a0[i + 1]) || (y && !a0[i - W]) || (y < H - 1 && !a0[i + W])) D[i * 4 + 3] = mode >= 2 ? 0 : a0[i] >> 1; }
  x.putImageData(im, 0, 0);
}
// 상태 → (그림, 움직임). 움직임: 걷기(보폭에 맞춘 다리 교차·출렁임·앞 기울기·흙먼지), 공격 앞으로 내딛기 + 잔상, 시전 빛, 맞으면 뒤로 젖힘 + 흰 번쩍임, 넘어지면 눕기·미끄러짐, 서 있으면 숨쉬기
const trails = new Map();
const TAU = Math.PI * 2;
function drawPoseChar(x, set, key, X, Y, targetH, face, m, white) {
  let want = m.pose;
  const walking = m.walk != null;
  if (walking && set.walkFrames) { const fr = set.walkFrames; want = fr[Math.floor(((m.walk % 1) + 1) % 1 * fr.length) % fr.length]; }
  const [P, got] = pickPose(set, want), s = (P.scale || (targetH / set.refH)) * (m.scaleMul || 1);
  let rot = m.rot || 0; if (m.pose === "down" && got !== "down") rot = -82;   // 눕는 그림이 없으면 돌려 눕힘
  const base = (ox, extraRot) => { x.translate(X + (m.rx || 0) * face + (ox || 0) * face, Y + (m.ry || 0)); x.scale(face * P.flip, 1); x.rotate((rot + (extraRot || 0)) * D2R); x.scale(s * (m.sx || 1), s * (m.sy || 1)); };
  const draw = (img, ox, a, extraRot) => { x.save(); x.globalAlpha *= a; base(ox, extraRot); x.drawImage(img, -P.foot[0], -P.foot[1]); x.restore(); draws++; };
  if (m.trail) { x.globalCompositeOperation = "lighter"; draw(P.white, -26, .16); draw(P.white, -13, .26); x.globalCompositeOperation = "source-over"; draw(P.img, -26, .18); draw(P.img, -12, .3); }   // 휘두름 잔상
  if (m.glow) glow(x, X + face * 10, Y - targetH * .55, m.glow, targetH * .7, .8);
  const split = walking && !set.walkFrames && (got === "walk" || got === "run" || got === "idle");
  if (split) drawLegs(x, set, P, white ? P.white : P.img, base, m);
  else draw(white ? P.white : P.img, 0, 1);
  if (m.flashK > 0) { x.globalCompositeOperation = "lighter"; draw(P.white, 0, m.flashK * .7); x.globalCompositeOperation = "source-over"; }
}
// 걷기 그림 1장을 세 조각으로: 뒷다리 · 앞다리(엉덩이 아래, 가운데 선으로 가름) · 윗몸. 다리 조각은 엉덩이를 축으로 서로 반대로 흔들어 교차시킴
//   위상 0 = 그림 그대로(앞발 앞·뒷발 뒤 접지), 0.5 = 두 다리가 바뀐 접지, 0.25·0.75 = 다리가 지나가는 순간(몸이 가장 높음)
function legCuts(set, P) {   // 세 조각을 한 번만 잘라 캔버스로 구워 둠(매 프레임 clip 안 씀)
  if (P.cuts) return P.cuts; const L = set.legs, h = P.h, fx = P.foot[0], fy = P.foot[1], W = P.img.width, H = P.img.height;
  const hipY = Math.round(fy - h * L.hip), cut = Math.round(fx + h * L.split), ov = Math.round(h * .05), top = hipY - Math.round(ov * .3);
  const piece = (x0, y0, x1, y1) => { x0 = clamp(x0, 0, W); x1 = clamp(x1, 0, W); y0 = clamp(y0, 0, H); y1 = clamp(y1, 0, H); const [c, x] = mk(x1 - x0, y1 - y0); x.drawImage(P.img, -x0, -y0); return { c, x0, y0 }; };
  P.cuts = { hipY, cut, b: piece(0, top, cut, H), u: piece(0, 0, W, hipY + ov), f: piece(cut, top, W, H) };
  return P.cuts;
}
function drawLegs(x, set, P, img, base, m) {
  const L = set.legs, h = P.h, ph = ((m.walk % 1) + 1) % 1, fx = P.foot[0], fy = P.foot[1], C = legCuts(set, P), hipY = C.hipY, cut = C.cut;
  const alpha = Math.atan2(h * L.spread, h * L.hip) * L.swing;    // 그림 속 다리 벌림 각
  const u = (1 - Math.cos(ph * TAU)) / 2;                         // 0 → 1 → 0
  const swingB = Math.max(0, Math.sin(ph * TAU)), swingF = Math.max(0, -Math.sin(ph * TAU));   // 공중에 든 다리(무릎 굽힘 = 조금 짧게)
  const piece = (Q, ang, lift) => { x.save(); base(0, 0); x.translate(cut - fx, hipY - fy); x.rotate(ang); x.scale(1, 1 - lift * .1); x.drawImage(Q.c, Q.x0 - cut, Q.y0 - hipY); x.restore(); draws++; };
  if (img !== P.img) { x.save(); base(0, 0); x.drawImage(img, -fx, -fy); x.restore(); draws++; return; }   // 흰 번쩍임 한 프레임은 통째로
  piece(C.b, -u * 2 * alpha, swingB);           // 뒷다리: 뒤 → 앞 (캔버스 회전 − = 발이 앞으로)
  piece(C.u, 0, 0);                             // 윗몸(엉덩이 위 + 조금 겹침)
  piece(C.f, u * 2 * alpha, swingF);            // 앞다리: 앞 → 뒤
}
// 걷기 위상: 실제로 움직인 거리 / 보폭 → 발이 미끄러지지 않게. 막혀서 제자리걸음이면 시간으로 조금씩
const WALK = new Map(); let lastDt = 1 / 60;
function walkState(key, wx, wz, H, run, spread) {
  let w = WALK.get(key); if (!w || frameNo - w.seen > 3) { w = { x: wx, z: wz, ph: w ? w.ph : .1, step: 0, seen: frameNo }; WALK.set(key, w); }
  const d = Math.hypot((wx - w.x) * KX, (wz - w.z) * KZ); w.x = wx; w.z = wz; w.seen = frameNo;
  const stride = H * (spread || .17) * 4 * (run ? 1.2 : 1);    // 한 주기(두 걸음) = 발 벌림 × 4
  w.ph += d > .3 ? Math.min(d, 30) / stride : lastDt * (run ? 2.2 : 1.6);
  const st = Math.floor(w.ph * 2); w.plant = st !== w.step; w.step = st;
  return w;
}
function walkMotion(m, w, run, H) {
  const ph = w.ph % 1, up = Math.abs(Math.sin(ph * TAU)), down = 1 - up;
  m.walk = w.ph; m.ry = (m.ry || 0) - up * (run ? 9 : 5.5) * H / 170;
  m.sy = 1 - down * .028; m.sx = 1 + down * .018;
  m.rot = (run ? 7 : 3) + Math.sin(ph * TAU * 2) * 1.2;          // 앞으로 기울고 걸음마다 살짝 흔들림
}
function stepDust(X, Y, face, H, ice) {
  if (NJ) return;
  for (let i = 0; i < 4; i++) spawn(X + (Math.random() - .5) * 18 - face * 6, Y - 2, -face * (20 + Math.random() * 50), -20 - Math.random() * 30, .45 + Math.random() * .2, ice ? (i % 2 ? "#d8eef8" : "#a8c4d4") : (i % 2 ? "#8a6a4a" : "#6a5038"), (8 + Math.random() * 8) * H / 170, -30, 0, 3);
}
function heroMotion(p, H, t) {
  const st = p.st, m = { pose: "idle" };
  if (st === "walk") { const run = p.runT > .1; m.pose = run ? "run" : "walk"; m.walkRun = run; }
  else if (st === "atk") { const c = p.combo, d = H.dur[c] || .3, u = sat(p.stT / d), last = c === H.hits.length - 1; m.pose = last ? "attack3" : c % 2 ? "attack2" : "attack"; const hit = .45;
    m.rx = u < hit ? -6 * ease(u / hit) : lerp(16, 4, (u - hit) / (1 - hit)) * (last ? 1.5 : 1); m.rot = u < hit ? -4 : 6; m.sx = u >= hit && u < hit + .2 ? 1.06 : 1; m.trail = u >= hit - .05 && u < hit + .3; if (last) m.ry = -Math.sin(u * Math.PI) * 10; }
  else if (st === "dash" || st === "slide") { m.pose = "attack"; m.rx = 10; m.rot = st === "slide" ? 18 : 10; m.trail = true; if (st === "slide") { m.sy = .82; m.ry = 8; } }
  else if (st === "launch") { m.pose = "attack"; m.ry = -Math.sin(sat(p.stT / .38) * Math.PI) * 18; m.rot = -10; m.trail = p.stT > .08 && p.stT < .25; }
  else if (st === "jump" || p.y > 0) { m.pose = p.jhit ? "attack" : "jump"; m.rot = p.dstab ? 30 : p.vy > 0 ? -6 : 6; m.sy = p.vy > 200 ? 1.05 : 1; m.trail = !!p.dstab; }
  else if (st === "cast") { m.pose = "cast"; m.glow = "rgba(255,230,150,.55)"; m.ry = -6 - Math.sin(t * 10) * 2; m.scaleMul = 1.02; }
  else if (st === "hurt") { m.pose = "hit"; m.rx = -10 * (1 - sat(p.stT / .3)); m.rot = -8; m.flashK = Math.max(0, 1 - p.stT / .1); }
  else if (st === "down" || st === "dead") { m.pose = "down"; m.rx = -lerp(30, 0, sat(1 - p.stT / .3)); }
  else if (st === "getup") { m.pose = "down"; m.rot = 0; if (sat(p.stT / .4) > .5) m.pose = "idle"; }
  else if (st === "block") { m.pose = "block"; m.sx = .97; m.ry = 3; m.glow = "rgba(255,230,160,.35)"; }
  else if (st === "roll") { m.pose = "jump"; m.rot = 360 * sat(p.stT / .38); m.ry = -20; }
  else { m.sy = 1 + Math.sin(t * 2.4) * .012; m.sx = 1 - Math.sin(t * 2.4) * .006; }
  return m;
}
function enemyMotion(e, t) {
  const st = e.dead ? "down" : e.st, m = { pose: "idle" };
  if (st === "move" || st === "enter" || st === "walk" || st === "dash") { m.pose = "walk"; m.walkRun = st === "dash"; m.trail = st === "dash"; }
  else if (st === "wind" || st === "slamW" || st === "throwW" || st === "beamW" || st === "rumble") { m.pose = "attack"; const k = sat(e.stT / .45); m.rx = -8 * k; m.rot = -8 * k; m.sx = 1 - .04 * k; m.sy = 1 + .04 * k; m.glow = "rgba(255,80,60," + (.25 + .25 * Math.sin(t * 30)) + ")"; }
  else if (st === "rec" || st === "slamR" || st === "throwF" || st === "beamF" || st === "dive" || st === "pop") { m.pose = "attack"; m.rx = 12; m.rot = 6; m.trail = e.stT < .15; }
  else if (st === "hurt" || st === "stagger") { m.pose = "hit"; m.rx = -8 * (1 - sat(e.stT / .3)); m.rot = -10; }
  else if (st === "air") { m.pose = "hit"; m.rot = -30 - sat(e.stT * 2) * 50; }
  else if (st === "down" || st === "sit" || st === "dead") { m.pose = "down"; }
  else if (st === "getup") { m.pose = sat(e.stT / .4) > .5 ? "idle" : "down"; }
  else if (st === "intro" || st === "roar" || st === "summon" || st === "pump" || st === "split" || st === "iceW" || st === "floorW") { m.pose = "cast"; m.scaleMul = 1 + Math.sin(t * 20) * .015; m.glow = "rgba(255,150,80,.35)"; }
  else { m.sy = 1 + Math.sin(t * 2.4 + e.id) * .014; }
  return m;
}

// ───────── 사람형 아닌 적 (부품 몇 개) ─────────
function paintBeast(kind) {
  const O = "#1c1420", R = {};
  if (kind === "hound") {
    let [c, x] = mk(260, 110); shape(x, p => { p.moveTo(20, 50); p.quadraticCurveTo(60, 10, 160, 20); p.quadraticCurveTo(250, 30, 240, 70); p.quadraticCurveTo(200, 100, 120, 92); p.quadraticCurveTo(30, 96, 20, 50); }, grad(x, 0, 0, 260, 110, ["#8a827c", "#5a524e", "#2a2422"]), O, 5);
    for (let i = 0; i < 6; i++) shape(x, p => { p.moveTo(70 + i * 22, 24); p.lineTo(80 + i * 22, -2 + (i % 2) * 6); p.lineTo(90 + i * 22, 22); }, "#3a3432", O, 2); hl(x, 90, 50, 120, 60, "#ff7a2a", 4); R.body = { img: c, pivot: [130, 60] };
    [c, x] = mk(120, 100); shape(x, p => { p.moveTo(10, 50); p.quadraticCurveTo(30, 10, 80, 20); p.lineTo(116, 50); p.lineTo(100, 74); p.quadraticCurveTo(50, 90, 10, 50); }, grad(x, 0, 0, 120, 100, ["#9a928c", "#6a625e", "#3a3432"]), O, 4); shape(x, p => p.ellipse(78, 40, 7, 5, 0, 0, 7), "#ff7a2a", "#6a2a00", 2); shape(x, p => { p.moveTo(40, 26); p.lineTo(30, -4); p.lineTo(58, 22); }, "#4a4442", O, 3); for (let i = 0; i < 4; i++) shape(x, p => { p.moveTo(84 + i * 7, 62); p.lineTo(87 + i * 7, 72); p.lineTo(90 + i * 7, 62); }, "#f0e8d8", null); R.head = { img: c, pivot: [20, 60] };
    [c, x] = mk(40, 110); capsule(x, 20, 10, 26, 18, 84, grad(x, 0, 0, 40, 110, ["#7a726e", "#4a4442", "#2a2422"]), O); R.leg = { img: c, pivot: [20, 10] };
    [c, x] = mk(120, 40); shape(x, p => { p.moveTo(110, 20); p.quadraticCurveTo(60, 0, 6, 14); p.quadraticCurveTo(60, 30, 110, 26); }, "#4a4442", O, 3); R.tail = { img: c, pivot: [110, 20] };
  } else if (kind === "bat") {
    let [c, x] = mk(90, 100); shape(x, p => p.ellipse(45, 50, 34, 40, 0, 0, 7), grad(x, 10, 10, 80, 90, ["#e8fbff", "#9adbe8", "#4a8aa0"]), O, 4); for (const a of [-1, 1]) shape(x, p => { p.moveTo(45 + a * 14, 16); p.lineTo(45 + a * 22, -6); p.lineTo(45 + a * 4, 14); }, "#7ab8c8", O, 3); shape(x, p => p.ellipse(60, 44, 5, 5, 0, 0, 7), "#ffffff", null); shape(x, p => p.ellipse(42, 44, 4, 4, 0, 0, 7), "#ffffff", null); shape(x, p => { p.moveTo(40, 86); p.lineTo(45, 110); p.lineTo(50, 86); }, "#d8f8ff", O, 2); R.body = { img: c, pivot: [45, 50] };
    [c, x] = mk(200, 120); shape(x, p => { p.moveTo(20, 40); p.lineTo(190, 10); p.quadraticCurveTo(170, 50, 190, 80); p.quadraticCurveTo(140, 70, 120, 110); p.quadraticCurveTo(90, 80, 60, 100); p.quadraticCurveTo(50, 70, 20, 40); }, grad(x, 0, 0, 200, 120, ["#c8f0fa", "#5aa8c0", "#2a5a70"]), O, 4); R.wing = { img: c, pivot: [20, 40] };
  } else if (kind === "mole") {
    let [c, x] = mk(200, 170); shape(x, p => { p.moveTo(10, 160); p.quadraticCurveTo(0, 40, 100, 30); p.quadraticCurveTo(200, 30, 192, 160); }, grad(x, 0, 20, 200, 170, ["#ffffff", "#d8e4f0", "#8aa0b8"]), O, 5); shape(x, p => p.ellipse(160, 80, 26, 22, 0, 0, 7), "#e8f0f8", O, 3); shape(x, p => p.ellipse(184, 82, 9, 7, 0, 0, 7), "#ff8aa0", O, 2); shape(x, p => p.rect(120, 60, 60, 12), "#7fe3ff", O, 3); shape(x, p => p.ellipse(140, 66, 9, 9, 0, 0, 7), "#bff8ff", O, 2); shape(x, p => p.ellipse(164, 66, 9, 9, 0, 0, 7), "#bff8ff", O, 2); R.body = { img: c, pivot: [100, 160] };
    [c, x] = mk(80, 90); shape(x, p => p.ellipse(30, 30, 22, 24, 0, 0, 7), "#d8e4f0", O, 3); for (let i = 0; i < 3; i++) shape(x, p => { p.moveTo(36 + i * 10, 44); p.lineTo(52 + i * 10, 86); p.lineTo(46 + i * 8, 46); }, "#c0d8f0", O, 2); R.claw = { img: c, pivot: [20, 15] };
  }
  return R;
}
const BEAST = {};
function beast(kind) { if (!BEAST[kind]) { const R = paintBeast(kind); for (const k in R) R[k].white = whiteOf(R[k].img); BEAST[kind] = R; } return BEAST[kind]; }
function part(x, P, white, X, Y, ang) { x.save(); x.translate(X, Y); if (ang) x.rotate(ang); x.drawImage(white ? P.white : P.img, -P.pivot[0], -P.pivot[1]); x.restore(); draws++; }
function drawBeast(x, e, X, Y, s, face, white, t) {
  const kind = e.type, R = beast(kind), st = e.dead ? "down" : e.st;
  x.save(); x.translate(X, Y); x.scale(face * s, s);
  if (kind === "hound") {
    const run = st === "dash" ? 3 : st === "move" || st === "enter" ? 1.6 : .3, sw = Math.sin(t * 10 * run) * (st === "dash" ? .9 : .5);
    if (st === "down" || st === "air") x.rotate(-1.4), x.translate(0, -40);
    const crouch = st === "wind" ? 20 : 0; x.translate(0, -112 + crouch);
    for (const [lx, ph, b] of [[-80, 0, 1], [70, Math.PI, 1]]) part(x, R.leg, white, lx, 40, sw * (ph ? -1 : 1) * .8);
    part(x, R.tail, white, -110, -10, Math.sin(t * 6) * .3); part(x, R.body, white, 0, 0, st === "wind" ? .15 : 0);
    for (const [lx, ph] of [[-60, 1], [90, 0]]) part(x, R.leg, white, lx, 40, sw * (ph ? -1 : 1));
    part(x, R.head, white, 110, -16, st === "wind" ? .25 : Math.sin(t * 3) * .05);
  } else if (kind === "bat") {
    const fl = Math.sin(t * (st === "dive" ? 12 : 22)); x.translate(0, -60);
    part(x, R.wing, white, -6, -10, -.3 - fl * .7); part(x, R.body, white, 0, 0, st === "dive" ? .7 : 0); x.save(); x.scale(1, 1); part(x, R.wing, white, 6, -6, -.2 + fl * .7); x.restore();
  } else if (kind === "mole") {
    let y = 0; if (st === "under") y = 140; else if (st === "rumble") y = 120 + Math.sin(t * 50) * 4; else if (st === "pop") y = Math.max(0, 120 - e.stT / .18 * 120); else if (st === "dig") y = sat(e.stT / .5) * 140;
    x.beginPath(); x.rect(-200, -400, 400, 400); x.clip(); x.translate(0, y);
    part(x, R.claw, white, -40, -70, st === "pop" ? -1.6 : Math.sin(t * 8) * .4); part(x, R.body, white, 0, 0, st === "pop" && e.stT > .5 ? Math.sin(t * 6) * .1 : 0); part(x, R.claw, white, 60, -60, st === "pop" ? -1.8 : -Math.sin(t * 8) * .4);
  }
  x.restore();
}

// ───────── 보스 인형 (화면을 채움) ─────────
let KILN = null;
function buildKiln() {
  if (KILN) return KILN; const O = "#120a0a", R = {};
  const artP = n => { const M = ART.man && ART.man.chars && ART.man.chars.boss_kiln; const P = M && M.parts && M.parts[n]; const im = P && artImg(P.file); return im ? { img: im, pivot: P.pivot || [im.width / 2, im.height / 2] } : null; };
  let c, x;
  R.body = artP("body") || (([c, x] = mk(620, 640)), shape(x, p => { p.moveTo(80, 600); p.quadraticCurveTo(0, 300, 120, 140); p.quadraticCurveTo(310, 20, 500, 140); p.quadraticCurveTo(620, 300, 540, 600); }, grad(x, 0, 0, 620, 640, ["#6a5a5a", "#3a3032", "#160e10"]), O, 10),
    [[230, 300, 300, 380], [360, 260, 330, 360], [260, 460, 350, 440], [180, 200, 220, 260]].forEach(([a, b, d, e]) => { hl(x, a, b, d, e, "#ff5a14", 14); hl(x, a, b, d, e, "#ffc24a", 5); }),
    shape(x, p => p.rect(90, 540, 440, 70), grad(x, 0, 540, 0, 610, ["#7a4a2a", "#4a2a14"]), O, 6), { img: c, pivot: [310, 600] });
  R.head = artP("head") || (([c, x] = mk(360, 340)), shape(x, p => { p.moveTo(40, 300); p.quadraticCurveTo(10, 120, 140, 90); p.quadraticCurveTo(300, 70, 340, 200); p.quadraticCurveTo(330, 300, 220, 320); }, grad(x, 0, 60, 360, 340, ["#7a6a68", "#463a3c", "#1a1214"]), O, 8),
    shape(x, p => { p.moveTo(120, 110); p.quadraticCurveTo(60, 20, 20, 0); p.quadraticCurveTo(110, 30, 170, 96); }, grad(x, 0, 0, 170, 110, ["#fff4dc", "#d8c4a0", "#8a7a5a"]), O, 6), shape(x, p => { p.moveTo(230, 96); p.quadraticCurveTo(260, 20, 320, 0); p.quadraticCurveTo(290, 60, 270, 120); }, grad(x, 230, 0, 320, 120, ["#fff4dc", "#c8b490", "#7a6a4a"]), O, 6),
    shape(x, p => p.ellipse(268, 190, 26, 18, 0, 0, 7), "#ffd23a", "#6a2a00", 4), shape(x, p => p.ellipse(318, 196, 16, 12, 0, 0, 7), "#ffd23a", "#6a2a00", 3), shape(x, p => p.ellipse(270, 192, 10, 8, 0, 0, 7), "#ff5a14", null), hl(x, 230, 160, 300, 168, "#140a0a", 10), { img: c, pivot: [180, 320] });
  R.jaw = artP("jaw") || (([c, x] = mk(240, 120)), shape(x, p => { p.moveTo(10, 20); p.lineTo(230, 30); p.quadraticCurveTo(210, 110, 60, 100); }, grad(x, 0, 0, 240, 120, ["#5a4a4a", "#2a2022"]), O, 6), [0, 1, 2, 3, 4].forEach(i => shape(x, p => { p.moveTo(70 + i * 30, 24); p.lineTo(82 + i * 30, 0); p.lineTo(94 + i * 30, 26); }, "#f0e4c8", O, 2)), { img: c, pivot: [40, 20] });
  const arm = (w, h, cols) => { [c, x] = mk(w, h); capsule(x, w / 2, 30, w * .7, w * .55, h - 60, grad(x, 0, 0, w, h, cols), O); hl(x, w * .45, h * .3, w * .55, h * .5, "#ff6a1a", 8); return { img: c, pivot: [w / 2, 30], end: [w / 2, h - 30] }; };
  R.arm_upper = artP("arm_upper_front") || arm(180, 330, ["#6a5a5a", "#3a3032", "#1a1214"]); R.arm_lower = artP("arm_lower_front") || arm(170, 320, ["#5a4a4a", "#2e2628", "#140e10"]);
  R.hand = artP("hand_front") || (([c, x] = mk(200, 200)), shape(x, p => p.ellipse(100, 100, 80, 70, 0, 0, 7), grad(x, 20, 20, 180, 180, ["#6a5a5a", "#3a3032", "#1a1214"]), O, 8), { img: c, pivot: [100, 40] });
  R.leg = artP("leg_front") || (([c, x] = mk(220, 360)), capsule(x, 110, 20, 170, 150, 280, grad(x, 0, 0, 220, 360, ["#5a4a4a", "#2e2628", "#140e10"]), O), shape(x, p => p.ellipse(130, 330, 100, 30, 0, 0, 7), "#2a2022", O, 6), { img: c, pivot: [110, 20] });
  R.club = artP("club") || (([c, x] = mk(160, 620)), shape(x, p => { p.moveTo(60, 610); p.lineTo(40, 200); p.quadraticCurveTo(20, 10, 80, 6); p.quadraticCurveTo(150, 10, 130, 200); p.lineTo(100, 610); }, grad(x, 0, 0, 160, 620, ["#9a6a3a", "#5a3a1a", "#2a1a0a"]), O, 8), [[70, 80], [100, 160], [60, 240]].forEach(([a, b]) => { shape(x, p => p.ellipse(a, b, 16, 12, 0, 0, 7), "#ff7a2a", "#6a2a00", 3); }), { img: c, pivot: [80, 560] });
  R.bellows = artP("bellows") || (([c, x] = mk(300, 280)), shape(x, p => { p.moveTo(270, 40); p.quadraticCurveTo(10, 0, 20, 140); p.quadraticCurveTo(10, 280, 270, 240); }, grad(x, 0, 0, 300, 280, ["#b88050", "#7a4a26", "#3a2010"]), O, 8), [60, 110, 160, 210].forEach(yy => hl(x, 40, yy, 250, yy + 6, "#4a2a14", 6)), shape(x, p => { p.moveTo(20, 130); p.lineTo(-10, 150); p.lineTo(20, 160); }, "#3a2a1a", O, 4), { img: c, pivot: [260, 140] });
  for (const k in R) R[k].white = whiteOf(R[k].img);
  KILN = R; return R;
}
function drawKiln(x, b, X, Y, face, white, t) {
  const R = buildKiln(), st = b.dead ? "down" : b.st, ph2 = b.ph === 2, s = .37;
  x.save(); x.translate(X, Y); x.scale(face * s, s);
  let lean = 0, armA = .3, armB = .2, clubA = .2, jaw = .05, bob = Math.sin(t * 2) * 6;
  if (st === "slamW") { const k = sat(b.stT / .85); armA = lerp(.3, 2.9, ease(k)); clubA = lerp(.2, .4, k); lean = -.12 * k; jaw = .2; }
  else if (st === "slamR") { armA = .9; clubA = 1.3; lean = .2; }
  else if (st === "throwW") { armA = lerp(.3, -1.5, sat(b.stT / .75)); }
  else if (st === "throwF") { armA = 1.6; }
  else if (st === "pump" || st === "roar" || st === "intro" || st === "summon") { armA = 2.4 + Math.sin(t * 20) * .2; armB = 2.2; jaw = .45 + Math.sin(t * 25) * .1; lean = -.1; }
  else if (st === "sit" || st === "down") { lean = .25; bob = 60; armA = -.2; armB = -.2; jaw = .3; }
  else if (st === "breathe") { lean = .15 + Math.sin(t * 6) * .03; jaw = .3; bob = 10; }
  else if (st === "stagger") { lean = -.2 + Math.sin(t * 25) * .05; }
  else if (st === "walk") { bob = Math.abs(Math.sin(t * 4)) * -14; }
  if (ph2) x.scale(1.06, 1.06);
  // 다리
  part(x, R.leg, white, -90, -320 + bob * .3, Math.sin(t * 4) * (st === "walk" ? .2 : 0)); part(x, R.leg, white, 100, -320 + bob * .3, -Math.sin(t * 4) * (st === "walk" ? .2 : 0));
  x.translate(0, -300 + bob); x.rotate(lean);
  // 등 풀무(약점) — 뒤를 맞을수록 빛
  part(x, R.bellows, white, -250, -330, Math.sin(t * (st === "pump" ? 30 : 3)) * .05);
  if (b.back > 0 && !white) { x.globalCompositeOperation = "lighter"; glowAt(x, -380, -330, 120 + b.back * 14, "rgba(255,170,60," + (.35 + .2 * Math.sin(t * 16)) + ")"); x.globalCompositeOperation = "source-over"; }
  // 뒤 팔
  x.save(); x.translate(-150, -520); x.rotate(-armB * .6); part(x, R.arm_upper, white, 0, 0); x.translate(0, R.arm_upper.end[1] - R.arm_upper.pivot[1]); x.rotate(-.3); part(x, R.arm_lower, white, 0, 0); x.translate(0, 260); part(x, R.hand, white, 0, 0); x.restore();
  part(x, R.body, white, 0, 0);
  if (!white) { x.globalCompositeOperation = "lighter"; glowAt(x, 40, -280, ph2 ? 230 : 170, `rgba(255,${ph2 ? 90 : 130},30,${.45 + .2 * Math.sin(t * (ph2 ? 9 : 4))})`); x.globalCompositeOperation = "source-over"; }
  // 머리 + 턱
  x.save(); x.translate(60, -560); x.rotate(st === "roar" || st === "pump" ? -.2 : 0); part(x, R.head, white, 0, 0); part(x, R.jaw, white, 60, -90, jaw);
  if (!white) { x.globalCompositeOperation = "lighter"; glowAt(x, 90, -130, 70, ph2 ? "rgba(255,60,20,.8)" : "rgba(255,210,60,.6)"); x.globalCompositeOperation = "source-over"; } x.restore();
  // 앞 팔 + 몽둥이
  x.save(); x.translate(170, -500); x.rotate(-armA); part(x, R.arm_upper, white, 0, 0); x.translate(0, 270); x.rotate(-.25); part(x, R.arm_lower, white, 0, 0); x.translate(0, 260);
  if (b.st !== "throwF") { x.save(); x.rotate(Math.PI - clubA); part(x, R.club, white, 0, 0); x.restore(); } part(x, R.hand, white, 0, 0); x.restore();
  x.restore();
}
function glowAt(x, X, Y, r, col) { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); }

// ───────── 배경 (자리표시: 칠한 벡터 겹) ─────────
const BG = {};
function bgLayers(kind) {
  if (BG[kind]) return BG[kind];
  const BGN = { forest: ["emberforest", "forest"], mine: ["frostmine", "mine"], menu: ["menu", "camp"] }, A = {};
  let man = null; for (const n of BGN[kind] || [kind]) if (ART.man && ART.man.bg && ART.man.bg[n]) { man = ART.man.bg[n]; break; }
  // 한 겹 = 그림 1장 또는 가로 두 쪽 [_1, _2] → 이어 붙여 한 장으로 (거친 가장자리는 1px 다듬기)
  const layer = v => { const parts = (Array.isArray(v) ? v : [v]).map(artImg).filter(Boolean); if (!parts.length) return null; const H = Math.max(...parts.map(p => p.height)), W = parts.reduce((a, p) => a + p.width * H / p.height, 0); const [c, x] = mk(W, H); let X = 0; for (const p of parts) { const w = p.width * H / p.height; x.drawImage(p, X, 0, w + (parts.length > 1 ? 1 : 0), H); X += w; } if (man.feather) featherEdges(c, man.feather); return { img: c, s: LH / H, full: true }; };
  if (man) for (const k of ["sky", "far", "mid", "near", "ground", "fore"]) { if (man[k]) { const L = layer(man[k]); if (L) A[k] = L; } }
  const r = rnd(kind.length * 31 + 7), W = 1920, P = kind === "mine" ? { sky: ["#061420", "#0c2a3a", "#17505e"], far: "#0e2836", far2: "#14384a", mid: "#1e3e50", trunk: "#2a3a48", ground: ["#3a4a5a", "#2a3644", "#1a222c"], path: "#4a5a6a", accent: "#7fe3ff", accent2: "#a07cff" }
    : kind === "menu" ? { sky: ["#140e28", "#3a1e40", "#7a3a3a"], far: "#2a1a30", far2: "#22142a", mid: "#16201a", trunk: "#2a1a12", ground: ["#3a2a20", "#2a1e16", "#1a120e"], path: "#4a3424", accent: "#ff8a3a", accent2: "#ffd04a" }
    : { sky: ["#241a40", "#7a3050", "#ff8a40"], far: "#4a2440", far2: "#33182e", mid: "#1c3022", trunk: "#3a2416", ground: ["#5a3e26", "#3e2a1a", "#241810"], path: "#7a5634", accent: "#ff7a2a", accent2: "#ffd04a" };
  if (!A.sky) { const [c, x] = mk(960, 540); x.fillStyle = grad(x, 0, 0, 0, 380, P.sky); x.fillRect(0, 0, 960, 540);
    if (kind === "mine") { for (let i = 0; i < 40; i++) { const xx = r() * 960, h = 30 + r() * 120; shape(x, p => { p.moveTo(xx - 14, 0); p.lineTo(xx, h); p.lineTo(xx + 14, 0); }, grad(x, xx, 0, xx, h, ["#2a5a70", "#0c2030"]), null); } }
    else { glowAt(x, 640, 300, 200, kind === "menu" ? "rgba(255,140,80,.35)" : "rgba(255,190,90,.5)"); shape(x, p => p.ellipse(640, 300, 70, 70, 0, 0, 7), grad(x, 600, 240, 680, 360, ["#fff4c0", "#ffc860", "#ff8a3a"]), null); for (let i = 0; i < 5; i++) { x.fillStyle = "rgba(200,80,90,.35)"; x.fillRect(420 + r() * 300, 250 + i * 24, 160 + r() * 140, 6); } for (let i = 0; i < 80; i++) { x.fillStyle = `rgba(255,240,220,${.3 + r() * .6})`; x.fillRect(r() * 960, r() * 240, 2, 2); } }
    A.sky = { img: c, s: 1 }; }
  const strip = (h, draw) => { const [c, x] = mk(W, h); draw(x, c); return { img: c, s: 1 }; };
  if (!A.far) A.far = strip(540, x => { for (const [base, amp, col, step] of [[330, 90, P.far, 160], [370, 60, P.far2, 90]]) { x.beginPath(); x.moveTo(0, 540); let y = base; for (let i = 0; i <= W; i += step / 4) { y = base - amp * (.5 + .5 * Math.sin(i / step * 2.1 + base)) - r() * 18; x.lineTo(i, y); } x.lineTo(W, 540); x.fillStyle = col; x.fill(); }
    if (kind !== "mine") for (let i = 0; i < 70; i++) { const xx = r() * W, h = 30 + r() * 40; shape(x, p => { p.moveTo(xx - h * .22, 380); p.lineTo(xx, 380 - h); p.lineTo(xx + h * .22, 380); }, "#150c18", null); } });
  if (!A.mid) A.mid = strip(540, x => {
    if (kind === "mine") { for (let i = 0; i < 26; i++) { const xx = r() * W, s = 40 + r() * 90; shape(x, p => { p.moveTo(xx - s, 380); p.lineTo(xx - s * .6, 380 - s * 1.4); p.lineTo(xx + s * .3, 380 - s * 1.6); p.lineTo(xx + s, 380); }, grad(x, xx, 380 - s * 1.6, xx, 380, [shade(P.mid, .25), P.mid, "#0c1820"]), "#08121a", 3); }
      for (let i = 0; i < 30; i++) { const xx = r() * W, yy = 260 + r() * 120, s = 8 + r() * 18, col = r() < .5 ? P.accent : P.accent2; glowAt(x, xx, yy, s * 3, col === P.accent ? "rgba(127,227,255,.25)" : "rgba(160,124,255,.25)"); shape(x, p => { p.moveTo(xx, yy - s * 2); p.lineTo(xx + s * .6, yy); p.lineTo(xx, yy + s * .5); p.lineTo(xx - s * .6, yy); }, grad(x, xx - s, yy - s * 2, xx + s, yy, ["#ffffff", col, shade(col, -.5)]), "#0c1820", 2); }
      for (let i = 0; i < 6; i++) { const xx = 150 + i * 320; shape(x, p => p.rect(xx, 120, 22, 270), grad(x, xx, 0, xx + 22, 0, ["#8a5a32", "#5a3a20"]), "#1a0e08", 3); shape(x, p => p.rect(xx - 40, 110, 102, 20), "#6a4428", "#1a0e08", 3); glowAt(x, xx + 11, 150, 50, "rgba(255,190,100,.5)"); shape(x, p => p.rect(xx + 4, 136, 14, 18), "#ffe0a0", "#3a2010", 2); }
      return; }
    for (let i = 0; i < 9; i++) { const xx = i * 220 + r() * 80, burnt = i % 4 === 2, w = 30 + r() * 20, h = 300 + r() * 80;
      shape(x, p => { p.moveTo(xx - w / 2, 400); p.lineTo(xx - w * .3, 400 - h); p.lineTo(xx + w * .3, 400 - h); p.lineTo(xx + w / 2, 400); }, grad(x, xx - w, 0, xx + w, 0, [shade(P.trunk, -.3), shade(P.trunk, .2), shade(P.trunk, -.4)]), "#0c0806", 3);
      for (let k = 0; k < 4; k++) { const yy = 400 - h * (.45 + k * .16), ww = (150 - k * 26) * (.8 + r() * .4); shape(x, p => { p.moveTo(xx - ww, yy + 60); p.lineTo(xx, yy - 50); p.lineTo(xx + ww, yy + 60); }, grad(x, xx - ww, yy - 50, xx + ww, yy + 60, burnt ? ["#6a2a14", "#3a160c", "#1a0a06"] : [shade(P.mid, .35), P.mid, "#0a140c"]), "#060a06", 3); }
      if (burnt) for (let k = 0; k < 12; k++) { const ex = xx + (r() - .5) * 120, ey = 400 - h * (.4 + r() * .5); glowAt(x, ex, ey, 14, "rgba(255,140,40,.6)"); x.fillStyle = "#ffd04a"; x.fillRect(ex, ey, 3, 3); } } });
  if (!A.ground) A.ground = strip(260, x => { x.fillStyle = grad(x, 0, 0, 0, 260, P.ground); x.fillRect(0, 0, W, 260);
    x.fillStyle = kind === "mine" ? "rgba(140,200,230,.18)" : "rgba(80,120,60,.55)"; x.fillRect(0, 0, W, 26);
    x.fillStyle = P.path; x.globalAlpha = .55; x.beginPath(); x.moveTo(0, 120); for (let i = 0; i <= W; i += 60) x.lineTo(i, 110 + Math.sin(i / 140) * 10); x.lineTo(W, 210); for (let i = W; i >= 0; i -= 60) x.lineTo(i, 200 + Math.sin(i / 170) * 10); x.fill(); x.globalAlpha = 1;
    for (let i = 0; i < 260; i++) { const xx = r() * W, yy = 30 + r() * 220; x.fillStyle = `rgba(${kind === "mine" ? "180,220,240" : "255,230,190"},${.05 + r() * .12})`; x.fillRect(xx, yy, 2 + r() * 8, 1 + r() * 2); }
    for (let i = 0; i < 36; i++) { const xx = r() * W, yy = 40 + r() * 200, s = 4 + r() * 10; shape(x, p => p.ellipse(xx, yy, s, s * .6, 0, 0, 7), grad(x, xx - s, yy - s, xx + s, yy + s, kind === "mine" ? ["#8aa0b0", "#4a5a68"] : ["#a89c88", "#5a5040"]), "#1a140e", 2); }
    if (kind !== "mine") for (let i = 0; i < 40; i++) { const xx = r() * W, yy = 6 + r() * 30; shape(x, p => { p.moveTo(xx, yy + 10); p.lineTo(xx + 3, yy - 8); p.lineTo(xx + 6, yy + 10); }, "#3e6a3a", null); }
    for (let i = 0; i < 30; i++) { x.fillStyle = r() < .5 ? P.accent : P.accent2; x.fillRect(r() * W, 40 + r() * 200, 2, 2); } });
  if (!A.fore) A.fore = strip(150, x => { for (let i = 0; i < W; i += 6) { if ((i % 640) > 260) continue; const h = 30 + r() * 80 * Math.abs(Math.sin(i / 90)); x.beginPath(); x.moveTo(i, 150); x.quadraticCurveTo(i + 10 + r() * 10, 150 - h * .6, i + (r() - .5) * 30, 150 - h); x.quadraticCurveTo(i + 14, 150 - h * .5, i + 12, 150); x.fillStyle = kind === "mine" ? "#081018" : "#0a0806"; x.fill(); } });
  BG[kind] = A; return A;
}
// 보스 방 틀: 뒤 벽(가마 입 3개·수정 동굴) + 앞 양옆 기둥
const FRAME = {};
function bossFrame(kind) {
  if (FRAME[kind]) return FRAME[kind];
  const man = ART.man && ART.man.chars && ART.man.chars["boss_" + kind], F = {};
  const ai = n => { const p = man && man.parts && man.parts[n]; return p && artImg(p.file); };
  F.back = ai("frame_back"); F.left = ai("frame_front_left"); F.right = ai("frame_front_right");
  const r = rnd(kind.length * 9);
  if (!F.back) { const [c, x] = mk(1920, 700);
    if (kind === "kiln") { x.fillStyle = grad(x, 0, 0, 0, 700, ["#2a1a16", "#3e2a22", "#1e120e"]); x.fillRect(0, 0, 1920, 700);
      for (let i = 0; i < 140; i++) { const bx = (i % 14) * 140 + ((Math.floor(i / 14) % 2) * 70), by = Math.floor(i / 14) * 70; shape(x, p => p.rect(bx + 3, by + 3, 134, 64), grad(x, bx, by, bx, by + 70, ["#5a3a2a", "#3a241a"]), "#1a0e0a", 3); }
      for (let i = 0; i < 3; i++) { const mx = 360 + i * 600; glowAt(x, mx, 520, 260, "rgba(255,120,30,.55)"); shape(x, p => { p.moveTo(mx - 150, 700); p.lineTo(mx - 150, 470); p.quadraticCurveTo(mx, 330, mx + 150, 470); p.lineTo(mx + 150, 700); }, grad(x, mx, 380, mx, 700, ["#ffd04a", "#ff6a1a", "#6a1a08"]), "#140806", 10); for (let k = 0; k < 5; k++) hl(x, mx - 120 + k * 60, 480, mx - 120 + k * 60, 700, "#2a1208", 10); } }
    else { x.fillStyle = grad(x, 0, 0, 0, 700, ["#0a1c28", "#14364a", "#0a1a24"]); x.fillRect(0, 0, 1920, 700); for (let i = 0; i < 60; i++) { const xx = r() * 1920, h = 80 + r() * 260; shape(x, p => { p.moveTo(xx - 24, 0); p.lineTo(xx, h); p.lineTo(xx + 24, 0); }, grad(x, xx, 0, xx, h, ["#bff4ff", "#3a8ab0", "#0c2a3a"]), "#08161e", 3); } for (let i = 0; i < 24; i++) { const xx = r() * 1920, yy = 380 + r() * 260, s = 30 + r() * 60; glowAt(x, xx, yy, s * 2.2, "rgba(127,227,255,.22)"); shape(x, p => { p.moveTo(xx, yy - s * 2); p.lineTo(xx + s * .7, yy); p.lineTo(xx, yy + s * .4); p.lineTo(xx - s * .7, yy); }, grad(x, xx - s, yy - s * 2, xx + s, yy, ["#ffffff", "#7fe3ff", "#2a6a8a"]), "#0c2030", 3); } }
    F.back = c; }
  const pillar = left => { const [c, x] = mk(520, 1080);
    if (kind === "kiln") { shape(x, p => { p.moveTo(left ? 0 : 520, 0); p.lineTo(left ? 260 : 260, 0); p.quadraticCurveTo(left ? 200 : 320, 540, left ? 280 : 240, 1080); p.lineTo(left ? 0 : 520, 1080); }, grad(x, 0, 0, 520, 0, left ? ["#0c0808", "#2a1a14", "#4a2e22"] : ["#4a2e22", "#2a1a14", "#0c0808"]), "#060404", 8); for (let k = 0; k < 6; k++) { const yy = 120 + k * 150; hl(x, left ? 230 : 290, yy, left ? 250 : 270, yy + 60, "#ff6a1a", 8); } for (let k = 0; k < 14; k++) { const yy = 200 + k * 46; shape(x, p => p.ellipse(left ? 300 : 220, yy, 16, 24, 0, 0, 7), "rgba(0,0,0,0)", "#3a3a40", 7); } }
    else { for (let k = 0; k < 3; k++) { const bx = left ? 40 + k * 70 : 480 - k * 70, w = 120 - k * 26; shape(x, p => { p.moveTo(bx - w / 2, 1080); p.lineTo(bx - w * .2, 200 + k * 160); p.lineTo(bx, 120 + k * 160); p.lineTo(bx + w * .2, 200 + k * 160); p.lineTo(bx + w / 2, 1080); }, grad(x, bx - w, 0, bx + w, 0, ["#0c2a3a", "#7fd0ea", "#1a4a60"]), "#061018", 6); } }
    return c; };
  if (!F.left) F.left = pillar(true); if (!F.right) F.right = pillar(false);
  FRAME[kind] = F; return F;
}

// ───────── 입자 (CPU 풀 300 / 가볍게 150) ─────────
const PN = 300; let PCAP = 300; const PP = []; for (let i = 0; i < PN; i++) PP.push({ on: false });
let pAlive = 0, pNext = 0;
// k: 0 네모 조각 · 1 빛줄기(속도 방향 선) · 2 금화(바닥에서 튐) · fl: 바닥 y(0 = 없음)
function spawn(X, Y, vx, vy, life, col, size, g, add, k, fl) { if (pAlive >= PCAP) return; for (let n = 0; n < PN; n++) { const i = (pNext + n) % PN, p = PP[i]; if (p.on) continue; pNext = i + 1; p.on = true; p.x = X; p.y = Y; p.vx = vx; p.vy = vy; p.life = life; p.t = 0; p.col = col; p.s = size; p.g = g || 0; p.add = add !== 0; p.k = k || 0; p.fl = fl || 0; p.sd = Math.random() * 9; pAlive++; return; } }
function burst(X, Y, n, o) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, sp = (o.sp || 200) * (.3 + Math.random() * .7); spawn(X + (Math.random() - .5) * (o.jit || 8), Y + (Math.random() - .5) * (o.jit || 8), Math.cos(a) * sp, Math.sin(a) * sp * (o.flat || .7) - (o.up || 80), (o.life || .5) * (.6 + Math.random() * .6), Math.random() < .5 ? o.c1 : (o.c2 || o.c1), o.s || 4, o.g ?? 400, o.add, o.k, o.fl); } }
function stepParticles(dt) { for (const p of PP) { if (!p.on) continue; p.t += dt; if (p.t >= p.life) { p.on = false; pAlive--; continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= p.k === 1 ? .95 : .985;
  if (p.fl && p.y > p.fl && p.vy > 0) { p.y = p.fl; p.vy *= -.42; p.vx *= .6; if (p.vy > -40) { p.vy = 0; p.g = 0; } } } }
const DOTS = new Map();
function dotSpr(col) { let c = DOTS.get(col); if (!c) { let x; [c, x] = mk(32, 32); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, "#ffffff"); g.addColorStop(.22, col); g.addColorStop(.55, col.length === 7 ? col + "55" : col); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); DOTS.set(col, c); } return c; }
const BLOBS = new Map();
function blobSpr(col) { let c = BLOBS.get(col); if (!c) { let x; [c, x] = mk(32, 32); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, col); g.addColorStop(.5, col + "aa"); g.addColorStop(1, col + "00"); x.fillStyle = g; x.fillRect(0, 0, 32, 32); BLOBS.set(col, c); } return c; }
function drawParticles(x, add) { x.globalCompositeOperation = add ? "lighter" : "source-over";
  for (const p of PP) { if (!p.on || p.add !== add) continue; const k = 1 - p.t / p.life, s = p.s * (.4 + .6 * k); x.globalAlpha = Math.min(1, k * 1.4);
    if (p.k === 1) { x.strokeStyle = p.col; x.lineWidth = Math.max(1, s * .45); x.lineCap = "round"; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * .04, p.y - p.vy * .04); x.stroke(); }
    else if (p.k === 2) { const w = Math.abs(Math.cos(p.t * 13 + p.sd)) * p.s * .8 + 1.2; x.globalAlpha = Math.min(1, k * 3); ellipseG(x, p.x, p.y, w, p.s * .8, p.col, "#6a3a08", 1.5); if (w > p.s * .5) ellipseG(x, p.x - w * .3, p.y - p.s * .3, w * .25, p.s * .22, "#fff6c8"); }
    else if (add) x.drawImage(dotSpr(p.col), p.x - s * 1.3, p.y - s * 1.3, s * 2.6, s * 2.6);
    else if (p.k === 3) { x.globalAlpha = Math.min(1, k * 1.2) * .7; const r = p.s * (1.4 - .6 * k); x.drawImage(blobSpr(p.col), p.x - r, p.y - r, r * 2, r * 2); }
    else { x.fillStyle = p.col; x.fillRect(p.x - s / 2, p.y - s / 2, s, s); }
    draws++; }
  x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; }

// ───────── 마법 효과 (시트가 있으면 시트, 없으면 코드로 크게) ─────────
const SHEETS = {};
function sheet(name) { if (name in SHEETS) return SHEETS[name]; const V = ART.man && ART.man.vfx && ART.man.vfx[name]; const im = V && artImg(V.file); SHEETS[name] = im ? { img: im, fw: V.frame[0], fh: V.frame[1], n: V.count, anchor: V.anchor || [V.frame[0] / 2, V.frame[1] / 2], fps: V.fps || 20 } : null; return SHEETS[name]; }
function drawSheet(x, name, X, Y, t, sc, ang, loop) { const S = sheet(name); if (!S) return false; let f = Math.floor(t * S.fps); if (loop) f %= S.n; else if (f >= S.n) return true; x.save(); x.translate(X, Y); if (ang) x.rotate(ang); x.scale(sc * .5, sc * .5); x.globalCompositeOperation = "lighter"; x.drawImage(S.img, f * S.fw, 0, S.fw, S.fh, -S.anchor[0], -S.anchor[1], S.fw, S.fh); x.restore(); draws++; return true; }
const glows = {};
function glowSpr(col, r) { const k = col + r; if (!glows[k]) { const [c, x] = mk(r * 2, r * 2); glowAt(x, r, r, r, col); glows[k] = c; } return glows[k]; }
function glow(x, X, Y, col, r, a) { x.globalCompositeOperation = "lighter"; x.globalAlpha = a ?? 1; x.drawImage(glowSpr(col, r), X - r, Y - r); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws++; }
function lightning(x, pts, w, col) { for (const [lw, c, a] of [[w * 3, col, .35], [w * 1.4, col, .8], [w * .6, "#ffffff", 1]]) { x.globalAlpha = a; x.strokeStyle = c; x.lineWidth = lw; x.lineJoin = "round"; x.beginPath(); for (let i = 0; i < pts.length; i++) i ? x.lineTo(pts[i][0], pts[i][1]) : x.moveTo(pts[i][0], pts[i][1]); x.stroke(); draws++; } x.globalAlpha = 1; }
function zig(A, B, n, jit) { const o = [A]; for (let i = 1; i < n; i++) { const u = i / n; o.push([lerp(A[0], B[0], u) + (Math.random() - .5) * jit, lerp(A[1], B[1], u) + (Math.random() - .5) * jit]); } o.push(B); return o; }
function ellipseG(x, X, Y, rx, ry, fill, line, lw) { x.beginPath(); x.ellipse(X, Y, Math.max(.1, rx), Math.max(.1, ry), 0, 0, Math.PI * 2); if (fill) { x.fillStyle = fill; x.fill(); } if (line) { x.strokeStyle = line; x.lineWidth = lw || 2; x.stroke(); } }

// ───────── 마법 연출 2.1: 그린 이펙트 그림(art/fx, 검정 배경 → 'lighter' 더하기) + 코드 연출(테두리 빛·빛기둥·햇살·그을림·튕김) ─────────
// 그림이 없으면 코드로 그린 대체 효과만, 있으면 그림 + 코드 연출을 함께. 화면 전체 번쩍임은 쓰지 않는다(테두리만)
const ELEM_RGB = { fire: "255,122,40", bolt: "184,140,255", earth: "232,168,88", light: "255,222,128", wind: "140,255,196", shadow: "176,96,255", ice: "150,226,255", def: "255,230,170" };
const FXS = {};
function fxSet(name) { if (name in FXS) return FXS[name]; const F = ART.man && ART.man.fx && ART.man.fx[name]; const imgs = F ? (F.frames || []).map(artImg).filter(Boolean) : []; FXS[name] = imgs.length ? { imgs, ax: (F.anchor || [.5, .5])[0], ay: (F.anchor || [.5, .5])[1], fps: F.fps || 14 } : null; return FXS[name]; }
// 이펙트 그림 그리기: w = 화면 너비(논리 px), h 없으면 그림 비율, t 로 3장 번갈아 깜빡임
function drawFx(x, name, X, Y, o) {
  const F = fxSet(name); if (!F) return false; o = o || {};
  const im = F.imgs[Math.floor((o.t || 0) * (o.fps || F.fps) + (o.seed || 0)) % F.imgs.length], w = o.w || 200, h = o.h || w * im.height / im.width;
  x.save(); x.globalCompositeOperation = "lighter"; x.globalAlpha = o.a ?? 1; x.translate(X, Y); if (o.sy) x.scale(1, o.sy); if (o.rot) x.rotate(o.rot); if (o.flip) x.scale(o.flip, 1);
  x.drawImage(im, -w * (o.ax ?? F.ax), -h * (o.ay ?? F.ay), w, h); x.restore(); draws++; return true;
}
// 테두리 빛 (원형 그라데이션 1장을 늘여서 — 가운데는 투명)
const EDGES = {}; let FLASH = null, DARK = null;
function edgeSpr(rgb, dark) { const k = rgb + (dark ? "d" : ""); if (!EDGES[k]) { const [c, x] = mk(160, 90); x.save(); x.scale(1, 90 / 160); const g = x.createRadialGradient(80, 80, dark ? 30 : 46, 80, 80, 96); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(.6, `rgba(${rgb},${dark ? .55 : .35})`); g.addColorStop(1, `rgba(${rgb},1)`); x.fillStyle = g; x.fillRect(0, 0, 160, 160); x.restore(); EDGES[k] = c; } return EDGES[k]; }
function edgeFlash(elem, dur, a) { if (NJ) return; const rgb = ELEM_RGB[elem] || ELEM_RGB.def; if (!FLASH || (now - FLASH.t0) / FLASH.dur > .4 || a >= FLASH.a) FLASH = { rgb, t0: now, dur, a }; }
function drawEdges(x) {
  if (DARK) { const k = (now - DARK.t0) / DARK.dur; if (k >= 1 || lite) DARK = null; else { x.globalAlpha = DARK.a * (k < .2 ? k / .2 : 1 - (k - .2) / .8); x.drawImage(edgeSpr("6,2,16", 1), -30, -30, LW + 60, LH + 60); x.globalAlpha = 1; draws++; } }
  if (FLASH) { const k = (now - FLASH.t0) / FLASH.dur; if (k >= 1) FLASH = null; else { x.globalCompositeOperation = "lighter"; x.globalAlpha = FLASH.a * (1 - k) * (1 - k); x.drawImage(edgeSpr(FLASH.rgb), -30, -30, LW + 60, LH + 60); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws++; } }
}
// 빛기둥(위에서 내려오는 세로 빛) · 햇살(가운데서 퍼지는 빛살)
const PILL = {}, RAYS = {};
function pillarSpr(rgb) { if (!PILL[rgb]) { const [c, x] = mk(64, 256); const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(.3, `rgba(${rgb},.55)`); g.addColorStop(.5, "rgba(255,255,255,1)"); g.addColorStop(.7, `rgba(${rgb},.55)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 256); x.globalCompositeOperation = "destination-in"; const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(.35, "rgba(0,0,0,.8)"); v.addColorStop(1, "rgba(0,0,0,1)"); x.fillStyle = v; x.fillRect(0, 0, 64, 256); PILL[rgb] = c; } return PILL[rgb]; }
function raysSpr(rgb) { if (!RAYS[rgb]) { const [c, x] = mk(256, 256); x.translate(128, 128); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + (i % 2) * .1, L = i % 2 ? 96 : 126, w = i % 2 ? .05 : .085; const g = x.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(.35, `rgba(${rgb},.7)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a - w) * L, Math.sin(a - w) * L); x.lineTo(Math.cos(a + w) * L, Math.sin(a + w) * L); x.closePath(); x.fill(); } RAYS[rgb] = c; } return RAYS[rgb]; }
// 한 번짜리 연출(세계 좌표에 붙음 → 카메라가 움직여도 제자리): 그림 이름(name) 또는 코드 종류(code)
const ONCE = [];
function once(o) { if (NJ && !o.keep) return; o.t0 = now; ONCE.push(o); if (ONCE.length > 40) ONCE.shift(); }
function drawOnce(x) {
  for (let i = ONCE.length - 1; i >= 0; i--) { const o = ONCE[i], t = now - o.t0 - (o.delay || 0); if (t < 0) continue; const k = t / o.dur; if (k >= 1) { ONCE.splice(i, 1); continue; }
    const X = sx(o.x), Y = gy(o.z) - (o.y || 0) * KY, fade = k < .15 ? k / .15 : 1 - Math.max(0, (k - .5) / .5), grow = 1 - (1 - Math.min(1, k * 1.6)) ** 3;
    if (o.name && drawFx(x, o.name, X, Y, { t, w: o.w * (o.grow ? .55 + .45 * grow : 1), h: o.h, rot: o.rot, flip: o.flip, sy: o.sy, a: fade * (o.a ?? 1), ax: o.ax, ay: o.ay, seed: o.seed })) continue;
    if (o.code === "flash") { glow(x, X, Y, "rgba(255,255,255,.95)", o.w * .35 * (1 - k * .5), 1 - k); x.globalCompositeOperation = "lighter"; x.globalAlpha = (1 - k) * (o.a ?? 1); const r = o.w * (.4 + .6 * grow); x.save(); x.translate(X, Y); x.rotate(o.rot || 0); x.scale(1, o.sy || 1); x.drawImage(raysSpr(o.rgb), -r, -r, r * 2, r * 2); x.restore(); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws += 2; }
    else if (o.code === "pillar") { const w = o.w * (k < .2 ? .4 + 3 * k : 1 - (k - .2) * .9), hgt = Y + 40; x.globalCompositeOperation = "lighter"; x.globalAlpha = fade; x.drawImage(pillarSpr(o.rgb), X - w / 2, Y - hgt, w, hgt + 10); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; glow(x, X, Y, `rgba(${o.rgb},.8)`, o.w * 1.1, fade); draws++; }
    else if (o.code === "bolt") { x.globalCompositeOperation = "lighter"; const top = [X + (o.dx || 0), -20], pts = zig(top, [X, Y], 10, 46); lightning(x, pts, 7 * (1 - k) + 2, `rgb(${o.rgb})`); for (let b = 0; b < 2; b++) { const j = 2 + Math.floor(Math.random() * 6), q = pts[j]; lightning(x, zig(q, [q[0] + (Math.random() - .5) * 120, q[1] + 40 + Math.random() * 60], 4, 22), 2.5 * (1 - k) + .8, `rgb(${o.rgb})`); } x.globalCompositeOperation = "source-over"; glow(x, X, Y, `rgba(${o.rgb},.9)`, 90, 1 - k); }
    else if (o.code === "shock") { x.globalCompositeOperation = "lighter"; const r = o.w * grow; ellipseG(x, X, Y, r, r * .32, null, `rgba(${o.rgb},${1 - k})`, 10 * (1 - k) + 2); ellipseG(x, X, Y, r * .7, r * .22, null, `rgba(255,255,255,${(1 - k) * .8})`, 3); x.globalCompositeOperation = "source-over"; draws += 2; }
  }
}
// 바닥 자국(그을림·금·서리) — 배경 바로 위, 캐릭터 아래. 3초에 걸쳐 사라짐
const DECALS = [], DSPR = {};
function decalSpr(kind) { if (DSPR[kind]) return DSPR[kind]; const [c, x] = mk(160, 80), r = rnd(kind.length * 17);
  if (kind === "scorch") { const g = x.createRadialGradient(80, 40, 4, 80, 40, 78); g.addColorStop(0, "rgba(16,6,2,.85)"); g.addColorStop(.55, "rgba(30,12,4,.55)"); g.addColorStop(1, "rgba(30,12,4,0)"); x.save(); x.scale(1, .5); x.translate(0, 40); x.fillStyle = g; x.fillRect(0, -40, 160, 160); x.restore(); }
  else if (kind === "crack") { x.strokeStyle = "rgba(20,10,4,.85)"; x.lineCap = "round"; for (let i = 0; i < 7; i++) { let px = 80, py = 40, a = i / 7 * TAU + r(); x.lineWidth = 4; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 5; j++) { a += (r() - .5) * .9; px += Math.cos(a) * 14; py += Math.sin(a) * 6; x.lineTo(px, py); x.lineWidth = 3 - j * .5; } x.stroke(); } const g = x.createRadialGradient(80, 40, 2, 80, 40, 40); g.addColorStop(0, "rgba(40,20,8,.6)"); g.addColorStop(1, "rgba(40,20,8,0)"); x.fillStyle = g; x.fillRect(0, 0, 160, 80); }
  else if (kind === "frost") { const g = x.createRadialGradient(80, 40, 4, 80, 40, 70); g.addColorStop(0, "rgba(230,250,255,.7)"); g.addColorStop(1, "rgba(160,220,255,0)"); x.save(); x.scale(1, .5); x.translate(0, 40); x.fillStyle = g; x.fillRect(0, -40, 160, 160); x.restore(); x.strokeStyle = "rgba(255,255,255,.7)"; x.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; x.beginPath(); x.moveTo(80, 40); x.lineTo(80 + Math.cos(a) * 46, 40 + Math.sin(a) * 18); x.stroke(); } }
  else if (kind === "rune") { x.strokeStyle = "rgba(60,20,90,.7)"; x.lineWidth = 3; ellipseG(x, 80, 40, 70, 30, "rgba(40,10,60,.45)", "rgba(120,60,200,.6)", 3); }
  DSPR[kind] = c; return c; }
function decal(kind, wx, wz, r, o) { if (NJ) return; DECALS.push(Object.assign({ kind, x: wx, z: wz, r, t0: now, life: 3.2, ember: kind === "scorch" }, o || {})); if (DECALS.length > 18) DECALS.shift(); }
function drawDecals(x) { for (let i = DECALS.length - 1; i >= 0; i--) { const d = DECALS[i], t = now - d.t0 - (d.delay || 0); if (t < 0) continue; const k = t / d.life; if (k >= 1) { DECALS.splice(i, 1); continue; }
  const X = sx(d.x), Y = gy(d.z), w = d.r * KX * 2 * Math.min(1, t * 8), a = k < .7 ? 1 : 1 - (k - .7) / .3; x.globalAlpha = a; x.drawImage(decalSpr(d.kind), X - w / 2, Y - w / 4, w, w / 2); draws++;
  if (d.ember && k < .6) { x.globalCompositeOperation = "lighter"; x.globalAlpha = (1 - k / .6) * .8; x.drawImage(glowSpr("rgba(255,110,30,.7)", 40), X - w * .35, Y - w * .12, w * .7, w * .24); x.globalCompositeOperation = "source-over"; draws++; } }
  x.globalAlpha = 1; }
// 맞은 적 튕김(뒤로 밀렸다 돌아옴 + 살짝 뜸)
const REC = new Map();
function recoil(id) { const r = REC.get(id); if (!r) return null; const k = (now - r.t0) / r.dur; if (k >= 1) { REC.delete(id); return null; } const e = (1 - k) * (1 - k); return [r.dir * r.amp * e, -Math.sin(Math.min(1, k * 2) * Math.PI) * r.amp * .45]; }
// 보스 등장: 위아래 검은 띠 + 이름 + 한 줄
const BOSS_TXT = { kiln: ["숯가마 도깨비", "모자란 장작이 제 발로 걸어왔구나!"], witch: ["수정 거울 마녀", "어느 거울 속의 내가 진짜일까?"] };
let intro = null;
function drawIntro(x, S) {
  const b = S.boss; if (b && b.st === "intro" && (!intro || intro.id !== b.id)) intro = { id: b.id, t0: now, kind: b.type };
  if (!intro) return; const t = now - intro.t0, D = 2.6; if (t > D || !S.boss) { if (t > D) intro = null; return; }
  const inK = ease(sat(t / .3)), outK = ease(sat((D - t) / .45)), k = Math.min(inK, outK), bar = LH * .12 * k;
  x.fillStyle = "#07040a"; x.fillRect(-20, -20, LW + 40, bar + 20); x.fillRect(-20, LH - bar, LW + 40, bar + 20); draws += 2;
  const T = BOSS_TXT[intro.kind] || ["", ""], tk = ease(sat((t - .25) / .35)) * outK, X = LW / 2, Y = LH - bar - 26;
  x.save(); x.globalAlpha = tk; x.textAlign = "center"; x.lineJoin = "round";
  x.font = "900 38px system-ui,-apple-system,sans-serif"; x.lineWidth = 7; x.strokeStyle = "rgba(10,4,8,.9)"; x.translate(X + (1 - tk) * 40, Y - 34); x.strokeText(T[0], 0, 0); x.fillStyle = intro.kind === "witch" ? "#cff6ff" : "#ffd08a"; x.fillText(T[0], 0, 0);
  x.fillStyle = intro.kind === "witch" ? "#7fe3ff" : "#ff7a2a"; x.fillRect(-120 * tk, 10, 240 * tk, 3);
  x.font = "700 18px system-ui,-apple-system,sans-serif"; x.lineWidth = 5; x.strokeText("“" + T[1] + "”", 0, 40); x.fillStyle = "#f4ecff"; x.fillText("“" + T[1] + "”", 0, 40);
  x.restore(); draws += 3;
}

// ───────── 초기화 ─────────
GV.init = (canvas, o) => {
  try { cv = canvas; cx = cv.getContext("2d", { alpha: false }); lite = !!(o && o.lite); PCAP = lite ? 150 : 300; GV.resize(); GV.ok = true; GV.ready = loadArt(); return true; }
  catch (e) { GV.err = String(e && e.message || e); return false; }
};
GV.resize = () => { if (!cv) return; const w = Math.max(1, cv.clientWidth || innerWidth), h = Math.max(1, cv.clientHeight || innerHeight); PR = Math.min(window.devicePixelRatio || 1, lite ? 1 : 2); cv.width = Math.round(w * PR); cv.height = Math.round(h * PR); VS = h / LH; LW = w / VS; };
GV.setLite = v => { lite = !!v; PCAP = lite ? 150 : 300; GV.resize(); };
GV.info = () => ({ calls: draws, parts: pAlive, cap: PCAP, pr: PR, lw: Math.round(LW) });
GV.project = (x, y, z, out) => { out = out || {}; out.x = sx(x) * VS; out.y = (gy(z) - y * KY) * VS; out.v = true; return out; };
GV.shake = s => { camShake = Math.max(camShake, Math.min(.5, s)); };

// ───────── 장면 ─────────
let stageKey = "", envKind = "forest";
GV.setStage = S => { const kind = S.stage === 0 ? "forest" : "mine", key = kind + ":" + S.phase + ":" + S.area; if (key === stageKey) return; stageKey = key; envKind = kind; bgLayers(kind); if (S.phase === "boss") { bossFrame(S.stage === 0 ? "kiln" : "witch"); if (S.stage === 0) buildKiln(); } };
GV.menu = (heroes, sel) => { stageKey = "menu"; envKind = "menu"; GV.menuHeroes = heroes; GV.menuSel = sel; };
let MENU_X = [0.3, 0.5, 0.7], MENU_FY = .78;
GV.menuLayout = (xs, fy) => { MENU_X = xs.map(v => v / (LW * VS)); MENU_FY = fy; };
const IX = (o, k, a) => o["o" + k] + (o[k] - o["o" + k]) * a;
function drawBg(x, kind, cam, boss) {
  const A = bgLayers(kind);
  x.drawImage(A.sky.img, 0, 0, LW, LH); draws++;
  const tile = (L, f, y, h) => { if (!L) return; const iw = L.img.width * (L.full ? LH / L.img.height : L.s), ih = h || L.img.height * L.s; let o = -((cam * f) % iw); if (o > 0) o -= iw; for (let X = o; X < LW; X += iw) { x.drawImage(L.img, X, y, iw, ih); draws++; } };
  tile(A.far, .2, 0, LH); if (boss) { const F = bossFrame(boss); x.drawImage(F.back, (LW - 960) / 2 - (cam * .3 % 1), 0, Math.max(960, LW), 350); draws++; } else tile(A.mid, .5, 0, LH);
  if (A.near) tile(A.near, 1, 0, LH); else tile(A.ground, 1, 280, 260);
}
function shadow(x, X, Y, w, a) { x.globalAlpha = .45 * (a ?? 1); ellipseG(x, X, Y, w, w * .26, "#0a0606"); x.globalAlpha = 1; draws++; }
GV.frame = (S, alpha, realDt, opts) => {
  if (!cx) return; frameNo++; draws = 0; NJ = !!(opts && opts.nojuice);
  const dt = Math.min(.05, realDt || .016); lastDt = dt; now = performance.now() / 1000; stepParticles(dt);
  if ((frameNo & 255) === 0) for (const [k, w] of WALK) if (frameNo - w.seen > 120) WALK.delete(k);
  cx.setTransform(PR * VS, 0, 0, PR * VS, 0, 0); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = lite ? "low" : "medium";
  if (!S) { drawMenu(cx, dt); return; }
  GV.setStage(S); simT = S.t;
  const p = S.p, px = IX(p, "x", alpha), pz = IX(p, "z", alpha), py = IX(p, "y", alpha);
  const visW = LW / KX, want = S.lock ? (S.phase === "boss" ? (S.lock.x0 + S.lock.x1) / 2 : (S.lock.x0 + S.lock.x1) / 2) : Math.max(S.camX, px);
  camX += (want - camX) * Math.min(1, dt * (S.lock ? 3 : 6)); if (Math.abs(camX - want) > 900 || (opts && opts.snap)) camX = want;
  const sk = NJ ? 0 : Math.min(.5, Math.max(S.shake || 0, camShake)); if (camShake > 0) camShake -= dt;
  const shx = sk > 0 ? Math.sin(now * 91) * 6 * sk / .25 : 0, shy = sk > 0 ? Math.sin(now * 77) * 4 * sk / .25 : 0;
  const x = cx; x.save(); x.translate(shx, shy);
  const boss = S.phase === "boss" ? (S.stage === 0 ? "kiln" : "witch") : null;
  drawBg(x, envKind, (camX - visW / 2) * KX, boss);
  drawDecals(x);
  if (boss === "kiln") drawLanes(x, S);
  drawHazards(x, S);
  drawTele(x, S);
  // 깊이 순서로 그릴 것 모으기
  const list = [];
  list.push({ z: pz, k: "p" });
  for (const e of S.en) { if (e.dead && simT - e.deadT > (e.boss ? 2.2 : .9)) continue; list.push({ z: IX(e, "z", alpha), k: "e", e }); }
  for (const r of S.props) if ((r.kind === "jar" || r.kind === "chest") && r.hp > 0 || r.kind === "mirror" || r.kind === "kiln" && false) list.push({ z: r.z, k: "r", r });
  for (const r of S.props) if (r.kind === "rail" && r.cart && simT >= r.cart.at) list.push({ z: r.cart.z, k: "cart", r });
  for (const q of S.pk) list.push({ z: q.z, k: "pk", q });
  for (const q of S.pr) list.push({ z: IX(q, "z", alpha), k: "pr", q });
  list.sort((a, b) => b.z - a.z);
  // 그림자 먼저
  for (const it of list) { if (it.k === "p") shadow(x, sx(px), gy(pz), 30, 1 - Math.min(.6, py / 140)); else if (it.k === "e" && it.e.type !== "wfake" && it.e.st !== "under") { const e = it.e, big = e.boss ? (e.type === "kiln" ? 110 : 46) : e.type === "hound" ? 40 : e.type === "armor" ? 34 : 26; shadow(x, sx(IX(e, "x", alpha)), gy(IX(e, "z", alpha)), big, 1 - Math.min(.7, IX(e, "y", alpha) / 140)); } }
  for (const it of list) {
    if (it.k === "p") drawHero(x, S, px, py, pz);
    else if (it.k === "e") drawEnemy(x, S, it.e, alpha);
    else if (it.k === "r") drawProp(x, it.r);
    else if (it.k === "cart") drawCart(x, it.r);
    else if (it.k === "pk") drawPickup(x, it.q);
    else if (it.k === "pr") drawProj(x, it.q, alpha);
  }
  drawTrees(x, S);
  drawSpells(x, S, px, py, pz);
  drawParticles(x, false); drawParticles(x, true);
  drawRings(x);
  drawOnce(x);
  // 앞 겹: 풀숲 / 보스 방 앞 기둥(등장 때 양옆에서 밀려 들어와 화면을 감쌈)
  if (boss) { const F = bossFrame(boss), slide = intro && !NJ ? (1 - ease(sat((now - intro.t0) / .7))) * 300 : 0; x.drawImage(F.left, -40 - slide - Math.max(0, (camX - S.lock.x0 - visW / 2) * .2), 0, 260, LH); x.drawImage(F.right, LW - 220 + slide + Math.max(0, (S.lock.x1 - camX - visW / 2) * .2), 0, 260, LH); draws += 2; }
  else { const A = bgLayers(envKind); if (A.fore) { const iw = A.fore.img.width * A.fore.s; let o = -(((camX - visW / 2) * KX * 1.3) % iw); if (o > 0) o -= iw; for (let X = o; X < LW; X += iw) { x.drawImage(A.fore.img, X, LH - 75, iw, 75); draws++; } } }
  drawEdges(x);
  x.restore();
  drawIntro(x, S);
  if (opts && opts.artcheck) artCheck(x);
};
function drawHero(x, S, px, py, pz) {
  const p = S.p, PS = poseSet("hero_" + S.hero);
  if (PS) { const blink = p.inv > 0 && p.st !== "roll" && p.st !== "down" && p.st !== "getup" && p.st !== "dead" && p.inv < 1.2 && (frameNo >> 2) % 2 === 0; if (blink) x.globalAlpha = .45;
    const HH = LOOK["hero_" + S.hero].h, m = heroMotion(p, S.H, now);
    if (m.walkRun != null) { const w = walkState("p", px, pz, HH, m.walkRun, PS.legs.spread); walkMotion(m, w, m.walkRun, HH); if (w.plant) stepDust(sx(px) + p.face * HH * PS.legs.spread * .8, gy(pz), p.face, HH, envKind === "mine"); }
    drawPoseChar(x, PS, "p", sx(px), gy(pz) - py * KY, HH, p.face, m, p.st === "hurt" && p.stT < .06); x.globalAlpha = 1; return; }
  const rig = buildRig("hero_" + S.hero); prepWhite(rig);
  const pose = heroPose(p, S.H, p.combo, now);
  const blink = p.inv > 0 && p.st !== "roll" && p.st !== "down" && p.st !== "getup" && p.st !== "dead" && p.st !== "block" && p.inv < 1.2 && (frameNo >> 2) % 2 === 0;
  if (blink) x.globalAlpha = .45;
  drawRig(x, rig, sx(px), gy(pz) - py * KY, rig.scale, p.face, pose, { white: p.st === "hurt" && p.stT < .06 });
  x.globalAlpha = 1;
  if (p.st === "block") glow(x, sx(px) + p.face * 30, gy(pz) - 90, "rgba(255,230,160,.5)", 50, .6);
}
const E_CHAR = { goblin: "enemy_goblin", shroom: "enemy_shroom", armor: "enemy_armor", witch: "boss_witch", wfake: "boss_witch" };
function drawEnemy(x, S, e, alpha) {
  const ex = IX(e, "x", alpha), ez = IX(e, "z", alpha), ey = IX(e, "y", alpha), X = sx(ex), Y = gy(ez) - ey * KY, white = e.flash > 0 && !e.dead;
  const fade = e.dead ? 1 - Math.min(1, (simT - e.deadT) / (e.boss ? 2.2 : .9)) : 1; x.globalAlpha = fade;
  const sq = white && !NJ ? 1 : 0;
  x.save(); x.translate(X, Y); x.scale(1 + .05 * sq, 1 - .07 * sq); x.translate(-X, -Y);
  const ec = e.type === "kiln" ? "boss_kiln" : E_CHAR[e.type] || "enemy_" + e.type, EPS = poseSet(ec);
  if (EPS) { const H0 = e.type === "kiln" ? 430 : (LOOK[ec] || { h: e.type === "hound" ? 70 : e.type === "bat" ? 60 : e.type === "mole" ? 80 : 130 }).h; if (e.type === "witch" || e.type === "wfake") glow(x, X, Y - H0 * .55, "rgba(127,227,255,.35)", H0 * .6, .8); if (e.type === "mole" && (e.st === "under" || e.st === "rumble")) { x.restore(); x.globalAlpha = 1; return; } const m = enemyMotion(e, now); if (m.walkRun != null && !e.dead) { const w = walkState(e.id, ex, ez, H0, m.walkRun, EPS.legs.spread); walkMotion(m, w, m.walkRun, H0); if (w.plant && H0 < 300) stepDust(X + e.face * H0 * EPS.legs.spread * .8, Y, e.face, H0 * .8, envKind === "mine"); }
    const rk = recoil(e.id); if (rk) { x.translate(rk[0], rk[1]); }
    drawPoseChar(x, EPS, e.id, X, Y, H0, e.face, m, white); }
  else if (e.type === "kiln") drawKiln(x, e, X, Y, e.face, white, now);
  else if (E_CHAR[e.type]) {
    const rig = buildRig(E_CHAR[e.type]); prepWhite(rig);
    const pose = enemyPose(e, now, e.type === "goblin" ? (e.tut ? .6 : .4) : .5);
    if (e.type === "witch" || e.type === "wfake") { const ph2 = S.boss && S.boss.ph === 2; glow(x, X, Y - 150, ph2 ? "rgba(180,140,255,.5)" : "rgba(127,227,255,.45)", 110, .8); for (let i = 0; i < 3; i++) { const a = now * (ph2 ? 3 : 1.6) + i * 2.09; const qx = X + Math.cos(a) * 70, qy = Y - 150 + Math.sin(a) * 26; ellipseG(x, qx, qy, 6, 14, ph2 ? "#d8b8ff" : "#cff6ff", "#2a4a6a", 2); } if (e.st === "vanish") x.globalAlpha = fade * Math.max(.05, 1 - e.stT / .45); }
    drawRig(x, rig, X, Y + (e.type === "witch" || e.type === "wfake" ? Math.sin(now * 2 + e.id) * 6 : 0), rig.scale, e.face, pose, { white });
  } else { drawBeast(x, e, X, Y, .5, e.face, white, now + e.id); }
  if (e.root > 0) for (let i = 0; i < 3; i++) { const a = i * 2.1; x.strokeStyle = "#5b3a8c"; x.lineWidth = 6; x.beginPath(); x.moveTo(X + Math.cos(a) * 20, Y); x.bezierCurveTo(X + Math.cos(a + 1) * 40, Y - 40, X + Math.cos(a + 2) * 30, Y - 80, X + Math.cos(a + 3) * 10, Y - 110 * Math.min(1, (3 - e.root) / .3)); x.stroke(); draws++; }
  if (e.stun > 0 && !e.dead) for (let i = 0; i < 3; i++) { const a = now * 6 + i * 2.1; ellipseG(x, X + Math.cos(a) * 22, Y - 140 + Math.sin(a) * 6, 4, 4, "#c8b8ff"); }
  x.restore(); x.globalAlpha = 1;
}
let PROPS = {};
function propImg(k) {
  if (PROPS[k]) return PROPS[k]; const O = "#1a100c"; let c, x;
  const art = k !== "mirror" && ART.man && ART.man.props && artImg(ART.man.props[k]);
  if (art) { const LH0 = { jar: 80, chest: 84, cart: 104 }[k] || 80, w = art.width * LH0 / art.height; [c, x] = mk(w * 2, LH0 * 2); x.drawImage(art, 0, 0, c.width, c.height); c.lk = 2; PROPS[k] = c; return c; }
  if (k === "jar") { [c, x] = mk(70, 80); shape(x, p => { p.moveTo(22, 10); p.lineTo(48, 10); p.quadraticCurveTo(70, 30, 62, 60); p.quadraticCurveTo(35, 84, 8, 60); p.quadraticCurveTo(0, 30, 22, 10); }, grad(x, 0, 0, 70, 80, ["#e0a060", "#b8743a", "#6a3a18"]), O, 4); hl(x, 18, 30, 52, 30, "#f0d0a0", 3); hl(x, 20, 26, 22, 50, "rgba(255,255,255,.5)", 3); }
  else if (k === "chest") { [c, x] = mk(110, 80); shape(x, p => p.rect(8, 30, 94, 46), grad(x, 0, 30, 0, 80, ["#a06a3a", "#6a4220"]), O, 4); shape(x, p => { p.moveTo(8, 34); p.quadraticCurveTo(55, -4, 102, 34); }, grad(x, 0, 0, 0, 34, ["#c8884a", "#8a5a32"]), O, 4); for (const a of [26, 84]) shape(x, p => p.rect(a - 5, 12, 10, 64), "#e0b040", O, 2); shape(x, p => p.rect(48, 36, 14, 16), "#ffd860", O, 2); }
  else if (k === "mirror") { [c, x] = mk(120, 210); shape(x, p => p.rect(10, 10, 100, 190), grad(x, 0, 0, 120, 0, ["#6a8aaa", "#3a5a7a"]), "#0c1a2a", 6); shape(x, p => p.rect(20, 20, 80, 170), grad(x, 20, 20, 100, 190, ["#e8fbff", "#7fd0ea", "#2a6a8a"]), null); for (let i = 0; i < 3; i++) hl(x, 30 + i * 18, 160, 80 + i * 18, 40, "rgba(255,255,255,.45)", 6 - i * 2); for (const a of [10, 110]) shape(x, p => { p.moveTo(a - 12, 20); p.lineTo(a, -16); p.lineTo(a + 12, 20); }, grad(x, a - 12, -16, a + 12, 20, ["#ffffff", "#7fe3ff", "#2a7aa8"]), "#0c1a2a", 3); }
  else if (k === "cart") { [c, x] = mk(130, 100); shape(x, p => p.rect(10, 20, 110, 56), grad(x, 0, 20, 0, 76, ["#8a5a32", "#4a2a14"]), O, 5); for (const [a, col] of [[40, "#a07cff"], [80, "#7fe3ff"], [60, "#bfa8ff"]]) shape(x, p => { p.moveTo(a - 16, 22); p.lineTo(a, -10); p.lineTo(a + 16, 22); }, col, O, 3); for (const a of [30, 100]) ellipseG(x, a, 82, 14, 14, "#2a2a30", "#0c0c10", 4); }
  PROPS[k] = c; return c;
}
function drawProp(x, r) {
  if (r.kind === "mirror") { const X = sx(r.x), Y = gy(r.z), im = propImg("mirror"); const hitT = r.hitT || -9, sh = simT - hitT < .25 ? Math.sin(now * 60) * 3 : 0;
    if (r.hp <= 0) { x.globalAlpha = .9; x.drawImage(im, 0, 120, 120, 90, X - 60, Y - 45, 120, 45); x.globalAlpha = 1; return; }
    x.drawImage(im, X - 60 + sh, Y - 205, 120, 210); draws++;
    x.globalCompositeOperation = "lighter"; const sw = (now * .4 + r.i * .3) % 1; x.globalAlpha = .5; x.fillStyle = "#ffffff"; x.beginPath(); x.moveTo(X - 40 + sw * 80, Y - 185); x.lineTo(X - 28 + sw * 80, Y - 185); x.lineTo(X - 52 + sw * 80, Y - 25); x.lineTo(X - 64 + sw * 80, Y - 25); x.fill(); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    if (r.hp < 3) { x.strokeStyle = "rgba(255,255,255,.9)"; x.lineWidth = 2; const cx0 = X - 6, cy0 = Y - 110, n = r.hp === 2 ? 4 : 9; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r.i; x.beginPath(); x.moveTo(cx0, cy0); x.lineTo(cx0 + Math.cos(a) * 24, cy0 + Math.sin(a) * 30); x.lineTo(cx0 + Math.cos(a + .3) * 44, cy0 + Math.sin(a + .3) * 70); x.stroke(); } if (r.hp === 1) { ellipseG(x, cx0, cy0, 22, 30, null, "rgba(255,255,255,.8)", 2); } }
    if (simT - hitT < .3) glow(x, X, Y - 110, "rgba(191,244,255,.8)", 80, 1 - (simT - hitT) / .3);
    return; }
  const im = propImg(r.kind), X = sx(r.x), Y = gy(r.z), w = im.width / (im.lk || 1), h = im.height / (im.lk || 1); x.drawImage(im, X - w / 2, Y - h + 6, w, h); draws++;
}
function drawCart(x, r) { const im = propImg("cart"), X = sx(r.x), Y = gy(r.cart.z), w = im.width / (im.lk || 1), h = im.height / (im.lk || 1); x.drawImage(im, X - w / 2, Y - h + 6, w, h); draws++; if ((frameNo & 1) === 0) spawn(X + (Math.random() - .5) * 60, Y - 4, (Math.random() - .5) * 80, -60, .3, "#ffd860", 4, 300); }
const PK_COL = { coin: ["#ffd23a", "#c88a1a"], silver: ["#e8eef4", "#8a9aa8"], gem: ["#ff5ab4", "#a81e6a"], red: ["#ff3b4a", "#a81e2e"], blue: ["#3b8cff", "#1e4aa8"], meat: ["#c8603a", "#7a3018"], dagger: ["#e8f4f8", "#6a7a88"], hatchet: ["#c8d0d8", "#6a4a2a"], oil: ["#6a4426", "#ff8a2a"], fire: ["#ffb43a", "#f0e0c0"], shadow: ["#8a5cc8", "#d8d0e8"], key: ["#ffd23a", "#8a5a10"] };
function drawPickup(x, q) { const X = sx(q.x), Y = gy(q.z) - (q.y > 0 ? q.y : 8 + Math.sin(now * 4 + q.id) * 4) * KY, C = PK_COL[q.kind] || ["#fff", "#888"];
  ellipseG(x, X, gy(q.z), 10, 3, "rgba(0,0,0,.35)");
  if (q.kind === "coin" || q.kind === "silver" || q.kind === "gem") { const w = Math.abs(Math.cos(now * 5 + q.id)) * 9 + 2; ellipseG(x, X, Y, w, q.kind === "gem" ? 12 : 9, C[0], C[1], 2); }
  else { x.fillStyle = C[1]; x.strokeStyle = "#1a100c"; x.lineWidth = 2; x.beginPath(); x.roundRect(X - 12, Y - 14, 24, 26, 6); x.fill(); x.stroke(); x.fillStyle = C[0]; x.beginPath(); x.roundRect(X - 8, Y - 10, 16, 16, 4); x.fill(); glow(x, X, Y, "rgba(255,240,180,.5)", 22, .7); }
  draws++; }
function drawProj(x, q, a) { const X = sx(IX(q, "x", a)), Y = gy(IX(q, "z", a)) - IX(q, "y", a) * KY, f = q.vx >= 0 ? 1 : -1;
  if (q.kind === "bolt") { glow(x, X, Y, "rgba(255,240,160,.9)", 26); ellipseG(x, X, Y, 6, 6, "#ffffff"); if ((frameNo & 1) === 0) spawn(X, Y, 0, 0, .25, "#fff3a8", 6, 0); }
  else if (q.kind === "arrow" || q.kind === "dagger") { x.save(); x.translate(X, Y); x.scale(f, 1); x.strokeStyle = "#5a3a22"; x.lineWidth = 4; x.beginPath(); x.moveTo(-26, 0); x.lineTo(14, 0); x.stroke(); x.fillStyle = "#e8f4f8"; x.beginPath(); x.moveTo(26, 0); x.lineTo(12, -6); x.lineTo(12, 6); x.fill(); x.restore(); }
  else if (q.kind === "hatchet" || q.kind === "oil") { x.save(); x.translate(X, Y); x.rotate(now * 18 * f); x.fillStyle = q.kind === "oil" ? "#6a4426" : "#c8d0d8"; x.strokeStyle = "#1a100c"; x.lineWidth = 3; x.beginPath(); x.roundRect(-12, -12, 24, 24, 6); x.fill(); x.stroke(); x.restore(); }
  else if (q.kind === "spore") { glow(x, X, Y, "rgba(156,242,122,.7)", 22); ellipseG(x, X, Y, 9, 9, "#bff59a", "#2a4a1a", 2); }
  else if (q.kind === "club") { x.save(); x.translate(X, Y); x.rotate(now * 20); const R = buildKiln(); x.scale(.25, .25); x.drawImage(R.club.img, -R.club.pivot[0], -R.club.img.height / 2); x.restore(); glow(x, X, Y, "rgba(255,120,40,.5)", 40); }
  if (q.refl) glow(x, X, Y, "rgba(255,240,160,.9)", 30); draws++; }
// 바닥 예고
const TELE_C = { fire: "255,74,31", ice: "127,227,255", earth: "192,138,74", bolt: "180,140,255", def: "255,59,59" };
function drawTele(x, S) {
  for (const tl of S.tele) {
    if (tl.minor && tl.shape === "rect") continue; if (tl.done && tl.icicle) continue;
    const k = sat((simT - tl.t0) / Math.max(.01, tl.hitAt - tl.t0)), act = simT >= tl.hitAt, col = TELE_C[tl.col] || TELE_C.def, pulse = .7 + .3 * Math.sin(now * 18);
    x.fillStyle = `rgba(${col},${act ? .25 : .16 + .22 * k})`; x.strokeStyle = `rgba(${col},${pulse})`; x.lineWidth = 3;
    if (tl.shape === "circle") { ellipseG(x, sx(tl.x), gy(tl.z), tl.r * KX, tl.r * KZ, `rgba(${col},.14)`, `rgba(${col},${pulse})`, 3); ellipseG(x, sx(tl.x), gy(tl.z), tl.r * KX * k, tl.r * KZ * k, `rgba(${col},.3)`); }
    else if (tl.shape === "rect") { x.beginPath(); x.moveTo(sx(tl.x0), gy(tl.z0)); x.lineTo(sx(tl.x1), gy(tl.z0)); x.lineTo(sx(tl.x1), gy(tl.z1)); x.lineTo(sx(tl.x0), gy(tl.z1)); x.closePath(); x.fill(); x.stroke(); }
    else if (tl.shape === "fan") { x.beginPath(); x.moveTo(sx(tl.x), gy(tl.z)); for (let i = 0; i <= 12; i++) { const a = -tl.a + i / 12 * tl.a * 2; x.lineTo(sx(tl.x + Math.cos(a) * tl.r * tl.f), gy(tl.z + Math.sin(a) * tl.r)); } x.closePath(); x.fill(); x.stroke(); }
    else if (tl.shape === "line") { x.lineCap = "round"; for (const [lw, a] of [[tl.w * 2 * KZ + 8, .25], [6, pulse]]) { x.strokeStyle = `rgba(${col},${a})`; x.lineWidth = lw; x.beginPath(); tl.pts.forEach((pt, i) => i ? x.lineTo(sx(pt[0]), gy(pt[1])) : x.moveTo(sx(pt[0]), gy(pt[1]))); x.stroke(); } }
    draws++;
  }
}
// 숯가마 무대: 깊이 3줄을 바닥에 늘 표시, 불길은 줄 전체를 덮는 불벽
function drawLanes(x, S) {
  const bands = [[8, 43], [43, 78], [78, 112]], X0 = sx(S.lock.x0), X1 = sx(S.lock.x1);
  bands.forEach(([a, b], i) => { x.fillStyle = i % 2 ? "rgba(0,0,0,.08)" : "rgba(255,160,80,.05)"; x.fillRect(X0, gy(b), X1 - X0, gy(a) - gy(b)); });
  x.strokeStyle = "rgba(255,180,110,.3)"; x.lineWidth = 2; for (const zb of [43, 78]) { x.beginPath(); x.moveTo(X0, gy(zb)); x.lineTo(X1, gy(zb)); x.stroke(); }
  for (const tl of S.tele) if (tl.shape === "lane") for (const l of tl.lanes) { const [a, b] = bands[l], act = simT >= tl.hitAt;
    if (!act) { const k = sat((simT - tl.t0) / (tl.hitAt - tl.t0)); x.fillStyle = `rgba(255,110,30,${.15 + .3 * k * (.7 + .3 * Math.sin(now * 20))})`; x.fillRect(X0, gy(b), X1 - X0, gy(a) - gy(b)); }
    else { const f = Math.min(1, (tl.until - simT) / .2); x.globalCompositeOperation = "lighter"; for (let i = 0; i < 26; i++) { const fx = X0 + (i + .5) / 26 * (X1 - X0), h = (80 + 50 * Math.sin(now * 14 + i * 1.7)) * f; const g = x.createLinearGradient(0, gy(a), 0, gy(a) - h); g.addColorStop(0, "rgba(255,150,40,.55)"); g.addColorStop(1, "rgba(255,60,10,0)"); x.fillStyle = g; x.beginPath(); x.moveTo(fx - 22, gy(a)); x.quadraticCurveTo(fx, gy(a) - h * 1.2, fx + 22, gy(a)); x.fill(); } x.globalCompositeOperation = "source-over"; if ((frameNo & 1) === 0) spawn(X0 + Math.random() * (X1 - X0), gy(lerp(a, b, Math.random())), 0, -120, .5, Math.random() < .5 ? "#ff6a1a" : "#ffd23a", 6, -40); } draws += 3; }
}
function drawHazards(x, S) {
  for (const h of S.hz) {
    if (h.kind === "ice") { x.fillStyle = "rgba(200,240,255,.28)"; x.fillRect(sx(h.x0), gy(h.z1), sx(h.x1) - sx(h.x0), gy(h.z0) - gy(h.z1)); x.strokeStyle = "rgba(230,250,255,.4)"; x.lineWidth = 2; for (let i = h.x0; i < h.x1; i += 40) { x.beginPath(); x.moveTo(sx(i), gy(h.z0)); x.lineTo(sx(i + 20), gy(h.z1)); x.stroke(); } }
    else if (h.kind === "icepatch") { const k = Math.min(1, h.t / .6), f = Math.min(1, h.life - h.t); ellipseG(x, sx(h.x), gy(h.z), h.r * KX * k, h.r * KZ * k, `rgba(200,240,255,${.35 * f})`, `rgba(230,250,255,${.6 * f})`, 2); }
    else if (h.kind === "fire") { const f = Math.min(1, (h.life - h.t) / .3); ellipseG(x, sx(h.x), gy(h.z), h.r * KX, h.r * KZ, `rgba(40,10,4,${.35 * f})`); glow(x, sx(h.x), gy(h.z) - 10, "rgba(255,110,30,.6)", h.r * 1.4, f); if ((frameNo & 1) === 0) spawn(sx(h.x + (Math.random() - .5) * h.r * 1.4), gy(h.z + (Math.random() - .5) * h.r), (Math.random() - .5) * 20, -80 - Math.random() * 60, .5, Math.random() < .5 ? "#ff6a1a" : "#ffd23a", 7, -30); }
    draws++;
  }
}
function drawTrees(x, S) { for (const f of S.fl) if (f.k === "tree") { const X = sx(f.x), base = gy(118); const k = (simT - (f.at - 1)) / 1, ang = k < 1 ? Math.sin(now * 30) * .02 : Math.min(Math.PI / 2 - .05, (simT - f.at) / .25 * (Math.PI / 2)); const fade = simT - f.at > 2 ? Math.max(0, 1 - (simT - f.at - 2)) : 1;
  x.save(); x.globalAlpha = fade; x.translate(X, base); x.rotate(ang * (f.dir || 1)); x.fillStyle = "#3a2416"; x.strokeStyle = "#0c0806"; x.lineWidth = 4; x.beginPath(); x.rect(-16, -300, 32, 300); x.fill(); x.stroke(); x.fillStyle = "#5a2a14"; x.beginPath(); x.moveTo(-90, -230); x.lineTo(0, -380); x.lineTo(90, -230); x.fill(); x.stroke(); for (let i = 0; i < 6; i++) { glow(x, (Math.random() - .5) * 120, -260 - Math.random() * 100, "rgba(255,120,30,.7)", 24, .8); } x.restore(); x.globalAlpha = 1; draws += 3; } }
const RINGS = []; function ring(X, Y, r0, r1, life, col) { RINGS.push({ X, Y, r0, r1, life, col, t0: now }); if (RINGS.length > 16) RINGS.shift(); }
function drawRings(x) { for (let i = RINGS.length - 1; i >= 0; i--) { const R = RINGS[i], k = (now - R.t0) / R.life; if (k >= 1) { RINGS.splice(i, 1); continue; } const r = lerp(R.r0, R.r1, 1 - (1 - k) * (1 - k)); x.globalCompositeOperation = "lighter"; ellipseG(x, R.X, R.Y, r, r * .34, null, `rgba(${R.col},${1 - k})`, 6 * (1 - k) + 2); x.globalCompositeOperation = "source-over"; draws++; } }
// 마법 8종 그리기 (화면을 채우게 크게)
const SP_ELEM = { quake: "earth", rampart: "light", feather: "wind", hawk: "wind", meteor: "fire", chain: "bolt", nova: "fire", roots: "shadow" };
// 코드로 그린 마법진: 바깥 고리 2 · 별 두 겹(서로 반대로 돎) · 글자 눈금 12
function magicCircle(x, X, Y, R, rgb, k) {
  x.save(); x.translate(X, Y); x.scale(1, .34); x.globalCompositeOperation = "lighter"; x.strokeStyle = `rgba(${rgb},${.9 * k})`; x.lineWidth = 4;
  x.beginPath(); x.arc(0, 0, R, 0, TAU); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(0, 0, R * .82, 0, TAU); x.stroke();
  const star = (pts, rr) => pts.forEach((j, i) => { const ang = j * TAU; i ? x.lineTo(Math.cos(ang) * R * rr, Math.sin(ang) * R * rr) : x.moveTo(Math.cos(ang) * R * rr, Math.sin(ang) * R * rr); });
  x.save(); x.rotate(now); x.beginPath(); star([0, 2 / 6, 4 / 6, 0], .8); star([1 / 6, 3 / 6, 5 / 6, 1 / 6], .8); x.stroke(); x.restore();   // 육각별
  x.save(); x.rotate(-now * 1.4); x.beginPath(); star([0, 2 / 5, 4 / 5, 1 / 5, 3 / 5, 0], .55); x.stroke(); x.restore();                    // 오각별
  x.rotate(-now * .6); x.fillStyle = `rgba(255,255,255,${.85 * k})`; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.fillRect(Math.cos(a) * R * .91 - 3, Math.sin(a) * R * .91 - 3, 6, 6); }
  x.restore(); x.globalCompositeOperation = "source-over"; glow(x, X, Y, `rgba(${rgb},.5)`, R * .9, k * .8); draws += 6;
}
function drawSpells(x, S, px, py, pz) {
  const p = S.p, PX = sx(px), PY = gy(pz) - py * KY;
  // 시전 정지: 화면 가장자리부터 어둡게(시전자 둘레는 밝게 남김) + 바닥 마법진 + 시전자 빛기둥 + 떠오르는 빛 알갱이
  if (S.freeze > 0 || p.st === "cast") { const k = p.st === "cast" ? 1 : sat(S.freeze / .2), el = SP_ELEM[p.castSpell] || "light", rgb = ELEM_RGB[el], G = gy(pz);
    const g = x.createRadialGradient(PX, PY - 90, 90, PX, PY - 90, 600); g.addColorStop(0, "rgba(8,3,20,0)"); g.addColorStop(1, `rgba(8,3,20,${.66 * k})`); x.fillStyle = g; x.fillRect(-40, -40, LW + 80, LH + 80); draws++;
    const R = 120 * (.55 + .45 * ease(k));
    if (!drawFx(x, "magic_circle", PX, G, { t: now, w: R * 2.2, sy: .34, rot: now * .9, a: k })) magicCircle(x, PX, G, R, rgb, k);
    x.globalCompositeOperation = "lighter"; x.globalAlpha = .55 * k; x.drawImage(pillarSpr(rgb), PX - 46, G - 300, 92, 306); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws++;
    glow(x, PX + p.face * 40, PY - 200, `rgba(${rgb},.9)`, 74, k);
    if (!NJ && (frameNo & 1) === 0) { const a = Math.random() * TAU; spawn(PX + Math.cos(a) * R, G + Math.sin(a) * R * .34, 0, -120 - Math.random() * 120, .6, `rgb(${rgb})`, 6, -40); } }
  for (const s of S.sp) {
    if (s.k === "quake") { const reach = Math.min(280, s.t * 700), front = s.x0 + s.f * reach;
      if (!NJ && s.t < .42 && (frameNo & 1) === 0) { const X = sx(front), Y = gy(s.z); for (let i = 0; i < 2; i++) spawn(X + (Math.random() - .5) * 30, Y - 6, s.f * (60 + Math.random() * 120), -260 - Math.random() * 200, .7, i ? "#7a5232" : "#a8784a", 7 + Math.random() * 7, 1100, 0, 0, Y + 10 + Math.random() * 20); spawn(X, Y - 10, s.f * 40, -60, .6, "#9a8070", 22, -20, 0, 3); }
      if (fxSet("quake")) { for (let d = 0; d <= reach; d += 64) { const age = s.t - d / 700; if (age < 0 || age > .6) continue; drawFx(x, "quake", sx(s.x0 + s.f * d), gy(s.z) + 8, { t: age, w: 170, ay: .85, flip: s.f, a: 1 - age / .6, seed: d }); } }
      else if (!drawSheet(x, "quake", sx(lerp(s.x0, front, .5)), gy(s.z), s.t, 2)) for (let d = 0; d < Math.min(280, s.t * 700); d += 36) { const X = sx(s.x0 + s.f * d), age = s.t - d / 700, h = Math.max(0, Math.sin(Math.min(1, age * 2.2) * Math.PI)) * 60; if (h <= 0) continue; for (const dz of [-24, 0, 24]) { const Y = gy(s.z + dz), v = ((d / 36 + dz / 24) % 3 + 3) % 3, w = 22 + v * 5, hh = h * (1 + v * .18), tx = X - w * .3 + dz * .2;   // 바위 판: 밝은 면 + 그늘 면 + 밑동 빛
          glow(x, X, Y - 4, "rgba(255,150,60,.55)", w * 1.6, Math.min(1, h / 40));
          x.lineJoin = "round"; x.fillStyle = "#9a7048"; x.beginPath(); x.moveTo(X - w, Y); x.lineTo(tx, Y - hh); x.lineTo(X + w * .12, Y - hh * .9); x.lineTo(X + w * .05, Y); x.closePath(); x.fill();
          x.fillStyle = "#4e3220"; x.beginPath(); x.moveTo(X + w * .05, Y); x.lineTo(X + w * .12, Y - hh * .9); x.lineTo(X + w * .75, Y - hh * .5); x.lineTo(X + w, Y); x.closePath(); x.fill();
          x.strokeStyle = "#24120a"; x.lineWidth = 3; x.beginPath(); x.moveTo(X - w, Y); x.lineTo(tx, Y - hh); x.lineTo(X + w * .12, Y - hh * .9); x.lineTo(X + w * .75, Y - hh * .5); x.lineTo(X + w, Y); x.stroke();
          hl(x, tx + 2, Y - hh + 4, X - w * .55, Y - hh * .35, "rgba(255,236,200,.75)", 2.5); } draws += 12; } }
    if (s.k === "dome") { const k = Math.min(1, s.t / .15) * Math.min(1, (s.life - s.t) / .3); if (!drawSheet(x, "rampart", PX, gy(pz), s.t, 1.4, 0, true)) { const R = 150 * (.6 + .4 * Math.min(1, s.t / .15)); x.globalCompositeOperation = "lighter"; x.globalAlpha = k; const g = x.createRadialGradient(PX, gy(pz), R * .6, PX, gy(pz), R); g.addColorStop(0, "rgba(255,240,160,0)"); g.addColorStop(1, "rgba(255,220,120,.45)"); x.fillStyle = g; x.beginPath(); x.ellipse(PX, gy(pz), R, R * 1.05, 0, Math.PI, 0); x.fill();
      x.strokeStyle = "rgba(255,240,170,.55)"; x.lineWidth = 2; for (let i = -4; i <= 4; i++) { x.beginPath(); x.ellipse(PX, gy(pz), R * Math.abs(Math.cos(i / 9 * Math.PI)), R * 1.05, 0, Math.PI, 0); x.stroke(); } for (let j = 1; j < 4; j++) { x.beginPath(); x.ellipse(PX, gy(pz) - R * 1.05 * j / 4 * 0, R * Math.cos(j / 4 * Math.PI / 2), R * .3 * Math.cos(j / 4 * Math.PI / 2), 0, 0, Math.PI * 2); x.stroke(); }
      for (const h of s.hits.slice(-4)) { const a = 1 - (simT - h.t) * 2; if (a > 0) glow(x, sx(h.x), gy(h.z) - h.y * KY, "rgba(255,250,200,.9)", 40, a); } x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws += 12; } }
    if (s.k === "feather") { const k = Math.min(1, s.t / .08) * Math.min(1, (s.life - s.t) / .15), X0 = sx(s.x0), X1 = sx(s.x0 + s.f * Math.min(1, s.t / .2) * 400), Y = gy(s.z) - 60;
      if (!drawSheet(x, "feather", X0, Y, s.t, 1.2 * s.f, 0, true)) { x.globalCompositeOperation = "lighter"; for (let i = 0; i < 4; i++) { const g = x.createLinearGradient(0, Y - 40, 0, Y + 40); g.addColorStop(0, "rgba(156,242,192,0)"); g.addColorStop(.5, `rgba(${i % 2 ? "232,255,243" : "156,242,192"},${.5 * k})`); g.addColorStop(1, "rgba(156,242,192,0)"); x.fillStyle = g; x.beginPath(); x.moveTo(X0, Y + Math.sin(now * 20 + i) * 10); for (let u = 0; u <= 1; u += .1) x.lineTo(lerp(X0, X1, u), Y - 30 + Math.sin(u * 12 + now * 25 + i * 2) * (20 + i * 6)); for (let u = 1; u >= 0; u -= .1) x.lineTo(lerp(X0, X1, u), Y + 30 + Math.sin(u * 12 + now * 25 + i * 2 + 1) * (20 + i * 6)); x.fill(); }
        x.globalCompositeOperation = "source-over"; for (let i = 0; i < 18; i++) { const u = ((i / 18 + s.t * 1.8) % 1), fx = lerp(X0, X1, u), fy = Y + Math.sin(u * 20 + i) * 36; x.save(); x.translate(fx, fy); x.rotate(u * 12 + i); x.fillStyle = "#f4fff8"; x.strokeStyle = "#5aa878"; x.lineWidth = 1.5; x.beginPath(); x.ellipse(0, 0, 4, 11, 0, 0, 7); x.fill(); x.stroke(); x.restore(); } draws += 22; } }
    if (s.k === "hawk") { const X = sx(s.x), Y = gy(s.z) - s.y * KY, fl = Math.sin(now * 18); if (!drawSheet(x, "hawk", X, Y, s.t, 1, 0, true)) { glow(x, X, Y, "rgba(156,242,192,.5)", 46); x.save(); x.translate(X, Y); x.scale(s.dive > 0 && s.tgt && s.tgt.x < s.x ? -1 : 1, 1); x.fillStyle = "#9a6a42"; x.strokeStyle = "#2a1a0a"; x.lineWidth = 3; for (const sgn of [-1, 1]) { x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-20, sgn * 0 - 30 * fl * sgn, -50, -10 - 30 * fl); x.quadraticCurveTo(-24, 6, 0, 6); x.fill(); x.stroke(); } x.fillStyle = "#e8e0d0"; x.beginPath(); x.ellipse(10, 0, 16, 9, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = "#ffd23a"; x.beginPath(); x.moveTo(26, -2); x.lineTo(36, 2); x.lineTo(24, 4); x.fill(); x.restore(); draws += 4; } }
    if (s.k === "meteor") for (const d of s.drops) { const k = 1 - (d.at - simT) / .5; if (k < 0 || d.done) continue; const TX = sx(d.x), TY = gy(d.z), fx = TX - 260 * (1 - k), fy = TY - 520 * (1 - k);
      const mn = fxSet("meteor") ? "meteor" : fxSet("fireball") ? "fireball" : null;
      if (!NJ && (frameNo & 1) === 0) spawn(fx - 6, fy - 12, -120 - Math.random() * 80, -240 - Math.random() * 120, .3, Math.random() < .5 ? "#ffd27a" : "#ff6a1a", 8, 0, 1, 1);
      if (mn) { glow(x, fx, fy, "rgba(255,150,50,.8)", 80, .9); drawFx(x, mn, fx, fy, { t: simT, w: 170, rot: -.46 + ((ART.man.fx[mn].rot) || 0), ay: .78, seed: d.x }); }
      else if (!drawSheet(x, "meteor", fx, fy, simT, 1.6, .46, true)) { x.globalCompositeOperation = "lighter"; const ux = -.447, uy = -.894, nx = -uy, ny = ux, Lt = 200, Wt = 30;   // 꼬리: 머리 → 뒤로 가늘어지는 불꽃 띠
        const g = x.createLinearGradient(fx, fy, fx + ux * Lt, fy + uy * Lt); g.addColorStop(0, "rgba(255,250,220,.95)"); g.addColorStop(.25, "rgba(255,170,60,.8)"); g.addColorStop(1, "rgba(255,60,10,0)"); x.fillStyle = g;
        x.beginPath(); x.moveTo(fx + nx * Wt, fy + ny * Wt); x.quadraticCurveTo(fx + ux * Lt * .5 + nx * Wt * .7, fy + uy * Lt * .5 + ny * Wt * .7, fx + ux * Lt, fy + uy * Lt); x.quadraticCurveTo(fx + ux * Lt * .5 - nx * Wt * .7, fy + uy * Lt * .5 - ny * Wt * .7, fx - nx * Wt, fy - ny * Wt); x.closePath(); x.fill();
        glow(x, fx, fy, "rgba(255,170,60,.95)", 70); glow(x, fx, fy, "rgba(255,255,230,1)", 26); x.globalCompositeOperation = "source-over"; ellipseG(x, fx, fy, 18, 18, "#fff4c0", "#ff6a1a", 4); draws += 6; } }
    if (s.k === "chain" && s.pts.length > 1) { const k = 1 - s.t / s.life; const pts = s.pts.map(q => [sx(q[0]), gy(q[2]) - q[1] * KY]); for (let i = 0; i + 1 < pts.length; i++) { const A = pts[i], B = pts[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]), an = Math.atan2(B[1] - A[1], B[0] - A[0]);
        if (drawFx(x, "chain_lightning", A[0], A[1], { t: s.t, w: L, h: Math.max(90, L * .32), rot: an, ax: 0, ay: .5, a: Math.min(1, k * 1.4), seed: i })) continue;
        x.globalCompositeOperation = "lighter"; const zz = zig(A, B, 9, 34); lightning(x, zz, 6 * k + 1.5, "#b48cff"); if (k > .3) { const q = zz[3 + (i % 3)]; lightning(x, zig(q, [q[0] + (Math.random() - .5) * 90, q[1] + 30 + Math.random() * 50], 4, 18), 2 * k + .6, "#d8c4ff"); } x.globalCompositeOperation = "source-over"; } for (const q of pts.slice(1)) glow(x, q[0], q[1], "rgba(200,170,255,.8)", 60, k); }
    if (s.k === "nova") { const k = Math.min(1, s.t / .4), R = 160 * KX * (1 - Math.pow(1 - k, 3)), X = sx(s.x), Y = gy(s.z), a = 1 - Math.max(0, (s.t - .35) / .35);
      if (!drawSheet(x, "nova", X, Y, s.t, 2.2)) { x.globalCompositeOperation = "lighter"; for (let i = 0; i < 36; i++) { const an = i / 36 * Math.PI * 2, fx = X + Math.cos(an) * R, fy = Y + Math.sin(an) * R * .34, h = (60 + 30 * Math.sin(now * 20 + i)) * a; const g = x.createLinearGradient(0, fy, 0, fy - h); g.addColorStop(0, `rgba(255,170,50,${.8 * a})`); g.addColorStop(1, "rgba(255,60,10,0)"); x.fillStyle = g; x.beginPath(); x.moveTo(fx - 18, fy); x.quadraticCurveTo(fx, fy - h * 1.3, fx + 18, fy); x.fill(); } ellipseG(x, X, Y, R, R * .34, null, `rgba(255,220,120,${a})`, 6); x.globalCompositeOperation = "source-over"; draws += 38; }
      if (fxSet("fireball") && a > 0) for (let i = 0; i < 8; i++) { const an = i / 8 * TAU + .2; drawFx(x, "fireball", X + Math.cos(an) * R, Y + Math.sin(an) * R * .34 - 30, { t: s.t, w: 96, rot: Math.atan2(Math.sin(an) * .34, Math.cos(an)) - Math.PI / 2 + ((ART.man.fx.fireball.rot) || 0), ay: .7, a, seed: i }); } }
    if (s.k === "roots") { for (const e of S.en) if (!e.dead && e.root > 0 && !drawFx(x, "poison_cloud", sx(e.x), gy(e.z) + 6, { t: now, w: 170, ay: .8, a: Math.min(1, e.root) * .85, seed: e.id }) && !drawSheet(x, "roots", sx(e.x), gy(e.z), 3 - e.root, 1)) { const X = sx(e.x), Y = gy(e.z); ellipseG(x, X, Y, 44, 12, "rgba(40,10,60,.55)"); } }
  }
  if (S.boss && S.boss.type === "witch" && S.boss.st === "beamF" && S.boss.tl) { const pts = S.boss.tl.pts.map(q => [sx(q[0]), gy(q[1]) - 60]); x.globalCompositeOperation = "lighter"; for (let i = 0; i + 1 < pts.length; i++) lightning(x, [pts[i], pts[i + 1]], 10 + Math.sin(now * 60) * 3, "#7fe3ff"); x.globalCompositeOperation = "source-over"; }
}

// ───────── 판 사건 → 효과 ─────────
GV.fx = (S, list, nojuice) => {
  if (!cx || !S) return;
  for (const e of list) {
    const t = e.t, at = (X, Y, Z) => [sx(X), gy(Z) - (Y || 0) * KY];
    if (t === "hit") { const [X, Y] = at(e.x, e.y, e.z), big = e.crit || e.boss, magic = e.kind === "magic", ec = e.elem && ELEM_RGB[e.elem] ? `rgb(${ELEM_RGB[e.elem]})` : "#ffd23a";
      if (!nojuice) { if (!e.boss && e.kind !== "dot") REC.set(e.id, { t0: now, dur: big ? .24 : .18, amp: big ? 14 : 9, dir: Math.sign(e.x - S.p.x) || S.p.face });
        if (fxSet("hit_spark")) once({ name: "hit_spark", x: e.x, y: e.y, z: e.z, w: (big ? 150 : 105) * (magic ? 1.15 : 1), rot: Math.random() * TAU, dur: .2, seed: Math.random() * 3 });
        else if (!drawSheetOnce("hit_spark", X, Y)) burst(X, Y, big ? 12 : 6, { c1: "#ffffff", c2: ec, sp: big ? 380 : 260, up: 40, life: .3, s: big ? 7 : 5, g: 0 });
        burst(X, Y, big ? 7 : 4, { c1: "#ffffff", c2: ec, sp: big ? 620 : 460, up: 30, life: .2, s: 6, g: 300, k: 1 });
        if (big) { ring(X, Y + 20, 10, 90, .25, "255,220,120"); once({ code: "flash", x: e.x, y: e.y, z: e.z, w: 70, rgb: ELEM_RGB[e.elem] || ELEM_RGB.def, dur: .16, rot: Math.random() * TAU }); } } }
    else if (t === "swing") { if (nojuice) continue; const p = S.p, [X, Y] = at(p.x, p.y + 60, p.z); slashes.push({ X: X + p.face * 40, Y, f: p.face, c: e.c | 0, last: !!e.last, dash: !!(e.dash || e.slide || e.launch), t0: now, col: S.hero === "iron" ? "255,190,110" : S.hero === "gale" ? "170,255,210" : "210,190,255" }); }
    else if (t === "die") { const [X, Y] = at(e.x, (e.y || 0) + 30, e.z); burst(X, Y, e.boss ? 60 : 16, { c1: "#3a2a2a", c2: "#ff8a3d", sp: e.boss ? 420 : 220, up: 160, life: .7, s: e.boss ? 10 : 7, g: 300, add: 0 }); burst(X, Y - 10, e.boss ? 20 : 6, { c1: "#ffd27a", c2: "#ff8a3d", sp: 260, up: 120, life: .5, s: 7, g: 200 });
      if (e.boss) { ring(X, Y, 20, 400, .8, "255,210,90"); once({ code: "flash", x: e.x, y: 60, z: e.z, w: 320, rgb: ELEM_RGB.fire, dur: .7 }); edgeFlash("fire", .8, .7); } }
    else if (t === "boom") { const [X, Y] = at(e.x, 0, e.z), big = !!e.meteor;
      if (fxSet("explosion")) once({ name: "explosion", x: e.x, y: 0, z: e.z, w: big ? 300 : 210, ay: .72, dur: .5, grow: 1, seed: Math.random() * 3 });
      if (!drawSheetOnce("explosion", X, Y, 1.4)) { ring(X, Y, 10, e.r * KX * 1.6, .4, "255,200,100"); burst(X, Y - 10, big ? 16 : 12, { c1: "#ffd23a", c2: "#ff5a1a", sp: 340, up: 260, life: .6, s: 9, g: 500 }); burst(X, Y - 10, 6, { c1: "#3a2a22", sp: 80, up: 120, life: .9, s: 20, g: -40, add: 0, k: 3 }); }
      if (!nojuice) { once({ code: "flash", x: e.x, y: 20, z: e.z, w: big ? 170 : 110, rgb: ELEM_RGB.fire, dur: .28, rot: Math.random() * TAU, sy: .8 }); once({ code: "shock", x: e.x, z: e.z, w: e.r * KX * 2.2, rgb: "255,170,80", dur: .35 });
        burst(X, Y - 14, big ? 8 : 5, { c1: "#fff2c0", c2: "#ff8a2a", sp: 700, up: 200, life: .28, s: 7, g: 600, k: 1 }); for (let i = 0; i < (big ? 4 : 2); i++) spawn(X + (Math.random() - .5) * 40, Y - 6, (Math.random() - .5) * 300, -300 - Math.random() * 200, .8, "#4a3426", 6 + Math.random() * 6, 1200, 0, 0, Y + Math.random() * 16);
        decal("scorch", e.x, e.z, e.r * 1.1); if (big) edgeFlash("fire", .3, .4); }
      camShake = Math.max(camShake, nojuice ? 0 : big ? .16 : .12); }
    else if (t === "spell") { const p = S.p, [X, Y] = at(p.x, 0, p.z), el = SP_ELEM[e.sp] || "light", rgb = ELEM_RGB[el], f = p.face;
      // 공통: 테두리 빛 + 시전자 빛기둥 + 손끝 햇살
      if (!nojuice) { edgeFlash(el, .45, .55); once({ code: "pillar", x: p.x, z: p.z, w: 110, rgb, dur: .45 }); once({ code: "flash", x: p.x + f * 30, y: 70, z: p.z, w: 120, rgb, dur: .3, rot: now }); }
      if (e.sp === "quake") { burst(X + f * 100, Y, 24, { c1: "#c08a4a", c2: "#6b4a2b", sp: 300, up: 300, life: .8, s: 9, g: 900, add: 0, fl: Y + 12 }); once({ code: "shock", x: p.x, z: p.z, w: 150, rgb: ELEM_RGB.earth, dur: .4 }); for (let d = 40; d <= 280; d += 48) decal("crack", p.x + f * d, p.z + (Math.random() - .5) * 16, 34, { delay: d / 700 }); }
      if (e.sp === "nova") { burst(X, Y - 30, 40, { c1: "#ff6a1a", c2: "#ffd23a", sp: 600, up: 60, life: .5, s: 9, g: 100 }); burst(X, Y - 30, 14, { c1: "#fff2c0", c2: "#ff8a2a", sp: 900, up: 0, life: .3, s: 7, g: 0, k: 1, flat: .34 }); once({ code: "flash", x: p.x, y: 10, z: p.z, w: 260, rgb, dur: .45, sy: .5 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; decal("scorch", p.x + Math.cos(a) * 120, clamp(p.z + Math.sin(a) * 60, 8, 112), 40, { delay: .25 }); } }
      if (e.sp === "rampart") { burst(X, Y - 100, 22, { c1: "#fff3a8", c2: "#ffc94d", sp: 220, up: 40, life: 1, s: 6, g: 20 }); once(fxSet("holy_pillar") ? { name: "holy_pillar", x: p.x, z: p.z, w: 230, ay: .96, dur: .9, seed: 0 } : { code: "pillar", x: p.x, z: p.z, w: 230, rgb, dur: .8 }); once({ code: "shock", x: p.x, z: p.z, w: 190, rgb, dur: .5 }); }
      if (e.sp === "hawk") { ring(X, Y - 120, 8, 80, .4, "156,242,192"); burst(X, Y - 120, 14, { c1: "#e8fff0", c2: "#8cffc4", sp: 420, up: 60, life: .35, s: 6, g: 0, k: 1 }); }
      if (e.sp === "feather") { for (let i = 0; i < 18; i++) spawn(X + f * 20, Y - 60 + (Math.random() - .5) * 70, f * (520 + Math.random() * 520), (Math.random() - .5) * 90, .32 + Math.random() * .2, i % 3 ? "#9cffc8" : "#ffffff", 6, 0, 1, 1); }
      if (e.sp === "meteor") { DARK = { t0: now, dur: 1.4, a: .45 }; }
      if (e.sp === "chain") { const c = S.sp.filter(q => q.k === "chain").pop(); DARK = { t0: now, dur: .5, a: .55 };
        if (c && c.pts.length > 1) { const q = c.pts[1]; if (fxSet("lightning")) { const [QX, QY] = at(q[0], q[1], q[2]); once({ name: "lightning", x: q[0], y: q[1], z: q[2], w: 150, h: QY + 30, ay: 1, dur: .32, seed: 1 }); } else once({ code: "bolt", x: q[0], y: q[1], z: q[2], rgb, dur: .26, dx: f * 60 });
          for (const r of c.pts.slice(1)) { const [RX, RY] = at(r[0], r[1], r[2]); burst(RX, RY, 6, { c1: "#ffffff", c2: "#c8aaff", sp: 600, up: 40, life: .25, s: 6, g: 0, k: 1 }); } } }
      if (e.sp === "roots") for (const s of S.en) if (!s.dead && s.root > 0) { burst(sx(s.x), gy(s.z), 8, { c1: "#5b3a8c", c2: "#1a1026", sp: 80, up: 60, life: .8, s: 14, g: 0, add: 0, k: 3 }); burst(sx(s.x), gy(s.z) - 20, 5, { c1: "#c08aff", c2: "#7a3aff", sp: 60, up: 120, life: .9, s: 6, g: -40 }); decal("rune", s.x, s.z, 34, { life: 3 }); } }
    else if (t === "cast") { const p = S.p, [X, Y] = at(p.x, 0, p.z), rgb = ELEM_RGB[SP_ELEM[e.sp]] || ELEM_RGB.light; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; spawn(X + Math.cos(a) * 70, Y + Math.sin(a) * 22, -Math.cos(a) * 40, -170, .55, i % 2 ? "#ffffff" : `rgb(${rgb})`, 6, 0); } }
    else if (t === "hurt") { if (!nojuice) camShake = Math.max(camShake, .16); const [X, Y] = at(e.x, e.y, e.z); burst(X, Y, 8, { c1: "#ff4a4a", c2: "#ffffff", sp: 220, up: 40, life: .3, s: 5, g: 0 }); }
    else if (t === "ting" || t === "perfect" || t === "blocked" || t === "guardbreak") { const [X, Y] = at(e.x, e.y || 40, e.z); burst(X, Y, t === "ting" ? 8 : 18, { c1: "#ffffff", c2: "#ffe080", sp: 340, up: 30, life: .22, s: 5, g: 0 }); if (t !== "ting") ring(X, Y + 30, 4, 70, .25, "255,255,220"); }
    else if (t === "prop") { const [X, Y] = at(e.x, 20, e.z), G = gy(e.z); burst(X, Y, e.broke ? 16 : 6, { c1: e.kind === "chest" ? "#e0b040" : "#b8743a", c2: "#6a3a18", sp: 260, up: 260, life: .6, s: 8, g: 900, add: 0, fl: G + 6 });
      if (e.broke && !nojuice) { const n = e.kind === "chest" ? 18 : 4; for (let i = 0; i < n; i++) spawn(X + (Math.random() - .5) * 20, Y - 10, (Math.random() - .5) * 360, -320 - Math.random() * 260, 1 + Math.random() * .4, i % 7 === 6 ? "#ff5ab4" : i % 4 === 3 ? "#e8eef4" : "#ffd23a", 9, 1300, 0, 2, G + 4 + Math.random() * 14);
        if (e.kind === "chest") { once({ code: "flash", x: e.x, y: 30, z: e.z, w: 120, rgb: "255,220,120", dur: .4 }); once({ code: "pillar", x: e.x, z: e.z, w: 70, rgb: "255,220,120", dur: .6 }); } } }
    else if (t === "mirror") { const [X, Y] = at(e.x, 60, e.z); burst(X, Y, e.broke ? 34 : 12, { c1: "#bff4ff", c2: "#ffffff", sp: 380, up: 200, life: .6, s: 7, g: 700 }); }
    else if (t === "treefall") { const X = sx(e.x); for (let z = 10; z < 120; z += 14) burst(X, gy(z), 3, { c1: "#ff8a3d", c2: "#3a2a22", sp: 120, up: 160, life: .7, s: 9, g: 300, add: 0 }); camShake = Math.max(camShake, nojuice ? 0 : .2); }
    else if (t === "slam") { const [X, Y] = at(e.x, 0, e.z); ring(X, Y, 20, 230, .45, "255,140,60"); burst(X, Y, 26, { c1: "#c08a4a", c2: "#ff8a3d", sp: 420, up: 300, life: .6, s: 10, g: 900, add: 0 }); }
    else if (t === "icicle") { const [X, Y] = at(e.x, 0, e.z); if (fxSet("ice_storm")) once({ name: "ice_storm", x: e.x, z: e.z, w: 190, ay: .8, dur: .45, seed: Math.random() * 3 }); decal("frost", e.x, e.z, 40); burst(X, Y, 16, { c1: "#bff4ff", c2: "#ffffff", sp: 300, up: 220, life: .5, s: 6, g: 800 }); ring(X, Y, 6, 70, .3, "191,244,255"); }
    else if (t === "shatter" || t === "vanish" || t === "appear" || t === "split") { const b = S.boss; const X0 = e.x ?? (b && b.x), Z0 = e.z ?? (b && b.z); if (X0 != null) { const [X, Y] = at(X0, 80, Z0); burst(X, Y, 24, { c1: "#bff4ff", c2: "#8a5cff", sp: 260, up: 60, life: .6, s: 8, g: 0 }); } }
    else if (t === "pop") { const [X, Y] = at(e.x, 0, e.z); burst(X, Y, 18, { c1: "#e8f8ff", c2: "#8aa0b0", sp: 260, up: 300, life: .5, s: 9, g: 900, add: 0 }); }
    else if (t === "blink") { for (let i = 0; i < 16; i++) { const u = i / 16; spawn(sx(lerp(e.x0, e.x1, u)), gy(e.z) - 40 - Math.random() * 80, 0, -20, .5, i % 2 ? "#fff3a8" : "#b48cff", 9, 0); } }
    else if (t === "lvl") { const p = S.p, [X, Y] = at(p.x, 0, p.z); once(fxSet("holy_pillar") ? { name: "holy_pillar", x: p.x, z: p.z, w: 200, ay: .96, dur: .9 } : { code: "pillar", x: p.x, z: p.z, w: 150, rgb: ELEM_RGB.light, dur: .8 }); for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; spawn(X + Math.cos(a) * 40, Y - i * 4, 0, -100, 1, i % 2 ? "#ffd23a" : "#ffffff", 7, 0); } }
    else if (t === "potion") { const p = S.p, [X, Y] = at(p.x, 0, p.z); for (let i = 0; i < 14; i++) spawn(X + (Math.random() - .5) * 60, Y - Math.random() * 40, 0, -120 - Math.random() * 60, .7, e.kind === "blue" ? "#5aa8ff" : "#ff5a6a", 7, 0); }
    else if (t === "blow" || t === "juggle") { const e2 = S.en.find(q => q.id === e.id); if (e2 && !nojuice) { const [X, Y] = at(e2.x, e2.y + 40, e2.z); if (t === "blow") { ring(X, gy(e2.z), 6, 90, .22, "255,240,200"); camShake = Math.max(camShake, .1); } else burst(X, Y, 6, { c1: "#ffffff", c2: "#ffd23a", sp: 300, up: 60, life: .25, s: 6, g: 0 }); } }
    else if (t === "land" && e.e) { const [X, Y] = at(e.x, 0, e.z); burst(X, Y, 6, { c1: "#8a7a6a", sp: 120, up: 40, life: .4, s: 14, g: 0, add: 0, k: 3 }); }
    else if (t === "bossdie") { shard = { t0: now, x: e.x, z: e.z }; }
    else if (t === "boss") { if (!nojuice) { camShake = Math.max(camShake, .3); edgeFlash(e.kind === "witch" ? "ice" : "fire", .9, .5); } }
  }
};
const sheetsOnce = []; function drawSheetOnce(name, X, Y, sc) { if (!sheet(name)) return false; sheetsOnce.push({ name, X, Y, sc: sc || 1, t0: now }); return true; }
const slashes = []; let shard = null;
// 휘두름 궤적·한 번짜리 시트·잿불 조각은 입자 다음에 그린다
const _drawRings = drawRings; drawRings = function (x) { _drawRings(x);
  for (let i = slashes.length - 1; i >= 0; i--) { const s = slashes[i], k = (now - s.t0) / .14; if (k >= 1) { slashes.splice(i, 1); continue; } if (drawSheet(x, "slash", s.X, s.Y, now - s.t0, s.f)) continue;
    if (drawFx(x, "slash_arc", s.X - s.f * 10, s.Y, { t: now - s.t0, w: (s.last ? 250 : 190), flip: s.f, rot: s.f * ((s.c % 2 ? .5 : -.35) + (s.last ? -.6 : 0)), a: 1 - k * k, fps: 20 })) continue; x.save(); x.translate(s.X, s.Y); x.scale(s.f, 1); x.rotate((s.c % 2 ? .7 : -.5) + (s.last ? -1 : 0)); x.globalCompositeOperation = "lighter"; const R = s.last ? 110 : 80;
    for (const [w, a] of [[26, .35], [12, .8], [4, 1]]) { x.strokeStyle = `rgba(${a === 1 ? "255,255,255" : s.col},${a * (1 - k)})`; x.lineWidth = w; x.lineCap = "round"; x.beginPath(); x.arc(0, 0, R, -1.1, 1.0 - k * .3); x.stroke(); } x.restore(); draws += 3; }
  for (let i = sheetsOnce.length - 1; i >= 0; i--) { const s = sheetsOnce[i]; if (drawSheet(x, s.name, s.X, s.Y, now - s.t0, s.sc)) sheetsOnce.splice(i, 1); }
  if (shard) { const k = (now - shard.t0) / 1.3; if (k > 1.05) shard = null; else { const u = sat(k), e2 = u * u * (3 - 2 * u), S = lastS; if (S) { const X = lerp(sx(shard.x), sx(S.p.x), e2), Y = lerp(gy(shard.z) - 100, gy(S.p.z) - 120, e2) - Math.sin(u * Math.PI) * 160; glow(x, X, Y, "rgba(255,170,60,.9)", 60); ellipseG(x, X, Y, 9, 16, "#fff0b0", "#ff8a3a", 3); spawn(X, Y, (Math.random() - .5) * 60, (Math.random() - .5) * 60, .4, "#ffd23a", 6, 0); } } }
};
let lastS = null; const _frame = GV.frame; GV.frame = (S, a, dt, o) => { lastS = S; _frame(S, a, dt, o); };

// ───────── 메뉴: 모닥불 앞 영웅 셋 ─────────
function drawMenu(x, dt) {
  const cover = ART.man && ART.man.bg && ART.man.bg.menu && artImg(ART.man.bg.menu.cover);
  if (cover) { const k = Math.max(LW / cover.width, LH / cover.height); x.drawImage(cover, (LW - cover.width * k) / 2, (LH - cover.height * k) / 2, cover.width * k, cover.height * k); draws++; }
  else { const A = bgLayers("menu"); x.drawImage(A.sky.img, 0, 0, LW, LH); x.drawImage(A.far.img, 0, 0, A.far.img.width, LH); x.drawImage(A.mid.img, -200, 0, A.mid.img.width, LH); x.drawImage(A.ground.img, 0, 280, A.ground.img.width, 260); draws += 4; }
  const fx0 = LW / 2, fy0 = MENU_FY * LH - 120;
  glow(x, fx0, fy0, "rgba(255,140,50,.6)", 260, .8 + .2 * Math.sin(now * 13));
  x.fillStyle = "#4a3020"; x.strokeStyle = "#140a06"; x.lineWidth = 4; for (const a of [-.5, .5, 0]) { x.save(); x.translate(fx0, fy0 + 14); x.rotate(a); x.beginPath(); x.roundRect(-50, -7, 100, 14, 6); x.fill(); x.stroke(); x.restore(); }
  for (let i = 0; i < 3; i++) spawn(fx0 + (Math.random() - .5) * 40, fy0, (Math.random() - .5) * 30, -120 - Math.random() * 80, .7, Math.random() < .5 ? "#ff6a1a" : "#ffd23a", 10, -60);
  drawParticles(x, true);
  const hs = GV.menuHeroes || [], sel = GV.menuSel;
  hs.forEach((h, i) => { const PS = poseSet("hero_" + h); if (PS) { const X = MENU_X[i] * LW, Y = MENU_FY * LH - 8; shadow(x, X, Y, 34, 1); drawPoseChar(x, PS, "m" + i, X, Y, LOOK["hero_" + h].h * (sel === h ? 1.12 : 1), i === 2 ? -1 : 1, sel === h ? { pose: "attack", trail: (now % 1.6) < .3, rx: (now % 1.6) < .3 ? 10 : 0 } : { pose: "idle", sy: 1 + Math.sin(now * 2.4 + i) * .012 }); return; }
    const rig = buildRig("hero_" + h); const X = MENU_X[i] * LW, Y = MENU_FY * LH - 8; shadow(x, X, Y, 34, 1); const on = sel === h; const pose = on ? strike(POSE["atk" + (Math.floor(now * .6) % 3)], (now * .6) % 1 * 1.4, .42) : cycle(POSE.idle, now * .8 + i); drawRig(x, rig, X, Y, rig.scale * (on ? 1.12 : 1), i === 2 ? -1 : 1, pose); });
}
GV.menuPos = i => ({ x: MENU_X[i] * LW * VS, y: (MENU_FY * LH - 100) * VS });

// ───────── 미리 굽기 (부품·배경·흰 실루엣) ─────────
GV.warmUp = () => { const t0 = performance.now(); for (const c of ["hero_iron", "hero_gale", "hero_star", "enemy_goblin", "enemy_hound", "enemy_shroom", "enemy_armor", "enemy_bat", "enemy_mole", "boss_kiln", "boss_witch"]) poseSet(c); for (const c of ["hero_iron", "hero_gale", "hero_star", "enemy_goblin", "enemy_shroom", "enemy_armor", "boss_witch"]) prepWhite(buildRig(c)); for (const b of ["hound", "bat", "mole"]) beast(b); buildKiln(); for (const k of ["forest", "mine", "menu"]) bgLayers(k); bossFrame("kiln"); bossFrame("witch"); for (const k of ["jar", "chest", "mirror", "cart"]) propImg(k); return performance.now() - t0; };
// 초상: 인형을 작은 캔버스에 그려 이미지로
GV.portrait = (type, w, h, sil) => {
  const [c, x] = mk(w, h);
  const man = ART.man && ART.man.ui && ART.man.ui["portrait_hero_" + type]; const im = man && artImg(man); if (im && !sil) { x.drawImage(im, 0, 0, w, h); return c.toDataURL(); }
  { const ch = type === "kiln" ? "boss_kiln" : type === "witch" ? "boss_witch" : /^(hero|enemy|boss)_/.test(type) ? type : "hero_" + type, PS = poseSet(ch);
    if (PS) { const [P] = pickPose(PS, sil ? "attack" : "idle"), k = Math.min(w / P.img.width, h / P.img.height) * .96; x.drawImage(P.img, (w - P.img.width * k) / 2, h - P.img.height * k, P.img.width * k, P.img.height * k); if (sil) { x.globalCompositeOperation = "source-in"; x.fillStyle = "#120a18"; x.fillRect(0, 0, w, h); } return c.toDataURL(); } }
  if (type === "kiln") { x.save(); x.translate(w / 2, h * .98); drawKiln(x, { st: "slamW", stT: .5, ph: 1, back: 0, face: 1 }, 0, 0, 1, false, 0); x.restore(); x.save(); x.scale(.45, .45); x.restore(); }
  else { const rig = buildRig(type === "witch" ? "boss_witch" : type.startsWith("hero") || type.startsWith("enemy") || type.startsWith("boss") ? type : "hero_" + type), s = h * .92 / ((LOOK[rig.char] || { h: 170 }).h) * rig.scale; drawRig(x, rig, w / 2, h * .98, s, 1, type === "witch" || type === "boss_witch" ? POSE.cast[0] : P0); }
  if (type === "kiln") { const [c2, x2] = mk(w, h); x2.save(); x2.translate(w / 2, h); x2.scale(.42 * h / 540 * 2, .42 * h / 540 * 2); drawKiln(x2, { st: "slamW", stT: .5, ph: 1, back: 0 }, 0, 0, 1, false, 0); x2.restore(); x.clearRect(0, 0, w, h); x.drawImage(c2, 0, 0); }
  if (sil) { x.globalCompositeOperation = "source-in"; x.fillStyle = "#120a18"; x.fillRect(0, 0, w, h); }
  return c.toDataURL();
};
// 그림 점검 (?artcheck): 그림 수·그리기 수 + 포즈 그림 줄(발을 같은 바닥선에 맞춰 나란히, 빨간 눈금 = 발 기준점, 주황 선 = idle 머리 높이)
function artCheck(x) {
  x.save(); x.setTransform(PR * VS, 0, 0, PR * VS, 0, 0); x.translate(0, 64);   // HUD 아래
  const chars = ART.man && ART.man.chars ? Object.keys(ART.man.chars).filter(c => ART.man.chars[c].poses) : [], rowH = 120, ord = ["idle", "walk", "attack", "cast", "hit", "down", "jump", "block", "run"];
  x.fillStyle = "rgba(10,8,14,.78)"; x.fillRect(0, 0, LW, 26 + chars.length * rowH);
  x.fillStyle = "#fff"; x.font = "12px monospace"; x.fillText(`art ${Object.keys(ART.img).length} images · manifest ${ART.man ? "yes" : "no (placeholders)"} · draws ${draws} · particles ${pAlive}/${PCAP}`, 10, 17);
  chars.forEach((c, r) => { const set = poseSet(c); if (!set) return; const base = 26 + (r + 1) * rowH - 10, k = 92 / set.refH, names = ord.filter(n => set.imgs[n]);
    x.strokeStyle = "#ffd23a"; x.lineWidth = 1; x.beginPath(); x.moveTo(8, base + .5); x.lineTo(LW - 8, base + .5); x.stroke();
    x.strokeStyle = "#ff8a3a"; x.beginPath(); x.moveTo(8, base - 92.5); x.lineTo(LW - 8, base - 92.5); x.stroke();
    x.fillStyle = "#cfc6e0"; x.fillText(c, 10, base - 98);
    names.forEach((n, i) => { const P = set.imgs[n], X = 70 + i * Math.min(150, (LW - 90) / names.length);
      x.drawImage(P.img, X - P.foot[0] * k, base - P.foot[1] * k, P.img.width * k, P.img.height * k);
      x.fillStyle = "#ff3a3a"; x.fillRect(X - 1, base - 6, 2, 12); x.fillStyle = "#fff"; x.fillText(n, X - 14, base + 9); }); });
  x.restore();
}
GV.art = ART; GV.HUMAN = HUMAN; GV.POSE = POSE;
window.GV = GV;
})();
