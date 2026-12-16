// FightShip v3 — 게임 데이터 상수 (Phase 6: legacy.js에서 추출)
// 배·무기·상성·스킬·지도·경제 등 순수 데이터. DOM 없음, 테스트 하네스 호환

// ───────── 상수 ─────────
export const AW = 2000, AH = 3000, DT = 1 / 30;
export const MATCH_T = 420, OT_T = 30, RESPAWN = 4, SPAWN_INV = 1.5, TEAM_N = 3;
export const REINFORCE = { t: 180 };
export const MINION = { t: 30, n: 3, s: "ff", w: "gun", hp: 60 };
export const MINION_POOL = ["ff", "ctr", "skf", "smb", "pt"];
export const TOWER_POS_REL = [[625, 275], [1375, 275]];
export const BOSS_T = 180;
export const BOOST = { t: 5, k: 1.6 };
export const SHIPS = {
  dd: { n: "DD Viper", cls: "구축함", spd: 90, hp: 91, r: 11, sk: "dash", cd: 5, skn: "가속", img: "ship_dd_gen" },
  cr: { n: "CG Sentinel", cls: "순양함", spd: 95, hp: 120, r: 13, sk: "heal", cd: 13, skn: "수리", img: "ship_cr_gen" },
  bb: { n: "BB Ironclad", cls: "전함", spd: 98, hp: 258, r: 16, sk: "wall", cd: 9, skn: "방호", img: "ship_bb_gen" },
  ss: { n: "SS Phantom", cls: "잠수함", spd: 104, hp: 144, r: 11, sk: "dive", cd: 7, skn: "잠항", img: "ship_ss_gen" },
  ff: { n: "FF Arrow", cls: "호위함", spd: 114, hp: 96, r: 11, sk: "dash", cd: 5, skn: "함속 가속", img: "ship_ff_gen" },
  mn: { n: "MN Monitor", cls: "모니터함", spd: 65, hp: 210, r: 15, sk: "wall", cd: 10, skn: "철갑 방호", img: "ship_mn_gen" },
  pt: { n: "PT Hornet", cls: "어뢰정", spd: 136, hp: 66, r: 9, sk: "dash", cd: 4, skn: "함속 가속", img: "ship_pt_gen" },
  bs: { n: "BS Yamato", cls: "초중전함", spd: 48, hp: 288, r: 17, sk: "wall", cd: 12, skn: "철갑 방호", img: "ship_bs_gen" },
  gal: { n: "갈레온", cls: "범선", spd: 72, hp: 180, r: 15, sk: "volley", cd: 11, skn: "측면 일제포", img: "v2_galleon", b: "bb", era: "역사" },
  drak: { n: "드래카르", cls: "롱쉽", spd: 118, hp: 88, r: 10, sk: "dash", cd: 5, skn: "돌격", img: "v2_drakkar", b: "pt", era: "역사" },
  tri: { n: "삼단갈레이", cls: "갈레이", spd: 105, hp: 112, r: 12, sk: "ram", cd: 8, skn: "충각 돌격", img: "v2_trireme", b: "ff", era: "역사" },
  junk: { n: "정크선", cls: "전선", spd: 78, hp: 155, r: 14, sk: "heal", cd: 14, skn: "화포 수리", img: "v2_junk", b: "cr", era: "역사" },
  stlth: { n: "스텔스함", cls: "스텔스 구축함", spd: 108, hp: 95, r: 11, sk: "dive", cd: 6, skn: "레이더 스텔스", img: "v2_stealth", b: "dd", era: "미래" },
  rg: { n: "레일건함", cls: "레일건 전함", spd: 44, hp: 310, r: 18, sk: "wall", cd: 22, skn: "레일건 방벽", img: "v2_railgun", b: "bs", era: "미래" },
  hov: { n: "호버크래프트", cls: "호버 전투함", spd: 125, hp: 102, r: 12, sk: "dash", cd: 4, skn: "에어부스트", img: "ship_hover", b: "pt", era: "미래" },
  gbk: { n: "거북선", cls: "철갑선", spd: 72, hp: 230, r: 15, sk: "wall", cd: 10, skn: "철갑 지붕", img: "v2_turtle", b: "bb", era: "역사" },
  gcor: { n: "유령 해적선", cls: "유령 범선", spd: 100, hp: 120, r: 13, sk: "phase", cd: 10, skn: "유령화", img: "v2_blackpearl", b: "cr", era: "역사" },
  cv: { n: "항공모함", cls: "항공모함", spd: 40, hp: 340, r: 18, sk: "jets", cd: 18, skn: "함재기 출격", img: "v2_carrier", b: "bb", era: "미래" },
  drc: { n: "드론 모함", cls: "드론 모함", spd: 60, hp: 195, r: 16, sk: "jets", cd: 24, skn: "드론 출격", img: "ship_drone", b: "mn", era: "미래" },
  ctr: { n: "초계함", cls: "초계함", spd: 120, hp: 72, r: 9, sk: "dash", cd: 4, skn: "긴급 가속", img: "ship_cutter", b: "pt", era: "미래" },
  skf: { n: "쾌속정", cls: "쾌속정", spd: 142, hp: 54, r: 8, sk: "dash", cd: 3, skn: "부스트", img: "ship_skiff", b: "pt", era: "미래" },
  smb: { n: "삼판", cls: "소형 범선", spd: 108, hp: 78, r: 9, sk: "dash", cd: 5, skn: "돛 가속", img: "ship_sampan", b: "ff", era: "역사" },
};
export const NEW_SHIPS = Object.keys(SHIPS).filter(k => SHIPS[k].b);
export const fillNew = T => { for (const k of NEW_SHIPS) if (T[k] === undefined && T[SHIPS[k].b] !== undefined) T[k] = T[SHIPS[k].b]; return T; };
export const WEAPONS = {
  gun: { n: "127mm Naval Gun", rng: 215, rof: .57, dmg: 3.1, spd: 360, nb: 3, scat: 7, rad: 11 },
  torp: { n: "Heavyweight Torpedo", rng: 245, rof: 1.6, dmg: 25, spd: 210, nb: 2, fan: .24 },
  msl: { n: "Anti-Ship Missile", rng: 205, rof: 1.1, dmg: 3.9, spd: 175, turn: 2.2, nb: 2, fan: .9 },
  mine: { n: "Naval Mine", rng: 170, rof: 1.2, dmg: 42, spd: 0 },
  scatter: { n: "산탄포", rng: 120, rof: .72, dmg: 1.9, spd: 460, nb: 5, fan: .52 },
  coil: { n: "코일건", rng: 295, rof: 2.8, dmg: 24, spd: 560, nb: 1 },
};
export const SHIP_KEYS = ["dd", "cr", "bb", "ss", "ff", "mn", "pt", "bs", "gal", "drak", "tri", "junk", "stlth", "rg", "hov", "drc", "gbk", "gcor", "ctr", "skf", "smb"], WEAP_KEYS = ["gun", "torp", "msl", "mine", "scatter", "coil"];
export const PK = ["gun", "torp", "msl", "mine", "scatter", "coil", "sh", "fm", "shot", "mg", "arc", "snipe", "fish", "clam", "rkt", "laser", "jet", "air", "nuke", "storm", "vol", "flame", "harp", "drone", "plasma", "atorp", "cruise", "cluster", "bomb", "howz", "smoke", "jam", "repd"];
export const MULT = {
  gun: { dd: 1, cr: 1.2, bb: .55, ss: 1.1, ff: 1.0, mn: .6, pt: 1.0, bs: .5 },
  torp: { dd: .8, cr: 1.05, bb: 1.4, ss: .9, ff: .85, mn: 1.3, pt: 1.35, bs: 1.4 },
  msl: { dd: 1.35, cr: 1, bb: 1, ss: .88, ff: 1.25, mn: .82, pt: 1.3, bs: .85 },
  mine: { dd: .8, cr: 1.2, bb: 1.05, ss: 1.7, ff: .75, mn: 1.1, pt: .65, bs: 1.1 },
  scatter: { dd: 1.4, cr: 1.0, bb: .6, ss: 1.0, ff: 1.35, mn: .55, pt: 1.5, bs: .5 },
  coil: { dd: .65, cr: 1.1, bb: 1.5, ss: .75, ff: .7, mn: 1.4, pt: .7, bs: 1.6 },
  sh: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 },
  fm: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 },
  shot: { dd: 1.2, cr: 1, bb: .8, ss: 1, ff: 1.1, mn: .85, pt: 1.2, bs: .75 },
  mg: { dd: 1.15, cr: 1, bb: .7, ss: 1, ff: 1.1, mn: .75, pt: 1.2, bs: .65 },
  arc: { dd: .7, cr: 1, bb: 1.25, ss: 1, ff: .8, mn: 1.2, pt: .75, bs: 1.2 },
  snipe: { dd: 1, cr: 1.15, bb: 1, ss: .8, ff: 1.0, mn: 1.0, pt: 1.0, bs: 1.0 },
  fish: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 },
  clam: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 },
  rkt: { dd: 1.2, cr: 1, bb: .8, ss: 1, ff: 1.1, mn: .85, pt: 1.2, bs: .75 },
  laser: { dd: 1, cr: 1.15, bb: .85, ss: 1, ff: 1.0, mn: .9, pt: 1.0, bs: .85 },
  flame: { dd: 1.15, cr: 1, bb: .85, ss: 1, ff: 1.1, mn: .8, pt: 1.2, bs: .75 }, harp: { dd: 1, cr: 1, bb: .8, ss: 1.2, ff: 1.0, mn: .85, pt: 1.0, bs: .8 },
  drone: { dd: .85, cr: 1, bb: 1, ss: 1.15, ff: .9, mn: 1.0, pt: .9, bs: 1.0 }, plasma: { dd: .85, cr: 1, bb: 1.2, ss: 1, ff: .9, mn: 1.1, pt: .85, bs: 1.2 }, atorp: { dd: .8, cr: 1, bb: 1.1, ss: 1.3, ff: .85, mn: 1.0, pt: 1.3, bs: 1.1 },
  cruise: { dd: .85, cr: 1.2, bb: 1, ss: 1, ff: .85, mn: 1.0, pt: .85, bs: 1.0 }, cluster: { dd: 1.15, cr: 1, bb: .85, ss: 1, ff: 1.1, mn: .8, pt: 1.2, bs: .75 }, bomb: { dd: 1.15, cr: 1, bb: .85, ss: 1, ff: 1.1, mn: .8, pt: 1.15, bs: .8 }, howz: { dd: .7, cr: 1, bb: 1.3, ss: 1, ff: .75, mn: 1.2, pt: .7, bs: 1.3 },
  ram: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 }, vol: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 }, storm: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 },
  jet: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 }, air: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 }, nuke: { dd: 1, cr: 1, bb: 1, ss: 1, ff: 1, mn: 1, pt: 1, bs: 1 },
};
export const VARS = {
  dd: { n: "DD Viper II", hp: 72, ch: 2, cd: 6, sk: "가속 2회 충전" },
  cr: { n: "CG Sentinel R", cd: 16, heal: 16, ally: 12, rad: 110, sk: "주변 아군 동시 수리" },
  bb: { n: "BB Ironclad H", spd: 90, wall: 3.1, sk: "방호 시간 연장" },
  ss: { n: "SS Phantom M", cd: 8, mine: 60, trig: 30, sk: "잠항하며 기뢰 투하" },
  ff: { n: "FF Arrow E", def: .06, spd: 110, sk: "전자전+가속" },
  mn: { n: "MN Monitor X", hp: 160, wall: 3.5, sk: "장갑 시간 연장" },
  pt: { n: "PT Hornet S", spd: 132, ch: 2, cd: 3, sk: "속도 부스트 2회" },
  bs: { n: "BS Musashi", hp: 220, wall: 4.0, sk: "장갑 시간 연장" },
};
export const LEG = {
  ghost: { n: "플라잉 더치맨", c: "dd", cost: 240, hp: 64, spd: 122, def: 0, slot: 2, ws: 1, fire: 1, sk: "phase", cd: 11, skn: "유령화", line: "빠르지만 약함" },
  pan: { n: "판옥선", c: "cr", cost: 270, hp: 165, spd: 74, def: .05, slot: 4, ws: 1, fire: .9, sk: "volley", cd: 12, skn: "현측 일제포", line: "칸 많고 튼튼 · 화력 약함" },
  turtle: { n: "거북선", c: "bb", cost: 320, hp: 180, spd: 80, def: .25, slot: 2, ws: 1, fire: 1, sk: "ram", cd: 9, skn: "충각 돌격", line: "단단하지만 느림" },
  air: { n: "공중지원함", c: "cr", cost: 380, hp: 125, spd: 94, def: .08, slot: 3, ws: 1, fire: .8, sk: "strike", cd: 26, skn: "공중 폭격", line: "긴 쿨타임 폭격" },
  cv: { n: "항공모함", c: "bb", cost: 470, hp: 230, spd: 78, def: .1, slot: 3, ws: 1, fire: .7, sk: "jets", cd: 28, skn: "함재기 출격", line: "전투기가 대신 싸움" },
  black: { n: "블랙쉽", c: "cr", cost: 560, hp: 235, spd: 108, def: .18, slot: 3, ws: 1, fire: 1.2, sk: "storm", cd: 16, skn: "검은 포화", line: "모두 우수 · 사방 포격" },
  nuke: { n: "핵잠수함", c: "ss", cost: 640, hp: 270, spd: 110, def: .24, slot: 1, ws: 0, fire: 1.25, sk: "nuke", cd: 80, skn: "핵 미사일", line: "최강 · 무기 칸 적음" },
  bismarck: { n: "비스마르크", c: "bb", cost: 400, hp: 250, spd: 65, def: .22, slot: 3, ws: 1, fire: 1.12, sk: "volley", cd: 11, skn: "함포 일제포", line: "무적 함선·측면 포격", mk: 1 },
  hood: { n: "후드함", c: "cr", cost: 330, hp: 148, spd: 120, def: .07, slot: 3, ws: 1, fire: 1.08, sk: "dash", cd: 7, skn: "고속 전진", line: "빠르고 강한 순양전함", mk: 1 },
  pearl: { n: "블랙 펄", c: "dd", cost: 265, hp: 68, spd: 146, def: .05, slot: 2, ws: 1, fire: 1.0, sk: "storm", cd: 15, skn: "해적 포격", line: "최고속·사방 포격", mk: 1 },
  enterprise_e: { n: "USS 엔터프라이즈", c: "cr", cost: 450, hp: 195, spd: 86, def: .1, slot: 4, ws: 1, fire: .8, sk: "jets", cd: 26, skn: "전투기 편대", line: "항공모함·칸 4개", mk: 1 },
  titan: { n: "타이탄함", c: "bs", cost: 530, hp: 285, spd: 50, def: .24, slot: 2, ws: 1, fire: 1.3, sk: "strike", cd: 22, skn: "위성 폭격", line: "최강 미래 전함·위성 폭격", mk: 1 },
  leviathan: { n: "레비아탄", c: "ss", cost: 490, hp: 185, spd: 102, def: .17, slot: 2, ws: 0, fire: 1.18, sk: "phase", cd: 10, skn: "심해 위장", line: "심해 괴물·완전 은폐", mk: 1 },
};
export const LEG_KEYS = Object.keys(LEG);
export const SK2 = { turtle: { sk: "wall", cd: 14, n: "철갑 방호" }, air: { sk: "heal", cd: 18, n: "긴급 수리" }, cv: { sk: "strike", cd: 22, n: "공중 폭격" }, black: { sk: "volley", cd: 10, n: "현측 일제포" }, nuke: { sk: "dive", cd: 9, n: "심해 잠항" },
  hood: { sk: "toma", cd: 18, n: "토마호크" }, bismarck: { sk: "wall", cd: 12, n: "철갑 방호" }, enterprise_e: { sk: "heal", cd: 20, n: "함재기 귀환" }, titan: { sk: "wall", cd: 14, n: "초중 방호막" }, leviathan: { sk: "dive", cd: 8, n: "심해 잠항" } };
