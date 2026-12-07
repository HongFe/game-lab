// G040 잿불 원정대 v2 — 2D 캔버스 화면 (외부 라이브러리 없음). build.mjs 가 이 파일을 game/index.html 에 그대로 넣는다
// 판·규칙은 logic 구간이 맡고, 여기는 '보이는 것'만.
//   논리 화면: 높이 540 고정, 너비 = 540 × 화면비. 세계 x 1 = 1.4px, 깊이 z 1 = 1.5px(앞 z0 → y 506), 높이 y 1 = 1.3px 위
//   캐릭터 = 종이 인형(관절마다 부품 그림). 그림은 art/manifest.json(빌드 때 window.G040_ART 로 들어옴) → 없으면 코드가 칠한 자리표시 그림
//   마법 = 큰 효과(자리표시는 코드로, 시트가 있으면 시트 프레임으로). 시전 때 잠깐 멈춤(판 규칙 S.freeze) + 시전자 둘레만 어둡게(화면 전체 번쩍임 없음)
//   성능: 모든 부품·배경은 처음에 한 번 캔버스로 굽고 매 프레임은 drawImage 만. 필터·shadowBlur 안 씀. 입자 CPU 풀 300(가볍게 150)
(function () {
"use strict";
const GV = { ok: false, err: "" };
const LH = 540, KX = 1.4, KZ = 1.5, KY = 1.3, GY0 = 506;   // 2.2: 세계를 한 발 물러서 봄(가로 1.6 → 1.4) + 깊이 띠를 넓힘(1.3 → 1.5, 화면 31%)
const CH = .7, BK = .85;   // 2.2: 캐릭터 키 = 2.1 의 70%(무쇠 184 → 129px = 화면 24%), 보스는 85% — 상대적으로 맵이 넓어 보이게
let cv, cx, LW = 960, VS = 1, PR = 1, lite = false, now = 0, simT = 0, camX = 0, camV = 0, camLook = 0, camShake = 0, draws = 0, frameNo = 0, NJ = false;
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
  const height = (ART.man && ART.man.chars && ART.man.chars[char] && ART.man.chars[char].height) || 560;   // 2.2: 자리표시 인형의 실제 키(발 → 머리 ≈ 560, 2배 기준)로 맞춤 — 그림 캐릭터와 비율 통일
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
  if (st === "crush") return Object.assign({}, POSE.launch[1] || POSE.launch[0], { lean: 360 * sat((p.stT - .06) / .3) });   // 2.3 비상기: 한 바퀴 돌며 쓸기
  if (st === "rise") return strike(POSE.launch, p.stT / .36, .25);
  if (st === "back") return strike(POSE.atk2, p.stT / .34, .3);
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
  if (st === "wind" || st === "slamW" || st === "throwW" || st === "beamW" || st === "upW") return mixPose(P0, POSE.wind[0], ease(sat(e.stT / (wind || .4))));
  if (st === "rec" || st === "slamR" || st === "throwF" || st === "beamF" || st === "upR") return POSE.rec[0];
  if (st === "hurt" || st === "stagger") return POSE.hit[0];
  if (st === "down" || st === "air" || st === "sit") return st === "air" ? Object.assign({}, POSE.down[0], { lean: -40 - sat(e.stT * 2) * 40, ry: 60 }) : POSE.down[0];
  if (st === "getup") return mixPose(POSE.down[0], P0, sat(e.stT / .4));
  if (st === "guard") return POSE.block[0];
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
// 2.2 움직임 다듬기: 걷기↔서기 사이 기울기·눌림을 부드럽게 잇고, 멈추는 순간 발을 딛으며 살짝 눌림(미끄러지는 느낌 대신 '섰다')
const SMS = new Map();
function smoothMotion(key, m) {
  let s = SMS.get(key); const loco = m.pose === "walk" || m.pose === "run" || m.pose === "idle";
  if (!s || frameNo - s.seen > 3) { s = { rot: m.rot || 0, seen: frameNo, walk: false, stopT: -9 }; SMS.set(key, s); }
  const k = 1 - Math.exp(-lastDt * 16), walking = m.walk != null;
  if (loco) { s.rot += ((m.rot || 0) - s.rot) * k; m.rot = s.rot; } else s.rot = m.rot || 0;
  if (s.walk && !walking && loco) s.stopT = now;
  s.walk = walking; s.seen = frameNo;
  const st = now - s.stopT; if (st < .22 && !walking && loco && !NJ) { const u = st / .22, d = Math.sin(u * Math.PI) * (1 - u); m.sy = (m.sy || 1) * (1 - .05 * d); m.sx = (m.sx || 1) * (1 + .03 * d); }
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
  else if (st === "dland") { const u = sat(p.stT / .38); m.pose = "attack"; m.rot = lerp(26, 4, u); m.sy = lerp(.84, 1, ease(u)); m.sx = lerp(1.08, 1, u); m.ry = lerp(6, 0, u); }   // 2.4 내려찍기 착지 빈틈
  else if (st === "launch") { m.pose = "attack"; m.ry = -Math.sin(sat(p.stT / .38) * Math.PI) * 18; m.rot = -10; m.trail = p.stT > .08 && p.stT < .25; }
  else if (st === "jump" || p.y > 0) { m.pose = p.jhit ? "attack" : "jump"; m.rot = p.dstab ? 30 : p.vy > 0 ? -6 : 6; m.sy = p.vy > 200 ? 1.05 : 1; m.trail = !!p.dstab; }
  else if (st === "cast") { m.pose = "cast"; m.glow = "rgba(255,230,150,.55)"; m.ry = -6 - Math.sin(t * 10) * 2; m.scaleMul = 1.02; }
  else if (st === "hurt") { m.pose = "hit"; m.rx = -10 * (1 - sat(p.stT / .3)); m.rot = -8; m.flashK = Math.max(0, 1 - p.stT / .1); }
  else if (st === "down" || st === "dead") { m.pose = "down"; m.rx = -lerp(30, 0, sat(1 - p.stT / .3)); }
  else if (st === "getup") { m.pose = "down"; m.rot = 0; if (sat(p.stT / .4) > .5) m.pose = "idle"; }
  else if (st === "block") { m.pose = "block"; m.sx = .97; m.ry = 3; m.glow = "rgba(255,230,160,.35)"; }
  else if (st === "roll") { m.pose = "jump"; m.rot = 360 * sat(p.stT / .38); m.ry = -20; }
  else if (st === "crush") { const u = sat(p.stT / CRUSH.dur); m.pose = u < .2 ? "cast" : "attack3"; const v = sat((u - .2) / .5); m.rot = u < .2 ? -6 : 4; m.sx = u < .2 ? 1 : Math.sign(Math.cos(v * TAU)) * Math.max(.18, Math.abs(Math.cos(v * TAU))); m.ry = -Math.sin(u * Math.PI) * 26; m.glow = "rgba(255,200,120,.6)"; m.trail = u > .15 && u < .8; }   // 몸을 한 바퀴 돌리는 듯 좌우로 뒤집힘
  else if (st === "rise") { const u = sat(p.stT / .36); m.pose = "attack3"; m.ry = -Math.sin(u * Math.PI) * 16; m.rot = lerp(-20, 10, u); m.trail = u > .2 && u < .7; }
  else if (st === "back") { const u = sat(p.stT / .34); m.pose = "attack3"; m.rx = lerp(-10, 22, ease(u)); m.rot = u < .3 ? -10 : 8; m.sx = u > .25 && u < .5 ? 1.08 : 1; m.trail = u > .2 && u < .6; }
  else { m.sy = 1 + Math.sin(t * 2.4) * .012; m.sx = 1 - Math.sin(t * 2.4) * .006; }
  return m;
}
function enemyMotion(e, t) {
  const st = e.dead ? "down" : e.st, m = { pose: "idle" };
  if (st === "move" || st === "enter" || st === "walk" || st === "dash") { m.pose = "walk"; m.walkRun = st === "dash"; m.trail = st === "dash"; }
  else if (st === "upW") { m.pose = "attack"; const k = sat(e.stT / .42); m.rx = 10 * k; m.rot = 10 * k; m.sx = 1 + .05 * k; m.sy = 1 - .06 * k; m.glow = "rgba(255,120,40," + (.3 + .3 * Math.sin(t * 34)) + ")"; }
  else if (st === "upR") { m.pose = "attack"; const k = sat(e.stT / .12); m.rx = -14 * k; m.rot = -16 * k; m.sy = 1 + .05 * k; m.trail = e.stT < .18; }
  else if (st === "wind" || st === "slamW" || st === "throwW" || st === "beamW" || st === "rumble") { m.pose = "attack"; const k = sat(e.stT / .45); m.rx = -8 * k; m.rot = -8 * k; m.sx = 1 - .04 * k; m.sy = 1 + .04 * k; m.glow = "rgba(255,80,60," + (.25 + .25 * Math.sin(t * 30)) + ")"; }
  else if (st === "rec" || st === "slamR" || st === "throwF" || st === "beamF" || st === "dive" || st === "pop") { m.pose = "attack"; m.rx = 12; m.rot = 6; m.trail = e.stT < .15; }
  else if (st === "hurt" || st === "stagger") { m.pose = "hit"; m.rx = -8 * (1 - sat(e.stT / .3)); m.rot = -10; }
  else if (st === "guard") { m.pose = "block"; m.rx = -4; m.sx = .96; m.sy = .97; m.glow = "rgba(220,235,255,.4)"; }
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
  const R = buildKiln(), st = b.dead ? "down" : b.st, ph2 = b.ph === 2, s = .37 * BK;
  x.save(); x.translate(X, Y); x.scale(face * s, s);
  let lean = 0, armA = .3, armB = .2, clubA = .2, jaw = .05, bob = Math.sin(t * 2) * 6;
  if (st === "slamW") { const k = sat(b.stT / .8); armA = lerp(.3, 2.9, ease(k)); clubA = lerp(.2, .4, k); lean = -.12 * k; jaw = .2; }
  else if (st === "upW") { const k = sat(b.stT / .42); armA = lerp(.3, -.9, ease(k)); clubA = lerp(.2, -.5, k); lean = .14 * k; jaw = .35; bob = 18 * k; }   // 2.4 올려치기: 방망이를 낮게 끌어 내렸다가
  else if (st === "upR") { const k = sat(b.stT / .12); armA = lerp(-.9, 3.3, ease(k)); clubA = lerp(-.5, 1.1, k); lean = -.18; jaw = .5; }   // 위로 쳐 올림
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
  if (p.k === 4) { p.vx = Math.sin(p.t * 5 + p.sd) * 50; if (p.vy > 45) p.vy = 45; }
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
    else if (p.k === 4) { x.globalAlpha = Math.min(1, k * 2); x.save(); x.translate(p.x, p.y); x.rotate(Math.sin(p.t * 5 + p.sd) * .9); x.drawImage(featherSpr(), -p.s * .25, -p.s * .6, p.s * .5, p.s * 1.2); x.restore(); }
    else if (p.k === 5) { x.globalAlpha = Math.min(1, k * 2); x.save(); x.translate(p.x, p.y); x.rotate(p.t * 9 + p.sd); x.drawImage(shardSpr(p.col, shade(p.col, -.4)), -p.s * .4, -p.s * .6, p.s * .8, p.s * 1.2); x.restore(); }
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
    else if (o.code === "white") { const r = o.w * (.6 + .7 * k); x.globalCompositeOperation = "lighter"; x.globalAlpha = 1 - k; const W = glowSpr("rgba(255,255,255,1)", 64); x.drawImage(W, X - r, Y - r, r * 2, r * 2); x.drawImage(W, X - r * .4, Y - r * .4, r * .8, r * .8); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws += 2; }
    else if (o.code === "firecol") { const F = flameSpr("255,110,30"), F2 = flameSpr("255,230,150"), up = ease(Math.min(1, k * 3)), a = 1 - Math.max(0, (k - .35) / .65), w = o.w; x.globalCompositeOperation = "lighter"; x.globalAlpha = a; for (let j = 0; j < 3; j++) { const hh = (140 + j * 40) * up * (1 - k * .3), ww = w * (1 - j * .22), jx = Math.sin(now * 30 + j * 2) * 4; x.drawImage(F, X - ww / 2 + jx, Y - hh, ww, hh); } x.drawImage(F2, X - w * .25, Y - 100 * up, w * .5, 100 * up); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; glow(x, X, Y - 20, "rgba(255,120,40,.8)", w * 1.2, a); draws += 5; }
    else if (o.code === "spikes") { const up = ease(Math.min(1, k * 5)), a = 1 - Math.max(0, (k - .5) / .5), S5 = shardSpr("#e8fbff", "#7fc8ea"); x.globalAlpha = a; for (let j = 0; j < 7; j++) { const an = j / 7 * TAU, hh = (34 + (j % 3) * 14) * up; x.save(); x.translate(X + Math.cos(an) * o.w * .6, Y + Math.sin(an) * o.w * .2); x.rotate(Math.cos(an) * .4); x.drawImage(S5, -7, -hh, 14, hh); x.restore(); } x.globalAlpha = 1; glow(x, X, Y - 20, "rgba(170,230,255,.7)", o.w * 1.3, a); draws += 8; }
    else if (o.code === "streak") {   // 2.4 끝타·처치: 맞은 쪽으로 뻗는 빛줄기(빠르게 뻗고 천천히 사라짐)
      x.globalCompositeOperation = "lighter"; x.lineCap = "round"; const g = 1 - (1 - Math.min(1, k * 2.5)) ** 3, a = 1 - k, n = o.n || 6;
      for (let j = 0; j < n; j++) { const an = (o.dir < 0 ? Math.PI : 0) + (hash(j * 7.3 + o.seed) - .5) * (o.spread || 1.1), L0 = o.w * (.15 + .1 * hash(j + o.seed)), L1 = o.w * (.55 + .5 * hash(j * 3.1 + o.seed)) * g, c = Math.cos(an), sn = Math.sin(an) * .55;
        x.strokeStyle = `rgba(${o.rgb},${a * .9})`; x.lineWidth = (o.lw || 5) * (1 - k * .6); x.beginPath(); x.moveTo(X + c * L0, Y + sn * L0); x.lineTo(X + c * L1, Y + sn * L1); x.stroke();
        x.strokeStyle = `rgba(255,255,255,${a})`; x.lineWidth = (o.lw || 5) * .4 * (1 - k); x.beginPath(); x.moveTo(X + c * L0, Y + sn * L0); x.lineTo(X + c * L1 * .8, Y + sn * L1 * .8); x.stroke(); }
      x.globalCompositeOperation = "source-over"; draws += n * 2; }
    else if (o.code === "dust") {   // 2.5 땅가르기: 흙먼지 뭉게(속이 찬 갈색) + 밑에 깔리는 불빛 — 빈 고리 대신
      const r = o.w * (.5 + .5 * grow), a = (1 - k) * .85; x.globalAlpha = a; x.drawImage(blobSpr("#7a5c40"), X - r, Y - r * .5, r * 2, r * .7); x.drawImage(blobSpr("#a8845e"), X - r * .6, Y - r * .55 - 6 * grow, r * 1.2, r * .5); x.globalAlpha = 1;
      x.globalCompositeOperation = "lighter"; x.globalAlpha = (1 - k) * .5; x.drawImage(blobSpr("#ff8a3a"), X - r * .7, Y - r * .2, r * 1.4, r * .35); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws += 3; }
    else if (o.code === "impact") {   // 2.5 별똥 터짐: 속이 찬 밝은 심(흰→노랑→주황) + 바닥에 퍼지는 빛 웅덩이 + 둥근 빛번짐 — 빈 고리 대신
      const r = o.w * (.45 + .55 * grow), a = 1 - k; x.globalCompositeOperation = "lighter"; x.globalAlpha = a; x.drawImage(impactSpr(), X - r, Y - r * .42, r * 2, r * .84);
      const cr = o.w * .32 * (1 - k * .6); x.globalAlpha = Math.min(1, a * 1.3); x.drawImage(coreGlowSpr(), X - cr, Y - cr * 1.4, cr * 2, cr * 2); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
      glow(x, X, Y - 18, "rgba(255,150,60,.9)", o.w * .9, a * .7); draws += 3; }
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
const REC = new Map(), HITF = new Map();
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
GV.info = () => ({ calls: draws, parts: pAlive, cap: PCAP, pr: PR, lw: Math.round(LW), heroH: Math.round(LOOK.hero_iron.h * CH), heroH21: LOOK.hero_iron.h, lh: LH, kx: KX, kz: KZ });
GV.project = (x, y, z, out) => { out = out || {}; out.x = sx(x) * VS; out.y = (gy(z) - y * KY) * VS; out.v = true; return out; };
GV.kill = (e, last) => { if (NJ || !e) return; const [X, Y] = [sx(e.x), gy(e.z) - ((e.y || 0) + 30) * KY]; once({ code: "flash", x: e.x, y: (e.y || 0) + 30, z: e.z, w: 200, rgb: "255,210,120", dur: .45, rot: Math.random() * TAU }); once({ code: "shock", x: e.x, z: e.z, w: 220, rgb: "255,200,120", dur: .45 }); ring(X, Y, 14, 220, .45, "255,220,150"); camShake = Math.max(camShake, .14); };   // 2.4 웨이브 마지막 적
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
  if ((frameNo & 255) === 0) { for (const [k, w] of WALK) if (frameNo - w.seen > 120) WALK.delete(k); for (const [k, w] of SMS) if (frameNo - w.seen > 120) SMS.delete(k); }
  cx.setTransform(PR * VS, 0, 0, PR * VS, 0, 0); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = lite ? "low" : "medium";
  if (!S) { drawMenu(cx, dt); return; }
  GV.setStage(S); simT = S.t;
  const p = S.p, px = IX(p, "x", alpha), pz = IX(p, "z", alpha), py = IX(p, "y", alpha);
  // 2.2 카메라: 스프링(임계 감쇠)으로 따라감 — 출발·멈춤에 덜컥임 없음. 걷는 쪽을 조금 앞서 봄(앞보기는 천천히 바뀜)
  const visW = LW / KX, lookT = S.lock ? 0 : p.face * (p.st === "walk" ? (p.runT > .1 ? 70 : 50) : 26);
  camLook += (lookT - camLook) * (1 - Math.exp(-dt * 2.2));
  const lc = S.lock ? (S.lock.x0 + S.lock.x1) / 2 : 0; let want = S.lock ? (S.phase === "boss" ? lc : lc + (px - lc) * .4) : Math.max(S.camX - 40, px + camLook);   // 싸움 잠금 중에도 영웅 쪽으로 40% 기울여
  // 2.4 영웅 자리 띠: 영웅이 화면 30% ~ min(60%, 오른쪽 버튼 시작 − 12%) 밖으로 나가지 않게 카메라를 민다 → 667·760 가로에서 오른쪽 버튼(마법·점프·공격) 밑에 숨지 않음
  { const hi = Math.min(.6, (GV.safeR || 1) - .12) * LW, lo = .3 * LW, s0 = (px - want) * KX + LW / 2; if (s0 > hi) want = px - (hi - LW / 2) / KX; else if (s0 < lo) want = px - (lo - LW / 2) / KX;
    // 가까운 적(영웅 오른쪽 260 안)도 버튼 왼쪽에 보이게 — 영웅이 30% 밑으로 가지 않는 만큼만 더 민다
    const edge = (GV.safeR || 1) * LW - 30; let ex = -1e9; for (const e of S.en) if (!e.dead && e.st !== "under" && e.type !== "wfake" && e.x > px && e.x - px < 260) ex = Math.max(ex, e.x);
    if (ex > -1e9) { const se = (ex - want) * KX + LW / 2; if (se > edge) want = Math.min(want + (se - edge) / KX, px - (lo - LW / 2) / KX); } }
  if (Math.abs(camX - want) > 900 || (opts && opts.snap)) { camX = want; camV = 0; }
  else { const st = S.lock ? .32 : .2, w0 = 2 / st, k = w0 * dt, ex = 1 / (1 + k + .48 * k * k + .235 * k * k * k), ch = camX - want, tmp = (camV + w0 * ch) * dt; camV = (camV - w0 * tmp) * ex; camX = want + (ch + tmp) * ex; }
  const sk = NJ ? 0 : Math.min(.5, Math.max(S.shake || 0, camShake)); if (camShake > 0) camShake -= dt;
  const shx = sk > 0 ? Math.sin(now * 91) * 6 * sk / .25 : 0, shy = sk > 0 ? Math.sin(now * 77) * 4 * sk / .25 : 0;
  const x = cx; x.save(); x.translate(shx, shy);
  const boss = S.phase === "boss" ? (S.stage === 0 ? "kiln" : "witch") : null;
  drawBg(x, envKind, (camX - visW / 2) * KX, boss);
  if (!boss) { drawMotes(x); drawScenery(x, S, false); drawTerrain(x, S, false); }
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
  for (const r of S.props) if (r.kind === "barrel" && (r.ph === "warn" || r.ph === "roll")) list.push({ z: r.z, k: "barrel", r });
  for (const q of S.pk) list.push({ z: q.z, k: "pk", q });
  for (const q of S.pr) list.push({ z: IX(q, "z", alpha), k: "pr", q });
  list.sort((a, b) => b.z - a.z);
  // 그림자 먼저
  for (const it of list) { if (it.k === "p") shadow(x, sx(px), gy(pz), 30 * CH, 1 - Math.min(.6, py / 140)); else if (it.k === "e" && it.e.type !== "wfake" && it.e.st !== "under") { const e = it.e, big = e.boss ? (e.type === "kiln" ? 110 : 46) * BK : (e.type === "hound" ? 40 : e.type === "armor" ? 34 : 26) * CH; shadow(x, sx(IX(e, "x", alpha)), gy(IX(e, "z", alpha)), big, 1 - Math.min(.7, IX(e, "y", alpha) / 140)); } }
  for (const it of list) {
    if (it.k === "p") drawHero(x, S, px, py, pz);
    else if (it.k === "e") drawEnemy(x, S, it.e, alpha);
    else if (it.k === "r") drawProp(x, it.r);
    else if (it.k === "cart") drawCart(x, it.r);
    else if (it.k === "barrel") drawBarrel(x, it.r);
    else if (it.k === "pk") drawPickup(x, it.q);
    else if (it.k === "pr") drawProj(x, it.q, alpha);
  }
  drawTrees(x, S);
  if (!boss) drawTerrain(x, S, true);
  drawSpells(x, S, px, py, pz);
  drawFades(x);
  drawParticles(x, false); drawParticles(x, true);
  drawRings(x);
  drawOnce(x);
  // 앞 겹: 풀숲 / 보스 방 앞 기둥(등장 때 양옆에서 밀려 들어와 화면을 감쌈)
  if (boss) { const F = bossFrame(boss), slide = intro && !NJ ? (1 - ease(sat((now - intro.t0) / .7))) * 300 : 0; x.drawImage(F.left, -40 - slide - Math.max(0, (camX - S.lock.x0 - visW / 2) * .2), 0, 260, LH); x.drawImage(F.right, LW - 220 + slide + Math.max(0, (S.lock.x1 - camX - visW / 2) * .2), 0, 260, LH); draws += 2; }
  else { const A = bgLayers(envKind); if (A.fore) { const iw = A.fore.img.width * A.fore.s; let o = -(((camX - visW / 2) * KX * 1.3) % iw); if (o > 0) o -= iw; for (let X = o; X < LW; X += iw) { x.drawImage(A.fore.img, X, LH - 60, iw, 60); draws++; } } drawScenery(x, S, true); }
  drawEdges(x);
  drawOffMarks(x, S, alpha);
  x.restore();
  drawIntro(x, S);
  if (opts && opts.artcheck) artCheck(x);
};
// 2.4 버튼 밑·화면 밖 적 표시: 오른쪽 버튼 무리 밑이나 화면 밖에 있는 적은 버튼 왼쪽 끝(또는 화면 왼쪽 끝)에 붉은 화살표 — 누가 때리는지 보이게
function drawOffMarks(x, S, alpha) {
  const R = Math.min(LW, (GV.safeR || 1) * LW) - 16, Lm = 16;
  for (const e of S.en) { if (e.dead || e.st === "under" || e.type === "wfake") continue;
    const X = sx(IX(e, "x", alpha)), Y = gy(IX(e, "z", alpha)) - Math.max(26, IX(e, "y", alpha) * KY + 24); let ax = 0, d = 1;
    if (X > R + 8) { ax = R; d = 1; } else if (X < 0) { ax = Lm; d = -1; } else continue;
    const pul = .75 + .25 * Math.sin(now * 9 + e.id), s2 = e.boss ? 1.35 : 1;
    x.save(); x.translate(ax, Y); x.scale(d * s2, s2); x.globalAlpha = .9;
    x.beginPath(); x.moveTo(10, 0); x.lineTo(-8, -11); x.lineTo(-4, 0); x.lineTo(-8, 11); x.closePath();
    x.fillStyle = `rgba(255,${e.st === "wind" || e.st === "slamW" || e.st === "upW" ? 60 : 110},70,${pul})`; x.fill(); x.lineWidth = 2.5; x.strokeStyle = "rgba(30,8,8,.85)"; x.stroke();
    x.restore(); draws++; }
  x.globalAlpha = 1;
}
function drawHero(x, S, px, py, pz) {
  const p = S.p, PS = poseSet("hero_" + S.hero);
  if (PS) { const blink = p.inv > 0 && p.st !== "roll" && p.st !== "down" && p.st !== "getup" && p.st !== "dead" && p.inv < 1.2 && (frameNo >> 2) % 2 === 0; if (blink) x.globalAlpha = .45;
    const HH = LOOK["hero_" + S.hero].h * CH, m = heroMotion(p, S.H, now);
    if (m.walkRun != null) { const w = walkState("p", px, pz, HH, m.walkRun, PS.legs.spread); walkMotion(m, w, m.walkRun, HH); if (w.plant) stepDust(sx(px) + p.face * HH * PS.legs.spread * .8, gy(pz), p.face, HH, envKind === "mine"); }
    smoothMotion("p", m);
    drawPoseChar(x, PS, "p", sx(px), gy(pz) - py * KY, HH, p.face, m, p.st === "hurt" && p.stT < .06); x.globalAlpha = 1; return; }
  const rig = buildRig("hero_" + S.hero); prepWhite(rig);
  const pose = heroPose(p, S.H, p.combo, now);
  const blink = p.inv > 0 && p.st !== "roll" && p.st !== "down" && p.st !== "getup" && p.st !== "dead" && p.st !== "block" && p.inv < 1.2 && (frameNo >> 2) % 2 === 0;
  if (blink) x.globalAlpha = .45;
  drawRig(x, rig, sx(px), gy(pz) - py * KY, rig.scale * CH, p.face, pose, { white: p.st === "hurt" && p.stT < .06 });
  x.globalAlpha = 1;
  if (p.st === "block") glow(x, sx(px) + p.face * 22, gy(pz) - 64, "rgba(255,230,160,.5)", 36, .6);
}
const E_CHAR = { goblin: "enemy_goblin", shroom: "enemy_shroom", armor: "enemy_armor", witch: "boss_witch", wfake: "boss_witch" };
function drawEnemy(x, S, e, alpha) {
  const ex = IX(e, "x", alpha), ez = IX(e, "z", alpha), ey = IX(e, "y", alpha), X = sx(ex), Y = gy(ez) - ey * KY, white = !e.dead && (e.flash > 0 || now - (HITF.get(e.id) || -9) < .07);   // 2.2: 맞으면 최소 0.07초 하얗게
  const fade = (e.dead ? 1 - Math.min(1, (simT - e.deadT) / (e.boss ? 2.2 : .9)) : 1) * (e.st === "enter" && !e.boss ? Math.min(1, .15 + (e.stT || 0) / .35) : 1); x.globalAlpha = fade;   // 2.2: 화면 끝에서 들어올 때 서서히 나타남
  const sq = white && !NJ ? 1 : 0;
  x.save(); x.translate(X, Y); x.scale(1 + .05 * sq, 1 - .07 * sq); x.translate(-X, -Y);
  const ec = e.type === "kiln" ? "boss_kiln" : E_CHAR[e.type] || "enemy_" + e.type, EPS = poseSet(ec);
  if (EPS) { const H0 = e.type === "kiln" ? 430 * BK : (LOOK[ec] || { h: e.type === "hound" ? 70 : e.type === "bat" ? 60 : e.type === "mole" ? 80 : 130 }).h * (e.boss || e.type === "wfake" ? BK : CH); if (e.type === "witch" || e.type === "wfake") glow(x, X, Y - H0 * .55, "rgba(127,227,255,.35)", H0 * .6, .8); if (e.type === "mole" && (e.st === "under" || e.st === "rumble")) { x.restore(); x.globalAlpha = 1; return; } const m = enemyMotion(e, now); if (m.walkRun != null && !e.dead) { const w = walkState(e.id, ex, ez, H0, m.walkRun, EPS.legs.spread); walkMotion(m, w, m.walkRun, H0); if (w.plant && H0 < 300) stepDust(X + e.face * H0 * EPS.legs.spread * .8, Y, e.face, H0 * .8, envKind === "mine"); }
    const rk = recoil(e.id); if (rk) { x.translate(rk[0], rk[1]); }
    smoothMotion(e.id, m);
    drawPoseChar(x, EPS, e.id, X, Y, H0, e.face, m, white); }
  else if (e.type === "kiln") drawKiln(x, e, X, Y, e.face, white, now);
  else if (E_CHAR[e.type]) {
    const rig = buildRig(E_CHAR[e.type]); prepWhite(rig);
    const pose = enemyPose(e, now, e.type === "goblin" ? (e.tut ? .6 : .4) : .5);
    const rkr = recoil(e.id); if (rkr) x.translate(rkr[0], rkr[1]);
    if (e.type === "witch" || e.type === "wfake") { const ph2 = S.boss && S.boss.ph === 2; glow(x, X, Y - 150 * BK, ph2 ? "rgba(180,140,255,.5)" : "rgba(127,227,255,.45)", 110 * BK, .8); for (let i = 0; i < 3; i++) { const a = now * (ph2 ? 3 : 1.6) + i * 2.09; const qx = X + Math.cos(a) * 70 * BK, qy = Y - 150 * BK + Math.sin(a) * 26; ellipseG(x, qx, qy, 6, 14, ph2 ? "#d8b8ff" : "#cff6ff", "#2a4a6a", 2); } if (e.st === "vanish") x.globalAlpha = fade * Math.max(.05, 1 - e.stT / .45); }
    drawRig(x, rig, X, Y + (e.type === "witch" || e.type === "wfake" ? Math.sin(now * 2 + e.id) * 6 : 0), rig.scale * (e.type === "witch" || e.type === "wfake" ? BK : CH), e.face, pose, { white });
  } else { const rkb = recoil(e.id); if (rkb) x.translate(rkb[0], rkb[1]); drawBeast(x, e, X, Y, .5 * CH * 1.1, e.face, white, now + e.id); }
  if (e.root > 0) drawVines(x, X, Y, e, (e.boss ? BK : CH));
  if (e.stun > 0 && !e.dead) { for (let i = 0; i < 3; i++) { const a = now * 6 + i * 2.1; ellipseG(x, X + Math.cos(a) * 18, Y - 100 + Math.sin(a) * 5, 3.5, 3.5, "#e8dcff"); } if ((frameNo & 3) === 0 && !NJ) { x.globalCompositeOperation = "lighter"; lightning(x, zig([X - 18, Y - 70 - Math.random() * 30], [X + 18, Y - 30 - Math.random() * 30], 4, 14), 1.6, "#c8b0ff"); x.globalCompositeOperation = "source-over"; } }   // 감전: 머리 위 별 + 몸에 잔전기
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
    x.save(); x.translate(X, Y); x.scale(PK, PK); x.translate(-X, -Y); x.drawImage(im, X - 60 + sh, Y - 205, 120, 210); draws++;
    x.globalCompositeOperation = "lighter"; const sw = (now * .4 + r.i * .3) % 1; x.globalAlpha = .5; x.fillStyle = "#ffffff"; x.beginPath(); x.moveTo(X - 40 + sw * 80, Y - 185); x.lineTo(X - 28 + sw * 80, Y - 185); x.lineTo(X - 52 + sw * 80, Y - 25); x.lineTo(X - 64 + sw * 80, Y - 25); x.fill(); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    if (r.hp < 3) { x.strokeStyle = "rgba(255,255,255,.9)"; x.lineWidth = 2; const cx0 = X - 6, cy0 = Y - 110, n = r.hp === 2 ? 4 : 9; for (let i = 0; i < n; i++) { const a = i / n * 6.28 + r.i; x.beginPath(); x.moveTo(cx0, cy0); x.lineTo(cx0 + Math.cos(a) * 24, cy0 + Math.sin(a) * 30); x.lineTo(cx0 + Math.cos(a + .3) * 44, cy0 + Math.sin(a + .3) * 70); x.stroke(); } if (r.hp === 1) { ellipseG(x, cx0, cy0, 22, 30, null, "rgba(255,255,255,.8)", 2); } }
    if (simT - hitT < .3) glow(x, X, Y - 110, "rgba(191,244,255,.8)", 80, 1 - (simT - hitT) / .3);
    x.restore(); return; }
  if (r.kind === "trap" || r.kind === "rail" || r.kind === "kiln") return;
  const im = propImg(r.kind), X = sx(r.x), Y = gy(r.z), w = im.width / (im.lk || 1) * PK, h = im.height / (im.lk || 1) * PK; x.drawImage(im, X - w / 2, Y - h + 6, w, h); draws++;
}
// 2.5 굴러오는 통: 나무 통을 마구리 쪽에서 본 모양(널빤지·쇠테·못) — 굴러가며 돌고, 먼지가 일고, 예고 중에는 길 끝에서 흔들림
function barrelSpr() { return spr("barrel", 80, 80, (x, w, h) => { const c = w / 2, R = 36, r = rnd(41);
  const g = x.createRadialGradient(c - 10, c - 12, 4, c, c, R); g.addColorStop(0, "#c9884a"); g.addColorStop(.6, "#8a5528"); g.addColorStop(1, "#4a2a12"); x.fillStyle = g; x.beginPath(); x.arc(c, c, R, 0, TAU); x.fill();
  x.strokeStyle = "rgba(40,20,6,.75)"; x.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + r() * .1; x.beginPath(); x.moveTo(c + Math.cos(a) * 9, c + Math.sin(a) * 9); x.lineTo(c + Math.cos(a) * (R - 6), c + Math.sin(a) * (R - 6)); x.stroke(); }
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(${r() < .5 ? "40,20,6" : "240,200,150"},${.1 + r() * .12})`; x.beginPath(); x.ellipse(c + (r() - .5) * 50, c + (r() - .5) * 50, 3 + r() * 5, 1 + r() * 2, r() * 3, 0, TAU); x.fill(); }
  x.lineWidth = 7; x.strokeStyle = "#3a3a40"; x.beginPath(); x.arc(c, c, R - 3, 0, TAU); x.stroke(); x.lineWidth = 2; x.strokeStyle = "rgba(220,220,230,.55)"; x.beginPath(); x.arc(c, c, R - 5, Math.PI * 1.05, Math.PI * 1.6); x.stroke();
  x.fillStyle = "#2a2a30"; x.beginPath(); x.arc(c, c, 9, 0, TAU); x.fill(); x.fillStyle = "#6a4a2a"; x.beginPath(); x.arc(c, c, 6, 0, TAU); x.fill();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; x.fillStyle = "#c8c8d0"; x.beginPath(); x.arc(c + Math.cos(a) * (R - 3), c + Math.sin(a) * (R - 3), 1.8, 0, TAU); x.fill(); } }); }
function drawBarrel(x, r) { const X = sx(r.x), G = gy(r.z), R = 22 * KX, warn = r.ph === "warn", wob = warn ? Math.sin(now * 30) * .12 : 0, bob = warn ? 0 : Math.abs(Math.sin(r.rot * 2)) * 2;
  ellipseG(x, X, G, R * 1.05, R * .3, "rgba(0,0,0,.38)"); x.save(); x.translate(X, G - R - bob); x.rotate(r.rot + wob); x.drawImage(barrelSpr(), -R, -R, R * 2, R * 2); x.restore(); draws += 2;
  if (!warn && !NJ && (frameNo & 1) === 0) spawn(X + R * .6, G - 4, 40 + Math.random() * 60, -40 - Math.random() * 40, .5, Math.random() < .5 ? "#8a6a4a" : "#6a5040", 9, 200, 0, 3); }
const PK = .8;   // 2.2: 항아리·상자도 캐릭터에 맞춰 작게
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
  else if (q.kind === "pot") { x.save(); x.translate(X, Y); x.rotate(now * 9 * f); x.fillStyle = "#8a4a26"; x.strokeStyle = "#1a100c"; x.lineWidth = 3; x.beginPath(); x.ellipse(0, 2, 12, 11, 0, 0, TAU); x.fill(); x.stroke(); x.fillStyle = "#5a2e18"; x.fillRect(-6, -13, 12, 6); x.restore(); glow(x, X, Y - 10, "rgba(255,120,40,.75)", 22); if ((frameNo & 1) === 0) spawn(X, Y - 12, (Math.random() - .5) * 30, -40, .35, Math.random() < .5 ? "#ffb43a" : "#ff5a1a", 5, -30); }   // 2.6 숯단지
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
    if (tl.shape === "circle") { ellipseG(x, sx(tl.x), gy(tl.z), tl.r * KX, tl.r * KZ, `rgba(${col},.14)`, `rgba(${col},${tl.own === "p" ? pulse * .55 : pulse})`, tl.own === "p" ? 2 : 3); ellipseG(x, sx(tl.x), gy(tl.z), tl.r * KX * k, tl.r * KZ * k, `rgba(${col},.3)`); }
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
    else if (h.kind === "oil") { const k = Math.min(1, h.t / .25), f = Math.min(1, (h.life - h.t) / .5), X = sx(h.x), Y = gy(h.z); ellipseG(x, X, Y, h.r * KX * k, h.r * KZ * k, `rgba(26,18,10,${.62 * f})`, `rgba(120,90,50,${.5 * f})`, 2);
      x.globalAlpha = .35 * f; x.fillStyle = "#d8b878"; x.beginPath(); x.ellipse(X - h.r * KX * .25, Y - h.r * KZ * .2, h.r * KX * .35 * k, h.r * KZ * .12 * k, 0, 0, TAU); x.fill(); x.globalAlpha = 1; }   // 2.3 기름 웅덩이: 번들거리는 검은 얼룩(불이 닿으면 큰 불길)
    else if (h.kind === "fire") { const f = Math.min(1, (h.life - h.t) / .3); if (h.big) glow(x, sx(h.x), gy(h.z) - 30, "rgba(255,150,40,.55)", h.r * 2.2, f); ellipseG(x, sx(h.x), gy(h.z), h.r * KX, h.r * KZ, `rgba(40,10,4,${.35 * f})`); glow(x, sx(h.x), gy(h.z) - 10, "rgba(255,110,30,.6)", h.r * 1.4, f); if ((frameNo & 1) === 0) spawn(sx(h.x + (Math.random() - .5) * h.r * 1.4), gy(h.z + (Math.random() - .5) * h.r), (Math.random() - .5) * 20, -80 - Math.random() * 60, .5, Math.random() < .5 ? "#ff6a1a" : "#ffd23a", 7, -30); }
    draws++;
  }
}
function drawTrees(x, S) { for (const f of S.fl) if (f.k === "tree") { const X = sx(f.x), base = gy(118); const k = (simT - (f.at - 1)) / 1, ang = k < 1 ? Math.sin(now * 30) * .02 : Math.min(Math.PI / 2 - .05, (simT - f.at) / .25 * (Math.PI / 2)); const fade = simT - f.at > 2 ? Math.max(0, 1 - (simT - f.at - 2)) : 1;
  x.save(); x.globalAlpha = fade; x.translate(X, base); x.rotate(ang * (f.dir || 1)); x.fillStyle = "#3a2416"; x.strokeStyle = "#0c0806"; x.lineWidth = 4; x.beginPath(); x.rect(-16, -300, 32, 300); x.fill(); x.stroke(); x.fillStyle = "#5a2a14"; x.beginPath(); x.moveTo(-90, -230); x.lineTo(0, -380); x.lineTo(90, -230); x.fill(); x.stroke(); for (let i = 0; i < 6; i++) { glow(x, (Math.random() - .5) * 120, -260 - Math.random() * 100, "rgba(255,120,30,.7)", 24, .8); } x.restore(); x.globalAlpha = 1; draws += 3; } }
const RINGS = []; function ring(X, Y, r0, r1, life, col) { RINGS.push({ X, Y, r0, r1, life, col, t0: now }); if (RINGS.length > 16) RINGS.shift(); }
function drawRings(x) { for (let i = RINGS.length - 1; i >= 0; i--) { const R = RINGS[i], k = (now - R.t0) / R.life; if (k >= 1) { RINGS.splice(i, 1); continue; } const r = lerp(R.r0, R.r1, 1 - (1 - k) * (1 - k)); x.globalCompositeOperation = "lighter"; ellipseG(x, R.X, R.Y, r, r * .34, null, `rgba(${R.col},${1 - k})`, 6 * (1 - k) + 2); x.globalCompositeOperation = "source-over"; draws++; } }
// 마법 8종 그리기 (화면을 채우게 크게)
const SP_ELEM = { quake: "earth", rampart: "light", feather: "wind", hawk: "wind", meteor: "fire", chain: "bolt", nova: "fire", roots: "shadow" };
// ───────── 2.2 구운 조각 그림 (처음 한 번 굽고 매 프레임은 drawImage 만) ─────────
const SPR = {};
function spr(key, w, h, paint) { let c = SPR[key]; if (!c) { let x; [c, x] = mk(w, h); paint(x, w, h); SPR[key] = c; } return c; }
const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
// 불꽃 혀: 아래 흰 심 → 색 → 끝 투명 (더하기로 그림). 아래(밑동)가 기준
function impactSpr() { return spr("impact", 128, 128, (x, w) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,255,240,1)"); g.addColorStop(.18, "rgba(255,240,170,.95)"); g.addColorStop(.42, "rgba(255,160,60,.75)"); g.addColorStop(.7, "rgba(220,70,20,.35)"); g.addColorStop(1, "rgba(160,30,10,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); }); }
function coreGlowSpr() { return spr("coreglow", 96, 96, (x, w) => { const g = x.createRadialGradient(48, 48, 0, 48, 48, 48); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.25, "rgba(255,248,210,1)"); g.addColorStop(.5, "rgba(255,190,90,.7)"); g.addColorStop(1, "rgba(255,110,30,0)"); x.fillStyle = g; x.fillRect(0, 0, w, w); }); }
function coreSpr() { return spr("core", 64, 64, x => { const g = x.createRadialGradient(28, 26, 2, 32, 32, 31); g.addColorStop(0, "#ffffff"); g.addColorStop(.3, "#fff2b0"); g.addColorStop(.6, "#ffb040"); g.addColorStop(.85, "rgba(230,80,20,.9)"); g.addColorStop(1, "rgba(200,40,10,0)"); x.fillStyle = g; x.beginPath(); x.arc(32, 32, 31, 0, TAU); x.fill(); }); }
// 손그림 배경에 맞추기: 구운 소품에 위→아래 명암, 장면 색 덮기(채도 낮춤), 불빛 쪽 가장자리 빛
function paintify(x, w, h, ice) { x.save(); x.globalCompositeOperation = "source-atop"; const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ice ? "rgba(190,225,255,.10)" : "rgba(255,190,120,.12)"); g.addColorStop(.6, "rgba(40,20,10,.10)"); g.addColorStop(1, ice ? "rgba(6,14,24,.5)" : "rgba(20,8,4,.5)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = ice ? "rgba(60,90,120,.18)" : "rgba(110,60,30,.2)"; x.fillRect(0, 0, w, h); const r = x.createLinearGradient(w, 0, w * .6, 0); r.addColorStop(0, ice ? "rgba(170,230,255,.35)" : "rgba(255,140,50,.35)"); r.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = r; x.fillRect(0, 0, w, h); x.restore(); }
function flameSpr(rgb) { return spr("fl" + rgb, 48, 112, (x, w, h) => {
  const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, "rgba(255,255,240,1)"); g.addColorStop(.25, `rgba(${rgb},.95)`); g.addColorStop(.7, `rgba(${rgb},.45)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.beginPath(); x.moveTo(w / 2, 0); x.bezierCurveTo(w * .95, h * .45, w, h * .8, w / 2, h); x.bezierCurveTo(0, h * .8, w * .05, h * .45, w / 2, 0); x.fill();
  const g2 = x.createRadialGradient(w / 2, h * .84, 2, w / 2, h * .84, w * .42); g2.addColorStop(0, "rgba(255,255,255,.9)"); g2.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g2; x.fillRect(0, 0, w, h); }); }
