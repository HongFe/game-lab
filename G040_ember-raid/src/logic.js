// ── logic:start (G040 잿불 원정대 — 판 규칙·전투·보스·봇·자체 검사. DOM·three 없음 → node 로 그대로 돌린다)
// 좌표: x = 진행(오른쪽 +), z = 깊이(0 = 화면 앞, 120 = 안쪽), y = 높이. 단위는 brief 수치와 같다(사거리 140 = 140)
const G040_VER = "2.6.0";
const DT = 1 / 60;
const Z0 = 8, Z1 = 112, HZ = 18, HALF_W = 320;
function rngOf(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const sgn = v => v < 0 ? -1 : 1;

// ───────── 표 (brief 수치) ─────────
const HEROES = {
  iron: { hp: 130, mp: 80, spd: .9, def: .9, hits: [8, 8, 16], reach: [80, 80, 92], dur: [.34, .34, .46], spells: ["quake", "rampart"], sp: "block", spCd: 0, jump: 12, elem: "earth" },
  gale: { hp: 92, mp: 90, spd: 1.15, hits: [5, 5, 6, 10], reach: [58, 58, 58, 66], dur: [.2, .2, .22, .34], spells: ["feather", "hawk"], sp: "roll", spCd: 2.5, jump: 9, elem: "wind", arrow: { dmg: 6, charge: .6, spd: 720, range: 440 } },
  star: { hp: 80, mp: 150, spd: 1, hits: [6, 9], reach: [64, 68], dur: [.3, .4], spells: ["meteor", "chain"], sp: "blink", spCd: 3, jump: 8, elem: "light", bolt: { dmg: 3.5, range: 140, spd: 560 } },
};
const HERO_IDS = ["iron", "gale", "star"];
// v2 고전식 자원: 마법은 스테이지마다 정해진 횟수(모닥불 +1, 보스 뒤 가득). S.res = "mp" 면 v1 의 MP 방식
const CHARGES = { iron: { quake: 2, rampart: 1 }, gale: { feather: 2, hawk: 1 }, star: { meteor: 1, chain: 2 } };
const SPELLS = {
  quake: { mp: 30, elem: "earth", shape: "wave", cast: .3 },
  rampart: { mp: 40, elem: "light", shape: "dome", cast: 0 },
  feather: { mp: 25, elem: "wind", shape: "beam", cast: .22 },
  hawk: { mp: 35, elem: "wind", shape: "summon", cast: .25 },
  meteor: { mp: 45, elem: "fire", shape: "meteor", cast: .35 },
  chain: { mp: 30, elem: "bolt", shape: "chain", cast: .2 },
  nova: { mp: 0, elem: "fire", shape: "nova", cast: .2, scroll: 1 },
  roots: { mp: 0, elem: "shadow", shape: "roots", cast: .2, scroll: 1 },
};
const SPELL_IDS = Object.keys(SPELLS);
const ENEMY = {
  goblin: { hp: 18, spd: 64, dmg: 7, reach: 46, wind: .4, rec: .55, cd: [1.0, 1.7], xp: 6, gold: [1, 2], r: 16, h: 40 },
  hound: { hp: 14, spd: 96, dmg: 9, reach: 0, wind: .5, rec: .6, cd: [2.0, 2.8], xp: 7, gold: [1, 2], r: 18, h: 26 },
  shroom: { hp: 24, spd: 44, dmg: 6, reach: 0, wind: .5, rec: .5, cd: [2.6, 3.2], xp: 10, gold: [2, 3], r: 16, h: 42, blue: .2 },
  armor: { hp: 40, spd: 50, dmg: 10, reach: 92, wind: .5, rec: .9, cd: [2.4, 3.2], xp: 16, gold: [2, 4], r: 18, h: 52 },
  bat: { hp: 12, spd: 110, dmg: 8, reach: 0, wind: .6, rec: .7, cd: [2.2, 3.0], xp: 8, gold: [1, 2], r: 14, h: 20, fly: 58 },
  mole: { hp: 22, spd: 80, dmg: 9, reach: 0, wind: .6, rec: 2, cd: [.8, 1.4], xp: 12, gold: [2, 3], r: 16, h: 34 },
  kiln: { hp: 1450, spd: 55, r: 40, h: 110, xp: 0, gold: [0, 0] },
  witch: { hp: 1250, spd: 70, r: 22, h: 70, xp: 0, gold: [0, 0] },
  wfake: { hp: 1, spd: 70, r: 22, h: 70, xp: 0, gold: [0, 0] },
};
// 2.6 숯단지 던지기(지시 #125, 벨트 액션·로그라이크 참고): 차례를 기다리던 도깨비가 가끔 멀리서 불 단지를 포물선으로 던짐 → 발밑 원 예고 1.3초, 줄 바꾸기·걸어 비키기로 피함. 기름 웅덩이에 떨어지면 불이 붙음
const LOB = { wind: .55, fly: .75, r: 34, dmg: 6, g: 900, cd: 7, gap: 3 };
const XP_AT = [0, 40, 110, 200, 320];   // Lv1~5 누적 경험치
const RINGS = ["vamp", "wind", "spring", "thorn"];
const ITEMS = {
  red: { heal: 35 }, meat: { heal: 70 }, blue: { mana: 40 },
  dagger: { n: 5, dmg: 9, spd: 640, throw: 1 }, hatchet: { n: 3, dmg: 16, spd: 360, throw: 1, knock: 1 }, oil: { n: 2, dmg: 4, spd: 330, throw: 1 },
  coin: { gold: 1 }, silver: { gold: 5 }, gem: { gold: 20 }, fire: { scroll: "nova" }, shadow: { scroll: "roots" }, key: { key: 1 },
};
// 2.3 고전 플레이 방식 (research §1-2·1-4·1-5·1-7)
//   비상기(⚔ + ⤒ 동시): 자기 체력 CRUSH.cost 를 깎고 둘레를 쓸어 냄 — 둘러싸였을 때 탈출. 체력이 모자라면 안 나감(스스로 죽지 않음)
//   레벨업 보상: Lv2 새 기술 일어나며 반격 · Lv3 마법1 +1 · Lv4 새 기술 뒤돌아치기 · Lv5 마법2 +1
//   보물 값: 정산 화면이 하나씩 센다(합계 = 주운 보물). 보스 전리품은 상점에서 팔거나 장비로 바꾼다
const CRUSH = { frac: .08, min: 6, r: 125, rz: 50, dmg: 12, dur: .5, inv: .55, win: .084 };
const LV_REWARD = { 2: { k: "move", m: "rise" }, 3: { k: "ch", i: 0 }, 4: { k: "move", m: "back" }, 5: { k: "ch", i: 1 } };
const TREASURE = [["coin", 1], ["silver", 5], ["gem", 20]];
const LOOT = { kiln: { sell: 80, gear: "gauntlet" }, witch: { sell: 120, gear: null } };
const GEAR = { gauntlet: { atk: 3, dur: 6 } };
const crushCost = p => Math.max(CRUSH.min, Math.round(p.maxHp * CRUSH.frac));
const LANES = [[Z0, 43], [43, 78], [78, Z1]];
const laneOf = z => z < 43 ? 0 : z < 78 ? 1 : 2;

// 스테이지: 구역마다 웨이브 3개(at = 화면 잠금 지점), 항아리, 지형 장치
// 2.2: 구역 길이 2500 → 3800(숲 1구역 4000)(굴 1700 → 2500, 환기 굴 2300 → 3300). 싸움 사이에 지형 구간·함정·보물을 넣어 리듬을 만든다
//   terrain: bridge(좁은 다리 — 아래는 낭떠러지) · narrow(바위 사이 좁은 길) · clearing(넓은 공터 — 보물·함정) · 화면은 S.terr 를 읽어 그린다
//   bridge·narrow 는 깊이 칸(z)을 [z0, z1]로 좁힌다(양 끝 RAMP 만큼 서서히). 웨이브 화면 잠금 구간(at ± 300)과 겹치지 않게 둔다
//   traps: [x, z] — 다리·좁은 길 가운데에도 하나씩(지나갈 때 때를 맞춰 건너는 할 일) — 0.9초 바닥 원 예고 → 솟구침(피해 6). 잠금 중이 아닐 때 가까이 가면 돈다(숲 = 잿불 분화구, 광산 = 고드름)
//   cache: [x0, x1, z, n, 종류] — 바닥에 줄지어 놓인 보물(자석으로 빨려 옴)
//   2.5 (지시 #116 단조로움): 다리 = 건너는 중간에 적 2마리가 앞뒤에서 막아섬(다리 폭만 한 짧은 잠금 전투) · 좁은 길 = 반대쪽에서 통 1개가 굴러옴(깊이로 비키기·뛰어넘기·부수기)
const RAMP = 70;
const AMBUSH = [["goblin", "goblin"], ["mole", "mole"]];   // 스테이지별 다리 매복 2마리
const BARREL = { warn: .8, spd: 250, r: 18, dmg: 8, rz: 16 };
const STAGES = [
  { id: 1, name: "잿불 숲", bpm: 100, tokens: 3, boss: "kiln", areas: [
    { len: 4000, device: null, waves: [
      { at: 620, tut: 1, q: [["goblin", 2, 1]] },
      { at: 1900, q: [["goblin", 3, 1], ["goblin", 2, -1], ["goblin", 2, 1], ["hound", 1, -1], ["goblin", 2, 1]] },
      { at: 3100, q: [["goblin", 2, 1], ["hound", 1, 1], ["goblin", 2, -1], ["hound", 1, -1], ["goblin", 3, 1], ["hound", 1, 1], ["goblin", 2, -1]] } ],
      jars: [[860, 70, ["red", "dagger"]], [1010, 30, ["oil"]], [1980, 90, ["coin", "coin"]], [2060, 40, ["blue"]], [2520, 60, ["silver"]]], chest: [3920, 60, ["fire", "gem"]],
      terrain: [{ k: "bridge", x0: 1100, x1: 1420, z0: 40, z1: 80 }, { k: "clearing", x0: 2250, x1: 2750 }, { k: "narrow", x0: 3500, x1: 3820, z0: 30, z1: 92 }],
      traps: [[2400, 38], [2630, 86], [1260, 60], [3660, 60]], cache: [[2300, 2700, 62, 7, "coin"]] },
    { len: 3800, device: "trees", waves: [
      { at: 580, q: [["goblin", 3, 1], ["shroom", 1, 1], ["hound", 1, -1], ["goblin", 2, -1], ["shroom", 1, -1], ["goblin", 2, 1]] },
      { at: 1900, q: [["goblin", 2, 1], ["hound", 2, -1], ["shroom", 1, 1], ["goblin", 3, -1], ["hound", 1, 1], ["goblin", 2, 1], ["shroom", 1, -1]] },
      { at: 3100, q: [["shroom", 1, 1], ["hound", 2, 1], ["goblin", 3, -1], ["shroom", 1, -1], ["goblin", 3, 1], ["hound", 2, -1], ["goblin", 2, 1]] } ],
      jars: [[300, 40, ["hatchet"]], [960, 80, ["red"]], [1980, 30, ["meat"]], [2050, 95, ["blue", "coin"]], [2520, 55, ["gem"]]], chest: [3700, 60, ["shadow", "gem"]],
      terrain: [{ k: "narrow", x0: 1060, x1: 1420, z0: 34, z1: 86 }, { k: "clearing", x0: 2250, x1: 2750 }],
      traps: [[2380, 84], [2600, 36], [1240, 60]], cache: [[2300, 2680, 60, 6, "coin"], [2490, 2490, 60, 1, "silver"]] } ],
    // 갈림길: 모닥불에서 고름 — 숲길(위 구역 2) / 굴 지름길(짧고 재들개 떼, 잠긴 상자 = 열쇠)
    alt: { 1: { route: "tunnel", len: 2500, device: null, waves: [
      { at: 600, q: [["hound", 3, 1], ["goblin", 2, -1], ["hound", 1, -1]] },
      { at: 1750, q: [["hound", 2, 1], ["shroom", 1, 1], ["goblin", 3, -1], ["hound", 2, 1]] } ],
      jars: [[300, 60, ["key"]], [960, 30, ["red"]], [2150, 90, ["gem", "silver"]]], chest: [2400, 60, ["fire", "gem", "gem"]], locked: 1,
      terrain: [{ k: "narrow", x0: 1000, x1: 1300, z0: 36, z1: 84 }], traps: [[2100, 40], [1150, 60]], cache: [[2120, 2320, 60, 5, "coin"]] } } },
  { id: 2, name: "서리 광산", bpm: 120, tokens: 2, boss: "witch", areas: [
    { len: 3800, device: "ice", waves: [
      { at: 620, q: [["armor", 1, 1], ["bat", 2, 1], ["mole", 1, -1]] },
      { at: 1900, q: [["armor", 1, 1], ["bat", 2, -1], ["mole", 1, 1], ["bat", 1, 1], ["armor", 1, -1], ["mole", 1, 1]] },
      { at: 3100, q: [["armor", 2, 1], ["mole", 1, -1], ["bat", 2, 1], ["mole", 1, 1], ["armor", 1, -1], ["bat", 1, -1]] } ],
      route: "gate", jars: [[300, 60, ["dagger"]], [960, 30, ["red"]], [1010, 90, ["blue"]], [2000, 60, ["hatchet", "coin"]], [2520, 40, ["silver"]]], chest: [3700, 60, ["fire", "gem"]],
      ice: [[760, 1060, Z0, 60], [2050, 2300, 50, Z1], [2900, 3250, Z0, 75]],
      terrain: [{ k: "bridge", x0: 1160, x1: 1460, z0: 38, z1: 82 }, { k: "clearing", x0: 2350, x1: 2750 }, { k: "narrow", x0: 3500, x1: 3800, z0: 30, z1: 92 }],
      traps: [[2440, 86], [2650, 36], [1310, 60]], cache: [[2380, 2720, 60, 7, "coin"]] },
    { len: 3800, device: "cart", waves: [
      { at: 580, q: [["armor", 1, 1], ["mole", 1, -1], ["bat", 2, 1], ["armor", 1, -1]] },
      { at: 1900, q: [["armor", 2, 1], ["bat", 2, -1], ["mole", 2, 1], ["bat", 1, 1], ["armor", 1, -1]] },
      { at: 3100, q: [["armor", 1, 1], ["mole", 2, -1], ["bat", 2, 1], ["armor", 1, -1], ["mole", 1, 1], ["bat", 1, -1]] } ],
      jars: [[260, 50, ["dagger"]], [920, 80, ["red"]], [1000, 30, ["blue"]], [1980, 60, ["oil", "coin"]], [2780, 60, ["gem"]]], chest: [3700, 60, ["shadow", "gem"]],
      rails: [500, 1120, 1750, 2050, 2950, 3250],
      terrain: [{ k: "clearing", x0: 1250, x1: 1550 }, { k: "narrow", x0: 2300, x1: 2620, z0: 34, z1: 86 }],
      traps: [[1300, 40], [1500, 84], [2460, 60]], cache: [[1280, 1520, 62, 5, "coin"]] } ],
    // 갈림길: ①→② 사이에서 고름 — 정문(위 구역 1: 녹슨 갑옷·빙판) / 환기 굴(박쥐·두더지·광석 수레)
    alt: { 0: { route: "vent", len: 3300, device: "cart", waves: [
      { at: 600, q: [["bat", 2, 1], ["mole", 2, -1]] },
      { at: 1650, q: [["bat", 3, -1], ["mole", 1, 1], ["armor", 1, 1], ["bat", 1, 1]] },
      { at: 2650, q: [["mole", 2, 1], ["bat", 2, -1], ["armor", 1, -1], ["mole", 1, 1]] } ],
      jars: [[300, 40, ["hatchet"]], [960, 80, ["red"]], [2000, 30, ["gem"]], [2120, 60, ["blue"]]], chest: [3150, 60, ["fire", "silver"]], rails: [780, 1500, 1800, 2700],
      terrain: [{ k: "bridge", x0: 990, x1: 1200, z0: 38, z1: 82 }], traps: [[2080, 84], [1095, 60]], cache: [[2020, 2200, 40, 4, "coin"]] } } },
];
const ARENA_W = 760;

// ───────── 판 만들기 ─────────
// o = { hero, stage(0|1), seed, seg(0 구역1 · 1 구역2 · 2 보스), lvl, rings, hpFrac, mpFrac }
function newRun(o) {
  const hero = HEROES[o.hero] ? o.hero : "iron", H = HEROES[hero];
  const S = { ver: G040_VER, hero, H, stage: o.stage | 0, seed: o.seed >>> 0, rng: rngOf((o.seed >>> 0) * 7919 + 17), t: 0, steps: 0,
    ev: [], log: [], tele: [], en: [], pr: [], pk: [], props: [], hz: [], sp: [], fl: [], nid: 1,
    phase: "area", area: 0, wi: 0, wave: null, lock: null, go: false, camX: 0, stop: 0, over: null, winT: 0,
    tokens: STAGES[o.stage | 0].tokens, stats: { dmgTaken: 0, kills: 0, maxCombo: 0, gold: 0, score: 0, casts: {}, throws: 0, segT: [0, 0, 0], segDmg: [0, 0, 0] },
    campChoices: null, prevIn: {}, boss: null, shake: 0, flash: 0, tutorial: !o.seg && !(o.stage | 0) };
  const lvl = clamp(o.lvl || (S.stage === 1 ? 2 : 1), 1, 5);
  S.res = o.res || "charge"; S.routes = Object.assign({}, o.routes || {}); S.nofreeze = !!o.nofreeze;
  S.p = { id: 0, kind: "hero", x: 120, z: 60, y: 0, vx: 0, vz: 0, vy: 0, ox: 120, oz: 60, oy: 0, face: 1, st: "idle", stT: 0, maxHp: H.hp, hp: H.hp, maxMp: H.mp, mp: H.mp,
    lvl: 1, xp: XP_AT[lvl - 1], atk: 0, combo: 0, chainT: 0, buf: false, hitDone: false, inv: 0, spCd: 0, hold: 0, jhit: null, gold: 0, item: null, scrolls: [], sel: 0, rings: [], springT: 0,
    hits: 0, comboT: 0, blockT: 0, castSpell: null, thrown: 0, runT: 0, pots: 0, keys: 0, ch: Object.assign({}, CHARGES[hero]), chMax: Object.assign({}, CHARGES[hero]), stole: [],
    aT: -9, jT: -9, revT: 0, revOn: false, revFace: 1, gua: false, gear: null, loot: [] };
  S.stats.treasure = { coin: 0, silver: 0, gem: 0 }; S.stats.moves = {};
  for (let i = 1; i < lvl; i++) levelUp(S, true);
  (o.rings || []).forEach(r => S.p.rings.push(r));
  if (o.hpFrac != null) S.p.hp = Math.round(S.p.maxHp * o.hpFrac);
  if (o.mpFrac != null) S.p.mp = Math.round(S.p.maxMp * o.mpFrac);
  if (o.carry) applyCarry(S, o.carry);
  const seg = o.seg | 0;
  if (seg === 2) startBoss(S); else startArea(S, seg);
  return S;
}
function stageDef(S) { return STAGES[S.stage]; }
function areaDef(S) { const D = stageDef(S), alt = D.alt && D.alt[S.area]; return alt && S.routes[S.area] === alt.route ? alt : D.areas[S.area]; }
// 스테이지 사이에 들고 가는 것(레벨·금화·아이템·반지·물약) — 마법 횟수는 가득 채워 시작
function carryOf(S) { const p = S.p; return { lvl: p.lvl, xp: p.xp, gold: p.gold, item: p.item ? Object.assign({}, p.item) : null, scrolls: p.scrolls.slice(), rings: p.rings.slice(), pots: p.pots, chMax: Object.assign({}, p.chMax), gear: p.gear ? Object.assign({}, p.gear) : null, loot: p.loot.slice() }; }
function applyCarry(S, c) { const p = S.p; while (p.lvl < (c.lvl || 1)) levelUp(S, true); p.xp = Math.max(p.xp, c.xp || 0); p.gold = c.gold || 0; p.item = c.item ? Object.assign({}, c.item) : null; p.scrolls = (c.scrolls || []).slice(0, 2); p.rings = (c.rings || []).slice(0, 2); p.pots = c.pots || 0; if (c.chMax) for (const k in p.chMax) p.chMax[k] = Math.max(p.chMax[k], c.chMax[k] || 0); p.ch = Object.assign({}, p.chMax); p.hp = p.maxHp; p.gear = c.gear ? Object.assign({}, c.gear) : null; p.loot = (c.loot || []).slice(); }
// 보물 정산: 주운 보물을 종류마다 하나씩 센다. 합계 = 주운 보물 값(금화 1·은괴 5·보석 20)
function tallyOf(T) { T = T || {}; const items = []; let sum = 0; for (const [k, v] of TREASURE) { const n = T[k] | 0; for (let i = 0; i < n; i++) { items.push({ k, v }); sum += v; } } return { items, sum, n: items.length }; }
// 상점 (①→② 사이): 4칸 — 물약 · 던지기 묶음 · 두루마리 · 반지(무작위). 다시 뽑기 1번
// 2.3 마을 상점: 물약 · 던지기 묶음 · 기름병 · 두루마리 · 반지(무작위) + 보스 전리품 팔기/바꾸기
function shopList(seed, owned) { const r = rngOf(seed * 13 + 5), th = r() < .5 ? ["dagger", 25] : ["hatchet", 35], sc = r() < .5 ? ["fire", 40] : ["shadow", 40], pool = RINGS.filter(x => !(owned || []).includes(x)), rg = pool.length ? pool[Math.floor(r() * pool.length)] : null;
  return [{ kind: "pot", price: 30 }, { kind: th[0], price: th[1] }, { kind: "oil", price: 30 }, { kind: sc[0], price: sc[1] }].concat(rg ? [{ kind: "ring", ring: rg, price: 60 }] : []); }
function shopSell(c, k) { const i = (c.loot || []).indexOf(k); if (i < 0) return false; c.loot.splice(i, 1); c.gold = (c.gold || 0) + LOOT[k].sell; return true; }
function shopTrade(c, k) { const i = (c.loot || []).indexOf(k), g = LOOT[k] && LOOT[k].gear; if (i < 0 || !g) return false; c.loot.splice(i, 1); c.gear = { kind: g, dur: GEAR[g].dur }; return true; }
function shopBuy(c, it) { if (!it || it.sold || (c.gold || 0) < it.price) return false;
  if (it.kind === "pot") { if ((c.pots || 0) >= 3) return false; c.pots = (c.pots || 0) + 1; }
  else if (it.kind === "dagger" || it.kind === "hatchet" || it.kind === "oil") { if (c.item && c.item.kind === it.kind) c.item.n += ITEMS[it.kind].n; else c.item = { kind: it.kind, n: ITEMS[it.kind].n }; }
  else if (it.kind === "fire" || it.kind === "shadow") { c.scrolls = c.scrolls || []; if (c.scrolls.length >= 2) return false; c.scrolls.push(ITEMS[it.kind].scroll); }
  else if (it.kind === "ring") { c.rings = c.rings || []; if (c.rings.length >= 2 || c.rings.includes(it.ring)) return false; c.rings.push(it.ring); }
  c.gold -= it.price; it.sold = true; return true; }
function startArea(S, a) {
  S.phase = "area"; S.area = a; S.wi = 0; S.wave = null; S.lock = null; S.go = true;
  S.en.length = 0; S.pr.length = 0; S.pk.length = 0; S.props.length = 0; S.hz.length = 0; S.tele.length = 0; S.sp.length = 0;
  const A = areaDef(S), p = S.p;
  p.x = p.ox = 120; p.z = p.oz = 60; p.y = p.vy = 0; p.st = "idle"; p.face = 1; S.camX = 120 + 60;
  if (a > 0 || S.stage > 0) p.mp = Math.min(p.maxMp, p.mp + 20);
  for (const j of A.jars) S.props.push({ id: S.nid++, kind: "jar", x: j[0], z: j[1], hp: 1, loot: j[2].slice() });
  S.props.push({ id: S.nid++, kind: "chest", x: A.chest[0], z: A.chest[1], hp: 3, loot: A.chest[2].slice(), locked: !!A.locked });
  if (A.ice) for (const r of A.ice) S.hz.push({ id: S.nid++, kind: "ice", x0: r[0], x1: r[1], z0: r[2], z1: r[3], life: 1e9, t: 0 });
  if (A.rails) for (const x of A.rails) S.props.push({ id: S.nid++, kind: "rail", x, z: 60, hp: 1e9, next: 3 + S.rng() * 3, cart: null });
  if (A.device === "trees") S.treeT = 4;
  S.terr = (A.terrain || []).map(t => Object.assign({}, t));
  for (const t of S.terr) if (t.k === "narrow") S.props.push({ id: S.nid++, kind: "barrel", t, x: t.x1 + 40, z: (t.z0 + t.z1) / 2, hp: 1, ph: "idle", rot: 0, hit: [] });
  for (const [x, z] of A.traps || []) S.props.push({ id: S.nid++, kind: "trap", x, z, r: 30, hp: 1e9, ph: "idle", next: .6, tl: null, hitDone: false });
  for (const [x0, x1, z, n, kind] of A.cache || []) for (let i = 0; i < n; i++) S.pk.push({ id: S.nid++, kind, x: n > 1 ? x0 + (x1 - x0) * i / (n - 1) : x0, z: z + Math.sin(i * 1.7) * 14, y: 0, vy: 0, n: 1, t: 0 });
  S.segStart = S.t; S.segDmg0 = S.stats.dmgTaken; S.seg = a;
  S.tokens = stageDef(S).tokens + (a === 1 && S.stage === 0 ? 2 : 0);   // 구역 2는 한 마리 더 덤빈다
  S.guardOn = !(S.stage === 0 && a === 0);   // 2.3 숯도깨비 막기는 첫 구역(배우는 곳) 다음부터
  ev(S, "area", { stage: S.stage, area: a });
}
function startBoss(S) {
  S.phase = "boss"; S.seg = 2; S.segStart = S.t; S.segDmg0 = S.stats.dmgTaken;
  S.en.length = 0; S.pr.length = 0; S.pk.length = 0; S.props.length = 0; S.hz.length = 0; S.tele.length = 0; S.sp.length = 0;
  S.terr = []; S.guardOn = false;
  const p = S.p, A0 = 0; p.x = p.ox = A0 + 150; p.z = p.oz = 60; p.y = p.vy = 0; p.st = "idle"; p.face = 1;
  p.mp = Math.min(p.maxMp, p.mp + 20);
  S.lock = { x0: A0, x1: A0 + ARENA_W }; S.camX = A0 + ARENA_W / 2; S.go = false;
  const kind = stageDef(S).boss, E = ENEMY[kind];
  const b = mkEnemy(S, kind, A0 + ARENA_W - 170, 60, 0); b.boss = true; b.st = "intro"; b.stT = 0; b.face = -1; b.ph = 1; b.cd = 1.4; b.back = 0; b.throwHits = 0; b.summonCd = 6;
  b.maxHp = b.hp = E.hp; S.boss = b;
  S.ckpt = { seg: 2, carry: carryOf(S), routes: Object.assign({}, S.routes) };   // 2.4 체크포인트: 보스 방 앞
  if (kind === "kiln") { for (let i = 0; i < 3; i++) S.props.push({ id: S.nid++, kind: "kiln", x: A0 + 150 + i * 230, z: 128, lane: i, hp: 1e9, fire: 0 }); }
  if (kind === "witch") {
    [[A0 + 24, 62], [A0 + ARENA_W - 24, 62], [A0 + 250, 110], [A0 + 510, 110]].forEach(([x, z], i) => S.props.push({ id: S.nid++, kind: "mirror", x, z, hp: 3, i }));
    S.props.push({ id: S.nid++, kind: "jar", x: A0 + 90, z: 30, hp: 1, loot: ["dagger"] }, { id: S.nid++, kind: "jar", x: A0 + 380, z: 95, hp: 1, loot: ["hatchet"] }, { id: S.nid++, kind: "jar", x: A0 + 650, z: 25, hp: 1, loot: ["blue"] });
    b.y = 14; b.real = true;
  }
  ev(S, "boss", { kind });
}
function ev(S, t, d) { const e = d || {}; e.t = t; S.ev.push(e); return e; }
function mkEnemy(S, type, x, z, side, opt) {
  const E = ENEMY[type] || ENEMY.goblin;
  const e = { id: S.nid++, kind: "enemy", type, x, z, y: E.fly || 0, ox: x, oz: z, oy: E.fly || 0, vx: 0, vz: 0, vy: 0, face: side > 0 ? -1 : 1, hp: E.hp, maxHp: E.hp, st: "enter", stT: 0,
    cd: E.cd ? E.cd[0] + S.rng() * (E.cd[1] - E.cd[0]) : 2, inv: 0, stun: 0, root: 0, lastDown: -99, downN: 0, hitLog: [], flash: 0, tut: 0, minion: false, dead: false, tok: false, burn: 0, lane: 0, escape: 0, ez: 0 };
  if (opt) Object.assign(e, opt);
  S.en.push(e); return e;
}

// ───────── 판 진행 ─────────
const IN0 = { mx: 0, mz: 0, run: 0, atk: 0, jump: 0, mag: 0, mag2: 0, sp: 0, item: 0, cyc: 0 };
function stepRun(S, inp) {
  S.ev.length = 0;
  if (S.over || S.phase === "camp") return;
  inp = inp || IN0;
  const P = S.prevIn, I = { mx: clamp(inp.mx || 0, -1, 1), mz: clamp(inp.mz || 0, -1, 1), run: !!inp.run, atk: !!inp.atk, atkP: !!inp.atk && !P.atk, jumpP: !!inp.jump && !P.jump, jumpH: !!inp.jump,
    magP: !!inp.mag && !P.mag, mag2P: !!inp.mag2 && !P.mag2, sp: !!inp.sp, spP: !!inp.sp && !P.sp, itemP: !!inp.item && !P.item, cycP: !!inp.cyc && !P.cyc, nocmd: !!inp.nocmd };
  S.prevIn = { atk: I.atk, jump: !!inp.jump, mag: !!inp.mag, mag2: !!inp.mag2, sp: I.sp, item: !!inp.item, cyc: !!inp.cyc };
  if ((I.magP || I.mag2P) && !(S.freeze > 0) && S.p.st !== "cast") S.p.magBuf = { i: I.mag2P ? 1 : 0, t: .22 };   // 2.4 히트스톱·시전 정지 중에 누른 마법도 기억
  if (S.stop > 0) { S.stop -= DT; if (I.atkP) S.p.buf = true; return; }
  if (S.freeze > 0) { S.freeze -= DT; S.p.ox = S.p.x; return; }
  S.t += DT; S.steps++;
  const p = S.p; p.ox = p.x; p.oz = p.z; p.oy = p.y;
  for (const e of S.en) { e.ox = e.x; e.oz = e.z; e.oy = e.y; }
  for (const q of S.pr) { q.ox = q.x; q.oz = q.z; q.oy = q.y; }
  if (S.winT > 0) { S.winT -= DT; if (S.winT <= 0) finish(S, true); }
  updPlayer(S, I);
  updSpells(S);
  for (let i = 0; i < S.en.length; i++) { const e = S.en[i]; if (!e.dead) updEnemy(S, e); }
  sepEnemies(S);
  updProj(S);
  updHaz(S);
  updProps(S);
  updPickups(S);
  progress(S);
  for (let i = S.tele.length - 1; i >= 0; i--) if (S.t > S.tele[i].until) S.tele.splice(i, 1);
  for (let i = S.en.length - 1; i >= 0; i--) if (S.en[i].dead && S.t - S.en[i].deadT > 1.2) S.en.splice(i, 1);
  if (p.comboT > 0) { p.comboT -= DT; if (p.comboT <= 0) p.hits = 0; }
  if (S.shake > 0) S.shake -= DT;
}

function progress(S) {
  const p = S.p;
  if (S.phase === "area") {
    const A = areaDef(S);
    if (!S.lock) {
      S.camX = Math.max(S.camX, Math.min(p.x + 60, A.len - HALF_W + 40));
      const br = S.terr && S.terr.find(t => t.k === "bridge" && !t.amb && p.x >= t.x0 + 40 && p.x < t.x1 - 40);
      if (br) {   // 다리 매복: 다리 양 끝에서 1마리씩 걸어 들어온다(다리 깊이 안)
        br.amb = 1; S.lock = { x0: br.x0 - 60, x1: br.x1 + 60, amb: 1 }; S.camX = Math.max(S.camX, Math.min((br.x0 + br.x1) / 2, A.len - HALF_W + 40)); S.go = false;
        S.wave = { q: [], left: 2, gap: 0, amb: 1 }; const T = AMBUSH[S.stage] || AMBUSH[0], zm = (br.z0 + br.z1) / 2;
        mkEnemy(S, T[0], S.lock.x1 + 30, zm + 8, 1); mkEnemy(S, T[1], S.lock.x0 - 30, zm - 8, -1);
        ev(S, "lock", { wi: -1, amb: 1 }); ev(S, "ambush", { x: (br.x0 + br.x1) / 2, z: zm }); return;
      }
      const w = A.waves[S.wi];
      if (w && p.x >= w.at - 40) {
        S.lock = { x0: w.at - HALF_W + 20, x1: w.at + HALF_W - 20 }; S.camX = w.at; S.go = false;
        S.wave = { q: [], left: 0, gap: .3, tut: !!w.tut };
        for (const [type, n, side] of w.q) for (let k = 0; k < n; k++) S.wave.q.push([type === "goblin2" ? "goblin" : type, side]);
        S.wave.left = S.wave.q.length; ev(S, "lock", { wi: S.wi }); S.wi++;
      }
      if (p.x >= A.len - 30) { segDone(S); if (S.area === 0) toCamp(S); else startBoss(S); return; }
    } else if (S.wave) {
      const W = S.wave; W.gap -= DT;
      const alive = S.en.filter(e => !e.dead && !e.boss).length;
      if (W.q.length && alive < 6 && W.gap <= 0) {
        const [type, side] = W.q.shift(), sx = side > 0 ? S.lock.x1 + 40 : S.lock.x0 - 40;
        const e = mkEnemy(S, type, sx, Z0 + 10 + S.rng() * (Z1 - Z0 - 20), side);
        if (W.tut) { e.tut = 1; e.cd = 3.5; }
        W.n = (W.n || 0) + 1; W.gap = W.n < 4 ? .15 : .6 + S.rng() * .5;   // 처음 넷은 한꺼번에(떼), 나머지는 쓰러뜨리는 만큼 이어서
      }
      if (!W.q.length && alive === 0) { S.wave = null; S.lock = null; S.go = true; ev(S, "clear", {}); }
    }
  } else if (S.phase === "boss") {
    if (S.boss && S.boss.dead && !S.winT && !S.over) { S.winT = 1.6; segDone(S); for (const k in S.p.ch) S.p.ch[k] = S.p.chMax[k]; ev(S, "bossdie", { x: S.boss.x, z: S.boss.z }); if (LOOT[S.boss.type]) { S.p.loot.push(S.boss.type); ev(S, "loot", { k: S.boss.type }); } for (const e of S.en) if (!e.dead && e !== S.boss) kill(S, e, true); }
  }
}
function segDone(S) { const k = S.seg | 0; S.stats.segT[k] = S.t - S.segStart; S.stats.segDmg[k] = S.stats.dmgTaken - S.segDmg0; S.segClear = (S.segClear || 0) + 1; }
function toCamp(S) {
  S.phase = "camp"; const own = S.p.rings, pool = RINGS.filter(r => !own.includes(r));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(S.rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  S.campChoices = pool.slice(0, 3); S.p.hp = Math.min(S.p.maxHp, S.p.hp + Math.round(S.p.maxHp * .2)); ev(S, "camp", {});
}
function campPick(S, i, route) {
  if (S.phase !== "camp") return;
  const r = S.campChoices && S.campChoices[i]; if (r && S.p.rings.length < 2) S.p.rings.push(r);
  if (route) S.routes[1] = route;
  for (const k in S.p.ch) S.p.ch[k] = Math.min(S.p.chMax[k], S.p.ch[k] + 1);   // 모닥불: 마법 횟수 +1
  S.campChoices = null; startArea(S, 1);
  S.ckpt = { seg: 1, carry: carryOf(S), routes: Object.assign({}, S.routes) };   // 2.4 체크포인트: 모닥불 뒤
}
// 2.4 체크포인트 부활: 쓰러지면 마지막 모닥불(구역 2 시작) 또는 보스 방 앞에서 다시 — 그때의 레벨·반지·아이템, 체력 가득, 판 안 금화는 절반. 이어 한 판은 등급 최대 B
function resumeRun(S0) {
  const c = S0.ckpt; if (!c) return null;
  const carry = Object.assign({}, c.carry, { gold: Math.floor((c.carry.gold || 0) / 2) });
  const S = newRun({ hero: S0.hero, stage: S0.stage, seed: S0.seed, seg: c.seg, carry, routes: c.routes, res: S0.res });
  S.ckpt = { seg: c.seg, carry: Object.assign({}, carry), routes: c.routes }; S.cont = (S0.cont || 0) + 1; S.tutorial = false;
  return S;
}
function routeChoices(S, area) { const D = stageDef(S), alt = D.alt && D.alt[area]; return alt ? [D.areas[area].route || "main", alt.route] : null; }
function finish(S, won) {
  if (S.over) return;
  S.over = won ? "win" : "dead";
  const st = S.stats, T = S.t, def = S.stage === 0 ? { t: 180, d: 40 } : { t: 210, d: 50 };
  st.time = T; st.grade = !won ? "-" : T <= def.t && st.dmgTaken <= def.d ? "S" : T <= def.t * 1.35 && st.dmgTaken <= def.d * 2 ? "A" : st.dmgTaken <= def.d * 3.5 ? "B" : "C";
  if (won && S.cont && "SA".includes(st.grade)) st.grade = "B";   // 2.4 체크포인트에서 이어 한 판은 등급 최대 B
  st.stars = { S: 3, A: 2, B: 1, C: 1, "-": 0 }[st.grade];
  st.goldOut = won ? S.p.gold : Math.floor(S.p.gold / 2);
  st.score = st.kills * 10 + S.p.gold * 2 + st.maxCombo * 5 + (won ? 500 : 0);
  ev(S, won ? "win" : "dead", {});
}
function gradeRule(stage) { return stage === 0 ? { t: 180, d: 40 } : { t: 210, d: 50 }; }

// ───────── 영웅 ─────────
function hasRing(S, r) { return S.p.rings.includes(r); }
function moveSpd(S) { return 140 * S.H.spd * (hasRing(S, "wind") ? 1.15 : 1); }
function onIce(S, x, z) { for (const h of S.hz) if (h.kind === "ice" && x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1) return true; else if (h.kind === "icepatch" && h.t > .6 && (x - h.x) ** 2 + (z - h.z) ** 2 < h.r * h.r) return true; return false; }
function clampP(S, p) {
  const L = S.lock; let x0 = L ? L.x0 + 14 : S.camX - HALF_W + 18, x1 = L ? L.x1 - 14 : (S.phase === "area" ? areaDef(S).len : 1e9);
  p.x = clamp(p.x, x0, x1); const zb = zBand(S, p.x); p.z = clamp(p.z, zb[0], zb[1]);
}
// 지형이 좁히는 깊이 칸: 다리·좁은 길 안은 [z0, z1], 양 끝 RAMP 거리에서 서서히 좁아짐(갑자기 밀리지 않게)
const ZB = [Z0, Z1];
function zBand(S, x) {
  let lo = Z0, hi = Z1;
  if (S.terr) for (const t of S.terr) { if (t.k !== "bridge" && t.k !== "narrow") continue; if (x < t.x0 - RAMP || x > t.x1 + RAMP) continue;
    const k = x < t.x0 ? 1 - (t.x0 - x) / RAMP : x > t.x1 ? 1 - (x - t.x1) / RAMP : 1, e = k * k * (3 - 2 * k);
    lo = Math.max(lo, Z0 + (t.z0 - Z0) * e); hi = Math.min(hi, Z1 + (t.z1 - Z1) * e); }
  ZB[0] = lo; ZB[1] = hi; return ZB;
}
const approach = (v, t, a) => v < t ? Math.min(t, v + a) : Math.max(t, v - a);
function setSt(a, st) { a.st = st; a.stT = 0; }
function updPlayer(S, I) {
  const p = S.p, H = S.H;
  p.stT += DT; if (p.inv > 0) p.inv -= DT; if (p.spCd > 0) p.spCd -= DT; if (p.springT > 0) p.springT -= DT; if (p.chainT > 0) p.chainT -= DT; if (p.dashCd > 0) p.dashCd -= DT;
  if (p.st === "dead") return;
  // 2.3 막대를 몸 반대쪽으로 젖힌 순간(0.2초) = '뒤' 입력 — 뒤 + ⤒ 특기, 뒤 + ⚔ 뒤돌아치기(Lv4)
  const rev = Math.abs(I.mx) > .5 && sgn(I.mx) !== p.face;
  if (rev && !p.revOn && !I.nocmd) { p.revT = .2; p.revFace = p.face; } p.revOn = rev; if (p.revT > 0) p.revT -= DT;
  // 2.3 비상기: ⚔ 와 ⤒ 를 거의 동시에(0.084초 안) — 먼저 누른 쪽의 시작 동작을 끊고 나간다
  if (I.atkP) p.aT = S.t; if (I.jumpP) p.jT = S.t;
  if (!I.nocmd && (I.atkP || I.jumpP) && Math.abs(p.aT - p.jT) <= CRUSH.win && crushable(S, p)) { tryCrush(S); clampP(S, p); return; }
  // 2.4 마법 입력 버퍼: 칼질·점프·경직 중 누른 마법을 0.22초 기억했다가 몸이 풀리는 첫 순간에 낸다(버려지지 않게)
  if (p.magBuf && !(I.magP || I.mag2P) && (p.magBuf.t -= DT) <= 0) p.magBuf = null;
  // 아이템 바꾸기·쓰기
  const slots = itemSlots(p);
  if (I.cycP && slots.length > 1) { p.sel = (p.sel + 1) % slots.length; ev(S, "cyc", {}); }
  if (p.sel >= slots.length) p.sel = 0;
  const free = p.st === "idle" || p.st === "walk";
  const air = p.y > 0 || p.vy !== 0;
  // 공중
  if (air) {
    p.vy -= 1150 * DT; p.y += p.vy * DT;
    p.x += p.vx * DT; p.z += p.vz * DT * .6;
    if (I.atkP && !p.jhit && !p.dstab && I.mz < -.6) { p.dstab = true; p.vy = Math.min(p.vy, -650); p.jhit = { t: 1, hit: [] }; foundMove(S, "dstab"); ev(S, "swing", { j: 1, dstab: 1 }); }   // 숨은 기술: 점프 중 ↓ + ⚔ = 내려찍기
    else if (I.atkP && !p.jhit) { p.jhit = { t: 0, hit: [] }; ev(S, "swing", { j: 1 }); }
    if (p.jhit) { p.jhit.t += DT; if (p.jhit.t < .28) meleeHit(S, { dmg: H.jump + p.atk, reach: 64, back: 8, air: 1, once: p.jhit.hit, knock: 0, kind: "jump" }); }
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.jhit = null; if (p.st === "jump") setSt(p, "idle"); ev(S, "land", {});
      // 내려찍기 착지: 쓰러진 적에게 ×1.5
      if (p.dstab) { p.dstab = false; const hit = []; for (const e of S.en) { if (e.dead || e.st === "under" || hit.includes(e.id)) continue; if (Math.abs(e.x - (p.x + p.face * 20)) < 56 && inDepth(p, e) && e.y < 40) { hit.push(e.id); dmgEnemy(S, e, (14 + p.atk) * (e.st === "down" || e.st === "air" ? 1.5 : 1), { kind: "jump", x: p.x, knock: 1, gb: 1 }); } } S.shake = Math.max(S.shake, .15); ev(S, "dstab", { x: p.x + p.face * 20, z: p.z }); setSt(p, "dland"); p.vx = p.vz = 0; } }   // 2.4 착지 빈틈 0.38초 — 내려찍기 연타(초당 10번)로 보스를 녹이던 꼼수 막음
    clampP(S, p); return;
  }
  // 상태별
  if (p.st === "hurt" && p.stT > .3) setSt(p, "idle");
  if (p.st === "dland" && p.stT > .38) setSt(p, "idle");
  if ((p.st === "down" || p.st === "getup") && I.atkP && p.lvl >= 2) p.gua = true;   // Lv2 일어나며 반격: 쓰러진 동안 ⚔
  if (p.st === "down" && p.stT > 1.0) { if (p.gua) { p.gua = false; p.dhit = []; setSt(p, "rise"); p.inv = Math.max(p.inv, .5); foundMove(S, "rise"); ev(S, "swing", { rise: 1 }); } else { setSt(p, "getup"); p.inv = Math.max(p.inv, 1.0); } }
  if (p.st === "getup" && p.stT > .4) { if (p.gua) { p.gua = false; p.dhit = []; setSt(p, "rise"); p.inv = Math.max(p.inv, .4); foundMove(S, "rise"); ev(S, "swing", { rise: 1 }); } else setSt(p, "idle"); }
  if (p.st === "rise") { if (p.stT >= .1) meleeHit(S, { dmg: 9 + p.atk, reach: 70, back: 70, once: p.dhit, knock: 1, kind: "melee", gb: 1 }); if (p.stT > .36) setSt(p, "idle"); }
  if (p.st === "back") { if (p.stT >= .08) meleeHit(S, { dmg: 13 + p.atk, reach: 84, back: 10, once: p.dhit, knock: 1, kind: "melee", c3: 1, gb: 1 }); if (p.stT > .34) setSt(p, "idle"); }
  if (p.st === "crush") { if (p.stT >= .1 && !p.crushHit) { p.crushHit = true; crushHit(S); } if (p.stT > CRUSH.dur) setSt(p, "idle"); }
  if (p.st === "cast" && p.stT >= (SPELLS[p.castSpell].cast || 0)) { doSpell(S, p.castSpell); setSt(p, "idle"); }
  if (p.st === "roll") { p.x += p.rdx * 300 * DT; p.z += p.rdz * 200 * DT; if (p.stT > .38) setSt(p, "idle"); }
  if (p.st === "dash") { p.x += p.face * 300 * DT; meleeHit(S, { dmg: 12 + p.atk, reach: 46, back: 12, once: p.dhit, knock: 1, kind: "dash", gb: 1, dash: 1 }); if (p.stT > .34) setSt(p, "idle"); }
  if (p.st === "block") { p.blockT += DT; if (!I.sp && !(p.blockJ && I.jumpH)) setSt(p, "idle"); }
  if (p.st === "slide") { p.x += p.face * 330 * DT; meleeHit(S, { dmg: 8 + p.atk, reach: 40, back: 10, once: p.dhit, knock: 1, kind: "dash", low: 1, gb: 1, dash: 1, steal: S.hero === "gale" && p.lvl >= 3 }); if (p.stT > .42) setSt(p, "idle"); }
  if (p.st === "launch") { if (p.stT >= .1 && p.stT - DT < .1) meleeHit(S, { dmg: 9 + p.atk, reach: 60, back: 10, once: p.dhit, launch: .7, kind: "melee", gb: 1 }); if (p.stT > .38) setSt(p, "idle"); }
  if (p.st === "atk") {
    const c = p.combo, d = H.dur[c];
    if (I.atkP) p.buf = true;
    if (!p.hitDone && p.stT >= d * .45) {
      p.hitDone = true;
      const last = c === H.hits.length - 1;
      meleeHit(S, { dmg: H.hits[c] + p.atk, reach: H.reach[c], back: S.hero === "iron" ? 18 : 8, knock: last, kind: "melee", c3: last });
      if (S.hero === "star") shoot(S, { kind: "bolt", x: p.x + p.face * 20, z: p.z, y: 30, vx: p.face * H.bolt.spd, dmg: H.bolt.dmg, range: H.bolt.range, own: "p" });
      ev(S, "swing", { c, last });
    }
    // 타격 뒤 빈틈은 이동·점프·특기로 끊을 수 있다(손에 붙는 조작)
    if (p.hitDone && !p.buf && p.stT >= d * .6 && (p.magBuf || Math.abs(I.mx) > .5 || Math.abs(I.mz) > .5 || I.jumpP || I.spP || (S.hero === "iron" && I.sp))) { p.chainT = .45; p.combo = c + 1 < H.hits.length ? c + 1 : 0; setSt(p, "idle"); }
    else if (p.stT >= d) {
      if (p.buf && c + 1 < H.hits.length) { p.combo = c + 1; p.buf = false; p.hitDone = false; setSt(p, "atk"); }
      else { p.combo = c + 1 < H.hits.length ? c + 1 : 0; p.chainT = c + 1 < H.hits.length ? .45 : 0; p.buf = false; setSt(p, "idle"); if (c + 1 >= H.hits.length) p.combo = 0; }
    }
  }
  const free2 = p.st === "idle" || p.st === "walk";
  if (free2) {
    // 이동 (빙판 = 관성: 멈추는 데 0.4초)
    const run = I.run || Math.hypot(I.mx, I.mz) > .97;
    const sp = moveSpd(S) * (run ? 1.55 : 1);
    const tvx = I.mx * sp, tvz = I.mz * sp * .72;
    if (onIce(S, p.x, p.z)) { const a = sp / .4 * DT; p.vx += clamp(tvx - p.vx, -a, a); p.vz += clamp(tvz - p.vz, -a, a); }
    else {   // 2.2 가감속: 0.1초에 최고 속도까지 붙고, 손을 떼거나 반대로 틀면 0.05초(3걸음) 안에 멈춤 → 출발은 부드럽게, 멈출 땐 미끄러짐 없음
      const up = sp / .1 * DT, dn = sp / .05 * DT, brake = (t, v) => t * v < 0 || Math.abs(t) < Math.abs(v);
      p.vx = approach(p.vx, tvx, brake(tvx, p.vx) ? dn : up); p.vz = approach(p.vz, tvz, brake(tvz, p.vz) ? dn : up); }
    p.x += p.vx * DT; p.z += p.vz * DT;
    if (Math.abs(I.mx) > .1) p.face = sgn(I.mx);
    p.runT = run && Math.abs(I.mx) > .3 ? p.runT + DT : 0;
    setStQuiet(p, Math.abs(p.vx) + Math.abs(p.vz) > 8 ? "walk" : "idle");
    if (I.jumpP && p.revT > 0) { p.revT = 0; if (H.sp === "block") { p.face = p.revFace; trySpecial(S, I); p.blockJ = true; } else { p.face = sgn(I.mx); trySpecial(S, I); } foundMove(S, "sp"); }   // 뒤 + ⤒ = 특기(막기·구르기·별걸음)
    else if (I.jumpP) { p.vy = 340; p.y = .01; p.jhit = null; setSt(p, "jump"); p.jumpT = S.t; ev(S, "jump", {}); }
    else if (p.magBuf) { const k = p.magBuf.i; p.magBuf = null; trySpell(S, H.spells[k]); }
    else if (I.spP || (S.hero === "iron" && I.sp)) { trySpecial(S, I); p.blockJ = false; }
    else if (I.atkP && p.revT > 0 && p.lvl >= 4) { p.revT = 0; p.face = sgn(I.mx); p.dhit = []; setSt(p, "back"); foundMove(S, "back"); ev(S, "swing", { back: 1, last: 1 }); }   // Lv4 뒤 + ⚔ = 뒤돌아치기
    else if (I.itemP) useItem(S);
    else if (I.atkP && p.runT > .15 && I.mz < -.6) { p.dhit = []; setSt(p, "slide"); foundMove(S, "slide"); ev(S, "swing", { slide: 1 }); }   // 숨은 기술: 달리다 ↓ + ⚔ = 슬라이딩
    else if (I.atkP && p.runT > .15 && !(p.dashCd > 0)) { p.dhit = []; p.dashCd = .8; setSt(p, "dash"); foundMove(S, "dash"); ev(S, "swing", { dash: 1 }); }
    else if (I.atkP && I.mz > .7 && Math.abs(I.mx) < .4) { p.dhit = []; setSt(p, "launch"); foundMove(S, "launch"); ev(S, "swing", { launch: 1 }); }   // 숨은 기술: ↑ + ⚔ = 띄우기
    else if (I.atkP) { if (p.chainT <= 0) p.combo = 0; p.hitDone = false; p.buf = false; setSt(p, "atk"); }
    // 바람결: 꾹 = 화살
    if (S.hero === "gale" && I.atk && (p.st === "idle" || p.st === "walk")) { p.hold += DT; if (p.hold >= H.arrow.charge) { p.hold = 0; shoot(S, { kind: "arrow", x: p.x + p.face * 22, z: p.z, y: 34, vx: p.face * H.arrow.spd, dmg: H.arrow.dmg + Math.floor(p.atk / 2), range: H.arrow.range, own: "p" }); ev(S, "arrow", {}); } }
  } else if (!(p.st === "atk")) { p.vx = 0; p.vz = 0; }
  if (!I.atk || p.st === "atk") p.hold = S.hero === "gale" && p.st === "atk" ? p.hold : 0;
  if (p.st !== "idle" && p.st !== "walk") p.vx = p.st === "roll" ? p.vx : 0;
  clampP(S, p);
}
// 비상기: 서 있거나·걷거나·맞는 중·막는 중, 또는 공격·띄우기·점프를 막 시작한 순간(0.15초 안)에 나감. 넘어짐·시전 중엔 안 됨
function crushable(S, p) {
  if (p.st === "idle" || p.st === "walk" || p.st === "hurt" || p.st === "block") return p.y <= 0 || (p.jumpT != null && S.t - p.jumpT < .15);
  if (p.st === "atk" || p.st === "launch") return p.stT < .15;
  if (p.st === "jump") return !p.dstab && p.jumpT != null && S.t - p.jumpT < .15;
  return false;
}
function tryCrush(S) {
  const p = S.p, c = crushCost(p);
  if (p.hp <= c) { ev(S, "nocrush", {}); return false; }   // 체력이 모자라면 안 나감 — 비상기로 스스로 쓰러지지 않음
  p.hp -= c; S.stats.crush = (S.stats.crush || 0) + 1; S.stats.crushHp = (S.stats.crushHp || 0) + c;
  p.y = 0; p.vy = 0; p.jhit = null; p.dstab = false; p.vx = p.vz = 0; p.crushHit = false; p.combo = 0; p.buf = false;
  setSt(p, "crush"); p.inv = Math.max(p.inv, CRUSH.inv); foundMove(S, "crush"); ev(S, "crush", { x: p.x, z: p.z, cost: c });
  return true;
}
function crushHit(S) {
  const p = S.p; let n = 0;
  for (const e of S.en) {
    if (e.dead || e.st === "under" || e.type === "wfake" || e.y > 70) continue;
    const dx = e.x - p.x; if (Math.abs(dx) > CRUSH.r + (ENEMY[e.type].r || 16) * .5 || Math.abs(e.z - p.z) > CRUSH.rz) continue;
    n++; dmgEnemy(S, e, CRUSH.dmg + p.atk * 2, { kind: "crush", x: p.x, knock: 1, gb: 1 });
    if (!e.dead && !e.boss && e.st !== "air") { e.x += sgn(dx || 1) * 40; if (S.lock) e.x = clamp(e.x, S.lock.x0 + 8, S.lock.x1 - 8); }
  }
  for (const q of S.pr) if (q.own === "e" && q.kind !== "club" && Math.hypot(q.x - p.x, q.z - p.z) < CRUSH.r) q.life = 99;   // 둘레의 탄도 지움
  S.shake = Math.max(S.shake, .2); ev(S, "crushhit", { x: p.x, z: p.z, n });
}
function foundMove(S, k) { if (!S.stats.moves[k]) { S.stats.moves[k] = 1; ev(S, "move", { k }); } }
function setStQuiet(a, st) { if (a.st !== st) { a.st = st; a.stT = 0; } }
function itemSlots(p) { const s = []; if (p.item) s.push("t"); p.scrolls.forEach((_, i) => s.push("s" + i)); if (p.pots > 0) s.push("p"); return s; }
function canCast(S, sp) { const p = S.p; return S.res === "charge" ? (p.ch[sp] || 0) > 0 : p.mp >= SPELLS[sp].mp; }
function trySpell(S, sp) {
  const p = S.p, D = SPELLS[sp];
  if (!canCast(S, sp)) { ev(S, "nomp", {}); return false; }
  if (S.res === "charge") p.ch[sp]--; else p.mp -= D.mp;
  p.castSpell = sp; p.magBuf = null; S.stats.casts[sp] = (S.stats.casts[sp] || 0) + 1;
  if (!S.nofreeze) S.freeze = .42;   // 시전 정지: 세상이 멈추고 효과만
  if (hasRing(S, "spring")) p.springT = 3;
  ev(S, "cast", { sp, elem: D.elem });
  if (!D.cast) doSpell(S, sp); else setSt(p, "cast");
  return true;
}
function trySpecial(S, I) {
  const p = S.p, H = S.H;
  if (H.sp === "block") { if (p.st !== "block") { setSt(p, "block"); p.blockT = 0; ev(S, "block", {}); } return; }
  if (p.spCd > 0) return;
  p.spCd = H.spCd * (hasRing(S, "wind") ? .8 : 1);
  if (H.sp === "roll") { p.rdx = Math.abs(I.mx) > .2 || Math.abs(I.mz) > .2 ? I.mx : p.face; p.rdz = I.mz; const n = Math.hypot(p.rdx, p.rdz) || 1; p.rdx /= n; p.rdz /= n; p.inv = Math.max(p.inv, .35); setSt(p, "roll"); ev(S, "roll", {}); }
  if (H.sp === "blink") { const fx = p.x; p.x += p.face * 130; clampP(S, p); p.inv = Math.max(p.inv, .35); setSt(p, "idle"); ev(S, "blink", { x0: fx, x1: p.x, z: p.z }); }
}
function useItem(S) {
  const p = S.p, slots = itemSlots(p), s = slots[p.sel];
  if (!s) return;
  if (s === "p") { p.pots--; p.hp = Math.min(p.maxHp, p.hp + ITEMS.red.heal); ev(S, "potion", { kind: "red", x: p.x, z: p.z }); if (p.sel >= itemSlots(p).length) p.sel = 0; return; }
  if (s === "t") {
    const it = p.item, D = ITEMS[it.kind]; it.n--; S.stats.throws++;
    if (it.kind === "dagger") shoot(S, { kind: "dagger", x: p.x + p.face * 20, z: p.z, y: 30, vx: p.face * D.spd, dmg: D.dmg, range: 520, own: "p", thrown: 1 });
    if (it.kind === "hatchet") shoot(S, { kind: "hatchet", x: p.x + p.face * 20, z: p.z, y: 34, vx: p.face * D.spd, vy: 260, g: 900, dmg: D.dmg, range: 600, own: "p", knock: 1, thrown: 1 });
    if (it.kind === "oil") shoot(S, { kind: "oil", x: p.x + p.face * 20, z: p.z, y: 34, vx: p.face * D.spd, vy: 240, g: 900, dmg: D.dmg, range: 600, own: "p", thrown: 1 });
    ev(S, "throw", { kind: it.kind });
    if (it.n <= 0) { p.item = null; p.sel = 0; }
  } else {
    const i = +s.slice(1), sc = p.scrolls.splice(i, 1)[0]; p.sel = 0;
    p.castSpell = sc; S.stats.casts[sc] = (S.stats.casts[sc] || 0) + 1; ev(S, "cast", { sp: sc, elem: SPELLS[sc].elem, scroll: 1 }); setSt(p, "cast");
  }
}
function levelUp(S, quiet) {
  const p = S.p; if (p.lvl >= 5) return;
  p.lvl++; p.maxHp += 8; p.hp += 8; p.atk += 1;
  const R = LV_REWARD[p.lvl]; let sp = null;
  if (R && R.k === "ch" && p.chMax) { sp = S.H.spells[R.i]; p.chMax[sp]++; p.ch[sp]++; }   // Lv3·Lv5: 마법 횟수 +1 / Lv2·Lv4: 새 기술(일어나며 반격·뒤돌아치기)
  if (!quiet) ev(S, "lvl", { lvl: p.lvl, rw: R ? R.k : null, m: R && R.m, sp });
}
function gainXp(S, n) { const p = S.p; p.xp += n; while (p.lvl < 5 && p.xp >= XP_AT[p.lvl]) levelUp(S); }
function gainMp(S, dmg, e) {
  const p = S.p; let g = dmg * .25;
  if (e && e.boss && (e.st === "sit" || e.st === "stagger" || e.st === "breathe")) g *= .5;
  if (p.springT > 0) g *= 2;
  p.mp = Math.min(p.maxMp, p.mp + g);
  // 횟수제에서도 싸우면 조금씩 찬다: 잿불 게이지 30 = 마법 1회 (때려야만 참 — 꼼수 5 그대로)
  if (S.res === "charge" && p.ch) { p.ember = (p.ember || 0) + g; if (p.ember >= 30) { const sp = S.H.spells.find(k => p.ch[k] < p.chMax[k]); if (sp) { p.ember -= 30; p.ch[sp]++; ev(S, "charge", { sp }); } else p.ember = 30; } }
}

// 근접 판정: 앞쪽 [−back, reach], 깊이 ±HZ (적도 같은 ±HZ — 꼼수 3)
function inDepth(a, b) { return Math.abs(a.z - b.z) <= HZ; }
function meleeHit(S, o) {
  const p = S.p; let n = 0;
  for (const e of S.en) {
    if (e.dead || e.st === "under" || e.st === "enter0") continue;
    if (o.once && o.once.includes(e.id)) continue;
    const dx = (e.x - p.x) * p.face;
    if (dx < -o.back || dx > o.reach + (ENEMY[e.type].r || 16) * .5) continue;
    if (!inDepth(p, e)) continue;
    const ey = e.y;
    if (o.air) { if (Math.abs(ey - p.y) > 44) continue; } else if (ey > 30 && !(e.st === "air" && ey < 90)) continue;   // 띄운 적은 땅에서도 쳐 올릴 수 있음(공중 연속)
    if (o.once) o.once.push(e.id);
    n++;
    if (o.steal && !p.stole.includes(e.id) && !e.boss) { p.stole.push(e.id); dropItem(S, "silver", e.x, e.z); ev(S, "steal", { x: e.x, z: e.z }); }
    const gear = p.gear && GEAR[p.gear.kind] ? GEAR[p.gear.kind].atk : 0, jug = e.st === "air" && !o.launch ? 1.2 : 1;   // 공중 추가타 ×1.2 (띄우기 → 공중 연타가 이득)
    dmgEnemy(S, e, (o.dmg + gear) * jug, { kind: o.kind === "jump" ? "jump" : "melee", x: p.x, knock: o.knock, c3: o.c3, launch: o.launch, gb: o.gb, dash: o.dash });
  }
  // 항아리·상자
  for (const pr of S.props) {
    if ((pr.kind !== "jar" && pr.kind !== "chest" && !(pr.kind === "barrel" && pr.ph === "roll")) || pr.hp <= 0) continue;
    const dx = (pr.x - p.x) * p.face;
    if (dx < -o.back || dx > o.reach + 14 || Math.abs(pr.z - p.z) > HZ + 6) continue;
    if (o.once) { if (o.once.includes("p" + pr.id)) continue; o.once.push("p" + pr.id); }
    hitProp(S, pr);
  }
  if (S.boss && S.boss.type === "witch") for (const m of S.props) if (m.kind === "mirror" && m.hp > 0) { const dx = (m.x - p.x) * p.face; if (dx > -o.back && dx < o.reach + 10 && Math.abs(m.z - p.z) <= HZ + 10) { if (!o.once || !o.once.includes("m" + m.id)) { if (o.once) o.once.push("m" + m.id); ev(S, "ting", { x: m.x, y: 40, z: m.z }); } } }
  return n;
}
function hitProp(S, pr) {
  if (pr.locked) { if (S.p.keys > 0) { S.p.keys--; pr.locked = false; ev(S, "unlock", { x: pr.x, z: pr.z }); } else { ev(S, "ting", { x: pr.x, y: 20, z: pr.z }); return; } }
  if (pr.kind === "barrel") { pr.hp = 0; pr.ph = "done"; S.stats.barrelBreak = (S.stats.barrelBreak || 0) + 1; ev(S, "prop", { x: pr.x, z: pr.z, kind: "barrel", broke: true }); dropItem(S, "coin", pr.x, pr.z, 3); return; }
  pr.hp--; ev(S, "prop", { x: pr.x, z: pr.z, kind: pr.kind, broke: pr.hp <= 0 });
  if (pr.hp <= 0) for (const k of pr.loot) dropItem(S, k, pr.x, pr.z);
}
function dropItem(S, kind, x, z, n) {
  if (S.lock) x = clamp(x, S.lock.x0 + 30, S.lock.x1 - 30);
  const q = { id: S.nid++, kind, x: x + (S.rng() - .5) * 30, z: clamp(z + (S.rng() - .5) * 24, Z0, Z1), y: 10, vy: 180, n: n || (ITEMS[kind] && ITEMS[kind].n) || 1, t: 0 };
  S.pk.push(q); return q;
}

// 적에게 피해. src = { kind: melee|jump|throw|proj|magic, x, knock, launch, stun, c3, thrown }
function dmgEnemy(S, e, amt, src) {
  if (e.dead || e.inv > 0 || e.st === "under" || e.st === "intro" || e.st === "roar" || e.st === "vanish") return 0;
  const p = S.p, E = ENEMY[e.type];
  const fromBack = src.x != null && sgn(src.x - e.x) !== e.face && Math.abs(src.x - e.x) > 4;
  // 녹슨 갑옷: 정면 막기(근접·던지기·화살). 뒤·점프 공격·마법은 들어감. 넘어짐·경직·찌른 뒤 빈틈엔 못 막음
  if (e.type === "armor" && !fromBack && src.kind !== "magic" && src.kind !== "jump" && !(e.st === "rec" || e.st === "down" || e.st === "getup" || e.stun > 0 || e.root > 0 || e.st === "air")) {
    ev(S, "ting", { x: e.x - e.face * -14, y: 34, z: e.z }); if (src.kind === "melee") { p.x -= p.face * 6; } e.blockN = (e.blockN || 0) + 1;
    if (e.blockN >= 6 || (S.hero === "iron" && src.c3)) { e.blockN = 0; e.stun = .9; setSt(e, "hurt"); e.hurtT = .9; e.tok = false; ev(S, "guardbreak", { x: e.x, y: 40, z: e.z }); }   // 2.4: 정면을 6번 두들기면(무쇠는 끝타 한 방) 방패가 튕겨 0.9초 빈틈
    return 0;
  }
  // 2.3 숯도깨비 막기: 정면 일반 칼질(끝타 포함)은 막음. 띄우기·달리며 베기·슬라이딩·내려찍기·비상기·점프 공격·뒤·던지기·마법은 뚫음
  if (e.st === "guard") { if (!fromBack && src.kind === "melee" && !src.gb) { ev(S, "ting", { x: e.x + e.face * 14, y: 30, z: e.z, guard: 1 }); p.x -= p.face * 4; e.guardN = (e.guardN || 0) + 1; return 0; } setSt(e, "move"); ev(S, "guardbreak", { x: e.x, y: 34, z: e.z, small: 1 }); }
  if (e.type === "wfake") { shatterFake(S, e); return 0; }
  let d = amt;
  if (e.root > 0) d *= 1.3;
  if (e.boss) {
    if (src.thrown) { e.throwHits++; if (e.throwHits > 1) d *= .5; }
    if (src.dash || src.kind === "crush") d *= .5;   // 2.3 꼼수: 보스는 돌진·슬라이딩·비상기로 뚫고 지나가며 등(풀무)을 노릴 수 없음
    if (e.type === "kiln" && src.kind === "jump" && !fromBack) { d *= .6; e.airHit = S.t - (e.airHitT ?? -9) < 4 ? (e.airHit || 0) + 1 : 1; e.airHitT = S.t; }   // 2.4 꼼수: 정면 점프 공격은 0.6배 + 쌓이면 올려치기로 받아침
    if (e.type === "kiln" && fromBack && src.kind !== "magic" && !src.dash && src.kind !== "crush") { d *= 2; e.back++; ev(S, "weak", { x: e.x, y: 70, z: e.z }); if (e.back >= 6 && e.st !== "sit") { e.back = 0; bossSet(S, e, "sit"); ev(S, "bossstun", {}); S.stop = Math.max(S.stop, .1); } }
  }
  d = Math.round(d * 10) / 10;
  e.hp -= d; e.flash = src.kind === "magic" || src.kind === "dot" ? .035 : .07;
  if (src.kind === "melee" || src.kind === "jump" || src.kind === "proj" || src.kind === "throw") gainMp(S, d, e);
  e.hitLog.push(S.t); if (e.hitLog.length > 6) e.hitLog.shift();
  // 콤보
  if (src.kind !== "dot") { p.hits++; p.comboT = 2; if (p.hits > S.stats.maxCombo) S.stats.maxCombo = p.hits; }
  const crit = !!(src.c3 || (e.boss && fromBack && e.type === "kiln"));
  ev(S, "hit", { x: e.x, y: e.y + (E.h || 40) * .6, z: e.z, dmg: d, crit, kind: src.kind, elem: src.elem || null, id: e.id, boss: !!e.boss });
  if (src.kind === "melee" || src.kind === "jump") S.stop = Math.max(S.stop, src.c3 ? .085 : src.knock || src.launch ? .05 : .03);   // 2.6 강공격(넘어뜨림·띄우기) 0.05
  if (src.kind === "crush") S.stop = Math.max(S.stop, .07);
  if (src.kind === "magic") S.stop = Math.max(S.stop, .06);
  if (e.hp <= 0) { kill(S, e); return d; }
  if (e.boss) return d;
  // 반응: 띄우기 > 넘어뜨림 > 경직
  const away = sgn(e.x - (src.x ?? p.x));
  if (src.launch && S.t - e.lastDown < 6 && !(e.st === "air")) { stagger(S, e, .45); ev(S, "noknock", { id: e.id }); return d; }
  if (src.launch) { e.lastDown = S.t; setSt(e, "air"); e.bounced = false; e.vy = 360; e.vx = away * 60; e.y = Math.max(e.y, 1); e.airT = src.launch; e.jug = 0; e.tok = false; return d; }
  // 공중 연속: 떠 있는 적을 치면 다시 띄움(한 번 뜰 때 최대 3번) → 땅에 닿으면 넘어짐
  if (e.st === "air") { if ((e.jug || 0) < 3) { e.jug = (e.jug || 0) + 1; e.vy = Math.max(e.vy, 250 - e.jug * 30); } e.vx = away * 90; ev(S, "juggle", { id: e.id, n: e.jug }); return d; }
  if (src.knock && e.st !== "down" && e.st !== "getup") {
    if (S.t - e.lastDown < 6) { stagger(S, e, .45); e.x += away * 16; ev(S, "noknock", { id: e.id }); }    // 꼼수 1: 6초 안 두 번째는 경직만
    else { e.lastDown = S.t; e.downN++; setSt(e, "air"); e.bounced = false; e.vy = 230; e.vx = away * 330; e.y = Math.max(e.y, 1); e.jug = 1; e.tok = false; ev(S, "blow", { id: e.id }); }   // 끝타: 날려 보냄 → 떨어지며 넘어짐
    return d;
  }
  if (src.stun) { e.stun = Math.max(e.stun, src.stun); e.tok = false; if (e.st !== "down") setSt(e, "hurt"); return d; }
  if (e.st === "wind" || e.st === "rumble") return d;   // 휘두르기 준비 중엔 경직 없음 → 예고를 보고 비키거나 3타째로 끊어야 함
  if (e.hitLog.length >= 3 && S.t - e.hitLog[e.hitLog.length - 3] < 1.3 && e.st !== "hurt" && src.kind !== "magic") return d;   // 버팀: 짧게 3대 맞으면 잠깐 밀리지 않음(무한 경직 방지)
  if (e.st !== "down" && e.st !== "getup" && e.st !== "air" && e.type !== "armor") { stagger(S, e, src.kind === "dot" ? .1 : .32); if (src.kind === "melee" || src.kind === "jump") { e.x += away * 7; if (S.lock) e.x = clamp(e.x, S.lock.x0 + 8, S.lock.x1 - 8); } }
  else if (e.type === "armor" && e.st !== "down") stagger(S, e, .25);
  return d;
}
function stagger(S, e, t) { if (e.st === "under") return; setSt(e, "hurt"); e.hurtT = t; if (t > .5) e.tok = false; if (e.type === "bat") e.y = Math.max(e.y, 6); }   // 짧은 경직은 차례를 놓지 않음 → 맞으면서도 되받아침
function kill(S, e, silent) {
  e.dead = true; e.deadT = S.t; e.hp = 0; e.tok = false; const E = ENEMY[e.type];
  ev(S, "die", { x: e.x, z: e.z, y: e.y, id: e.id, type: e.type, boss: !!e.boss });
  if (silent || e.boss) return;
  if (!e.minion) {
    S.stats.kills++; gainXp(S, E.xp);
    const n = E.gold[0] + Math.floor(S.rng() * (E.gold[1] - E.gold[0] + 1));
    for (let i = 0; i < n; i++) dropItem(S, "coin", e.x, e.z);
    if (S.rng() < .08) dropItem(S, "red", e.x, e.z);
    if (E.blue && S.rng() < E.blue) dropItem(S, "blue", e.x, e.z);
    if (hasRing(S, "vamp")) { S.p.hp = Math.min(S.p.maxHp, S.p.hp + 2); ev(S, "heal", { n: 2 }); }
  }
}

// 영웅이 맞음. o = { dmg, x(공격한 쪽), knock, big, src(적), kind }
function hurtPlayer(S, dmg, o) {
  const p = S.p;
  if (p.inv > 0 || p.st === "dead" || S.over || S.winT > 0) return 0;
  if (p.st === "slide" && (o.kind === "proj" || o.kind === "beam")) return 0;   // 슬라이딩은 화살·빔 아래로
  let d = dmg;
  const front = o.x == null || sgn(o.x - p.x) === p.face;
  if (p.st === "block" && front && !o.unblockable) {
    if (p.blockT <= .2 && !o.big) { ev(S, "perfect", { x: p.x + p.face * 20, y: 40, z: p.z }); if (o.src && !o.src.boss) { o.src.stun = 1; setSt(o.src, "hurt"); o.src.hurtT = 1; } else if (o.src && o.src.boss) bossSet(S, o.src, "stagger", .5); S.stop = .06; return 0; }
    d *= o.big ? .5 : .2; ev(S, "blocked", { x: p.x + p.face * 18, y: 40, z: p.z });
  }
  if (S.sp.some(s => s.k === "dome") && o.kind === "melee") d *= .5;
  if (S.H.def) d *= S.H.def;   // 2.4 방패장이(무쇠): 받는 피해 0.9배 — 느린 대신 단단함
  d = Math.max(1, Math.round(d));
  p.hp -= d; S.stats.dmgTaken += d; p.hits = 0; p.comboT = 0;
  if (p.gear && --p.gear.dur <= 0) { ev(S, "gearbreak", { k: p.gear.kind }); p.gear = null; }   // 마법 장비는 몇 번 맞으면 부서짐
  const why = (o.src && o.src.type ? o.src.type + ":" : "") + (o.kind || "?"); S.stats.by = S.stats.by || {}; S.stats.by[why] = (S.stats.by[why] || 0) + d;
  if (hasRing(S, "thorn") && o.kind === "melee" && o.src && !o.src.dead) dmgEnemy(S, o.src, 6, { kind: "thorn", x: p.x });
  ev(S, "hurt", { x: p.x, y: 40 + p.y, z: p.z, dmg: d });
  S.shake = Math.max(S.shake, .18);
  if (p.hp <= 0) { p.hp = 0; setSt(p, "dead"); p.y = 0; p.vy = 0; finish(S, false); return d; }
  if (p.st === "block") { p.inv = .25; return d; }
  if (o.knock || d >= 14) { setSt(p, "down"); p.inv = 1.4; p.y = 0; p.vy = 0; p.jhit = null; }
  else { setSt(p, "hurt"); p.inv = .6; }
  return d;
}

// ───────── 투사체 ─────────
function shoot(S, o) { const q = Object.assign({ id: S.nid++, y: 30, vy: 0, vz: 0, g: 0, life: 0, dist: 0, hit: [], r: 14 }, o); q.ox = q.x; q.oz = q.z; q.oy = q.y; S.pr.push(q); return q; }
function updProj(S) {
  const p = S.p;
  for (let i = S.pr.length - 1; i >= 0; i--) {
    const q = S.pr[i]; q.life += DT;
    if (q.kind === "club") { updClub(S, q); if (q.done) S.pr.splice(i, 1); continue; }
    q.x += q.vx * DT; q.z += q.vz * DT; if (q.g) { q.vy -= q.g * DT; } q.y += q.vy * DT; q.dist += Math.hypot(q.vx, q.vz) * DT;
    let dead = q.dist > q.range || q.y < 0 || q.life > 6;
    if (q.y < 0 && q.kind === "oil") oilBurst(S, q.x, q.z);
    if (q.y < 0 && q.kind === "pot") potBurst(S, q);
    if (q.y < 0 && q.kind === "hatchet") ev(S, "thud", { x: q.x, z: q.z });
    if (!dead && q.own === "p") {
      for (const e of S.en) {
        if (e.dead || e.st === "under" || q.hit.includes(e.id)) continue;
        if (Math.abs(e.x - q.x) > (ENEMY[e.type].r || 16) + 10 || Math.abs(e.z - q.z) > HZ) continue;
        if (!ENEMY[e.type].fly && Math.abs(e.y + 20 - q.y) > 45 && e.type !== "witch" && e.type !== "wfake") continue;
        // 보스 방어: 내려찍기 준비 중에 날아온 건 쳐 냄(꼼수 4)
        if (e.boss && e.type === "kiln" && (e.st === "slamW" || e.st === "throwW")) { q.vx = -q.vx * .6; q.own = "x"; ev(S, "ting", { x: q.x, y: q.y, z: q.z }); break; }
        dmgEnemy(S, e, q.dmg * (q.refl ? 1.5 : 1), { kind: q.thrown ? "throw" : "proj", x: q.x - q.vx * .05, knock: q.knock, thrown: q.thrown });
        q.hit.push(e.id); ev(S, "phit", { kind: q.kind, x: q.x, y: q.y, z: q.z });
        if (q.kind === "oil") oilBurst(S, q.x, q.z);
        dead = true; break;
      }
      if (!dead && q.thrown) for (const m of S.props) if (m.kind === "mirror" && m.hp > 0 && Math.abs(m.x - q.x) < 24 && Math.abs(m.z - q.z) < 26) { hitMirror(S, m); dead = true; break; }
      if (!dead) for (const pr of S.props) if ((pr.kind === "jar" || pr.kind === "chest") && pr.hp > 0 && Math.abs(pr.x - q.x) < 18 && Math.abs(pr.z - q.z) < HZ) { hitProp(S, pr); dead = true; break; }
    } else if (!dead && q.own === "e") {
      // 성채 방벽: 되튕김(×1.5)
      const dome = S.sp.find(s => s.k === "dome");
      if (dome && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 90 * 90) { q.own = "p"; q.vx = -q.vx; q.vz = -q.vz; q.refl = 1; q.dist = 0; q.range = 400; q.hit = []; dome.hits.push({ x: q.x, y: q.y, z: q.z, t: S.t }); ev(S, "reflect", { x: q.x, y: q.y, z: q.z }); continue; }
      if (Math.abs(p.x - q.x) < q.r + 10 && Math.abs(p.z - q.z) <= HZ && q.y < p.y + 60 && q.y > p.y - 10) { hurtPlayer(S, q.dmg, { x: q.x - q.vx, kind: "proj" }); dead = true; }
    }
    if (dead) S.pr.splice(i, 1);
  }
}

// 2.3 기름병 + 불 연계: 깨진 자리에 불(2초) + 기름 웅덩이(7초)가 남고, 웅덩이에 다른 불(두 번째 기름병·별똥비·화염 두루마리·잿불 함정)이 닿으면 큰 불길(3초, 초당 12)
function oilBurst(S, x, z) { addFire(S, x, z, 42, 2, 5); S.hz.push({ id: S.nid++, kind: "oil", x, z, r: 52, life: 7, t: 0 }); ev(S, "boom", { x, z, elem: "fire", r: 42 }); }
function addFire(S, x, z, r, life, dps) { const h = { id: S.nid++, kind: "fire", x, z, r, life, t: 0, dps, own: "p", tick: 0 }; S.hz.push(h); igniteNear(S, x, z, r); return h; }
function igniteNear(S, x, z, r) {
  const lit = S.hz.filter(o => o.kind === "oil" && !o.lit && Math.hypot(o.x - x, o.z - z) < o.r + r * .8);
  for (const o of lit) { o.lit = true; o.life = 0; S.hz.push({ id: S.nid++, kind: "fire", x: o.x, z: o.z, r: 66, life: 3, t: 0, dps: 12, own: "p", tick: 0, big: 1 }); S.stats.ignite = (S.stats.ignite || 0) + 1; ev(S, "ignite", { x: o.x, z: o.z }); }
  return lit.length;
}

// ───────── 마법 ─────────
function doSpell(S, sp) {
  const p = S.p, f = p.face;
  if (sp === "quake") { S.sp.push({ k: "quake", id: S.nid++, x0: p.x + f * 24, z: p.z, f, t: 0, life: .9, hit: [] }); S.shake = Math.max(S.shake, .25); }
  if (sp === "rampart") { S.sp.push({ k: "dome", id: S.nid++, t: 0, life: 3, r: 90, hits: [] }); }
  if (sp === "feather") { S.sp.push({ k: "feather", id: S.nid++, x0: p.x + f * 20, z: p.z, f, t: 0, life: .5, tick: 0, n: 0 }); }
  if (sp === "hawk") { S.sp.push({ k: "hawk", id: S.nid++, t: 0, life: 8, x: p.x, y: 120, z: p.z, next: .4, tgt: null, dive: 0, fx: p.x, fz: p.z, fy: 120 }); }
  if (sp === "meteor") {
    const xs = p.x + f * 60, xe = p.x + f * 360, drops = [];
    const inZone = S.en.filter(e => !e.dead && e.st !== "under" && (e.x - xs) * f >= 0 && (e.x - xe) * f <= 0 && Math.abs(e.z - p.z) <= 60);
    for (let i = 0; i < 6; i++) {
      const tg = inZone[i % Math.max(1, inZone.length)];
      const jx = tg && tg.boss ? 170 : 30, jz = tg && tg.boss ? 70 : 20;   // 큰 하나(보스)에겐 유성이 흩어져 떨어짐 — 떼를 쓸어 버리는 마법
      const x = tg && i < inZone.length * 2 ? tg.x + (S.rng() - .5) * jx : xs + f * S.rng() * 300;
      const z = clamp(tg && i < inZone.length * 2 ? tg.z + (S.rng() - .5) * jz : p.z + (S.rng() - .5) * 120, Z0, Z1);
      const at = S.t + .5 + i * .15;
      drops.push({ x, z, at, done: false });
      S.tele.push({ id: S.nid++, shape: "circle", x, z, r: 40, t0: at - .5, hitAt: at, until: at + .05, own: "p", col: "fire" });
    }
    S.sp.push({ k: "meteor", id: S.nid++, t: 0, life: 2.2, drops });
  }
  if (sp === "chain") {
    const hit = [], pts = [[p.x + f * 16, 46, p.z]]; let from = p, dmg = [22, 16, 12, 9];
    for (let k = 0; k < 4; k++) {
      let best = null, bd = k === 0 ? 300 : 160;
      for (const e of S.en) { if (e.dead || e.st === "under" || hit.includes(e)) continue; const d = Math.hypot(e.x - from.x, e.z - from.z); if (d <= bd) { bd = d; best = e; } }
      if (!best) break;
      hit.push(best); pts.push([best.x, best.y + (ENEMY[best.type].h || 40) * .55, best.z]);
      dmgEnemy(S, best, dmg[k], { kind: "magic", elem: "bolt", stun: .6, x: from.x });
      if (best.boss && !best.dead && best.st !== "sit") best.shock = .6;
      from = best;
    }
    S.sp.push({ k: "chain", id: S.nid++, t: 0, life: .4, pts, n: hit.length });
  }
  if (sp === "nova") {
    for (const e of S.en) { if (e.dead || e.st === "under") continue; if (Math.hypot(e.x - p.x, e.z - p.z) <= 160) dmgEnemy(S, e, 30, { kind: "magic", elem: "fire", knock: !e.boss, x: p.x }); }
    S.sp.push({ k: "nova", id: S.nid++, t: 0, life: .7, x: p.x, z: p.z }); S.shake = Math.max(S.shake, .3); igniteNear(S, p.x, p.z, 160);
  }
  if (sp === "roots") {
    const n = [];
    for (const e of S.en) { if (e.dead || e.st === "under" || Math.abs(e.x - S.camX) > HALF_W + 20) continue; e.root = e.boss ? 1 : 3; if (!e.boss) { e.tok = false; if (ENEMY[e.type].fly) e.y = 4; } n.push(e.id); }
    S.sp.push({ k: "roots", id: S.nid++, t: 0, life: 3, ids: n });
  }
  ev(S, "spell", { sp, x: p.x, z: p.z, f });
}
function updSpells(S) {
  const p = S.p;
  for (let i = S.sp.length - 1; i >= 0; i--) {
    const s = S.sp[i]; s.t += DT;
    if (s.k === "quake") {
      const front = s.x0 + s.f * Math.min(280, s.t * 700);
      for (const e of S.en) { if (e.dead || e.st === "under" || s.hit.includes(e.id) || e.y > 30) continue; const d = (e.x - s.x0) * s.f; if (d >= -10 && (front - e.x) * s.f >= 0 && Math.abs(e.z - s.z) <= 40) { s.hit.push(e.id); dmgEnemy(S, e, 20, { kind: "magic", elem: "earth", launch: e.boss ? 0 : .8, x: s.x0 }); } }
      for (const pr of S.props) if ((pr.kind === "jar" || pr.kind === "chest") && pr.hp > 0 && !s.hit.includes("p" + pr.id) && (pr.x - s.x0) * s.f >= 0 && (front - pr.x) * s.f >= 0 && Math.abs(pr.z - s.z) <= 40) { s.hit.push("p" + pr.id); hitProp(S, pr); }
      for (const m of S.props) if (m.kind === "mirror" && m.hp > 0 && !s.hit.includes("m" + m.id) && (m.x - s.x0) * s.f >= -10 && (front - m.x) * s.f >= 0 && Math.abs(m.z - s.z) <= 52) { s.hit.push("m" + m.id); hitMirror(S, m); hitMirror(S, m); }   // 땅 파동은 거울 받침을 흔들어 2칸
    }
    if (s.k === "dome") {
      for (const e of S.en) { if (e.dead || e.boss || e.st === "under") continue; const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz); if (d < 90 && d > .1) { e.x = p.x + dx / d * 90; e.z = clamp(p.z + dz / d * 90, Z0, Z1); } }
      if (S.boss && !S.boss.dead) { const b = S.boss, dx = b.x - p.x, d = Math.abs(dx); if (d < 90 + 20) p.x = b.x - sgn(dx) * (110); clampP(S, p); }
    }
    if (s.k === "feather") {
      s.tick -= DT;
      if (s.tick <= 0 && s.n < 5) { s.tick += .1; s.n++;
        for (const e of S.en) { if (e.dead || e.st === "under") continue; const d = (e.x - s.x0) * s.f; if (d >= -10 && d <= 400 && Math.abs(e.z - s.z) <= 30) { dmgEnemy(S, e, 5, { kind: "magic", elem: "wind", x: s.x0 }); if (!e.boss && !e.dead) { e.x += s.f * 24; if (S.lock) e.x = clamp(e.x, S.lock.x0 + 10, S.lock.x1 - 10); } } }
        for (const m of S.props) if (m.kind === "mirror" && m.hp > 0 && (m.x - s.x0) * s.f >= -10 && (m.x - s.x0) * s.f <= 400 && Math.abs(m.z - s.z) <= 34 && s.n === 1) hitMirror(S, m);
        for (const pr of S.props) if ((pr.kind === "jar" || pr.kind === "chest") && pr.hp > 0 && s.n === 1 && (pr.x - s.x0) * s.f >= 0 && (pr.x - s.x0) * s.f <= 400 && Math.abs(pr.z - s.z) <= 30) hitProp(S, pr);
      }
    }
    if (s.k === "hawk") {
      s.fx = s.x; s.fy = s.y; s.fz = s.z; s.next -= DT;
      if (s.dive > 0) {
        const e = s.tgt; s.dive -= DT;
        if (e && !e.dead) { const k = 1 - s.dive / .3; s.x += (e.x - s.x) * Math.min(1, k * .5 + .2); s.z += (e.z - s.z) * Math.min(1, k * .5 + .2); s.y += (e.y + 30 - s.y) * Math.min(1, k * .5 + .2); }
        if (s.dive <= 0) { if (e && !e.dead && e.st !== "under") { dmgEnemy(S, e, 8, { kind: "magic", elem: "wind", stun: .4, x: s.x }); ev(S, "hawkhit", { x: e.x, y: e.y + 30, z: e.z }); } s.tgt = null; }
      } else {
        const hx = p.x - p.face * 30, hz = p.z, hy = 110; s.x += (hx - s.x) * .06; s.z += (hz - s.z) * .06; s.y += (hy - s.y) * .06;
        if (s.next <= 0 && s.t < s.life - .3) {
          let best = null, bd = 1e9;
          for (const e of S.en) { if (e.dead || e.st === "under" || Math.abs(e.x - S.camX) > HALF_W) continue; const d = Math.hypot(e.x - s.x, e.z - s.z) - (ENEMY[e.type].fly ? 400 : 0); if (d < bd) { bd = d; best = e; } }
          if (best) { s.tgt = best; s.dive = .3; s.next = 1.2; } else s.next = .2;
        }
      }
    }
    if (s.k === "meteor") {
      for (const d of s.drops) if (!d.done && S.t >= d.at) { d.done = true;
        for (const e of S.en) { if (e.dead || e.st === "under") continue; if (Math.hypot(e.x - d.x, e.z - d.z) <= 40 + (ENEMY[e.type].r || 16) * .5) dmgEnemy(S, e, 18, { kind: "magic", elem: "fire", x: d.x }); }
        for (const m of S.props) if (m.kind === "mirror" && m.hp > 0 && Math.hypot(m.x - d.x, m.z - d.z) < 50) hitMirror(S, m);
        for (const pr of S.props) if ((pr.kind === "jar" || pr.kind === "chest") && pr.hp > 0 && Math.hypot(pr.x - d.x, pr.z - d.z) < 44) hitProp(S, pr);
        addFire(S, d.x, d.z, 40, 1.5, 4);
        ev(S, "boom", { x: d.x, z: d.z, elem: "fire", r: 40, meteor: 1 }); if (s.shakes === undefined) s.shakes = 0; if (s.shakes < 2) { s.shakes++; S.shake = Math.max(S.shake, .15); } }
    }
    if (s.k === "roots") { /* 시간만 */ }
    if (s.t >= s.life) S.sp.splice(i, 1);
  }
  for (const e of S.en) { if (e.root > 0) e.root -= DT; }
}
function hitMirror(S, m) {
  if (m.hp <= 0) return; m.hp--; m.hitT = S.t; ev(S, "mirror", { x: m.x, z: m.z, broke: m.hp <= 0 });
  if (m.hp <= 0 && S.boss && !S.boss.dead) { bossSet(S, S.boss, "stagger", 1.5); ev(S, "bossstun", {}); }
}