export const SK2H = { self: 18, ally: 14, rad: 130 };
export const SK2B = { dd: { sk: "torp3", cd: 18, n: "어뢰 연사" }, cr: { sk: "fleet", cd: 25, n: "함대 수리" }, bb: { sk: "ring8", cd: 20, n: "함포 일제포" }, ss: { sk: "depth", cd: 22, n: "어뢰 폭뢰" },
  ff: { sk: "zig", cd: 15, n: "지그재그 돌격" }, mn: { sk: "bigshot", cd: 28, n: "거포 집중포화" }, pt: { sk: "torp5", cd: 14, n: "어뢰 폭풍" }, bs: { sk: "yamato", cd: 35, n: "야마토 포" },
  gal: { sk: "fire2", cd: 20, n: "방화선 발사" }, drak: { sk: "dash2", cd: 16, n: "바이킹 돌격" }, tri: { sk: "ram2", cd: 18, n: "노 연속추진" }, junk: { sk: "burn2", cd: 22, n: "용선 화공" },
  stlth: { sk: "jam2", cd: 20, n: "전자방해" }, gbk: { sk: "burn2", cd: 22, n: "용머리 화포" }, cv: { sk: "swarm2", cd: 24, n: "함재기 대공습" }, gcor: { sk: "ring8", cd: 20, n: "유령 일제포" }, rg: { sk: "beam2", cd: 35, n: "과충전포" }, hov: { sk: "rush2", cd: 15, n: "수면 질주" }, drc: { sk: "swarm2", cd: 30, n: "드론 폭격대" },
  ctr: { sk: "torp3", cd: 16, n: "어뢰 연사" }, skf: { sk: "zig", cd: 12, n: "지그재그 돌진" }, smb: { sk: "torp3", cd: 18, n: "어뢰 연사" } };