// 부드러운 띠(가운데 흰 심, 위아래 투명) — 빔·갈라진 땅 빛을 늘여 그림
function bandSpr(rgb) { return spr("bd" + rgb, 8, 64, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(.33, `rgba(${rgb},.55)`); g.addColorStop(.5, "rgba(255,255,255,1)"); g.addColorStop(.67, `rgba(${rgb},.55)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, w, h); }); }
function featherSpr() { return spr("feather", 16, 40, x => { x.fillStyle = "#f4fff8"; x.strokeStyle = "#4a9a6a"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(8, 1); x.quadraticCurveTo(16, 18, 8, 39); x.quadraticCurveTo(0, 18, 8, 1); x.fill(); x.stroke(); x.beginPath(); x.moveTo(8, 4); x.lineTo(8, 38); x.stroke(); }); }
function shardSpr(c1, c2) { return spr("sh" + c1 + c2, 20, 32, x => { x.fillStyle = c1; x.beginPath(); x.moveTo(10, 0); x.lineTo(19, 14); x.lineTo(10, 31); x.lineTo(1, 14); x.closePath(); x.fill(); x.fillStyle = c2; x.beginPath(); x.moveTo(10, 0); x.lineTo(19, 14); x.lineTo(10, 31); x.closePath(); x.fill(); x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(10, 3); x.lineTo(4, 14); x.stroke(); }); }
// 육각 격자 돔(반원) — 성채 방벽
function hexDomeSpr() { return spr("hexdome", 256, 140, (x, w, h) => { x.save(); x.beginPath(); x.ellipse(128, 136, 124, 132, 0, Math.PI, 0); x.closePath(); x.clip();
  const g = x.createRadialGradient(128, 136, 40, 128, 136, 132); g.addColorStop(0, "rgba(255,230,150,.04)"); g.addColorStop(.8, "rgba(255,220,120,.22)"); g.addColorStop(1, "rgba(255,240,190,.75)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = "rgba(255,244,200,.55)"; x.lineWidth = 1.6; const R = 13; for (let row = 0; row < 9; row++) for (let col = 0; col < 12; col++) { const c0 = col * R * 1.73 + (row % 2) * R * .87, r0 = row * R * 1.5; x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; i ? x.lineTo(c0 + Math.cos(a) * R, r0 + Math.sin(a) * R) : x.moveTo(c0 + Math.cos(a) * R, r0 + Math.sin(a) * R); } x.closePath(); x.stroke(); }
  x.restore(); x.strokeStyle = "rgba(255,255,230,.95)"; x.lineWidth = 3; x.beginPath(); x.ellipse(128, 136, 124, 132, 0, Math.PI, 0); x.stroke(); }); }
// 바위(지형) · 뒤 가장자리 소품
function rockSpr(seed, ice) { return spr("rk" + seed + (ice ? "i" : ""), 120, 100, (x, w, h) => { const r = rnd(seed * 97 + 5), pts = []; for (let i = 0; i < 7; i++) { const a = Math.PI + i / 6 * Math.PI, rr = .75 + r() * .25; pts.push([60 + Math.cos(a) * 56 * rr, 96 + Math.sin(a) * 90 * rr]); }
  const body = () => { x.beginPath(); x.moveTo(4, 98); for (const q of pts) x.lineTo(q[0], q[1]); x.lineTo(116, 98); x.closePath(); };
  const g = x.createRadialGradient(42, 30, 4, 60, 70, 80); g.addColorStop(0, ice ? "#9ab4c6" : "#7c6c5a"); g.addColorStop(.55, ice ? "#4a6276" : "#4a3e34"); g.addColorStop(1, ice ? "#1a2836" : "#1e1814"); body(); x.fillStyle = g; x.fill();
  x.save(); body(); x.clip(); for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(${r() < .5 ? "0,0,0" : "255,235,200"},${.05 + r() * .07})`; x.beginPath(); x.ellipse(10 + r() * 100, 10 + r() * 86, 4 + r() * 12, 2 + r() * 6, r() * 3, 0, TAU); x.fill(); }
  x.fillStyle = "rgba(0,0,0,.28)"; x.beginPath(); x.moveTo(62, 100); for (const q of pts.slice(3)) x.lineTo(q[0] + 4, q[1] + 6); x.lineTo(120, 100); x.closePath(); x.fill();
  if (!ice) { const m = x.createRadialGradient(pts[3][0] - 6, pts[3][1] + 4, 1, pts[3][0] - 6, pts[3][1] + 4, 22); m.addColorStop(0, "rgba(90,120,55,.7)"); m.addColorStop(1, "rgba(90,120,55,0)"); x.fillStyle = m; x.fillRect(0, 0, w, h); }
  else { x.fillStyle = "rgba(235,248,255,.55)"; x.beginPath(); x.ellipse(pts[3][0] - 4, pts[3][1] + 5, 18, 5, -.2, 0, 7); x.fill(); } x.restore();
  x.strokeStyle = ice ? "rgba(210,240,255,.5)" : "rgba(255,170,90,.45)"; x.lineWidth = 2; x.beginPath(); x.moveTo(pts[3][0], pts[3][1]); for (const q of pts.slice(4)) x.lineTo(q[0], q[1]); x.stroke();
  x.strokeStyle = "rgba(10,6,4,.45)"; x.lineWidth = 1.5; body(); x.stroke(); paintify(x, w, h, ice); }); }