// ───────── 바닥 효과·지형 장치 ─────────
function updHaz(S) {
  const p = S.p;
  for (let i = S.hz.length - 1; i >= 0; i--) {
    const h = S.hz[i]; h.t += DT;
    if (h.kind === "fire") {
      h.tick -= DT;
      if (h.tick <= 0) { h.tick += .5;
        if (h.own === "p") { for (const e of S.en) if (!e.dead && e.st !== "under" && e.y < 30 && Math.hypot(e.x - h.x, e.z - h.z) <= h.r) dmgEnemy(S, e, h.dps * .5, { kind: "dot", elem: "fire", x: h.x }); }
        else if (Math.hypot(p.x - h.x, p.z - h.z) <= h.r && p.y < 20) hurtPlayer(S, h.dps * .5, { kind: "dot", x: h.x }); }
    }
    if (h.t >= h.life) S.hz.splice(i, 1);
  }
  // 잿불 숲 구역 2: 불타 쓰러지는 나무 (1초 예고 → 줄 전체를 가로질러 쓰러짐, 적도 맞음)
  if (S.phase === "area" && areaDef(S).device === "trees" && S.lock) {
    S.treeT -= DT;
    if (S.treeT <= 0) {
      S.treeT = 4.5 + S.rng() * 2.5;
      const near = S.en.filter(e => !e.dead && !ENEMY[e.type].fly);
      const rr = S.rng(), base = near.length && rr < .4 ? near[Math.floor(S.rng() * near.length)].x : rr < .8 ? p.x + (S.rng() - .5) * 40 : p.x + (S.rng() < .5 ? -1 : 1) * (60 + S.rng() * 140);
      const x = clamp(base, S.lock.x0 + 40, S.lock.x1 - 40), at = S.t + 1.0;
      const tl = { id: S.nid++, shape: "rect", x0: x - 22, x1: x + 22, z0: Z0 - 4, z1: Z1 + 4, t0: S.t, hitAt: at, until: at + .12, big: 1, col: "fire", src: "tree", done: false };
      S.tele.push(tl); S.fl.push({ k: "tree", id: tl.id, x, at, dir: S.rng() < .5 ? 1 : -1 }); ev(S, "treewarn", { x });
    }
  }
  for (let i = S.fl.length - 1; i >= 0; i--) {
    const f = S.fl[i];
    if (f.k === "tree" && !f.done && S.t >= f.at) {
      f.done = true; const tl = S.tele.find(t => t.id === f.id);
      if (tl) { if (teleHit(tl, p.x, p.z) && p.y < 40) hurtPlayer(S, 15, { knock: 1, big: 1, kind: "tree" });
        for (const e of S.en) if (!e.dead && e.st !== "under" && e.y < 40 && teleHit(tl, e.x, e.z)) dmgEnemy(S, e, 15, { kind: "dev", knock: 1, x: f.x }); }
      ev(S, "treefall", { x: f.x }); S.shake = Math.max(S.shake, .2);
    }
    if (f.done && S.t > f.at + 3) S.fl.splice(i, 1);
  }
}
function updProps(S) {
  const p = S.p;
  for (const r of S.props) {
    if (r.kind === "trap") {
      // 함정 (잠금 중이 아닐 때, 가까이 가면): 쉼 → 0.9초 바닥 원 예고 → 0.35초 솟구침(피해 6, 한 번) → 쉼 1.6초
      const near = !S.lock && Math.abs(r.x - p.x) < 420;
      if (r.ph === "idle") { r.next -= near ? DT : 0; if (r.next <= 0) { r.ph = "warn"; const at = S.t + .9; r.tl = addTele(S, { shape: "circle", x: r.x, z: r.z, r: r.r, hitAt: at, until: at + .35, col: S.stage ? "ice" : "fire", src: "trap" }); r.at = at; r.hitDone = false; ev(S, "trapwarn", { x: r.x, z: r.z }); } }
      else if (r.ph === "warn" && S.t >= r.at) { r.ph = "burst"; ev(S, "trap", { x: r.x, z: r.z, r: r.r, ice: !!S.stage }); if (!S.stage) igniteNear(S, r.x, r.z, r.r); }
      if (r.ph === "burst") {
        if (!r.hitDone && Math.hypot(p.x - r.x, (p.z - r.z) * 1.2) <= r.r && p.y < 40 && p.st !== "dead") { r.hitDone = true; hurtPlayer(S, 6, { x: r.x, kind: "trap" }); }
        if (S.t >= r.at + .35) { r.ph = "idle"; r.next = 1.6; r.tl = null; } }
      continue;
    }
    if (r.kind === "barrel") {
      // 좁은 길 통: 길에 들어서면 0.8초 예고(내 깊이 줄) → 앞쪽 화면 끝에서 굴러옴 · 깊이로 비키거나 뛰어넘거나 때려 부숨 · 한 번만
      const t = r.t;
      if (r.ph === "idle") { if (!S.lock && p.st !== "dead" && p.x >= t.x0 + 30 && p.x < t.x1 - 80) { r.ph = "warn"; r.z = clamp(p.z, t.z0 + 12, t.z1 - 12); r.x = Math.min(t.x1 + 40, S.camX + HALF_W - 10); r.at = S.t + BARREL.warn;
          addTele(S, { shape: "rect", x0: t.x0 - 40, x1: r.x, z0: r.z - BARREL.rz, z1: r.z + BARREL.rz, hitAt: r.at, until: r.at + .2, col: S.stage ? "ice" : "fire", src: "barrel" }); ev(S, "barrelwarn", { x: r.x, z: r.z }); } }
      else if (r.ph === "warn") { if (S.t >= r.at) { r.ph = "roll"; ev(S, "barrel", { x: r.x, z: r.z }); } }
      else if (r.ph === "roll") { r.x -= BARREL.spd * DT; r.rot -= BARREL.spd * DT / BARREL.r;
        if (!r.hit.includes(0) && p.st !== "dead" && Math.abs(p.x - r.x) < BARREL.r + 8 && Math.abs(p.z - r.z) < BARREL.rz && p.y < 26) { r.hit.push(0); hurtPlayer(S, BARREL.dmg, { knock: 1, x: r.x + 40, kind: "barrel" }); }
        for (const e of S.en) if (!e.dead && e.st !== "under" && e.y < 26 && !r.hit.includes(e.id) && Math.abs(e.x - r.x) < BARREL.r + 8 && Math.abs(e.z - r.z) < BARREL.rz) { r.hit.push(e.id); dmgEnemy(S, e, BARREL.dmg * 1.5, { kind: "dev", knock: 1, x: r.x + 40 }); }
        if (r.x < t.x0 - 120) { r.ph = "done"; r.hp = 0; S.stats.barrelDodge = (S.stats.barrelDodge || 0) + (r.hit.includes(0) ? 0 : 1); } }
      continue;
    }
    if (r.kind === "rail") {
      // 서리 광산 구역 2: 광석 수레 — 레일 깜빡임 1초 예고 후 깊이 방향으로 가로질러 달림
      const near = Math.abs(r.x - p.x) < HALF_W + 80 && (S.lock || Math.abs(r.x - p.x) < 260);
      if (!r.cart) { r.next -= near ? DT : 0; if (r.next <= 0) { const at = S.t + 1; r.cart = { at, z: Z1 + 40, dir: -1, tl: { id: S.nid++, shape: "rect", x0: r.x - 24, x1: r.x + 24, z0: Z0 - 4, z1: Z1 + 4, t0: S.t, hitAt: at, until: at + .5, big: 1, col: "ice", src: "cart" }, hit: [] }; S.tele.push(r.cart.tl); ev(S, "cartwarn", { x: r.x }); } }
      else { const c = r.cart;
        if (S.t >= c.at) { c.z += c.dir * 260 * DT;
          if (Math.abs(p.x - r.x) < 24 && Math.abs(p.z - c.z) < 22 && p.y < 30 && !c.hit.includes(0)) { c.hit.push(0); hurtPlayer(S, 14, { knock: 1, big: 1, kind: "cart" }); }
          for (const e of S.en) if (!e.dead && e.st !== "under" && e.y < 30 && !c.hit.includes(e.id) && Math.abs(e.x - r.x) < 24 && Math.abs(e.z - c.z) < 22) { c.hit.push(e.id); dmgEnemy(S, e, 14, { kind: "dev", knock: 1, x: r.x }); }
          if (c.z < Z0 - 40) { r.cart = null; r.next = 5 + S.rng() * 3; } }
      }
    }
  }
}
function updPickups(S) {
  const p = S.p;
  for (let i = S.pk.length - 1; i >= 0; i--) {
    const q = S.pk[i]; q.t += DT;
    if (q.y > 0 || q.vy > 0) { q.vy -= 700 * DT; q.y = Math.max(0, q.y + q.vy * DT); if (q.y === 0) q.vy = 0; }
    if (q.t < .3 || p.st === "dead") continue;
    const mag = q.kind === "coin" || q.kind === "silver" || q.kind === "gem";
    const dx = p.x - q.x, dz = p.z - q.z;
    if (mag && Math.abs(dx) < 70 && Math.abs(dz) < 40) { q.x += dx * .18; q.z += dz * .18; }
    if (Math.abs(dx) < 24 && Math.abs(dz) < HZ + 2 && p.y < 30) { if (takeItem(S, q)) S.pk.splice(i, 1); }
  }
}
function takeItem(S, q) {
  const p = S.p, D = ITEMS[q.kind];
  if (D.gold) { p.gold += D.gold; S.stats.gold += D.gold; if (S.stats.treasure) S.stats.treasure[q.kind]++; ev(S, "gold", { n: D.gold, kind: q.kind, x: q.x, z: q.z }); return true; }
  if (D.key) { p.keys++; ev(S, "pick", { kind: "key" }); return true; }
  if (D.heal) { if (p.hp >= p.maxHp && q.kind === "red") { if (p.pots >= 3) return false; p.pots++; ev(S, "pick", { kind: "red" }); return true; } p.hp = Math.min(p.maxHp, p.hp + D.heal); ev(S, "potion", { kind: q.kind, x: p.x, z: p.z }); return true; }
  if (D.mana && S.res === "charge") { const sp = S.H.spells.find(k => p.ch[k] < p.chMax[k]); if (!sp) return false; p.ch[sp]++; ev(S, "potion", { kind: q.kind, x: p.x, z: p.z }); return true; }   // 파란 물약 = 마법 1회
  if (D.mana) { p.mp = Math.min(p.maxMp, p.mp + D.mana); ev(S, "potion", { kind: q.kind, x: p.x, z: p.z }); return true; }
  if (D.scroll) { if (p.scrolls.length >= 2) { const sp = S.res === "charge" && S.H.spells.find(k => p.ch[k] < p.chMax[k]); if (!sp) return false; p.ch[sp]++; ev(S, "charge", { sp, scroll: 1 }); return true; } p.scrolls.push(D.scroll); ev(S, "pick", { kind: q.kind }); return true; }   // 두루마리 칸이 차 있으면 마법 1회로 충전
  if (D.throw) {
    if (p.item && p.item.kind === q.kind) p.item.n += q.n;
    else { if (p.item) { q.t = -1; const old = dropItem(S, p.item.kind, p.x - p.face * 30, p.z, p.item.n); old.t = -.6; } p.item = { kind: q.kind, n: q.n }; p.sel = 0; }
    ev(S, "pick", { kind: q.kind }); return true;
  }
  return true;
}