export const sk2Of = sh => sh.L ? SK2[sh.L] : SK2B[sh.s];
export const LSK = { phase: { t: 2.5, k: 1.35 }, volley: { n: 8, dmg: 9, rad: 26, r0: 110, r1: 175, T: .8 }, ram: { t: 1, k: 2.4, dmg: 30, push: 46 },
  strike: { rng: 420, warn: 1.2, len: 190, w: 40, dmg: 28, n: 5 }, jets: { n: 3, life: 14, spd: 190, rng: 420, hit: 70, dmg: 3.6, rof: .9, orbit: 70 },
  storm: { n: 16, spd: 380, rng: 200, dmg: 7, core: 75, coreD: 12 }, toma: { rng: 680, spd: 240, turn: 2.8, dmg: 42, life: 4.4 },
  torp3: { n: 3, fan: .26, spdK: 1.2, dmgK: 1.25 }, torp5: { n: 5, fan: .55, spdK: 1.15, dmgK: 1 }, fleet: { rad: 150, k: .35 },
  ring8: { n: 8, r: 150, dmg: 14, rad: 30, T: .9 }, depth: { n: 8, r0: 55, r1: 125, dmg: 16, rad: 34 }, zig: { t: 1.6, sw: .2, turn: .55 },
  bigshot: { rng: 430, dmg: 70, rad: 36, T: 1.1 }, yamato: { len: 720, w: 26, dmg: 60, life: .9 },
  fire2: { n: 9, fan: 1, r0: 100, r1: 200, dmg: 12, rad: 34, T: .75 }, dash2: { t: 2 }, ram2: { t: 2.6 }, burn2: { n: 12, r: 115, dmg: 11, rad: 32 },
  jam2: { rad: 260, t: 4 }, beam2: { len: 940, w: 16, dmg: 75, life: .8 }, rush2: { t: 1.8 }, swarm2: { n: 10 },
  nuke: { rng: 760, warn: 2, rad: 220, dmg: 95, edge: .55, delay: 18 } };