function propSpr(kind, ice) { return spr("sc" + kind + (ice ? "i" : ""), 100, 130, (x, w, h) => { const O = "#140c0a";
  if (kind === "stump") { shape(x, p => { p.moveTo(22, 128); p.lineTo(28, 70); p.quadraticCurveTo(50, 60, 72, 70); p.lineTo(78, 128); }, grad(x, 20, 0, 80, 0, ["#3a2416", "#6a4428", "#2a180e"]), O, 3); shape(x, p => p.ellipse(50, 70, 22, 7, 0, 0, 7), "#a87a4a", O, 2); hl(x, 40, 70, 58, 70, "#7a5232", 2); shape(x, p => p.ellipse(50, 126, 34, 6, 0, 0, 7), "rgba(60,90,40,.8)", null); }
  else if (kind === "lantern") { hl(x, 40, 128, 40, 30, "#3a2a1e", 6); hl(x, 40, 30, 66, 30, "#3a2a1e", 4); x.globalCompositeOperation = "lighter"; glowAt(x, 66, 46, 30, ice ? "rgba(140,220,255,.75)" : "rgba(255,170,60,.75)"); x.globalCompositeOperation = "source-over"; shape(x, p => p.rect(58, 34, 16, 22), ice ? "#bfefff" : "#ffd27a", O, 2); }
  else if (kind === "sign") { hl(x, 50, 128, 50, 50, "#4a3220", 7); shape(x, p => { p.moveTo(20, 48); p.lineTo(78, 48); p.lineTo(90, 60); p.lineTo(78, 72); p.lineTo(20, 72); }, grad(x, 0, 48, 0, 72, ["#a07448", "#6a4628"]), O, 3); hl(x, 30, 60, 70, 60, "#3a2416", 2); }
  else if (kind === "shroom") { x.globalCompositeOperation = "lighter"; glowAt(x, 48, 96, 44, "rgba(255,150,60,.35)"); x.globalCompositeOperation = "source-over"; for (const [a, b, r, c] of [[34, 100, 16, "#ff9a5a"], [62, 108, 11, "#ffcf7a"], [48, 84, 20, "#ff7a3a"]]) { hl(x, a, 128, a, b, "#efe2c8", 5); shape(x, p => p.ellipse(a, b, r, r * .55, 0, Math.PI, 0), c, O, 2); } }
  else if (kind === "crystal") { x.globalCompositeOperation = "lighter"; glowAt(x, 40, 84, 48, "rgba(127,227,255,.3)"); x.globalCompositeOperation = "source-over"; for (const [a, hh, ww, c] of [[38, 90, 14, "#7fe3ff"], [58, 64, 12, "#b8a0ff"], [26, 50, 9, "#bff4ff"]]) shape(x, p => { p.moveTo(a - ww, 128); p.lineTo(a - ww * .6, 128 - hh * .8); p.lineTo(a, 128 - hh); p.lineTo(a + ww * .6, 128 - hh * .8); p.lineTo(a + ww, 128); }, grad(x, a - ww, 128 - hh, a + ww, 128, ["#ffffff", c, shade(c, -.5)]), "#0c1a26", 2); }
  else if (kind === "beam") { shape(x, p => p.rect(14, 6, 14, 122), grad(x, 14, 0, 28, 0, ["#8a5a32", "#5a3a20"]), O, 2); shape(x, p => p.rect(72, 6, 14, 122), grad(x, 72, 0, 86, 0, ["#8a5a32", "#5a3a20"]), O, 2); shape(x, p => p.rect(6, 2, 88, 14), "#6a4428", O, 2); }
  else if (kind === "ore") { for (const [a, b, r] of [[30, 118, 18], [58, 114, 22], [76, 120, 14], [46, 100, 16]]) shape(x, p => p.ellipse(a, b, r, r * .8, 0, 0, 7), grad(x, a - r, b - r, a + r, b + r, ["#8a9aa8", "#3a4652"]), O, 2); for (const [a, b] of [[40, 104], [64, 108], [52, 96]]) shape(x, p => p.rect(a, b, 5, 5), "#b8a0ff", null); }
  else x.drawImage(rockSpr(kind.length * 7, ice), 0, 30, 100, 98);
  if (kind === "stump") { x.save(); x.globalCompositeOperation = "source-atop"; for (let i = 0; i < 6; i++) hl(x, 32 + i * 7, 76, 30 + i * 7.5, 126, "rgba(20,10,4,.35)", 2); x.restore(); }
  paintify(x, w, h, ice); }); }