// ───────── 예고(텔레그래프) 모양 — 판정·봇·화면이 같이 쓴다 ─────────
function segDist(px, pz, ax, az, bx, bz) { const vx = bx - ax, vz = bz - az, L = vx * vx + vz * vz || 1; const u = clamp(((px - ax) * vx + (pz - az) * vz) / L, 0, 1); return Math.hypot(px - ax - u * vx, pz - az - u * vz); }
function teleHit(tl, x, z, pad) {
  pad = pad || 0;
  if (tl.shape === "circle") return (x - tl.x) ** 2 + (z - tl.z) ** 2 <= (tl.r + pad) ** 2;
  if (tl.shape === "rect") return x >= tl.x0 - pad && x <= tl.x1 + pad && z >= tl.z0 - pad && z <= tl.z1 + pad;
  if (tl.shape === "lane") { for (const l of tl.lanes) if (z >= LANES[l][0] - pad && z <= LANES[l][1] + pad) return true; return false; }
  if (tl.shape === "fan") { const vx = (x - tl.x) * tl.f, vz = z - tl.z, d = Math.hypot(vx, vz); if (d > tl.r + pad) return false; if (d < 20) return true; return Math.atan2(Math.abs(vz), vx) <= tl.a + pad / Math.max(d, 1); }
  if (tl.shape === "line") { for (let i = 0; i + 1 < tl.pts.length; i++) if (segDist(x, z, tl.pts[i][0], tl.pts[i][1], tl.pts[i + 1][0], tl.pts[i + 1][1]) <= tl.w + pad) return true; return false; }
  return false;
}
function canLob(S, e, p) { if (e.tut || e.minion || e.tok || e.lobCd > 0 || S.wi < 2 || !S.lock || S.boss || S.lobT > S.t || p.st === "down" || p.st === "dead") return false; const dx = Math.abs(e.x - p.x); return dx > 140 && dx < 320; }
function lobPot(S, e) { const T = LOB.fly, x0 = e.x + e.face * 10, y0 = 40, tl = e.lob.tl; shoot(S, { kind: "pot", x: x0, z: e.z, y: y0, vx: (e.lob.x - x0) / T, vz: (e.lob.z - e.z) / T, vy: (.5 * LOB.g * T * T - y0) / T, g: LOB.g, dmg: LOB.dmg, range: 9999, own: "lob", r: LOB.r, tx: e.lob.x, tz: e.lob.z }); ev(S, "lob", { x: x0, z: e.z }); }
function potBurst(S, q) { const p = S.p; if (Math.hypot(p.x - q.tx, (p.z - q.tz) * 1.2) < LOB.r + 8 && p.y < 30) hurtPlayer(S, q.dmg, { x: q.tx, kind: "fire" }); igniteNear(S, q.tx, q.tz, LOB.r); ev(S, "boom", { x: q.tx, z: q.tz, elem: "fire", r: LOB.r, pot: 1 }); }
function addTele(S, o) { const tl = Object.assign({ id: S.nid++, t0: S.t }, o); if (tl.until == null) tl.until = tl.hitAt + .1; S.tele.push(tl); return tl; }