export const shipName = (s, v, L) => L ? LEG[L].n : v ? VARS[s].n : SHIPS[s].n;
export const CLASS = { fight: { n: "전투함", c: "#ff8a7a", ic: "swords" }, scout: { n: "정찰함", c: "#5ad8ff", ic: "eye" }, gunner: { n: "포격함", c: "#ffb85c", ic: "target" },
  support: { n: "지원함", c: "#7dff9a", ic: "wrench" }, sub: { n: "잠수함", c: "#b3a6ff", ic: "eye-off" }, air: { n: "항공함", c: "#ffe066", ic: "jet" } };
export const SHIP_CLASS = { dd: "scout", cr: "support", bb: "fight", ss: "sub", ff: "scout", mn: "fight", pt: "scout", bs: "gunner", dd2: "scout", cr2: "support", bb2: "fight", ss2: "sub", ff2: "scout", mn2: "fight", pt2: "scout", bs2: "gunner",
  ghost: "scout", pan: "gunner", turtle: "fight", air: "air", cv: "air", black: "gunner", nuke: "sub",
  bismarck: "fight", hood: "scout", pearl: "scout", enterprise_e: "air", titan: "gunner", leviathan: "sub",
  ctr: "scout", skf: "scout", smb: "scout" };
export const classKey = (s, v, L) => SHIP_CLASS[L || s + (v ? "2" : "")];
export const classOf = (s, v, L) => CLASS[classKey(s, v, L)];
// fillNew: 새 배 상성·클래스 채우기 (모듈 로드 시 실행)
for (const w of Object.keys(MULT)) fillNew(MULT[w]); fillNew(SHIP_CLASS);
export const VAR_KEYS = SHIP_KEYS.filter(k => VARS[k]);
export const PICK_SHIPS = ["dd", "ff", "bb", "ss"], PICK_OPEN = new Set(["dd", "ff", "bb", "ss"]);
export const SHIP_PRICE = { gbk: 300, gcor: 300, dd: 350, bb: 450, stlth: 550, rg: 600, cv: 1400 };
export const SHIP_THUMB = { gal: "v2t_galleon", drak: "v2t_drakkar", gbk: "v2t_turtle", gcor: "v2t_blackpearl", tri: "v2t_trireme", junk: "v2t_junk", dd: "v2t_destroyer", bb: "v2t_battleship", stlth: "v2t_stealth", rg: "v2t_railgun", cv: "v2t_carrier", ff: "ship_ff", ss: "ship_submarine" };
export const SHIP_TONE = { gal: "gold", drak: "gold", gbk: "gold", gcor: "gold", tri: "gold", junk: "gold", dd: "iron", bb: "iron", stlth: "iron", rg: "iron", cv: "iron", ff: "iron", ss: "iron" };
export const SHIP_DEFAULT_W = { dd: "msl", cr: "gun", bb: "torp", ss: "mine", ff: "msl", mn: "torp", pt: "torp", bs: "coil" };
Object.assign(SHIP_DEFAULT_W, { gal: "gun", drak: "torp", tri: "scatter", junk: "gun", stlth: "msl", rg: "coil", hov: "msl", drc: "torp", gbk: "gun", gcor: "scatter", cv: "msl", ctr: "scatter", skf: "torp", smb: "gun" });
export const skOf = sh => sh.L ? LEG[sh.L].sk : SHIPS[sh.s].sk;
export const wsOf = sh => sh.L ? LEG[sh.L].ws : 1;
export const SKILL = { dash: { t: 1.2, k: 2.2 }, heal: { hp: 20 },
  wall: { t: 2.5, k: .3 }, dive: { t: 3, k: .8, regen: 2 } };