function stoneSpr() { return spr("stone", 100, 125, (x) => { shape(x, p => { p.moveTo(22, 124); p.lineTo(28, 30); p.quadraticCurveTo(50, 2, 72, 28); p.lineTo(80, 124); }, grad(x, 20, 0, 80, 0, ["#8a7c6c", "#5a4e44", "#2a221c"]), "#140e0a", 3);
  hl(x, 34, 40, 34, 110, "rgba(255,240,210,.25)", 3); x.strokeStyle = "#ffb04a"; x.lineWidth = 3; x.beginPath(); x.moveTo(52, 40); x.lineTo(44, 54); x.lineTo(56, 60); x.lineTo(48, 76); x.moveTo(42, 66); x.lineTo(58, 66); x.stroke();
  shape(x, p => p.ellipse(50, 122, 40, 7, 0, 0, 7), "rgba(60,90,40,.85)", null); paintify(x, 100, 125, false); }); }
function tuftSpr(ice) { return spr("tuft" + (ice ? "i" : ""), 40, 24, x => { if (ice) { for (const [a, hh, c] of [[12, 16, "#bff4ff"], [22, 22, "#7fe3ff"], [30, 12, "#b8a0ff"]]) shape(x, p => { p.moveTo(a - 4, 24); p.lineTo(a, 24 - hh); p.lineTo(a + 4, 24); }, c, "#0c1a26", 1.5); return; }
  for (let i = 0; i < 7; i++) shape(x, p => { p.moveTo(6 + i * 4, 24); p.lineTo(8 + i * 4 + (i % 2 ? 3 : -3), 6 + (i % 3) * 4); p.lineTo(10 + i * 4, 24); }, "#4a7a3a", null); for (const [a, b, c] of [[12, 8, "#ffd27a"], [24, 5, "#ff9ab0"], [32, 10, "#fff4e0"]]) shape(x, p => p.ellipse(a, b, 3, 3, 0, 0, 7), c, "#3a2a1a", 1); }); }