// ───────── 적 ─────────
function tokensUsed(S) { let n = 0; for (const e of S.en) if (!e.dead && e.tok) n++; return n; }
function sepEnemies(S) {
  const L = S.en;
  for (let i = 0; i < L.length; i++) { const a = L[i]; if (a.dead || a.boss || a.st === "under" || ENEMY[a.type].fly) continue;
    for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (b.dead || b.boss || b.st === "under" || ENEMY[b.type].fly) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 < 30 * 30 && d2 > .01) { const d = Math.sqrt(d2), k = (30 - d) * .25; a.x -= dx / d * k; a.z -= dz / d * k; b.x += dx / d * k; b.z += dz / d * k; } } }
  for (const e of L) if (!e.dead) e.z = clamp(e.z, Z0, Z1);
}
function updEnemy(S, e) {
  const p = S.p, E = ENEMY[e.type];
  e.stT += DT; if (e.flash > 0) e.flash -= DT; if (e.inv > 0) e.inv -= DT; if (e.gcd > 0) e.gcd -= DT;
  if (e.hold) { if (e.st === "air") { e.vy -= 1150 * DT; e.y += e.vy * DT; if (e.y <= 0) { e.y = 0; setSt(e, "down"); } } if (e.stun > 0) e.stun -= DT; return; }   // 자체 검사용 고정 과녁
  if (e.boss || e.type === "wfake") { if (e.type === "kiln") bossKiln(S, e); else if (e.type === "witch") bossWitch(S, e); else updFake(S, e); return; }
  // 공통 상태
  if (e.st === "air") { e.vy -= 1150 * DT; e.y += e.vy * DT; e.x += (e.vx || 0) * DT; e.vx = (e.vx || 0) * .985; if (S.lock) e.x = clamp(e.x, S.lock.x0 + 10, S.lock.x1 - 10); if (e.y <= 0 && e.vy < 0) { if (!e.bounced && e.vy < -200) { e.bounced = true; e.y = .1; e.vy = Math.max(110, -e.vy * .38); e.vx *= .55; ev(S, "bounce", { x: e.x, z: e.z, id: e.id }); } else { e.y = 0; e.vy = 0; e.vx *= .4; setSt(e, "down"); e.lastDown = S.t; ev(S, "land", { x: e.x, z: e.z, e: 1 }); } } return; }   // 바운드: 세게 떨어지면 한 번 튀어 오름(그 사이 공중 추가타)
  if (e.st === "down") { e.x += e.vx * DT; e.vx *= .9; if (S.lock) e.x = clamp(e.x, S.lock.x0 + 10, S.lock.x1 - 10); if (e.stT > 1.0) { setSt(e, "getup"); e.inv = 1.0; } return; }   // 일어날 때 1초 무적(꼼수 1)
  if (e.st === "getup") { if (e.stT > .4) { setSt(e, "move"); if (E.fly) e.y = E.fly; e.cd = Math.max(e.cd, .6); } return; }
  if (e.stun > 0) { e.stun -= DT; if (e.stun <= 0 && e.st === "hurt") setSt(e, "move"); return; }
  if (e.st === "hurt") { if (e.stT > (e.hurtT || .32)) setSt(e, "move"); return; }
  if (e.root > 0) { e.tok = false; if (e.st !== "move") setSt(e, "move"); return; }
  if (e.st === "enter") { const tx = S.lock ? clamp(e.x, S.lock.x0 + 30, S.lock.x1 - 30) : e.x; e.x += sgn(tx - e.x) * Math.min(Math.abs(tx - e.x), Math.max(E.spd, 90) * 1.8 * DT); if (Math.abs(tx - e.x) < 2) { setSt(e, "move"); if (!e.tut) e.cd = Math.min(e.cd, .2 + S.rng() * .5); } return; }
  e.cd -= DT;
  // 꼼수 2: 화면 잠금 벽에 몰려 맞고 있으면 벽을 따라 줄을 바꿔 빠져나옴
  if (S.lock && e.escape <= 0 && (e.x < S.lock.x0 + 50 || e.x > S.lock.x1 - 50)) {
    const recent = e.hitLog.filter(t => S.t - t < 2).length;
    if (recent >= 3) { e.escape = .8; e.ez = e.z > p.z ? 1 : -1; if (e.z + e.ez * 60 > Z1 || e.z + e.ez * 60 < Z0) e.ez = -e.ez; e.tok = false; setSt(e, "move"); e.inv = Math.max(e.inv, .5); ev(S, "escape", { id: e.id }); }
  }
  if (e.escape > 0) { e.escape -= DT; e.z += e.ez * 150 * DT; e.x += (S.lock ? sgn((S.lock.x0 + S.lock.x1) / 2 - e.x) : 0) * 110 * DT; e.z = clamp(e.z, Z0, Z1); return; }
  const T = AI[e.type] || AI.goblin; T(S, e, E, p);
  if (S.lock && e.st !== "under") e.x = clamp(e.x, S.lock.x0 + 8, S.lock.x1 - 8);
}
function wantToken(S, e) { if (e.tok) return true; if (S.p.st === "dead") return false; if (tokensUsed(S) < S.tokens + (S.p.st === "down" || S.p.st === "getup" ? -1 : 0)) { e.tok = true; return true; } return false; }
function moveTo(e, tx, tz, spd) { const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz); if (d < 1) return true; const s = Math.min(d, spd * DT); e.x += dx / d * s; e.z += dz / d * s * .8; return d < 4; }
function hover(S, e, E, p) {
  // 차례가 아니면 둘레를 서성임(120~190 거리)
  const side = sgn(e.x - p.x) || 1;
  if (!e.hz || S.t > e.hzT) { e.hz = clamp(p.z + (S.rng() - .5) * 90, Z0, Z1); e.hd = 90 + S.rng() * 60; e.hzT = S.t + 1.5 + S.rng(); }
  moveTo(e, p.x + side * e.hd, e.hz, E.spd * .7);
  e.face = -side;
}
const AI = {
  goblin(S, e, E, p) {
    const spd = E.spd * (e.tut ? .55 : 1);
    if (e.lobCd == null) e.lobCd = 3 + e.id % 5; if (e.lobCd > 0) e.lobCd -= DT;
    if (e.lob) { if (e.st !== "wind") { S.tele = S.tele.filter(t => t !== e.lob.tl); e.lob = null; }
      else { e.face = sgn(e.lob.x - e.x) || e.face; if (e.stT >= LOB.wind) { lobPot(S, e); setSt(e, "rec"); e.lob = null; } return; } }
    if (e.st === "guard") { e.face = -(sgn(e.x - p.x) || 1); if (e.stT > .75) { setSt(e, "move"); e.cd = Math.min(e.cd, .15); } return; }
    // 2.3 막기: 내 칼질이 막 시작될 때 정면이면 가끔 막아 선다(3.5초에 한 번까지) → 띄우기·달리며 베기·뒤로 돌기로 뚫는다
    if (S.guardOn && !e.tut && !e.minion && !(e.gcd > 0) && e.st === "move" && p.st === "atk" && p.stT < DT * 1.5 && Math.abs(e.x - p.x) < 100 && Math.abs(e.z - p.z) <= HZ && sgn(e.x - p.x) === p.face && S.rng() < .3) { setSt(e, "guard"); e.face = -sgn(e.x - p.x); e.gcd = 3.5; ev(S, "guard", { id: e.id }); return; }
    if (e.st === "move") {
      if (canLob(S, e, p)) { e.lob = { x: p.x, z: p.z }; setSt(e, "wind"); e.lobCd = LOB.cd; S.lobT = S.t + LOB.gap; e.lob.tl = addTele(S, { shape: "circle", x: p.x, z: p.z, r: LOB.r, hitAt: S.t + LOB.wind + LOB.fly, minor: 1, src: e.id, col: "fire" }); ev(S, "lobwarn", { x: e.x, z: e.z }); return; }
      if (e.cd > 0 || !wantToken(S, e)) { hover(S, e, E, p); return; }
      const side = sgn(e.x - p.x) || 1; e.face = -side;
      moveTo(e, p.x + side * E.reach * .8, p.z, spd);
      if (Math.abs(e.x - p.x) < E.reach + 4 && Math.abs(e.z - p.z) < 12 && p.st !== "down") { setSt(e, "wind"); e.tl = addTele(S, { shape: "rect", x0: Math.min(e.x, e.x + e.face * E.reach), x1: Math.max(e.x, e.x + e.face * E.reach), z0: e.z - HZ, z1: e.z + HZ, hitAt: S.t + E.wind * (e.tut ? 1.5 : 1), minor: 1, src: e.id }); }
      if (e.stT > 6) { e.tok = false; e.cd = .5; }
    } else if (e.st === "wind") {
      if (e.stT >= E.wind * (e.tut ? 1.5 : 1)) { setSt(e, "rec"); swingAt(S, e, E.reach, E.dmg * (e.tut ? .6 : 1)); }
    } else if (e.st === "rec") { if (e.stT >= E.rec) { setSt(e, "move"); e.tok = false; e.cd = E.cd[0] + S.rng() * (E.cd[1] - E.cd[0]) + (e.tut ? 1.5 : 0); } }
    else setSt(e, "move");
  },
  hound(S, e, E, p) {
    if (e.st === "move") {
      if (e.cd > 0 || !wantToken(S, e)) { hover(S, e, E, p); return; }
      const side = sgn(e.x - p.x) || 1; e.face = -side;
      moveTo(e, p.x + side * 190, p.z, E.spd);
      if (Math.abs(Math.abs(e.x - p.x) - 190) < 50 && Math.abs(e.z - p.z) < 6) { setSt(e, "wind"); e.dz = e.z; e.tl = addTele(S, { shape: "rect", x0: e.face > 0 ? e.x : e.x - 320, x1: e.face > 0 ? e.x + 320 : e.x, z0: e.z - HZ, z1: e.z + HZ, hitAt: S.t + E.wind, until: S.t + E.wind + .62, minor: 1, src: e.id }); }
    } else if (e.st === "wind") { if (e.stT >= E.wind) { setSt(e, "dash"); e.dhit = false; } }
    else if (e.st === "dash") {
      e.x += e.face * 520 * DT;
      if (!e.dhit && Math.abs(p.x - e.x) < 26 && Math.abs(p.z - e.z) <= HZ && p.y < 24) { e.dhit = true; hurtPlayer(S, E.dmg, { x: e.x - e.face * 30, src: e, kind: "melee" }); }
      if (e.stT > .6 || (S.lock && (e.x < S.lock.x0 + 12 || e.x > S.lock.x1 - 12))) { setSt(e, "rec"); }
    } else if (e.st === "rec") { if (e.stT >= E.rec) { setSt(e, "move"); e.tok = false; e.cd = E.cd[0] + S.rng() * (E.cd[1] - E.cd[0]); } }
    else setSt(e, "move");
  },
  shroom(S, e, E, p) {
    e.healT = (e.healT == null ? E.healCd : e.healT) - DT;
    if (e.healT <= 0) { e.healT = 4; let best = null; for (const o of S.en) if (o !== e && !o.dead && !o.boss && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.z - e.z) < 120) { best = o; break; }
      if (best) { best.hp = Math.min(best.maxHp, best.hp + 6); ev(S, "eheal", { x: best.x, y: 40, z: best.z, from: e.id }); } }
    if (e.st === "move") {
      const side = sgn(e.x - p.x) || 1; e.face = -side;
      if (!e.hzT || S.t > e.hzT) { e.hz = clamp(p.z + (S.rng() - .5) * 60, Z0, Z1); e.hzT = S.t + 2; }
      moveTo(e, p.x + side * 250, e.hz, E.spd);
      if (e.cd <= 0 && Math.abs(e.x - p.x) < 330 && wantToken(S, e)) { setSt(e, "wind"); }
    } else if (e.st === "wind") {
      if (e.stT >= E.wind) { const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1; shoot(S, { kind: "spore", x: e.x + e.face * 14, z: e.z, y: 30, vx: dx / d * 115, vz: dz / d * 115, dmg: E.dmg, range: 420, own: "e", r: 12 }); setSt(e, "rec"); ev(S, "spore", {}); }
    } else if (e.st === "rec") { if (e.stT >= E.rec) { setSt(e, "move"); e.tok = false; e.cd = E.cd[0] + S.rng() * (E.cd[1] - E.cd[0]); } }
    else setSt(e, "move");
  },
  armor(S, e, E, p) {
    if (e.st === "move") {
      const side = sgn(e.x - p.x) || 1;
      if (e.turnT == null) e.turnT = 0;
      if (-side !== e.face) { e.turnT += DT; if (e.turnT > .5) { e.face = -side; e.turnT = 0; e.cd = Math.max(e.cd, .6); } } else e.turnT = 0;   // 몸 돌리기가 느림 → 뒤로 돌아가 칠 틈
      if (e.cd > 0 || !wantToken(S, e)) { hover(S, e, E, p); e.face = e.face; return; }
      moveTo(e, p.x + side * E.reach * .75, p.z, E.spd);
      if (e.face === -side && Math.abs(e.x - p.x) < E.reach && Math.abs(e.z - p.z) < 8 && p.st !== "down") { setSt(e, "wind"); e.tl = addTele(S, { shape: "rect", x0: Math.min(e.x, e.x + e.face * E.reach), x1: Math.max(e.x, e.x + e.face * E.reach), z0: e.z - HZ, z1: e.z + HZ, hitAt: S.t + E.wind, minor: 1, src: e.id }); }
    } else if (e.st === "wind") { if (e.stT >= E.wind) { setSt(e, "rec"); swingAt(S, e, E.reach, E.dmg); } }
    else if (e.st === "rec") { if (e.stT >= E.rec) { setSt(e, "move"); e.tok = false; e.cd = E.cd[0] + S.rng() * (E.cd[1] - E.cd[0]); } }
    else setSt(e, "move");
  },
  bat(S, e, E, p) {
    if (e.st === "move") {
      if (e.y < E.fly) e.y = Math.min(E.fly, e.y + 80 * DT);
      if (e.cd > 0 || !wantToken(S, e)) { const side = sgn(e.x - p.x) || 1; if (!e.hzT || S.t > e.hzT) { e.hz = clamp(p.z + (S.rng() - .5) * 80, Z0, Z1); e.hzT = S.t + 1.2; } moveTo(e, p.x + side * 110, e.hz, E.spd * .6); e.face = -side; return; }
      setSt(e, "wind"); e.tx = p.x; e.tz = p.z;
      e.tl = addTele(S, { shape: "circle", x: e.tx, z: e.tz, r: 22, hitAt: S.t + E.wind + .25, minor: 1, src: e.id, col: "ice" });
    } else if (e.st === "wind") { e.face = sgn(e.tx - e.x) || e.face; if (e.stT >= E.wind) { setSt(e, "dive"); e.sx = e.x; e.sz = e.z; e.dhit = false; } }
    else if (e.st === "dive") {
      const k = Math.min(1, e.stT / .25); e.x = e.sx + (e.tx - e.sx) * k; e.z = e.sz + (e.tz - e.sz) * k; e.y = E.fly * (1 - k) + 6 * k;
      if (k >= 1) { if (!e.dhit && Math.hypot(p.x - e.tx, p.z - e.tz) < 24 && p.y < 26) hurtPlayer(S, E.dmg, { x: e.x - e.face * 10, src: e, kind: "melee" }); e.dhit = true; setSt(e, "rec"); }
    } else if (e.st === "rec") { e.y = 6; if (e.stT >= E.rec) { setSt(e, "move"); e.tok = false; e.cd = E.cd[0] + S.rng() * (E.cd[1] - E.cd[0]); } }
    else setSt(e, "move");
  },
  mole(S, e, E, p) {
    if (e.st === "move" || e.st === "enter") { setSt(e, "under"); }
    if (e.st === "under") {
      e.inv = 0;
      if (e.cd > 0 || !wantToken(S, e)) { const side = sgn(e.x - p.x) || 1; moveTo(e, p.x + side * 150, clamp(p.z + 40 * Math.sin(S.t + e.id), Z0, Z1), E.spd * .7); return; }
      moveTo(e, p.x, p.z, E.spd);
      if (Math.hypot(e.x - p.x, e.z - p.z) < 20) { setSt(e, "rumble"); e.tl = addTele(S, { shape: "circle", x: e.x, z: e.z, r: 26, hitAt: S.t + E.wind, minor: 1, src: e.id, col: "earth" }); }
    } else if (e.st === "rumble") { if (e.stT >= E.wind) { setSt(e, "pop"); if (Math.hypot(p.x - e.x, p.z - e.z) < 26 + 8 && p.y < 26) hurtPlayer(S, E.dmg, { x: e.x, src: e, kind: "melee", knock: 0 }); ev(S, "pop", { x: e.x, z: e.z }); } }
    else if (e.st === "pop") { if (e.stT >= E.stun) { setSt(e, "dig"); } }    // 나오면 2초 빈틈
    else if (e.st === "dig") { if (e.stT >= .5) { setSt(e, "under"); e.tok = false; e.cd = E.cd[0] + S.rng() * (E.cd[1] - E.cd[0]); } }
    else setSt(e, "under");
  },
};
function swingAt(S, e, reach, dmg) {
  const p = S.p, dx = (p.x - e.x) * e.face;
  if (dx > -10 && dx < reach + 8 && Math.abs(p.z - e.z) <= HZ && p.y < 26) hurtPlayer(S, dmg, { x: e.x, src: e, kind: "melee" });
}