export const SUB = { far: 165, reveal: 1.6 };
export const SMOKE_NEAR = 60;
export const MINE = { lead: .7, fly: .45, arm: 1.2, life: 5, trig: 30, rad: 40, max: 1, teamMax: 2 };
export const PREF = { gun: 150, torp: 200, msl: 190, mine: 135 };
export const comboKey = lo => lo.s + "-" + lo.w;
export const COMBOS = []; for (const s of SHIP_KEYS) for (const w of WEAP_KEYS) COMBOS.push({ s, w });

// ───────── 지도 ─────────
export const MID = { x: AW / 2, y: AH / 2 };
export const sym = list => list.concat(list.filter(a => !(a[0] === MID.x && a[1] === MID.y)).map(a => [AW - a[0], AH - a[1]].concat(a.slice(2))));
export const FORT_AT = [[800, 1985], [420, 1600], [800, 1200], [1180, 800], [800, 415], [280, 1200], [1320, 1200]];
export const ISLES = sym([[800, 1200, 28, 28], [800, 1985, 26, 26], [420, 1600, 24, 22], [280, 1200, 20, 18],
  [672, 1545, 66, 28], [928, 1545, 66, 28],
  [1255, 1975, 62, 26], [1460, 1745, 66, 28], [1215, 1660, 48, 22], [1430, 1430, 54, 24],
  [195, 2030, 56, 22], [170, 1340, 42, 16], [575, 1330, 34, 14], [1035, 2185, 38, 16],
  [400, 560, 54, 22], [1200, 560, 54, 22]]);