function raySpr(rgb) { return spr("ray" + rgb, 64, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, `rgba(${rgb},0)`); g.addColorStop(.5, `rgba(${rgb},.55)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.beginPath(); x.moveTo(w * .35, 0); x.lineTo(w * .65, 0); x.lineTo(w, h); x.lineTo(0, h); x.closePath(); x.fill(); x.globalCompositeOperation = "destination-in"; const v = x.createLinearGradient(0, 0, 0, h); v.addColorStop(0, "rgba(0,0,0,1)"); v.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = v; x.fillRect(0, 0, w, h); }); }

// ───────── 2.2 맵: 시차 겹(떠다니는 불티·눈, 안개 띠) · 뒤 가장자리 소품 · 앞 실루엣 · 지형 구간(다리·좁은 길·공터) · 함정 ─────────
const ZLO = 8, ZHI = 112, RMP = typeof RAMP === "number" ? RAMP : 70;
function bandAt(t, x) { if (x < t.x0 - RMP || x > t.x1 + RMP) return [ZLO, ZHI, 0]; const k = x < t.x0 ? 1 - (t.x0 - x) / RMP : x > t.x1 ? 1 - (x - t.x1) / RMP : 1, e = k * k * (3 - 2 * k); return [ZLO + (t.z0 - ZLO) * e, ZHI + (t.z1 - ZHI) * e, e]; }
function drawMotes(x) {
  const ice = envKind === "mine";
  x.globalCompositeOperation = "lighter"; x.globalAlpha = 1; x.drawImage(glowSpr(ice ? "rgba(150,210,255,.16)" : "rgba(255,150,90,.16)", 64), -LW * .2, gy(ZHI) - 90, LW * 1.4, 150); draws++;   // 안개 띠(바닥 뒤 가장자리)
  if (lite) { x.globalCompositeOperation = "source-over"; return; }
  const Wv = LW + 120;
  for (let i = 0; i < 26; i++) { const h = hash(i * 3.7 + 1), par = .4 + hash(i * 1.3) * .4, X = ((h * 4000 - camX * KX * par) % Wv + Wv) % Wv - 60 + Math.sin(now * .6 + i) * 14;
    const Y = ice ? -20 + ((now * (14 + h * 16) + h * 380) % 400) : 380 - ((now * (10 + h * 14) + h * 330) % 340), r = (2 + hash(i * 5.3) * 3) * (.6 + par);
    x.globalAlpha = .5 + .5 * Math.sin(now * 3 + i * 1.7); x.drawImage(glowSpr(ice ? "rgba(220,240,255,.9)" : "rgba(255,170,80,.9)", 8), X - r * 2, Y - r * 2, r * 4, r * 4); draws++; }
  x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
}
const SCN = { forest: ["stump", "lantern", "sign", "shroom", "rock", "stump", "shroom"], mine: ["crystal", "beam", "lantern", "ore", "rock", "crystal", "beam"] };
function inBridge(S, wx) { for (const t of S.terr || []) if (t.k === "bridge" && wx > t.x0 - RMP - 20 && wx < t.x1 + RMP + 20) return true; return false; }
function drawScenery(x, S, front) {
  if (S.phase !== "area") return; const ice = envKind === "mine", L = SCN[ice ? "mine" : "forest"], seed = S.stage * 7 + S.area * 3 + 1;
  if (!front) {   // 뒤 가장자리 소품(바닥 띠 맨 뒤 — 캐릭터보다 뒤)
    const step = 210, i0 = Math.floor((camX - LW / 2 / KX - 100) / step), i1 = Math.ceil((camX + LW / 2 / KX + 100) / step);
    for (let i = i0; i <= i1; i++) { const h = hash(i * 13 + seed), wx = i * step + h * 120; if (h < .22 || wx < 40 || inBridge(S, wx)) continue;
      const kind = L[Math.floor(hash(i * 7 + seed * 3) * L.length)], im = propSpr(kind, ice), sc = .5 + hash(i * 5 + seed) * .3, X = sx(wx), Y = gy(ZHI + 5 + hash(i * 3) * 6);
      x.globalAlpha = .4; ellipseG(x, X, Y, 40 * sc, 7 * sc, "#0a0604"); x.globalAlpha = 1; x.drawImage(im, X - 50 * sc, Y - 128 * sc, 100 * sc, 130 * sc); draws += 2; }
    return; }
  // 앞 실루엣(카메라 가까이, 시차 1.35) — 위에서 늘어진 가지·뿌리(광산: 고드름 바위), 아래 덤불(광산: 돌 끝). 싸우는 띠는 가리지 않음
  const par = 1.35, step = 520, c0 = camX * par, half = LW / 2 / KX, i0 = Math.floor((c0 - half - 300) / step), i1 = Math.ceil((c0 + half + 300) / step);
  x.fillStyle = ice ? "#050a10" : "#07040a";
  for (let i = i0; i <= i1; i++) { const h = hash(i * 31 + seed * 5); if (h < .3 || h > .6) continue;   // 2.2 QA: 위에 걸리는 실루엣은 HUD 와 겹치고 지저분해 뺌 — 광산 아래 돌 끝만
    const X = (i * step + h * 260 - c0) * KX + LW / 2, w = 40 + h * 50, top = false; if (!ice) continue;
    x.beginPath();
    if (ice) { if (top) { x.moveTo(X - w, -10); x.lineTo(X + w, -10); x.lineTo(X + w * .25, LH * .2); x.lineTo(X - w * .1, LH * .26); x.lineTo(X - w * .45, LH * .12); } else { x.moveTo(X - w * 1.2, LH + 10); x.lineTo(X - w * .3, LH - 34); x.lineTo(X + w * .1, LH - 52); x.lineTo(X + w * .6, LH - 30); x.lineTo(X + w * 1.2, LH + 10); } }
    else if (top) {   // 늘어진 덩굴: 가는 줄기 + 잎 (흔들림)
      x.globalAlpha = .88; for (let k = 0; k < 4; k++) { const vx = X - w + k * w * .66, L = LH * (.12 + hash(i * 3 + k) * .16), sw = Math.sin(now * .9 + i + k) * 6;
        x.strokeStyle = "#0a0806"; x.lineWidth = 3; x.beginPath(); x.moveTo(vx, -4); x.quadraticCurveTo(vx + 10 + sw * .5, L * .5, vx + sw, L); x.stroke();
        for (let j = 1; j <= 6; j++) { const u = j / 6, lx = lerp(vx, vx + sw, u) + Math.sin(u * 3) * 8, ly = L * u; x.beginPath(); x.ellipse(lx + (j % 2 ? 6 : -6), ly, 7, 3.5, j % 2 ? .6 : -.6, 0, TAU); x.fill(); } }
      x.lineWidth = 9; x.beginPath(); x.moveTo(X - w * 1.5, -6); x.quadraticCurveTo(X, 16, X + w * 1.5, -6); x.stroke(); x.globalAlpha = 1; draws += 6; continue; }
    else continue;   // 숲 아래는 풀숲 겹이 맡음
    x.fill(); draws++; }
}
function drawTerrain(x, S, front) {
  const ice = envKind === "mine", vl = camX - LW / 2 / KX - 140, vr = camX + LW / 2 / KX + 140;
  if (!front) for (const r of S.props) if (r.kind === "trap" && r.x > vl && r.x < vr) drawTrap(x, S, r, ice);
  for (const t of S.terr || []) { if (t.x1 + RMP < vl || t.x0 - RMP > vr) continue;
    if (t.k === "bridge") (front ? bridgeFront : bridgeBack)(x, t, ice);
    else if (t.k === "narrow") narrowRocks(x, t, ice, front);
    else if (t.k === "clearing" && !front) clearing(x, t, ice); }
}
// 좁은 다리: 양쪽이 낭떠러지(숲 = 잿불 강이 아래서 빛남, 광산 = 푸른 심연) + 널빤지 + 밧줄 난간(앞 난간은 캐릭터 앞)
function bridgeBack(x, t, ice) {
  const xa = t.x0 - RMP, xb = t.x1 + RMP, N = 44, topY = gy(ZHI + 14), botY = LH + 12;
  // 절벽 가장자리(울퉁불퉁 — 세계 x 로 정해져 카메라가 움직여도 같은 모양)
  const edge = (up, i) => { const wx = lerp(xa, xb, i / N), b = bandAt(t, wx), j = (hash(Math.round(wx) * .37 + (up ? 3 : 7)) - .5) * 7 * b[2], y0 = (up ? gy(b[1] + 1) : gy(b[0] - 1)) + (up ? -Math.abs(j) : Math.abs(j)); return [sx(wx), y0, lerp(y0, up ? topY : botY, b[2]) + (up ? j * 1.4 : 0)]; };
  const pit = up => { x.beginPath(); for (let i = 0; i <= N; i++) { const q = edge(up, i); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); } for (let i = N; i >= 0; i--) { const q = edge(up, i); x.lineTo(q[0], q[2]); } x.closePath(); };
  for (const up of [true, false]) { pit(up); x.fillStyle = grad(x, 0, up ? topY : gy(t.z0), 0, up ? gy(t.z1) : botY, ice ? (up ? ["#22384a", "#081420", "#020810"] : ["#020810", "#081420", "#0a1a28"]) : (up ? ["#3a2414", "#140805", "#060202"] : ["#060202", "#1a0805", "#2a0e06"])); x.fill(); draws++; }
  // 아래로 흐르는 불(광산: 푸른 빛) — 깊은 곳에서 일렁임
  x.globalCompositeOperation = "lighter"; const G1 = glowSpr(ice ? "rgba(70,170,255,.9)" : "rgba(255,80,20,.95)", 64), G2 = glowSpr(ice ? "rgba(200,240,255,.9)" : "rgba(255,210,110,.9)", 64), n = Math.max(3, Math.round((t.x1 - t.x0) / 60));
  for (const [yy, hh] of [[lerp(topY, gy(t.z1), .62), 22], [lerp(gy(t.z0), botY, .55), 34]]) for (let i = 0; i < n; i++) { const wx = lerp(t.x0 + 20, t.x1 - 20, (i + .5) / n), X = sx(wx) + Math.sin(now * 1.3 + i * 2) * 8, fl = .6 + .4 * Math.sin(now * (2.2 + hash(i) * 2) + i * 1.9), wob = Math.sin(now * 2.4 + i) * 2;
    x.globalAlpha = fl; x.drawImage(G1, X - 70, yy - hh + wob, 140, hh * 2); x.globalAlpha = fl * .8; x.drawImage(G2, X - 32, yy - hh * .3 + wob, 64, hh * .6); draws += 2; }
  x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
  if (!NJ && (frameNo & 3) === 0) { const wx = lerp(t.x0, t.x1, Math.random()); spawn(sx(wx), lerp(gy(t.z0), botY, .55), (Math.random() - .5) * 20, -70 - Math.random() * 50, 1.1, ice ? "#bff4ff" : Math.random() < .5 ? "#ff8a3a" : "#ffd27a", 4, -10); }
  // 절벽 끝선: 밝은 턱 + 아래 그늘
  for (const up of [true, false]) { x.beginPath(); for (let i = 0; i <= N; i++) { const q = edge(up, i); i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]); } x.strokeStyle = ice ? "rgba(220,245,255,.75)" : "rgba(210,160,110,.7)"; x.lineWidth = 3; x.stroke(); x.strokeStyle = "rgba(0,0,0,.45)"; x.lineWidth = 2; x.translate(0, up ? -3 : 3); x.stroke(); x.translate(0, up ? 3 : -3); draws += 2; }
  // 널빤지
  const yT = gy(t.z1 + 3), yB = gy(t.z0 - 3), pw = 13 * KX;
  x.fillStyle = "#1a0e08"; x.fillRect(sx(t.x0), yB, sx(t.x1) - sx(t.x0), 9); draws++;
  const PL = plankSpr(ice);
  for (let wx = t.x0; wx < t.x1; wx += 15) { const X = sx(wx), v = hash(wx * .13); x.globalAlpha = .85 + v * .15; x.drawImage(PL, X, yT + v * 2, pw, yB - yT - v * 3); draws++; } x.globalAlpha = 1;
  x.globalCompositeOperation = "lighter"; x.globalAlpha = .25; x.drawImage(glowSpr(ice ? "rgba(90,180,255,.8)" : "rgba(255,100,30,.8)", 64), sx(t.x0), yB - 6, sx(t.x1) - sx(t.x0), 22); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws++;   // 아래 불빛이 다리 앞면을 비춤
  rail(x, t, yT, ice);
}
function plankSpr(ice) { return spr("plank" + (ice ? "i" : ""), 20, 80, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, ice ? "#5a5e66" : "#5e3e26"); g.addColorStop(.35, ice ? "#7e848e" : "#86603e"); g.addColorStop(1, ice ? "#41454e" : "#3e2616"); x.fillStyle = g; x.fillRect(1, 0, w - 2, h);
  const r = rnd(ice ? 3 : 5); for (let i = 0; i < 7; i++) { x.strokeStyle = `rgba(20,10,4,${.15 + r() * .2})`; x.lineWidth = 1; x.beginPath(); const xx = 3 + r() * 14; x.moveTo(xx, 0); x.lineTo(xx + (r() - .5) * 3, h); x.stroke(); }
  x.fillStyle = ice ? "rgba(220,240,255,.35)" : "rgba(255,200,140,.3)"; x.fillRect(1, 0, w - 2, 3); x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(1, h - 6, w - 2, 6); x.fillStyle = "rgba(20,10,4,.6)"; x.fillRect(w / 2 - 1.5, 8, 3, 3); x.fillRect(w / 2 - 1.5, h - 14, 3, 3); }); }
function rail(x, t, y, ice) { const step = 64, hgt = 24; x.strokeStyle = ice ? "#3a3a44" : "#3a2414"; x.lineWidth = 4; for (let wx = t.x0; wx <= t.x1 + 1; wx += step) { x.beginPath(); x.moveTo(sx(wx), y + 2); x.lineTo(sx(wx), y - hgt); x.stroke(); }
  x.strokeStyle = ice ? "#9aa4b0" : "#b08a5a"; x.lineWidth = 2; x.beginPath(); for (let wx = t.x0; wx < t.x1; wx += step) { const a = sx(wx), b = sx(Math.min(t.x1, wx + step)); x.moveTo(a, y - hgt + 2); x.quadraticCurveTo((a + b) / 2, y - hgt + 9, b, y - hgt + 2); } x.stroke(); draws += 2; }
function bridgeFront(x, t, ice) { rail(x, t, gy(t.z0 - 3), ice); }
// 좁은 길: 양옆 큰 바위(뒤 바위는 캐릭터 뒤, 앞 바위는 캐릭터 앞)
function narrowRocks(x, t, ice, front) {
  for (let wx = t.x0 - RMP + 10, i = 0; wx <= t.x1 + RMP - 10; wx += 40, i++) { const b = bandAt(t, wx); if (b[2] < .2) continue; const h = hash(wx * .07 + (front ? 9 : 0)), X = sx(wx + (h - .5) * 16);
    if (!front) { const hh = (ZHI - b[1]) * KZ + 34 * b[2] + 20, ww = hh * (1.1 + h * .4), Y = gy(b[1]) + 8; x.globalAlpha = .35; ellipseG(x, X, Y - 2, ww * .45, 6, "#0a0604"); x.globalAlpha = 1; x.drawImage(rockSpr(1 + (i % 5), ice), X - ww / 2, Y - hh, ww, hh); }
    else { const hh = (b[0] - ZLO) * KZ + 34, ww = hh * (1.2 + h * .5), Y = gy(ZLO) + 30; x.drawImage(rockSpr(6 + (i % 5), ice), X - ww / 2, Y - hh, ww, hh); }
    draws++; }
}
// 넓은 공터: 바닥 빛·꽃(광산: 작은 결정)·위에서 내려오는 빛줄기·반딧불·뒤쪽 큰 돌(광산: 큰 결정)
function clearing(x, t, ice) {
  const mid = (t.x0 + t.x1) / 2, W = (t.x1 - t.x0) * KX, rgb = ice ? "150,220,255" : "255,214,140";
  x.globalCompositeOperation = "lighter"; x.globalAlpha = .55; x.drawImage(glowSpr(`rgba(${rgb},.35)`, 64), sx(mid) - W * .6, gy(60) - 70, W * 1.2, 140); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws++;
  const T = tuftSpr(ice); for (let wx = t.x0 + 10, i = 0; wx < t.x1; wx += 34, i++) { const z = 14 + hash(i * 2.3 + t.x0) * 92; x.drawImage(T, sx(wx + hash(i) * 20) - 14, gy(z) - 16, 28, 17); draws++; }
  const sh = ice ? propSpr("crystal", ice) : stoneSpr(), SX = sx(mid), SY = gy(ZHI + 6); x.drawImage(sh, SX - 60, SY - 150, 120, 150); draws++;
  if (!ice) glow(x, SX + 2, SY - 92, "rgba(255,170,70,.8)", 34, .6 + .3 * Math.sin(now * 2.5));
  x.globalCompositeOperation = "lighter"; const R = raySpr(rgb);
  for (let i = 0; i < 3; i++) { const X = sx(lerp(t.x0, t.x1, (i + .5) / 3)) + Math.sin(now * .4 + i) * 10; x.globalAlpha = .35 + .15 * Math.sin(now * .9 + i * 2); x.drawImage(R, X - 30, -20, 150, gy(20) + 20); draws++; }
  for (let i = 0; i < 10; i++) { const X = sx(lerp(t.x0, t.x1, hash(i * 7.7 + 3))) + Math.sin(now * (.6 + hash(i) * .5) + i) * 30, Y = gy(30 + hash(i * 3.1) * 80) - 30 - Math.sin(now * .8 + i * 2) * 24; x.globalAlpha = .5 + .5 * Math.sin(now * 4 + i); x.drawImage(glowSpr(ice ? "rgba(200,240,255,.9)" : "rgba(230,255,140,.9)", 8), X - 6, Y - 6, 12, 12); draws++; }
  x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
}
// 함정: 바닥 분화구(숲)·서리 고리(광산) — 예고 동안 점점 밝아지고 떨림
function drawTrap(x, S, r, ice) {
  const X = sx(r.x), Y = gy(r.z), rx = r.r * KX * .8, ry = r.r * KZ * .55, warn = r.ph === "warn" ? sat(1 - (r.at - simT) / .9) : 0, burst = r.ph === "burst";
  ellipseG(x, X, Y, rx, ry, ice ? "rgba(20,40,60,.55)" : "rgba(26,10,6,.75)", ice ? "rgba(190,240,255,.6)" : "#3a2416", 3); draws++;
  x.strokeStyle = ice ? `rgba(200,245,255,${.4 + warn * .6})` : `rgba(255,${120 + warn * 100},40,${.35 + warn * .65})`; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + r.id; x.moveTo(X + Math.cos(a) * rx * .2, Y + Math.sin(a) * ry * .2); x.lineTo(X + Math.cos(a) * rx * .9, Y + Math.sin(a) * ry * .9); } x.stroke(); draws++;
  if (warn > 0 || burst) { const sh = warn > .5 && !NJ ? Math.sin(now * 60) * 2 * warn : 0; glow(x, X + sh, Y - 4, ice ? "rgba(150,220,255,.8)" : "rgba(255,110,30,.8)", rx * (1 + warn), burst ? 1 : warn); }
}
// 덩굴(그림자 두루마리): 굵은 어두운 줄 + 밝은 속줄 + 발밑 빛
function drawVines(x, X, Y, e, sc) {
  const grow = Math.min(1, (3 - e.root) / .3), top = 110 * sc * grow; x.lineCap = "round";
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + e.id, path = () => { x.beginPath(); x.moveTo(X + Math.cos(a) * 18 * sc, Y + 2); x.bezierCurveTo(X + Math.cos(a + 1) * 40 * sc, Y - top * .35, X + Math.cos(a + 2) * 30 * sc, Y - top * .7, X + Math.cos(a + 3) * 10 * sc, Y - top); };
    path(); x.strokeStyle = "#241238"; x.lineWidth = 8 * sc + 2; x.stroke(); path(); x.strokeStyle = "#8a52d0"; x.lineWidth = 3 * sc + 1; x.stroke(); draws += 2; }
  glow(x, X, Y - 4, "rgba(176,96,255,.6)", 40 * sc + 10, .5 + .2 * Math.sin(now * 6));
}

// ───────── 2.2 마법: 예고(모이는 빛·바닥 원·어두워짐) → 몸체(꼬리·빛번짐) → 터짐(흰 섬광·충격파 고리·흔들림·히트스톱) → 사라짐(연기·잔불·깃털) ─────────
// 마법마다 색·모양이 다르다: 땅 = 주황 갈라짐과 솟는 바위 / 빛 = 금빛 육각 돔 / 바람 = 민트 회오리 빔·깃털 / 새매 = 바람 꼬리 / 불(유성) = 꼬리 불덩이 → 치솟는 불기둥 / 번개 = 흰 지그재그 + 번쩍 / 불고리 = 불꽃 벽 고리 / 그림자 = 보라 덩굴·안개
const SPC = { quake: "232,150,70", rampart: "255,214,110", feather: "120,255,190", hawk: "140,255,200", meteor: "255,110,30", chain: "190,150,255", nova: "255,90,20", roots: "176,96,255" };
const SPK = { quake: "quake", dome: "rampart", feather: "feather", hawk: "hawk", meteor: "meteor", chain: "chain", nova: "nova", roots: "roots" };
const SHK = { quake: .26, rampart: .1, feather: .08, hawk: .06, meteor: .12, chain: .16, nova: .3, roots: .1 };
const SEEN = {}; function seen(sp, ph) { if (sp) (SEEN[sp] || (SEEN[sp] = {}))[ph] = 1; }
const VSt = new WeakMap(); const vsOf = o => { let v = VSt.get(o); if (!v) { v = {}; VSt.set(o, v); } return v; };
let CAST = null;
// 바닥 마법진 — 바깥 고리 2개는 같고, 안 무늬가 속성마다 다르다
function magicCircle(x, X, Y, R, rgb, k, style) {
  x.save(); x.translate(X, Y); x.scale(1, .34); x.globalCompositeOperation = "lighter"; x.strokeStyle = `rgba(${rgb},${.9 * k})`; x.lineWidth = 4;
  x.beginPath(); x.arc(0, 0, R, 0, TAU); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(0, 0, R * .82, 0, TAU); x.stroke();
  const poly = (n, skip, rr, rot) => { x.beginPath(); for (let i = 0; i <= n; i++) { const ang = (i * skip / n) * TAU + rot; i ? x.lineTo(Math.cos(ang) * R * rr, Math.sin(ang) * R * rr) : x.moveTo(Math.cos(ang) * R * rr, Math.sin(ang) * R * rr); } x.stroke(); };
  if (style === "earth") { poly(6, 1, .78, now * .5); poly(6, 1, .5, -now * .5); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + now * .5; x.strokeRect(Math.cos(a) * R * .64 - 6, Math.sin(a) * R * .64 - 6, 12, 12); } }
  else if (style === "light") { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + now * .3; x.beginPath(); x.moveTo(Math.cos(a) * R * .15, Math.sin(a) * R * .15); x.lineTo(Math.cos(a) * R * .8, Math.sin(a) * R * .8); x.stroke(); } poly(8, 3, .8, now * .3); }
  else if (style === "wind") { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + now * 3; x.beginPath(); x.arc(Math.cos(a) * R * .35, Math.sin(a) * R * .35, R * .42, a, a + 2.4); x.stroke(); } }
  else if (style === "fire") { poly(5, 2, .8, now); poly(5, 2, .45, -now * 1.4); }
  else if (style === "bolt") { poly(3, 1, .8, now * 1.2); poly(3, 1, .8, -now * 1.2 + Math.PI); x.beginPath(); for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU, rr = R * (i % 2 ? .62 : .7); i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.stroke(); }
  else { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - now * .6; x.beginPath(); x.arc(Math.cos(a) * R * .55, Math.sin(a) * R * .55, R * .16, a + .6, a + 4.6); x.stroke(); } }
  x.rotate(-now * .6); x.fillStyle = `rgba(255,255,255,${.85 * k})`; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; x.fillRect(Math.cos(a) * R * .91 - 3, Math.sin(a) * R * .91 - 3, 6, 6); }
  x.restore(); x.globalCompositeOperation = "source-over"; glow(x, X, Y, `rgba(${rgb},.5)`, R * .9, k * .8); draws += 6;
}
const STYLE = { quake: "earth", rampart: "light", feather: "wind", hawk: "wind", meteor: "fire", chain: "bolt", nova: "fire", roots: "shadow" };
// 예고: 시전 정지(0.42초) + 시전 동작 동안
function drawCharge(x, S, p, PX, PY) {
  const sp = p.castSpell || (CAST && CAST.sp); if (!sp) return; seen(sp, "tele");
  const rgb = SPC[sp] || ELEM_RGB.light, G = gy(p.z), f = p.face, cast = typeof SPELLS !== "undefined" && SPELLS[sp] ? SPELLS[sp].cast : .3, T = CAST && CAST.sp === sp ? now - CAST.t0 : .3;
  const k = sat(T / ((S.nofreeze ? 0 : .42) + cast + .001)), ek = ease(k), HH = (LOOK["hero_" + S.hero] || { h: 180 }).h * CH, HX = PX + f * HH * .16, HY = PY - HH * .78;
  // 1) 화면 가장자리부터 어둡게 (시전자 둘레는 밝게)
  const g = x.createRadialGradient(PX, PY - HH * .5, 70, PX, PY - HH * .5, 560); g.addColorStop(0, "rgba(8,3,20,0)"); g.addColorStop(1, `rgba(8,3,20,${.64 * Math.min(1, k * 3)})`); x.fillStyle = g; x.fillRect(-40, -40, LW + 80, LH + 80); draws++;
  // 2) 바닥 마법진(속성 무늬) + 빛기둥
  const R = 92 * (.55 + .45 * ek);
  if (!drawFx(x, "magic_circle", PX, G, { t: now, w: R * 2.2, sy: .34, rot: now * .9, a: k })) magicCircle(x, PX, G, R, rgb, Math.min(1, k * 2), STYLE[sp]);
  x.globalCompositeOperation = "lighter"; x.globalAlpha = .45 * k; x.drawImage(pillarSpr(rgb), PX - 34, G - 230, 68, 236); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws++;
  // 3) 마법별 바닥·하늘 예고
  x.globalCompositeOperation = "lighter";
  if (sp === "quake") { const L = 280 * KX * ek, pu = .45 + .35 * Math.sin(now * 18); x.globalAlpha = pu; x.drawImage(bandSpr(rgb), f > 0 ? PX + 16 : PX - 16 - L, G - 7, L, 14); x.globalAlpha = 1; draws++; }
  else if (sp === "nova") { const r = 160 * KX * ek; ellipseG(x, PX, G, r, r * .34, null, `rgba(${rgb},${.4 + .4 * Math.sin(now * 16)})`, 3); }
  else if (sp === "rampart") { const r = 90 * KX; x.globalAlpha = .28 * ek; x.drawImage(hexDomeSpr(), PX - r, G - r * 1.1, r * 2, r * 1.1); x.globalAlpha = 1; draws++; }
  else if (sp === "meteor") { const SX = PX + f * 210 * KX; glow(x, SX, -30, "rgba(255,90,30,.8)", 260, ek * .7); glow(x, SX, -10, "rgba(255,220,150,.8)", 90, ek * .6); }
  else if (sp === "hawk") { magicCircle(x, PX - f * 30, PY - HH * 1.6, 46 * ek + 10, rgb, k, "wind"); }
  else if (sp === "feather") { for (let i = 0; i < 3; i++) { const u = (now * 2.2 + i / 3) % 1, X0 = HX + f * (1 - u) * 300, w = 60; x.globalAlpha = .5 * Math.sin(u * Math.PI) * k; x.drawImage(bandSpr(rgb), f > 0 ? X0 : X0 - w, HY - 3 + (i - 1) * 16, w, 6); draws++; } x.globalAlpha = 1; }
  else if (sp === "chain") { const es = S.en.filter(e => !e.dead && e.st !== "under").sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x)).slice(0, 4); for (const e of es) { const X = sx(e.x), Y = gy(e.z) - 40; x.strokeStyle = `rgba(${rgb},${.5 + .5 * Math.sin(now * 20)})`; x.lineWidth = 2; x.beginPath(); x.arc(X, Y, 16 + 6 * (1 - ek), 0, TAU); x.stroke(); draws++; } }
  else if (sp === "roots") { for (const e of S.en) { if (e.dead || e.st === "under") continue; const X = sx(e.x), Y = gy(e.z); if (X < -40 || X > LW + 40) continue; ellipseG(x, X, Y, 30 * ek + 4, (30 * ek + 4) * .32, null, `rgba(${rgb},.85)`, 2); } }
  x.globalCompositeOperation = "source-over";
  // 4) 모이는 빛: 바깥에서 손끝으로 빨려 듦
  if (!NJ && (frameNo & 1) === 0 && k < .95) for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, r0 = 70 + 70 * (1 - k); spawn(HX + Math.cos(a) * r0, HY + Math.sin(a) * r0 * .7, -Math.cos(a) * r0 / .28, -Math.sin(a) * r0 * .7 / .28, .26, i ? "#ffffff" : `rgb(${rgb})`, 5, 0, 1, 1); }
  // 5) 손끝 충전 구슬 + 마법별 장식
  glow(x, HX, HY, `rgba(${rgb},.9)`, 16 + 44 * ek, 1); glow(x, HX, HY, "rgba(255,255,255,1)", 5 + 12 * ek, 1);
  if (sp === "chain" && (frameNo & 1) === 0) { x.globalCompositeOperation = "lighter"; for (let i = 0; i < 2; i++) { const a = Math.random() * TAU; lightning(x, zig([HX, HY], [HX + Math.cos(a) * 34, HY + Math.sin(a) * 34], 4, 10), 1.6, "#d8c4ff"); } x.globalCompositeOperation = "source-over"; }
  else if (sp === "meteor" || sp === "nova") { x.globalCompositeOperation = "lighter"; x.drawImage(flameSpr(rgb), HX - 14 * ek - 6, HY - 50 * ek - 12, 28 * ek + 12, 56 * ek + 14); x.globalCompositeOperation = "source-over"; draws++; }
  else if (sp === "quake") { for (let i = 0; i < 3; i++) { const a = now * 5 + i * 2.1, PX2 = HX + Math.cos(a) * 22, PY2 = HY + Math.sin(a) * 10; glow(x, PX2, PY2, `rgba(${rgb},.9)`, 12, 1); glow(x, PX2, PY2, "rgba(255,240,200,1)", 5, 1); } }
  else if (sp === "roots") { glow(x, HX, HY, `rgba(${rgb},1)`, 18 + 10 * ek, 1); glow(x, HX, HY, "rgba(240,210,255,1)", 6 + 4 * ek, 1); }
  else if (sp === "feather" || sp === "hawk") { x.globalCompositeOperation = "lighter"; for (let i = 0; i < 3; i++) { x.strokeStyle = `rgba(${rgb},.8)`; x.lineWidth = 2; x.beginPath(); x.ellipse(HX, HY, 12 + i * 7, 7 + i * 4, 0, now * 9 + i * 2, now * 9 + i * 2 + 3.4); x.stroke(); } x.globalCompositeOperation = "source-over"; draws += 3; }
}
function drawSpells(x, S, px, py, pz) {
  const p = S.p, PX = sx(px), PY = gy(pz) - py * KY;
  if (S.freeze > 0 || p.st === "cast") drawCharge(x, S, p, PX, PY);
  for (const s of S.sp) { seen(SPK[s.k], "body");
    if (s.k === "quake") bodyQuake(x, s);
    else if (s.k === "dome") bodyDome(x, s, PX, gy(pz));
    else if (s.k === "feather") bodyFeather(x, s);
    else if (s.k === "hawk") bodyHawk(x, s);
    else if (s.k === "meteor") bodyMeteor(x, s);
    else if (s.k === "chain") bodyChain(x, s);
    else if (s.k === "nova") bodyNova(x, s);
    else if (s.k === "roots") bodyRoots(x, S, s);
  }
  if (S.boss && S.boss.type === "witch" && S.boss.st === "beamF" && S.boss.tl) { const pts = S.boss.tl.pts.map(q => [sx(q[0]), gy(q[1]) - 50]); x.globalCompositeOperation = "lighter"; for (let i = 0; i + 1 < pts.length; i++) lightning(x, [pts[i], pts[i + 1]], 10 + Math.sin(now * 60) * 3, "#7fe3ff"); x.globalCompositeOperation = "source-over"; }
}
// 대지 울림: 앞으로 달리는 갈라진 빛 + 솟았다 가라앉는 바위 판 + 70마다 흙 충격 고리 + 흙먼지·돌 튐
function bodyQuake(x, s) {
  const reach = Math.min(280, s.t * 700), front = s.x0 + s.f * reach, Y = gy(s.z), X0 = sx(s.x0), FX = sx(front), a = Math.max(0, 1 - s.t / s.life), V = vsOf(s);
  x.globalCompositeOperation = "lighter"; x.globalAlpha = a; x.drawImage(bandSpr("255,130,40"), Math.min(X0, FX), Y - 8, Math.abs(FX - X0) + 1, 16); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws++;
  if (s.t < .45) glow(x, FX, Y - 10, "rgba(255,160,70,.9)", 70, 1);
  const n = Math.floor(reach / 70); V.ring = V.ring || 0; while (V.ring < n) { V.ring++; once({ code: "dust", x: s.x0 + s.f * V.ring * 70, z: s.z, w: 90, dur: .6 }); }
  if (!NJ && s.t < .42 && (frameNo & 1) === 0) { for (let i = 0; i < 2; i++) spawn(FX + (Math.random() - .5) * 26, Y - 6, s.f * (60 + Math.random() * 120), -260 - Math.random() * 200, .7, i ? "#7a5232" : "#a8784a", 6 + Math.random() * 5, 1100, 0, 5, Y + 10 + Math.random() * 20); spawn(FX, Y - 8, s.f * 40, -50, .7, "#9a8070", 20, -20, 0, 3); }
  if (fxSet("quake")) { for (let d = 0; d <= reach; d += 64) { const age = s.t - d / 700; if (age < 0 || age > .6) continue; drawFx(x, "quake", sx(s.x0 + s.f * d), Y + 8, { t: age, w: 150, ay: .85, flip: s.f, a: 1 - age / .6, seed: d }); } return; }
  // 솟는 바위 조각(구운 그림 3종: 밝은 면·그늘 면·가장자리 빛·흙 부스러기) + 밑동 흙먼지·용암 빛
  for (let d = 0; d < reach; d += 30) { const X = sx(s.x0 + s.f * d), age = s.t - d / 700, up = Math.max(0, Math.sin(Math.min(1, age * 2.2) * Math.PI)); if (up <= 0) continue;
    for (const dz of [22, 0, -22]) { const YY = gy(s.z + dz), v = ((d / 30 + dz / 22) % 4 + 4) % 4, sz = (36 + (v % 3) * 9) * (.55 + .45 * up), lift = up * (12 + v * 4), R = boulderSpr(v);
      x.globalAlpha = .7 * up; x.drawImage(blobSpr("#5a4232"), X - sz * 1.1, YY - 9, sz * 2.2, 18); x.globalAlpha = 1;   // 들린 흙 둔덕
      glow(x, X, YY - 4, "rgba(255,120,40,.6)", sz * 1.3, Math.min(1, up * 1.2));   // 갈라진 틈의 용암 빛
      x.save(); x.translate(X + dz * .2, YY - lift); x.rotate((v - 1.5) * .25 * s.f + up * .3 * s.f); x.drawImage(R, -sz / 2, -sz * .85, sz, sz * .9); x.restore();
      if (up > .5 && v === 1) { x.save(); x.translate(X - 8, YY - lift - sz * .9); x.rotate(-up); x.drawImage(boulderSpr(2), -6, -6, 12, 11); x.restore(); } } draws += 9; }
}
// 2.5 땅가르기 바위: 둥글둥글 모난 흙·돌 덩이(빛 받는 윗면 · 그늘 아랫면 · 흙 알갱이 · 불붙은 금) — 납작한 삼각형 대신
function boulderSpr(v) { return spr("qb" + v, 64, 58, (x, w, h) => { const r = rnd(v * 53 + 11), cx = w / 2, cy = h * .55, n = 7, pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU - Math.PI / 2 + (r() - .5) * .5, rr = (w * .44) * (.78 + r() * .26); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * .82]); }
  const path = () => { x.beginPath(); for (let i = 0; i < n; i++) { const p0 = pts[i], p1 = pts[(i + 1) % n], m = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2]; if (!i) x.moveTo(m[0], m[1]); x.quadraticCurveTo(p1[0], p1[1], (p1[0] + pts[(i + 2) % n][0]) / 2, (p1[1] + pts[(i + 2) % n][1]) / 2); } x.closePath(); };
  const g = x.createLinearGradient(w * .2, 0, w * .8, h); g.addColorStop(0, v === 3 ? "#9a7a5a" : "#a88058"); g.addColorStop(.45, "#6e4e30"); g.addColorStop(1, "#2e1c0e"); path(); x.fillStyle = g; x.fill();
  x.save(); path(); x.clip(); x.fillStyle = "rgba(255,225,180,.28)"; x.beginPath(); x.ellipse(cx - 6, cy - 14, w * .3, h * .16, -.3, 0, TAU); x.fill();
  x.fillStyle = "rgba(15,8,2,.35)"; x.beginPath(); x.ellipse(cx + 8, cy + 14, w * .38, h * .2, -.2, 0, TAU); x.fill();
  for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(${r() < .5 ? "30,16,8" : "235,205,165"},${.12 + r() * .15})`; x.beginPath(); x.ellipse(r() * w, r() * h, 1.5 + r() * 3, 1 + r() * 1.5, r() * 3, 0, TAU); x.fill(); }
  x.strokeStyle = "rgba(255,130,40,.85)"; x.lineWidth = 2; x.lineCap = "round"; let px = cx + (r() - .5) * 10, py = cy - 8; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 4; j++) { px += (r() - .5) * 14; py += 5; x.lineTo(px, py); } x.stroke();
  x.strokeStyle = "rgba(255,230,160,.6)"; x.lineWidth = 1; x.stroke(); x.restore();
  path(); x.strokeStyle = "rgba(30,16,6,.7)"; x.lineWidth = 2; x.stroke(); }); }