// ───────── 보스 1: 숯가마 도깨비 ─────────
function bossSet(S, b, st, t) { b.st = st; b.stT = 0; b.stDur = t || 0; if (st === "stagger" || st === "sit") { b.tl = null; S.tele = S.tele.filter(tl => tl.boss !== b.id || tl.keep); } }
function bossKiln(S, b) {
  const p = S.p, A = S.lock; if (b.dead) return;
  if (b.shock > 0) b.shock -= DT;
  b.summonCd -= DT; if (b.upCd > 0) b.upCd -= DT;
  if (b.root > 0 && (b.st === "walk")) { return; }
  if (b.ph === 1 && b.hp <= b.maxHp * .5 && b.st !== "sit") { b.ph = 2; bossSet(S, b, "roar"); ev(S, "phase", { n: 2 }); S.shake = Math.max(S.shake, .3); return; }
  const near = Math.abs(p.x - b.x) < 150 && Math.abs(p.z - b.z) < 50;
  switch (b.st) {
    case "intro": if (b.stT > 1.2) bossSet(S, b, "walk"); return;
    case "roar": if (b.stT > 1.0) { b.cd = .4; bossSet(S, b, "walk"); } return;
    case "sit": if (b.stT > 2) { bossSet(S, b, "walk"); b.cd = .6; } return;
    case "stagger": if (b.stT > (b.stDur || 1)) bossSet(S, b, "walk"); return;
    case "breathe": if (b.stT > 1.2) bossSet(S, b, "walk"); return;
    case "walk": {
      b.cd -= DT;
      const side = sgn(p.x - b.x); if (side !== b.face) { b.turn = (b.turn || 0) + DT; if (b.turn > .7) { b.face = side; b.turn = 0; } } else b.turn = 0;   // 늦게 돌아섬 → 뒤로 돌 틈
      // 2.4 올려치기(대공): 정면 점프 공격이 쌓이면(1단계 2번·2단계 1번, 4초 안) 방망이를 위로 쳐 올리며 불기둥 — 공중에 있어도 맞음
      if ((b.upCd || 0) <= 0 && (b.airHit || 0) >= (b.ph === 1 ? 2 : 1) && S.t - (b.airHitT ?? -9) < 4 && b.face === side && Math.abs(p.x - b.x) < 170) {
        b.airHit = 0; b.upCd = 2.5; bossSet(S, b, "upW"); b.tl = addTele(S, { shape: "fan", x: b.x, z: b.z, f: b.face, r: 140, a: .75, hitAt: S.t + .42, boss: b.id, col: "fire", big: 0 }); S.log.push({ atk: "upper", tele: S.t, hit: S.t + .42 }); return; }
      if (!near) moveTo(b, p.x - b.face * 80, p.z, ENEMY.kiln.spd);
      if (b.cd <= 0) {
        const minions = S.en.filter(e => e.minion && !e.dead).length;
        const r = S.rng();
        if (near && b.face === side && r < (b.ph === 1 ? .42 : .55)) { bossSet(S, b, "slamW"); b.tl = addTele(S, { shape: "fan", x: b.x, z: b.z, f: b.face, r: 125, a: .6, hitAt: S.t + .8, boss: b.id, col: "fire", big: 0 }); S.log.push({ atk: "slam", tele: S.t, hit: S.t + .8 }); }
        else if (b.summonCd <= 0 && minions < 2 && r < .75) { bossSet(S, b, "summon"); b.summonCd = 16; }
        else if (b.ph === 2 && r < .88) { bossSet(S, b, "throwW"); const len = 380, tz = p.z; b.tz = tz; b.tl = addTele(S, { shape: "rect", x0: b.face > 0 ? b.x : b.x - len, x1: b.face > 0 ? b.x + len : b.x, z0: tz - 16, z1: tz + 16, hitAt: S.t + .75, until: S.t + .75 + 1.6, boss: b.id, col: "fire", dotted: 1 }); S.log.push({ atk: "throw", tele: S.t, hit: S.t + .75 }); }
        else if (b.ph === 2) { bossSet(S, b, "seq"); b.seqN = 0; b.safe = laneOf(p.z); }
        else { bossSet(S, b, "pump"); }
      }
      return;
    }
    case "slamW": if (b.stT >= .8) { if (b.tl && teleHit(b.tl, p.x, p.z) && p.y < 30) hurtPlayer(S, 14, { x: b.x, src: b, knock: 1, kind: "melee" }); ev(S, "slam", { x: b.x + b.face * 70, z: b.z }); S.shake = Math.max(S.shake, .2); bossSet(S, b, "slamR"); } return;
    case "upW": if (b.stT >= .42) { if (b.tl && teleHit(b.tl, p.x, p.z) && p.y < 170) hurtPlayer(S, 13, { x: b.x, src: b, knock: 1, kind: "melee", anti: 1 }); ev(S, "upper", { x: b.x + b.face * 70, z: b.z }); S.shake = Math.max(S.shake, .18); b.tl = null; bossSet(S, b, "upR"); } return;
    case "upR": if (b.stT >= .55) { bossSet(S, b, "walk"); b.cd = Math.max(b.cd, .7); } return;
    case "slamR": if (b.stT >= .9) { bossSet(S, b, "walk"); b.cd = 1.6 + S.rng() * .8; } return;
    case "summon": if (b.stT >= .6) { for (const s of [-1, 1]) { const e = mkEnemy(S, "goblin", s > 0 ? A.x1 + 30 : A.x0 - 30, Z0 + 20 + S.rng() * 80, s, { minion: true }); e.cd = 1.5; } ev(S, "summon", {}); bossSet(S, b, "walk"); b.cd = 1.2; } return;
    case "pump": {   // 풀무질 → 가마 하나가 한 줄 전체에 불길
      if (b.stT >= .3 && !b.tl) { const ln = laneOf(p.z); b.tl = addTele(S, { shape: "lane", lanes: [ln], x0: A.x0, x1: A.x1, hitAt: S.t + .9, until: S.t + .9 + .8, boss: b.id, col: "fire", big: 1 }); S.log.push({ atk: "flame", tele: S.t, hit: S.t + .9 }); b.fireHit = false; kilnFire(S, [ln], S.t + .9); }
      if (b.tl && S.t >= b.tl.hitAt && S.t <= b.tl.until && !b.fireHit && teleHit(b.tl, p.x, p.z) && p.y < 40) { b.fireHit = true; hurtPlayer(S, 14, { big: 1, kind: "fire", unblockable: 0, x: p.x + p.face }); }
      if (b.tl && S.t > b.tl.until) { b.tl = null; bossSet(S, b, "breathe"); b.cd = .8; }
      return;
    }
    case "seq": {   // 2단계: 가마 3개가 차례로 — 안전한 줄이 하나씩 옮겨 감
      if (!b.tl) { if (b.seqN >= 3) { bossSet(S, b, "breathe"); b.cd = .8; return; }
        const prev = b.safe; let nx = (prev + (S.rng() < .5 ? 1 : 2)) % 3; b.safe = nx;
        const lanes = [0, 1, 2].filter(l => l !== nx), t0 = S.t;
        b.tl = addTele(S, { shape: "lane", lanes, x0: A.x0, x1: A.x1, hitAt: t0 + .95, until: t0 + .95 + .65, boss: b.id, col: "fire", big: 1, safe: nx }); S.log.push({ atk: "seq", tele: t0, hit: t0 + .95 }); b.fireHit = false; kilnFire(S, lanes, t0 + .95); }
      if (S.t >= b.tl.hitAt && S.t <= b.tl.until && !b.fireHit && teleHit(b.tl, p.x, p.z) && p.y < 40) { b.fireHit = true; hurtPlayer(S, 12, { big: 1, kind: "fire", x: p.x + p.face }); }
      if (S.t > b.tl.until) { b.tl = null; b.seqN++; }
      return;
    }
    case "throwW": if (b.stT >= .75) { shoot(S, { kind: "club", x: b.x + b.face * 30, z: b.tz, y: 40, vx: b.face * 520, own: "e", dmg: 12, range: 380, sx: b.x, out: true, hit1: false, hit2: false, boss: b }); bossSet(S, b, "throwF"); ev(S, "club", {}); } return;
    case "throwF": if (!S.pr.some(q => q.kind === "club")) { bossSet(S, b, "walk"); b.cd = .9; } else if (b.stT > 3) { S.pr = S.pr.filter(q => q.kind !== "club"); bossSet(S, b, "walk"); } return;
  }
}
function kilnFire(S, lanes, at) { for (const k of S.props) if (k.kind === "kiln" && lanes.includes(k.lane)) { k.fire = at; } ev(S, "pump", { lanes, at }); }
function updClub(S, q) {
  const p = S.p;
  q.x += q.vx * DT; q.dist += Math.abs(q.vx) * DT;
  if (q.out && q.dist >= q.range) { q.out = false; q.vx = -q.vx; q.dist = 0; }
  if (!q.out && q.dist >= q.range - 30) q.done = true;
  const k = q.out ? "hit1" : "hit2";
  if (!q[k] && Math.abs(p.x - q.x) < 26 && Math.abs(p.z - q.z) <= HZ && p.y < 50) { q[k] = true; hurtPlayer(S, q.dmg, { x: q.x - q.vx * .05, src: q.boss, kind: "proj" }); }
}

// ───────── 보스 2: 수정 거울 마녀 ─────────
function mirrorsAlive(S) { return S.props.filter(m => m.kind === "mirror" && m.hp > 0); }
function bossWitch(S, b) {
  const p = S.p, A = S.lock; if (b.dead) return;
  if (b.shock > 0) { b.shock -= DT; }
  if (b.ph === 1 && b.hp <= b.maxHp * .5) { b.ph = 2; bossSet(S, b, "split"); ev(S, "phase", { n: 2 }); return; }
  b.blinkCd = (b.blinkCd || 0) - DT;
  switch (b.st) {
    case "intro": if (b.stT > 1.2) { bossSet(S, b, "float"); b.cd = 1.2; } return;
    case "stagger": if (b.stT > (b.stDur || 1.5)) { bossSet(S, b, "float"); b.cd = .6; } return;
    case "vanish": if (b.stT > .45) { b.x = b.nx; b.z = b.nz; bossSet(S, b, "float"); b.cd = Math.max(b.cd, .5); ev(S, "appear", { x: b.x, z: b.z }); } return;
    case "split": if (b.stT > 1.0) { makeFakes(S, b); bossSet(S, b, "float"); b.cd = .8; } return;
    case "float": {
      b.cd -= DT; if (b.root > 0) return;
      const side = sgn(b.x - p.x) || 1; b.face = -side;
      const dist = Math.abs(b.x - p.x);
      // 가까이 붙으면 순간이동으로 빠짐(대기 있음)
      if (dist < 70 && Math.abs(b.z - p.z) < 30) { b.close = (b.close || 0) + DT; } else b.close = 0;
      if (b.close > 1.6 && b.blinkCd <= 0) { b.blinkCd = 5; b.close = 0; b.nx = clamp(p.x + (p.x < (A.x0 + A.x1) / 2 ? 1 : -1) * (220 + S.rng() * 80), A.x0 + 60, A.x1 - 60); b.nz = Z0 + 20 + S.rng() * 80; bossSet(S, b, "vanish"); ev(S, "vanish", { x: b.x, z: b.z }); return; }
      if (dist < 200) moveTo(b, b.x + side * 40, b.z + (p.z > b.z ? -10 : 10), ENEMY.witch.spd * .4);
      else if (dist > 300) moveTo(b, p.x + side * 260, clamp(p.z + 20, Z0, Z1), ENEMY.witch.spd);
      b.x = clamp(b.x, A.x0 + 40, A.x1 - 40);
      if (b.ph === 2 && !S.en.some(e => e.type === "wfake" && !e.dead) && (b.refake = (b.refake || 9) - DT) <= 0) { b.refake = 9; bossSet(S, b, "split"); return; }
      if (b.cd <= 0) {
        const r = S.rng();
        if (r < .5) witchBeam(S, b);
        else if (r < .8) { bossSet(S, b, "iceW"); const n = 3, list = []; for (let i = 0; i < n; i++) { const x = clamp(p.x + (i === 0 ? 0 : (S.rng() - .5) * 120), A.x0 + 20, A.x1 - 20), z = clamp(p.z + (i === 0 ? 0 : (S.rng() - .5) * 70), Z0, Z1), at = S.t + .8 + i * .15;
            list.push(addTele(S, { shape: "circle", x, z, r: 26, hitAt: at, until: at + .08, boss: b.id, col: "ice", icicle: 1 })); S.log.push({ atk: "icicle", tele: S.t, hit: at }); } b.ice = list; }
        else { bossSet(S, b, "floorW"); const x = p.x, z = p.z; S.hz.push({ id: S.nid++, kind: "icepatch", x, z, r: 80, life: 5.6, t: 0 }); b.cd = 1; }
      }
      return;
    }
    case "beamW": if (S.t >= b.tl.hitAt) { bossSet(S, b, "beamF"); b.beamHit = false; ev(S, "beam", { pts: b.tl.pts }); } return;
    case "beamF": {
      if (!b.beamHit && teleHit(b.tl, p.x, p.z) && p.y < 70) { b.beamHit = true; hurtPlayer(S, 18, { big: 1, kind: "beam", x: b.tl.pts[b.tl.pts.length - 2][0] }); }
      for (let i = S.pr.length - 1; i >= 0; i--) { const q = S.pr[i]; if (q.own === "p" && teleHit(b.tl, q.x, q.z)) { S.pr.splice(i, 1); ev(S, "ting", { x: q.x, y: q.y, z: q.z }); } }   // 빔이 던진 무기를 쳐 냄(꼼수 4)
      if (S.t > b.tl.until) { bossSet(S, b, "float"); b.cd = 1.0 + S.rng() * .5; } return;
    }
    case "iceW": {
      for (const tl of b.ice) if (!tl.done && S.t >= tl.hitAt) { tl.done = true; if (teleHit(tl, p.x, p.z) && p.y < 40) hurtPlayer(S, 12, { kind: "icicle", x: tl.x + .1 }); ev(S, "icicle", { x: tl.x, z: tl.z }); }
      if (b.ice.every(tl => tl.done)) { bossSet(S, b, "float"); b.cd = .9 + S.rng() * .4; } return;
    }
    case "floorW": if (b.stT > .6) { bossSet(S, b, "float"); b.cd = Math.max(b.cd, .9); } return;
  }
}
function witchBeam(S, b) {
  const p = S.p, A = S.lock, ms = mirrorsAlive(S), pts = [[b.x, b.z]];
  const want = b.ph === 2 ? 2 : 1;
  const used = [];
  for (let k = 0; k < want && ms.length > used.length; k++) {
    const cand = ms.filter(m => !used.includes(m)), from = pts[pts.length - 1];
    cand.sort((a, c) => Math.hypot(a.x - from[0], a.z - from[1]) - Math.hypot(c.x - from[0], c.z - from[1]));
    const m = cand[Math.floor(S.rng() * Math.min(2, cand.length))]; used.push(m); pts.push([m.x, m.z]);
  }
  const from = pts[pts.length - 1], dx = p.x - from[0], dz = p.z - from[1], d = Math.hypot(dx, dz) || 1;
  const L = used.length ? 900 : 260;
  pts.push([from[0] + dx / d * L, from[1] + dz / d * L]);
  b.tl = addTele(S, { shape: "line", pts, w: 16, hitAt: S.t + .9, until: S.t + .9 + .35, boss: b.id, col: "ice", big: 1, mirrors: used.length });
  S.log.push({ atk: "beam", tele: S.t, hit: S.t + .9 });
  bossSet(S, b, "beamW"); b.tl = S.tele[S.tele.length - 1];
}
function makeFakes(S, b) {
  const A = S.lock;
  for (const e of S.en) if (e.type === "wfake" && !e.dead) kill(S, e, true);
  const spots = [A.x0 + 140, (A.x0 + A.x1) / 2, A.x1 - 140].sort(() => S.rng() - .5);
  b.x = spots[0]; b.z = 40 + S.rng() * 50;
  for (let i = 1; i < 3; i++) { const f = mkEnemy(S, "wfake", spots[i], 30 + S.rng() * 70, 0); f.y = 14; f.st = "float"; f.real = false; f.face = -1; f.boss = false; f.fake = true; }
  ev(S, "split", {});
}
function updFake(S, e) {
  const p = S.p; e.face = sgn(p.x - e.x) || 1; e.t2 = (e.t2 || 0) + DT;
  e.z = clamp(e.z + Math.sin(e.t2 * 1.3 + e.id) * 20 * DT, Z0, Z1);
  if (S.boss && S.boss.dead) kill(S, e, true);
}
function shatterFake(S, e) {
  const p = S.p; kill(S, e, true); ev(S, "shatter", { x: e.x, y: 40, z: e.z });
  if (Math.hypot(p.x - e.x, p.z - e.z) < 95) hurtPlayer(S, 8, { kind: "shard", x: e.x });   // 가짜를 때리면 얼음 파편 반격
}