export const ROCKS = sym([[525, 1880, 18], [1100, 1340, 16], [300, 1455, 20], [985, 1790, 15], [705, 1385, 16], [640, 2090, 14], [1325, 1555, 14]]);
export const REEFS = sym([[325, 1820, 95], [1235, 1245, 85], [1110, 1880, 60]]);
const CUR0 = [[55, 1300, 175, 2200, 0, -34], [1000, 1250, 1150, 1480, 30, 0]];
export const CURRENTS = CUR0.concat(CUR0.map(c => [AW - c[2], AH - c[3], AW - c[0], AH - c[1], -c[4], -c[5]]));
export const WHIRLS = sym([[505, 1215, 66, 24]]);
export const OBST = ISLES.concat(ROCKS.map(r => [r[0], r[1], r[2], 4]));
export const FORT = { cap: 150, capT: 2.5, rng: 300, rof: 1.5, dmg: 7, mspd: 165, turn: 2.1, life: 2.6, nz: 220, nRof: 1.3, nDmg: 6, nRad: 26, nT: 1.35, nH: 120, nB: 3, nSpread: 34, lock: 30, homeRof: .85, homeDmg: 9, homeRng: 340, relock: 20, exposedRng: 300, contK: .5, fwdLostRespawn: 4, pushT: 90, pushCap: 1.5 };
export const HOME = [0, 4], HOMES_OF = t => t === 0 ? 0 : 4;
export const CRATE_SPOTS = sym([[560, 1450], [205, 1700], [1040, 1760], [800, 1395], [1310, 1255]]);
export const CRATE = { first: 6, every: 11, max: 4, r: 14, rep: 40, pow: 8, powK: .6 };
export const VIS = { ship: 520, fort: 420 };
export const REPAIR = { at: [[560, 2240], [1040, 160]], r: 55, hps: 14 };
export const POSTS = sym([[1180, 1440], [1000, 1660]]);
export const POST = { r: 70, capT: 3, every: 4, g: 2, cenEvery: 2, cenG: 1 };
export const MARKETS = sym([[130, 1150], [800, 900], [400, 1750]]), MARKET = { r: 90 };
export const CENTER = { first: 60, every: 180, warn: 8, at: [[720, 1200], [880, 1200]], gold: 150, ally: 60, elite: 15 };
export const CR_K = ["rep", "pow", "gold", "elite"];