function shardRockSpr(v) { return spr("qr" + v, 48, 80, (x, w, h) => { const r = rnd(v * 31 + 3), tip = [w * (.35 + r() * .3), 2], L = [3 + r() * 6, h], Rr = [w - 3 - r() * 6, h], m = [w * (.5 + (r() - .5) * .2), h * (.35 + r() * .2)];
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#b48a5e"); g.addColorStop(.5, "#7a5636"); g.addColorStop(1, "#3a2414"); x.fillStyle = g; x.beginPath(); x.moveTo(L[0], L[1]); x.lineTo(tip[0], tip[1]); x.lineTo(m[0] + 6, m[1]); x.lineTo(Rr[0], Rr[1]); x.closePath(); x.fill();
  x.fillStyle = "rgba(20,10,4,.45)"; x.beginPath(); x.moveTo(tip[0], tip[1]); x.lineTo(m[0] + 6, m[1]); x.lineTo(Rr[0], Rr[1]); x.lineTo(w * .55, h); x.closePath(); x.fill();
  for (let i = 0; i < 10; i++) { x.fillStyle = `rgba(${r() < .5 ? "30,16,8" : "240,210,170"},${.12 + r() * .12})`; x.beginPath(); x.ellipse(8 + r() * 32, 14 + r() * 60, 2 + r() * 4, 1 + r() * 2, r() * 3, 0, TAU); x.fill(); }
  x.strokeStyle = "rgba(255,226,180,.75)"; x.lineWidth = 2; x.beginPath(); x.moveTo(L[0] + 2, L[1] - 4); x.lineTo(tip[0], tip[1] + 2); x.stroke();
  x.strokeStyle = "rgba(255,120,40,.7)"; x.lineWidth = 2; x.beginPath(); x.moveTo(L[0] + 2, h - 3); x.lineTo(Rr[0] - 2, h - 3); x.stroke(); }); }
// 성채 방벽: 금빛 육각 돔(가장자리 빛) + 도는 광택 + 바닥 고리 + 맞은 칸 번쩍
function bodyDome(x, s, PX, G) {
  const k = Math.min(1, s.t / .15) * Math.min(1, (s.life - s.t) / .3); if (drawSheet(x, "rampart", PX, G, s.t, 1.4, 0, true)) return;
  const R = 92 * KX * (.6 + .4 * ease(Math.min(1, s.t / .2))), pu = 1 + Math.sin(now * 8) * .025;
  x.globalCompositeOperation = "lighter"; x.globalAlpha = k * .9; x.drawImage(hexDomeSpr(), PX - R * pu, G - R * 1.1 * pu, R * 2 * pu, R * 1.1 * pu);
  const u = (now * .5) % 1; glow(x, PX - R * .8 + u * R * 1.6, G - R * .6, "rgba(255,250,220,.7)", R * .35, k * Math.sin(u * Math.PI));
  ellipseG(x, PX, G, R, R * .3, null, `rgba(255,230,150,${.85 * k})`, 3);
  for (const h of s.hits.slice(-4)) { const a = 1 - (simT - h.t) * 2; if (a > 0) { glow(x, sx(h.x), gy(h.z) - h.y * KY, "rgba(255,250,200,.95)", 40, a); ellipseG(x, sx(h.x), gy(h.z) - h.y * KY, 18 * (2 - a), 18 * (2 - a), null, `rgba(255,255,230,${a})`, 2); } }
  x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; draws += 6;
  if (!NJ && (frameNo & 3) === 0 && k > .5) { const a = Math.PI + Math.random() * Math.PI; spawn(PX + Math.cos(a) * R, G + Math.sin(a) * R * 1.05, 0, -30, .8, Math.random() < .5 ? "#fff3a8" : "#ffc94d", 5, -10); }
}
// 깃털 폭풍: 3겹 빔(바깥 민트 빛 · 몸통 · 흰 심) + 나선 리본 2줄 + 앞머리 소용돌이 + 도는 깃털
function bodyFeather(x, s) {
  const k = Math.min(1, s.t / .08) * Math.min(1, (s.life - s.t) / .15), L = Math.min(1, s.t / .2) * 400, X0 = sx(s.x0), X1 = sx(s.x0 + s.f * L), Y = gy(s.z) - 42, xa = Math.min(X0, X1), w = Math.abs(X1 - X0) + 1;
  if (drawSheet(x, "feather", X0, Y, s.t, 1.2 * s.f, 0, true)) return;
  x.globalCompositeOperation = "lighter";
  x.globalAlpha = .55 * k; x.drawImage(bandSpr("120,255,190"), xa, Y - 56, w, 112); x.globalAlpha = .85 * k; x.drawImage(bandSpr("200,255,230"), xa, Y - 20, w, 40); x.globalAlpha = k; x.drawImage(bandSpr("255,255,255"), xa, Y - 5, w, 10); x.globalAlpha = 1;
  for (let j = 0; j < 2; j++) { x.strokeStyle = j ? `rgba(255,255,255,${.85 * k})` : `rgba(140,255,200,${.9 * k})`; x.lineWidth = j ? 2 : 4; x.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 24, X = lerp(X0, X1, u), yy = Y + Math.sin(u * 14 - now * 30 * s.f + j * Math.PI) * 24 * (.4 + u * .6); i ? x.lineTo(X, yy) : x.moveTo(X, yy); } x.stroke(); }
  for (let j = 0; j < 3; j++) { x.strokeStyle = `rgba(200,255,230,${.85 * k})`; x.lineWidth = 3; x.beginPath(); x.ellipse(X1, Y, 12 + j * 8, 26 + j * 12, 0, now * 12 + j * 2, now * 12 + j * 2 + 3.6); x.stroke(); }
  glow(x, X1, Y, "rgba(140,255,200,.9)", 56, k); x.globalCompositeOperation = "source-over";
  const F = featherSpr(); for (let i = 0; i < 16; i++) { const u = (i / 16 + s.t * 1.8) % 1, fx = lerp(X0, X1, u), fy = Y + Math.sin(u * 20 + i) * 28; x.save(); x.globalAlpha = k; x.translate(fx, fy); x.rotate(u * 12 + i); x.drawImage(F, -5, -12, 10, 24); x.restore(); }
  draws += 26; if (!NJ && (frameNo & 1) === 0) spawn(lerp(X0, X1, Math.random()), Y + (Math.random() - .5) * 50, s.f * (500 + Math.random() * 300), 0, .25, "#e8fff3", 5, 0, 1, 1);
}
// 새매: 몸 + 바람 꼬리(지나온 길) — 내리꽂을 때 꼬리가 굵고 밝아짐
function bodyHawk(x, s) {
  const X = sx(s.x), Y = gy(s.z) - s.y * KY, V = vsOf(s), tr = V.tr || (V.tr = []); tr.push([X, Y]); if (tr.length > 14) tr.shift();
  if (drawSheet(x, "hawk", X, Y, s.t, 1, 0, true)) return;
  x.globalCompositeOperation = "lighter"; x.lineCap = "round"; for (let i = 1; i < tr.length; i++) { const u = i / tr.length; x.strokeStyle = `rgba(${s.dive > 0 ? "220,255,235" : "140,255,200"},${u * .8})`; x.lineWidth = (s.dive > 0 ? 12 : 6) * u; x.beginPath(); x.moveTo(tr[i - 1][0], tr[i - 1][1]); x.lineTo(tr[i][0], tr[i][1]); x.stroke(); } draws += tr.length;
  glow(x, X, Y, "rgba(156,242,192,.6)", s.dive > 0 ? 50 : 36); x.globalCompositeOperation = "source-over";
  const fl = Math.sin(now * 18), sc = .8; x.save(); x.translate(X, Y); x.scale((s.dive > 0 && s.tgt && s.tgt.x < s.x ? -1 : 1) * sc, sc); x.fillStyle = "#9a6a42"; x.strokeStyle = "#2a1a0a"; x.lineWidth = 3;
  for (const sg of [-1, 1]) { x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-20, -30 * fl * sg, -50, -10 - 30 * fl); x.quadraticCurveTo(-24, 6, 0, 6); x.fill(); x.stroke(); }
  x.fillStyle = "#e8e0d0"; x.beginPath(); x.ellipse(10, 0, 16, 9, 0, 0, 7); x.fill(); x.stroke(); x.fillStyle = "#ffd23a"; x.beginPath(); x.moveTo(26, -2); x.lineTo(36, 2); x.lineTo(24, 4); x.fill(); x.restore(); draws += 4;
}
// 별똥비: 하늘 빛 + 꼬리 불덩이(바깥 빨강 → 주황 → 노랑 → 흰 심) + 연기 꼬리·불티
function bodyMeteor(x, s) {
  const ux = .447, uy = .894, ang = Math.atan2(-uy, -ux) + Math.PI / 2, F1 = flameSpr("255,100,30"), F2 = flameSpr("255,220,120");
  for (const d of s.drops) { const k = 1 - (d.at - simT) / .5; if (k < 0 || d.done) continue; const TX = sx(d.x), TY = gy(d.z), fx = TX - 260 * (1 - k), fy = TY - 520 * (1 - k);
    glow(x, TX, -20, "rgba(255,110,40,.7)", 150, .5 * k);
    const mn = fxSet("meteor") ? "meteor" : fxSet("fireball") ? "fireball" : null;
    if (mn) { glow(x, fx, fy, "rgba(255,150,50,.8)", 80, .9); drawFx(x, mn, fx, fy, { t: simT, w: 170, rot: -.46 + ((ART.man.fx[mn].rot) || 0), ay: .78, seed: d.x }); continue; }
    if (drawSheet(x, "meteor", fx, fy, simT, 1.6, .46, true)) continue;
    x.globalCompositeOperation = "lighter"; x.save(); x.translate(fx, fy); x.rotate(ang); const fl = 1 + Math.sin(now * 40 + d.x) * .08;
    x.drawImage(F1, -30 * fl, -190 * fl, 60 * fl, 190 * fl); x.drawImage(F2, -16, -110 * fl, 32, 110 * fl); x.restore();
    x.globalCompositeOperation = "source-over"; x.drawImage(coreSpr(), fx - 20, fy - 20, 40, 40);   // 속이 찬 불덩이 심
    x.globalCompositeOperation = "lighter"; for (let j = 0; j < 4; j++) { const a2 = ang + (j - 1.5) * .5 + Math.sin(now * 25 + j) * .15; x.save(); x.translate(fx, fy); x.rotate(a2); x.drawImage(F1, -9, -46, 18, 46); x.restore(); }
    glow(x, fx, fy, "rgba(255,90,30,.85)", 80); glow(x, fx, fy, "rgba(255,200,90,.9)", 40); x.globalCompositeOperation = "lighter";
    x.globalCompositeOperation = "source-over"; draws += 5;
    if (!NJ && (frameNo & 1) === 0) { spawn(fx - ux * 130, fy - uy * 130, -ux * 40 + (Math.random() - .5) * 40, -uy * 40 - 20, .6, "#5a4a46", 16, -30, 0, 3); spawn(fx, fy, -ux * 200 + (Math.random() - .5) * 120, -uy * 200, .3, Math.random() < .5 ? "#ffd27a" : "#ff6a1a", 6, 0, 1, 1); } }
}
// 사슬 번개: 굵은 지그재그(두 걸음마다 새로 꺾임) + 곁가지 + 맞은 적마다 흰 빛
function bodyChain(x, s) {
  if (s.pts.length < 2) return; const k = 1 - s.t / s.life, pts = s.pts.map(q => [sx(q[0]), gy(q[2]) - q[1] * KY]), V = vsOf(s);
  if (!V.zz || frameNo - V.f >= 2) { V.f = frameNo; V.zz = []; for (let i = 0; i + 1 < pts.length; i++) V.zz.push(zig(pts[i], pts[i + 1], 10, 40)); }
  x.globalCompositeOperation = "lighter";
  for (let i = 0; i + 1 < pts.length; i++) { const A = pts[i], B = pts[i + 1], Lh = Math.hypot(B[0] - A[0], B[1] - A[1]), an = Math.atan2(B[1] - A[1], B[0] - A[0]);
    if (drawFx(x, "chain_lightning", A[0], A[1], { t: s.t, w: Lh, h: Math.max(90, Lh * .32), rot: an, ax: 0, ay: .5, a: Math.min(1, k * 1.4), seed: i })) continue;
    const zz = V.zz[i]; if (!zz) continue; lightning(x, zz, 7 * k + 2, "#b48cff");
    if (k > .3) for (let b = 0; b < 2; b++) { const q = zz[2 + ((i * 3 + b * 4) % 7)]; lightning(x, zig(q, [q[0] + (Math.random() - .5) * 90, q[1] + 24 + Math.random() * 50], 4, 16), 2.2 * k + .6, "#d8c4ff"); } }
  for (const q of pts.slice(1)) { glow(x, q[0], q[1], "rgba(200,170,255,.85)", 80, k); glow(x, q[0], q[1], "rgba(255,255,255,1)", 26, k); }
  x.globalCompositeOperation = "source-over";
}
// 불꽃 고리: 퍼지는 불꽃 벽(불꽃 혀 28개) + 안쪽 열기 + 흰 고리 가장자리
function bodyNova(x, s) {
  const k = Math.min(1, s.t / .4), R = 160 * KX * (1 - Math.pow(1 - k, 3)), X = sx(s.x), Y = gy(s.z), a = 1 - Math.max(0, (s.t - .35) / .35);
  if (drawSheet(x, "nova", X, Y, s.t, 2.2)) return; if (a <= 0) return;
  x.globalCompositeOperation = "lighter"; glow(x, X, Y - 16, "rgba(255,120,40,.6)", R * .8 + 30, a * .55);
  const F1 = flameSpr("255,110,30"), F2 = flameSpr("255,220,120"), n = 28;
  for (let i = 0; i < n; i++) { const an = i / n * TAU, fx = X + Math.cos(an) * R, fy = Y + Math.sin(an) * R * .34, h = (62 + 26 * Math.sin(now * 22 + i * 1.7)) * a, w = 30 * a + 6; x.globalAlpha = a; x.drawImage(F1, fx - w / 2, fy - h, w, h); if (i % 2 === 0) x.drawImage(F2, fx - w * .3, fy - h * .6, w * .6, h * .6); }
  x.globalAlpha = 1; ellipseG(x, X, Y, R, R * .34, null, `rgba(255,240,200,${a})`, 4); ellipseG(x, X, Y, R * 1.05, R * .37, null, `rgba(255,120,40,${a * .6})`, 9);
  x.globalCompositeOperation = "source-over"; draws += 46;
  if (fxSet("fireball")) for (let i = 0; i < 8; i++) { const an = i / 8 * TAU + .2; drawFx(x, "fireball", X + Math.cos(an) * R, Y + Math.sin(an) * R * .34 - 30, { t: s.t, w: 96, rot: Math.atan2(Math.sin(an) * .34, Math.cos(an)) - Math.PI / 2 + ((ART.man.fx.fireball.rot) || 0), ay: .7, a, seed: i }); }
}
// 그림자 덩굴: 묶인 적 발밑 보라 문양(돎) + 안개 (덩굴 자체는 적을 그릴 때)
function bodyRoots(x, S, s) {
  for (const e of S.en) { if (e.dead || !(e.root > 0)) continue; const X = sx(e.x), Y = gy(e.z), a = Math.min(1, e.root);
    if (drawFx(x, "poison_cloud", X, Y + 6, { t: now, w: 170, ay: .8, a: a * .85, seed: e.id }) || drawSheet(x, "roots", X, Y, 3 - e.root, 1)) continue;
    x.save(); x.translate(X, Y); x.scale(1, .32); x.rotate(now * 1.2 + e.id); x.globalCompositeOperation = "lighter"; x.strokeStyle = `rgba(176,96,255,${.8 * a})`; x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 34, 0, TAU); x.stroke();
    for (let i = 0; i < 5; i++) { const an = i / 5 * TAU; x.beginPath(); x.arc(Math.cos(an) * 24, Math.sin(an) * 24, 7, an, an + 4); x.stroke(); } x.restore(); x.globalCompositeOperation = "source-over";
    x.globalAlpha = a * .5; x.drawImage(blobSpr("#3a1a5a"), X - 40, Y - 30, 80, 40); x.globalAlpha = 1; draws += 7; }
}
// 사라짐 겹: 연기·잔불·깃털·금빛 가루·보라 안개·잔전기 (세계 좌표 — 카메라가 움직여도 제자리)
const FADES = [];
function addFade(o) { if (NJ) return; o.t0 = now; FADES.push(o); if (FADES.length > 24) FADES.shift(); }
function drawFades(x) {
  for (let i = FADES.length - 1; i >= 0; i--) { const o = FADES[i], t = now - o.t0 - (o.delay || 0); if (t < 0) continue; const k = t / o.dur; if (k >= 1) { FADES.splice(i, 1); continue; } seen(o.sp, "fade");
    const X = sx(o.x), Y = gy(o.z), a = (1 - k) * (1 - k * .3), s = o.s || 1;
    if (o.k === "smoke") { for (let j = 0; j < 4; j++) { const u = (k * .9 + j * .2) % 1, r = (14 + u * 36) * s; x.globalAlpha = a * (1 - u) * .6; x.drawImage(blobSpr(o.col || "#3a2e2a"), X + Math.sin(j * 2 + now) * 10 * s - r, Y - 16 - u * 110 * s - r, r * 2, r * 2); } x.globalAlpha = 1; draws += 4; }
    else if (o.k === "embers") { if (!lite && (frameNo & 1) === 0 && k < .8) spawn(X + (Math.random() - .5) * (o.w || 80), Y - Math.random() * 10, (Math.random() - .5) * 30, -40 - Math.random() * 60, .9, Math.random() < .5 ? (o.c1 || "#ff8a3a") : (o.c2 || "#ffd27a"), 4, -20); glow(x, X, Y - 6, `rgba(${o.rgb || "255,110,30"},.6)`, (o.w || 80) * .9, a * .7); }
    else if (o.k === "arcs") { if ((frameNo & 1) === 0) { x.globalCompositeOperation = "lighter"; for (const q of o.pts) { const QX = sx(q[0]), QY = gy(q[2]) - q[1] * KY; lightning(x, zig([QX - 14, QY - 12 - Math.random() * 18], [QX + 14, QY + 12 + Math.random() * 12], 4, 12), 1.8 * a + .4, "#c8b0ff"); } x.globalCompositeOperation = "source-over"; } }
    else if (o.k === "motes") { if (!lite && (frameNo & 1) === 0 && k < .85) spawn(X + (Math.random() - .5) * (o.w || 120), Y - 30 - Math.random() * 110, (Math.random() - .5) * 20, 30 + Math.random() * 30, 1.1, Math.random() < .5 ? (o.c1 || "#fff3a8") : (o.c2 || "#ffc94d"), 5, 10); }
    else if (o.k === "feathers") { if (!lite && (frameNo & 3) === 0 && k < .7) spawn(X + (Math.random() - .5) * (o.w || 200), Y - 50 - Math.random() * 60, (Math.random() - .5) * 40, 10, 1.5, "#f4fff8", 10, 30, 0, 4); }
    else if (o.k === "mist") { for (let j = 0; j < 3; j++) { const r = (26 + j * 12) * (1 + k * .6); x.globalAlpha = a * .45; x.drawImage(blobSpr(o.col || "#5b3a8c"), X + Math.cos(j * 2.1 + now * .7) * 22 - r, Y - 12 - r * .5, r * 2, r); } x.globalAlpha = 1; draws += 3; }
    else if (o.k === "heat") glow(x, X, Y - 10, `rgba(${o.rgb},.7)`, o.w * (1 + k * .3), a * .8);
  }
}