// ───────── 봇 (같은 입력 구조로 판을 친다) ─────────
// kind: mash(앞으로 걸으며 ⚔만) · normal(예고 보고 피함·마법1·물약) · good(+뒤잡기·특기·아이템·약점)
function botMem(kind, seed) { return { kind, rng: rngOf(seed * 31 + 7), tick: 0, seen: {}, miss: {}, atkT: 0, ring: 0 }; }
const BOT_SK = { mash: { react: 9, miss: 1 }, normal: { react: .3, miss: .22 }, good: { react: .12, miss: .05 } };
// 봇 3종은 v2.2 까지의 조작(버튼만)으로 친다 — 숨은 커맨드(비상기·뒤 입력)는 쓰지 않음(nocmd). 난이도 곡선 = '연타만으로 이기는' 기준선
function botInput(S, M, kind) { const inp = botInput0(S, M, kind); inp.nocmd = 1; return inp; }
// 한 기술만 반복하는 꼼수 봇 (자체 검사 [V]): crush 비상기 · launch 띄우기 · dash 달리며 베기 · slide 슬라이딩
function botSpam(S, M, tech) {
  const inp = botInput0(S, M, "mash"), p = S.p; inp.atk = 0; inp.jump = 0; inp.nocmd = 0;
  if (S.phase === "camp" || S.over) return inp;
  let tgt = null, bd = 1e9; for (const e of S.en) { if (e.dead || e.st === "under" || e.type === "wfake") continue; const d = Math.abs(e.x - p.x) + Math.abs(e.z - p.z) * 1.5; if (d < bd) { bd = d; tgt = e; } }
  if (!tgt) return inp;
  const dx = tgt.x - p.x, adx = Math.abs(dx), dz = tgt.z - p.z, t = M.tick;
  if (tech === "crush") { if (adx < CRUSH.r - 10 && Math.abs(dz) < CRUSH.rz - 6) { inp.mx = 0; inp.mz = 0; if (t % 8 === 0) { inp.atk = 1; inp.jump = 1; } } }
  else if (tech === "launch") { if (adx < 70 && Math.abs(dz) < 10) { inp.mx = 0; inp.mz = 1; inp.atk = t % 2; } }
  else if (tech === "jump" || tech === "dive") {   // 2.4 점프 공격만 / 내려찍기만 — 다가가서 제자리 점프, 공중에서 ⚔ (내려찍기는 ↓ + ⚔)
    inp.nocmd = 1; inp.mz = Math.abs(dz) > 6 ? sgn(dz) : 0; inp.mx = adx > 60 ? sgn(dx) : adx < 24 ? -sgn(dx) * .3 : 0;
    if (Math.abs(dz) < 10 && adx < 75) { inp.mx = sgn(dx) !== p.face ? sgn(dx) * .2 : 0; if (p.y === 0) inp.jump = t % 2; else { inp.atk = tech === "dive" ? t % 2 : 1; if (tech === "dive") inp.mz = -1; } } }
  else if (tech === "dash" || tech === "slide") { if (Math.abs(dz) < 10 && adx > 30 && adx < 200) { inp.mx = sgn(dx); inp.mz = 0; inp.run = 1; if (adx < 90 && !(p.dashCd > 0) && p.runT > .15) { inp.atk = t % 2; if (tech === "slide") inp.mz = -1; } } else if (adx <= 30) { inp.mx = -sgn(dx); inp.run = 1; } }
  return inp;
}
function simRunFn(hero, stage, seed, fn, maxT) { const S = newRun({ hero, stage, seed, lvl: stage === 1 ? 2 : 1 }), cap = (maxT || 900) / DT; let n = 0; while (!S.over && n < cap) { if (S.phase === "camp") campPick(S, 0); stepRun(S, fn(S)); n++; } return S; }
function botInput0(S, M, kind) {
  kind = kind || M.kind; const K = BOT_SK[kind], p = S.p, inp = { mx: 0, mz: 0, run: 0, atk: 0, jump: 0, mag: 0, mag2: 0, sp: 0, item: 0, cyc: 0 };
  M.tick++;
  if (S.phase === "camp") { campPick(S, kind === "good" ? Math.max(0, S.campChoices.indexOf("vamp") >= 0 ? S.campChoices.indexOf("vamp") : 0) : 0); return inp; }
  if (p.st === "dead" || S.over) return inp;
  const alive = S.en.filter(e => !e.dead && e.st !== "under" && e.type !== "wfake" || (e.type === "wfake" && !e.dead && kind === "mash"));
  // 1) 위험 피하기 (mash 는 안 함)
  if (kind !== "mash") {
    const dang = [];
    for (const tl of S.tele) {
      if (tl.own === "p") continue;
      if (M.miss[tl.id] == null) M.miss[tl.id] = M.rng() < K.miss * (tl.minor ? 1 : tl.boss ? .9 : 1);
      if (M.miss[tl.id]) continue;
      if (S.t - tl.t0 < K.react) continue;
      if (S.t > tl.until) continue;
      dang.push(tl);
    }
    for (const q of S.pr) if (q.own === "e" && q.kind !== "club" && Math.abs(q.x - p.x) < 140 && M.rng() > K.miss * .5) dang.push({ shape: "rect", x0: Math.min(q.x, q.x + q.vx * .8) - 14, x1: Math.max(q.x, q.x + q.vx * .8) + 14, z0: Math.min(q.z, q.z + q.vz * .8) - 16, z1: Math.max(q.z, q.z + q.vz * .8) + 16, hitAt: S.t + .3 });
    const inD = (x, z) => dang.some(tl => teleHit(tl, x, z, 8));
    if (dang.length && inD(p.x, p.z)) {
      // 특기로 피하기(잘하는 봇)
      const soon = Math.min(...dang.filter(tl => teleHit(tl, p.x, p.z, 8)).map(tl => tl.hitAt - S.t));
      if (kind === "good" && soon < .25 && S.H.sp === "roll" && p.spCd <= 0) { const c = bestEscape(S, inD, M); inp.mx = c ? sgn(c[0] - p.x) : -p.face; inp.mz = c ? clamp((c[1] - p.z) / 30, -1, 1) : 0; inp.sp = 1; return inp; }
      if (kind === "good" && soon < .25 && S.H.sp === "blink" && p.spCd <= 0 && !inD(clamp(p.x + p.face * 130, S.lock ? S.lock.x0 + 14 : -1e9, S.lock ? S.lock.x1 - 14 : 1e9), p.z)) { inp.sp = 1; return inp; }
      const c = bestEscape(S, inD, M);
      if (c) { inp.mx = clamp((c[0] - p.x) / 20, -1, 1); inp.mz = clamp((c[1] - p.z) / 14, -1, 1); inp.run = 1; if (Math.abs(c[0] - p.x) > 4 || Math.abs(c[1] - p.z) > 4) return inp; }
      else if (soon < .3 && !dang.some(tl => tl.shape === "line" || tl.shape === "lane")) { inp.jump = 1; return inp; }
    }
    // 2) 물약 줍기
    if (p.hp < p.maxHp * .55) { const pot = S.pk.find(q => (q.kind === "red" || q.kind === "meat") && Math.abs(q.x - p.x) < 360 && (S.lock ? (q.x > S.lock.x0 + 16 && q.x < S.lock.x1 - 16) : q.x > S.camX - HALF_W + 30)); if (pot && !inD(pot.x, pot.z)) { inp.mx = clamp((pot.x - p.x) / 20, -1, 1); inp.mz = clamp((pot.z - p.z) / 12, -1, 1); return inp; } }
    if (S.res === "charge" ? S.H.spells.some(k => p.ch[k] < p.chMax[k]) : p.mp < p.maxMp * .5) { const pot = S.pk.find(q => q.kind === "blue" && Math.abs(q.x - p.x) < 300 && q.x > S.camX - HALF_W + 30); if (pot && !inD(pot.x, pot.z) && !S.lock) { inp.mx = clamp((pot.x - p.x) / 20, -1, 1); inp.mz = clamp((pot.z - p.z) / 12, -1, 1); return inp; } }
    if (kind === "good") { const it = S.pk.find(q => (ITEMS[q.kind].throw || ITEMS[q.kind].scroll) && Math.abs(q.x - p.x) < 260 && (S.lock ? (q.x > S.lock.x0 + 16 && q.x < S.lock.x1 - 16) : q.x > S.camX - HALF_W + 30) && (!p.item || p.item.kind === q.kind || ITEMS[q.kind].scroll) && !inD(q.x, q.z) && (!ITEMS[q.kind].scroll || p.scrolls.length < 2)); if (it) { inp.mx = clamp((it.x - p.x) / 20, -1, 1); inp.mz = clamp((it.z - p.z) / 12, -1, 1); return inp; } }
    // 3) 마법
    const SP = S.H.spells, near = alive.filter(e => Math.abs(e.x - p.x) < 260 && e.type !== "wfake");
    if (p.st === "idle" || p.st === "walk") {
      const boss = S.boss && !S.boss.dead ? S.boss : null;
      const want1 = canCast(S, SP[0]) && (S.res === "charge" ? (near.length >= 3 || (boss && Math.abs(boss.x - p.x) < 240 && (boss.st === "breathe" || boss.st === "sit" || boss.st === "stagger" || boss.st === "float" || M.tick % 90 === 0))) : (near.length >= 2 || (boss && Math.abs(boss.x - p.x) < 240) || (p.mp >= p.maxMp - 2 && near.length >= 1)));
      if (want1 && M.tick % 4 === 0) { if (dirOk(S, SP[0], near)) { faceTo(inp, p, near); inp.mag = 1; return inp; } }
      if (kind === "good" && (S.res === "charge" ? canCast(S, SP[1]) && (near.length >= 2 || boss) : SPELLS[SP[1]].mp <= p.mp - (SPELLS[SP[0]].mp * .5)) && near.length >= 1 && M.tick % 4 === 2) { inp.mag2 = 1; return inp; }
      // 두루마리·던지기 (잘하는 봇)
      if (kind !== "mash" && p.pots > 0 && p.hp < p.maxHp * .35 && M.tick % 6 === 1) { const sl = itemSlots(p), pi = sl.indexOf("p"); if (sl[p.sel] === "p") { inp.item = 1; return inp; } inp.cyc = M.tick % 12 === 1 ? 1 : 0; return inp; }
      if (kind === "good" && itemSlots(p).length && M.tick % 6 === 3) {
        const slots = itemSlots(p), s = slots[p.sel];
        if (s && s[0] === "s" && near.length >= 3) { inp.item = 1; return inp; }
        if (s && s[0] === "s" && slots.length > 1) { inp.cyc = M.tick % 12 === 3 ? 1 : 0; }
        if (s === "t") { const ms = mirrorsAlive(S).filter(m => S.boss && !S.boss.dead && Math.abs(m.z - p.z) < 14 && sgn(m.x - p.x) === p.face && Math.abs(m.x - p.x) < 500);
          const tgt = ms[0] || (boss && Math.abs(boss.z - p.z) < 12 && sgn(boss.x - p.x) === p.face && !(boss.throwHits > 0) ? boss : null) || near.find(e => Math.abs(e.z - p.z) < 12 && sgn(e.x - p.x) === p.face && (ENEMY[e.type].fly || e.type === "shroom"));
          if (tgt) { inp.item = 1; return inp; } }
      }
    }
  }
  // 4) 목표 고르기
  let tgt = null;
  if (kind === "good" && S.boss && !S.boss.dead && S.boss.type === "witch") {
    const ms = mirrorsAlive(S);
    if (ms.length && p.item) { const m = ms.sort((a, c) => Math.abs(a.x - p.x) - Math.abs(c.x - p.x))[0]; const sx = m.x + (m.x > p.x ? -200 : 200); goTo(inp, p, clamp(sx, S.lock.x0 + 20, S.lock.x1 - 20), m.z); if (Math.abs(p.z - m.z) < 10) inp.mx = sgn(m.x - p.x) * .3; return inp; }
  }
  let bd = 1e9;
  for (const e of alive) {
    if (e.type === "wfake" && kind !== "mash") continue;
    const fly = ENEMY[e.type].fly && e.y > 30;
    let d = Math.abs(e.x - p.x) + Math.abs(e.z - p.z) * 1.5 + (fly ? (kind === "mash" ? 400 : 120) : 0);
    if (kind === "good" && e.type === "shroom") d -= 140;
    if (e.boss) d += 60;
    if (d < bd) { bd = d; tgt = e; }
  }
  if (!tgt) {   // 웨이브 사이: 앞으로 (상자·항아리 때리기)
    const xMin = S.lock ? S.lock.x0 + 20 : S.camX - HALF_W + 30;
    const jar = S.props.find(r => (r.kind === "jar" || r.kind === "chest") && r.hp > 0 && r.x > p.x - 40 && r.x - p.x < 200 && r.x - 40 > xMin);
    if (jar && kind !== "mash") { goTo(inp, p, jar.x - 40, jar.z); if (Math.abs(jar.x - 40 - p.x) < 14 && Math.abs(jar.z - p.z) < 10) { inp.mx = .2; inp.atk = M.tick % 2; } return inp; }
    inp.mx = 1; inp.mz = clamp((60 - p.z) / 40, -1, 1) * .3; return inp;
  }
  const fly = ENEMY[tgt.type].fly && tgt.y > 30;
  const E = ENEMY[tgt.type];
  let side = sgn(p.x - tgt.x) || 1;
  // 뒤잡기(잘하는 봇): 보스·갑옷은 등 쪽으로
  if (kind === "good" && tgt.type === "kiln") side = -tgt.face;
  // 잘하는 봇: 녹슨 갑옷이 정면이면 점프 공격(방패를 넘어감), 빈틈(찌른 뒤·경직)엔 그냥 침
  if (kind === "good" && tgt.type === "armor" && !(tgt.st === "rec" || tgt.st === "hurt" || tgt.stun > 0 || tgt.st === "down")) {
    const dx = tgt.x - p.x, front = sgn(-dx) === tgt.face;
    if (front) { goTo(inp, p, tgt.x - sgn(dx || 1) * 50, tgt.z); if (Math.abs(Math.abs(dx) - 50) < 14 && Math.abs(tgt.z - p.z) < 10 && p.y === 0 && (p.st === "idle" || p.st === "walk")) { inp.jump = 1; inp.mx = sgn(dx) * .6; } if (p.y > 0) { inp.mx = sgn(dx) * .5; inp.atk = M.tick % 2; } return inp; }
  }
  const reach = S.H.reach[0];
  let wantX = tgt.x + side * Math.max(28, reach * .55 + (tgt.boss ? E.r * .6 : 0));
  if (kind === "mash" && tgt.boss) wantX = tgt.x + side * (E.r * .6 + 30);
  // 연타 봇: 줄 맞추기가 엉성하다(2초마다 ±16 어긋남) — '앞으로 걸으며 ⚔만'
  if (kind === "mash") { if (!(M.zT > S.t)) { M.zT = S.t + 2; M.zoff = (M.rng() - .5) * 32; } }
  goTo(inp, p, wantX, tgt.z + (kind === "mash" ? M.zoff : 0));
  if (S.lock) { const lim = S.lock; if (wantX < lim.x0 + 16 || wantX > lim.x1 - 16) goTo(inp, p, tgt.x - side * Math.max(28, reach * .55), tgt.z); }
  const inRange = Math.abs(tgt.z + (kind === "mash" ? M.zoff : 0) - p.z) < 12 && Math.abs(tgt.x - p.x) < reach + (tgt.boss ? E.r * .7 : 10);
  if (inRange) { inp.mx = 0; inp.mz = 0; if (sgn(tgt.x - p.x) !== p.face) inp.mx = sgn(tgt.x - p.x) * .3; }
  if (fly && kind !== "mash") {
    if (Math.abs(tgt.x - p.x) < 50 && Math.abs(tgt.z - p.z) < 14 && p.y === 0 && M.tick % 20 === 0) inp.jump = 1;
    if (p.y > 20) inp.atk = M.tick % 2;
    if (S.hero === "gale") { inp.atk = 1; }
    return inp;
  }
  if (inRange && !fly) inp.atk = M.tick % 2;
  if (kind === "mash" && Math.abs(tgt.x - p.x) < 90) inp.atk = M.tick % 2;
  if (kind === "good" && S.H.sp === "block" && S.tele.some(tl => !tl.own && tl.minor && tl.hitAt - S.t < .2 && tl.hitAt - S.t > 0 && teleHit(tl, p.x, p.z))) { inp.sp = 1; inp.atk = 0; }
  return inp;
}
function goTo(inp, p, x, z) { inp.mx = clamp((x - p.x) / 24, -1, 1); inp.mz = clamp((z - p.z) / 12, -1, 1); }
function faceTo(inp, p, near) { if (near.length) { const e = near[0]; if (sgn(e.x - p.x) !== p.face) inp.mx = sgn(e.x - p.x) * .2; } }
function dirOk(S, sp, near) { const p = S.p; if (sp === "rampart" || sp === "chain" || sp === "hawk" || sp === "nova" || sp === "roots") return true; return near.some(e => sgn(e.x - p.x) === p.face || Math.abs(e.x - p.x) < 20); }
function bestEscape(S, inD, M) {
  const p = S.p; let best = null, bd = 1e9;
  const L = S.lock || { x0: S.camX - HALF_W, x1: S.camX + HALF_W };
  for (const dz of [0, -26, 26, -42, 42, -60, 60, -80, 80]) for (const dx of [0, -40, 40, -80, 80, -140, 140, -200, 200]) {
    const x = p.x + dx, z = p.z + dz; if (z < Z0 || z > Z1 || x < L.x0 + 16 || x > L.x1 - 16) continue;
    if (inD(x, z)) continue;
    const c = Math.abs(dx) / (moveSpd(S) * 1.5) + Math.abs(dz) / (moveSpd(S) * 1.1);
    if (c < bd) { bd = c; best = [x, z]; }
  }
  return best;
}

// 한 구간(구역1·구역2·보스)을 봇으로 끝까지
const SEG_START = [[{ lvl: 1, mp: 1 }, { lvl: 2, mp: .5 }, { lvl: 2, mp: .6 }], [{ lvl: 3, mp: .6 }, { lvl: 3, mp: .5 }, { lvl: 4, mp: .6 }]];
function simSeg(hero, stage, seg, kind, seed, maxT) {
  const st = SEG_START[stage][seg], rings = seg > 0 ? [RINGS[seed % 4]] : [];
  const S = newRun({ hero, stage, seed, seg, lvl: st.lvl, mpFrac: st.mp, rings });
  const M = botMem(kind, seed), cap = (maxT || 240) / DT, hp0 = S.p.hp;
  let n = 0;
  while (!S.over && n < cap) {
    stepRun(S, botInput(S, M, kind)); n++;
    if (S.phase === "camp") break;
    if ((S.segClear || 0) > 0) break;
  }
  const ok = (S.segClear || 0) > 0 && S.p.hp > 0;
  return { ok, t: S.stats.segT[seg] || (S.t - S.segStart), dmg: S.stats.dmgTaken, hp: S.p.hp, hp0, S };
}
// 한 판 전체(구역1 → 모닥불 → 구역2 → 보스)
function simRun(hero, stage, kind, seed, maxT) {
  const S = newRun({ hero, stage, seed, lvl: stage === 1 ? 2 : 1 }), M = botMem(kind, seed), cap = (maxT || 900) / DT; let n = 0;
  while (!S.over && n < cap) { stepRun(S, botInput(S, M, kind)); n++; }
  return S;
}
const CURVE = [   // brief '난이도 곡선' 목표 [최소, 최대] (통과율 %)
  { st: 0, sg: 0, name: "① 구역 1", mash: [90, 98], normal: [99, 100], good: [100, 100], t: [60, 80], d: [15, 30] },
  { st: 0, sg: 1, name: "① 구역 2", mash: [60, 80], normal: [90, 97], good: [99, 100], t: [60, 85], d: [25, 45] },
  { st: 0, sg: 2, name: "① 보스 숯가마 도깨비", mash: [10, 30], normal: [65, 80], good: [92, 100], t: [60, 90], d: [40, 70] },
  { st: 1, sg: 0, name: "② 구역 1", mash: [30, 55], normal: [80, 92], good: [98, 100], t: [70, 90], d: [25, 45] },
  { st: 1, sg: 1, name: "② 구역 2", mash: [15, 35], normal: [70, 85], good: [95, 100], t: [70, 95], d: [35, 55] },
  { st: 1, sg: 2, name: "② 보스 수정 거울 마녀", mash: [0, 15], normal: [55, 70], good: [88, 100], t: [70, 100], d: [45, 80] },
];
function curveRun(seeds, heroes, rows) {
  heroes = heroes || HERO_IDS; const out = [];
  for (const c of (rows || CURVE)) {
    const row = { name: c.name, c, by: {} };
    for (const k of ["mash", "normal", "good"]) {
      let ok = 0, n = 0, ts = [], ds = []; const per = {};
      for (const h of heroes) { let hok = 0;
        for (let s = 1; s <= seeds; s++) { const r = simSeg(h, c.st, c.sg, k, s * 101 + c.st * 7 + c.sg); n++; if (r.ok) { ok++; hok++; ts.push(r.t); } ds.push(r.dmg); }
        per[h] = Math.round(hok / seeds * 100); }
      ts.sort((a, b) => a - b); ds.sort((a, b) => a - b);
      row.by[k] = { pass: Math.round(ok / n * 100), per, tMed: ts.length ? Math.round(ts[ts.length >> 1]) : null, dMed: ds.length ? Math.round(ds[ds.length >> 1]) : null };
    }
    out.push(row);
  }
  return out;
}