// ───────── 경제·상점 ─────────
export const ECON = { start: 105, perSec: 1.0, kill: 40, assist: 18, assistT: 4, cap: 30, crate: 10, bAt: 3, bBase: 30, bStep: 10, bMax: 60, cbGap: 3, cbK: 1.3, sell: .6, dock: 160, magicAt: 60, remote: 1.25, near: 350 };
export const SUBW = {
  shot: { cost: 150, cls: "short", rng: 130, rof: 1.1, dmg: 2.3, nb: 5, fan: .42, spd: 420 },
  mg: { cost: 120, cls: "mid", rng: 180, rof: .22, dmg: 1.25, spd: 400 },
  arc: { cost: 170, cls: "long", rng: 320, min: 120, rof: 2.2, dmg: 24, rad: 30, T: 1.25, H: 170 },
  snipe: { cost: 180, cls: "long", rng: 260, rngMax: 380, chg: 3.5, d0: 7, d1: 22, spd: 600, kb: 140 },
  fish: { cost: 250, cls: "magic", magic: 1, rng: 230, rof: 8, warn: .5, d: [14, 9, 6], hop: 110, slow: .6, slowK: .6 },
  clam: { cost: 220, cls: "magic", magic: 1, rng: 220, rof: 9.5, warn: .5, rad: 90, t: 2.5, pull: 55 },
  rkt: { cost: 140, cls: "short", rng: 150, rof: 1.6, dmg: 3.4, nb: 4, fan: .3, spd: 330 },
  laser: { cost: 185, cls: "mid", rng: 200, rof: 2.8, dur: .5, tickT: .1, dmg: 1.5 },
  flame: { cost: 150, cls: "short", rng: 115, rof: 1.8, dur: .8, tickT: .2, dmg: 1.6, cone: .55, burn: 2.5, bps: 1.6 },
  harp: { cost: 130, cls: "short", rng: 170, rof: 3, dmg: 10, spd: 430, tow: .8, pull: 140, stop: 46 },
  drone: { cost: 190, cls: "mid", rng: 240, rof: 9, n: 2, life: 7, spd: 160, hit: 110, dmg: 1.3, frof: .55, leash: 420, orbit: 55 },
  plasma: { cost: 170, cls: "mid", rng: 215, rof: 2.7, dmg: 8.5, spd: 240, r: 9, pierce: .7 },
  atorp: { cost: 160, cls: "mid", rng: 230, rof: 3.4, dmg: 8.5, spd: 150, turn: 1.6, life: 2.2, deep: 1 },
  cruise: { cost: 210, cls: "long", rng: 430, min: 140, rof: 5, dmg: 15, spd: 210, turn: 2.4, bend: .9, straight: .55, life: 3.6, far: 1 },
  cluster: { cost: 180, cls: "long", rng: 340, min: 130, rof: 3, T: 1.35, H: 190, n: 6, dmg: 6.5, rad: 15, spread: 55, bT: .35 },
  howz: { cost: 190, cls: "long", rng: 560, min: 220, rof: 3.8, dmg: 34, rad: 28, T: 2.6, H: 420, far: 1 },
  smoke: { cost: 220, cls: "magic", magic: 1, sup: 1, rng: 200, rof: 12, rad: 95, t: 5 },
  jam: { cost: 240, cls: "magic", magic: 1, sup: 1, rng: 240, rof: 10, rad: 170, t: 3.5 },
  sonar: { cost: 200, cls: "magic", magic: 1, sup: 1, rng: 320, rof: 7.5, mark: 4, amp: .15 },
  repd: { cost: 260, cls: "magic", magic: 1, sup: 1, rng: 240, rof: 11, heal: 12, t: 3, spd: 220 },
};
export const JAMMABLE = new Set(["msl", "fm", "cruise"]);
export const SUB_KEYS = Object.keys(SUBW);
export const MODS = {
  whale: { cost: 140, dr: .08 },
  bubble: { cost: 150, regen: 7 },
  dolphin: { cost: 130, spd: .08 },
  wind: { cost: 130, cd: .2 },
  barnacle: { cost: 140, wait: 7, hps: .5 },
  aa: { cost: 160, every: 3, rng: 105, n: 1 },
  sboost: { cost: 150, at: .35, t: 3, cut: .45, every: 22 },
  cap: { cost: 130, cut: .3, gap: .5 },
  buoy: { cost: 110, far: 260, smoke: 120 },
  foam: { cost: 110, k: .35 },
  afterb: { cost: 120, t: 1.5, k: 1.35, every: 6 },
  mag: { cost: 140, k: .82 },
  plate: { cost: 150, hp: .12 },
  salvage: { cost: 120, k: .4 },
  fcs: { cost: 160, k: .08 },
};
export const MOD_KEYS = Object.keys(MODS);
export const HULL = [null, { slots: 2, hp: 0, spd: 0 }, { cost: 170, slots: 3, hp: .08, spd: 0 }, { cost: 280, slots: 4, hp: .06, spd: .04 }];
export const CAPS = { hp: .35, spd: .2, dr: .4, rof: .2, cd: .3 };
export const SHOP_WHY = ["", "away", "poor", "dup", "full", "max", "early", "magic1", "bad", "seq"];