// ───────── 판 사건 → 효과 ─────────
GV.fx = (S, list, nojuice) => {
  if (!cx || !S) return;
  for (const e of list) {
    const t = e.t, at = (X, Y, Z) => [sx(X), gy(Z) - (Y || 0) * KY];
    if (t === "hit") { const [X, Y] = at(e.x, e.y, e.z), big = e.crit || e.boss, magic = e.kind === "magic", ec = e.elem && ELEM_RGB[e.elem] ? `rgb(${ELEM_RGB[e.elem]})` : "#ffd23a";
      if (e.kind !== "dot") HITF.set(e.id, now);
      if (!nojuice) { if (!e.boss && e.kind !== "dot") REC.set(e.id, { t0: now, dur: big || magic ? .28 : .18, amp: big ? 20 : magic ? 16 : 10, dir: Math.sign(e.x - S.p.x) || S.p.face });
        if (fxSet("hit_spark")) once({ name: "hit_spark", x: e.x, y: e.y, z: e.z, w: (big ? 150 : 105) * (magic ? 1.15 : 1), rot: Math.random() * TAU, dur: .2, seed: Math.random() * 3 });
        else if (!drawSheetOnce("hit_spark", X, Y)) burst(X, Y, big ? 12 : 6, { c1: "#ffffff", c2: ec, sp: big ? 380 : 260, up: 40, life: .3, s: big ? 7 : 5, g: 0 });
        burst(X, Y, big ? 7 : 4, { c1: "#ffffff", c2: ec, sp: big ? 620 : 460, up: 30, life: .2, s: 6, g: 300, k: 1 });
        if (big) { ring(X, Y + 20, 10, 90, .25, "255,220,120"); once({ code: "flash", x: e.x, y: e.y, z: e.z, w: 70, rgb: ELEM_RGB[e.elem] || ELEM_RGB.def, dur: .16, rot: Math.random() * TAU });
          if (!magic) { once({ code: "white", x: e.x, y: e.y, z: e.z, w: 46, dur: .07 }); once({ code: "streak", x: e.x, y: e.y, z: e.z, w: e.boss ? 150 : 120, dir: Math.sign(e.x - S.p.x) || S.p.face, rgb: "255,200,110", n: 6, seed: Math.random() * 9, dur: .26 }); camShake = Math.max(camShake, e.boss ? .07 : .05); } } } }
    else if (t === "swing") { if (nojuice) continue; const p = S.p, [X, Y] = at(p.x, p.y + 60, p.z); slashes.push({ X: X + p.face * 40, Y, f: p.face, c: e.c | 0, last: !!e.last, dash: !!(e.dash || e.slide || e.launch || e.rise || e.back), t0: now, col: S.hero === "iron" ? "255,190,110" : S.hero === "gale" ? "170,255,210" : "210,190,255" }); }
    else if (t === "die") { const [X, Y] = at(e.x, (e.y || 0) + 30, e.z); burst(X, Y, e.boss ? 60 : 16, { c1: "#3a2a2a", c2: "#ff8a3d", sp: e.boss ? 420 : 220, up: 160, life: .7, s: e.boss ? 10 : 7, g: 300, add: 0 }); burst(X, Y - 10, e.boss ? 20 : 6, { c1: "#ffd27a", c2: "#ff8a3d", sp: 260, up: 120, life: .5, s: 7, g: 200 });
      if (!e.boss) burst(X, Y - 6, nojuice ? 10 : 16, { c1: "#fff2c0", c2: "#ff9a3a", sp: 520, up: 60, life: .3, s: 6, g: 0, k: 1 });   // 2.6 처치 팡: 16개 0.3초 사방으로
      if (!nojuice) { once({ code: "white", x: e.x, y: (e.y || 0) + 30, z: e.z, w: e.boss ? 120 : 60, dur: e.boss ? .14 : .08 }); ring(X, Y + 16, 8, e.boss ? 160 : 70, .3, "255,230,170"); if (!e.boss) once({ code: "streak", x: e.x, y: (e.y || 0) + 30, z: e.z, w: 110, dir: Math.sign(e.x - S.p.x) || 1, rgb: "255,170,80", n: 8, spread: 1.6, seed: Math.random() * 9, dur: .32 }); }
      if (e.boss) { ring(X, Y, 20, 400, .8, "255,210,90"); once({ code: "flash", x: e.x, y: 60, z: e.z, w: 320, rgb: ELEM_RGB.fire, dur: .7 }); edgeFlash("fire", .8, .7);
        if (!nojuice) { once({ code: "streak", x: e.x, y: 70, z: e.z, w: 420, dir: 1, rgb: "255,190,90", n: 10, spread: 6.3, lw: 9, seed: 3, dur: .9 }); once({ code: "shock", x: e.x, z: e.z, w: 360, rgb: "255,170,80", dur: .7 }); camShake = Math.max(camShake, .4); } } }
    else if (t === "boom") { const [X, Y] = at(e.x, 0, e.z), big = !!e.meteor;
      if (fxSet("explosion")) once({ name: "explosion", x: e.x, y: 0, z: e.z, w: big ? 300 : 210, ay: .72, dur: .5, grow: 1, seed: Math.random() * 3 });
      if (!drawSheetOnce("explosion", X, Y, 1.4)) { if (!big) ring(X, Y, 10, e.r * KX * 1.6, .4, "255,200,100"); burst(X, Y - 10, big ? 16 : 12, { c1: "#ffd23a", c2: "#ff5a1a", sp: 340, up: 260, life: .6, s: 9, g: 500 }); burst(X, Y - 10, 6, { c1: "#3a2a22", sp: 80, up: 120, life: .9, s: 20, g: -40, add: 0, k: 3 }); }
      if (!nojuice) { once({ code: "flash", x: e.x, y: 20, z: e.z, w: big ? 170 : 110, rgb: ELEM_RGB.fire, dur: .28, rot: Math.random() * TAU, sy: .8 }); if (big) once({ code: "impact", x: e.x, z: e.z, w: e.r * KX * 2.4, dur: .5 }); else once({ code: "shock", x: e.x, z: e.z, w: e.r * KX * 2.2, rgb: "255,170,80", dur: .35 });
        burst(X, Y - 14, big ? 8 : 5, { c1: "#fff2c0", c2: "#ff8a2a", sp: 700, up: 200, life: .28, s: 7, g: 600, k: 1 }); for (let i = 0; i < (big ? 4 : 2); i++) spawn(X + (Math.random() - .5) * 40, Y - 6, (Math.random() - .5) * 300, -300 - Math.random() * 200, .8, "#4a3426", 6 + Math.random() * 6, 1200, 0, 0, Y + Math.random() * 16);
        decal("scorch", e.x, e.z, e.r * 1.1); if (big) edgeFlash("fire", .3, .4);
        if (big) { seen("meteor", "burst"); once({ code: "firecol", x: e.x, z: e.z, w: 64, dur: .55 }); once({ code: "white", x: e.x, y: 20, z: e.z, w: 90, dur: .06 }); addFade({ sp: "meteor", k: "smoke", x: e.x, z: e.z, dur: 1.4, delay: .25, s: .9 }); addFade({ sp: "meteor", k: "embers", x: e.x, z: e.z, w: 70, dur: 1.2, delay: .2 }); } }
      camShake = Math.max(camShake, nojuice ? 0 : big ? .16 : .12); }
    else if (t === "spell") { const p = S.p, [X, Y] = at(p.x, 0, p.z), el = SP_ELEM[e.sp] || "light", rgb = SPC[e.sp] || ELEM_RGB[el], f = p.face, HH = (LOOK["hero_" + S.hero] || { h: 180 }).h * CH, hy = HH * .6 / KY;
      seen(e.sp, "burst"); CAST = null;
      // 터짐 공통: 흰 섬광(한 순간, 국소) · 속성색 햇살 · 충격파 고리 · 테두리 빛 · 흔들림 (히트스톱은 판 화면이 맡음)
      if (!nojuice) { edgeFlash(el, .45, .6); once({ code: "white", x: p.x + f * 14, y: hy, z: p.z, w: 120, dur: .08 }); once({ code: "flash", x: p.x + f * 14, y: hy, z: p.z, w: 130, rgb, dur: .3, rot: now }); if (e.sp === "meteor") once({ code: "impact", x: p.x, z: p.z, w: 120, dur: .45 }); else if (e.sp === "quake") once({ code: "dust", x: p.x + f * 20, z: p.z, w: 150, dur: .7 }); else once({ code: "shock", x: p.x, z: p.z, w: 150, rgb, dur: .4 }); camShake = Math.max(camShake, SHK[e.sp] || .1); }   // 2.5 별똥비는 빈 고리 대신 속이 찬 빛
      if (e.sp === "quake") { burst(X + f * 70, Y, 22, { c1: "#c08a4a", c2: "#6b4a2b", sp: 300, up: 300, life: .8, s: 7, g: 900, add: 0, k: 5, fl: Y + 12 }); for (let d = 40; d <= 280; d += 48) decal("crack", p.x + f * d, p.z + (Math.random() - .5) * 16, 30, { delay: d / 700 });
        for (let d = 80; d <= 280; d += 100) { addFade({ sp: "quake", k: "smoke", x: p.x + f * d, z: p.z, dur: 1.3, delay: d / 700 + .1, col: "#7a6450", s: .9 }); } addFade({ sp: "quake", k: "embers", x: p.x + f * 160, z: p.z, w: 260 * KX, dur: 1.2, delay: .35, rgb: "255,130,40" }); }
      if (e.sp === "nova") { burst(X, Y - 26, 34, { c1: "#ff6a1a", c2: "#ffd23a", sp: 600, up: 60, life: .5, s: 8, g: 100 }); burst(X, Y - 26, 14, { c1: "#fff2c0", c2: "#ff8a2a", sp: 900, up: 0, life: .3, s: 7, g: 0, k: 1, flat: .34 }); once({ code: "flash", x: p.x, y: 10, z: p.z, w: 240, rgb, dur: .45, sy: .5 }); once({ code: "shock", x: p.x, z: p.z, w: 160 * KX * 1.1, rgb: "255,200,120", dur: .5 });
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, zz = clamp(p.z + Math.sin(a) * 60, 8, 112); decal("scorch", p.x + Math.cos(a) * 120, zz, 36, { delay: .25 }); if (i % 2 === 0) addFade({ sp: "nova", k: "smoke", x: p.x + Math.cos(a) * 130, z: zz, dur: 1.4, delay: .3 }); } addFade({ sp: "nova", k: "heat", x: p.x, z: p.z, w: 150, rgb: "255,110,30", dur: 1, delay: .3 }); addFade({ sp: "nova", k: "embers", x: p.x, z: p.z, w: 300, dur: 1.2, delay: .35 }); }
      if (e.sp === "rampart") { burst(X, Y - 80, 22, { c1: "#fff3a8", c2: "#ffc94d", sp: 220, up: 40, life: 1, s: 6, g: 20 }); once(fxSet("holy_pillar") ? { name: "holy_pillar", x: p.x, z: p.z, w: 200, ay: .96, dur: .9, seed: 0 } : { code: "pillar", x: p.x, z: p.z, w: 190, rgb, dur: .8 }); once({ code: "shock", x: p.x, z: p.z, w: 170, rgb, dur: .5 }); addFade({ sp: "rampart", k: "motes", x: p.x, z: p.z, w: 160, dur: 3.2, delay: .2 }); }
      if (e.sp === "hawk") { const [GX, GY] = at(p.x - f * 30, 150, p.z); ring(GX, GY, 8, 90, .4, "156,242,192"); burst(GX, GY, 16, { c1: "#e8fff0", c2: "#8cffc4", sp: 420, up: 60, life: .35, s: 6, g: 0, k: 1 }); addFade({ sp: "hawk", k: "feathers", x: p.x - f * 30, z: p.z, w: 120, dur: 1.3, delay: .1 }); }
      if (e.sp === "feather") { for (let i = 0; i < 18; i++) spawn(X + f * 20, Y - 50 + (Math.random() - .5) * 60, f * (520 + Math.random() * 520), (Math.random() - .5) * 90, .32 + Math.random() * .2, i % 3 ? "#9cffc8" : "#ffffff", 6, 0, 1, 1); addFade({ sp: "feather", k: "feathers", x: p.x + f * 200, z: p.z, w: 400 * KX, dur: 1.6, delay: .35 }); }
      if (e.sp === "meteor") { DARK = { t0: now, dur: 1.6, a: .5 }; }
      if (e.sp === "chain") { const c = S.sp.filter(q => q.k === "chain").pop(); DARK = { t0: now, dur: .5, a: .55 };
        if (c && c.pts.length > 1) { const q = c.pts[1]; if (fxSet("lightning")) { const QY = at(q[0], q[1], q[2])[1]; once({ name: "lightning", x: q[0], y: q[1], z: q[2], w: 150, h: QY + 30, ay: 1, dur: .32, seed: 1 }); } else once({ code: "bolt", x: q[0], y: q[1], z: q[2], rgb, dur: .26, dx: f * 60 });
          for (const r of c.pts.slice(1)) { const [RX, RY] = at(r[0], r[1], r[2]); burst(RX, RY, 7, { c1: "#ffffff", c2: "#c8aaff", sp: 600, up: 40, life: .25, s: 6, g: 0, k: 1 }); if (!nojuice) once({ code: "white", x: r[0], y: r[1], z: r[2], w: 70, dur: .07 }); ring(RX, RY + 10, 6, 60, .25, "200,170,255"); }
          addFade({ sp: "chain", k: "arcs", x: q[0], z: q[2], pts: c.pts.slice(1), dur: .5, delay: .3 }); } }
      if (e.sp === "roots") { for (const s2 of S.en) if (!s2.dead && s2.root > 0) { burst(sx(s2.x), gy(s2.z), 8, { c1: "#5b3a8c", c2: "#1a1026", sp: 80, up: 60, life: .8, s: 14, g: 0, add: 0, k: 3 }); burst(sx(s2.x), gy(s2.z) - 20, 5, { c1: "#c08aff", c2: "#7a3aff", sp: 60, up: 120, life: .9, s: 6, g: -40 }); decal("rune", s2.x, s2.z, 30, { life: 3 }); addFade({ sp: "roots", k: "mist", x: s2.x, z: s2.z, dur: 2.6, delay: .3 }); } addFade({ sp: "roots", k: "mist", x: p.x, z: p.z, dur: 1, col: "#3a1a5a" }); } }
    else if (t === "cast") { CAST = { sp: e.sp, t0: now }; const p = S.p, [X, Y] = at(p.x, 0, p.z), rgb = SPC[e.sp] || ELEM_RGB.light; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; spawn(X + Math.cos(a) * 64, Y + Math.sin(a) * 20, -Math.cos(a) * 40, -170, .55, i % 2 ? "#ffffff" : `rgb(${rgb})`, 6, 0); } }
    else if (t === "trap") { const [X, Y] = at(e.x, 0, e.z); if (e.ice) { for (let i = 0; i < 10; i++) spawn(X + (Math.random() - .5) * 30, Y - 10, (Math.random() - .5) * 260, -260 - Math.random() * 200, .8, i % 2 ? "#bff4ff" : "#e8fbff", 12, 900, 0, 5, Y + 6); once({ code: "spikes", x: e.x, z: e.z, w: e.r * KX, dur: .7, keep: 1 }); decal("frost", e.x, e.z, e.r); }
      else { once({ code: "firecol", x: e.x, z: e.z, w: e.r * KX * 1.3, dur: .6, keep: 1 }); burst(X, Y - 10, 14, { c1: "#ffd23a", c2: "#ff5a1a", sp: 260, up: 320, life: .6, s: 7, g: 500 }); decal("scorch", e.x, e.z, e.r); }
      ring(X, Y, 6, e.r * KX * 1.5, .3, e.ice ? "191,244,255" : "255,160,60"); if (!nojuice) camShake = Math.max(camShake, .08); }
    else if (t === "hawkhit") { const [X, Y] = at(e.x, e.y, e.z); ring(X, Y + 20, 6, 70, .3, "156,242,192"); burst(X, Y, 10, { c1: "#e8fff0", c2: "#8cffc4", sp: 380, up: 40, life: .3, s: 6, g: 0, k: 1 }); spawn(X, Y, (Math.random() - .5) * 60, -40, 1.2, "#f4fff8", 10, 30, 0, 4); }
    else if (t === "hurt") { if (!nojuice) camShake = Math.max(camShake, .16); const [X, Y] = at(e.x, e.y, e.z); burst(X, Y, 8, { c1: "#ff4a4a", c2: "#ffffff", sp: 220, up: 40, life: .3, s: 5, g: 0 }); }
    else if (t === "ting" || t === "perfect" || t === "blocked" || t === "guardbreak") { const [X, Y] = at(e.x, e.y || 40, e.z); burst(X, Y, t === "ting" ? 8 : 18, { c1: "#ffffff", c2: "#ffe080", sp: 340, up: 30, life: .22, s: 5, g: 0 }); if (t !== "ting") ring(X, Y + 30, 4, 70, .25, "255,255,220"); }
    else if (t === "prop") { const [X, Y] = at(e.x, 20, e.z), G = gy(e.z); burst(X, Y, e.broke ? 16 : 6, { c1: e.kind === "chest" ? "#e0b040" : "#b8743a", c2: "#6a3a18", sp: 260, up: 260, life: .6, s: 8, g: 900, add: 0, fl: G + 6 });
      if (e.broke && !nojuice) { const n = e.kind === "chest" ? 18 : 4; for (let i = 0; i < n; i++) spawn(X + (Math.random() - .5) * 20, Y - 10, (Math.random() - .5) * 360, -320 - Math.random() * 260, 1 + Math.random() * .4, i % 7 === 6 ? "#ff5ab4" : i % 4 === 3 ? "#e8eef4" : "#ffd23a", 9, 1300, 0, 2, G + 4 + Math.random() * 14);
        if (e.kind === "chest") { once({ code: "flash", x: e.x, y: 30, z: e.z, w: 120, rgb: "255,220,120", dur: .4 }); once({ code: "pillar", x: e.x, z: e.z, w: 70, rgb: "255,220,120", dur: .6 }); } } }
    else if (t === "mirror") { const [X, Y] = at(e.x, 60, e.z); burst(X, Y, e.broke ? 34 : 12, { c1: "#bff4ff", c2: "#ffffff", sp: 380, up: 200, life: .6, s: 7, g: 700 }); }
    else if (t === "barrel") { camShake = Math.max(camShake, nojuice ? 0 : .08); }
    else if (t === "ambush") { const [X, Y] = at(e.x, 0, e.z); if (!nojuice) { once({ code: "flash", x: e.x, y: 30, z: e.z, w: 160, rgb: "255,90,60", dur: .3, rot: 0, sy: .5 }); edgeFlash("fire", .35, .4); } }
    else if (t === "treefall") { const X = sx(e.x); for (let z = 10; z < 120; z += 14) burst(X, gy(z), 3, { c1: "#ff8a3d", c2: "#3a2a22", sp: 120, up: 160, life: .7, s: 9, g: 300, add: 0 }); camShake = Math.max(camShake, nojuice ? 0 : .2); }
    else if (t === "upper") { const [X, Y] = at(e.x, 0, e.z); once({ code: "firecol", x: e.x, z: e.z, w: 120, dur: .55, keep: 1 }); once({ code: "pillar", x: e.x, z: e.z, w: 110, rgb: "255,150,60", dur: .5 }); burst(X, Y - 20, 22, { c1: "#fff0b0", c2: "#ff6a1a", sp: 200, up: 620, life: .6, s: 8, g: 600 }); ring(X, Y, 10, 150, .35, "255,150,60"); decal("scorch", e.x, e.z, 46); if (!nojuice) camShake = Math.max(camShake, .16); }   // 2.4 올려치기 불기둥
    else if (t === "slam") { const [X, Y] = at(e.x, 0, e.z); ring(X, Y, 20, 230, .45, "255,140,60"); burst(X, Y, 26, { c1: "#c08a4a", c2: "#ff8a3d", sp: 420, up: 300, life: .6, s: 10, g: 900, add: 0 }); }
    else if (t === "icicle") { const [X, Y] = at(e.x, 0, e.z); if (fxSet("ice_storm")) once({ name: "ice_storm", x: e.x, z: e.z, w: 190, ay: .8, dur: .45, seed: Math.random() * 3 }); decal("frost", e.x, e.z, 40); burst(X, Y, 16, { c1: "#bff4ff", c2: "#ffffff", sp: 300, up: 220, life: .5, s: 6, g: 800 }); ring(X, Y, 6, 70, .3, "191,244,255"); }
    else if (t === "shatter" || t === "vanish" || t === "appear" || t === "split") { const b = S.boss; const X0 = e.x ?? (b && b.x), Z0 = e.z ?? (b && b.z); if (X0 != null) { const [X, Y] = at(X0, 80, Z0); burst(X, Y, 24, { c1: "#bff4ff", c2: "#8a5cff", sp: 260, up: 60, life: .6, s: 8, g: 0 }); } }
    else if (t === "pop") { const [X, Y] = at(e.x, 0, e.z); burst(X, Y, 18, { c1: "#e8f8ff", c2: "#8aa0b0", sp: 260, up: 300, life: .5, s: 9, g: 900, add: 0 }); }
    else if (t === "blink") { for (let i = 0; i < 16; i++) { const u = i / 16; spawn(sx(lerp(e.x0, e.x1, u)), gy(e.z) - 40 - Math.random() * 80, 0, -20, .5, i % 2 ? "#fff3a8" : "#b48cff", 9, 0); } }
    else if (t === "lvl") { const p = S.p, [X, Y] = at(p.x, 0, p.z); if (!nojuice) { edgeFlash("light", .5, .55); once({ code: "white", x: p.x, y: 60, z: p.z, w: 130, dur: .1 }); /* 2.6 레벨업 0.5초 화면 연출 */ ring(X, Y, 10, 170, .5, "255,230,140"); } once(fxSet("holy_pillar") ? { name: "holy_pillar", x: p.x, z: p.z, w: 200, ay: .96, dur: .9 } : { code: "pillar", x: p.x, z: p.z, w: 150, rgb: ELEM_RGB.light, dur: .8 }); for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; spawn(X + Math.cos(a) * 40, Y - i * 4, 0, -100, 1, i % 2 ? "#ffd23a" : "#ffffff", 7, 0); } }
    else if (t === "potion") { const p = S.p, [X, Y] = at(p.x, 0, p.z); for (let i = 0; i < 14; i++) spawn(X + (Math.random() - .5) * 60, Y - Math.random() * 40, 0, -120 - Math.random() * 60, .7, e.kind === "blue" ? "#5aa8ff" : "#ff5a6a", 7, 0); }
    else if (t === "blow" || t === "juggle") { const e2 = S.en.find(q => q.id === e.id); if (e2 && !nojuice) { const [X, Y] = at(e2.x, e2.y + 40, e2.z); if (t === "blow") { ring(X, gy(e2.z), 6, 90, .22, "255,240,200"); camShake = Math.max(camShake, .1); } else burst(X, Y, 6, { c1: "#ffffff", c2: "#ffd23a", sp: 300, up: 60, life: .25, s: 6, g: 0 }); } }
    else if (t === "land" && e.e) { const [X, Y] = at(e.x, 0, e.z); burst(X, Y, 6, { c1: "#8a7a6a", sp: 120, up: 40, life: .4, s: 14, g: 0, add: 0, k: 3 }); }
    else if (t === "clear") { const p = S.p, [X, Y] = at(p.x, 0, p.z); if (!nojuice) { edgeFlash("light", .5, .45); ring(X, Y, 16, 260, .5, "255,214,110"); } for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; spawn(X + Math.cos(a) * 50, Y - 40 + Math.sin(a) * 20, Math.cos(a) * 160, -140 + Math.sin(a) * 60, .5, i % 3 ? "#ffd23a" : "#ffffff", 6, 200); } }   // 2.6 웨이브 끝 0.5초
    else if (t === "lob") { const [X, Y] = at(e.x, 40, e.z); burst(X, Y, 6, { c1: "#ffb43a", c2: "#ff5a1a", sp: 120, up: 80, life: .3, s: 5, g: 0 }); }
    else if (t === "bossdie") { shard = { t0: now, x: e.x, z: e.z }; }
    // 2.3 비상기: 몸에서 터지는 충격 고리 + 흙·불티 사방으로 + 짧은 흔들림
    else if (t === "crush") { const [X, Y] = at(e.x, 0, e.z); burst(X, Y - 60, 18, { c1: "#fff2c0", c2: "#ff8a3d", sp: 200, up: 120, life: .4, s: 7, g: 0 }); if (!nojuice) once({ code: "white", x: e.x, y: 60, z: e.z, w: 110, dur: .07 }); }
    else if (t === "crushhit") { const [X, Y] = at(e.x, 0, e.z); ring(X, Y, 10, CRUSH.r * KX * 1.1, .35, "255,220,150"); ring(X, Y - 40, 6, CRUSH.r * KX * .8, .25, "255,255,255"); burst(X, Y - 10, 26, { c1: "#c08a4a", c2: "#ffd27a", sp: 520, up: 160, life: .5, s: 8, g: 700, add: 0, fl: Y + 8 }); if (!nojuice) { once({ code: "shock", x: e.x, z: e.z, w: CRUSH.r * KX * 2, rgb: "255,210,140", dur: .35 }); camShake = Math.max(camShake, .18); } }
    else if (t === "bounce") { const [X, Y] = at(e.x, 0, e.z); burst(X, Y, 8, { c1: "#8a7a6a", sp: 160, up: 60, life: .45, s: 14, g: 0, add: 0, k: 3 }); ring(X, Y, 4, 50, .2, "255,240,210"); if (!nojuice) camShake = Math.max(camShake, .06); }
    else if (t === "ignite") { const [X, Y] = at(e.x, 0, e.z); once({ code: "firecol", x: e.x, z: e.z, w: 90, dur: .7, keep: 1 }); burst(X, Y - 10, 22, { c1: "#ffd23a", c2: "#ff5a1a", sp: 300, up: 360, life: .7, s: 9, g: 400 }); ring(X, Y, 10, 140, .4, "255,150,50"); if (!nojuice) { edgeFlash("fire", .4, .5); camShake = Math.max(camShake, .14); } }
    else if (t === "guard") { const e2 = S.en.find(q => q.id === e.id); if (e2) { const [X, Y] = at(e2.x + e2.face * 16, 40, e2.z); ring(X, Y, 4, 40, .2, "220,235,255"); } }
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
  for (const a of [-.42, .42, .05]) { x.save(); x.translate(fx0, fy0 + 16); x.rotate(a); const g = x.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, "#9a6a40"); g.addColorStop(.5, "#5e3c22"); g.addColorStop(1, "#2a1a0e"); x.fillStyle = g; x.beginPath(); x.roundRect(-46, -7, 92, 14, 7); x.fill();
    x.fillStyle = "#c08a58"; for (const e of [-46, 46]) { x.beginPath(); x.ellipse(e, 0, 4, 7, 0, 0, TAU); x.fill(); } x.restore(); }
  glow(x, fx0, fy0 + 16, "rgba(255,110,30,.9)", 46, .8 + .2 * Math.sin(now * 9)); glow(x, fx0, fy0 + 8, "rgba(255,220,140,.9)", 18, 1);   // 장작 사이 숯불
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
GV.art = ART; GV.HUMAN = HUMAN; GV.POSE = POSE; GV.fxSeen = SEEN;
window.GV = GV;
})();