// ───────── 자체 검사 (?selftest 와 node 가 같이 쓴다) ─────────
// only: 칸 글자(A B C D E), seeds: [D] 봇 시드 수
function selftestRun(only, seeds) {
  const out = []; let pass = 0, total = 0;
  const ok = (c, m) => { total++; if (c) pass++; out.push((c ? "ok   " : "FAIL ") + m); };
  const want = k => !only || only.includes(k);
  const ironD = n => Math.max(1, Math.round(n * (HEROES.iron.def || 1)));   // 2.4 무쇠는 받는 피해 0.9배
  const fresh = (hero, stage) => { const S = newRun({ hero: hero || "iron", stage: stage || 0, seed: 5, seg: 0, res: "mp", nofreeze: 1 }); S.en.length = 0; S.pk.length = 0; S.terr = []; S.props = S.props.filter(r => r.kind !== "trap"); S.wi = 99; S.lock = { x0: 0, x1: 2000 }; S.p.x = 600; S.p.z = 60; S.camX = 600; return S; };
  const run = (S, sec, inp) => { for (let i = 0; i < sec / DT; i++) stepRun(S, inp || IN0); };
  if (want("A")) {
    out.push("[A] 규칙 단위");
    // 깊이 판정 ±18 — 나와 적이 같음 (꼼수 3)
    let sym = true;
    for (let dz = 0; dz <= 30; dz += 1) {
      const S = fresh(); const e = mkEnemy(S, "goblin", 640, 60 + dz, 1); e.st = "move"; e.cd = 99;
      S.p.face = 1; const n = meleeHit(S, { dmg: 1, reach: 60, back: 8, kind: "melee" }) > 0;
      const S2 = fresh(); const e2 = mkEnemy(S2, "goblin", 640, 60 + dz, 1); e2.face = -1; const hp0 = S2.p.hp; swingAt(S2, e2, 46, 5); const m = S2.p.hp < hp0;
      if (n !== (dz <= HZ) || m !== (dz <= HZ)) sym = false;
    }
    ok(sym, "깊이 판정 ±18: 내가 칠 수 있는 칸 = 적이 칠 수 있는 칸");
    { const S = fresh(); const e = mkEnemy(S, "goblin", 650, 60, 1); e.st = "move"; e.hp = 999; e.maxHp = 999; e.cd = 99;
      const hit = (c3) => dmgEnemy(S, e, 1, { kind: "melee", x: S.p.x, knock: c3, c3 });
      const downed = () => e.st === "down" || e.st === "air";
      hit(true); const d1 = downed(); run(S, 1.7); const inv = e.inv > 0 && e.st === "getup"; run(S, 1.0); hit(true); const d2 = downed();
      S.t += 6; e.st = "move"; hit(true); const d3 = downed();
      ok(d1 && inv && !d2 && d3, "3타 넘어뜨림 → 일어날 때 1초 무적, 6초 안 두 번째는 경직만, 6초 뒤 다시 넘어짐"); }
    { const S = fresh(); S.p.mp = 0; const e = mkEnemy(S, "goblin", 650, 60, 1); e.hp = 999; dmgEnemy(S, e, 20, { kind: "melee", x: S.p.x }); const a = Math.abs(S.p.mp - 5) < .01;
      dmgEnemy(S, e, 20, { kind: "magic", x: S.p.x }); const b = Math.abs(S.p.mp - 5) < .01;
      run(S, 5); const c = Math.abs(S.p.mp - 5) < .01;
      ok(a && b && c, "MP: 때린 피해의 25%, 마법 피해·시간으로는 안 참 (꼼수 5)"); }
    { const S = fresh(); S.p.rings = ["spring"]; S.p.mp = 50; trySpell(S, "quake"); const e = mkEnemy(S, "goblin", 900, 60, 1); e.hp = 999; const m0 = S.p.mp; dmgEnemy(S, e, 20, { kind: "melee", x: S.p.x }); ok(Math.abs(S.p.mp - m0 - 10) < .01, "샘물 반지: 마법 뒤 3초 MP 획득 ×2"); }
    { const S = fresh(); const take = k => takeItem(S, { kind: k, n: ITEMS[k].n || 1, x: 0, z: 0 });
      take("dagger"); take("dagger"); const a = S.p.item.kind === "dagger" && S.p.item.n === 10; take("hatchet"); const b = S.p.item.kind === "hatchet" && S.p.item.n === 3 && S.pk.some(q => q.kind === "dagger" && q.n === 10);
      take("fire"); take("shadow"); const c = take("fire") === false && S.p.scrolls.length === 2;
      ok(a && b && c, "아이템 칸: 같은 무기는 개수만, 다른 무기는 바꾸고 땅에 남김, 두루마리 최대 2"); }
    { const S = fresh(); const hp0 = S.p.maxHp, a0 = S.p.atk; gainXp(S, XP_AT[1]); const a = S.p.lvl === 2 && S.p.maxHp === hp0 + 8 && S.p.atk === a0 + 1; gainXp(S, 9999); ok(a && S.p.lvl === 5, "레벨업: HP +8, 공격 +1, 최대 Lv5"); }
    { const S = fresh(); S.p.rings = ["vamp"]; S.p.hp = 50; const e = mkEnemy(S, "goblin", 640, 60, 1); dmgEnemy(S, e, 99, { kind: "melee", x: S.p.x }); ok(S.p.hp === 52, "흡혈 반지: 쓰러뜨릴 때 HP +2"); }
    { const S = fresh(); S.p.rings = ["thorn"]; const e = mkEnemy(S, "goblin", 640, 60, 1); e.hp = 30; hurtPlayer(S, 7, { x: e.x, src: e, kind: "melee" }); ok(e.hp === 24, "가시 반지: 근접으로 맞으면 6 되돌림"); }
    { const S = fresh(); S.p.rings = ["wind"]; const b = moveSpd(S); S.p.rings = []; const a = moveSpd(S); ok(Math.abs(b / a - 1.15) < .001, "바람 반지: 이동 +15%"); }
    { const S = fresh(); const e = mkEnemy(S, "goblin", 640, 60, 1, { minion: true }); const g0 = S.p.gold, x0 = S.p.xp; dmgEnemy(S, e, 99, { kind: "melee", x: S.p.x }); run(S, 1); ok(S.p.xp === x0 && !S.pk.some(q => q.kind === "coin"), "보스 졸개: 경험치·금화 0 (꼼수 8)"); }
    // 2.6 숯단지 던지기: 멀리 서 있으면 맞고, 원 예고를 보고 줄을 바꾸면 안 맞음
    { const lobRun = mv => { const S = fresh(); const e = mkEnemy(S, "goblin", 820, 60, 1); e.st = "move"; e.lobCd = 0; e.cd = 99; S.tokens = 0; const hp0 = S.p.hp; let thrown = false; for (let i = 0; i < 150; i++) { stepRun(S, mv && i > 6 && i < 60 ? { mz: 1 } : IN0); if (S.pr.some(q => q.kind === "pot")) thrown = true; } return { thrown, hit: S.p.hp < hp0 }; };
      const a = lobRun(0), b = lobRun(1); ok(a.thrown && a.hit, "숯단지: 멀리 선 도깨비가 던짐 → 원 안에 서 있으면 맞음"); ok(b.thrown && !b.hit, "숯단지: 원 예고를 보고 줄을 바꾸면 안 맞음"); }
    { const S = fresh("gale"); S.p.mp = 0; run(S, 10); ok(S.p.mp === 0, "MP는 저절로 안 참"); }
  }
  if (want("B")) {
    out.push("[B] 마법 8종 (고정 배치)");
    const line = (S, xs, zs) => xs.map((x, i) => { const e = mkEnemy(S, "goblin", x, zs ? zs[i] : 60, 1); e.st = "move"; e.cd = 99; e.hp = e.maxHp = 200; e.hold = 1; return e; });
    const cast = (hero, sp, setup) => { const S = fresh(hero); S.tokens = 0; S.p.mp = 999; S.p.maxMp = 999; const E = setup(S); trySpell(S, sp); run(S, 3); return { S, E }; };
    { const { E } = cast("iron", "quake", S => line(S, [650, 750, 860, 930, 650], [60, 90, 70, 60, 110])); const d = E.map(e => 200 - e.hp);
      ok(d[0] === 20 && d[1] === 20 && d[2] === 20 && d[3] === 0 && d[4] === 0, `대지 울림: 280 거리·깊이 ±40 안 20 (${d.join(",")})`); }
    { const S = fresh("iron"); S.p.mp = 99; const e = mkEnemy(S, "shroom", 800, 60, 1); e.hold = 1; e.st = "move"; trySpell(S, "rampart"); const q = shoot(S, { kind: "spore", x: S.p.x + 140, z: 60, y: 30, vx: -115, vz: 0, dmg: 6, range: 400, own: "e" }); run(S, 2.5);
      ok(q.refl === 1 && q.own === "p" && e.hp === 24 - 9, `성채 방벽: 탄 되튕김 ×1.5 (맞은 버섯 HP ${e.hp})`); }
    { const { E } = cast("gale", "feather", S => line(S, [700, 780, 850, 1100, 700], [60, 80, 60, 60, 100])); const d = E.map(e => 200 - e.hp);
      ok(d[0] === 25 && d[1] === 25 && d[2] === 25 && d[3] === 0 && d[4] === 0 && E[0].x > 700, `깃털 폭풍: 400 직선·±30 관통 5×5 + 밀어냄 (${d.join(",")})`); }
    { const S = fresh("gale"); S.tokens = 0; S.p.mp = 99; const E = line(S, [700, 760]); trySpell(S, "hawk"); run(S, 9); const d = E.map(e => 200 - e.hp), tot = d[0] + d[1];
      ok(tot >= 48 && tot <= 56 && tot % 8 === 0 && !S.sp.some(s => s.k === "hawk"), `새매: 8초, 1.2초마다 8 (${tot}) 뒤 사라짐`); }
    { const S = fresh("star"); S.tokens = 0; S.p.mp = 99; const E = line(S, [700, 820]); trySpell(S, "meteor"); run(S, .4); const tl = S.tele.filter(t => t.own === "p"); const early = tl.length === 6 && tl.every(t => t.hitAt - t.t0 >= .5 - 1e-9);
      run(S, 3); const d = E.map(e => 200 - e.hp);
      ok(early && d[0] >= 18 && d[1] >= 18, `별똥비: 유성 6개, 0.5초 먼저 바닥 원, 1개 18 + 불 장판 (${d.join(",")})`); }
    { const { E } = cast("star", "chain", S => line(S, [700, 820, 940, 1060, 1180], [60, 60, 60, 60, 60])); const d = E.map(e => 200 - e.hp);
      ok(d.join() === "22,16,12,9,0", `사슬 번개: 22→16→12→9, 160 안, 최대 4 (${d.join(",")})`); }
    { const S = fresh("star"); S.tokens = 0; const E = line(S, [700, 820]); E[0].stun = 0; trySpell(S, "chain"); run(S, .22); ok(E[0].stun > .5 && E[1].stun > .5, "사슬 번개: 0.6초 감전"); }
    { const S = fresh("iron"); S.tokens = 0; const E = line(S, [700, 750, 800], [60, 60, 60]); S.p.scrolls = ["nova"]; S.p.sel = 0; useItem(S); run(S, .4); const d = E.map(e => 200 - e.hp);
      ok(d[0] === 30 && d[1] === 30 && d[2] === 0 && (E[0].st === "down" || E[0].st === "air"), `화염 두루마리: 반경 160 불고리 30 + 넘어뜨림 (${d.join(",")})`); }
    { const S = fresh("iron"); S.tokens = 0; const E = line(S, [700, 800]); S.p.scrolls = ["roots"]; S.p.sel = 0; useItem(S); run(S, .3); const x0 = E[0].x; run(S, 2); const still = Math.abs(E[0].x - x0) < 1 && E[0].root > 0;
      const h0 = E[1].hp; dmgEnemy(S, E[1], 10, { kind: "magic", x: 0 }); ok(still && h0 - E[1].hp === 13, "그림자 두루마리: 3초 묶음 + 받는 피해 +30%"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 3, seg: 2 }); S.boss.st = "walk"; S.p.scrolls = ["roots"]; S.p.sel = 0; useItem(S); run(S, .3); ok(S.boss.root > 0 && S.boss.root <= 1, "그림자 두루마리: 보스는 1초만"); }
    { const shapes = new Set(SPELL_IDS.map(s => SPELLS[s].shape)); ok(shapes.size === 8, "마법 8종 모양이 전부 다름: " + [...shapes].join("·")); }
  }
  if (want("C")) {
    out.push("[C] 보스 2종");
    for (const stage of [0, 1]) {
      const S = newRun({ hero: "iron", stage, seed: 11, seg: 2 }); S.p.inv = 1e9; S.p.hp = S.p.maxHp = 1e6;
      const M = botMem("normal", 3); for (let i = 0; i < 70 / DT && !S.over; i++) { stepRun(S, botInput(S, M, "normal")); S.p.inv = 1e9; if (S.boss.hp < S.boss.maxHp * .45 && !S.half) S.half = 1; if (S.t > 30 && !S.half) S.boss.hp = Math.min(S.boss.hp, S.boss.maxHp * .52); }
      const kinds = [...new Set(S.log.map(l => l.atk))], minLead = Math.min(...S.log.map(l => l.hit - l.tele));
      ok(minLead >= .6 - 1e-9, `${stage ? "거울 마녀" : "숯가마 도깨비"}: 큰 공격 ${S.log.length}번 모두 0.6초 이상 먼저 예고 (최소 ${minLead.toFixed(2)}초, 종류 ${kinds.join("·")})`);
      ok(S.boss.ph === 2 || S.boss.dead, `${stage ? "거울 마녀" : "숯가마 도깨비"}: HP 50%에서 2단계`);
    }
    { const S = newRun({ hero: "iron", stage: 0, seed: 1, seg: 2 }); const b = S.boss; b.st = "walk"; b.face = -1; b.hp = 500;
      dmgEnemy(S, b, 10, { kind: "melee", x: b.x - 30 }); const front = 500 - b.hp; b.hp = 500; dmgEnemy(S, b, 10, { kind: "melee", x: b.x + 30 }); const back = 500 - b.hp;
      for (let i = 0; i < 5; i++) dmgEnemy(S, b, 1, { kind: "melee", x: b.x + 30 });
      ok(front === 10 && back === 20 && b.st === "sit", "숯가마: 뒤(풀무)에서 ×2, 6타 누적 → 주저앉음"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 1, seg: 2 }); const b = S.boss; b.st = "walk"; b.hp = 280; for (let i = 0; i < 3; i++) stepRun(S, IN0); ok(b.ph === 2, "숯가마: HP 50% → 2단계(안전한 줄이 옮겨 감 + 부메랑)"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 2, seg: 2 }); const b = S.boss; b.st = "walk"; b.ph = 2; b.hp = 200; bossSet(S, b, "seq"); b.seqN = 0; b.safe = 1; const safes = [];
      for (let i = 0; i < 6 / DT; i++) { stepRun(S, IN0); S.p.inv = 9; const tl = S.tele.find(t => t.shape === "lane"); if (tl && !safes.includes(tl.id)) { safes.push(tl.id); safes.push("s" + tl.safe); } }
      const ss = safes.filter(s => typeof s === "string"); ok(ss.length === 3 && ss[0] !== ss[1] && ss[1] !== ss[2], "숯가마 2단계: 가마 불길 3번, 안전한 줄이 매번 옮겨 감 " + ss.join(",")); }
    { const S = newRun({ hero: "star", stage: 1, seed: 1, seg: 2 }); const b = S.boss; b.st = "float"; const m = S.props.find(p => p.kind === "mirror"); hitMirror(S, m); hitMirror(S, m); hitMirror(S, m);
      ok(m.hp === 0 && b.st === "stagger" && b.stDur === 1.5, "거울 마녀: 거울 3번 맞으면 깨짐 → 1.5초 비틀");
      const before = mirrorsAlive(S).length; S.p.face = 1; S.p.x = m.x - 40; S.p.z = m.z; const n0 = mirrorsAlive(S).length; meleeHit(S, { dmg: 10, reach: 80, back: 8, kind: "melee" }); ok(before === n0 && mirrorsAlive(S).length === n0, "거울은 근접으로 안 깨짐(마법·던지기만)"); }
    { const S = newRun({ hero: "iron", stage: 1, seed: 1, seg: 2 }); const b = S.boss; b.st = "float"; b.ph = 2; witchBeam(S, b); const a = S.tele[S.tele.length - 1].mirrors === 2;
      for (const m of S.props) if (m.kind === "mirror") m.hp = 0; bossSet(S, b, "float"); witchBeam(S, b); const tl = S.tele[S.tele.length - 1]; const L = Math.hypot(tl.pts[1][0] - tl.pts[0][0], tl.pts[1][1] - tl.pts[0][1]);
      ok(a && tl.mirrors === 0 && Math.abs(L - 260) < 1, "거울 마녀: 2단계 빔은 거울 2번 꺾임, 거울이 다 깨지면 빔 길이 260"); }
    { const S = newRun({ hero: "iron", stage: 1, seed: 1, seg: 2 }); const b = S.boss; b.st = "float"; b.hp = 230; stepRun(S, IN0); for (let i = 0; i < 70; i++) stepRun(S, IN0);
      const fakes = S.en.filter(e => e.type === "wfake" && !e.dead); const f = fakes[0]; S.p.x = f.x - 30; S.p.z = f.z; S.p.inv = 0; const hp0 = S.p.hp; dmgEnemy(S, f, 5, { kind: "melee", x: S.p.x });
      ok(fakes.length === 2 && b.real && !f.real && f.dead && hp0 - S.p.hp === ironD(8), "거울 마녀 2단계: 분신 2(진짜만 그림자), 가짜를 치면 얼음 파편 반격 8"); }
  }
  if (want("M")) {
    out.push("[M] v2 고전식 추가");
    { const S = newRun({ hero: "iron", stage: 0, seed: 2, seg: 0 }); const c0 = S.p.ch.quake; S.p.st = "idle"; trySpell(S, "quake"); const a = S.p.ch.quake === c0 - 1 && S.freeze > 0;
      const x0 = S.en.length ? S.en[0].x : 0; for (let i = 0; i < 10; i++) stepRun(S, IN0); const frozen = S.freeze > 0 && S.p.st === "cast";
      S.p.ch.quake = 0; S.p.st = "idle"; const b = trySpell(S, "quake") === false;
      ok(a && frozen && b, "마법 횟수: 쓰면 1 줄고 0이면 못 씀, 시전 때 0.42초 정지"); }
    { const S = newRun({ hero: "star", stage: 0, seed: 2, seg: 0 }); S.p.ch.meteor = 0; S.p.ch.chain = 0; toCamp(S); campPick(S, 0); ok(S.p.ch.meteor === 1 && S.p.ch.chain === 1, "모닥불: 마법 횟수 +1"); }
    { const S = newRun({ hero: "gale", stage: 0, seed: 2, seg: 0, res: "mp" }); gainXp(S, XP_AT[2]); ok(S.p.chMax.feather === 3, "Lv3: 마법 1 최대 횟수 +1"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 2, seg: 0 }); S.p.ch.quake = 0; takeItem(S, { kind: "blue", x: 0, z: 0 }); ok(S.p.ch.quake === 1, "파란 물약 = 마법 1회"); }
    { const S = fresh("iron"); S.p.hp = S.p.maxHp; takeItem(S, { kind: "red", x: 0, z: 0 }); const a = S.p.pots === 1 && itemSlots(S.p).includes("p"); S.p.hp = 40; S.p.sel = itemSlots(S.p).indexOf("p"); useItem(S); ok(a && S.p.hp === 75 && S.p.pots === 0, "아이템 링: 체력이 차 있으면 빨간 물약을 들고 다님 → 링에서 써서 +35"); }
    { const S = fresh("iron"); const e = mkEnemy(S, "goblin", 650, 60, 1); e.st = "move"; e.cd = 99; e.hp = e.maxHp = 200; S.p.face = 1; for (let i = 0; i < 30; i++) stepRun(S, { mz: i < 2 ? 1 : 0, atk: i === 1 ? 1 : 0 }); ok(S.stats.moves.launch && (e.st === "air" || e.st === "down"), "숨은 기술 ↑ + ⚔ = 띄우기 (적이 뜸)"); }
    { const S = fresh("gale"); S.p.x = 400; let st = ""; const q = shoot(S, { kind: "spore", x: 640, z: 60, y: 30, vx: -200, vz: 0, dmg: 6, range: 400, own: "e" }); const hp0 = S.p.hp; for (let i = 0; i < 60; i++) { stepRun(S, { mx: 1, run: 1, mz: i >= 21 && i < 26 ? -1 : 0, atk: i === 24 ? 1 : 0 }); if (S.p.st === "slide") st = "slide"; } ok(st === "slide" && S.stats.moves.slide && S.p.hp === hp0, "숨은 기술 달리다 ↓ + ⚔ = 슬라이딩 (탄 아래로 지나감)"); }
    { const S = fresh("iron"); const e = mkEnemy(S, "armor", 640, 60, 1); e.st = "move"; e.cd = 99; e.hold = 1; e.face = -1; S.p.face = 1; const h0 = e.hp; stepRun(S, { jump: 1 }); for (let i = 0; i < 60 && S.p.y >= 0; i++) { stepRun(S, { mz: i > 8 ? -1 : 0, atk: i === 10 ? 1 : 0 }); if (S.p.y === 0 && i > 12) break; } ok(S.stats.moves.dstab && e.hp < h0, `숨은 기술 점프 중 ↓ + ⚔ = 내려찍기 (녹슨 갑옷 정면 방패 무시, 피해 ${h0 - e.hp})`); }
    { const S = fresh("iron"); const e = mkEnemy(S, "goblin", 650, 60, 1); e.hp = 999; e.lastDown = S.t - 1; dmgEnemy(S, e, 1, { kind: "melee", x: S.p.x, launch: .7 }); ok(e.st !== "air", "띄우기도 6초 규칙(꼼수 1): 막 넘어진 적은 안 뜸"); }
    { const c = { gold: 100, pots: 0, item: null, scrolls: [], rings: [] }, L = shopList(3, []); const a = shopBuy(c, L[0]) && c.gold === 70 && c.pots === 1; const b = !shopBuy(c, L[0]); const d = shopBuy(c, L.find(i => i.kind === "fire" || i.kind === "shadow")) && c.scrolls.length === 1; c.gold = 0; ok(a && b && d && !shopBuy(c, L[1]), "상점: 금화로 사고, 산 칸은 다시 못 사고, 모자라면 못 삼"); }
    { const S = newRun({ hero: "iron", stage: 1, seed: 2, seg: 0, routes: { 0: "vent" } }); const A = areaDef(S); const S2 = newRun({ hero: "iron", stage: 0, seed: 2, seg: 1, routes: { 1: "tunnel" } }); ok(A.route === "vent" && S.props.some(p => p.kind === "rail") && areaDef(S2).route === "tunnel" && S2.props.some(p => p.kind === "chest" && p.locked), "갈림길: ② 환기 굴(광석 수레) · ① 굴 지름길(잠긴 상자)"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 2, seg: 1, routes: { 1: "tunnel" } }); const ch = S.props.find(p => p.kind === "chest"); hitProp(S, ch); const a = ch.hp === 3; S.p.keys = 1; hitProp(S, ch); ok(a && !ch.locked && ch.hp === 2 && S.p.keys === 0, "잠긴 상자: 열쇠가 있어야 열림"); }
    { const S = newRun({ hero: "gale", stage: 0, seed: 2, seg: 0 }); S.p.gold = 77; S.p.pots = 2; S.p.rings = ["vamp"]; const c = carryOf(S); const S2 = newRun({ hero: "gale", stage: 1, seed: 3, carry: c }); ok(S2.p.gold === 77 && S2.p.pots === 2 && S2.p.rings[0] === "vamp" && S2.p.hp === S2.p.maxHp, "스테이지 사이: 금화·물약·반지를 들고 감"); }
  }
  if (want("N")) {
    out.push("[N] 2.2 맵·움직임");
    { const OLD = [[2500, 2500, 1700], [2500, 2500, 2300]], L = [], R = [];
      STAGES.forEach((D, st) => { D.areas.forEach((A, i) => { L.push(A.len); R.push(A.len / OLD[st][i]); }); for (const k in D.alt) { L.push(D.alt[k].len); R.push(D.alt[k].len / OLD[st][2]); } });
      ok(R.every(r => r >= 1.4), `맵 길이: 구역마다 2.1 보다 1.4배 이상 (${L.join("·")})`); }
    { const all = []; STAGES.forEach(D => { D.areas.forEach(A => all.push(A)); for (const k in D.alt) all.push(D.alt[k]); });
      const kinds = new Set(); let each = true, clear = true;
      for (const A of all) { (A.terrain || []).forEach(t => kinds.add(t.k)); if (!(A.terrain || []).length || !(A.traps || []).length || !(A.cache || []).length) each = false;
        for (const t of A.terrain || []) if (t.k !== "clearing") for (const w of A.waves) if (t.x0 - RAMP < w.at + HALF_W && t.x1 + RAMP > w.at - HALF_W - 40) clear = false; }
      ok(each && kinds.size >= 3, `구간 변화: 구역마다 지형·함정·보물, 지형 ${[...kinds].join("·")}`);
      ok(clear, "좁은 다리·길은 싸움 잠금 구간과 안 겹침"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 2, seg: 0 }); const t = S.terr.find(q => q.k === "bridge"); t.amb = 1; S.p.x = (t.x0 + t.x1) / 2; S.p.z = Z0; S.camX = S.p.x; stepRun(S, { mz: -1 }); const a = S.p.z >= t.z0 - .01;
      S.p.x = t.x0 - RAMP - 10; S.p.z = Z0; stepRun(S, IN0); const b = S.p.z <= Z0 + 1; ok(a && b, `좁은 다리: 다리 위 깊이 ${t.z0}~${t.z1}로 좁아지고 다리 밖은 그대로`); }
    { const S = fresh("iron"); const full = moveSpd(S); stepRun(S, { mx: .9 }); const v1 = S.p.vx; for (let i = 0; i < 9; i++) stepRun(S, { mx: .9 }); const v2 = S.p.vx;
      const x0 = S.p.x; let n = 0; while (S.p.vx > 0 && n < 20) { stepRun(S, IN0); n++; } const slide = S.p.x - x0;
      ok(v1 > 0 && v1 < full * .9 * .5 && Math.abs(v2 - full * .9) < .01 && n <= 3 && slide < 6, `가감속: 첫 걸음 ${v1.toFixed(0)} → 0.17초 ${v2.toFixed(0)}, 손 떼면 ${n}걸음·${slide.toFixed(1)} 만에 멈춤(미끄러짐 없음)`); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 2, seg: 0 }); const tr = S.props.find(r => r.kind === "trap"); S.p.x = tr.x; S.p.z = tr.z; S.camX = tr.x; S.wi = 99; let tl = null, hp0 = S.p.hp;
      for (let i = 0; i < 3 / DT && !tl; i++) { stepRun(S, IN0); tl = S.tele.find(q => q.src === "trap"); } const lead = tl ? tl.hitAt - tl.t0 : 0; hp0 = S.p.hp; for (let i = 0; i < 1.2 / DT; i++) stepRun(S, IN0);
      ok(tl && lead >= .6 && hp0 - S.p.hp === ironD(6), `함정: ${lead.toFixed(2)}초 먼저 바닥 원 → 솟구침 피해 ${hp0 - S.p.hp}`); }
    { const S = newRun({ hero: "gale", stage: 0, seed: 2, seg: 0 }); const n = S.pk.filter(q => q.kind === "coin").length; ok(n >= 7, `보물: 공터에 금화 ${n}개 줄지어 놓임`); }
  }
  if (want("V")) {
    out.push("[V] 2.3 고전 플레이 방식 (커맨드 기술·비상기·횟수제·아이템·정산·상점)");
    const dummy = (S, x, z, o) => { const e = mkEnemy(S, (o && o.type) || "goblin", x, z == null ? 60 : z, 1); e.st = "move"; e.cd = 99; e.hp = e.maxHp = (o && o.hp) || 200; e.face = -1; if (!o || o.hold !== 0) e.hold = 1; return e; };
    const steps = (S, list) => { for (const inp of list) stepRun(S, inp); };
    const idle = n => Array.from({ length: n }, () => IN0);
    // 1 달리며 베기
    { const S = fresh("iron"); S.p.x = 400; const e = dummy(S, 560); let st = ""; for (let i = 0; i < 40; i++) { stepRun(S, { mx: 1, run: 1, atk: i === 20 ? 1 : 0 }); if (S.p.st === "dash") st = "dash"; } ok(st === "dash" && S.stats.moves.dash && e.hp < 200, `달리며 베기: 막대 끝까지 + ⚔ → 돌진 (피해 ${200 - e.hp})`); }
    // 2 띄우기 → 공중 연타 (공중 추가타 ×1.2)
    { const S = fresh("iron"); S.tokens = 0; const e = dummy(S, 650, 60, { hold: 0 }); e.hold = 0; steps(S, [{ mz: 1 }, { mz: 1, atk: 1 }]); for (let i = 0; i < 40 && S.p.st !== "idle"; i++) stepRun(S, IN0); const up = e.st === "air", h0 = e.hp; S.p.combo = 0; S.p.chainT = 0; steps(S, [{ atk: 1 }]); steps(S, idle(14)); const d = h0 - e.hp;
      ok(S.stats.moves.launch && up && e.jug >= 1 && Math.abs(d - HEROES.iron.hits[0] * 1.2) < .2, `띄우기 → 공중 연타: 뜬 적을 땅에서 쳐 올림(공중 ${e.jug}번, 공중 추가타 ${d} = ×1.2)`); }
    // 3 슬라이딩 (달리다 ↓ + ⚔) — 낮게 지나가며 넘어뜨림
    { const S = fresh("gale"); S.p.x = 400; const e = dummy(S, 560, 60, { hold: 0 }); let st = ""; for (let i = 0; i < 50; i++) { stepRun(S, { mx: 1, run: 1, mz: i >= 21 && i < 26 ? -1 : 0, atk: i === 24 ? 1 : 0 }); if (S.p.st === "slide") st = "slide"; } ok(st === "slide" && e.hp < 200 && (e.st === "air" || e.st === "down" || e.st === "hurt"), `슬라이딩: 달리다 ↓ + ⚔ (피해 ${200 - e.hp}, 적 ${e.st})`); }
    // 4 내려찍기 — 쓰러진 적에게 ×1.5
    { const S = fresh("iron"); const e = dummy(S, 640); e.hold = 0; setSt(e, "down"); e.stT = -9; const h0 = e.hp; stepRun(S, { jump: 1 }); for (let i = 0; i < 60; i++) { stepRun(S, { mz: i > 6 ? -1 : 0, atk: i === 8 ? 1 : 0 }); if (S.p.y === 0 && i > 10) break; } ok(S.stats.moves.dstab && h0 - e.hp === 21, `내려찍기: 점프 중 ↓ + ⚔, 쓰러진 적에게 ×1.5 (${h0 - e.hp})`); }
    // 5 뒤 + ⤒ = 특기 (무쇠 막기: 몸은 앞을 본 채, ⤒ 를 누르는 동안)
    { const S = fresh("iron"); S.p.face = 1; stepRun(S, { mx: -1 }); stepRun(S, { mx: -1, jump: 1 }); const a = S.p.st === "block" && S.p.face === 1 && S.p.y === 0; steps(S, [{ jump: 1 }, { jump: 1 }, { jump: 1 }]); const b = S.p.st === "block"; const hp0 = S.p.hp; S.p.blockT = 1; hurtPlayer(S, 10, { x: S.p.x + 30, kind: "melee" }); const c = hp0 - S.p.hp === 2; S.p.inv = 0; setSt(S.p, "block"); S.p.blockJ = true; steps(S, [IN0, IN0]); const d = S.p.st !== "block";
      ok(a && b && c && d && S.stats.moves.sp, "뒤 + ⤒ = 막기(무쇠): 앞을 본 채 막음, ⤒ 를 떼면 풀림, 앞 공격 20%"); }
    { const S = fresh("gale"); S.p.face = 1; const x0 = S.p.x; stepRun(S, { mx: -1 }); stepRun(S, { mx: -1, jump: 1 }); const a = S.p.st === "roll"; steps(S, idle(20)); ok(a && S.p.x < x0 - 40 && S.p.y === 0, `뒤 + ⤒ = 구르기(바람결): 뒤로 ${Math.round(x0 - S.p.x)} 굴러 빠짐`); }
    { const S = fresh("star"); S.p.face = 1; const x0 = S.p.x; stepRun(S, { mx: -1 }); stepRun(S, { mx: -1, jump: 1 }); ok(S.p.x < x0 - 100 && S.p.y === 0, `뒤 + ⤒ = 별걸음(반짝): 뒤로 ${Math.round(x0 - S.p.x)} 순간이동`); }
    { const S = fresh("iron"); S.p.face = 1; stepRun(S, { mx: -1, jump: 1 }); for (let i = 0; i < 4; i++) stepRun(S, { mx: -1, jump: 1 }); stepRun(S, IN0); stepRun(S, { mx: -1 }); for (let i = 0; i < 20; i++) stepRun(S, { mx: -1 }); stepRun(S, { mx: -1, jump: 1 }); ok(S.p.y > 0, "뒤로 걷다가(0.2초 뒤) ⤒ = 그냥 점프 (커맨드는 젖힌 순간만)"); }
    // 6 비상기: ⚔ + ⤒ 동시 — 체력 깎고 둘레(앞·뒤) 쓸어 냄, 무적
    { const S = fresh("iron"); S.tokens = 0; const E = [dummy(S, 520), dummy(S, 560, 80), dummy(S, 650), dummy(S, 700, 40)]; E.forEach(e => e.hold = 0); const hp0 = S.p.hp, c = crushCost(S.p);
      stepRun(S, { atk: 1, jump: 1 }); const a = S.p.st === "crush" && S.p.inv >= .5 && hp0 - S.p.hp === c; steps(S, idle(12)); const hit = E.filter(e => e.hp < 200).length;
      ok(a && hit === 4 && S.stats.moves.crush, `비상기: ⚔ + ⤒ 동시 → 체력 −${c}(최대의 8%), 앞뒤 4마리 모두 맞음, 무적 ${CRUSH.inv}초`); }
    { const S = fresh("iron"); const e = dummy(S, 650); S.p.face = 1; stepRun(S, { atk: 1 }); stepRun(S, IN0); stepRun(S, IN0); stepRun(S, { jump: 1 }); const a = S.p.st === "crush"; const S2 = fresh("gale"); stepRun(S2, { jump: 1 }); stepRun(S2, IN0); stepRun(S2, IN0); stepRun(S2, { atk: 1 }); const b = S2.p.st === "crush" && S2.p.y === 0;
      ok(a && b, "비상기: 공격·점프를 먼저 눌러도 0.084초 안이면 끊고 나감"); }
    { const S = fresh("iron"); const c = crushCost(S.p); S.p.hp = c; stepRun(S, { atk: 1, jump: 1 }); const a = S.p.st !== "crush" && S.p.hp === c; S.p.hp = c + 1; S.p.st = "idle"; S.prevIn = {}; S.p.aT = S.p.jT = -9; stepRun(S, { atk: 1, jump: 1 }); ok(a && S.p.st === "crush" && S.p.hp === 1, `비상기: 체력이 ${c} 이하면 안 나감(스스로 쓰러지지 않음)`); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 2, seg: 0 }); S.en.length = 0; S.p.x = 600; S.camX = 600; S.lock = { x0: 300, x1: 940 }; S.wi = 99; S.p.ch.quake = 0; S.p.ember = 0; S.p.mp = 0; const e = dummy(S, 650); stepRun(S, { atk: 1, jump: 1 }); steps(S, idle(12)); ok(e.hp < 200 && S.p.ember === 0 && S.p.ch.quake === 0, "비상기: 마법 충전(잿불 게이지)은 안 참"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 3, seg: 2 }); const b = S.boss; b.st = "walk"; S.p.x = b.x - 60; S.p.z = b.z; const h0 = b.hp; stepRun(S, { atk: 1, jump: 1 }); steps(S, idle(12)); ok(h0 - b.hp === CRUSH.dmg * .5, `비상기: 보스에겐 절반 (${h0 - b.hp})`); }
    // 7 레벨업 보상이 보임: Lv2 일어나며 반격 · Lv3 마법1 +1 · Lv4 뒤돌아치기 · Lv5 마법2 +1
    { const S = fresh("iron"); const evs = []; for (let L = 2; L <= 5; L++) { S.ev.length = 0; gainXp(S, XP_AT[L - 1] - S.p.xp); const l = S.ev.find(q => q.t === "lvl"); evs.push(l ? (l.m || l.sp) : "?"); }
      ok(evs.join() === "rise,quake,back,rampart" && S.p.chMax.quake === 3 && S.p.chMax.rampart === 2, `레벨업 보상 사건: ${evs.join(" · ")}`); }
    { const S = fresh("iron"); S.tokens = 0; gainXp(S, XP_AT[1]); const e = dummy(S, 650); S.p.face = 1; hurtPlayer(S, 30, { x: 700, knock: 1, kind: "melee" }); stepRun(S, { atk: 1 }); let st = ""; for (let i = 0; i < 100; i++) { stepRun(S, IN0); if (S.p.st === "rise") st = "rise"; }
      const S1 = fresh("iron"); hurtPlayer(S1, 30, { x: 700, knock: 1, kind: "melee" }); stepRun(S1, { atk: 1 }); let st1 = ""; for (let i = 0; i < 100; i++) { stepRun(S1, IN0); if (S1.p.st === "rise") st1 = "rise"; }
      ok(st === "rise" && e.hp < 200 && st1 === "", `Lv2 일어나며 반격: 쓰러진 동안 ⚔ → 일어나며 둘레 베기 (피해 ${200 - e.hp}), Lv1 은 안 됨`); }
    { const S = fresh("iron"); S.tokens = 0; gainXp(S, XP_AT[3]); const e = dummy(S, 560); e.hold = 0; S.p.face = 1; stepRun(S, { mx: -1, atk: 1 }); const a = S.p.st === "back"; steps(S, idle(24));
      const S1 = fresh("iron"); S1.p.face = 1; stepRun(S1, { mx: -1, atk: 1 }); ok(a && e.hp < 200 && (e.st === "air" || e.st === "down") && S1.p.st !== "back", `Lv4 뒤돌아치기: 뒤 + ⚔ → 돌아서며 강타·넘어뜨림 (피해 ${200 - e.hp}), Lv1 은 그냥 돌아서 벰`); }
    // 8 마법 횟수제: 소모 · 보스 뒤 가득 · 두루마리 칸이 차면 1회 충전 · 잿불 게이지
    { const S = newRun({ hero: "star", stage: 0, seed: 2, seg: 2 }); S.p.ch.meteor = 0; S.p.ch.chain = 0; S.boss.hp = 1; S.boss.st = "walk"; dmgEnemy(S, S.boss, 5, { kind: "magic", x: 0 }); for (let i = 0; i < 10; i++) stepRun(S, IN0); const a = S.p.ch.meteor === S.p.chMax.meteor && S.p.ch.chain === S.p.chMax.chain && S.p.loot.includes("kiln");
      const S2 = newRun({ hero: "star", stage: 0, seed: 2, seg: 0 }); S2.p.scrolls = ["nova", "roots"]; S2.p.ch.meteor = 0; takeItem(S2, { kind: "fire", x: 0, z: 0 }); const b = S2.p.ch.meteor === 1 && S2.p.scrolls.length === 2;
      const S3 = newRun({ hero: "iron", stage: 0, seed: 2, seg: 0 }); S3.p.ch.quake = 0; S3.p.ember = 0; const e = mkEnemy(S3, "goblin", 300, 60, 1); e.hp = 9999; for (let i = 0; i < 12; i++) dmgEnemy(S3, e, 10, { kind: "melee", x: 0 }); const c = S3.p.ch.quake === 1;
      ok(a && b && c, "횟수제: 보스를 잡으면 마법 가득 + 전리품, 두루마리 칸이 차 있으면 마법 1회 충전, 때려서 잿불 게이지 30 = 1회"); }
    // 9 아이템 링: 던지기마다 궤적이 다름 + 기름병 + 불 연계
    { const S = fresh("iron"); const ys = {}; for (const k of ["dagger", "hatchet", "oil"]) { S.pr.length = 0; S.p.item = { kind: k, n: 3 }; S.p.sel = 0; S.p.st = "idle"; useItem(S); const q = S.pr[0]; ys[k] = q ? (q.g ? "포물선" : "직선") : "?"; }
      ok(ys.dagger === "직선" && ys.hatchet === "포물선" && ys.oil === "포물선", `던지기 궤적: 단검 ${ys.dagger} · 손도끼 ${ys.hatchet} · 기름병 ${ys.oil}(장판)`); }
    { const S = fresh("iron"); S.tokens = 0; const e = dummy(S, 800); e.hold = 1; S.p.item = { kind: "oil", n: 2 }; S.p.sel = 0; useItem(S); steps(S, idle(90)); const pud = S.hz.some(h => h.kind === "oil"); S.p.st = "idle"; useItem(S); steps(S, idle(60)); const big = S.hz.find(h => h.kind === "fire" && h.big); const h1 = e.hp; steps(S, idle(120));
      ok(pud && big && big.dps === 12 && S.stats.ignite === 1 && h1 - e.hp >= 10, `기름병 + 불: 첫 병은 기름 웅덩이, 두 번째 불이 닿으면 큰 불길 초당 12 (2초 피해 ${Math.round(h1 - e.hp)})`); }
    { const S = fresh("star"); S.tokens = 0; S.hz.push({ id: 999, kind: "oil", x: 820, z: 60, r: 52, life: 7, t: 0 }); const e = dummy(S, 820); S.p.mp = 999; trySpell(S, "meteor"); steps(S, idle(200)); ok(S.stats.ignite >= 1, "기름 웅덩이에 별똥비 → 큰 불길"); }
    // 10 정산 합계 = 주운 보물
    { const r = simSeg("gale", 0, 0, "normal", 7), T = r.S.stats.treasure, tl = tallyOf(T); ok(tl.sum === r.S.stats.gold && tl.sum === r.S.p.gold && tl.n === T.coin + T.silver + T.gem && tl.n > 0, `보물 정산: 하나씩 ${tl.n}개(금화 ${T.coin}·은괴 ${T.silver}·보석 ${T.gem}) 합계 ${tl.sum} = 주운 금화 ${r.S.stats.gold}`); }
    // 11 마을 상점: 기름병 · 전리품 팔기/바꾸기 · 장비가 판에 반영 · 몇 번 맞으면 부서짐
    { const c = { gold: 100, pots: 0, item: null, scrolls: [], rings: [], loot: ["kiln", "kiln"] }, L = shopList(5, []); const oil = L.find(i => i.kind === "oil"); const a = shopBuy(c, oil) && c.item.kind === "oil" && c.item.n === 2 && c.gold === 70;
      const b = shopSell(c, "kiln") && c.gold === 150 && c.loot.length === 1; const d = shopTrade(c, "kiln") && c.gear.kind === "gauntlet" && !c.loot.length && !shopSell(c, "kiln");
      const S = newRun({ hero: "iron", stage: 1, seed: 3, carry: c }); S.en.length = 0; S.p.x = 600; S.lock = { x0: 300, x1: 940 }; S.wi = 99; const e = dummy(S, 660); S.p.face = 1; meleeHit(S, { dmg: 8, reach: 80, back: 8, kind: "melee" }); const g = 200 - e.hp;
      for (let i = 0; i < 6; i++) { S.p.inv = 0; hurtPlayer(S, 1, { kind: "melee" }); }
      ok(a && b && d && S.p.item.kind === "oil" && g === 11 && !S.p.gear, `마을 상점: 기름병 사기 · 숯가마 전리품 팔기(+80)/건틀릿으로 바꾸기 → 칼질 +3 (${g}), 6번 맞으면 부서짐`); }
    // 12 숯도깨비 막기 → 기술로 뚫기
    { const S = newRun({ hero: "iron", stage: 0, seed: 4, seg: 1 }); S.en.length = 0; S.props = []; S.terr = []; S.p.x = 600; S.camX = 600; S.lock = { x0: 300, x1: 940 }; S.wi = 99; S.tokens = 0; const e = mkEnemy(S, "goblin", 650, 60, 1); e.st = "guard"; e.stT = 0; e.face = -1; e.hp = e.maxHp = 60;
      S.p.face = 1; meleeHit(S, { dmg: 8, reach: 80, back: 8, kind: "melee", c3: 1, knock: 1 }); const a = e.hp === 60; meleeHit(S, { dmg: 9, reach: 60, back: 10, launch: .7, kind: "melee", gb: 1 }); ok(S.guardOn && a && e.hp === 51 && e.st === "air", "숯도깨비 막기: 정면 칼질(끝타 포함)은 팅, 띄우기로 뚫고 띄움"); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 4, seg: 0 }); ok(!S.guardOn, "숯도깨비 막기는 첫 구역(배우는 곳)엔 없음"); }
    // 13 바운드: 띄운 적은 땅에 닿으면 한 번 튀어 오름
    { const S = fresh("iron"); S.tokens = 0; const e = dummy(S, 650); e.hold = 0; dmgEnemy(S, e, 1, { kind: "melee", x: 600, launch: .7 }); let b = 0; for (let i = 0; i < 120; i++) { stepRun(S, IN0); if (S.ev.some(q => q.t === "bounce")) b++; } ok(b === 1 && e.st !== "air", "바운드: 띄운 적이 떨어지면 한 번 튀었다 넘어짐"); }
    // 14 꼼수: 비상기 연타·한 기술 반복으로 ① 을 끝까지 깨지 못함 (영웅 3 × 시드 4)
    for (const tech of ["crush", "launch", "dash", "slide", "jump", "dive"]) { let win = 0, n = 0, die = 0, cr = 0; for (const h of HERO_IDS) for (let sd = 1; sd <= 4; sd++) { const M = botMem("mash", sd * 17), S = simRunFn(h, 0, sd * 17, S0 => botSpam(S0, M, tech), 600); n++; if (S.over === "win") win++; if (S.over === "dead") die++; cr += S.stats.crush || 0; }
      ok(win === 0, `꼼수 ${{ crush: "비상기 연타", launch: "띄우기만", dash: "달리며 베기만", slide: "슬라이딩만", jump: "점프 공격만", dive: "내려찍기만" }[tech]}: ① 끝까지 ${win}/${n}판 (쓰러짐 ${die}${tech === "crush" ? `, 비상기 ${cr}번` : ""})`); }
  }
  if (want("V")) {
    out.push("[X] 2.4 기준 v2 반영 (점프 공격 꼼수 · 입력 버퍼 · 방패 깨기 · 무쇠 단단함)");
    // 1 점프 공격만으로 숯가마 도깨비: 보스 방만 영웅 3 × 100판 (qa 기준 30% 미만)
    { const N = 100, per = {}; let w = 0; for (const h of HERO_IDS) { let hw = 0; for (let sd = 1; sd <= N; sd++) { const S = newRun({ hero: h, stage: 0, seed: sd * 31 + 5, seg: 2, lvl: 3 }), M = botMem("mash", sd * 31 + 5); let n = 0; while (!S.over && n < 300 / DT) { stepRun(S, botSpam(S, M, "jump")); n++; } if (S.over === "win") hw++; } per[h] = Math.round(hw / N * 100); w += hw; }
      const pct = Math.round(w / (N * 3) * 100); ok(Math.max(per.iron, per.gale, per.star) < 30, `점프 공격만: 숯가마 도깨비 ${N * 3}판 중 ${w}판 (${pct}%, 무쇠/바람결/반짝 ${per.iron}/${per.gale}/${per.star}%) < 30%`); }
    // 2 올려치기: 정면 점프 공격 2번 → 0.42초 예고 뒤 공중의 영웅도 맞음
    { const S = newRun({ hero: "iron", stage: 0, seed: 4, seg: 2 }); const b = S.boss; bossSet(S, b, "walk"); b.cd = 9; b.face = -1; S.p.x = b.x - 70; S.p.z = b.z; S.p.face = 1; S.tokens = 0;
      const h0 = b.hp; dmgEnemy(S, b, 10, { kind: "jump", x: S.p.x }); const one = h0 - b.hp; dmgEnemy(S, b, 10, { kind: "jump", x: S.p.x }); b.upCd = 0; for (let i = 0; i < 10 && b.st !== "upW"; i++) stepRun(S, IN0); const st1 = b.st, tl = S.tele.some(q => q.boss === b.id && q.shape === "fan");
      S.p.y = 40; S.p.vy = 0; S.p.st = "jump"; const hp0 = S.p.hp; for (let i = 0; i < 40 && b.st === "upW"; i++) { S.p.y = 40; S.p.vy = 0; stepRun(S, IN0); }
      ok(Math.abs(one - 6) < .01 && st1 === "upW" && tl && S.p.hp < hp0, `올려치기: 정면 점프 공격 0.6배(${one}) · 2번이면 예고(부채꼴) → 공중 영웅도 맞음 (-${hp0 - S.p.hp})`); }
    // 3 마법 입력 버퍼: 칼질 직후(0.1초) 누른 마법이 버려지지 않고 나감
    { const S = newRun({ hero: "iron", stage: 0, seed: 5, seg: 0, nofreeze: 1 }); S.en.length = 0; S.wi = 99; S.lock = { x0: 0, x1: 2000 }; S.p.x = 600; S.p.ch.quake = 2;
      stepRun(S, { atk: 1 }); for (let i = 0; i < 6; i++) stepRun(S, IN0); const busy = S.p.st === "atk"; stepRun(S, { mag: 1 }); let cast = false; for (let i = 0; i < 40 && !cast; i++) { stepRun(S, IN0); if (S.stats.casts.quake) cast = true; }
      ok(busy && cast && S.p.ch.quake === 1, `마법 입력 버퍼: 칼질 중 누른 마법 → 칼질이 끝나는 순간 나감(한 번만)`); }
    { const S = newRun({ hero: "iron", stage: 0, seed: 5, seg: 0 }); S.en.length = 0; S.wi = 99; S.lock = { x0: 0, x1: 2000 }; S.p.x = 600; S.p.ch.quake = 2; stepRun(S, { mag: 1 }); stepRun(S, IN0); stepRun(S, { mag: 1 }); for (let i = 0; i < 90; i++) stepRun(S, IN0);
      ok(S.p.ch.quake === 1, `마법 두 번 탭: 시전 정지 중 다시 누른 것은 버퍼에 안 쌓임 (남은 횟수 ${S.p.ch.quake})`); }
    // 4 무쇠 끝타는 녹슨 갑옷 방패를 깸 · 다른 영웅은 6번
    { const mk2 = h => { const S = newRun({ hero: h, stage: 1, seed: 3, seg: 0 }); S.en.length = 0; S.wi = 99; S.lock = { x0: 300, x1: 940 }; S.p.x = 600; S.p.face = 1; const e = mkEnemy(S, "armor", 650, S.p.z, 1); e.st = "move"; e.face = -1; e.cd = 99; e.hold = 1; return [S, e]; };
      const [S1, e1] = mk2("iron"); dmgEnemy(S1, e1, 16, { kind: "melee", x: S1.p.x, c3: 1, knock: 1 }); const [S2, e2] = mk2("gale"); let n = 0; while (!(e2.stun > 0) && n < 20) { dmgEnemy(S2, e2, 5, { kind: "melee", x: S2.p.x }); n++; }
      ok(e1.stun > 0 && n === 6, `녹슨 갑옷 방패: 무쇠 끝타 한 방에 깨짐 · 바람결은 ${n}번`); }
    // 5 체크포인트: 보스 방에서 쓰러지면 보스 방 앞에서 다시(레벨·반지 유지, 금화 절반, 등급 최대 B)
    { const S0 = newRun({ hero: "gale", stage: 0, seed: 9, lvl: 3, rings: ["vamp"], seg: 2 }); S0.p.gold = 40; S0.ckpt.carry.gold = 40; hurtPlayer(S0, 999, { x: S0.p.x + 9, kind: "melee" }); const S = resumeRun(S0);
      ok(S0.over === "dead" && S && S.phase === "boss" && S.p.lvl === 3 && S.p.rings.includes("vamp") && S.p.gold === 20 && S.p.hp === S.p.maxHp && S.cont === 1, `체크포인트: 보스 방에서 쓰러짐 → 보스 방 앞 Lv${S && S.p.lvl}·반지 유지·체력 가득·금화 40 → ${S && S.p.gold}`);
      bossSet(S, S.boss, "walk"); S.boss.hp = 1; dmgEnemy(S, S.boss, 9, { kind: "magic", x: S.p.x }); for (let i = 0; i < 200 && !S.over; i++) stepRun(S, IN0); ok(S.over === "win" && "BC".includes(S.stats.grade), `이어 한 판 등급 최대 B (${S.stats.grade})`); }
    { const S0 = newRun({ hero: "iron", stage: 0, seed: 9 }); ok(!S0.ckpt, "첫 구역에서는 체크포인트 없음(처음부터)"); toCamp(S0); campPick(S0, 0); ok(S0.ckpt && S0.ckpt.seg === 1 && S0.area === 1, "모닥불 뒤 체크포인트 = 구역 2 시작"); }
    { const S = fresh("iron"); const hp0 = S.p.hp; hurtPlayer(S, 10, { x: S.p.x + 30, kind: "melee" }); ok(hp0 - S.p.hp === 9, `무쇠 단단함: 받는 피해 0.9배 (10 → ${hp0 - S.p.hp})`); }
    { const L = []; STAGES.forEach(D => { D.areas.forEach(A => (A.terrain || []).forEach(t => t.k === "narrow" && L.push(t.x1 - t.x0))); for (const k in D.alt) (D.alt[k].terrain || []).forEach(t => t.k === "narrow" && L.push(t.x1 - t.x0)); });
      ok(L.length && L.every(l => l >= 300), `2.5 좁은 길 길이 모두 300 이상 (${L.join("·")})`); }
    for (const st of [0, 1]) { const S = newRun({ hero: "iron", stage: st, seed: 3, seg: 0 }); const A = STAGES[st].areas[0], t = S.terr.find(q => q.k === "bridge"); S.wi = A.waves.length; S.p.x = t.x0 + 50; S.p.z = (t.z0 + t.z1) / 2; S.camX = S.p.x; stepRun(S, IN0);
      const live = S.en.filter(e => !e.dead), a = !!(S.lock && S.lock.amb) && live.length === 2; let n = 0; for (const e of live) dmgEnemy(S, e, 999, { kind: "magic", x: S.p.x }); while (S.lock && n++ < 300) stepRun(S, IN0);
      const b = !S.lock; S.p.x = t.x0 + 80; stepRun(S, IN0); const c = !S.lock && S.en.filter(e => !e.dead).length === 0;
      ok(a && b && c, `2.5 다리 매복(스테이지 ${st + 1}): 건너는 중 적 2마리 → 잡으면 풀림, 다시 안 나옴`); }
    { const run = (mode) => { const S = newRun({ hero: "iron", stage: 0, seed: 3, seg: 0 }); const A = STAGES[0].areas[0], t = S.terr.find(q => q.k === "narrow"); S.wi = A.waves.length; S.p.x = t.x0 + 40; S.p.z = (t.z0 + t.z1) / 2; S.camX = S.p.x; S.p.face = 1;
        const b = S.props.find(r => r.kind === "barrel" && r.t === t), hp0 = S.p.hp; let sm = 0;
        for (let i = 0; i < 240; i++) { let inp = IN0; if (mode === "dodge" && b.ph !== "idle") inp = Object.assign({}, IN0, { mz: b.z > 60 ? -1 : 1 });
          if (mode === "jump" && b.ph === "roll" && b.x - S.p.x < 60 && S.p.y <= 0) inp = Object.assign({}, IN0, { jump: 1 });
          if (mode === "smash" && b.ph === "roll" && b.x - S.p.x < 110 && (i % 6 === 0)) inp = Object.assign({}, IN0, { atk: 1 }); stepRun(S, inp); if (S.p.x < t.x0 + 40) S.p.x = t.x0 + 40; }
        return { hurt: S.p.hp < hp0, ph: b.ph, br: S.stats.barrelBreak || 0, dg: S.stats.barrelDodge || 0 }; };
      const st = run("stand"), dg = run("dodge"), sm = run("smash");
      ok(st.hurt && st.ph === "done", "2.5 좁은 길 통: 가만히 있으면 맞음");
      ok(!dg.hurt && dg.dg === 1, "2.5 좁은 길 통: 깊이로 비키면 안 맞음");
      ok(!sm.hurt && sm.br === 1, "2.5 좁은 길 통: 때리면 부서짐(동전)"); }
  }
  if (want("E")) {
    out.push("[E] 꼼수 8가지");
    // 1 무한 넘어뜨리기 — 같은 적을 붙잡고 계속 콤보
    { const S = fresh("iron"); const e = mkEnemy(S, "goblin", 660, 60, 1); e.st = "move"; e.hp = e.maxHp = 9999; S.tokens = 0; let downs = 0, prev = "";
      for (let i = 0; i < 20 / DT; i++) { stepRun(S, { mx: 0, atk: i % 2 }); S.p.x = e.x - 50; S.p.z = e.z; S.p.face = 1; if (e.st === "down" && prev !== "down") downs++; prev = e.st; }
      ok(downs <= 4, `1 무한 넘어뜨리기: 20초 붙잡고 쳐도 넘어짐 ${downs}번 (6초에 1번)`); }
    // 2 화면 끝 가두기
    { const S = fresh("iron"); S.lock = { x0: 500, x1: 1140 }; const e = mkEnemy(S, "goblin", 520, 60, -1); e.st = "move"; e.hp = e.maxHp = 9999; e.cd = 99; S.p.x = 570; let esc = false;
      for (let i = 0; i < 8 / DT; i++) { stepRun(S, { mx: -.2, atk: i % 2 }); if (Math.abs(e.z - 60) > 40 || e.x > 640) esc = true; }
      ok(esc, "2 화면 끝 가두기: 벽에 몰린 적이 줄을 바꿔 빠져나옴"); }
    // 3 깊이 줄 엇갈림 — [A] 대칭 + 봇: 18~24 깊이에서 '나만 치는' 자리 없음
    { let only = 0; for (const dz of [17, 18, 19, 22]) { const S = fresh(); const e = mkEnemy(S, "goblin", 640, 60 + dz, 1); const a = meleeHit(S, { dmg: 0.0001, reach: 70, back: 8, kind: "melee" }) > 0; const hp0 = S.p.hp; swingAt(S, e, 46, 1); const b = S.p.hp < hp0; if (a && !b) only++; } ok(only === 0, "3 깊이 줄 엇갈림: 나만 치는 칸 0"); }
    // 4 던지기만으로 보스
    { const S = newRun({ hero: "gale", stage: 0, seed: 4, seg: 2 }); S.boss.st = "walk"; S.p.item = { kind: "dagger", n: 99 }; const hp0 = S.boss.hp; let throws = 0;
      for (let i = 0; i < 25 / DT && !S.over; i++) { const inp = { mx: 0, mz: clamp((S.boss.z - S.p.z) / 10, -1, 1), item: i % 30 === 0 ? 1 : 0 }; S.p.face = sgn(S.boss.x - S.p.x); if (inp.item) throws++; stepRun(S, inp); S.p.inv = 9; }
      const per = (hp0 - S.boss.hp) / Math.max(1, throws); ok(per <= 9 * .5 + .01 && S.boss.throwHits > 1, `4 던지기만으로 보스: 두 번째부터 0.5배 + 쳐 냄 (던짐당 ${per.toFixed(1)})`); }
    // 5 마법 난사 — 보스 경직 중 MP ×0.5
    { const S = newRun({ hero: "star", stage: 0, seed: 4, seg: 2 }); const b = S.boss; bossSet(S, b, "sit"); S.p.mp = 0; dmgEnemy(S, b, 20, { kind: "melee", x: b.x - b.face * 30 }); ok(Math.abs(S.p.mp - 20 * .25 * .5) < .01 || Math.abs(S.p.mp - 40 * .25 * .5) < .01, `5 마법 난사: 보스 경직 중 MP 획득 ×0.5 (${S.p.mp})`); }
    // 6 방패 막기 무한 — 막기만 하는 봇은 보스에게 진다
    { const S = newRun({ hero: "iron", stage: 0, seed: 6, seg: 2 }); for (let i = 0; i < 240 / DT && !S.over; i++) stepRun(S, { sp: 1, mx: S.t < 1 ? -.5 : 0 }); ok(S.over === "dead", `6 방패 막기 무한: 막기만 하면 보스에게 짐 (${S.over || "버팀"}, ${S.t.toFixed(0)}초)`); }
    { const S = fresh("iron"); const e = mkEnemy(S, "goblin", 640, 60, 1); S.p.face = -1; setSt(S.p, "block"); S.p.blockT = 1; const hp0 = S.p.hp; hurtPlayer(S, 10, { x: e.x, src: e, kind: "melee" }); ok(hp0 - S.p.hp === ironD(10), "6 방패: 뒤에서 오는 공격은 못 막음"); }
    { const S = fresh("iron"); setSt(S.p, "block"); S.p.blockT = 1; S.p.face = 1; const hp0 = S.p.hp; hurtPlayer(S, 14, { x: S.p.x + 20, big: 1, kind: "fire" }); ok(hp0 - S.p.hp === ironD(7), "6 방패: 보스 큰 공격은 막아도 50%"); }
    // 7 구르기·별걸음 연타
    for (const h of ["gale", "star"]) { const S = fresh(h); let rolls = 0, invT = 0; for (let i = 0; i < 10 / DT; i++) { const before = S.p.spCd; stepRun(S, { sp: i % 2, mx: 1 }); if (S.p.spCd > before + .1) rolls++; if (S.p.inv > 0) invT += DT; } ok(rolls <= Math.ceil(10 / HEROES[h].spCd) + 1 && invT <= rolls * .36 + .05, `7 ${h === "gale" ? "구르기" : "별걸음"} 연타: 10초에 ${rolls}번, 무적 ${invT.toFixed(2)}초`); }
    // 8 졸개 농사 — [A] 와 같은 규칙을 판에서
    { const S = newRun({ hero: "iron", stage: 0, seed: 8, seg: 2 }); S.boss.st = "walk"; S.boss.summonCd = 0; S.boss.cd = 0; const x0 = S.p.xp; let k = 0; for (let i = 0; i < 40 / DT && !S.over; i++) { stepRun(S, botInput(S, botMem("mash", 1), "mash")); S.p.inv = 9; for (const e of S.en) if (e.minion && !e.dead && e.hp > 0 && i % 30 === 0) { dmgEnemy(S, e, 99, { kind: "melee", x: S.p.x }); k++; } }
      ok(k > 0 && S.p.xp === x0, `8 졸개 농사: 졸개 ${k}마리 잡아도 경험치 0`); }
    // 연타 봇이 보스를 30% 넘게 이기지 않음 (D에서 표로 다시)
    { let w = 0; const n = 24; for (let s = 1; s <= n; s++) for (const h of HERO_IDS) if (simSeg(h, 0, 2, "mash", s * 13).ok) w++; ok(w / (n * 3) <= .30, `연타 봇 보스① 승률 ${Math.round(w / (n * 3) * 100)}% ≤ 30%`); }
  }
  if (want("D")) {
    const N = seeds || 20;
    out.push(`[D] 봇 곡선 (봇 3종 × 영웅 3 × 시드 ${N}) — brief 표 대조는 node test --curve`);
    const R = curveRun(N); selftestRun.curve = R;
    for (const r of R) {
      const m = r.by.mash.pass, n = r.by.normal.pass, g = r.by.good.pass;
      ok(g >= 75 && n >= (N < 20 ? 25 : 40), `${r.name}: 잘하는 봇 ${g}% · 보통 봇 ${n}% · 연타 봇 ${m}% (끝까지 깰 수 있음)`);
      ok(g >= n - 10 && n >= m - 10, `${r.name}: 잘할수록 더 깸 (잘함 ${g} ≥ 보통 ${n} ≥ 연타 ${m})`);
    }
    ok(R[2].by.mash.pass <= 30, `꼼수: 연타 봇 보스① ${R[2].by.mash.pass}% ≤ 30`);
    ok(R[5].by.mash.pass <= 15, `꼼수: 연타 봇 보스② ${R[5].by.mash.pass}% ≤ 15`);
  }
  return { pass, total, out };
}
// brief '난이도 곡선' 표와 나란히 (목표 안 = ✓, 밖 = ✗ + 차이)
function curveReport(R) {
  const L = [], cell = (v, [a, b]) => v == null ? "  -  " : `${String(v).padStart(3)}${v >= a && v <= b ? "✓" : "✗"}`;
  L.push("구간                     | 연타 봇 (목표)   | 보통 봇 (목표)   | 잘하는 봇 (목표) | 보통 시간 (목표) | 보통 피해 (목표) | 보통 영웅별 i/g/s");
  for (const r of R) { const c = r.c, n = r.by.normal;
    L.push(`${r.name.padEnd(20)} | ${cell(r.by.mash.pass, c.mash)} (${c.mash.join("~")}) | ${cell(n.pass, c.normal)} (${c.normal.join("~")}) | ${cell(r.by.good.pass, c.good)} (${c.good.join("~")}) | ${cell(n.tMed, c.t)}s (${c.t.join("~")}) | ${cell(n.dMed, c.d)} (${c.d.join("~")}) | ${HERO_IDS.map(h => n.per[h]).join("/")}`); }
  return L;
}
// ── logic:end
