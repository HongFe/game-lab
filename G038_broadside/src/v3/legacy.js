// FightShip v3 — legacy.js (Phase 1: 기존 코드 + core/ import)
// 원본: src/_frozen/template_v2.9_frozen.html

import { STEP_MAX } from "./core/types.js";
import { CAMK, makeCam, camFit, camP, camU, camFw, camInput, camFollow, CAM } from "./core/camera.js";
import { state } from "./core/state.js";
// import { stick, keys } from "./core/input.js";  // Phase 2
// import { STEP_MAX } from "./core/engine.js";     // Phase 2

"use strict";
// ── logic:start ── (규칙·전투·봇·리그·통신 규약: DOM 없음, node 단위 테스트가 이 구간만 떼어 돌린다)
// ───────── 상수 ─────────
const AW = 2000, AH = 3000, DT = 1 / 30;           // v2.5 맵 확장(1600×2400→2000×3000, 약 56% 넓어짐) · 시뮬레이션 30Hz
const MATCH_T = 420, OT_T = 30, RESPAWN = 4, SPAWN_INV = 1.5, TEAM_N = 3;
const REINFORCE = { t: 180 };   // v1.3 3분마다 강화 지원 전함 출격
const MINION = { t: 30, n: 3, s: "ff", w: "gun", hp: 60 };   // v1.5 30초마다 초계정 웨이브
const MINION_POOL = ["ff", "ctr", "skf", "smb", "pt"];   // v2.5 웨이브 소형 함선 풀
const TOWER_POS_REL = [[625, 275], [1375, 275]];               // v2.5 기지 포탑 — 맵 확장에 맞춰 비율 유지
const BOSS_T = 180;   // v1.6 첫 REINFORCE와 동시, 팀당 기함 1척 (1회만)
const BOOST = { t: 5, k: 1.6 };                    // 부활 직후 항진: 5초 동안 1.6배(쏘거나 맞으면 끝) — 넓은 바다에서 전장 복귀
const SHIPS = {
  dd: { n: "DD Viper", cls: "구축함", spd: 90, hp: 91, r: 11, sk: "dash", cd: 5, skn: "가속" },
  cr: { n: "CG Sentinel", cls: "순양함", spd: 95, hp: 120, r: 13, sk: "heal", cd: 13, skn: "수리" },
  bb: { n: "BB Ironclad", cls: "전함", spd: 98, hp: 258, r: 16, sk: "wall", cd: 9, skn: "방호" },
  ss: { n: "SS Phantom", cls: "잠수함", spd: 104, hp: 144, r: 11, sk: "dive", cd: 7, skn: "잠항" },
  ff: { n: "FF Arrow", cls: "호위함", spd: 114, hp: 96, r: 11, sk: "dash", cd: 5, skn: "함속 가속" },   // v1.1 새 배: 호위함(빠른 경비함) · 모니터함(느리고 단단)
  mn: { n: "MN Monitor", cls: "모니터함", spd: 65, hp: 210, r: 15, sk: "wall", cd: 10, skn: "철갑 방호" },
  pt: { n: "PT Hornet", cls: "어뢰정", spd: 136, hp: 66, r: 9, sk: "dash", cd: 4, skn: "함속 가속" },   // v1.3 어뢰정(극속·취약) · 초중전함(느리고 최대 HP)
  bs: { n: "BS Yamato", cls: "초중전함", spd: 48, hp: 288, r: 17, sk: "wall", cd: 12, skn: "철갑 방호" },
  // v2.0 역사 배 4종 · 미래 배 4종 — 그림(img) 스프라이트로 그린다. b = 표(상성·외형 치수·기본 무기)를 빌려 오는 기준 함종
  gal: { n: "갈레온", cls: "범선", spd: 72, hp: 180, r: 15, sk: "volley", cd: 11, skn: "측면 일제포", img: "v2_galleon", b: "bb", era: "역사" },
  drak: { n: "드래카르", cls: "롱쉽", spd: 118, hp: 88, r: 10, sk: "dash", cd: 5, skn: "돌격", img: "v2_drakkar", b: "pt", era: "역사" },
  tri: { n: "삼단갈레이", cls: "갈레이", spd: 105, hp: 112, r: 12, sk: "ram", cd: 8, skn: "충각 돌격", img: "v2_trireme", b: "ff", era: "역사" },
  junk: { n: "정크선", cls: "전선", spd: 78, hp: 155, r: 14, sk: "heal", cd: 14, skn: "화포 수리", img: "v2_junk", b: "cr", era: "역사" },
  stlth: { n: "스텔스함", cls: "스텔스 구축함", spd: 108, hp: 95, r: 11, sk: "dive", cd: 6, skn: "레이더 스텔스", img: "v2_stealth", b: "dd", era: "미래" },
  rg: { n: "레일건함", cls: "레일건 전함", spd: 44, hp: 310, r: 18, sk: "wall", cd: 22, skn: "레일건 방벽", img: "v2_railgun", b: "bs", era: "미래" },
  hov: { n: "호버크래프트", cls: "호버 전투함", spd: 125, hp: 102, r: 12, sk: "dash", cd: 4, skn: "에어부스트", img: "ship_hover", b: "pt", era: "미래" },
  gbk: { n: "거북선", cls: "철갑선", spd: 72, hp: 230, r: 15, sk: "wall", cd: 10, skn: "철갑 지붕", img: "v2_turtle", b: "bb", era: "역사" },   // v2.0.1 지시 #158 시작 함선
  gcor: { n: "유령 해적선", cls: "유령 범선", spd: 100, hp: 120, r: 13, sk: "phase", cd: 10, skn: "유령화", img: "v2_blackpearl", b: "cr", era: "역사" },   // 지시 '블랙펄' = 영화 속 배 이름이라 원작 이름 금지 규칙으로 일반 이름
  cv: { n: "항공모함", cls: "항공모함", spd: 40, hp: 340, r: 18, sk: "jets", cd: 18, skn: "함재기 출격", img: "v2_carrier", b: "bb", era: "미래" },   // v2.0.4 지시 #162: 체력 최고·속도 최저, 함재기 공격
  drc: { n: "드론 모함", cls: "드론 모함", spd: 60, hp: 195, r: 16, sk: "jets", cd: 24, skn: "드론 출격", img: "ship_drone", b: "mn", era: "미래" },
  // v2.5 소형 함선 3종 추가
  ctr: { n: "초계함", cls: "초계함", spd: 120, hp: 72, r: 9, sk: "dash", cd: 4, skn: "긴급 가속", img: "ship_cutter", b: "pt", era: "미래" },
  skf: { n: "쾌속정", cls: "쾌속정", spd: 142, hp: 54, r: 8, sk: "dash", cd: 3, skn: "부스트", img: "ship_skiff", b: "pt", era: "미래" },
  smb: { n: "삼판", cls: "소형 범선", spd: 108, hp: 78, r: 9, sk: "dash", cd: 5, skn: "돛 가속", img: "ship_sampan", b: "ff", era: "역사" },
};
const NEW_SHIPS = Object.keys(SHIPS).filter(k => SHIPS[k].b);   // v2.0
const fillNew = T => { for (const k of NEW_SHIPS) if (T[k] === undefined && T[SHIPS[k].b] !== undefined) T[k] = T[SHIPS[k].b]; return T; };
const WEAPONS = {
  gun: { n: "127mm Naval Gun", rng: 215, rof: .57, dmg: 3.1, spd: 360, nb: 3, scat: 7, rad: 11 },   // 곡사 3발: 떨어질 자리에 원이 보이고, 그 자리를 벗어나면 피한다
  torp: { n: "Heavyweight Torpedo", rng: 245, rof: 1.6, dmg: 25, spd: 210, nb: 2, fan: .24 },   // v0.4 줄다리기 재조정(아래 brief 구현 메모)
  msl: { n: "Anti-Ship Missile", rng: 205, rof: 1.1, dmg: 3.9, spd: 175, turn: 2.2, nb: 2, fan: .9 },   // 2발이 양옆으로 벌어졌다 돌아 들어온다
  mine: { n: "Naval Mine", rng: 170, rof: 1.2, dmg: 42, spd: 0 },   // v0.4 연사 1→1.3초(줄다리기 등대 방어가 너무 쉬움)
  scatter: { n: "산탄포", rng: 120, rof: .72, dmg: 1.9, spd: 460, nb: 5, fan: .52 },   // v1.1 새 주무기: 근거리 산탄 5발 부채꼴
  coil: { n: "코일건", rng: 295, rof: 2.8, dmg: 24, spd: 560, nb: 1 },   // 초장거리 단발 고속탄
};
const SHIP_KEYS = ["dd", "cr", "bb", "ss", "ff", "mn", "pt", "bs", "gal", "drak", "tri", "junk", "stlth", "rg", "hov", "drc", "gbk", "gcor", "ctr", "skf", "smb"], WEAP_KEYS = ["gun", "torp", "msl", "mine", "scatter", "coil"];   // v2.5 소형 함선 3종 추가
const PK = ["gun", "torp", "msl", "mine", "scatter", "coil", "sh", "fm", "shot", "mg", "arc", "snipe", "fish", "clam", "rkt", "laser", "jet", "air", "nuke", "storm", "vol", "flame", "harp", "drone", "plasma", "atorp", "cruise", "cluster", "bomb", "howz", "smoke", "jam", "repd"];   // v0.7 새 무기 12종 탄은 뒤에 붙임(앞 번호 그대로)   // v0.6: 새 무기·전설 배 스킬 탄은 뒤에 붙임   // v0.4: 보조 무기 6종은 뒤에 붙임(앞 번호 그대로)   // 투사체 종류(상태 압축 번호): 무기 4 + 중립 포대 포탄(sh) + 점령 포대 미사일(fm)
// 상성(가위바위보): 무기 × 배 피해 배수. 각 무기는 배 하나에 강하고(≥1.2) 하나에 약하다(≤0.85). 포대 탄은 모두 1
const MULT = {
  gun: { dd: 1, cr: 1.2, bb: .55, ss: 1.1, ff: 1.0, mn: .6, pt: 1.0, bs: .5 },
  torp: { dd: .8, cr: 1.05, bb: 1.4, ss: .9, ff: .85, mn: 1.3, pt: 1.35, bs: 1.4 },
  msl: { dd: 1.35, cr: 1, bb: 1, ss: .88, ff: 1.25, mn: .82, pt: 1.3, bs: .85 },
  mine: { dd: .8, cr: 1.2, bb: 1.05, ss: 1.7, ff: .75, mn: 1.1, pt: .65, bs: 1.1 },
  scatter: { dd: 1.4, cr: 1.0, bb: .6, ss: 1.0, ff: 1.35, mn: .55, pt: 1.5, bs: .5 },   // v1.1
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
// 변형 배(덤덤항 조선대, 조개돈으로 산다): 기본 배와 스킬 하나만 다르고 더 세지 않다(맞바꾼 것이 있음) — brief 4절 · world.md
const VARS = {
  dd: { n: "DD Viper II", hp: 72, ch: 2, cd: 6, sk: "가속 2회 충전" },
  cr: { n: "CG Sentinel R", cd: 16, heal: 16, ally: 12, rad: 110, sk: "주변 아군 동시 수리" },
  bb: { n: "BB Ironclad H", spd: 90, wall: 3.1, sk: "방호 시간 연장" },
  ss: { n: "SS Phantom M", cd: 8, mine: 60, trig: 30, sk: "잠항하며 기뢰 투하" },
  ff: { n: "FF Arrow E", def: .06, spd: 110, sk: "전자전+가속" },   // v1.1 새 변형: 호위함 전자전 사양
  mn: { n: "MN Monitor X", hp: 160, wall: 3.5, sk: "장갑 시간 연장" },   // 모니터함 장갑 강화 사양
  pt: { n: "PT Hornet S", spd: 132, ch: 2, cd: 3, sk: "속도 부스트 2회" },   // v1.3 어뢰정 스피드 사양
  bs: { n: "BS Musashi", hp: 220, wall: 4.0, sk: "장갑 시간 연장" },   // 초중전함 장갑 강화 사양
};
// v0.6 전설 배(판 안 조선소에서 크레딧으로 산다 — 기지 부두·맵 시장). c = 바탕 함종(상성·물리), 가격이 오를수록 강하다:
//   중저가 = 장단점이 뚜렷한 옆 선택(빠르지만 약함 · 칸 많지만 화력 약함 · 단단하지만 느림), 특수 = 쿨타임 긴 공중 지원, 최고가 = 모든 능력치 우수 + 광역 스킬
//   slot = 모듈 칸(기본 배 2) · ws = 보조 무기 칸(기본 1) · fire = 무기 피해 배수 · def = 받는 피해 감소
const LEG = {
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
const LEG_KEYS = Object.keys(LEG);
// 전설 배 스킬 수치: 유령화(투명·탄 통과·빠르게) · 현측 일제포(양옆 곡사 8발) · 충각 돌격(돌진 + 부딪힌 적 피해·밀어냄) · 공중 폭격(예고 뒤 줄 폭격)
//   함재기(전투기 3대가 날아다니며 공격, CIWS 에 격추) · 검은 포화(사방 16발 + 가운데 충격) · 핵 미사일(화면 어두워짐 → 바닥 원 예고 → 큰 폭발)
// v1.0 좋은 배(값 320 이상)는 두 번째 스킬을 가진다(사용자 2026-12-04). 기존 스킬 동작을 다시 써서 규칙이 늘지 않게
const SK2 = { turtle: { sk: "wall", cd: 14, n: "철갑 방호" }, air: { sk: "heal", cd: 18, n: "긴급 수리" }, cv: { sk: "strike", cd: 22, n: "공중 폭격" }, black: { sk: "volley", cd: 10, n: "현측 일제포" }, nuke: { sk: "dive", cd: 9, n: "심해 잠항" },
  hood: { sk: "toma", cd: 18, n: "토마호크" }, bismarck: { sk: "wall", cd: 12, n: "철갑 방호" }, enterprise_e: { sk: "heal", cd: 20, n: "함재기 귀환" }, titan: { sk: "wall", cd: 14, n: "초중 방호막" }, leviathan: { sk: "dive", cd: 8, n: "심해 잠항" } };
const SK2H = { self: 18, ally: 14, rad: 130 };
// v1.9 일반 배(변형 포함) 필살기 — 전설 배는 위 SK2(전설 배가 우선)
const SK2B = { dd: { sk: "torp3", cd: 18, n: "어뢰 연사" }, cr: { sk: "fleet", cd: 25, n: "함대 수리" }, bb: { sk: "ring8", cd: 20, n: "함포 일제포" }, ss: { sk: "depth", cd: 22, n: "어뢰 폭뢰" },
  ff: { sk: "zig", cd: 15, n: "지그재그 돌격" }, mn: { sk: "bigshot", cd: 28, n: "거포 집중포화" }, pt: { sk: "torp5", cd: 14, n: "어뢰 폭풍" }, bs: { sk: "yamato", cd: 35, n: "야마토 포" },
  gal: { sk: "fire2", cd: 20, n: "방화선 발사" }, drak: { sk: "dash2", cd: 16, n: "바이킹 돌격" }, tri: { sk: "ram2", cd: 18, n: "노 연속추진" }, junk: { sk: "burn2", cd: 22, n: "용선 화공" },   // v2.0
  stlth: { sk: "jam2", cd: 20, n: "전자방해" }, gbk: { sk: "burn2", cd: 22, n: "용머리 화포" }, cv: { sk: "swarm2", cd: 24, n: "함재기 대공습" }, gcor: { sk: "ring8", cd: 20, n: "유령 일제포" }, rg: { sk: "beam2", cd: 35, n: "과충전포" }, hov: { sk: "rush2", cd: 15, n: "수면 질주" }, drc: { sk: "swarm2", cd: 30, n: "드론 폭격대" },
  ctr: { sk: "torp3", cd: 16, n: "어뢰 연사" }, skf: { sk: "zig", cd: 12, n: "지그재그 돌진" }, smb: { sk: "torp3", cd: 18, n: "어뢰 연사" } };   // v2.5 소형 함선 필살기
const sk2Of = sh => sh.L ? SK2[sh.L] : SK2B[sh.s];   // 긴급 수리: 나 +18 · 둘레 아군 +14
const LSK = { phase: { t: 2.5, k: 1.35 }, volley: { n: 8, dmg: 9, rad: 26, r0: 110, r1: 175, T: .8 }, ram: { t: 1, k: 2.4, dmg: 30, push: 46 },
  strike: { rng: 420, warn: 1.2, len: 190, w: 40, dmg: 28, n: 5 }, jets: { n: 3, life: 14, spd: 190, rng: 420, hit: 70, dmg: 3.6, rof: .9, orbit: 70 },
  storm: { n: 16, spd: 380, rng: 200, dmg: 7, core: 75, coreD: 12 }, toma: { rng: 680, spd: 240, turn: 2.8, dmg: 42, life: 4.4 },
  // v1.9 일반 배 필살기(두 번째 스킬) 8종
  torp3: { n: 3, fan: .26, spdK: 1.2, dmgK: 1.25 }, torp5: { n: 5, fan: .55, spdK: 1.15, dmgK: 1 }, fleet: { rad: 150, k: .35 },
  ring8: { n: 8, r: 150, dmg: 14, rad: 30, T: .9 }, depth: { n: 8, r0: 55, r1: 125, dmg: 16, rad: 34 }, zig: { t: 1.6, sw: .2, turn: .55 },
  bigshot: { rng: 430, dmg: 70, rad: 36, T: 1.1 }, yamato: { len: 720, w: 26, dmg: 60, life: .9 },
  // v2.0 새 배 필살기
  fire2: { n: 9, fan: 1, r0: 100, r1: 200, dmg: 12, rad: 34, T: .75 }, dash2: { t: 2 }, ram2: { t: 2.6 }, burn2: { n: 12, r: 115, dmg: 11, rad: 32 },
  jam2: { rad: 260, t: 4 }, beam2: { len: 940, w: 16, dmg: 75, life: .8 }, rush2: { t: 1.8 }, swarm2: { n: 10 },
  nuke: { rng: 760, warn: 2, rad: 220, dmg: 95, edge: .55, delay: 18 } };
const shipName = (s, v, L) => L ? LEG[L].n : v ? VARS[s].n : SHIPS[s].n;
// v0.8 지시 #104-2 배 클래스(역할): 상성·물리 함종(SHIPS.cls 구축함·순양함·전함·잠수함)과 따로, 화면에서 역할을 한눈에 — 색 테마 · 고유 능력(배마다 스킬 1개 이상)
const CLASS = { fight: { n: "전투함", c: "#ff8a7a", ic: "swords" }, scout: { n: "정찰함", c: "#5ad8ff", ic: "eye" }, gunner: { n: "포격함", c: "#ffb85c", ic: "target" },
  support: { n: "지원함", c: "#7dff9a", ic: "wrench" }, sub: { n: "잠수함", c: "#b3a6ff", ic: "eye-off" }, air: { n: "항공함", c: "#ffe066", ic: "jet" } };
const SHIP_CLASS = { dd: "scout", cr: "support", bb: "fight", ss: "sub", ff: "scout", mn: "fight", pt: "scout", bs: "gunner", dd2: "scout", cr2: "support", bb2: "fight", ss2: "sub", ff2: "scout", mn2: "fight", pt2: "scout", bs2: "gunner",
  ghost: "scout", pan: "gunner", turtle: "fight", air: "air", cv: "air", black: "gunner", nuke: "sub",
  bismarck: "fight", hood: "scout", pearl: "scout", enterprise_e: "air", titan: "gunner", leviathan: "sub",
  ctr: "scout", skf: "scout", smb: "scout" };   // v2.5 소형 함선
const classKey = (s, v, L) => SHIP_CLASS[L || s + (v ? "2" : "")];
const classOf = (s, v, L) => CLASS[classKey(s, v, L)];
for (const w of Object.keys(MULT)) fillNew(MULT[w]); fillNew(SHIP_CLASS);   // v2.0 새 배는 기준 함종의 상성·클래스
const VAR_KEYS = SHIP_KEYS.filter(k => VARS[k]);   // 변형 배가 있는 함종(새 배 8종은 없음)
// v2.0.1 지시 #158 출전 준비: 시작 4척(갈레온·드래카르·거북선·유령 해적선)만 고를 수 있고 6척은 잠금 표시. 카드 그림 = v2 스프라이트(정사각), 테두리 = 황금여명(amber) / 철의황혼(보라 네온)
const PICK_SHIPS = ["dd", "ff", "bb", "ss"], PICK_OPEN = new Set(["dd", "ff", "bb", "ss"]);   // v2.1 사용자 요청: 기본 4척(구축함·호위함·전함·잠수함)만 선택, 모두 무료 개방
const SHIP_PRICE = { gbk: 300, gcor: 300, dd: 350, bb: 450, stlth: 550, rg: 600, cv: 1400 };   // 나머지는 메달로 구매(save.ships 에 기록, 새 필드)
const shipOpen = k => PICK_OPEN.has(k) || !!(save.ships && save.ships[k]);
const SHIP_THUMB = { gal: "v2t_galleon", drak: "v2t_drakkar", gbk: "v2t_turtle", gcor: "v2t_blackpearl", tri: "v2t_trireme", junk: "v2t_junk", dd: "v2t_destroyer", bb: "v2t_battleship", stlth: "v2t_stealth", rg: "v2t_railgun", cv: "v2t_carrier", ff: "ship_ff", ss: "ship_submarine" };   // v2.1 ff·ss 썸네일 추가
const SHIP_TONE = { gal: "gold", drak: "gold", gbk: "gold", gcor: "gold", tri: "gold", junk: "gold", dd: "iron", bb: "iron", stlth: "iron", rg: "iron", cv: "iron", ff: "iron", ss: "iron" };   // v2.1 ff·ss 추가
const SHIP_DEFAULT_W = { dd: "msl", cr: "gun", bb: "torp", ss: "mine", ff: "msl", mn: "torp", pt: "torp", bs: "coil" };   // v1.5 배별 기본 무기
Object.assign(SHIP_DEFAULT_W, { gal: "gun", drak: "torp", tri: "scatter", junk: "gun", stlth: "msl", rg: "coil", hov: "msl", drc: "torp", gbk: "gun", gcor: "scatter", cv: "msl", ctr: "scatter", skf: "torp", smb: "gun" });   // v2.0 + v2.5 소형 함선
const skOf = sh => sh.L ? LEG[sh.L].sk : SHIPS[sh.s].sk;
const wsOf = sh => sh.L ? LEG[sh.L].ws : 1;
const SKILL = { dash: { t: 1.2, k: 2.2 }, heal: { hp: 20 },   // v0.9 수리 18→20(같은 조합 3척 리그 CG+기뢰 15% → 20%)
  wall: { t: 2.5, k: .3 }, dive: { t: 3, k: .8, regen: 2 } };
// 잠수정 숨기: 최근 쏘지 않았으면 SUB.far 보다 먼 적에게는 안 보인다(자동 조준이 못 잡음)
const SUB = { far: 165, reveal: 1.6 };
// v0.7: 연막 안의 배는 SMOKE_NEAR 보다 먼 적에게 안 보인다(자동 조준이 못 잡음) · 소나에 찍힌 배(mark)는 숨지 못한다
const SMOKE_NEAR = 60;
const hidden = (o, from) => { if (from.blind > 0 && hyp(o.x - from.x, o.y - from.y) > 70) return true;   // v2.0 전자방해: 눈먼 배는 코앞 말고 못 잡는다
  if (o.mark > 0) return false; const bu = !!from.mods && from.mods.includes("buoy");   // v0.8 소나 부표: 더 멀리서 꿰뚫어 봄
  return (o.s === "ss" && !(o.seen > 0) && hyp(o.x - from.x, o.y - from.y) > (bu ? MODS.buoy.far : SUB.far)) || (o.smk > 0 && hyp(o.x - from.x, o.y - from.y) > (bu ? MODS.buoy.smoke : SMOKE_NEAR)); };
const MINE = { lead: .7, fly: .45, arm: 1.2, life: 5, trig: 30, rad: 40, max: 1, teamMax: 2 };   // v0.4 줄다리기: 등대 원을 도는 배에 기뢰가 너무 잘 맞아 작동 0.35→1.2초·수명 8→5초·배 2→1개·팀 4→2개
const PREF = { gun: 150, torp: 200, msl: 190, mine: 135 };     // 봇이 지키는 거리
const comboKey = lo => lo.s + "-" + lo.w;
const COMBOS = []; for (const s of SHIP_KEYS) for (const w of WEAP_KEYS) COMBOS.push({ s, w });

// ───────── 지도 (v0.4: 줄다리기 등대 5곳 + 좁은 물길·암초·바위·해류·소용돌이) ─────────
// 가운데(800,1200)를 축으로 180° 돌려도 같은 모양(양 팀 공평). 섬 [x, y, 반지름, 높이]: 배·어뢰·곧은 탄을 막고, 곡사 포탄·미사일은 넘어간다
const MID = { x: AW / 2, y: AH / 2 };
const sym = list => list.concat(list.filter(a => !(a[0] === MID.x && a[1] === MID.y)).map(a => [AW - a[0], AH - a[1]].concat(a.slice(2))));
// 등대 5곳(줄다리기, 파랑 쪽부터): 0 파랑 본진 · 1 파랑 전진 · 2 가운데 · 3 빨강 전진 · 4 빨강 본진
const FORT_AT = [[800, 1985], [420, 1600], [800, 1200], [1180, 800], [800, 415], [280, 1200], [1320, 1200]];   // v1.3 idx 5·6: 측면 거점(항상 쟁탈 가능)
const ISLES = sym([[800, 1200, 28, 28], [800, 1985, 26, 26], [420, 1600, 24, 22], [280, 1200, 20, 18],   // v1.3 측면 거점 섬   // 등대 섬은 작게(등대 원 안 싸움에서 어뢰가 섬에 막히지 않게)
  [672, 1545, 66, 28], [928, 1545, 66, 28],                         // 가운데 좁은 물길(두 섬 사이 약 120)
  [1255, 1975, 62, 26], [1460, 1745, 66, 28], [1215, 1660, 48, 22], [1430, 1430, 54, 24],   // 동쪽 굽은 물길
  [195, 2030, 56, 22], [170, 1340, 42, 16], [575, 1330, 34, 14], [1035, 2185, 38, 16],
  [400, 560, 54, 22], [1200, 560, 54, 22]]);   // v1.6 레인 분리 섬(좌·우 통로 형성, sym으로 하단 대칭 생성)
// 바위(낮음): 배·어뢰만 막고 포탄·탄은 넘어간다 [x, y, 반지름]
const ROCKS = sym([[525, 1880, 18], [1100, 1340, 16], [300, 1455, 20], [985, 1790, 15], [705, 1385, 16], [640, 2090, 14], [1325, 1555, 14]]);
// 암초 얕은 물: 큰 배(순양함·전함)는 느려지고(×0.55), 구축함·잠수정은 그대로 [x, y, 반지름]
const REEFS = sym([[325, 1820, 95], [1235, 1245, 85], [1110, 1880, 60]]);
// 해류: 띠 안의 배를 민다 [x0, y0, x1, y1, vx, vy] (180° 돌리면 방향도 반대 → 서로 자기 쪽 측면이 '빠른 길')
const CUR0 = [[55, 1300, 175, 2200, 0, -34], [1000, 1250, 1150, 1480, 30, 0]];
const CURRENTS = CUR0.concat(CUR0.map(c => [AW - c[2], AH - c[3], AW - c[0], AH - c[1], -c[4], -c[5]]));
// 소용돌이: 반경 안의 배를 가운데로 천천히 끈다 [x, y, 반지름, 힘]
const WHIRLS = sym([[505, 1215, 66, 24]]);
const OBST = ISLES.concat(ROCKS.map(r => [r[0], r[1], r[2], 4]));   // 배가 못 지나가는 것 전부(섬 + 바위)
const FORT = { cap: 150, capT: 2.5, rng: 300, rof: 1.5, dmg: 7, mspd: 165, turn: 2.1, life: 2.6, nz: 220, nRof: 1.3, nDmg: 6, nRad: 26, nT: 1.35, nH: 120, nB: 3, nSpread: 34, lock: 30, homeRof: .85, homeDmg: 9, homeRng: 340, relock: 20, exposedRng: 300, contK: .5, fwdLostRespawn: 4, pushT: 90, pushCap: 1.5 };
// v0.4.1 '끝나는 판': 두 번째부터 잠김 짧게(relock) · 전진 등대를 잃은 팀은 본진 포대 이점 없음(보통 등대와 같음)·부활 늦게(+fwdLostRespawn초) · 마지막 pushT초는 '최후 돌격'(잠김 없음, 점령 빠르게 ×pushCap)
const HOME = [0, 4], HOMES_OF = t => t === 0 ? 0 : 4;
// 보급 상자: 대칭인 두 자리에 같이 뜬다. rep = 장갑 +40, pow = 8초 연사 빠르게
const CRATE_SPOTS = sym([[560, 1450], [205, 1700], [1040, 1760], [800, 1395], [1310, 1255]]);
const CRATE = { first: 6, every: 11, max: 4, r: 14, rep: 40, pow: 8, powK: .6 };
const VIS = { ship: 520, fort: 420 };
// v0.6 '중앙 장악'·돈 거점·수리 도크·맵 시장 (모두 180° 대칭 — 자체 검사)
//   수리 도크: 기지 옆 [x, y] 위에 있으면 초당 hps 회복 · 자원 거점: 혼자(또는 더 많이) capT초 머물면 점령, 우리 팀 배마다 every초에 g 크레딧
//   중앙 거점을 가진 팀은 배마다 cenEvery초에 cenG 크레딧 · 중앙 보급: first초에 처음, 그 뒤 every초마다 중앙에 큰 보상(금괴 ↔ 정예 보급 번갈아)
const REPAIR = { at: [[560, 2240], [1040, 160]], r: 55, hps: 14 };
const POSTS = sym([[1180, 1440], [1000, 1660]]);
const POST = { r: 70, capT: 3, every: 4, g: 2, cenEvery: 2, cenG: 1 };
const MARKETS = sym([[130, 1150], [800, 900], [400, 1750]]), MARKET = { r: 90 };   // v1.3 중간 상점 3곳×2팀 대칭
const CENTER = { first: 60, every: 180, warn: 8, at: [[720, 1200], [880, 1200]], gold: 150, ally: 60, elite: 15 };
const CR_K = ["rep", "pow", "gold", "elite"];   // 시야: 우리 배·우리 포대 근처의 적만 보인다(작은 지도·자동 조준 밖 추적)

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
function isleAt(x, y, pad) { for (const I of ISLES) if (hyp(x - I[0], y - I[1]) < I[2] + pad) return I; return null; }
function blockAt(x, y, pad) { for (const I of OBST) if (hyp(x - I[0], y - I[1]) < I[2] + pad) return I; return null; }   // 섬 + 바위(어뢰·곧은 탄)
const inReef = (x, y) => { for (const r of REEFS) if (hyp(x - r[0], y - r[1]) < r[2]) return true; return false; };
function pushOut(o, pad) { for (const I of OBST) { const dx = o.x - I[0], dy = o.y - I[1], d = hyp(dx, dy), min = I[2] + pad; if (d < min) { if (d < .01) o.x = I[0] + min; else { o.x = I[0] + dx / d * min; o.y = I[1] + dy / d * min; } } } }
function spotted(v, team, o) {
  for (const s of v.ships) if (s.team === team && !s.dead && hyp(s.x - o.x, s.y - o.y) < VIS.ship) return true;
  if (v.forts) for (const f of v.forts) if (f.owner === team && hyp(f.x - o.x, f.y - o.y) < VIS.fort) return true;
  return false;
}

// ───────── 판 만들기 ─────────
// roster: [{id, name, team(0|1), lo:{s,w}, bot(bool), q(봇 솜씨 0~1)}] 팀마다 3칸까지
function spawnPos(team, k) { const x0 = 680 + 120 * k; return team === 0 ? { x: x0, y: AH - 100 } : { x: AW - x0, y: 100 }; }
function newMatch(seed, roster) {
  const m = { seed, R: mulberry32(seed * 9973 + 11), t: 0, over: false, ot: false, win: -1, score: [0, 0], ships: [], proj: [], nextId: 1, ev: [],
    forts: FORT_AT.map(([x, y], i) => { const o = i < 2 ? 0 : (i === 3 || i === 4) ? 1 : -1; return { i, x, y, owner: o, prog: o === 0 ? 1 : o === 1 ? -1 : 0, lock: 0, cd: 1 + i * .35, n: [0, 0] }; }), crates: [], crateT: CRATE.first,
    posts: POSTS.map(([x, y], i) => ({ i, x, y, owner: -1, prog: 0 })), cenT: CENTER.first, cenN: 0 };
  const slot = [0, 0]; m.nR = roster.length;   // v2.1.5 #166: 로스터 배 수(그 뒤는 포탑·초계정·지원 전함·기함 — 참가자에게 메타로 알림)
  roster.forEach((p, i) => {
    const S = SHIPS[p.lo.s], k = slot[p.team]++, sp = spawnPos(p.team, k), V = p.lo.v ? VARS[p.lo.s] : null, hp0 = V && V.hp || S.hp;
    m.ships.push({ i, id: p.id, name: p.name, team: p.team, s: p.lo.s, w: p.lo.w, bot: !!p.bot, q: p.q == null ? .8 : p.q, k, r: S.r,
      x: sp.x, y: sp.y, vx: 0, vy: 0, a: p.team === 0 ? -Math.PI / 2 : Math.PI / 2, hp: hp0, max: hp0, dead: 0, inv: SPAWN_INV,
      v: V ? 1 : 0, sl: p.lo.sl | 0, hp0, spd0: V && V.spd || S.spd, cd0: V && V.cd || S.cd, ch: V && V.ch ? V.ch : 0,
      cd: .6 + m.R() * .4, scd: 1.5, scd2: 12, dash: 0, wall: 0, dive: 0, boost: BOOST.t, pow: 0, kills: 0, deaths: 0, dmg: 0, lastBy: -1, mines: 0, flash: 0,
      gold: ECON.start, earn: ECON.start, spent: 0, buys: 0, firstBuy: -1, sec: null, mods: [], hull: 1, cd2: 0, chg: 0, ctg: -1, bub: 0, lastHit: -99, aaT: 0, slow: 0, streak: 0, hitBy: {}, plan: p.plan || null,
      hpK: 0, spdK: 0, cdK: 0, dr: 0, L: null, def: 0, fk: 1, ph: 0, ram: 0, rammed: null, burn: 0, burnBy: -1, tow: 0, towBy: -1, smk: 0, mark: 0, shb: 0, shbCd: 0, ob: 0, obCd: 0, capT: 0 });
    if (p.kit) { const sh = m.ships[m.ships.length - 1]; if (p.kit.L) setLegend(sh, p.kit.L); if (p.kit.hull) sh.hull = p.kit.hull; if (p.kit.sec) sh.sec = p.kit.sec; if (p.kit.mods) sh.mods = p.kit.mods.slice(); applyStats(sh); sh.hp = sh.max; if (hasMod(sh, "bubble")) sh.bub = 1; }   // 검사용: 미리 산 상태로 시작
  });
  // v1.5 방어 포탑: 각 팀 기지 양옆 2기
  for (let t = 0; t < 2; t++) {
    for (let j = 0; j < 2; j++) {
      const [rx, ry] = TOWER_POS_REL[j];
      const tx = t === 0 ? rx : AW - rx, ty = t === 0 ? AH - ry : ry;
      const idx = m.ships.length;
      m.ships.push({ i: idx, id: `tw${t}_${j}`, name: t === 0 ? "아군 포탑" : "적 포탑",
        team: t, s: "bb", w: "gun", bot: true, tower: true, noRespawn: true,
        q: 1, k: 0, r: 22,
        x: tx, y: ty, vx: 0, vy: 0, a: t === 0 ? -Math.PI / 2 : Math.PI / 2,
        max: 500, hp: 500, dead: 0, inv: 0,
        v: 0, sl: 0, hp0: 500, spd0: 0, cd0: 1.8, ch: 0,
        cd: 1.8 + j * 0.3, cd2: 0, scd: 0, dash: 0, wall: 0, dive: 0, boost: 0, pow: 0,
        kills: 0, deaths: 0, dmg: 0, lastBy: -1, mines: 0, flash: 0,
        gold: 0, earn: 0, spent: 0, buys: 0, firstBuy: -1, sec: null, mods: [],
        hull: 2, chg: 0, ctg: -1, bub: 0, lastHit: -99, aaT: 0, slow: 0, streak: 0, hitBy: {}, plan: null,
        hpK: 0, spdK: 0, cdK: 0, dr: 0, L: null, def: 0, fk: 1, ph: 0, ram: 0,
        rammed: null, burn: 0, burnBy: -1, tow: 0, towBy: -1, smk: 0, mark: 0,
        shb: 0, shbCd: 0, ob: 0, obCd: 0, capT: 0 });
    }
  }
  if (roster.noShop) m.noShop = true;   // 하위 호환
  return m;
}
const enemyOf = (m, sh) => m.ships.filter(o => o.team !== sh.team && !o.dead);

function lead(sx, sy, t, spd) { // 앞질러 쏘기: 지금 속도대로 간다고 보고 만나는 점
  const dx = t.x - sx, dy = t.y - sy, a = t.vx * t.vx + t.vy * t.vy - spd * spd, b = 2 * (dx * t.vx + dy * t.vy), c = dx * dx + dy * dy;
  let tt = 0;
  if (Math.abs(a) < 1e-6) tt = -c / (b || -1); else { const d = b * b - 4 * a * c; if (d >= 0) { const r1 = (-b - Math.sqrt(d)) / (2 * a), r2 = (-b + Math.sqrt(d)) / (2 * a); tt = Math.min(r1, r2) > 0 ? Math.min(r1, r2) : Math.max(r1, r2); } }
  tt = clamp(tt || 0, 0, 3);
  return { x: t.x + t.vx * tt, y: t.y + t.vy * tt };
}

function damage(m, src, tgt, base, w, on) {
  if (tgt.dead || tgt.inv > 0 || tgt.ph > 0) return 0;   // v0.6 유령화 중엔 아무것도 안 맞음
  tgt.lastHit = m.t; if (src && src.team !== tgt.team) tgt.hitBy[src.i] = m.t;
  if (tgt.bub) { tgt.bub = 0; tgt.boost = 0; if (on) on("pop", { x: tgt.x, y: tgt.y, i: tgt.i, by: src ? src.i : -1 }); return 0; }   // 거품 방패: 한 번 막고 터짐
  let d = base * MULT[w][tgt.s] * (src && src.fk !== 1 && (WEAPONS[w] || SUBW[w]) ? src.fk || 1 : 1) * (src && src.mods && src.mods.includes("fcs") ? 1 + MODS.fcs.k : 1) * (1 - (tgt.def || 0));   // v0.6 전설 배: 무기 피해 배수 · 받는 피해 감소
  if (tgt.mark > 0) d *= 1 + SUBW.sonar.amp;   // v0.7 소나에 찍힌 배는 조금 더 아프다
  if (tgt.shb > 0) d *= 1 - MODS.sboost.cut;      // v0.8 보호막 부스터가 켜진 동안
  const small = d <= 4 && hasMod(tgt, "whale");
  d *= 1 - Math.max(tgt.wall > 0 ? 1 - SKILL.wall.k : 0, tgt.dr || 0);   // 방벽과 고래가죽은 곱하지 않고 큰 쪽만
  if (small) d = Math.max(.2, d - 1);
  d = Math.round(d * 10) / 10;
  tgt.hp -= d; tgt.flash = .12; tgt.lastBy = src ? src.i : -1; tgt.boost = 0;
  if (src) src.dmg += d;
  if (tgt.mods && tgt.mods.length && tgt.hp > 0) {   // v0.8 맞았을 때 켜지는 모듈: 보호막 부스터(위기) · 추진기 과급
    if (tgt.shbCd <= 0 && tgt.hp < tgt.max * MODS.sboost.at && hasMod(tgt, "sboost")) { tgt.shb = MODS.sboost.t; tgt.shbCd = MODS.sboost.every; if (on) on("mod", { x: tgt.x, y: tgt.y, i: tgt.i, k: "sboost" }); }
    if (tgt.obCd <= 0 && d > 0 && hasMod(tgt, "afterb")) { tgt.ob = MODS.afterb.t; tgt.obCd = MODS.afterb.every; if (on) on("mod", { x: tgt.x, y: tgt.y, i: tgt.i, k: "afterb" }); } }
  if (src && src.team !== tgt.team && src.capT <= 0 && src.scd > 0 && d > 0 && hasMod(src, "cap")) { src.scd = Math.max(0, src.scd - MODS.cap.cut); src.capT = MODS.cap.gap; if (on) on("mod", { x: src.x, y: src.y, i: src.i, k: "cap" }); }   // v0.8 에너지 충전팩
  if (on) on("hit", { x: tgt.x, y: tgt.y, d, i: tgt.i, by: src ? src.i : -1, w, strong: MULT[w][tgt.s] >= 1.2, weak: MULT[w][tgt.s] < .9, wall: tgt.wall > 0 });
  if (tgt.hp <= 0) {
    tgt.hp = 0; tgt.dead = RESPAWN + (fwdLost(m, tgt.team) ? FORT.fwdLostRespawn : 0); tgt.deaths++; tgt.dash = tgt.wall = tgt.dive = tgt.pow = tgt.ph = tgt.ram = 0; tgt.chg = 0; tgt.ctg = -1; tgt.slow = 0; tgt.burn = tgt.tow = tgt.mark = tgt.smk = 0; tgt.shb = tgt.ob = 0;
    if (src) src.kills++;
    if (src && src.team !== tgt.team) {   // 금화: 격침 40 · 도움 20(4초 안에 피해를 준 배) · 현상금(연속 격침 3회 이상인 적)
      give(m, src, Math.round(ECON.kill * (hasMod(src, "salvage") ? 1 + MODS.salvage.k : 1)));
      if (tgt.streak >= ECON.bAt) { const b = Math.min(ECON.bMax, ECON.bBase + ECON.bStep * (tgt.streak - ECON.bAt)); give(m, src, b); if (on) on("bountyGet", { x: tgt.x, y: tgt.y, i: src.i, d: b }); }
      src.streak++; if (src.streak === ECON.bAt && on) on("bounty", { x: src.x, y: src.y, i: src.i, d: src.streak });
    }
    for (const k in tgt.hitBy) { const a = m.ships[k]; if (a && a !== src && a.team !== tgt.team && m.t - tgt.hitBy[k] <= ECON.assistT) give(m, a, Math.round(ECON.assist * (hasMod(a, "salvage") ? 1 + MODS.salvage.k : 1))); }
    tgt.hitBy = {}; tgt.streak = 0;
    const neutral = w === "sh";                    // 중립 포대에 맞아 가라앉으면 아무 팀도 점수 없음
    if (!neutral) m.score[1 - tgt.team]++;
    if (on) on("kill", { x: tgt.x, y: tgt.y, i: tgt.i, by: src ? src.i : -1, s: tgt.s, team: tgt.team, w });
    if (m.ot && !neutral) endMatch(m, 1 - tgt.team, on);
  }
  return d;
}

// 곡사 탄 하나: (sx,sy) → (tx,ty) 를 T초에 날아가 떨어진 자리 반경 rad 안의 배를 맞힌다. H = 꼭대기 높이(그림용)
function lob(m, k, team, o, sx, sy, tx, ty, T, dmg, rad, H) {
  const p = { id: m.nextId++, k, lob: 1, team, o, x: sx, y: sy, sx, sy, tx: clamp(tx, 4, AW - 4), ty: clamp(ty, 4, AH - 4), T, u: 0, age: 0, dmg, rad, H };
  m.proj.push(p); return p;
}

function fire(m, sh, tgt, on) {
  const W = WEAPONS[sh.w], ang = Math.atan2(tgt.y - sh.y, tgt.x - sh.x);
  const id = m.nextId;
  if (sh.w === "gun") {
    const p = lead(sh.x, sh.y, tgt, W.spd); let dx = p.x - sh.x, dy = p.y - sh.y; const d0 = hyp(dx, dy) || 1, ux = dx / d0, uy = dy / d0, d = Math.min(d0, W.rng + 40);
    for (let j = 0; j < W.nb; j++) {
      const off = (j - (W.nb - 1) / 2) * W.scat * 2 + (m.R() - .5) * W.scat, al = d + (m.R() - .5) * W.scat * 2;
      const tx = sh.x + ux * al - uy * off, ty = sh.y + uy * al + ux * off;
      lob(m, "gun", sh.team, sh.i, sh.x, sh.y, tx, ty, al / W.spd + .12, W.dmg, W.rad, 18 + al * .2);
    }
  } else if (sh.w === "torp") {
    const p = lead(sh.x, sh.y, tgt, W.spd), a = Math.atan2(p.y - sh.y, p.x - sh.x);
    const sp = W.spd, life = (W.rng + 40) / sp, n = W.nb || 1;
    for (let j = 0; j < n; j++) { const aj = a + (n > 1 ? (j / (n - 1) - .5) * W.fan : 0);
      m.proj.push({ id: m.nextId++, k: "torp", team: sh.team, o: sh.i, x: sh.x + Math.cos(aj) * sh.r, y: sh.y + Math.sin(aj) * sh.r, vx: Math.cos(aj) * sp, vy: Math.sin(aj) * sp, life, age: 0, dmg: W.dmg }); }
  } else if (sh.w === "msl") {
    for (let j = 0; j < W.nb; j++) { const aj = ang + (j / (W.nb - 1) - .5) * W.fan;
      m.proj.push({ id: m.nextId++, k: "msl", team: sh.team, o: sh.i, tg: tgt.i, x: sh.x, y: sh.y, vx: Math.cos(aj) * W.spd, vy: Math.sin(aj) * W.spd, spd: W.spd, turn: W.turn, life: 2.2, age: 0, dmg: W.dmg }); }
  } else {
    const q = { x: tgt.x + tgt.vx * MINE.fly, y: tgt.y + tgt.vy * MINE.fly };
    let dx = q.x - sh.x, dy = q.y - sh.y; const d = hyp(dx, dy); if (d > W.rng) { dx *= W.rng / d; dy *= W.rng / d; }
    const own = m.proj.filter(o => o.k === "mine" && o.o === sh.i && !o.smine); if (own.length >= MINE.max) m.proj.splice(m.proj.indexOf(own[0]), 1);
    const tm = m.proj.filter(o => o.k === "mine" && o.team === sh.team); if (tm.length >= MINE.teamMax) m.proj.splice(m.proj.indexOf(tm[0]), 1);   // 한 팀 기뢰는 바다에 최대 teamMax개(기뢰 3척 몰기 방지)
    const tp = { x: clamp(sh.x + dx, 8, AW - 8), y: clamp(sh.y + dy, 8, AH - 8) }; pushOut(tp, 10);
    m.proj.push({ id: m.nextId++, k: "mine", team: sh.team, o: sh.i, x: sh.x, y: sh.y, sx: sh.x, sy: sh.y, tx: tp.x, ty: tp.y, fly: MINE.fly, arm: MINE.arm, life: MINE.life, age: 0, dmg: W.dmg });
  }
  if (on) on("fire", { i: sh.i, w: sh.w, x: sh.x, y: sh.y, a: ang, id });
}

function useSkill(m, sh, on) {
  const S = SHIPS[sh.s], V = sh.v ? VARS[sh.s] : null, cd = (sh.cd0 || S.cd) * (1 - (sh.cdK || 0));
  if (sh.dead || (V && V.ch ? sh.ch <= 0 : sh.scd > 0)) return false;
  if (sh.L) { const k = LEG[sh.L].sk; if (!legSkill(m, sh, k, on)) return false; sh.scd = cd; if (on) on("skill", { i: sh.i, sk: k, x: sh.x, y: sh.y }); return true; }
  if (S.sk === "dash") sh.dash = SKILL.dash.t;
  else if (S.sk === "heal") { const self = V ? V.heal : SKILL.heal.hp; let any = sh.hp < sh.max;
    if (V) for (const o of m.ships) if (o !== sh && o.team === sh.team && !o.dead && !o.gone && o.hp < o.max && hyp(o.x - sh.x, o.y - sh.y) < V.rad) { o.hp = Math.min(o.max, o.hp + V.ally); any = true; }
    if (!any) return false; sh.hp = Math.min(sh.max, sh.hp + self); }
  else if (S.sk === "wall") sh.wall = V ? V.wall : SKILL.wall.t;
  else if (S.sk === "dive") { sh.dive = SKILL.dive.t;
    if (V) { for (let j = m.proj.length - 1; j >= 0; j--) if (m.proj[j].smine && m.proj[j].o === sh.i) m.proj.splice(j, 1);   // 그림자호: 잠항하며 뒤에 기뢰 1개(주무기 기뢰와 따로, 한 배 1개)
      m.proj.push({ id: m.nextId++, k: "mine", smine: 1, team: sh.team, o: sh.i, x: sh.x - Math.cos(sh.a) * sh.r * 1.5, y: sh.y - Math.sin(sh.a) * sh.r * 1.5, fly: 0, arm: .4, life: 7, age: 0, dmg: V.mine, trig: V.trig }); } }
  else if (LSK[S.sk]) { if (!legSkill(m, sh, S.sk, on)) return false; }   // v2.0 갈레온 일제포 · 삼단갈레이 충각 · 드론 모함 드론
  if (V && V.ch) { sh.ch--; if (sh.scd <= 0) sh.scd = cd; } else sh.scd = cd;
  if (on) on("skill", { i: sh.i, sk: S.sk, x: sh.x, y: sh.y });
  return true;
}

function useSkill2(m, sh, on) {
  const Q = sk2Of(sh); if (!Q || sh.dead || (sh.scd2 || 0) > 0) return false;
  const k = Q.sk;
  if (LSK[k]) { if (!legSkill(m, sh, k, on)) return false; }
  else if (k === "wall") sh.wall = SKILL.wall.t * 1.2;
  else if (k === "dive") sh.dive = SKILL.dive.t;
  else if (k === "heal") { let any = sh.hp < sh.max;
    for (const o of m.ships) if (o !== sh && o.team === sh.team && !o.dead && !o.gone && o.hp < o.max && hyp(o.x - sh.x, o.y - sh.y) < SK2H.rad) { o.hp = Math.min(o.max, o.hp + SK2H.ally); any = true; }
    if (!any) return false; sh.hp = Math.min(sh.max, sh.hp + SK2H.self); }
  else return false;
  sh.scd2 = Q.cd * (1 - (sh.cdK || 0));
  if (on) on("skill", { i: sh.i, sk: k, x: sh.x, y: sh.y, two: 1 });
  return true;
}
// v0.6 전설 배 스킬. false = 쓸 곳이 없음(대기 시간을 쓰지 않는다)
function legSkill(m, sh, k, on) {
  const P = LSK[k], foes = m.ships.filter(o => o.team !== sh.team && !o.dead && !o.gone && o.dive <= 0 && !hidden(o, sh) && spotted(m, sh.team, o));
  if (k === "phase") { sh.ph = sh.dive = P.t; sh.boost = 0; return true; }
  if (k === "ram") { sh.ram = P.t; sh.rammed = []; return true; }
  if (k === "volley") { const ax = Math.cos(sh.a), ay = Math.sin(sh.a);   // 양옆으로 4발씩 — 현측(옆구리) 포 일제사격
    for (let j = 0; j < P.n; j++) { const side = j % 2 ? 1 : -1, q = (j >> 1) / (P.n / 2 - 1) - .5, r = P.r0 + (P.r1 - P.r0) * m.R(), al = q * 150;
      lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + ax * al - ay * side * r, sh.y + ay * al + ax * side * r, P.T + m.R() * .2, P.dmg, P.rad, 70); }
    sh.seen = SUB.reveal; return true; }
  if (k === "storm") { for (let j = 0; j < P.n; j++) { const a = sh.a + j / P.n * 6.2832; m.proj.push({ id: m.nextId++, k: "storm", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(a) * P.spd, vy: Math.sin(a) * P.spd, life: P.rng / P.spd, age: 0, dmg: P.dmg }); }
    for (const o of m.ships) if (o.team !== sh.team && !o.dead && !o.gone && o.dive <= 0 && hyp(o.x - sh.x, o.y - sh.y) < P.core + o.r) damage(m, sh, o, P.coreD, "storm", on);
    sh.seen = SUB.reveal; return true; }
  if (k === "torp3" || k === "torp5") { const W = WEAPONS.torp, ta = sh.a; for (let j = 0; j < P.n; j++) { const aj = ta + (j - (P.n - 1) / 2) * P.fan, sp = W.spd * P.spdK;   // v1.9 어뢰 연사(3)·어뢰 폭풍(5): 전방 부채꼴
      m.proj.push({ id: m.nextId++, k: "torp", team: sh.team, o: sh.i, x: sh.x + Math.cos(aj) * sh.r, y: sh.y + Math.sin(aj) * sh.r, vx: Math.cos(aj) * sp, vy: Math.sin(aj) * sp, life: W.rng * 1.25 / sp, age: 0, dmg: W.dmg * P.dmgK }); }
    sh.seen = SUB.reveal; return true; }
  if (k === "fleet") { let n = 0; for (const o of m.ships) if (o.team === sh.team && !o.dead && !o.gone && !o.tower && hyp(o.x - sh.x, o.y - sh.y) < P.rad) { if (o.hp < o.max) n++; o.hp = Math.min(o.max, o.hp + o.max * P.k); }   // v1.9 함대 수리: 둘레 150 아군 전체 +35%
    return n > 0; }
  if (k === "ring8") { for (let j = 0; j < P.n; j++) { const a = sh.a + j / P.n * 6.2832; lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * P.r, sh.y + Math.sin(a) * P.r, P.T, P.dmg, P.rad, 80); }   // v1.9 전방위 8발
    sh.seen = SUB.reveal; return true; }
  if (k === "depth") { sh.dive = Math.max(sh.dive, SKILL.dive.t); for (let j = 0; j < P.n; j++) { const a = j / P.n * 6.2832 + m.R() * .4, r = P.r0 + (P.r1 - P.r0) * (j % 2); lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r, .45 + j * .12, P.dmg, P.rad, 14); }   // v1.9 잠항 + 둘레 연쇄 폭뢰
    return true; }
  if (k === "fire2") { for (let j = 0; j < P.n; j++) { const a = sh.a + (j / (P.n - 1) - .5) * P.fan, r = P.r0 + (P.r1 - P.r0) * ((j * 7) % P.n) / P.n;   // v2.0 갈레온 방화선: 전방 부채꼴 화염탄
      lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r, P.T + j * .05, P.dmg, P.rad, 60).fire = 1; } sh.seen = SUB.reveal; return true; }
  if (k === "burn2") { for (let j = 0; j < P.n; j++) { const a = j / P.n * 6.2832, r = P.r * (j % 2 ? 1 : .6);   // v2.0 정크선 용선 화공: 둘레 두 겹 화염
      lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r, .55 + (j % 4) * .12, P.dmg, P.rad, 50).fire = 1; } sh.seen = SUB.reveal; return true; }
  if (k === "dash2" || k === "ram2") { sh.ram = P.t; sh.rammed = []; if (k === "ram2") { sh.dash = .7; sh.inv = .5; } return true; }   // v2.0 바이킹 돌격 · 노 연속추진(충각 + 가속)
  if (k === "rush2") { let t = null, bd = 260; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } sh.ram = sh.zig = P.t; sh.inv = P.t; sh.zigT = t ? t.i : -1; sh.rammed = []; return true; }   // v2.0 수면 질주: 무적 지그재그 돌격
  if (k === "jam2") { let n = 0; for (const o of m.ships) if (o.team !== sh.team && !o.dead && !o.gone && hyp(o.x - sh.x, o.y - sh.y) < P.rad) { o.blind = P.t; n++; }   // v2.0 전자방해: 둘레 적 조준 무력화 + 적 유도탄·드론 표적 잃음
    for (const q of m.proj) if (q.team !== sh.team && hyp(q.x - sh.x, q.y - sh.y) < P.rad) { if (q.k === "drone" || q.k === "jet") { q.jam = P.t; q.jt = -1; } else if (q.tg != null) q.tg = -1; }
    return n > 0; }
  if (k === "swarm2") { for (let j = 0; j < P.n; j++) { const a = sh.a + j / P.n * 6.2832, J = LSK.jets;   // v2.0 드론 폭격대: 전방위 10기
      m.proj.push({ id: m.nextId++, k: "jet", team: sh.team, o: sh.i, jt: -1, x: sh.x + Math.cos(a) * sh.r, y: sh.y + Math.sin(a) * sh.r, vx: Math.cos(a) * J.spd, vy: Math.sin(a) * J.spd, life: J.life * .8, age: 0, cd: .5 + j * .12 }); }
    return true; }
  if (k === "zig") { let t = null, bd = 260; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } sh.ram = sh.zig = P.t; sh.zigT = t ? t.i : -1; sh.rammed = []; return true; }   // v1.9 지그재그 돌격: 충각(고정 피해) + 좌우로 꺾으며 돌진
  if (k === "bigshot") { let t = null, bd = P.rng; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } if (!t) return false;   // v1.9 거포: 가장 가까운 적에게 초대형 포탄 1발
    lob(m, "vol", sh.team, sh.i, sh.x, sh.y, t.x + t.vx * P.T * .7, t.y + t.vy * P.T * .7, P.T, P.dmg, P.rad, 150).big = 1; sh.seen = SUB.reveal; return true; }
  if (k === "yamato" || k === "beam2") { let t = null, bd = P.len; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } }   // v1.9 야마토 포: 표적(없으면 뱃머리) 방향 720 광선 — 섬에서 멈춤, 줄 위 적 전부 피해
    const a = t ? Math.atan2(t.y - sh.y, t.x - sh.x) : sh.a; let ex = sh.x + Math.cos(a) * P.len, ey = sh.y + Math.sin(a) * P.len; const be = beamEnd(sh.x, sh.y, ex, ey); if (be) { ex = be.x; ey = be.y; }
    const dx = ex - sh.x, dy = ey - sh.y, L2 = dx * dx + dy * dy || 1;
    for (const o of m.ships) { if (o.team === sh.team || o.dead || o.dive > 0) continue; const u = clamp(((o.x - sh.x) * dx + (o.y - sh.y) * dy) / L2, 0, 1); if (hyp(sh.x + dx * u - o.x, sh.y + dy * u - o.y) < P.w + o.r) damage(m, sh, o, P.dmg, "laser", on); }
    m.proj.push({ id: m.nextId++, k: "laser", ym: k === "beam2" ? 2 : 1, team: sh.team, o: sh.i, lt: -1, x: sh.x, y: sh.y, tx: ex, ty: ey, vx: dx, vy: dy, life: P.life, tick: 99, age: 0, dmg: 0 });
    sh.seen = SUB.reveal; return true; }
  if (k === "toma") { let t = null, bd = 0; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < P.rng && d > bd) { bd = d; t = o; } } if (!t) return false;   // v1.7 토마호크: 사거리 안 가장 먼 적을 쫓는 대형 순항 미사일
    const a = Math.atan2(t.y - sh.y, t.x - sh.x); m.proj.push({ id: m.nextId++, k: "cruise", tm: 1, team: sh.team, o: sh.i, tg: t.i, x: sh.x, y: sh.y, vx: Math.cos(a) * P.spd, vy: Math.sin(a) * P.spd, spd: P.spd, turn: P.turn, life: P.life, age: 0, dmg: P.dmg });
    sh.seen = SUB.reveal; return true; }
  if (k === "strike") { let t = null, bd = P.rng; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } if (!t) return false;
    const a = Math.atan2(t.y - sh.y, t.x - sh.x), tx = t.x + t.vx * P.warn * .6, ty = t.y + t.vy * P.warn * .6;
    m.proj.push({ id: m.nextId++, k: "air", team: sh.team, o: sh.i, x: clamp(tx, 4, AW - 4), y: clamp(ty, 4, AH - 4), vx: Math.cos(a), vy: Math.sin(a), warn: P.warn, life: P.warn + .2, age: 0 }); return true; }
  if (k === "jets") { if (!foes.some(o => hyp(o.x - sh.x, o.y - sh.y) < P.rng + 120)) return false;
    for (let j = 0; j < P.n; j++) { const a = sh.a + (j - 1) * .5; m.proj.push({ id: m.nextId++, k: "jet", team: sh.team, o: sh.i, jt: -1, x: sh.x + Math.cos(sh.a) * sh.r, y: sh.y + Math.sin(sh.a) * sh.r, vx: Math.cos(a) * P.spd, vy: Math.sin(a) * P.spd, life: P.life, age: 0, cd: .8 + j * .3 }); }
    return true; }
  if (k === "nuke") { let best = null, bn = 0;   // 적이 가장 많이 모인 곳(보이는 적만)
    for (const o of foes) { if (hyp(o.x - sh.x, o.y - sh.y) > P.rng) continue; const n = foes.filter(q => hyp(q.x - o.x, q.y - o.y) < P.rad * .7).length; if (n > bn) { bn = n; best = o; } }
    if (!best) return false;
    m.proj.push({ id: m.nextId++, k: "nuke", team: sh.team, o: sh.i, x: best.x, y: best.y, sx: sh.x, sy: sh.y, vx: 0, vy: 0, warn: P.warn, life: P.warn + .2, age: 0 }); sh.seen = SUB.reveal; return true; }
  return false;
}
// 섬이 빔을 막는 첫 자리(없으면 null) — 레이저
function beamEnd(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1; let best = 2;
  for (const I of ISLES) { const fx = x1 - I[0], fy = y1 - I[1], b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - I[2] * I[2] * .8, D = b * b - 4 * L2 * c; if (D < 0) continue; const u = (-b - Math.sqrt(D)) / (2 * L2); if (u > 0 && u < best) best = u; }
  return best <= 1 ? { x: x1 + dx * best, y: y1 + dy * best } : null;
}
// v2.1.3 Codex 검수: 전설 배로 갈아탈 때 자동으로 되팔리는 것(보조 무기 칸 없는 배 · 넘친 모듈) — setLegend 와 같은 규칙, 상태는 안 바꿈(견적용)
function legBack(sh, k) { const L = LEG[k], out = []; let back = 0; if (!L.ws && sh.sec) { back += Math.floor(SUBW[sh.sec].cost * ECON.sell); out.push(sh.sec); }
  const cap = HULL[sh.hull].slots - 2 + L.slot, ms = (sh.mods || []).slice(); while (ms.length > cap) { const md = ms.pop(); back += Math.floor(MODS[md].cost * ECON.sell); out.push(md); } return { back, out }; }
// 전설 배로 갈아타기(체력 가득 · 주무기 그대로). 보조 무기 칸이 없는 배면 보조 무기, 모듈 칸이 모자라면 넘친 모듈을 60%에 되판다
function setLegend(sh, k) {
  const L = LEG[k]; sh.L = k; sh.s = L.c; sh.v = 0; sh.r = SHIPS[L.c].r; sh.hp0 = L.hp; sh.spd0 = L.spd; sh.cd0 = L.cd; sh.ch = 0; sh.def = L.def; sh.fk = L.fire;
  sh.dash = sh.wall = sh.dive = sh.ph = sh.ram = 0; let back = 0;
  if (!L.ws && sh.sec) { back += Math.floor(SUBW[sh.sec].cost * ECON.sell); sh.spent -= SUBW[sh.sec].cost; sh.sec = null; sh.chg = 0; sh.ctg = -1; }
  const cap = HULL[sh.hull].slots - 2 + L.slot; while (sh.mods.length > cap) { const md = sh.mods.pop(); back += Math.floor(MODS[md].cost * ECON.sell); sh.spent -= MODS[md].cost; }
  sh.gold += back; applyStats(sh); if (!sh.dead) sh.hp = sh.max;
  if (L.sk === "nuke") sh.scd = Math.max(sh.scd, LSK.nuke.delay);
  sh.scd2 = SK2[k] ? 2 : 0;
  return back;
}
// v0.6 맵: 수리 도크 · 자원 거점(점령 → 수입) · 중앙 거점 수입 · 중앙 보급(3분마다)
function mapStep(m, on) {
  for (const sh of m.ships) { if (sh.dead) { sh.rep = 0; continue; } const R0 = REPAIR.at[sh.team]; sh.rep = hyp(sh.x - R0[0], sh.y - R0[1]) < REPAIR.r && sh.hp < sh.max ? 1 : 0; if (sh.rep) sh.hp = Math.min(sh.max, sh.hp + REPAIR.hps * DT); }
  for (const p of m.posts) { const n = [0, 0]; for (const o of m.ships) if (!o.dead && !o.gone && hyp(o.x - p.x, o.y - p.y) < POST.r) n[o.team]++; const lead = n[0] - n[1];
    if (!lead) continue; const dir = lead > 0 ? 1 : -1; p.prog = clamp(p.prog + dir * DT / POST.capT, -1, 1);
    if ((p.owner === 1 && p.prog >= 0) || (p.owner === 0 && p.prog <= 0)) p.owner = -1;
    const t = p.prog >= 1 ? 0 : p.prog <= -1 ? 1 : -1; if (t >= 0 && p.owner !== t) { p.owner = t; if (on) on("post", { x: p.x, y: p.y, by: p.i, d: t }); } }
  if (!m.noShop) { const tk = m.tick || 0;
    if (tk % Math.round(POST.every / DT) === 0) for (const p of m.posts) if (p.owner >= 0) for (const o of m.ships) if (o.team === p.owner) give(m, o, POST.g);
    const c = m.forts[2]; if (c && c.owner >= 0 && tk % Math.round(POST.cenEvery / DT) === 0) for (const o of m.ships) if (o.team === c.owner) give(m, o, POST.cenG); }
  const was = m.cenT; m.cenT -= DT; const at = CENTER.at[m.cenN % 2];
  if (was > CENTER.warn && m.cenT <= CENTER.warn && on) on("cenWarn", { x: at[0], y: at[1], w: m.cenN % 2 ? "elite" : "gold" });
  if (m.cenT <= 0) { m.cenT += CENTER.every; const k = m.cenN % 2 ? "elite" : "gold"; m.cenN++; (m.cenLog || (m.cenLog = [])).push(m.t);
    m.crates = m.crates.filter(c => !c.cen); m.crates.push({ id: m.nextId++, x: at[0], y: at[1], k, spot: -1, cen: 1 }); if (on) on("cen", { x: at[0], y: at[1], w: k }); }
  // v1.3 3분마다 양 진영 강화 지원 전함 출격
  if (m.t > 0 && Math.floor((m.t - DT) / REINFORCE.t) < Math.floor(m.t / REINFORCE.t)) {
    for (let t = 0; t < 2; t++) {
      const sp = { x: 720, y: t === 0 ? AH - 90 : 90 };
      m.ships.push({ i: m.ships.length, id: "rf" + m.nextId++, name: "지원 전함", team: t, s: "bb", w: "gun", v: 0, sl: 0, bot: true, noRespawn: true, k: 0, r: SHIPS.bb.r, max: 320, hp: 320, x: sp.x, y: sp.y, vx: 0, vy: 0, a: t === 0 ? -Math.PI / 2 : Math.PI / 2, dead: 0, dive: 0, wall: 0, dash: 0, inv: 2, flash: 0, pow: 0, boost: 0, scd: 0, kills: 0, deaths: 0, dmg: 0, gold: 500, earn: 500, spent: 0, buys: 0, sec: "atorp", mods: ["hull"], hull: 2, chg: 0, ctg: -1, bub: 0, slow: 0, streak: 0, firstBuy: -1, lastHit: -99, aaT: 0, hitBy: {}, cd: .5, cd2: .5, shb: 0, ob: 0 });
    }
    if (on) on("reinforce", {});
  }
  // v1.5 30초마다 양 진영 초계정 웨이브
  if (m.t > 10 && Math.floor((m.t - DT) / MINION.t) < Math.floor(m.t / MINION.t)) {
    for (let t = 0; t < 2; t++) {
      for (let k = 0; k < MINION.n; k++) {
        const sp = spawnPos(t, k);
        const idx = m.ships.length;
        const ms = MINION_POOL[Math.floor(Math.abs(Math.sin(m.t * 73.7 + t * 11 + k * 37)) * MINION_POOL.length) % MINION_POOL.length];   // v2.5 다양한 소형 함선
        m.ships.push({ i: idx, id: "mn" + m.nextId++, name: SHIPS[ms].n,
          team: t, s: ms, w: SHIP_DEFAULT_W[ms] || MINION.w, bot: true, minion: true, noRespawn: true,
          q: 0.6, k, r: SHIPS[ms].r,
          x: sp.x, y: sp.y, vx: 0, vy: 0, a: t === 0 ? -Math.PI / 2 : Math.PI / 2,
          max: MINION.hp, hp: MINION.hp, dead: 0, inv: 1.5, flash: 0,
          v: 0, sl: 0, hp0: MINION.hp, spd0: SHIPS[ms].spd, cd0: SHIPS[ms].cd || SHIPS[MINION.s].cd, ch: 0,
          cd: 0.5 + k * 0.1, cd2: 0, scd: 0, dash: 0, wall: 0, dive: 0, boost: 1, pow: 0,
          kills: 0, deaths: 0, dmg: 0, lastBy: -1, mines: 0,
          gold: 0, earn: 0, spent: 0, buys: 0, firstBuy: -1, sec: null, mods: [],
          hull: 1, chg: 0, ctg: -1, bub: 0, lastHit: -99, aaT: 0, slow: 0, streak: 0, hitBy: {}, plan: null,
          hpK: 0, spdK: 0, cdK: 0, dr: 0, L: null, def: 0, fk: 1, ph: 0, ram: 0,
          rammed: null, burn: 0, burnBy: -1, tow: 0, towBy: -1, smk: 0, mark: 0,
          shb: 0, shbCd: 0, ob: 0, obCd: 0, capT: 0 });
      }
    }
    if (on) on("minion", {});
  }
  // v1.6 기함 — 첫 REINFORCE 시 팀당 1척(1회만)
  if (!m.bossSpawned && m.t >= BOSS_T) {
    m.bossSpawned = true;
    for (let t = 0; t < 2; t++) {
      const sp = { x: AW / 2, y: t === 0 ? AH - 110 : 110 };
      const idx = m.ships.length;
      m.ships.push({ i: idx, id: "bss" + m.nextId++, name: "기함 야마토", team: t, s: "bs", w: "gun", v: 0, sl: 0, bot: true, boss: true, noRespawn: true,
        r: 19, max: 800, hp: 800, spd0: 32, cd0: 1.6, hp0: 800,
        x: sp.x, y: sp.y, vx: 0, vy: 0, a: t === 0 ? -Math.PI / 2 : Math.PI / 2,
        dead: 0, dive: 0, wall: 0, dash: 0, inv: 3, flash: 0, pow: 0, boost: 0, scd: 0,
        kills: 0, deaths: 0, dmg: 0, gold: 0, earn: 0, spent: 0, buys: 0,
        sec: "atorp", mods: ["hull", "hull"], hull: 3, chg: 0, ctg: -1, bub: 0,
        slow: 0, streak: 0, firstBuy: -1, lastHit: -99, aaT: 0, hitBy: {}, cd: .5, cd2: 1,
        shb: 0, shbCd: 0, ob: 0, obCd: 0, hpK: 0, spdK: 0, cdK: 0, dr: 0,
        L: null, def: 0.08, fk: 1.3, ph: 0, ram: 0, rammed: null, burn: 0, burnBy: -1,
        tow: 0, towBy: -1, smk: 0, mark: 0, capT: 0 });
    }
    if (on) on("boss", {});
  }
}

function endMatch(m, win, on) { if (m.over) return; m.over = true; m.win = win; if (on) on("end", { win, score: m.score.slice() }); }

// 등대(줄다리기): 0 파랑 본진 · 1 파랑 전진 · 2 가운데 · 3 빨강 전진 · 4 빨강 본진. 진행 prog −1(빨강) ~ 0(중립) ~ +1(파랑)
//   팀 t 는 자기 쪽 바로 옆 등대를 가진 등대만 공격할 수 있다(가운데 → 상대 전진 → 상대 본진). 상대 본진 점령 = 승리
//   점령한 등대는 잠김(처음 30초, 두 번째부터 20초, 그동안 다시 못 빼앗음). 수가 많은 쪽이 민다. 내 등대는 적에게 미사일, 본진 등대는 전진 등대가 있을 때만 더 빠르고 세게(홈 이점). 가운데(중립)는 근처 배 모두에게 포격
function canAttack(m, t, i) { const F = m.forts, f = F[i]; if (!f || f.owner === t || f.lock > 0) return false; if (i >= 5) return true; return t === 0 ? i === 0 || F[i - 1].owner === 0 : i === 4 || F[i + 1].owner === 1; }   // v1.3 측면 거점 항상 쟁탈 가능
const frontOf = (m, t) => { const F = m.forts, ord = t === 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0]; for (const i of ord) if (F[i].owner !== t) return i; return -1; };
const ownedBy = (m, t) => m.forts.filter(f => f.owner === t).length;
const fwdLost = (m, t) => !!m.forts && m.forts.length >= 5 && m.forts[t === 0 ? 1 : 3].owner !== t;
const finalPush = m => !m.ot && m.t >= MATCH_T - FORT.pushT;
function fortStep(m, on) {
  const push = finalPush(m);
  if (push && !m.pushOn) { m.pushOn = true; for (const f of m.forts) f.lock = 0; if (on) on("push", {}); }
  for (const f of m.forts) {
    if (f.lock > 0) f.lock = push ? 0 : Math.max(0, f.lock - DT);
    const n = [0, 0];
    for (const s of m.ships) if (!s.dead && !s.gone && hyp(s.x - f.x, s.y - f.y) < FORT.cap) n[s.team]++;
    f.n = n;
    // v0.4.1: 수가 많은 쪽이 민다(적이 있어도 더 많으면 천천히 진행: 차이만큼). 같으면 멈춤
    const can0 = n[0] && canAttack(m, 0, f.i), can1 = n[1] && canAttack(m, 1, f.i), lead = n[0] - n[1];
    const dir = can0 && lead > 0 ? 1 : can1 && lead < 0 ? -1 : 0;
    if (dir) {
      f.prog = clamp(f.prog + dir * DT / FORT.capT * Math.min(2, Math.abs(lead)) * (n[0] && n[1] ? FORT.contK : 1) * (push ? FORT.pushCap : 1), -1, 1);
      if ((f.owner === 1 && f.prog >= 0) || (f.owner === 0 && f.prog <= 0)) { f.owner = -1; f.cd = 1; if (on) on("neut", { x: f.x, y: f.y, by: f.i }); }
      const t = f.prog >= 1 ? 0 : f.prog <= -1 ? 1 : -1;
      if (t >= 0 && f.owner !== t) { f.owner = t; f.cd = .6; f.caps = (f.caps || 0) + 1; f.lock = f.lockMax = push ? 0 : f.caps > 1 ? FORT.relock : FORT.lock; for (const s of m.ships) if (s.team === t) give(m, s, ECON.cap); if (on) on("cap", { x: f.x, y: f.y, by: f.i, d: t });
        if (f.i === HOMES_OF(1 - t)) endMatch(m, t, on); else if (m.ot) endMatch(m, t, on); }
    } else if (!(n[0] && n[1]) && !(f.owner >= 0 && n[1 - f.owner] && !canAttack(m, 1 - f.owner, f.i))) { const g = f.owner === 0 ? 1 : f.owner === 1 ? -1 : 0, r = DT / (FORT.capT * 2) * (f.n[f.owner] ? 3 : 1); f.prog = f.prog < g ? Math.min(g, f.prog + r) : Math.max(g, f.prog - r); }   // 아무도 못 뺏으면 주인 쪽으로 돌아감(주인 배가 있으면 빨리)
    f.cd -= DT; if (f.cd > 0) continue;
    const home = HOME.includes(f.i) && !fwdLost(m, f.owner), rng = home ? FORT.homeRng : HOME.includes(f.i) ? FORT.exposedRng : FORT.rng;   // 본진 이점은 전진 등대가 있을 때만
    if (f.owner >= 0) {   // 우리 등대: 사거리 안 가장 가까운 적에게 미사일(본진은 더 빠르고 세게)
      let best = null, bd = rng;
      for (const o of m.ships) if (o.team !== f.owner && !o.dead && !o.gone && o.dive <= 0 && !hidden(o, f)) { const d = hyp(o.x - f.x, o.y - f.y); if (d < bd) { bd = d; best = o; } }
      if (best) { const a = Math.atan2(best.y - f.y, best.x - f.x); m.proj.push({ id: m.nextId++, k: "fm", team: f.owner, o: -1, tg: best.i, x: f.x, y: f.y, vx: Math.cos(a) * FORT.mspd, vy: Math.sin(a) * FORT.mspd, spd: FORT.mspd, turn: FORT.turn, life: FORT.life, age: 0, dmg: home ? FORT.homeDmg : FORT.dmg }); f.cd = home ? FORT.homeRof : FORT.rof; if (on) on("fire", { i: -1, by: f.i, w: "fm", x: f.x, y: f.y, a }); }
      else f.cd = .25;
    } else {              // 중립 등대: 근처 배 아무에게나 곡사 포탄(양 팀 모두 맞는다)
      const near = m.ships.filter(o => !o.dead && !o.gone && o.dive <= 0 && hyp(o.x - f.x, o.y - f.y) < FORT.nz);
      if (near.length) { const o = near[Math.floor(m.R() * near.length)], T = FORT.nT, cx = o.x + o.vx * T * .8, cy = o.y + o.vy * T * .8;
        for (let j = 0; j < FORT.nB; j++) { const a = m.R() * 6.283, r = j ? FORT.nSpread * (.6 + m.R() * .4) : m.R() * 10; lob(m, "sh", -1, -1, f.x, f.y, cx + Math.cos(a) * r, cy + Math.sin(a) * r, T + j * .12, FORT.nDmg, FORT.nRad, FORT.nH); }
        f.cd = FORT.nRof; if (on) on("fire", { i: -1, by: f.i, w: "sh", x: f.x, y: f.y, a: Math.atan2(o.y - f.y, o.x - f.x) }); }
      else f.cd = .3;
    }
  }
}

// 보급 상자: 대칭 두 자리에 같이 뜬다
function crateStep(m) {
  // v2.9: 크레이트 살림: 상점 없으면 크레이트도 안 나옴
  m.crateT -= DT; if (m.crateT > 0) return;
  m.crateT = CRATE.every;
  if (m.crates.filter(c => !c.cen).length > CRATE.max - 2) return;
  const half = CRATE_SPOTS.length / 2, used = new Set(m.crates.map(c => c.spot)), free = [];
  for (let j = 0; j < half; j++) if (!used.has(j) && !used.has(j + half)) free.push(j);
  if (!free.length) return;
  const j = free[Math.floor(m.R() * free.length)], k = m.R() < .5 ? "rep" : "pow";
  for (const s of [j, j + half]) m.crates.push({ id: m.nextId++, x: CRATE_SPOTS[s][0], y: CRATE_SPOTS[s][1], k, spot: s });
}

// ───────── 판 안 상점 (v0.4 · brief '상점·인벤토리·배 성장 설계' 2·3절) ─────────
// 금화: 판마다 시작 60에서. 시간·격침·도움·포대·상자·현상금으로 번다. 덤덤항 부두(우리 출발점 둘레) 안이거나 가라앉아 기다리는 동안만 산다
const ECON = { start: 105, perSec: 1.0, kill: 40, assist: 18, assistT: 4, cap: 30, crate: 10, bAt: 3, bBase: 30, bStep: 10, bMax: 60, cbGap: 3, cbK: 1.3, sell: .6, dock: 160, magicAt: 60, remote: 1.25, near: 350 };   // v2.4 kill 35→40 assist 15→18 cap 25→30(상점 활용 유도) remote 1.35→1.25(부두 밖 값 완화, 상점 무시 73% 대응) · v2.3 perSec .85→1.0(판 7분 보상) · v0.9 remote: 부두 밖 값 배수 · near: 이만큼 가까우면 봇은 부두까지 가서 제값에 산다
// 보조 무기 칸(1칸): 주무기와 따로, 사거리 안 가장 가까운 적을 자동으로. 마법은 팀마다 같은 것 1개, 60초 뒤부터
const SUBW = {
  shot: { cost: 150, cls: "short", rng: 130, rof: 1.1, dmg: 2.3, nb: 5, fan: .42, spd: 420 },
  mg: { cost: 120, cls: "mid", rng: 180, rof: .22, dmg: 1.25, spd: 400 },
  arc: { cost: 170, cls: "long", rng: 320, min: 120, rof: 2.2, dmg: 24, rad: 30, T: 1.25, H: 170 },
  snipe: { cost: 180, cls: "long", rng: 260, rngMax: 380, chg: 3.5, d0: 7, d1: 22, spd: 600, kb: 140 },   // kb: v0.6 쏠 때 배가 뒤로 밀리는 힘(반동)
  fish: { cost: 250, cls: "magic", magic: 1, rng: 230, rof: 8, warn: .5, d: [14, 9, 6], hop: 110, slow: .6, slowK: .6 },
  clam: { cost: 220, cls: "magic", magic: 1, rng: 220, rof: 9.5, warn: .5, rad: 90, t: 2.5, pull: 55 },
  rkt: { cost: 140, cls: "short", rng: 150, rof: 1.6, dmg: 3.4, nb: 4, fan: .3, spd: 330 },   // v0.6 로켓 포드: 가까이 4연발
  laser: { cost: 185, cls: "mid", rng: 200, rof: 2.8, dur: .5, tickT: .1, dmg: 1.5 },        // v0.9 값 160→185·피해 2.3→1.5·연사 2.2→2.8(0.1초마다 맞혀 상대 항진·따개비를 끊는 힘이 커서 피해보다 값으로)(원격 보급으로 일찍 사게 되자 3척 빌드 71%)        // v0.7 2.8→2.3(봇이 고르게 사자 3척 빌드 71%) · v0.6 레이저: 즉시 닿는 빔 0.5초(0.1초마다 피해), 섬에 막힘
  // v0.7 새 무기(뒤에 붙임 — 상태 압축 번호 그대로). 쓰는 맛이 겹치지 않게: 부채꼴 지속 화염 + 불붙음 / 맞히면 끌어당김 / 따라가 싸우는 드론 /
  //   느린 관통 탄 / 잠항한 배도 쫓는 어뢰 / 옆으로 꺾여 돌아 들어오는 장거리 미사일 / 공중에서 갈라지는 집속탄 / 시야 밖 초장거리 곡사 / 특수 4종(쏠 때를 스스로 고름)
  flame: { cost: 150, cls: "short", rng: 115, rof: 1.8, dur: .8, tickT: .2, dmg: 1.6, cone: .55, burn: 2.5, bps: 1.6 },   // 화염방사기: 0.8초 부채꼴(여러 척) + 2.5초 불붙음(잠항하면 꺼짐)
  harp: { cost: 130, cls: "short", rng: 170, rof: 3, dmg: 10, spd: 430, tow: .8, pull: 140, stop: 46 },                 // 작살: 맞은 적을 0.8초 동안 내 쪽으로 끌어옴(섬에 막힘)
  drone: { cost: 190, cls: "mid", rng: 240, rof: 9, n: 2, life: 7, spd: 160, hit: 110, dmg: 1.3, frof: .55, leash: 420, orbit: 55 },   // 공격 드론 2대: 7초 동안 적을 쫓아가 쏨(CIWS 격추·전자전에 길 잃음)
  plasma: { cost: 170, cls: "mid", rng: 215, rof: 2.7, dmg: 8.5, spd: 240, r: 9, pierce: .7 },                           // 플라스마: 느린 큰 탄이 배를 뚫고 지나감(다음 배는 70%)
  atorp: { cost: 160, cls: "mid", rng: 230, rof: 3.4, dmg: 8.5, spd: 150, turn: 1.6, life: 2.2, deep: 1 },               // 음향 어뢰: 느리게 쫓아가고, 잠항한 잠수함도 맞힘(바위·섬에 막힘)
  cruise: { cost: 210, cls: "long", rng: 430, min: 140, rof: 5, dmg: 15, spd: 210, turn: 2.4, bend: .9, straight: .55, life: 3.6, far: 1 },   // 순항 미사일: 옆으로 꺾여 나갔다 돌아 들어옴, 우리 편이 본 적이면 시야 밖도
  cluster: { cost: 180, cls: "long", rng: 340, min: 130, rof: 3, T: 1.35, H: 190, n: 6, dmg: 6.5, rad: 15, spread: 55, bT: .35 },   // 집속탄: 떨어질 자리 위에서 6발로 갈라져 넓게
  howz: { cost: 190, cls: "long", rng: 560, min: 220, rof: 3.8, dmg: 34, rad: 28, T: 2.6, H: 420, far: 1 },               // 장거리 곡사포: 아주 멀리 느리게 크게(우리 편이 본 적)
  smoke: { cost: 220, cls: "magic", magic: 1, sup: 1, rng: 200, rof: 12, rad: 95, t: 5 },          // 연막: 5초 구름 — 안의 배는 60 밖 적이 조준 못 함(다치고 적이 가까울 때)
  jam: { cost: 240, cls: "magic", magic: 1, sup: 1, rng: 240, rof: 10, rad: 170, t: 3.5 },           // 전자전 교란: 3.5초 내 둘레 — 들어온 적 유도탄·드론·함재기가 표적을 잃음
  sonar: { cost: 200, cls: "magic", magic: 1, sup: 1, rng: 320, rof: 7.5, mark: 4, amp: .15 },        // 소나 핑: 320 안 적을 4초 표시(숨기·잠항 풀림, 받는 피해 +15% · v0.9 +12→+15·연사 9→7.5)
  repd: { cost: 260, cls: "magic", magic: 1, sup: 1, rng: 240, rof: 11, heal: 12, t: 3, spd: 220 },  // 수리 드론: 가장 다친 우리 배(나 포함)에게 날아가 3초 동안 +12
};
const JAMMABLE = new Set(["msl", "fm", "cruise"]);   // 전자전에 표적을 잃는 유도탄(음향 어뢰는 소리로 쫓아서 안 걸림)
const SUB_KEYS = Object.keys(SUBW);
// 모듈 칸(기본 2, 선체 보강 2단·3단에서 1칸씩). 같은 모듈 두 개 금지
const MODS = {
  whale: { cost: 140, dr: .08 },          // 받는 피해 −8%(v0.9 −12 → −8), 한 발 4 이하는 추가 −1
  bubble: { cost: 150, regen: 7 },        // 첫 공격 1번을 막고 터짐, 5초 안 맞으면 다시(brief 8초 → 봇 리그로 5초)
  dolphin: { cost: 130, spd: .08 },       // 평소 속도 +8%(v0.9 +10 → +8)
  wind: { cost: 130, cd: .2 },            // 배 스킬 대기 −20%
  barnacle: { cost: 140, wait: 7, hps: .5 }, // 6초 안 맞으면 초당 +0.8 (brief 3초·+3 → 줄다리기 봇 리그에서 너무 세서)
  aa: { cost: 160, every: 3, rng: 105, n: 1 },   // v0.9 1.8초 2발 → 3초 1발(빌드 독식 66.5%) // 파리채 포탑: 나를 쫓는 미사일 1.8초에 한 쌍(2발) 격추(brief 2.5초·1발 → 봇 리그로)
  // v0.8 새 모듈 6종(뒤에 붙임 — 상태 압축 비트 순서 그대로). 기존 모듈·무기와 겹치지 않게: 위기 때만 켜지는 보호막 / 맞히면 스킬이 빨리 참 /
  //   숨은 잠수함·연막 꿰뚫어 조준 / 불·감속·끌림 짧게 / 맞으면 잠깐 빨라짐 / 보조 무기 대기 짧게
  sboost: { cost: 150, at: .35, t: 3, cut: .45, every: 22 },   // 보호막 부스터: 체력이 35% 아래로 떨어지면 3초 보호막(받는 피해 −45%), 22초에 한 번
  cap: { cost: 130, cut: .3, gap: .5 },                        // 에너지 충전팩: 적에게 피해를 주면 배 스킬 대기 −0.3초(0.5초에 한 번)
  buoy: { cost: 110, far: 260, smoke: 120 },                   // 소나 부표: 숨은 잠수함을 260까지(기본 165), 연막 속 적을 120까지(기본 60) 조준
  foam: { cost: 110, k: .35 },                                 // 화재 진압: 불붙음·감속·작살 끌림 지속 ×0.35
  afterb: { cost: 120, t: 1.5, k: 1.35, every: 6 },            // 추진기 과급: 맞으면 1.5초 동안 속도 +35%, 6초에 한 번
  mag: { cost: 140, k: .82 },                                  // 탄약 확장: 보조 무기 대기 −18%(레일건은 충전 시간 −18%)
  // v1.0 새 모듈 3종(사용자 2026-12-04 '상점 추가'): 최대 체력 / 격침 보상 / 무기 피해
  plate: { cost: 150, hp: .12 },                               // 강화 선체: 최대 체력 +12%
  salvage: { cost: 120, k: .4 },                               // 인양 크레인: 격침·도움 크레딧 +40%
  fcs: { cost: 160, k: .08 },                                  // 사격 통제: 무기 피해 +8%
};
const magK = sh => hasMod(sh, "mag") ? MODS.mag.k : 1;   // v0.8 탄약 확장
const resK = sh => hasMod(sh, "foam") ? MODS.foam.k : 1;  // v0.8 화재 진압(불·감속·끌림 지속)
const MOD_KEYS = Object.keys(MODS);
const HULL = [null, { slots: 2, hp: 0, spd: 0 }, { cost: 170, slots: 3, hp: .08, spd: 0 }, { cost: 280, slots: 4, hp: .06, spd: .04 }];
const CAPS = { hp: .35, spd: .2, dr: .4, rof: .2, cd: .3 };   // 어떤 조합으로도 넘지 않는 상한
const SHOP_WHY = ["", "away", "poor", "dup", "full", "max", "early", "magic1", "bad", "seq"];   // seq(v2.1.2): 장갑은 현재 Lv+1 단계만
const DOCK = [0, 1].map(t => spawnPos(t, 1)), dockOf = team => DOCK[team];
const inDock = sh => hyp(sh.x - dockOf(sh.team).x, sh.y - dockOf(sh.team).y) < ECON.dock;
const inMarket = sh => MARKETS.some(q => hyp(sh.x - q[0], sh.y - q[1]) < MARKET.r);   // v0.6 맵 시장(중립): 어느 팀이든 무기·배를 산다
const canShop = sh => sh.dead > 0 || inDock(sh) || inMarket(sh);
// v0.9 원격 보급(기준 v2 경제): 부두·시장 밖에서도 무기·모듈·선체 보강을 산다 — 값 ×ECON.remote(보급선 배달비). 전설 배는 부두·시장에서만
//   (v0.8 까지 '부두에서만' → 사러 돌아가는 손해가 품목 가치보다 커서 '상점 무시' 팀이 74% 이김)
const remoteK = sh => canShop(sh) ? 1 : ECON.remote;
const priceOf = (sh, base) => Math.ceil(base * remoteK(sh));
const slotsOf = sh => HULL[sh.hull].slots - 2 + (sh.L ? LEG[sh.L].slot : 2);
const hasMod = (sh, k) => !!sh.mods && sh.mods.includes(k);
function itemCost(it) { return it === "hull" ? null : SUBW[it] ? SUBW[it].cost : MODS[it] ? MODS[it].cost : LEG[it] ? LEG[it].cost : null; }
const legTrade = sh => sh.L ? Math.floor(LEG[sh.L].cost * ECON.sell) : 0;   // 전설 배를 바꿔 타면 지금 배 값의 60%를 돌려받음
// 산 것에서 나오는 값(상한 적용). 장갑 최대가 오르면 지금 장갑도 같이 오른다
function applyStats(sh) {
  const S = SHIPS[sh.s]; let hp = 0, spd = 0;
  for (let t = 2; t <= sh.hull; t++) { hp += HULL[t].hp; spd += HULL[t].spd; }
  if (hasMod(sh, "dolphin")) spd += MODS.dolphin.spd;
  if (hasMod(sh, "plate")) hp += MODS.plate.hp;
  sh.hpK = Math.min(CAPS.hp, hp); sh.spdK = Math.min(CAPS.spd, spd);
  sh.cdK = Math.min(CAPS.cd, hasMod(sh, "wind") ? MODS.wind.cd : 0); sh.dr = Math.min(CAPS.dr, hasMod(sh, "whale") ? MODS.whale.dr : 0);
  const nm = Math.round((sh.hp0 || S.hp) * (1 + sh.hpK) * 10) / 10; if (!sh.dead) sh.hp = Math.min(nm, sh.hp + Math.max(0, nm - sh.max)); sh.max = nm;
  if (!hasMod(sh, "bubble")) sh.bub = 0;
}
function give(m, sh, g) { sh.gold += g; sh.earn += g; }
// 사기·팔기 한 번(방장 권위: 판을 돌리는 쪽만 부른다). a = { k: "buy"|"sell", it }. 돌려주는 값: "" = 됨, 아니면 SHOP_WHY 의 까닭
function shopCheck(m, sh, a) {
  if (!a || (a.k !== "buy" && a.k !== "sell")) return "bad";
  // v2.9: 구매 살림
  const it = a.it;
  if (!canShop(sh) && (LEG[it] || m.noRemote)) return "away";
  if (LEG[it] && LEG[it].mk && !inMarket(sh) && sh.dead <= 0) return "away";
  if (a.k === "sell") { if (it === "sec") return sh.sec ? "" : "bad"; return hasMod(sh, it) ? "" : "bad"; }
  if (LEG[it]) { if (a.k !== "buy") return "bad"; if (sh.L === it) return "dup"; return sh.gold + legTrade(sh) >= LEG[it].cost ? "" : "poor"; }
  if (it === "hull") { if (sh.hull >= 3) return "max"; if (a.lv !== sh.hull + 1) return Number.isInteger(a.lv) && a.lv <= sh.hull ? "dup" : "seq";   /* Codex 검수: lv 필수(빠지거나 이상하면 거부) */ return sh.gold >= priceOf(sh, HULL[sh.hull + 1].cost) ? "" : "poor"; }   // v2.1.2 P1-A 회귀 R37: 카드 단계(lv)를 요청에 실어 현재+1 이 아니면 거부
  if (SUBW[it]) { const W = SUBW[it]; if (sh.sec === it) return "dup"; if (!wsOf(sh)) return "full";
    if (W.magic) { if (m.t < ECON.magicAt) return "early"; if (m.ships.some(o => o !== sh && o.team === sh.team && o.sec === it)) return "magic1"; }
    const refund = sh.sec ? Math.floor(SUBW[sh.sec].cost * ECON.sell) : 0; return sh.gold + refund >= priceOf(sh, W.cost) ? "" : "poor"; }
  if (MODS[it]) { if (hasMod(sh, it)) return "dup"; if (sh.mods.length >= slotsOf(sh)) return "full"; return sh.gold >= priceOf(sh, MODS[it].cost) ? "" : "poor"; }
  return "bad";
}
function shopDo(m, sh, a, on) {
  const why = shopCheck(m, sh, a);
  if (!why) {
    const it = a.it;
    if (a.k === "sell") { const c = it === "sec" ? SUBW[sh.sec].cost : MODS[it].cost; sh.gold += Math.floor(c * ECON.sell); sh.spent -= c; if (it === "sec") { sh.sec = null; sh.chg = 0; sh.ctg = -1; } else sh.mods = sh.mods.filter(x => x !== it); }
    else if (LEG[it]) { const tr = legTrade(sh); if (sh.L) sh.spent -= LEG[sh.L].cost; sh.gold += tr - LEG[it].cost; sh.spent += LEG[it].cost; sh.buys++; setLegend(sh, it); }
    else if (it === "hull") { const pc = priceOf(sh, HULL[sh.hull + 1].cost); sh.hull++; sh.gold -= pc; sh.spent += HULL[sh.hull].cost; sh.buys++; }
    else if (SUBW[it]) { if (sh.sec) { sh.gold += Math.floor(SUBW[sh.sec].cost * ECON.sell); sh.spent -= SUBW[sh.sec].cost; } sh.sec = it; sh.gold -= priceOf(sh, SUBW[it].cost); sh.spent += SUBW[it].cost; sh.cd2 = .5; sh.chg = 0; sh.ctg = -1; sh.buys++; }
    else { sh.mods.push(it); sh.gold -= priceOf(sh, MODS[it].cost); sh.spent += MODS[it].cost; if (it === "bubble") { sh.bub = 1; } sh.buys++; }
    if (sh.firstBuy < 0 && a.k === "buy") sh.firstBuy = m.t;
    applyStats(sh);
  }
  if (on) on("shop", { i: sh.i, x: sh.x, y: sh.y, w: a && a.it || "", d: why ? 0 : 1, by: Math.max(0, SHOP_WHY.indexOf(why)), k: a && a.k });
  return why;
}
// 섬이 두 점 사이를 가리는가(외눈 저격포 조준선)
function losBlocked(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
  for (const I of ISLES) { const u = clamp(((I[0] - x1) * dx + (I[1] - y1) * dy) / L2, 0, 1), px = x1 + dx * u - I[0], py = y1 + dy * u - I[1]; if (px * px + py * py < I[2] * I[2] * .8) return true; }
  return false;
}
// v0.7 특수 무기: 쏠 때를 스스로 고른다. 쏘면 true
//   연막 = 다쳤고(85% 아래) 적이 가까울 때 내 자리에 구름 · 전자전 = 나·우리 편을 노리는 적 유도탄이 가까울 때(없으면 다쳤고 적이 가까울 때)
//   소나 = 320 안에 적이 있으면(숨은 잠수함·잠항한 배 포함) · 수리 드론 = 240 안 우리 배(나 포함) 중 80% 아래로 가장 다친 배에게
function supFire(m, sh, W, on) {
  const k = sh.sec, near = r => m.ships.some(o => o.team !== sh.team && !o.dead && !o.gone && hyp(o.x - sh.x, o.y - sh.y) < r);
  if (k === "smoke") { if (sh.hp > sh.max * .85 || !near(W.rng)) return false;
    m.proj.push({ id: m.nextId++, k: "smoke", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: 0, vy: 0, life: W.t, age: 0 }); return true; }
  if (k === "jam") { const thr = m.proj.some(p => p.team !== sh.team && ((p.tg != null && JAMMABLE.has(p.k)) || ((p.k === "drone" || p.k === "jet") && p.jt >= 0)) && hyp(p.x - sh.x, p.y - sh.y) < W.rad + 60);
    if (!thr && (sh.hp > sh.max * .7 || !near(W.rng))) return false;
    m.proj.push({ id: m.nextId++, k: "jam", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: 0, vy: 0, life: W.t, age: 0 }); return true; }
  if (k === "sonar") { const hit = m.ships.filter(o => o.team !== sh.team && !o.dead && !o.gone && hyp(o.x - sh.x, o.y - sh.y) < W.rng); if (!hit.length) return false;
    for (const o of hit) { o.mark = W.mark; o.dive = 0; }   // 잠항한 배는 떠오른다
    sh.seen = SUB.reveal; if (on) on("ping", { x: sh.x, y: sh.y, i: sh.i, d: hit.length }); return true; }
  if (k === "repd") { let t = null, lo = .8; for (const o of m.ships) if (o.team === sh.team && !o.dead && !o.gone && hyp(o.x - sh.x, o.y - sh.y) < W.rng && o.hp / o.max < lo) { lo = o.hp / o.max; t = o; } if (!t) return false;
    m.proj.push({ id: m.nextId++, k: "repd", team: sh.team, o: sh.i, ht: t.i, x: sh.x, y: sh.y, tx: t.x, ty: t.y, vx: 0, vy: 0, life: 1.6 + W.t, heal: 0, age: 0 }); return true; }
  return false;
}
// 보조 무기 쏘기 (step 안에서 배마다)
function fireSub(m, sh, on) {
  const W = SUBW[sh.sec];
  if (sh.sec === "snipe") {   // 같은 적이 보이고 사거리 안이면 모은다. 놓치거나 섬에 가리면 0부터
    const rng = W.rng + (W.rngMax - W.rng) * Math.min(1, sh.chg / W.chg);
    let t = sh.ctg >= 0 ? m.ships[sh.ctg] : null;
    const okT = o => o && !o.dead && !o.gone && o.dive <= 0 && o.team !== sh.team && !hidden(o, sh) && hyp(o.x - sh.x, o.y - sh.y) <= rng && !losBlocked(sh.x, sh.y, o.x, o.y);
    if (!okT(t)) { sh.chg = 0; sh.ctg = -1; t = null; let bd = W.rng; for (const o of m.ships) if (okT(o)) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d <= bd) { bd = d; t = o; } } if (t) sh.ctg = t.i; return; }
    sh.chg += DT / magK(sh); sh.seen = SUB.reveal;   // v0.8 탄약 확장이면 빨리 모음 · 모으는 동안은 조준선이 보이므로 숨지 못한다
    if (sh.chg >= W.chg) { const p = lead(sh.x, sh.y, t, W.spd), a = Math.atan2(p.y - sh.y, p.x - sh.x), dmg = W.d1;
      sh.vx -= Math.cos(a) * W.kb; sh.vy -= Math.sin(a) * W.kb;   // v0.6 반동: 쏜 배가 뒤로 밀림
      m.proj.push({ id: m.nextId++, k: "snipe", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(a) * W.spd, vy: Math.sin(a) * W.spd, life: (W.rngMax + 30) / W.spd, age: 0, dmg });
      sh.chg = 0; sh.ctg = -1; sh.cd2 = .4; sh.seen = SUB.reveal; sh.boost = 0; if (on) on("fire", { i: sh.i, w: "snipe", x: sh.x, y: sh.y, a, sub: 1 }); }
    return;
  }
  if (sh.cd2 > 0) return;
  if (W.sup) {   // v0.7 특수: 쏠 때를 스스로 고른다(조건이 안 맞으면 기다림)
    if (!supFire(m, sh, W, on)) { sh.cd2 = .25; return; }
    sh.cd2 = W.rof * magK(sh); sh.boost = 0; if (on) on("fire", { i: sh.i, w: sh.sec, x: sh.x, y: sh.y, a: sh.a, sub: 1 }); return; }
  let best = null, bd = W.rng;
  for (const o of m.ships) if (o.team !== sh.team && !o.dead && (o.dive <= 0 || W.deep) && (!hidden(o, sh) || (W.deep && o.s === "ss" && !(o.smk > 0))) && (!W.min || hyp(o.x - sh.x, o.y - sh.y) >= W.min) && (!W.far || spotted(m, sh.team, o))) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d <= bd) { bd = d; best = o; } }
  if (!best) { sh.cd2 = .12; return; }
  const ang = Math.atan2(best.y - sh.y, best.x - sh.x);
  if (sh.sec === "shot") { for (let j = 0; j < W.nb; j++) { const aj = ang + (j / (W.nb - 1) - .5) * W.fan + (m.R() - .5) * .06; m.proj.push({ id: m.nextId++, k: "shot", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(aj) * W.spd, vy: Math.sin(aj) * W.spd, life: W.rng / W.spd, age: 0, dmg: W.dmg }); } }
  else if (sh.sec === "mg") { const p = lead(sh.x, sh.y, best, W.spd), a = Math.atan2(p.y - sh.y, p.x - sh.x) + (m.R() - .5) * .08; m.proj.push({ id: m.nextId++, k: "mg", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(a) * W.spd, vy: Math.sin(a) * W.spd, life: (W.rng + 20) / W.spd, age: 0, dmg: W.dmg }); }
  else if (sh.sec === "arc") { const q = { x: best.x + best.vx * W.T * .8, y: best.y + best.vy * W.T * .8 }; lob(m, "arc", sh.team, sh.i, sh.x, sh.y, q.x + (m.R() - .5) * 12, q.y + (m.R() - .5) * 12, W.T, W.dmg, W.rad, W.H); }
  else if (sh.sec === "rkt") { for (let j = 0; j < W.nb; j++) { const aj = ang + (j / (W.nb - 1) - .5) * W.fan + (m.R() - .5) * .08; m.proj.push({ id: m.nextId++, k: "rkt", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(aj) * W.spd, vy: Math.sin(aj) * W.spd, life: W.rng / W.spd + .05, age: 0, dmg: W.dmg }); } }
  else if (sh.sec === "laser") m.proj.push({ id: m.nextId++, k: "laser", team: sh.team, o: sh.i, lt: best.i, x: sh.x, y: sh.y, tx: best.x, ty: best.y, vx: best.x - sh.x, vy: best.y - sh.y, life: W.dur, tick: 0, age: 0, dmg: W.dmg });
  else if (sh.sec === "flame") m.proj.push({ id: m.nextId++, k: "flame", team: sh.team, o: sh.i, lt: best.i, x: sh.x, y: sh.y, a: ang, vx: Math.cos(ang), vy: Math.sin(ang), life: W.dur, tick: 0, age: 0 });
  else if (sh.sec === "harp") { const p = lead(sh.x, sh.y, best, W.spd), a = Math.atan2(p.y - sh.y, p.x - sh.x); m.proj.push({ id: m.nextId++, k: "harp", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(a) * W.spd, vy: Math.sin(a) * W.spd, tx: sh.x, ty: sh.y, life: (W.rng + 20) / W.spd, age: 0, dmg: W.dmg, att: -1 }); }
  else if (sh.sec === "drone") { for (let j = 0; j < W.n; j++) { const a = ang + (j ? 1 : -1) * 1.1; m.proj.push({ id: m.nextId++, k: "drone", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(a) * W.spd, vy: Math.sin(a) * W.spd, life: W.life, age: 0, jt: best.i, cd: .5 + j * .25, jam: 0 }); } }
  else if (sh.sec === "plasma") { const p = lead(sh.x, sh.y, best, W.spd), a = Math.atan2(p.y - sh.y, p.x - sh.x); m.proj.push({ id: m.nextId++, k: "plasma", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(a) * W.spd, vy: Math.sin(a) * W.spd, life: (W.rng + 30) / W.spd, age: 0, dmg: W.dmg, hit: [] }); }
  else if (sh.sec === "atorp") m.proj.push({ id: m.nextId++, k: "atorp", team: sh.team, o: sh.i, tg: best.i, x: sh.x, y: sh.y, vx: Math.cos(ang) * W.spd, vy: Math.sin(ang) * W.spd, spd: W.spd, turn: W.turn, life: W.life, age: 0, dmg: W.dmg });
  else if (sh.sec === "cruise") { sh.cside = -(sh.cside || -1); const a = ang + sh.cside * W.bend; m.proj.push({ id: m.nextId++, k: "cruise", team: sh.team, o: sh.i, tg: best.i, x: sh.x, y: sh.y, vx: Math.cos(a) * W.spd, vy: Math.sin(a) * W.spd, spd: W.spd, turn: W.turn, life: W.life, age: 0, dmg: W.dmg }); }
  else if (sh.sec === "cluster") { const q = { x: best.x + best.vx * W.T * .7, y: best.y + best.vy * W.T * .7 }; lob(m, "cluster", sh.team, sh.i, sh.x, sh.y, q.x + (m.R() - .5) * 16, q.y + (m.R() - .5) * 16, W.T, 0, W.spread, W.H); }
  else if (sh.sec === "howz") { const q = { x: best.x + best.vx * W.T * .5, y: best.y + best.vy * W.T * .5 }; lob(m, "howz", sh.team, sh.i, sh.x, sh.y, q.x + (m.R() - .5) * 20, q.y + (m.R() - .5) * 20, W.T, W.dmg, W.rad, W.H); }
  else if (sh.sec === "fish") m.proj.push({ id: m.nextId++, k: "fish", team: sh.team, o: sh.i, tg: best.i, x: best.x, y: best.y, vx: 0, vy: 0, t: W.warn, life: W.warn + 1, age: 0 });
  else if (sh.sec === "clam") { const tx = best.x + best.vx * W.warn, ty = best.y + best.vy * W.warn; m.proj.push({ id: m.nextId++, k: "clam", team: sh.team, o: sh.i, x: sh.x, y: sh.y, sx: sh.x, sy: sh.y, tx: clamp(tx, 4, AW - 4), ty: clamp(ty, 4, AH - 4), fly: W.warn, life: W.warn + W.t, age: 0 }); }
  sh.cd2 = W.rof * magK(sh); sh.seen = SUB.reveal; sh.boost = 0;   // v0.8 탄약 확장 · 보조 무기도 쏘면 잠수정이 드러나고 항진이 끝난다
  if (on) on("fire", { i: sh.i, w: sh.sec, x: sh.x, y: sh.y, a: ang, sub: 1 });
}
// 봇 사는 순서 6종 + 눈치 봇(상대 조합을 보고 막는 품목 하나 먼저)
const BUY_PLANS = {
  short: ["shot", "dolphin", "hull", "whale", "barnacle", "hull", "bubble"],
  mid: ["mg", "wind", "hull", "dolphin", "whale", "hull", "barnacle"],
  long: ["arc", "whale", "hull", "barnacle", "hull", "dolphin", "wind"],
  magic: ["dolphin", "MAGIC", "hull", "bubble", "hull", "wind", "whale"],
  defense: ["whale", "bubble", "hull", "barnacle", "hull", "mg", "dolphin"],
  random: null, counter: null,
};
const MAGIC_KEYS = SUB_KEYS.filter(k => SUBW[k].magic), BOT_MOD_SWAP = .45;
const PLAN_KEYS = Object.keys(BUY_PLANS), PLAN_PICK = PLAN_KEYS.concat(["counter"]);   // 눈치 봇은 두 배로 자주
function counterPick(m, sh) {   // 적 조합을 보고 막는 품목 하나
  const en = m.ships.filter(o => o.team !== sh.team), cnt = k => en.filter(o => o.w === k).length, sc = s => en.filter(o => o.s === s).length;
  const opts = [["aa", cnt("msl") * 1.2 + (m.forts.some(f => f.owner === 1 - sh.team) ? .5 : 0)], ["bubble", cnt("torp") * 1.2 + cnt("mine") * .9], ["whale", cnt("gun") * .9], ["shot", sc("dd") * .8], ["arc", sc("bb") * .9], ["mg", sc("ss") * .5], ["atorp", sc("ss") * .75], ["howz", sc("bb") * .7], ["buoy", sc("ss") * .6], ["foam", en.filter(o => o.sec === "flame" || o.sec === "harp" || o.sec === "fish").length * 1.1]];
  opts.sort((a, b) => b[1] - a[1]); return opts[0][0];
}
function botPlan(m, sh, mem) {
  if (mem.plan) return mem.plan;
  const R = mem.R, kind = sh.plan || PLAN_PICK[Math.floor(R() * PLAN_PICK.length)];
  let L;
  if (Array.isArray(kind)) { mem.planKind = "custom"; mem.plan = kind.slice(); mem.pi = 0; return mem.plan; }
  if (kind === "random") { const pool = SUB_KEYS.filter(k => !SUBW[k].magic).concat(MOD_KEYS); L = []; L.push(pool.splice(Math.floor(R() * 4), 1)[0]); while (pool.length) L.push(pool.splice(Math.floor(R() * pool.length), 1)[0]); L.splice(2, 0, "hull"); L.splice(5, 0, "hull"); }
  else if (kind === "counter") L = [counterPick(m, sh)].concat(BUY_PLANS.mid.filter(x => x !== "mg"));
  else L = BUY_PLANS[kind].slice();
  if (kind === "short" || kind === "mid" || kind === "long") { const pool = SUB_KEYS.filter(k => SUBW[k].cls === kind); L[0] = pool[Math.floor(R() * pool.length)]; }   // v0.7: 계열 안 무기를 고르게(새 무기 포함)
  if (kind !== "random") for (let j = 1; j < L.length; j++) if (MODS[L[j]] && R() < BOT_MOD_SWAP) { const pool = MOD_KEYS.filter(k => !L.includes(k)); if (pool.length) L[j] = pool[Math.floor(R() * pool.length)]; }   // v0.8: 모듈 자리는 일부를 12종 중 아무것으로(새 모듈 포함)
  mem.planKind = kind; mem.plan = L; mem.pi = 0; return L;
}
// 봇이 지금 살 것(살 수 있으면 하나). 마법 차례인데 팀에 이미 있으면 다른 마법, 그것도 있으면 무지개 곡사포
function botBuy(m, sh, mem) {
  if (m.t < (mem.buyT || 0)) return null;
  mem.buyT = m.t + .25;
  const at = canShop(sh), dk = dockOf(sh.team);
  if (!at && (m.noRemote || hyp(dk.x - sh.x, dk.y - sh.y) < ECON.near)) return null;   // v0.9 부두가 가까우면 가서 제값에, 멀면 원격 보급(×1.2)
  const L = botPlan(m, sh, mem);
  if (mem.leg === undefined) { const r = mem.R(); mem.leg = r < .45 ? null : LEG_KEYS[Math.min(LEG_KEYS.length - 1, Math.floor(Math.pow(mem.R(), 1.6) * LEG_KEYS.length))]; }   // v0.6: 봇 절반쯤은 전설 배 하나를 노린다(싼 배일수록 자주)
  if (mem.leg && sh.L !== mem.leg && mem.pi >= (LEG[mem.leg].cost >= 540 ? 1 : 2)) { const a = { k: "buy", it: mem.leg }, why = shopCheck(m, sh, a); if (!why) return a; if ((why === "poor" || why === "away") && m.t < MATCH_T - 60) return null; }
  while (mem.pi < L.length) {
    let it = L[mem.pi];
    if (it === "MAGIC") { if (m.t < ECON.magicAt) { if (L.length - mem.pi > 1 && !L.slice(mem.pi + 1).includes("dolphin")) {} return null; } const free = MAGIC_KEYS.filter(k => !m.ships.some(o => o.team === sh.team && o.sec === k)); it = free.length ? free[Math.floor(mem.R() * free.length)] : "arc"; L[mem.pi] = it; }
    const a = it === "hull" ? { k: "buy", it, lv: sh.hull + 1 } : { k: "buy", it }, why = shopCheck(m, sh, a);   // v2.1.3 봇도 장갑은 단계를 실어 보냄
    if (!why) { mem.pi++; return a; }
    if (why === "early") return null;
    if (why === "poor") {   // 판 막바지엔 모으던 비싼 것 대신 지금 살 수 있는 다음 품목(남는 금화 줄이기)
      if (m.t < MATCH_T - 70) return null;
      for (let j = mem.pi + 1; j < L.length; j++) { const b = L[j] === "hull" ? { k: "buy", it: "hull", lv: sh.hull + 1 } : { k: "buy", it: L[j] }; if (L[j] !== "MAGIC" && !shopCheck(m, sh, b)) { L.splice(j, 1); return b; } }
      return null; }
    mem.pi++;   // dup·full·max·magic1 → 다음 품목
  }
  return null;
}

// 한 걸음. inputs[i] = {mx,my(−1~1), sk(bool), buy({k,it}, 상점 — 방장·혼자 판에서만 반영)}
function step(m, inputs, on) {
  if (m.over) return;
  m.t += DT; m.tick = (m.tick || 0) + 1; const payNow = m.tick % 15 === 0;   // 시간 수입은 0.5초마다 한 번에(계산 가볍게)
  for (const sh of m.ships) {
    const S = SHIPS[sh.s];
    if (sh.flash > 0) sh.flash -= DT;
    // 금화: 시간 수입(3점 이상 지는 팀은 ×1.3) · 상점(부두 안이거나 가라앉아 기다리는 동안)
    if (payNow) { const behind = m.score[1 - sh.team] - m.score[sh.team] >= ECON.cbGap; give(m, sh, ECON.perSec * DT * 15 * (behind ? ECON.cbK : 1)); }
    if (sh.gone) continue;   // v2.9.5: 침몰 완료된 noRespawn 배 skip (O(n²) 방지)
    const inp0 = inputs[sh.i]; if (inp0 && inp0.buy) shopDo(m, sh, inp0.buy, on);
    if (sh.dead > 0) {
      if (sh.noRespawn) { sh.dead = Math.max(.001, sh.dead - DT); if (sh.dead <= .001) sh.gone = true; }   // v2.9.5: gone=true → 모든 루프 skip
      if (!sh.noRespawn) {   // v1.5 noRespawn: 미니언·포탑은 부활 없음
        sh.dead -= DT;
        if (sh.dead <= 0) { const sp = spawnPos(sh.team, sh.k); Object.assign(sh, { dead: 0, x: sp.x, y: sp.y, vx: 0, vy: 0, hp: sh.max, inv: SPAWN_INV, boost: BOOST.t, pow: 0, cd: .5, cd2: .5, a: sh.team === 0 ? -Math.PI / 2 : Math.PI / 2, bub: hasMod(sh, "bubble") ? 1 : 0, lastHit: m.t, burn: 0, tow: 0, mark: 0, smk: 0, shb: 0, ob: 0 }); if (on) on("respawn", { i: sh.i, x: sp.x, y: sp.y }); }
      }
      continue;
    }
    sh.inv = Math.max(0, sh.inv - DT); if (sh.blind > 0) sh.blind -= DT; sh.cd -= DT; sh.seen = Math.max(0, (sh.seen || 0) - DT); sh.scd = Math.max(0, sh.scd - DT); sh.scd2 = Math.max(0, (sh.scd2 || 0) - DT);
    if (sh.inf && sh.gold < 50000) sh.gold = 99999;   // v1.0 테스트: 내 크레딧 무제한(혼자 판)
    if (sh.dive > 0) sh.hp = Math.min(sh.max, sh.hp + SKILL.dive.regen * DT);
    sh.dash = Math.max(0, sh.dash - DT); sh.wall = Math.max(0, sh.wall - DT); sh.dive = Math.max(0, sh.dive - DT); sh.boost = Math.max(0, sh.boost - DT); sh.pow = Math.max(0, sh.pow - DT);
    sh.slow = Math.max(0, sh.slow - DT); sh.cd2 -= DT; sh.aaT -= DT; sh.ph = Math.max(0, (sh.ph || 0) - DT); sh.ram = Math.max(0, (sh.ram || 0) - DT);
    sh.smk = Math.max(0, (sh.smk || 0) - DT); sh.mark = Math.max(0, (sh.mark || 0) - DT);
    if (sh.mods.length) { sh.shb = Math.max(0, (sh.shb || 0) - DT); sh.shbCd = (sh.shbCd || 0) - DT; sh.ob = Math.max(0, (sh.ob || 0) - DT); sh.obCd = (sh.obCd || 0) - DT; sh.capT = (sh.capT || 0) - DT; }   // v0.8 모듈 타이머
    if (sh.burn > 0) {   // v0.7 불붙음: 0.5초마다 피해(잠항하면 꺼짐)
      if (sh.dive > 0) sh.burn = 0; else { sh.burn -= DT; if (m.tick % 15 === 0) damage(m, m.ships[sh.burnBy] || null, sh, SUBW.flame.bps * .5, "flame", on); }
      if (sh.dead > 0) continue; }
    if (sh.v && sh.ch != null && VARS[sh.s].ch && sh.scd <= 0 && sh.ch < VARS[sh.s].ch) { sh.ch++; if (sh.ch < VARS[sh.s].ch) sh.scd = sh.cd0 * (1 - (sh.cdK || 0)); }   // 번개날치호: 가속 충전 2칸
    if (hasMod(sh, "bubble") && !sh.bub && m.t - sh.lastHit >= MODS.bubble.regen) sh.bub = 1;                       // 거품 방패 다시 생김
    if (hasMod(sh, "barnacle") && m.t - sh.lastHit >= MODS.barnacle.wait) sh.hp = Math.min(sh.max, sh.hp + MODS.barnacle.hps * DT);   // 따개비 수리공
    if (hasMod(sh, "aa") && sh.aaT <= 0) {   // 파리채 포탑: 나를 쫓는 미사일(v0.6: 나를 노리는 전투기도) 하나를 떨군다
      for (let n = 0; n < MODS.aa.n; n++) { let hit = -1, bd = MODS.aa.rng; for (let j = 0; j < m.proj.length; j++) { const p = m.proj[j]; if (p.team !== sh.team && ((p.tg === sh.i && (p.k === "msl" || p.k === "fm" || p.k === "cruise")) || ((p.k === "jet" || p.k === "drone") && p.jt === sh.i))) { const d = hyp(p.x - sh.x, p.y - sh.y); if (d < bd) { bd = d; hit = j; } } }
        if (hit >= 0) { const p = m.proj[hit]; m.proj.splice(hit, 1); sh.aaT = MODS.aa.every; if (on) on("aa", { x: p.x, y: p.y, i: sh.i }); } } }
    const inp = inputs[sh.i] || { mx: 0, my: 0 };
    if (inp.sk) useSkill(m, sh, on);
    if (inp.sk2) useSkill2(m, sh, on);
    let mx = inp.mx || 0, my = inp.my || 0; const ml = hyp(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const reefK = (sh.s === "cr" || sh.s === "bb") && inReef(sh.x, sh.y) ? .55 : 1;   // 암초: 큰 배만 느려짐
    const spd = (sh.spd0 || S.spd) * reefK * (1 + (sh.spdK || 0)) * (sh.slow > 0 ? SUBW.fish.slowK : 1) * (sh.dash > 0 ? SKILL.dash.k : 1) * (sh.ram > 0 ? LSK.ram.k : 1) * (sh.ph > 0 ? LSK.phase.k : sh.dive > 0 ? SKILL.dive.k : 1) * (sh.boost > 0 ? BOOST.k : 1) * (sh.ob > 0 ? MODS.afterb.k : 1);
    if (sh.zig > 0) { sh.zig -= DT; const zt = sh.zigT >= 0 ? m.ships[sh.zigT] : null, za0 = zt && !zt.dead ? Math.atan2(zt.y - sh.y, zt.x - sh.x) : (mx || my) ? Math.atan2(my, mx) : sh.a, za = za0 + (Math.floor(sh.zig / LSK.zig.sw) % 2 ? LSK.zig.turn : -LSK.zig.turn); mx = Math.cos(za); my = Math.sin(za); }   // v1.9
    const k = Math.min(1, DT * 4);                       // 관성 0.25초
    sh.vx += (mx * spd - sh.vx) * k; sh.vy += (my * spd - sh.vy) * k;
    sh.x += sh.vx * DT; sh.y += sh.vy * DT;
    for (const c of CURRENTS) if (sh.x > c[0] && sh.x < c[2] && sh.y > c[1] && sh.y < c[3]) { sh.x += c[4] * DT; sh.y += c[5] * DT; }   // 해류
    for (const w of WHIRLS) { const dx = w[0] - sh.x, dy = w[1] - sh.y, d = hyp(dx, dy); if (d < w[2] && d > 4) { sh.x += dx / d * w[3] * DT; sh.y += dy / d * w[3] * DT; } }   // 소용돌이
    if (sh.tow > 0) { sh.tow -= DT; const T0 = m.ships[sh.towBy]; if (T0 && !T0.dead) { const dx = T0.x - sh.x, dy = T0.y - sh.y, d = hyp(dx, dy) || 1; if (d > SUBW.harp.stop + sh.r + T0.r) { sh.x += dx / d * SUBW.harp.pull * DT; sh.y += dy / d * SUBW.harp.pull * DT; } } else sh.tow = 0; }   // v0.7 작살에 걸리면 끌려감
    if (hyp(sh.vx, sh.vy) > 8) { const ta = Math.atan2(sh.vy, sh.vx); let d = ta - sh.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; sh.a += d * Math.min(1, DT * 8); }
    sh.x = clamp(sh.x, sh.r, AW - sh.r); sh.y = clamp(sh.y, sh.r, AH - sh.r);
    pushOut(sh, sh.r);
    // 자동 사격: 사거리 안 가장 가까운 적(잠항 중이면 못 쏘고, 잠항한 적은 못 노린다)
    if (sh.cd <= 0 && sh.dive <= 0) {
      let best = null, bd = WEAPONS[sh.w].rng;
      for (const o of m.ships) if (o.team !== sh.team && !o.dead && !o.gone && o.dive <= 0 && !hidden(o, sh)) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d <= bd) { bd = d; best = o; } }
      if (best) { fire(m, sh, best, on); sh.cd = WEAPONS[sh.w].rof * (sh.pow > 0 ? CRATE.powK : 1); sh.seen = SUB.reveal; sh.boost = 0; } else sh.cd = .1;
    }
    if (sh.sec && sh.dive <= 0) fireSub(m, sh, on);   // 보조 무기(상점)
    // 보급 상자 줍기
    if (m.crates.length) for (let j = 0; j < m.crates.length; j++) { const c = m.crates[j]; if (hyp(c.x - sh.x, c.y - sh.y) < CRATE.r + sh.r) {
      if (c.k === "rep") sh.hp = Math.min(sh.max, sh.hp + CRATE.rep); else if (c.k === "pow") sh.pow = CRATE.pow;
      else if (c.k === "gold") { { give(m, sh, CENTER.gold); for (const o of m.ships) if (o !== sh && o.team === sh.team) give(m, o, CENTER.ally); } }   // 중앙 금괴: 주운 배 큰 돈 + 우리 편도 조금
      else { sh.hp = sh.max; sh.pow = CENTER.elite; }   // 정예 보급: 수리 가득 + 연사 오래
      m.crates.splice(j--, 1); give(m, sh, ECON.crate); if (on) on("crate", { x: c.x, y: c.y, i: sh.i, w: c.k }); } }
  }
  // 배끼리 밀어내기
  for (let a = 0; a < m.ships.length; a++) for (let b = a + 1; b < m.ships.length; b++) {
    const A = m.ships[a], B = m.ships[b]; if (A.dead || B.dead) continue;
    const dx = B.x - A.x, dy = B.y - A.y, d = hyp(dx, dy), min = A.r + B.r;
    if (d < min && d > 0) { const p = (min - d) / 2, ux = dx / d, uy = dy / d; A.x -= ux * p; A.y -= uy * p; B.x += ux * p; B.y += uy * p; }
    if (d < min + 4 && A.team !== B.team) for (const [X, Y, sg] of [[A, B, 1], [B, A, -1]]) if (X.ram > 0 && X.rammed && !X.rammed.includes(Y.i)) {   // v0.6 충각 돌격: 부딪힌 적 피해 + 밀어냄(한 번 돌진에 한 척 한 번)
      X.rammed.push(Y.i); damage(m, X, Y, LSK.ram.dmg, "ram", on); const ux = dx / (d || 1) * sg, uy = dy / (d || 1) * sg; Y.vx += ux * LSK.ram.push * 3; Y.vy += uy * LSK.ram.push * 3; Y.x += ux * LSK.ram.push * .4; Y.y += uy * LSK.ram.push * .4; pushOut(Y, Y.r);
      if (on) on("boom", { x: (X.x + Y.x) / 2, y: (X.y + Y.y) / 2, k: "ram", d: 2 }); }
  }
  fortStep(m, on);
  crateStep(m);
  mapStep(m, on);
  // 포탄(곡사)·어뢰·미사일·기뢰
  const keep = [];
  for (const p of m.proj) {
    p.age = (p.age || 0) + DT;
    const own = p.o >= 0 ? m.ships[p.o] : null;
    if (p.lob) {
      p.u += DT / p.T;
      if (p.u < 1) { p.x = p.sx + (p.tx - p.sx) * p.u; p.y = p.sy + (p.ty - p.sy) * p.u; keep.push(p); continue; }
      p.x = p.tx; p.y = p.ty;
      if (p.k === "cluster") {   // v0.7 집속탄: 떨어질 자리 위에서 작은 탄 6발로 갈라져 넓게 흩어짐(각각 떨어질 자리 원이 보임)
        const W = SUBW.cluster; for (let j = 0; j < W.n; j++) { const a = j / W.n * 6.2832 + m.R() * .8, r = W.spread * (.3 + .7 * m.R()); keep.push(lob(m, "bomb", p.team, p.o, p.x, p.y, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, W.bT + m.R() * .15, W.dmg, W.rad, 28)); m.proj.pop(); }
        if (on) on("split", { x: p.x, y: p.y, by: p.o }); continue; }
      if (isleAt(p.x, p.y, -4)) { if (on) on("boom", { x: p.x, y: p.y, k: p.k, d: 1 }); continue; }
      let hit = false;
      for (const o of m.ships) { if (o.team === p.team || o.dead || o.dive > 0) continue; if (hyp(o.x - p.x, o.y - p.y) < p.rad + o.r * .8) { damage(m, own, o, p.dmg, p.k, on); hit = true; } }
      if (on) on("boom", { x: p.x, y: p.y, k: p.k, d: hit ? 2 : 0 });
      continue;
    }
    if (p.k === "fish") {   // 번개 물고기: 0.5초 예고(표적에 보라 고리) 뒤 첫 적 → 110 안 다음 적 → 그다음(최대 3척), 맞은 배 0.6초 느려짐
      const t0 = m.ships[p.tg]; if (t0) { p.x = t0.x; p.y = t0.y; }
      p.t -= DT; if (p.t > 0) { if (t0 && !t0.dead) keep.push(p); continue; }
      const W = SUBW.fish, hitL = []; let cur = t0 && !t0.dead && t0.dive <= 0 ? t0 : null, px = own ? own.x : p.x, py = own ? own.y : p.y;
      for (let j = 0; j < W.d.length && cur; j++) { if (on) on("zap", { x: px, y: py, i: cur.i, by: p.o }); hitL.push(cur); damage(m, own, cur, W.d[j], "fish", on); cur.slow = W.slow * resK(cur); px = cur.x; py = cur.y;
        let nx = null, nd = W.hop; for (const o of m.ships) if (o.team !== p.team && !o.dead && !o.gone && o.dive <= 0 && !hitL.includes(o)) { const d = hyp(o.x - px, o.y - py); if (d < nd) { nd = d; nx = o; } } cur = nx; }
      continue;
    }
    if (p.k === "clam") {   // 소용돌이 조개: 0.5초 날아가(떨어질 자리 예고) 반경 90 소용돌이 2.5초, 안의 적을 가운데로
      const W = SUBW.clam; p.life -= DT;
      if (p.fly > 0) { p.fly -= DT; const u = 1 - Math.max(0, p.fly) / W.warn; p.x = p.sx + (p.tx - p.sx) * u; p.y = p.sy + (p.ty - p.sy) * u; if (p.fly <= 0 && on) on("clam", { x: p.x, y: p.y, by: p.o }); keep.push(p); continue; }
      if (p.life <= 0) continue;
      p.skip = p.skip || [];
      for (const o of m.ships) { if (o.team === p.team || o.dead) continue; const dx = p.x - o.x, dy = p.y - o.y, d = hyp(dx, dy); if (d > W.rad || d < 3) continue;
        if (o.bub && !p.skip.includes(o.i)) { o.bub = 0; o.lastHit = m.t; p.skip.push(o.i); if (on) on("pop", { x: o.x, y: o.y, i: o.i, by: p.o }); continue; }
        if (p.skip.includes(o.i)) continue;
        o.x += dx / d * W.pull * DT; o.y += dy / d * W.pull * DT; pushOut(o, o.r); }
      keep.push(p); continue;
    }
    // ── v0.7 새 무기 ──
    if (p.k === "flame") {   // 화염방사기: 쏜 배에 붙은 부채꼴. 0.2초마다 안의 적 모두(섬 뒤 제외)에 피해 + 불붙임
      const W = SUBW.flame; p.life -= DT; if (!own || own.dead || own.dive > 0 || p.life <= 0) continue;
      p.x = own.x; p.y = own.y; const t = m.ships[p.lt]; if (t && !t.dead) { let da = Math.atan2(t.y - own.y, t.x - own.x) - p.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; p.a += clamp(da, -4 * DT, 4 * DT); }
      p.vx = Math.cos(p.a); p.vy = Math.sin(p.a);
      p.tick -= DT; if (p.tick <= 1e-6) { p.tick += W.tickT;
        for (const o of m.ships) { if (o.team === p.team || o.dead || o.dive > 0) continue; const dx = o.x - own.x, dy = o.y - own.y, d = hyp(dx, dy); if (d > W.rng + o.r) continue;
          let da = Math.atan2(dy, dx) - p.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; if (Math.abs(da) > W.cone + o.r / Math.max(d, 1)) continue; if (losBlocked(own.x, own.y, o.x, o.y)) continue;
          if (damage(m, own, o, W.dmg, "flame", on) > 0) { o.burn = W.burn * resK(o); o.burnBy = own.i; } } }
      keep.push(p); continue; }
    if (p.k === "harp") {   // 작살: 날아가다(줄은 쏜 배에) 맞으면 박혀서 0.8초 끌어옴. 섬에 막힘. 채프(거품)에 막히면 안 박힘
      const W = SUBW.harp; if (!own || own.dead) continue; p.tx = own.x; p.ty = own.y; p.life -= DT;
      if (p.att >= 0) { const t = m.ships[p.att]; if (p.life <= 0 || !t || t.dead || !(t.tow > 0)) continue; p.x = t.x; p.y = t.y; keep.push(p); continue; }
      if (p.life <= 0) continue;
      p.x += p.vx * DT; p.y += p.vy * DT; if (isleAt(p.x, p.y, 0)) { if (on) on("boom", { x: p.x, y: p.y, k: "harp", d: 1 }); continue; }
      let hitT = null; for (const o of m.ships) { if (o.team === p.team || o.dead || o.dive > 0) continue; if (hyp(o.x - p.x, o.y - p.y) < o.r + 4) { hitT = o; break; } }
      if (hitT) { const d = damage(m, own, hitT, p.dmg, "harp", on); if (on) on("boom", { x: p.x, y: p.y, k: "harp", d: 2 }); if (d > 0 && !hitT.dead) { hitT.tow = W.tow * resK(hitT); hitT.towBy = own.i; p.att = hitT.i; p.life = hitT.tow; p.x = hitT.x; p.y = hitT.y; keep.push(p); } continue; }
      keep.push(p); continue; }
    if (p.k === "drone") {   // 공격 드론: 쏜 배 둘레(420) 적을 쫓아가 둘레를 돌며 쏨. 전자전에 걸리면 1.5초 길을 잃음
      const W = SUBW.drone; p.life -= DT; if (p.life <= 0 || !own || own.dead) { if (on) on("boom", { x: p.x, y: p.y, k: "drone", d: 0 }); continue; }
      let t = p.jt >= 0 ? m.ships[p.jt] : null;
      if (p.jam > 0) { p.jam -= DT; t = null; p.jt = -1; }
      else if (!t || t.dead || t.dive > 0 || hyp(t.x - own.x, t.y - own.y) > W.leash) { t = null; let bd = W.leash; for (const o of m.ships) if (o.team !== p.team && !o.dead && !o.gone && o.dive <= 0 && !hidden(o, own)) { const d = hyp(o.x - own.x, o.y - own.y); if (d < bd) { bd = d; t = o; } } p.jt = t ? t.i : -1; }
      const oa = p.age * 2.4 + p.id, cx = t ? t.x : own.x, cy = t ? t.y : own.y, R0 = t ? W.orbit : 40, gx = cx + Math.cos(oa) * R0, gy = cy + Math.sin(oa) * R0;
      const want = Math.atan2(gy - p.y, gx - p.x), cur = Math.atan2(p.vy, p.vx); let da = want - cur; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const na = cur + clamp(da, -4.5 * DT, 4.5 * DT), sp = p.jam > 0 ? W.spd * .6 : W.spd; p.vx = Math.cos(na) * sp; p.vy = Math.sin(na) * sp; p.x = clamp(p.x + p.vx * DT, 4, AW - 4); p.y = clamp(p.y + p.vy * DT, 4, AH - 4);
      p.cd -= DT; if (t && p.cd <= 0 && hyp(t.x - p.x, t.y - p.y) < W.hit) { p.cd = W.frof; damage(m, own, t, W.dmg, "drone", on); if (on) on("strafe", { x: p.x, y: p.y, i: t.i, by: p.o, d: 1 }); }
      keep.push(p); continue; }
    if (p.k === "plasma") {   // 플라스마: 느린 큰 탄. 배를 뚫고 지나가며(같은 배 한 번) 다음 배부터 70%. 섬에 막힘
      const W = SUBW.plasma; p.life -= DT; if (p.life <= 0) { if (on) on("boom", { x: p.x, y: p.y, k: "plasma", d: 0 }); continue; }
      p.x += p.vx * DT; p.y += p.vy * DT; if (isleAt(p.x, p.y, 0)) { if (on) on("boom", { x: p.x, y: p.y, k: "plasma", d: 1 }); continue; }
      for (const o of m.ships) { if (o.team === p.team || o.dead || o.dive > 0 || p.hit.includes(o.i)) continue; if (hyp(o.x - p.x, o.y - p.y) < o.r + W.r) { p.hit.push(o.i); damage(m, own, o, p.dmg, "plasma", on); p.dmg *= W.pierce; if (on) on("boom", { x: p.x, y: p.y, k: "plasma", d: 2 }); } }
      keep.push(p); continue; }
    if (p.k === "smoke") {   // 연막: 구름 안의 배(양 팀)는 60 밖에서 조준되지 않음
      const W = SUBW.smoke; p.life -= DT; if (p.life <= 0) continue;
      for (const o of m.ships) if (!o.dead && !o.gone && hyp(o.x - p.x, o.y - p.y) < W.rad) o.smk = .2;
      keep.push(p); continue; }
    if (p.k === "jam") {   // 전자전 교란: 쏜 배를 따라다니는 원. 들어온 적 유도탄은 표적을 잃고 옆으로 빗나감, 드론·함재기는 1.5초 길을 잃음
      const W = SUBW.jam; p.life -= DT; if (!own || own.dead || p.life <= 0) continue; p.x = own.x; p.y = own.y;
      for (const q of m.proj) { if (q.team === p.team || q === p || hyp(q.x - p.x, q.y - p.y) > W.rad) continue;
        if (q.tg != null && JAMMABLE.has(q.k)) { q.tg = null; const sp = hyp(q.vx, q.vy), a = Math.atan2(q.vy, q.vx) + (m.R() < .5 ? -1 : 1) * (.5 + m.R() * .5); q.vx = Math.cos(a) * sp; q.vy = Math.sin(a) * sp; if (on) on("jammed", { x: q.x, y: q.y, by: p.o }); }
        else if ((q.k === "drone" || q.k === "jet") && !(q.jam > 0)) { q.jam = 1.5; q.jt = -1; if (on) on("jammed", { x: q.x, y: q.y, by: p.o }); } }
      keep.push(p); continue; }
    if (p.k === "repd") {   // 수리 드론: 다친 우리 배로 날아가 붙어서 3초 동안 수리
      const W = SUBW.repd, t = m.ships[p.ht]; p.life -= DT; if (p.life <= 0 || !t || t.dead) continue;
      const dx = t.x - p.x, dy = t.y - p.y, d = hyp(dx, dy); p.tx = t.x; p.ty = t.y;
      if (d > 12 && !p.on) { const st = Math.min(d, W.spd * DT); p.x += dx / d * st; p.y += dy / d * st; p.vx = dx / d; p.vy = dy / d; }
      else { p.on = 1; p.x = t.x; p.y = t.y; const h = Math.max(0, Math.min(W.heal / W.t * DT, t.max - t.hp, W.heal - p.heal)); t.hp += h; p.heal += h; t.rep = 1;
        if (p.heal >= W.heal - 1e-6 || t.hp >= t.max - 1e-6) { if (on && p.heal >= 1) on("repdone", { x: t.x, y: t.y, i: t.i, d: Math.round(p.heal), by: p.o }); continue; } }
      keep.push(p); continue; }
    if (p.k === "laser") {   // v0.6 레이저: 빔은 쏜 배에 붙어 있고, 표적이 사거리·시야 안이면 0.1초마다 피해. 섬이 가리면 거기서 멈춤
      const L0 = SUBW.laser; p.life -= DT; if (!own || own.dead || p.life <= 0) continue;
      if (p.ym) { keep.push(p); continue; }   // v1.9 야마토 포: 쏜 순간 피해를 다 줬고, 빛줄기만 잠깐 남는다
      p.x = own.x; p.y = own.y; const t = m.ships[p.lt]; let okT = !!t && !t.dead && t.dive <= 0 && hyp(t.x - own.x, t.y - own.y) < L0.rng * 1.15;
      if (okT) { p.tx = t.x; p.ty = t.y; } const be = beamEnd(p.x, p.y, p.tx, p.ty); if (be) { p.tx = be.x; p.ty = be.y; okT = false; } p.vx = p.tx - p.x; p.vy = p.ty - p.y;
      p.tick -= DT; if (p.tick <= 1e-6) { p.tick += L0.tickT; if (okT) damage(m, own, t, p.dmg, "laser", on); }
      keep.push(p); continue; }
    if (p.k === "jet") {   // v0.6 함재기: 항공모함 둘레 적을 찾아 날아가 기총 사격(가까이 지나갈 때), 없으면 모함 둘레를 돈다
      const J = LSK.jets; p.life -= DT; if (p.life <= 0 || !own || own.dead) { if (on) on("boom", { x: p.x, y: p.y, k: "jet", d: 0 }); continue; }
      let t = p.jt >= 0 ? m.ships[p.jt] : null;
      if (p.jam > 0) { p.jam -= DT; t = null; p.jt = -1; }   // v0.7 전자전에 걸리면 잠깐 길을 잃음
      else if (!t || t.dead || t.dive > 0 || hyp(t.x - own.x, t.y - own.y) > J.rng * 1.3) { t = null; let bd = J.rng; for (const o of m.ships) if (o.team !== p.team && !o.dead && !o.gone && o.dive <= 0 && !hidden(o, own)) { const d = hyp(o.x - own.x, o.y - own.y); if (d < bd) { bd = d; t = o; } } p.jt = t ? t.i : -1; }
      const oa = p.age * 1.7 + p.id, gx = t ? t.x : own.x + Math.cos(oa) * J.orbit, gy = t ? t.y : own.y + Math.sin(oa) * J.orbit;
      const want = Math.atan2(gy - p.y, gx - p.x), cur = Math.atan2(p.vy, p.vx); let da = want - cur; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const na = cur + clamp(da, -3.2 * DT, 3.2 * DT); p.vx = Math.cos(na) * J.spd; p.vy = Math.sin(na) * J.spd; p.x = clamp(p.x + p.vx * DT, 4, AW - 4); p.y = clamp(p.y + p.vy * DT, 4, AH - 4);
      p.cd -= DT; if (t && p.cd <= 0 && hyp(t.x - p.x, t.y - p.y) < J.hit && Math.abs(da) < .7) { p.cd = J.rof; damage(m, own, t, J.dmg, "jet", on); if (on) on("strafe", { x: p.x, y: p.y, i: t.i, by: p.o }); }
      keep.push(p); continue; }
    if (p.k === "air" || p.k === "nuke") {   // v0.6 공중 폭격(줄) · 핵 미사일(원): 예고 시간이 끝나면 한 번에
      p.warn -= DT; if (p.warn > 0) { keep.push(p); continue; }
      if (p.k === "air") { const S0 = LSK.strike, ux = p.vx, uy = p.vy;
        for (const o of m.ships) { if (o.team === p.team || o.dead || o.dive > 0) continue; const rx = o.x - p.x, ry = o.y - p.y, al = rx * ux + ry * uy, pe = Math.abs(-rx * uy + ry * ux); if (Math.abs(al) < S0.len / 2 + o.r && pe < S0.w + o.r) damage(m, own, o, S0.dmg, "air", on); }
        if (on) for (let j = 0; j < S0.n; j++) { const f = (j / (S0.n - 1) - .5) * S0.len; on("boom", { x: p.x + ux * f, y: p.y + uy * f, k: "air", d: j }); } }
      else { const N = LSK.nuke; for (const o of m.ships) { if (o.team === p.team || o.dead) continue; const d = hyp(o.x - p.x, o.y - p.y); if (d < N.rad + o.r) damage(m, own, o, N.dmg * (1 - (1 - N.edge) * Math.min(1, d / N.rad)), "nuke", on); }
        if (on) on("nukeBoom", { x: p.x, y: p.y, by: p.o }); }
      continue; }
    p.life -= DT; if (p.life <= 0) { if (p.k === "mine" && on) on("fizz", { x: p.x, y: p.y }); else if (on && p.k !== "torp" && p.k !== "atorp" && p.k !== "shot" && p.k !== "mg" && p.k !== "storm") on("boom", { x: p.x, y: p.y, k: p.k, d: 0 }); continue; }
    if (p.k === "mine") {
      if (p.fly > 0) { p.fly -= DT; const u = 1 - Math.max(0, p.fly) / MINE.fly; p.x = p.sx + (p.tx - p.sx) * u; p.y = p.sy + (p.ty - p.sy) * u; if (p.fly <= 0 && on) on("splash", { x: p.x, y: p.y }); keep.push(p); continue; }
      if (p.arm > 0) { p.arm -= DT; keep.push(p); continue; }
      let trig = false; for (const o of m.ships) if (o.team !== p.team && !o.dead && !o.gone && hyp(o.x - p.x, o.y - p.y) < (p.trig || MINE.trig) + o.r * .5) { trig = true; break; }
      if (trig) {
        for (const o of m.ships) if (o.team !== p.team && !o.dead) { const d = hyp(o.x - p.x, o.y - p.y); if (d < MINE.rad + o.r) damage(m, own, o, p.dmg * (1 - .4 * Math.min(1, d / MINE.rad)), "mine", on); }
        if (on) on("boom", { x: p.x, y: p.y, k: "mine", d: 2 });
        continue;
      }
      keep.push(p); continue;
    }
    if (p.tg != null) {   // 미사일(무기·포대): 표적을 따라 돈다. 잠항하면 놓친다
      const t = m.ships[p.tg];
      if (t && !t.dead && (t.dive <= 0 || p.k === "atorp") && !(p.k === "cruise" && p.age < SUBW.cruise.straight)) { const want = Math.atan2(t.y - p.y, t.x - p.x), cur = Math.atan2(p.vy, p.vx); let d = want - cur; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; const na = cur + clamp(d, -p.turn * DT, p.turn * DT); p.vx = Math.cos(na) * p.spd; p.vy = Math.sin(na) * p.spd; }
    }
    p.x += p.vx * DT; p.y += p.vy * DT;
    if (p.x < -10 || p.x > AW + 10 || p.y < -10 || p.y > AH + 10) continue;
    if (((p.k === "torp" || p.k === "atorp") && blockAt(p.x, p.y, 0)) || (p.k === "snipe" && isleAt(p.x, p.y, 0))) { if (on) on("boom", { x: p.x, y: p.y, k: p.k, d: 1 }); continue; }   // 어뢰·외눈 저격포는 섬에 막힌다(미사일·곡사는 넘어감)
    let gone = false;
    for (const o of m.ships) {
      if (o.team === p.team || o.dead || (o.dive > 0 && p.k !== "atorp")) continue;   // 잠항한 배 위로는 지나간다(음향 어뢰는 잠항한 배도 맞힘)
      if (hyp(o.x - p.x, o.y - p.y) < o.r + (p.k === "torp" || p.k === "atorp" ? 4 : 3)) { damage(m, own, o, p.dmg, p.k, on); if (on && p.k !== "mg" && p.k !== "shot") on("boom", { x: p.x, y: p.y, k: p.k, d: 2, tm: p.tm }); gone = true; break; }
    }
    if (!gone) keep.push(p);
  }
  m.proj = keep;
  if (!m.over) {
    if (!m.ot && m.t >= MATCH_T) { const c0 = ownedBy(m, 0), c1 = ownedBy(m, 1);   // 시간 끝: 등대를 더 가진 팀 → 같으면 격침 많은 팀 → 그래도 같으면 연장(다음 점령·격침이 승리)
      if (c0 !== c1) endMatch(m, c0 > c1 ? 0 : 1, on); else if (m.score[0] !== m.score[1]) endMatch(m, m.score[0] > m.score[1] ? 0 : 1, on); else { m.ot = true; if (on) on("ot", {}); } }
    else if (m.ot && m.t >= MATCH_T + OT_T) endMatch(m, -1, on);
  }
}

// ───────── 봇 ─────────
// q: 솜씨 0~1 (반응 시간·회피·스킬 타이밍). 사람 근사 = q .55 (반응 0.4초)
// 넓은 바다: 적이 가까우면 싸우고, 아니면 보급 상자 → 맡은 포대(가운데·서·동) → 빼앗긴 포대 → 보이는 적 순으로 간다. 섬은 돌아간다
function steer(sh, dx, dy) {
  let ax = dx, ay = dy;
  for (const I of OBST) {
    const vx = I[0] - sh.x, vy = I[1] - sh.y, along = vx * dx + vy * dy, reach = I[2] + 200;
    if (along < -I[2] || along > reach) continue;
    const perp = vx * -dy + vy * dx, clear = I[2] + sh.r + 30;
    if (Math.abs(perp) >= clear) continue;
    const side = perp > 0 ? -1 : 1, w = (1 - Math.abs(perp) / clear) * 1.8 * (1 - Math.max(0, along) / reach) + .2;
    ax += -dy * side * w; ay += dx * side * w;
  }
  const l = hyp(ax, ay) || 1; return { x: ax / l, y: ay / l };
}
function botGoal(m, sh, mem) {   // 줄다리기: 상자(가까우면) → 위험한 우리 등대 지키기 → 공격할 등대 → 잠겨 있으면 앞줄 등대 지키며 사냥
  const hpF = sh.hp / sh.max, t = sh.team, F = m.forts;
  let best = null, bs = 1e9;
  for (const c of m.crates) { const d = hyp(c.x - sh.x, c.y - sh.y) * (hpF < .6 && c.k === "rep" ? .5 : 1) * (c.cen ? .35 : 1); if (d < bs) { bs = d; best = c; } }   // 중앙 보급은 멀어도 간다
  if (best && bs < 260) return { x: best.x, y: best.y };
  const near = f => hyp(f.x - sh.x, f.y - sh.y);
  if (hpF < .35) { const mine = F.filter(f => f.owner === t); if (mine.length) { const f = mine.reduce((a, b) => near(a) < near(b) ? a : b); return { x: f.x, y: f.y, orbit: 95 }; } }
  // 지키기: 적이 공격할 수 있는 우리 등대에 적이 와 있으면(가까운 배 둘까지)
  const threat = F.filter(f => f.owner === t && f.n[1 - t] > 0 && canAttack(m, 1 - t, f.i));
  if (threat.length) { const f = threat.reduce((a, b) => near(a) < near(b) ? a : b); const mates = m.ships.filter(o => o.team === t && !o.dead && o !== sh && hyp(o.x - f.x, o.y - f.y) < 260).length;
    if (near(f) < 1100 && (mates < 2 || HOME.includes(f.i))) return { x: f.x, y: f.y, orbit: 90 }; }
  const fi = frontOf(m, t), tf = fi >= 0 ? F[fi] : null;
  if (hpF < .45) { const R0 = REPAIR.at[t]; if (hyp(R0[0] - sh.x, R0[1] - sh.y) < 600) return { x: R0[0], y: R0[1], orbit: 20 }; }   // v0.6: 수리 도크가 가까우면 고치러
  if (sh.k === 2 && (!tf || near(tf) > 450)) for (const p of m.posts) if (p.owner !== t && hyp(p.x - sh.x, p.y - sh.y) < 340 && !m.ships.some(o => o.team !== t && !o.dead && !o.gone && hyp(o.x - p.x, o.y - p.y) < 220)) return { x: p.x, y: p.y, orbit: 30 };   // v0.6: 팀에 한 척만 가는 길의 빈 자원 거점을 챙긴다(셋 다 가면 전선이 빔)
  if (tf && canAttack(m, t, fi)) return { x: tf.x, y: tf.y, orbit: 95 };
  // 공격할 등대가 잠겨 있음 → 보이는 적 사냥, 없으면 앞줄(우리가 가진 가장 앞 등대)과 잠긴 등대 사이에서 기다림
  let e = null, ed = 700; for (const o of m.ships) if (o.team !== t && !o.dead && spotted(m, t, o)) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < ed) { ed = d; e = o; } }
  if (e) return { x: e.x, y: e.y };
  const own = F.filter(f => f.owner === t), mine = own.length ? own.reduce((a, b) => (t === 0 ? a.i > b.i : a.i < b.i) ? a : b) : spawnPos(t, 1);
  const g = tf || mine, side = (sh.k - 1) * 120; return { x: clamp(mine.x * .45 + g.x * .55 + side, 60, AW - 60), y: mine.y * .45 + g.y * .55, orbit: 70 };
}
const BOTMEM = new WeakMap();   // v1.3 판 중간에 생기는 배(지원 전함)는 호출 쪽 mems 배열에 자리가 없어 배별로 따로 둔다
function botInput(m, sh, mem) {
  if (sh.gone) return { mx: 0, my: 0 };   // v2.9.5: gone 배 skip
  if (!mem) { mem = BOTMEM.get(sh); if (!mem) BOTMEM.set(sh, mem = {}); }
  if (!mem.R) { mem.R = mulberry32(m.seed * 31 + sh.i * 977 + 5); mem.next = 0; mem.side = mem.R() < .5 ? 1 : -1; mem.flip = 2; mem.out = { mx: 0, my: 0 }; mem.lane = (sh.team === 0 ? [1, 0, 2] : [2, 0, 1])[sh.k % 3]; }
  if (sh.tower) return { mx: 0, my: 0 };   // v1.5 포탑: 이동 없음
  if (sh.minion) {   // v1.5 미니언: 적 기지 직진
    if (sh.dead) return { mx: 0, my: 0 };
    const goal = { x: AW / 2, y: sh.team === 0 ? 100 : AH - 100 };
    let best = null, bd = 300;
    for (const o of m.ships) { if (o.team !== sh.team && !o.dead && !o.gone && o.dive <= 0 && !o.tower) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; best = o; } } }
    const tg = best || goal; const dx = tg.x - sh.x, dy = tg.y - sh.y, d = hyp(dx, dy);
    if (!best && d < 80) { sh.dead = 3; return { mx: 0, my: 0 }; }   // 적 기지 도달 → 소멸
    // v1.7 섬 피하기: 전엔 목표로 직진해 가운데 거점 섬(800,1200)에 정면으로 박혀 못 빠져나옴 → 다른 봇처럼 steer + 막히면 옆으로 비켜 가기
    const a = steer(sh, dx / (d || 1), dy / (d || 1));
    { const mv = hyp(sh.x - (sh._px ?? sh.x), sh.y - (sh._py ?? sh.y)); sh._px = sh.x; sh._py = sh.y; sh._stuck = mv < .4 ? (sh._stuck || 0) + DT : 0;   // 미니언은 mems 칸이 없어 배에 적는다
      if (sh._stuck > .6) { const sd = sh.k % 2 ? 1 : -1; return { mx: a.x * .3 - a.y * sd, my: a.y * .3 + a.x * sd }; } }
    return { mx: a.x, my: a.y };
  }
  if (sh.boss) {   // v1.6 기함: 느리게 적 기지로 전진
    if (sh.dead) return { mx: 0, my: 0 };
    const goal2 = { x: AW / 2, y: sh.team === 0 ? 300 : AH - 300 };
    let best2 = null, bd2 = 600;
    for (const o of m.ships) { if (o.team !== sh.team && !o.dead && !o.gone && o.dive <= 0 && !o.tower) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd2) { bd2 = d; best2 = o; } } }
    const tg2 = best2 || goal2; const dx2 = tg2.x - sh.x, dy2 = tg2.y - sh.y, d2 = hyp(dx2, dy2) || 1;
    return { mx: dx2 / d2 * 0.5, my: dy2 / d2 * 0.5 };
  }
  if (sh.dead) return { mx: 0, my: 0, buy: botBuy(m, sh, mem) };
  if (m.t < mem.next) return { mx: mem.out.mx, my: mem.out.my };
  const buy = botBuy(m, sh, mem);
  const R = mem.R, q = sh.q, react = .55 - .35 * q, SK = skOf(sh);
  mem.next = m.t + .12 + (1 - q) * .1;
  let tgt = null, td = 1e9;
  for (const o of m.ships) { if (o.team === sh.team || o.dead || hidden(o, sh) || !spotted(m, sh.team, o)) continue; const d = hyp(o.x - sh.x, o.y - sh.y) * (o.dive > 0 ? 1.6 : 1) * (o.hp / o.max < .35 ? .75 : 1); if (d < td) { td = d; tgt = o; } }
  let mx = 0, my = 0, sk = false;
  const pref = PREF[sh.w];
  mem.flip -= .15; if (mem.flip <= 0) { mem.side = -mem.side; mem.flip = 1.6 + R() * 2.2; }
  if (tgt && td < pref + 230) {
    const dx = tgt.x - sh.x, dy = tgt.y - sh.y, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const rad = d > pref + 25 ? 1 : d < pref - 25 ? -1 : 0;
    const str = .75;
    mx += ux * rad + -uy * mem.side * str; my += uy * rad + ux * mem.side * str;
    if (SK === "dash" && d > pref + 90 && sh.scd <= 0 && R() < q) sk = true;
    if (SK === "dive" && d < pref * .8 && sh.hp < sh.max * .5 && sh.scd <= 0 && R() < q) sk = true;
    if ((sh.L || LSK[SK]) && sh.scd <= 0 && R() < q) {   // v0.6 전설 배 스킬 · v2.0 새 배 기본 스킬: 가까우면 광역·돌진, 보이면 폭격·함재기·핵
      if ((SK === "volley" || SK === "storm") && d < 170) sk = true; else if (SK === "ram" && d < 150) { sk = true; mx += ux * 1.5; my += uy * 1.5; }
      else if (SK === "strike" && d < LSK.strike.rng) sk = true; else if (SK === "jets" && d < LSK.jets.rng) sk = true; else if (SK === "nuke" && d < LSK.nuke.rng) sk = true;
      else if (SK === "phase" && sh.hp < sh.max * .45) sk = true; }
    // 줄다리기: 지키거나 공격할 등대가 가까우면 싸우면서도 등대 원 안에 머문다(원 밖에서 쏘기만 하면 점령을 못 막고 못 한다)
    const g = botGoal(m, sh, mem); if (g.orbit) { const ox = g.x - sh.x, oy = g.y - sh.y, od = hyp(ox, oy) || 1; if (od > FORT.cap - 30 && od < 650) { const w = Math.min(1.6, (od - FORT.cap + 30) / 60 + .6); mx += ox / od * w; my += oy / od * w; } }
  } else {
    const g = botGoal(m, sh, mem);
    let dx = g.x - sh.x, dy = g.y - sh.y; const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
    if (g.orbit && d < g.orbit + 50) { const rad = d > g.orbit + 10 ? .7 : d < g.orbit - 25 ? -.7 : 0; mx = dx * rad - dy * mem.side * .8; my = dy * rad + dx * mem.side * .8; }
    else { const a = steer(sh, dx, dy); mx = a.x; my = a.y; if (SK === "dash" && d > 520 && sh.scd <= 0 && R() < q * .3) sk = true; }
  }
  // 피하기: 떨어질 자리(곡사)·날아오는 탄(본 지 react초 넘은 것)
  let threat = 0;
  for (const p of m.proj) {
    if (p.team === sh.team) continue;
    if (p.lob) { if (p.age < react || (1 - p.u) * p.T > .45 + .3 * q) continue; const d = hyp(p.tx - sh.x, p.ty - sh.y), reach = p.rad + sh.r + 14; if (d < reach && R() < q + .35) { const w = (1 - d / reach) * 1.8 + .4; mx += (sh.x - p.tx) / (d || 1) * w; my += (sh.y - p.ty) / (d || 1) * w; threat++; } continue; }
    if (p.k === "mine") { if (p.fly > 0) { const d = hyp(p.tx - sh.x, p.ty - sh.y); if (d < 46 && R() < q + .2) { mx += (sh.x - p.tx) / d * 1.6; my += (sh.y - p.ty) / d * 1.6; threat++; } } else { const d = hyp(p.x - sh.x, p.y - sh.y); if (d < 52) { const k = 1.4; mx += (sh.x - p.x) / d * k; my += (sh.y - p.y) / d * k; } } continue; }
    if (p.k === "clam") { if (p.fly > 0 || p.life > 0) { const d = hyp(p.tx - sh.x, p.ty - sh.y); if (d < SUBW.clam.rad + 20 && R() < q + .2) { mx += (sh.x - p.tx) / (d || 1) * 1.5; my += (sh.y - p.ty) / (d || 1) * 1.5; threat++; } } continue; }
    if (p.k === "fish" || NODODGE.has(p.k) || (p.k === "harp" && p.att >= 0)) continue;
    if (p.age < react) continue;
    const rx = sh.x - p.x, ry = sh.y - p.y, sp = hyp(p.vx, p.vy) || 1, along = (rx * p.vx + ry * p.vy) / sp;
    if (along < 0 || along > 130) continue;
    const perp = (rx * -p.vy + ry * p.vx) / sp;
    if (Math.abs(perp) < sh.r + 16) { const sgn = perp >= 0 ? 1 : -1; const w = (1.5 - along / 130) * (.4 + q); mx += -p.vy / sp * sgn * w; my += p.vx / sp * sgn * w; threat++; }
  }
  if (threat) {
    if (sh.scd <= 0 && R() < q * .9) { if (SK === "wall" || SK === "dash" || (SK === "dive" && sh.hp < sh.max * .75) || (SK === "phase" && threat > 1)) sk = true; }
  }
  if (SK === "heal" && sh.hp < sh.max * .55 && sh.scd <= 0 && R() < q + .2) sk = true;
  // 섬·벽
  for (const I of OBST) { const dx = sh.x - I[0], dy = sh.y - I[1], d = hyp(dx, dy); if (d < I[2] + sh.r + 22) { mx += dx / d * 1.2; my += dy / d * 1.2; } }
  if (sh.x < 40) mx += .8; if (sh.x > AW - 40) mx -= .8; if (sh.y < 40) my += .8; if (sh.y > AH - 40) my -= .8;
  // 장보기: 다음 품목을 살 금화가 있고 다쳤으면 부두로(가까울 때) — 사람처럼 '돌아가서 산다'
  if (mem.plan && mem.pi < mem.plan.length) { const it = mem.plan[mem.pi], saving = mem.leg && sh.L !== mem.leg && mem.pi >= (LEG[mem.leg].cost >= 540 ? 1 : 2) && m.t < MATCH_T - 60, c = saving ? LEG[mem.leg].cost - legTrade(sh) : it === "hull" ? (HULL[sh.hull + 1] || {}).cost : it === "MAGIC" ? 250 : itemCost(it), dk = dockOf(sh.team), d = hyp(dk.x - sh.x, dk.y - sh.y) || 1;
    const late = m.t > MATCH_T - 80 && sh.gold >= MODS.dolphin.cost;   // 막바지: 무엇이든 살 돈이 있으면 장보기
    // v0.9 품목은 원격 보급이 있어 가까울 때만 부두로, 전설 배는 멀어도 돌아감
    if (c && (sh.gold >= c || late) && (saving ? d < 1200 : d < ECON.near + 60)) { mx += (dk.x - sh.x) / d * 1.1; my += (dk.y - sh.y) / d * 1.1; } }
  // 체력이 낮으면 물러난다
  if (sh.hp < sh.max * .3 && tgt && SK !== "heal") { const R0 = REPAIR.at[sh.team], home = { x: R0[0], y: R0[1] }, d = hyp(home.x - sh.x, home.y - sh.y) || 1; mx += (home.x - sh.x) / d * .7; my += (home.y - sh.y) / d * .7; }
  const n = (1 - q) * .5; mx += (R() - .5) * n; my += (R() - .5) * n;
  const l = hyp(mx, my); if (l > 1) { mx /= l; my /= l; }
  mem.out = { mx, my };
  let sk2 = false; const Q2 = sk2Of(sh);
  if (Q2 && (sh.scd2 || 0) <= 0 && R() < q * .8) { const fd = tgt ? hyp(tgt.x - sh.x, tgt.y - sh.y) : 1e9, K2 = Q2.sk;
    if ((K2 === "wall" || K2 === "dive") && (threat > 0 || sh.hp < sh.max * .6) && fd < 320) sk2 = true;
    else if (K2 === "heal" && sh.hp < sh.max * .65) sk2 = true;
    else if (K2 === "strike" && fd < LSK.strike.rng) sk2 = true;
    else if (K2 === "toma" && fd < LSK.toma.rng) sk2 = true;
    else if ((K2 === "torp3" || K2 === "torp5") && fd < 230) sk2 = true;
    else if (K2 === "fleet" && m.ships.some(o => o.team === sh.team && !o.dead && !o.gone && o.hp < o.max * .6 && hyp(o.x - sh.x, o.y - sh.y) < LSK.fleet.rad)) sk2 = true;
    else if ((K2 === "ring8" || K2 === "depth") && fd < 150) sk2 = true;
    else if (K2 === "zig" && fd < 160) sk2 = true;
    else if (K2 === "bigshot" && fd < LSK.bigshot.rng) sk2 = true;
    else if (K2 === "yamato" && fd < LSK.yamato.len * .8) sk2 = true;
    else if ((K2 === "fire2" || K2 === "burn2") && fd < 190) sk2 = true;   // v2.0
    else if ((K2 === "dash2" || K2 === "ram2" || K2 === "rush2") && fd < 170) sk2 = true;
    else if (K2 === "jam2" && fd < LSK.jam2.rad * .8) sk2 = true;
    else if (K2 === "beam2" && fd < LSK.beam2.len * .8) sk2 = true;
    else if (K2 === "swarm2" && fd < 420) sk2 = true;
    else if (K2 === "volley" && fd < 190) sk2 = true; }
  return { mx, my, sk, sk2, buy };
}

const NODODGE = new Set(["flame", "smoke", "jam", "repd", "drone"]);   // 피할 '날아오는 탄'이 아닌 것(붙어 있는 빔·구름·드론)
// 봇만으로 한 판 (리그·자체 검사용)
function simMatch(seed, roster, opt = {}) {
  const m = newMatch(seed, roster), mems = m.ships.map(() => ({})), on = opt.on || null;
  while (!m.over) { const inp = m.ships.map((s, i) => botInput(m, s, mems[i])); step(m, inp, on); if (m.t > MATCH_T + OT_T + 1) break; }
  return m;
}

// 리그: 같은 조합 3척 팀끼리 모든 쌍 대전(편 바꿔 seeds개씩) → 조합별 승률
function league(seeds = 2, q = .8) {
  const N = COMBOS.length, w = new Array(N).fill(0), g = new Array(N).fill(0), h2h = [];
  for (let a = 0; a < N; a++) { h2h.push(new Array(N).fill(null)); }
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
    let wa = 0, n = 0;
    for (let s = 0; s < seeds; s++) for (let side = 0; side < 2; side++) {
      const ta = side, ro = [];
      for (let k = 0; k < 3; k++) ro.push({ id: "a" + k, team: ta, lo: COMBOS[a], bot: true, q });
      for (let k = 0; k < 3; k++) ro.push({ id: "b" + k, team: 1 - ta, lo: COMBOS[b], bot: true, q });
      const m = simMatch(1000 + a * 97 + b * 13 + s * 7 + side, ro);
      const r = m.win === -1 ? .5 : m.win === ta ? 1 : 0; wa += r; n++;
    }
    w[a] += wa; g[a] += n; w[b] += n - wa; g[b] += n; h2h[a][b] = wa / n; h2h[b][a] = 1 - wa / n;
  }
  return { rate: w.map((x, i) => x / g[i]), h2h };
}

// 섞인 팀(빈자리 봇과 같은 무작위 조합) 리그: 실제 판에 가까운 조합별 승률
function mixedLeague(n = 200, q = .75) {
  const N = COMBOS.length, w = new Array(N).fill(0), g = new Array(N).fill(0), side = [0, 0], mw = {}, mg = {};   // v0.8: 판 끝에 든 모듈별 승률·구매율도 같이
  for (let s = 0; s < n; s++) {
    const R = mulberry32(5000 + s), ro = [];
    for (let k = 0; k < 6; k++) ro.push({ id: "p" + k, team: k < 3 ? 0 : 1, lo: COMBOS[Math.floor(R() * N)], bot: true, q });
    const m = simMatch(7000 + s, ro);
    if (m.win >= 0) side[m.win]++;
    ro.forEach(p => { const c = COMBOS.indexOf(p.lo); g[c]++; w[c] += m.win === -1 ? .5 : m.win === p.team ? 1 : 0; });
    m.ships.forEach(sh => { for (const k of sh.mods) { mg[k] = (mg[k] || 0) + 1; mw[k] = (mw[k] || 0) + (m.win === -1 ? .5 : m.win === sh.team ? 1 : 0); } });
  }
  const mod = {}; for (const k of MOD_KEYS) mod[k] = { buy: (mg[k] || 0) / (n * 6), win: mg[k] ? mw[k] / mg[k] : .5, n: mg[k] || 0 };
  return { rate: w.map((x, i) => g[i] ? x / g[i] : .5), games: g, side, mod };
}

// ───────── 결과 ─────────
function starsFor(m, me) { const s = m.ships[me]; if (m.win !== s.team) return 0; return 1 + (s.kills >= 3 ? 1 : 0) + (s.kills >= 3 && s.deaths <= 1 ? 1 : 0); }
function mvpOf(m) { let b = 0, bs = -1; m.ships.forEach((s, i) => { const v = s.kills * 100 + s.dmg - s.deaths * 30; if (v > bs) { bs = v; b = i; } }); return b; }
function resultHash(mid, m) { return fnv(mid + "|" + m.win + "|" + m.score.join(":") + "|" + m.ships.map(s => s.id + ":" + s.kills + ":" + s.deaths).join(",")); }
function ratingDelta(win, oppBots) { return win === 1 ? (oppBots ? 8 : 20) : win === 0 ? (oppBots ? -6 : -15) : 0; }

// ───────── 상태 압축 (방장 → 참가자, 초당 10번) ─────────
// 배: [x·10, y·10, 각·100, 장갑·10, 상태 비트, 부활 남은·10, 스킬 대기·10, 격침, 침몰, 피해]
// 탄: [id, 종류(PK), x, y, 각·10, 팀, 기뢰 상태] + 곡사면 [떨어질 x, y, 진행·100, 꼭대기 높이, 반경] · 미사일이면 [표적]
// 포대: [주인, 진행·100] · 상자: [id, x, y, 종류(0 장갑·1 연사)]
function encodeSnap(m, seq, ev) {
  return { n: seq, T: Math.round(m.t * 100), sc: m.score.slice(), ot: m.ot ? 1 : 0, ov: m.over ? 1 : 0, win: m.win,
    sh: m.ships.map(s => [Math.round(s.x * 10), Math.round(s.y * 10), Math.round(s.a * 100), Math.round(s.hp * 10), (s.dead > 0 ? 1 : 0) | (s.dive > 0 ? 2 : 0) | (s.wall > 0 ? 4 : 0) | (s.dash > 0 ? 8 : 0) | (s.inv > 0 ? 16 : 0) | (s.flash > 0 ? 32 : 0) | (s.pow > 0 ? 64 : 0) | (s.boost > 0 ? 128 : 0) | (s.ph > 0 ? 256 : 0) | (s.ram > 0 ? 512 : 0) | (s.rep ? 1024 : 0) | (s.burn > 0 ? 2048 : 0) | (s.mark > 0 ? 4096 : 0) | (s.smk > 0 ? 8192 : 0) | (s.tow > 0 ? 16384 : 0), Math.round(Math.max(0, s.dead) * 10), Math.round(s.scd * 10), s.kills, s.deaths, Math.round(s.dmg),
      Math.floor(s.gold || 0), s.sec ? SUB_KEYS.indexOf(s.sec) : -1, s.hull || 1, (s.mods || []).reduce((b, k) => b | 1 << MOD_KEYS.indexOf(k), 0), Math.round((s.chg || 0) * 10), s.ctg == null ? -1 : s.ctg, (s.bub ? 1 : 0) | (s.slow > 0 ? 2 : 0) | (s.shb > 0 ? 4 : 0) | (s.ob > 0 ? 8 : 0), s.streak || 0, Math.round(s.max * 10), Math.round(s.earn || 0), s.buys || 0, s.ch || 0, s.L ? LEG_KEYS.indexOf(s.L) : -1, Math.round((s.scd2 || 0) * 10)]),
    pr: m.proj.map(p => { const a = [p.id, PK.indexOf(p.k), Math.round(p.x), Math.round(p.y), Math.round(Math.atan2(p.vy || 0, p.vx || 1) * 10), p.team, p.k === "mine" || p.k === "clam" ? (p.fly > 0 ? 1 : p.arm > 0 ? 2 : 3) : p.k === "air" || p.k === "nuke" ? Math.round(p.warn * 10) : p.k === "harp" ? (p.att >= 0 ? 3 : 1) : p.k === "drone" ? (p.jam > 0 ? 2 : 1) : 0];
      if (p.lob) a.push(Math.round(p.tx), Math.round(p.ty), Math.round(p.u * 100), Math.round(p.H), p.rad); else if (p.tg != null) a.push(p.tg); else if (p.k === "clam" || p.k === "laser" || p.k === "harp" || p.k === "repd") a.push(Math.round(p.tx), Math.round(p.ty)); return a; }),
    fo: m.forts.map(f => [f.owner, Math.round(f.prog * 100), Math.ceil(f.lock || 0), f.lockMax || 0]),
    cr: m.crates.map(c => [c.id, c.x, c.y, CR_K.indexOf(c.k)]),
    po: m.posts.map(p => [p.owner, Math.round(p.prog * 100)]), cn: [Math.round(m.cenT * 10), m.cenN],
    xm: m.ships.slice(m.nR == null ? m.ships.length : m.nR).map(shipMeta),   // v2.1.5 #166: 로스터 밖 배 메타(매 상태마다 — 상태 하나 잃어도 복구)
    ev: ev || [] };
}
// v2.1.7 Codex 재검수: 참가자가 받은 상태는 보낸 이(방장 id)·순번·모양을 다 확인한 뒤에만 쓴다
function snapOk(p, M) { return !!p && typeof p.hid === "string" && p.hid === M.hostId && Array.isArray(p.sc) && p.sc.length === 2 && p.sc.every(Number.isFinite) && (p.ev == null || (Array.isArray(p.ev) && p.ev.length <= 64 && p.ev.every(a => Array.isArray(a) && a.length >= 8 && typeof a[0] === "string" && a.slice(1, 6).every(Number.isFinite)))) && p.sh.every(a => Array.isArray(a) && a.slice(0, 10).every(Number.isFinite)) && Number.isInteger(p.n) && p.n > (M.lastN || 0) && Array.isArray(p.sh) && p.sh.length >= (M.roster ? M.roster.length : 0) && p.sh.length <= XMAX && p.sh.every(a => Array.isArray(a) && a.length >= 10) && Array.isArray(p.pr) && (p.xm == null || Array.isArray(p.xm)) && Number.isFinite(p.T); }
// v2.1.5 지시 #166: 로스터 밖 배(포탑·초계정 웨이브·지원 전함·기함) — 안정된 id + 순번 + 팀 + 함종 + 역할로 참가자 화면에도 만든다
const XROLE = ["tower", "minion", "boss"];
const XMAX = 1024;   // Codex 검수: 10분 판이면 웨이브·지원으로 100척 넘게 쌓인다 — 넉넉히
const XNAME = (rl, id, t) => rl & 1 ? (t === 0 ? "아군 포탑" : "적 포탑") : rl & 2 ? "초계정" : rl & 4 ? "기함 야마토" : /^rf/.test(id) ? "지원 전함" : "배";
function shipMeta(s) { return [s.id, s.i, s.team, s.s, s.w, XROLE.reduce((b, k, j) => b | (s[k] ? 1 << j : 0), 0), s.r, s.max]; }   // 이름은 보내지 않음(역할로 만듦, 대역폭)
function shipFromMeta(a) { const [id, i, team, sk, w, rl, r, max] = a, name = typeof a[8] === "string" ? a[8] : XNAME(rl, id, team); const S = SHIPS[sk] || SHIPS.bb;
  const o = { i, id, name, team, s: SHIPS[sk] ? sk : "bb", w, v: 0, sl: 0, cd0: S.cd, bot: true, noRespawn: rl ? true : false, r, max, hp: max, x: 0, y: 0, vx: 0, vy: 0, a: 0, dead: 0, dive: 0, wall: 0, dash: 0, inv: 0, flash: 0, pow: 0, boost: 0, scd: 0, kills: 0, deaths: 0, dmg: 0, gold: 0, earn: 0, buys: 0, sec: null, mods: [], hull: 1, chg: 0, ctg: -1, bub: 0, slow: 0, streak: 0 };
  XROLE.forEach((k, j) => { if (rl & 1 << j) o[k] = true; }); return o; }
// 참가자 쪽: 받은 상태 두 개 사이를 보간한 '보이는 판'
function applySnap(view, sn) {
  const nR = view.nR != null ? view.nR : 0, N = Array.isArray(sn.sh) ? Math.min(sn.sh.length, XMAX) : 0;
  if (Array.isArray(sn.xm)) { const ids = new Set(view.ships.slice(0, nR).map(s => s.id));   // Codex 검수: 메타는 로스터 칸(0..nR-1)을 못 덮고, 순번·id·필수 필드가 맞아야만 반영
    for (const a of sn.xm) { if (!Array.isArray(a) || typeof a[0] !== "string" || !Number.isInteger(a[1]) || a[1] < nR || a[1] >= N || (a[2] !== 0 && a[2] !== 1) || ids.has(a[0]) || !(+a[6] > 0) || !(+a[7] > 0)) continue; ids.add(a[0]);
      if (!view.ships[a[1]] || view.ships[a[1]].id !== a[0]) view.ships[a[1]] = shipFromMeta(a); } }
  if (view.ships.length > Math.max(N, nR)) view.ships.length = Math.max(N, nR);   // 방장 판에 없는 배는 지움
  for (let i = nR; i < view.ships.length; i++) if (!view.ships[i]) { view.ships[i] = shipFromMeta(["gap" + i, i, 0, "bb", "gun", 0, 1, 1]); view.ships[i].dead = 1; }   // 메타가 빠진 칸은 가라앉은 자리표시(빈 칸 금지)
  view.t = sn.T / 100; view.score = sn.sc; view.ot = !!sn.ot; view.over = !!sn.ov; view.win = sn.win;
  sn.sh.forEach((a, i) => { const s = view.ships[i]; if (!s) return; s.x = a[0] / 10; s.y = a[1] / 10; s.a = a[2] / 100; s.hp = a[3] / 10; s.dead = a[4] & 1 ? Math.max(.01, a[5] / 10) : 0; s.dive = a[4] & 2 ? 1 : 0; s.wall = a[4] & 4 ? 1 : 0; s.dash = a[4] & 8 ? 1 : 0; s.inv = a[4] & 16 ? 1 : 0; s.flash = a[4] & 32 ? .1 : 0; s.pow = a[4] & 64 ? 1 : 0; s.boost = a[4] & 128 ? 1 : 0; s.scd = a[6] / 10; s.kills = a[7]; s.deaths = a[8]; s.dmg = a[9];
    if (a.length > 10) { s.gold = a[10]; s.sec = a[11] >= 0 ? SUB_KEYS[a[11]] : null; s.hull = a[12]; s.mods = MOD_KEYS.filter((k, j) => a[13] & 1 << j); s.chg = a[14] / 10; s.ctg = a[15]; s.bub = a[16] & 1; s.slow = a[16] & 2 ? .1 : 0; s.shb = a[16] & 4 ? 1 : 0; s.ob = a[16] & 8 ? 1 : 0; s.streak = a[17]; s.max = a[18] / 10; s.earn = a[19]; s.buys = a[20]; s.ch = a[21] || 0; }
    s.ph = a[4] & 256 ? 1 : 0; s.ram = a[4] & 512 ? 1 : 0; s.rep = a[4] & 1024 ? 1 : 0; s.burn = a[4] & 2048 ? 1 : 0; s.mark = a[4] & 4096 ? 1 : 0; s.smk = a[4] & 8192 ? 1 : 0; s.tow = a[4] & 16384 ? 1 : 0;
    s.scd2 = (a[23] || 0) / 10;
    if (a.length > 22 && a[22] >= 0) { const L = LEG[LEG_KEYS[a[22]]]; if (s.L !== LEG_KEYS[a[22]]) { s.L = LEG_KEYS[a[22]]; s.s = L.c; s.v = 0; s.cd0 = L.cd; s.r = SHIPS[L.c].r; } } });
  view.proj = sn.pr.map(a => { const p = { id: a[0], k: PK[a[1]], x: a[2], y: a[3], a: a[4] / 10, team: a[5], st: a[6], fly: a[6] === 1 ? 1 : 0, arm: a[6] === 2 ? 1 : 0 };
    if (a.length >= 12) { p.lob = 1; p.tx = a[7]; p.ty = a[8]; p.u = a[9] / 100; p.H = a[10]; p.rad = a[11]; } else if (a.length === 8) p.tg = a[7]; else if (a.length === 9) { p.tx = a[7]; p.ty = a[8]; }
    if (p.k === "air" || p.k === "nuke") { p.warn = a[6] / 10; p.fly = p.arm = 0; p.vx = Math.cos(p.a); p.vy = Math.sin(p.a); }
    else if (p.k === "harp") { p.att = a[6] === 3 ? 1 : -1; p.fly = 0; } else if (p.k === "drone") { p.jam = a[6] === 2 ? 1 : 0; p.fly = 0; } return p; });
  if (sn.fo) sn.fo.forEach((a, i) => { const f = view.forts[i]; if (f) { f.owner = a[0]; f.prog = a[1] / 100; f.lock = a[2] || 0; f.lockMax = a[3] || 0; } });
  view.crates = (sn.cr || []).map(a => ({ id: a[0], x: a[1], y: a[2], k: CR_K[a[3]] || "rep", cen: a[3] >= 2 ? 1 : 0 }));
  if (sn.po) sn.po.forEach((a, i) => { const p = view.posts[i]; if (p) { p.owner = a[0]; p.prog = a[1] / 100; } });
  if (sn.cn) { view.cenT = sn.cn[0] / 10; view.cenN = sn.cn[1]; }
}
function lerpView(out, A, B, u) { // A·B: applySnap 결과. 배·탄 위치 보간
  if (out.ships.length > B.ships.length) out.ships.length = B.ships.length;   // v2.1.5 #166: 방장 판 배 수에 맞춤(늘고 줆)
  for (let i = 0; i < B.ships.length; i++) { const a = A.ships[i], b = B.ships[i]; if (!b) continue; let o = out.ships[i]; if (!o || o.id !== b.id) { for (const k in o || {}) delete o[k]; o = out.ships[i] = o || {}; } Object.assign(o, b);
    if (a && a.id === b.id && !a.dead && !b.dead && hyp(b.x - a.x, b.y - a.y) < 60) { o.x = a.x + (b.x - a.x) * u; o.y = a.y + (b.y - a.y) * u; let d = b.a - a.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; o.a = a.a + d * u; } }
  // 탄: 프레임마다 새 객체·배열을 만들지 않는다(같은 id 는 같은 객체를 다시 씀, A 의 id 찾기는 상태마다 한 번) — 참가자 화면의 GC 멈칫 줄이기
  if (A._ixp !== A.proj) { A._ixp = A.proj; A._ix = new Map(); for (const q of A.proj) A._ix.set(q.id, q); }
  const pool = out._pp || (out._pp = new Map()), arr = out._pa || (out._pa = []); arr.length = 0;
  for (const p of B.proj) { const q = A._ix.get(p.id); if (!q) { arr.push(p); continue; } let r = pool.get(p.id); if (!r) { r = {}; pool.set(p.id, r); }
    Object.assign(r, p); r.x = q.x + (p.x - q.x) * u; r.y = q.y + (p.y - q.y) * u; if (p.lob) r.u = q.u + (p.u - q.u) * u; arr.push(r); }
  if (pool.size > 256) pool.clear();
  out.proj = arr;
  out.forts.forEach((f, i) => Object.assign(f, B.forts[i]));
  out.crates = B.crates; out.posts.forEach((p, i) => Object.assign(p, B.posts[i])); out.cenT = B.cenT; out.cenN = B.cenN;
  out.t = A.t + (B.t - A.t) * u; out.score = B.score; out.ot = B.ot; out.over = B.over; out.win = B.win;
}
function viewFromRoster(roster) { return { nR: roster.length, t: 0, score: [0, 0], ships: roster.map((p, i) => ({ i, id: p.id, name: p.name, team: p.team, s: p.lo.s, w: p.lo.w, v: p.lo.v ? 1 : 0, sl: p.lo.sl | 0, cd0: p.lo.v && VARS[p.lo.s].cd || SHIPS[p.lo.s].cd, bot: !!p.bot, r: SHIPS[p.lo.s].r, max: p.lo.v && VARS[p.lo.s].hp || SHIPS[p.lo.s].hp, hp: p.lo.v && VARS[p.lo.s].hp || SHIPS[p.lo.s].hp, x: spawnPos(p.team, 0).x, y: spawnPos(p.team, 0).y, vx: 0, vy: 0, a: 0, dead: 0, dive: 0, wall: 0, dash: 0, inv: 0, flash: 0, pow: 0, boost: 0, scd: 0, kills: 0, deaths: 0, dmg: 0, gold: ECON.start, earn: ECON.start, buys: 0, sec: null, mods: [], hull: 1, chg: 0, ctg: -1, bub: 0, slow: 0, streak: 0 })), proj: [], forts: FORT_AT.map(([x, y], i) => { const o = i < 2 ? 0 : (i === 3 || i === 4) ? 1 : -1; return { i, x, y, owner: o, prog: o === 0 ? 1 : o === 1 ? -1 : 0, lock: 0, n: [0, 0] }; }), crates: [], posts: POSTS.map(([x, y], i) => ({ i, x, y, owner: -1, prog: 0 })), cenT: CENTER.first, cenN: 0 }; }

// ── camera functions moved to core/camera.js (Phase 1) ──
// ───────── 온라인 (서버·파티·빠른 매칭·방장 권위 전투) ─────────
// 통신 = 채널(topic) 하나당 broadcast + presence. 전송은 tp.channel(topic, key) 하나로 감싼다:
//   ch.on(fn(ev, payload)) · ch.onPresence(fn(metas[])) · ch.send(ev, payload) · ch.track(meta) · ch.untrack() · ch.close()
//   tp 구현: memHub(같은 페이지·테스트) / BroadcastChannel(탭 여러 개) / Supabase Realtime(WebSocket 직접)
// 서버 N: 로비 채널 `${P}-s${N}`(접속 인원 = presence 수), 대기열 `${P}-s${N}-q`(presence: 파티 단위 줄서기)
// 파티: `${P}-p-${CODE}`(presence: 멤버·배·무기) · 판: `${P}-m-${MID}`(broadcast: 입력·상태)
const NET = { SERVERS: [1, 2], FILL_WAIT: 10, HELLO_WAIT: 3, SNAP_HZ: 10, IN_HZ: 10, PEER_TIMEOUT: 4, HOST_TIMEOUT: 15, CODE_CH: "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" };
function makeCode(R) { let s = ""; for (let i = 0; i < 6; i++) s += NET.CODE_CH[Math.floor(R() * NET.CODE_CH.length)]; return s; }
function validCode(c) { return typeof c === "string" && c.length === 6 && [...c].every(ch => NET.CODE_CH.includes(ch)); }

// 대기열 짝짓기(순수 함수): 먼저 선 파티부터 두 팀(3칸씩)에 통째로 넣는다. 다 차거나 가장 오래 기다린 파티가 FILL_WAIT 초를 넘으면 시작(빈자리는 봇)
// 짝짓기는 가장 먼저 선 파티의 방장이 하고(모두 같은 presence를 보므로 한 사람만 정한다), 그 방장이 판의 방장(권위)이 된다
function planMatch(entries, now, wait = NET.FILL_WAIT) {
  if (!entries.length) return null;
  const es = entries.slice().sort((a, b) => a.t - b.t || (a.pid < b.pid ? -1 : 1));
  const A = [], B = []; let a = 0, b = 0;
  for (const e of es) { if (a <= b && a + e.n <= TEAM_N) { A.push(e); a += e.n; } else if (b + e.n <= TEAM_N) { B.push(e); b += e.n; } else if (a + e.n <= TEAM_N) { A.push(e); a += e.n; } }
  const full = a + b === TEAM_N * 2, waited = now - es[0].t >= wait;
  if (!full && !waited) return null;
  if (!full && B.length === 0 && A.length > 1) { B.push(A.pop()); }   // 시간이 다 됐는데 사람이 한쪽에만 몰렸으면 마지막 파티를 맞은편으로
  return { maker: es[0].pid, A: A.map(e => e.pid), B: B.map(e => e.pid), humans: a + b };
}
// 파티 조합 한 줄: 겹침·추천
function partyHint(los) {
  los = los.filter(l => l && SHIPS[l.s] && WEAPONS[l.w]);
  const ws = los.map(l => l.w), same = los.some((l, i) => los.findIndex(x => x.s === l.s && x.w === l.w) !== i);
  if (same) return { k: "dup", t: "같은 조합이 겹쳐요" };
  const best = s => WEAP_KEYS.reduce((b, w) => MULT[w][s] > MULT[b][s] ? w : b, WEAP_KEYS[0]);
  const miss = SHIP_KEYS.filter(s => !ws.some(w => MULT[w][s] >= 1.15));
  if (miss.length && los.length < TEAM_N) { const w = best(miss[0]); return { k: "rec", t: `${WEAPONS[w].n} → ${SHIPS[miss[0]].cls}▲`, w, s: miss[0] }; }
  const dupW = ws.find((w, i) => ws.indexOf(w) !== i);
  if (dupW) return { k: "dupw", t: `${WEAPONS[dupW].n} 겹침` };
  return { k: "ok", t: "조합 좋아요" };
}
function botRosterFill(roster, R, q = .7) { // 팀마다 3칸이 차도록 봇
  const cnt = [0, 0]; roster.forEach(p => cnt[p.team]++);
  let k = 0;
  const BASE_SHIPS = ["dd", "ff", "bb", "ss", "cr"];   // v2.9.5: 봇도 기본배만 — 돈 모으면 업그레이드
  for (const team of [0, 1]) while (cnt[team] < TEAM_N) { const s = BASE_SHIPS[Math.floor(R() * BASE_SHIPS.length)], w = SHIP_DEFAULT_W[s] || "gun"; roster.push({ id: "bot" + team + (k++), name: "AI", team, lo: { s, w }, bot: true, q }); cnt[team]++; }
  return roster;
}

// 판 결과 기록 (online.sql 의 g038_submit_result 와 짝). 사람 2명 이상 판만 보낸다
//   rpc(name, body, cb(err, data)) 는 바깥(Supabase fetch · 테스트용 가짜)이 준다. 어떤 실패(4xx·끊김·이상한 답·무응답)도 'error' 로 끝나고 판 진행은 막지 않는다
const RANK = { ST: ["pending", "confirmed", "already", "unranked", "full", "expired"], TIMEOUT: 8, RETRY: [3, 6, 10] };
function rankArgs(M, meId, server, name) {
  if (!M || !M.end || !M.roster || !(M.end.h != null)) return null;
  const i = M.roster.findIndex(p => p.id === meId); if (i < 0) return null;
  const team = M.roster[i].team, w = M.end.win, humans = M.roster.filter(p => !p.bot).length;
  const a = { p_mid: String(M.mid), p_server: server | 0, p_player: String(meId), p_name: String(name || "선장").slice(0, 16), p_h: String(M.end.h).padStart(4, "0").slice(0, 20), p_team: team === 1 ? 1 : 0, p_outcome: w === -1 ? -1 : w === team ? 1 : 0, p_humans: clamp(humans, 1, 6) };
  const okLen = (v, lo, hi) => v.length >= lo && v.length <= hi;
  if (!okLen(a.p_player, 4, 40) || !okLen(a.p_mid, 4, 80) || a.p_server < 1 || a.p_server > 9) return null;
  return a;
}

// 한 클라이언트의 온라인 상태 기계. clock() 초 단위. on(ev, data) 로 화면에 알린다.
function makeOnline(tp, opt) {
  const P = opt.prefix || "g038", me = { id: opt.id, name: opt.name || "선장", lo: opt.lo || { s: "cr", w: "gun" } }, clock = opt.clock, R = opt.R || Math.random;
  const on = opt.on || (() => {});
  const O = { me, server: 0, counts: {}, party: null, queue: null, match: null, lobbies: {} };
  const timers = [], later = (sec, fn) => timers.push({ at: clock() + sec, fn });
  // 판 결과 제출: pending 이면 조금 뒤 다시 물어 확인 여부를 본다(같은 값 재제출은 서버에서 무시됨)
  function submitRank(M) {
    if (M.rank || !opt.rpc) return;
    const a = rankArgs(M, me.id, O.server || 1, me.name), mid = M.mid;
    if (!a) { M.rank = { st: "error", tries: 0 }; on("rank", { mid, st: "error" }); return; }
    if (a.p_humans < 2) { M.rank = { st: "unranked", tries: 0 }; on("rank", { mid, st: "unranked" }); return; }
    const R = M.rank = { st: "sending", tries: 0 };
    on("rank", { mid, st: "sending" });
    const go = () => {
      const k = ++R.tries; let done = false;
      const fin = st => {
        if (done) return; done = true;
        if (st === "already" && k > 1) st = "confirmed";   // 기다리는 사이 다른 사람 제출로 확인됨
        if (st === "pending" && k <= RANK.RETRY.length) later(RANK.RETRY[k - 1], go);
        else if (st === "pending") st = "lonely";            // 끝까지 같은 결과를 낸 사람이 없음
        R.st = st; on("rank", { mid, st, tries: k });
      };
      later(RANK.TIMEOUT, () => fin("error"));
      try { opt.rpc("g038_submit_result", a, (err, data) => fin(!err && RANK.ST.includes(data) ? data : "error")); } catch (e) { fin("error"); }
    };
    go();
  }
  O.rankOf = mid => O.match && O.match.mid === mid && O.match.rank ? O.match.rank.st : null;
  // 서버 로비: 모든 서버 인원을 보고, 고른 서버에만 내 자리를 표시
  O.watchServers = function () {
    for (const n of NET.SERVERS) if (!O.lobbies[n]) { const ch = tp.channel(`${P}-s${n}`, me.id); O.lobbies[n] = ch; ch.onPresence(list => { O.counts[n] = list.length; on("counts", Object.assign({}, O.counts)); }); }
  };
  O.selectServer = function (n) { O.watchServers(); if (O.server && O.server !== n) O.lobbies[O.server].untrack(); O.server = n; O.lobbies[n].track({ id: me.id, t: clock() }); on("server", n); };
  // 파티
  function partyMetas() { return O.party ? O.party.members : []; }
  O.leader = function () { const ms = partyMetas(); if (!ms.length) return me.id; return ms.slice().sort((a, b) => a.j - b.j || (a.id < b.id ? -1 : 1))[0].id; };
  O.isLeader = () => O.leader() === me.id;
  O.openParty = function (code) {
    O.leaveParty();
    code = code || makeCode(R);
    const ch = tp.channel(`${P}-p-${code}`, me.id), party = { code, ch, members: [], j: clock() };
    O.party = party;
    ch.onPresence(list => { party.members = list.filter(x => x && x.id).slice(0, TEAM_N); on("party", { code, members: party.members, leader: O.leader(), hint: partyHint(party.members.map(x => x.lo)) }); });
    ch.on((ev, p) => {
      if (ev === "go" && p.code === code) joinMatch(p);
      if (ev === "q" && p.code === code) { if (!O.isLeader()) { O.queue = p.on ? { t: p.t, pid: code } : null; on("queue", O.queue ? { n: p.n || 0, wait: 0 } : null); } }
    });
    ch.track({ id: me.id, name: me.name, lo: me.lo, j: party.j });
    return code;
  };
  O.setLoadout = function (lo) { me.lo = { s: lo.s, w: lo.w, v: lo.v ? 1 : 0, sl: lo.sl | 0 }; if (O.party) O.party.ch.track({ id: me.id, name: me.name, lo: me.lo, j: O.party.j }); };
  O.leaveParty = function () { if (O.queue) O.leaveQueue(); if (O.party) { O.party.ch.untrack(); O.party.ch.close(); O.party = null; } };
  // 빠른 매칭(파티째). 혼자면 파티 1명으로 선다
  O.joinQueue = function () {
    if (!O.server) O.selectServer(NET.SERVERS[0]);
    if (!O.party) O.openParty();
    if (!O.isLeader()) return false;
    const pid = O.party.code, n = Math.max(1, partyMetas().length), ch = tp.channel(`${P}-s${O.server}-q`, pid);
    O.queue = { ch, pid, n, t: clock(), entries: [], started: clock() };
    ch.onPresence(list => { O.queue && (O.queue.entries = list.filter(e => e && e.pid)); });
    ch.on((ev, p) => { if (ev === "match" && O.queue && (p.A.includes(pid) || p.B.includes(pid))) { const team = p.A.includes(pid) ? 0 : 1; const go = { code: pid, mid: p.mid, host: p.host, seed: p.seed, team, humans: p.humans }; O.party.ch.send("go", go); O.leaveQueue(); joinMatch(go); } });
    ch.track({ pid, n, t: O.queue.t, leader: me.id });
    O.party.ch.send("q", { code: pid, on: 1, t: O.queue.t, n });
    on("queue", { n: 0, wait: 0 });
    return true;
  };
  O.leaveQueue = function () { if (!O.queue) return; if (O.queue.ch) { O.queue.ch.untrack(); O.queue.ch.close(); if (O.party) O.party.ch.send("q", { code: O.party.code, on: 0 }); } O.queue = null; on("queue", null); };
  function queueTick() {
    const Q = O.queue; if (!Q || !Q.ch) return;
    const es = Q.entries.length ? Q.entries : [{ pid: Q.pid, n: Q.n, t: Q.t, leader: me.id }];
    const humans = es.reduce((a, e) => a + e.n, 0);
    on("queue", { n: Math.min(6, humans), wait: clock() - Q.started });
    const plan = planMatch(es, clock());
    if (plan && plan.maker === Q.pid) {
      const lead = es.find(e => e.pid === Q.pid);
      const p = { mid: (opt.midTag || "") + Q.pid + Math.floor(clock() * 10).toString(36), host: lead ? lead.leader : me.id, seed: Math.floor(R() * 1e6), A: plan.A, B: plan.B, humans: plan.humans };
      Q.ch.send("match", p);
      const go = { code: Q.pid, mid: p.mid, host: p.host, seed: p.seed, team: 0, humans: p.humans };
      if (O.party) O.party.ch.send("go", go);
      O.leaveQueue(); joinMatch(go);
    }
  }
  // 판 (방장 권위)
  function joinMatch(go) {
    if (O.match && O.match.mid === go.mid) return;
    if (O.match) O.leaveMatch();
    const ch = tp.channel(`${P}-m-${go.mid}`, me.id), host = go.host === me.id;
    const M = O.match = { mid: go.mid, ch, host, hostId: go.host, seed: go.seed, team: go.team, humans: go.humans, phase: "hello", t0: clock(), hellos: {}, roster: null, m: null, inputs: {}, seen: {}, seq: 0, lastSnap: clock(), snapAcc: 0, inAcc: 0, ev: [], snaps: [], myIn: { mx: 0, my: 0, sk: 0 }, skSeq: 0, sk2Seq: 0, mems: {}, confirms: {}, buys: {} };
    M.hellos[me.id] = { id: me.id, name: me.name, lo: me.lo, team: go.team };
    ch.on((ev, p) => {
      if (ev === "hi" && M.host && M.phase === "hello") M.hellos[p.id] = p;
      if (ev === "hi" && M.host && M.phase === "play") ch.send("start", { roster: M.roster, seed: M.seed });
      if (ev === "start" && !M.host && M.phase !== "play") { M.roster = p.roster; M.seed = p.seed; M.phase = "play"; M.view = viewFromRoster(M.roster); M.lastSnap = clock(); setTimeout(() => on("start", { roster: M.roster, me: M.roster.findIndex(x => x.id === me.id), host: false }), 1300); }
      if (ev === "in" && M.host && M.roster) { const i = M.roster.findIndex(x => x.id === p.id); if (i >= 0) { const prev = M.inputs[i] || {}; M.inputs[i] = { mx: clamp(+p.mx || 0, -1, 1), my: clamp(+p.my || 0, -1, 1), sk: (p.k || 0) > (prev.k || 0), k: p.k || 0, sk2: (p.k2 || 0) > (prev.k2 || 0), k2: p.k2 || 0 }; M.seen[i] = clock(); if (M.roster[i].away) { M.roster[i].away = 0; M.m.ships[i].bot = false; on("peer", { i, back: 1 }); } } }
      if (ev === "buy" && M.host && M.roster && M.phase === "play") { const i = M.roster.findIndex(x => x.id === p.id && !x.bot && x.id !== me.id); if (i >= 0 && (p.k === "buy" || p.k === "sell") && typeof p.it === "string" && p.it.length < 12) { const q = M.buys[i] || (M.buys[i] = []); if (q.length < 4 && (p.it !== "hull" || p.lv === 2 || p.lv === 3)) q.push({ k: p.k, it: p.it, lv: p.lv }); } }   /* 장갑은 단계 2·3 만 받음 */   // 사기 요청: 방장이 다음 걸음에 금화·자리·칸을 확인해 반영
      if (ev === "s" && !M.host && M.phase === "play" && snapOk(p, M)) { const v = viewFromRoster(M.roster); try { applySnap(v, p); } catch (e) { return; } M.lastN = p.n; M.lastSnap = clock(); M.snaps.push({ at: clock(), v, ev: p.ev }); if (M.snaps.length > 4) M.snaps.shift(); on("snap", p); }
      if (ev === "end" && !M.host) { M.phase = "end"; M.end = p; const mine = { mid: M.mid, h: p.h, id: me.id }; ch.send("rc", mine); on("end", p); submitRank(M); }
      if (ev === "rc" && M.host) { M.confirms[p.id] = p.h; on("confirm", { n: Object.keys(M.confirms).length }); }
      if (ev === "bye" && M.host && M.roster) { const i = M.roster.findIndex(x => x.id === p.id); if (i >= 0) M.seen[i] = -1e9; }
      if (ev === "bye" && !M.host && p.id === M.hostId) { M.phase = "lost"; on("hostLost", {}); }
    });
    if (!host) ch.send("hi", M.hellos[me.id]);
    on("matchFound", { mid: go.mid, host });
  }
  function hostStart(M) {
    const ro = Object.values(M.hellos).map(h => ({ id: h.id, name: h.name, lo: h.lo, team: h.team, bot: false }));
    const cnt = [0, 0]; const fixed = [];
    ro.sort((a, b) => a.team - b.team || (a.id < b.id ? -1 : 1)).forEach(p => { let t = p.team; if (cnt[t] >= TEAM_N) t = 1 - t; if (cnt[t] < TEAM_N) { cnt[t]++; fixed.push(Object.assign(p, { team: t })); } });
    M.roster = botRosterFill(fixed.sort((a, b) => a.team - b.team), mulberry32(M.seed));
    M.m = newMatch(M.seed, M.roster); M.phase = "play";
    M.roster.forEach((p, i) => { M.seen[i] = clock(); if (!p.bot) M.mems[i] = {}; });
    M.ch.send("start", { roster: M.roster, seed: M.seed });
    // 클라이언트 메시지 도달 시간 고려해 1.5초 후 호스트도 시작 → VS 화면 동시 출력
    setTimeout(() => on("start", { roster: M.roster, me: M.roster.findIndex(x => x.id === me.id), host: true }), 1500);
  }
  // 방장: 판 한 걸음(30Hz)을 돌리고 초당 10번 상태를 보낸다. 입력이 4초 끊긴 사람 배는 봇이 맡는다
  O.hostStep = function (myInput, onEv) {
    const M = O.match; if (!M || !M.host || M.phase !== "play") return null;
    const m = M.m, inp = [];
    m.ships.forEach((s, i) => {
      const p = M.roster[i];
      if (!p) { inp[i] = botInput(m, s, M.mems[i] || (M.mems[i] = {})); return; }   // v1.5 포탑·미니언: 로스터 밖 선박은 봇 입력
      if (p.id === me.id) inp[i] = myInput;
      else if (p.bot || p.away) inp[i] = botInput(m, s, M.mems[i] || (M.mems[i] = {}));
      else { if (clock() - (M.seen[i] || 0) > NET.PEER_TIMEOUT) { p.away = 1; s.bot = true; on("peer", { i, away: 1 }); inp[i] = botInput(m, s, M.mems[i] || (M.mems[i] = {})); } else { inp[i] = M.inputs[i] || { mx: 0, my: 0 }; if (M.inputs[i]) M.inputs[i].sk = M.inputs[i].sk2 = false; } }
      if (!p.bot && p.id !== me.id && M.buys[i] && M.buys[i].length) inp[i] = Object.assign({}, inp[i], { buy: M.buys[i].shift() });
    });
    step(m, inp, (k, d) => { M.ev.push([k, Math.round(d.x || 0), Math.round(d.y || 0), d.i == null ? -1 : d.i, d.by == null ? -1 : d.by, d.d || 0, d.w || d.sk || d.k || "", d.strong ? 1 : d.weak ? 2 : 0]); if (onEv) onEv(k, d); });
    M.snapAcc += DT;
    if (M.snapAcc >= 1 / NET.SNAP_HZ || m.over) { M.snapAcc = 0; { const sn = encodeSnap(m, ++M.seq, M.ev.splice(0, 40)); sn.hid = me.id; M.ch.send("s", sn); } M.ev.length = 0; }
    if (m.over && M.phase === "play") { M.phase = "end"; const h = resultHash(M.mid, m); M.end = { win: m.win, score: m.score, h, stats: m.ships.map(s => [s.kills, s.deaths, Math.round(s.dmg)]) }; M.confirms[me.id] = h; M.ch.send("end", M.end); on("end", M.end); submitRank(M); }
   return m;
  };
  // 참가자: 내 입력을 초당 10번(스킬은 누른 횟수로) 보낸다
  O.clientShop = function (a) { const M = O.match; if (!M || M.host || M.phase !== "play") return false; M.ch.send("buy", { id: me.id, k: a.k, it: a.it, lv: a.lv }); return true; };
  O.clientInput = function (inp) { const M = O.match; if (!M) return; M.myIn.mx = inp.mx; M.myIn.my = inp.my; if (inp.sk) M.skSeq++; if (inp.sk2) M.sk2Seq++; };
  O.tick = function (dt) {
    for (let i = 0; i < timers.length; i++) if (timers[i].at <= clock()) { const t = timers.splice(i--, 1)[0]; try { t.fn(); } catch (e) {} }
    queueTick();
    const M = O.match; if (!M) return;
    if (M.host && M.phase === "hello") { const need = M.humans || 1; if (Object.keys(M.hellos).length >= need || clock() - M.t0 >= NET.HELLO_WAIT) hostStart(M); }
    if (!M.host && M.phase === "hello") { M.inAcc += dt; if (M.inAcc >= .5) { M.inAcc = 0; M.ch.send("hi", M.hellos[me.id]); } if (clock() - M.t0 > NET.HELLO_WAIT + NET.HOST_TIMEOUT) { M.phase = "lost"; on("hostLost", {}); } }
    if (!M.host && M.phase === "play") {
      M.inAcc += dt; if (M.inAcc >= 1 / NET.IN_HZ) { M.inAcc = 0; M.ch.send("in", { id: me.id, mx: Math.round(M.myIn.mx * 100) / 100, my: Math.round(M.myIn.my * 100) / 100, k: M.skSeq, k2: M.sk2Seq }); }
      if (clock() - M.lastSnap > NET.HOST_TIMEOUT) { M.phase = "lost"; on("hostLost", {}); }
    }
  };
  // 참가자 화면용: 100ms 뒤의 판을 두 상태 사이로 보간
  O.clientView = function (out) {
    const M = O.match; if (!M || !M.snaps.length) return null;
    const S = M.snaps, now = clock() - .1;
    let A = S[0], B = S[S.length - 1];
    for (let i = 0; i < S.length - 1; i++) if (S[i].at <= now && S[i + 1].at >= now) { A = S[i]; B = S[i + 1]; break; }
    const u = B.at > A.at ? clamp((now - A.at) / (B.at - A.at), 0, 1) : 1;
    lerpView(out, A.v, B.v, u); return out;
  };
  O.leaveMatch = function () { const M = O.match; if (!M) return; M.ch.send("bye", { id: me.id }); M.ch.close(); O.match = null; };
  O.close = function () { O.leaveMatch(); O.leaveParty(); for (const n in O.lobbies) { O.lobbies[n].untrack(); O.lobbies[n].close(); } O.lobbies = {}; };
  return O;
}

// 같은 페이지 안 가짜 통신망(테스트·자체 검사): 지연 lat초, clock 으로 배달
function memHub(clock, lat = .05) {
  const topics = {}, q = [];
  const H = { sent: 0, drop: new Set() };
  H.channel = function (topic, key) {
    const T = topics[topic] || (topics[topic] = { subs: new Set(), pres: {} });
    const ep = { key, fns: [], pfns: [], open: true };
    T.subs.add(ep);
    const pushPres = () => { const list = Object.values(T.pres); for (const s of T.subs) q.push({ at: clock() + lat, fn: () => s.open && s.pfns.forEach(f => f(list.slice())) }); };
    const ch = {
      on: fn => ep.fns.push(fn), onPresence: fn => { ep.pfns.push(fn); q.push({ at: clock() + lat, fn: () => ep.open && fn(Object.values(T.pres)) }); },
      send: (ev, payload) => { if (!ep.open || H.drop.has(key)) return; H.sent++; const data = JSON.parse(JSON.stringify(payload)); for (const s of T.subs) if (s !== ep) q.push({ at: clock() + lat, fn: () => s.open && s.fns.forEach(f => f(ev, data)) }); },
      track: meta => { T.pres[key] = JSON.parse(JSON.stringify(meta)); pushPres(); },
      untrack: () => { if (key in T.pres) { delete T.pres[key]; pushPres(); } },
      close: () => { ep.open = false; T.subs.delete(ep); if (key in T.pres) { delete T.pres[key]; pushPres(); } },
    };
    return ch;
  };
  H.pump = function () { const now = clock(); q.sort((a, b) => a.at - b.at); while (q.length && q[0].at <= now) q.shift().fn(); };
  return H;
}

// ───────── 자체 검사 (?selftest 와 node 테스트가 같이 쓴다) ─────────
function selftestRun(only) {
  const out = [], res = []; let pass = 0, total = 0;
  const ok = (c, name, info) => { total++; if (c) pass++; out.push(`[${c ? "OK" : "FAIL"}] ${name}${info ? " — " + info : ""}`); res.push({ c, name, info }); };
  const want = k => !only || only.includes(k);
  const symOk2 = L => L.every(a => L.some(b => Math.abs(b[0] - (AW - a[0])) < .01 && Math.abs(b[1] - (AH - a[1])) < .01));
  const ro2 = (a, b) => [{ id: "a", team: 0, lo: a, bot: true }, { id: "b", team: 1, lo: b, bot: true }];
  if (want("A")) { // 규칙 단위
    WEAP_KEYS.forEach(w => { const v = SHIP_KEYS.map(s => MULT[w][s]); ok(v.filter(x => x >= 1.15).length >= 1 && v.filter(x => x < .9).length >= 1, `상성: ${WEAPONS[w].n} 강한 배 1+ · 약한 배 1+`, SHIP_KEYS.map(s => SHIPS[s].n + "×" + MULT[w][s]).join(" ")); });
    SHIP_KEYS.forEach(s => { const by = WEAP_KEYS.filter(w => MULT[w][s] >= 1.15); ok(by.length >= 1, `상성: ${SHIPS[s].n}을 잘 잡는 무기 있음`, by.map(w => WEAPONS[w].n).join(",")); });
    let m = newMatch(1, ro2({ s: "cr", w: "gun" }, { s: "bb", w: "gun" })); m.ships[1].inv = 0; m.ships[1].wall = 1;
    const d1 = damage(m, m.ships[0], m.ships[1], 10, "gun"); ok(Math.abs(d1 - Math.round(10 * MULT.gun.bb * SKILL.wall.k * 10) / 10) < .11, "방벽: 피해 −70%", `${d1}`);
    m = newMatch(1, ro2({ s: "cr", w: "gun" }, { s: "ss", w: "gun" })); const sub = m.ships[1]; sub.inv = 0; sub.dive = 2; sub.x = 180; sub.y = 200; m.ships[0].x = 180; m.ships[0].y = 300;
    m.proj.push({ id: 99, k: "gun", team: 0, o: 0, x: 180, y: 240, vx: 0, vy: -310, life: 1, dmg: 10 });
    for (let i = 0; i < 10; i++) step(m, [{ mx: 0, my: 0 }, { mx: 0, my: 0 }]);
    ok(sub.hp === sub.max, "잠항: 포탄이 위로 지나감", `hp ${sub.hp}`);
    m = newMatch(1, ro2({ s: "cr", w: "mine" }, { s: "ss", w: "gun" })); const s2 = m.ships[1]; s2.inv = 0; s2.dive = 2; s2.x = 200; s2.y = 500; m.ships[0].x = 60; m.ships[0].y = 600; m.ships[0].cd = 99;
    m.proj.push({ id: 98, k: "mine", team: 0, o: 0, x: 200, y: 500, fly: 0, arm: 0, life: 5, dmg: 32 }); step(m, [{ mx: 0, my: 0 }, { mx: 0, my: 0 }]);
    ok(s2.hp < s2.max && Math.abs((s2.max - s2.hp) - 32 * MULT.mine.ss) < .2, "기뢰: 잠항한 잠수정도 맞고 ×1.7", `피해 ${(s2.max - s2.hp).toFixed(1)}`);
    m = newMatch(1, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" })); const v = m.ships[1]; v.inv = 0; v.hp = 5; damage(m, m.ships[0], v, 10, "gun");
    ok(v.dead === RESPAWN && m.score[0] === 1 && m.ships[0].kills === 1, "격침: 점수 +1 · 4초 뒤 부활");
    for (let i = 0; i < Math.ceil(RESPAWN / DT) + 1; i++) step(m, [{}, {}]);
    ok(!v.dead && v.hp === v.max && v.inv > 0, "부활: 체력 가득 · 잠깐 무적");
    m = newMatch(1, ro2({ s: "cr", w: "gun" }, { s: "cr", w: "gun" })); m.ships[0].hp = 50; m.ships[0].scd = 0; useSkill(m, m.ships[0]); ok(m.ships[0].hp === 50 + SKILL.heal.hp && m.ships[0].scd === SHIPS.cr.cd && !useSkill(m, m.ships[0]), `수리: +${SKILL.heal.hp} · 재사용 대기`);
    m = newMatch(1, ro2({ s: "dd", w: "gun" }, { s: "cr", w: "gun" })); m.t = MATCH_T - DT / 2; m.ships.forEach(s => { s.x = 30; s.cd = 99; }); m.ships[1].x = 330; step(m, [{}, {}]);
    ok(m.ot && !m.over, "동점이면 연장(다음 격침이 승리)");
    m.ships[1].inv = 0; m.ships[1].hp = 1; damage(m, m.ships[0], m.ships[1], 10, "gun"); ok(m.over && m.win === 0, "연장 첫 격침 = 승리");
    m = newMatch(1, ro2({ s: "dd", w: "gun" }, { s: "cr", w: "gun" })); m.t = MATCH_T + OT_T - DT / 2; m.ot = true; m.ships.forEach(s => { s.cd = 99; }); m.ships[0].x = 30; m.ships[1].x = 330; step(m, [{}, {}]); ok(m.over && m.win === -1, "연장 20초 무득점 = 무승부");
    const A1 = simMatch(77, botRosterFill([], mulberry32(3))), A2 = simMatch(77, botRosterFill([], mulberry32(3)));
    ok(A1.score.join() === A2.score.join() && A1.t === A2.t, "같은 시드 = 같은 판", `${A1.score.join(":")} ${A1.t.toFixed(1)}초`);
    const sn = encodeSnap(A1, 1, []), vw = viewFromRoster(A1.ships.map(s => ({ id: s.id, name: s.name, team: s.team, lo: { s: s.s, w: s.w } }))); applySnap(vw, JSON.parse(JSON.stringify(sn)));
    ok(vw.ships.every((s, i) => Math.abs(s.x - A1.ships[i].x) < .1 && Math.abs(s.hp - A1.ships[i].hp) < .1) && vw.score.join() === A1.score.join(), "상태 압축 → 복원 일치", `${JSON.stringify(sn).length}바이트`);
    const st = [];
    for (let s = 0; s < 12; s++) { const m2 = simMatch(300 + s, botRosterFill([], mulberry32(300 + s))); st.push(m2.t); }   // v1.0 6 → 12판(6판은 봇 무작위 고르기 하나만 바뀌어도 흔들림)
    const med = st.sort((a, b) => a - b)[6]; ok(med >= 180 && med <= MATCH_T + OT_T, "한 판 3~5분(본진 점령이면 일찍 끝남)", `중앙값 ${med.toFixed(0)}초`);
    // 넓은 바다 · 섬 · 포대 · 상자 · 곡사 · 카메라
    const rot = a => [AW - a[0], AH - a[1]];
    const symOk = L => L.every(a => L.some(b => Math.abs(b[0] - rot(a)[0]) < .01 && Math.abs(b[1] - rot(a)[1]) < .01));
    const curOk = CURRENTS.every(c => CURRENTS.some(d => Math.abs(d[0] - (AW - c[2])) < .01 && Math.abs(d[1] - (AH - c[3])) < .01 && d[4] === -c[4] && d[5] === -c[5]));
    ok(symOk(ISLES) && symOk(FORT_AT) && symOk(CRATE_SPOTS) && symOk(ROCKS) && symOk(REEFS) && symOk(WHIRLS) && curOk && AW >= 1500 && AH >= 2200, "지도: 섬·바위·암초·해류·소용돌이·거점·상자 180° 대칭(양 팀 공평)", `섬 ${ISLES.length} · 바위 ${ROCKS.length} · 암초 ${REEFS.length} · 해류 ${CURRENTS.length} · 소용돌이 ${WHIRLS.length} · 거점 ${FORT_AT.length}`);
    { const mm = newMatch(2, ro2({ s: "bb", w: "gun" }, { s: "dd", w: "gun" })), b = mm.ships[0], d = mm.ships[1], R0 = REEFS[0]; mm.ships.forEach(s => s.cd = 99);
      b.x = d.x = R0[0] - 60; b.y = R0[1] - 20; d.y = R0[1] + 20; b.boost = d.boost = 0; for (let i = 0; i < 30; i++) { step(mm, [{ mx: 1, my: 0 }, { mx: 1, my: 0 }]); mm.ships.forEach(s => { s.cd = 99; s.boost = 0; }); }
      const C0 = CURRENTS[0], c = newMatch(2, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" })), cs = c.ships[0]; cs.x = (C0[0] + C0[2]) / 2; cs.y = (C0[1] + C0[3]) / 2; const y0 = cs.y; c.ships.forEach(s => s.cd = 99); for (let i = 0; i < 30; i++) { step(c, [{}, {}]); c.ships.forEach(s => s.cd = 99); }
      ok(b.x - (R0[0] - 60) < (d.x - (R0[0] - 60)) * .75 && Math.sign(cs.y - y0) === Math.sign(C0[5]) && Math.abs(cs.y - y0) > 20, "지형: 암초에선 전함만 느림 · 해류는 배를 민다", `전함 ${(b.x - R0[0] + 60).toFixed(0)} vs 구축함 ${(d.x - R0[0] + 60).toFixed(0)} · 해류 ${(cs.y - y0).toFixed(0)}`); }
    const spOk = [0, 1].every(t => [0, 1, 2].every(k => { const p = spawnPos(t, k); return p.x > 0 && p.x < AW && p.y > 0 && p.y < AH && !isleAt(p.x, p.y, 20); }));
    ok(spOk && CRATE_SPOTS.every(c => !blockAt(c[0], c[1], 16)) && [0, 1].every(t => [0, 1, 2].every(k => { const p = spawnPos(t, k); return !blockAt(p.x, p.y, 20); })), "지도: 출발점·상자 자리는 섬·바위 밖 · 바다 안");
    m = newMatch(2, ro2({ s: "dd", w: "gun" }, { s: "bb", w: "gun" })); m.ships.forEach(s => s.cd = 99); m.ships[0].x = 60; m.ships[0].y = 60;
    for (let i = 0; i < 120; i++) { step(m, [{ mx: -1, my: -1 }, {}]); m.ships.forEach(s => s.cd = 99); }
    ok(m.ships[0].x >= m.ships[0].r - .01 && m.ships[0].y >= m.ships[0].r - .01, "경계: 바다 끝 밖으로 못 나감", `${m.ships[0].x.toFixed(0)},${m.ships[0].y.toFixed(0)}`);
    const I0 = ISLES[2]; m = newMatch(2, ro2({ s: "bb", w: "gun" }, { s: "dd", w: "gun" })); const sb = m.ships[0]; sb.x = I0[0]; sb.y = I0[1] + I0[2] + 60; m.ships[1].x = 1500; m.ships[1].y = 100;
    let minD = 1e9; for (let i = 0; i < 90; i++) { step(m, [{ mx: 0, my: -1 }, {}]); m.ships.forEach(s => s.cd = 99); minD = Math.min(minD, hyp(sb.x - I0[0], sb.y - I0[1])); }
    ok(minD >= I0[2] + sb.r - .5, "섬: 배가 뚫고 지나가지 못함", `최소 거리 ${minD.toFixed(0)} ≥ ${I0[2] + sb.r}`);
    m = newMatch(2, ro2({ s: "cr", w: "torp" }, { s: "dd", w: "gun" })); m.ships.forEach(s => s.cd = 99); m.ships[1].x = 1500; m.ships[1].y = 100;
    m.proj.push({ id: 77, k: "torp", team: 0, o: 0, x: I0[0], y: I0[1] + I0[2] + 30, vx: 0, vy: -175, life: 2, age: 0, dmg: 20 }); let tb = false;
    for (let i = 0; i < 20; i++) step(m, [{}, {}], k => { if (k === "boom") tb = true; });
    ok(tb && !m.proj.some(p => p.id === 77), "섬: 어뢰는 섬에 막힘");
    // 곡사: 가만히 있으면 맞고, 원 밖으로 비키면 피한다
    const lobT = mv => { const mm = newMatch(3, ro2({ s: "cr", w: "gun" }, { s: "cr", w: "gun" })), t = mm.ships[1]; mm.ships.forEach(s => { s.cd = 99; s.inv = 0; }); mm.ships[0].x = 800; mm.ships[0].y = 2000; t.x = 800; t.y = 1820; mm.ships[0].team = 0;
      lob(mm, "gun", 0, 0, 800, 2000, 800, 1820, .8, 10, WEAPONS.gun.rad, 40); for (let i = 0; i < 30; i++) { step(mm, [{}, mv]); mm.ships.forEach(s => s.cd = 99); } return t.max - t.hp; };
    const hitStay = lobT({ mx: 0, my: 0 }), hitMove = lobT({ mx: 1, my: 0 });
    ok(hitStay > 0 && hitMove === 0, "곡사 포탄: 떨어질 자리에 있으면 맞고, 비키면 피함", `가만히 −${hitStay} · 비킴 −${hitMove}`);
    // 거점(줄다리기): 가운데를 혼자 머물면 점령·잠김 · 중립은 포격 · 우리 거점는 적에게 미사일 · 잠긴 동안은 못 빼앗음
    m = newMatch(4, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" })); const F0 = m.forts[2], cs = m.ships[0]; m.ships[1].x = 1500; m.ships[1].y = 100;
    cs.x = F0.x + 100; cs.y = F0.y; let shF = 0; for (let i = 0; i < (FORT.capT + .5) / DT; i++) { step(m, [{}, {}], (k, d) => { if (k === "fire" && d.w === "sh") shF++; }); m.ships.forEach(s => s.cd = 99); cs.x = F0.x + 100; cs.y = F0.y; cs.inv = 1; cs.hp = cs.max; }
    ok(F0.owner === 0 && F0.lock > FORT.lock - 1 && shF > 0, `가운데 거점: 혼자 머물면 점령 · ${FORT.lock}초 잠김 · 중립일 땐 포격`, `주인 ${F0.owner} · 잠김 ${F0.lock.toFixed(0)}초 · 포격 ${shF}번`);
    const ens = m.ships[1]; ens.x = F0.x - 100; ens.y = F0.y; ens.inv = 0; const p0 = F0.prog; let fmF = 0;
    for (let i = 0; i < 60; i++) { step(m, [{}, {}], (k, d) => { if (k === "fire" && d.w === "fm") fmF++; }); m.ships.forEach(s => s.cd = 99); ens.x = F0.x - 100; ens.y = F0.y; cs.x = F0.x + 100; cs.y = F0.y; ens.hp = ens.max; }
    ok(F0.owner === 0 && Math.abs(F0.prog - p0) < .01 && fmF > 0, "거점: 잠긴 동안·같이 있으면 못 빼앗음 · 우리 거점가 적에게 미사일", `미사일 ${fmF}발`);
    { const mm = newMatch(4, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" })), a = mm.ships[0], F3 = mm.forts[3]; mm.ships[1].x = 100; mm.ships[1].y = 2300;
      const stay = (f, sec) => { for (let i = 0; i < sec / DT && !mm.over; i++) { step(mm, [{}, {}]); mm.ships.forEach(s => { s.cd = 99; s.inv = 1; s.hp = s.max; }); a.x = f.x + 90; a.y = f.y; mm.ships[1].x = 100; mm.ships[1].y = 2300; } };
      stay(F3, FORT.capT * 2 + 1); const blocked = F3.owner === 1 && F3.prog <= -.99;
      mm.forts[2].owner = 0; mm.forts[2].prog = 1; stay(F3, FORT.capT * 2 + 1); const took = F3.owner === 0;
      const F4 = mm.forts[4]; stay(F4, FORT.capT * 2 + 1);
      ok(blocked && took && F3.lock > 0 && mm.over && mm.win === 0, "줄다리기: 가운데를 가져야 적 전진 거점 공격 · 적 본진 거점 점령 = 승리", `막힘 ${blocked} · 전진 ${took} · 승 ${mm.win}`); }
    { const mm = newMatch(5, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" })); mm.forts[2].owner = 1; mm.forts[2].prog = -1; mm.ships.forEach(s => s.cd = 99); mm.t = MATCH_T - DT / 2; mm.score = [5, 0]; step(mm, [{}, {}]);
      ok(mm.over && mm.win === 1, "시간 끝: 거점를 더 가진 팀이 승리(격침 수보다 먼저)", `거점 ${ownedBy(mm, 0)}:${ownedBy(mm, 1)} · 격침 5:0 → 승 ${mm.win}`); }
    m = newMatch(5, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" })); const vv = m.ships[1]; vv.inv = 0; vv.hp = 3; damage(m, null, vv, 10, "sh");
    ok(vv.dead && m.score.join() === "0,0", "중립 포격에 가라앉으면 아무도 점수 없음");
    m = newMatch(6, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" })); m.t = 0; m.crateT = DT / 2; step(m, [{}, {}]);
    const cr0 = m.crates[0], cship = m.ships[0]; cship.hp = 50; cship.x = cr0 ? cr0.x : 0; cship.y = cr0 ? cr0.y : 0; const kind = cr0 && cr0.k; step(m, [{}, {}]);
    ok(m.crates.length === 1 && (kind === "rep" ? cship.hp >= 50 + CRATE.rep - 1 : cship.pow > 0), "보급 상자: 대칭 두 자리에 뜨고 주우면 효과", `${kind} · 남은 상자 ${m.crates.length}`);
    // 시야: 멀리 있는 적은 안 보임
    m = newMatch(7, ro2({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }));
    ok(!spotted(m, 0, m.ships[1]) && (m.ships[1].x = m.ships[0].x + 200, m.ships[1].y = m.ships[0].y, spotted(m, 0, m.ships[1])), "시야: 먼 적은 안 보이고 가까우면 보임");
    // 카메라: 투영 ↔ 역투영 · 앞이 위쪽 · 빨강 팀은 돌려 봄
    const C = camFit(makeCam(), 375, 760), o3 = {}; C.x = 700; C.y = 1500;
    let err = 0; for (const [x, y] of [[700, 1500], [500, 1300], [900, 1700], [650, 1100]]) { camP(C, x, y, 0, o3); const u = camU(C, o3.x, o3.y); err = Math.max(err, hyp(u.x - x, u.y - y)); }
    camP(C, 700, 1500, 0, o3); const atC = Math.abs(o3.x - C.cx) < .01 && Math.abs(o3.y - C.cy) < .01; const yC = o3.y;
    camP(C, 700, 1300, 0, o3); const upT0 = o3.y < yC, kFar = o3.k; camP(C, 700, 1700, 0, o3); const persp = kFar < o3.k;
    camP(C, 700, 1500, 20, o3); const tall = o3.y < yC;
    C.flip = true; camP(C, 700, 1700, 0, o3); const upT1 = o3.y < yC;
    ok(err < .5 && atC && upT0 && upT1 && persp && tall, "카메라: 쿼터뷰 투영(먼 곳 작게·높이 위로) · 앞이 화면 위 · 빨강 팀은 돌려 봄", `역투영 오차 ${err.toFixed(3)}`);
    const ci0 = camInput(C, 0, -1); ok(ci0.my === 1, "카메라: 돌려 볼 때 조작도 같이 돌림");
    const ctr = camFit(makeCam(), 375, 760), sh0 = { x: 300, y: 2200, vx: 0, vy: -90 }; for (let i = 0; i < 90; i++) camFollow(ctr, sh0, DT); camP(ctr, sh0.x, sh0.y, 0, o3);
    ok(Math.abs(o3.x - ctr.cx) < 40 && o3.y > ctr.cy - 10 && o3.y < ctr.vh - 60, "카메라: 내 배를 따라가며 앞쪽을 더 보여 줌", `배 화면 위치 ${o3.x.toFixed(0)},${o3.y.toFixed(0)}`);
    // 투사체가 많은 판에서도 상태가 가볍다
    let big = 0, avgB = 0, nB = 0; simMatch(88, botRosterFill([], mulberry32(88)), { on: null }); { const mm = newMatch(88, botRosterFill([], mulberry32(88))), mem = mm.ships.map(() => ({})); while (!mm.over) { step(mm, mm.ships.map((s, i) => botInput(mm, s, mem[i]))); if (Math.round(mm.t * 30) % 30 === 0) { const b = JSON.stringify(encodeSnap(mm, 1, [])).length; big = Math.max(big, b); avgB += b; nB++; } } }
    ok(big < 4000, "상태 압축: 탄이 많아도 가볍게(초당 10번)", `평균 ${Math.round(avgB / nB)}바이트 · 최대 ${big}바이트`);
    const snM = newMatch(9, botRosterFill([], mulberry32(9))); { const mem = snM.ships.map(() => ({})); for (let i = 0; i < 900; i++) step(snM, snM.ships.map((s, k) => botInput(snM, s, mem[k]))); }
    const vw2 = viewFromRoster(snM.ships.map(s => ({ id: s.id, name: s.name, team: s.team, lo: { s: s.s, w: s.w } }))); applySnap(vw2, JSON.parse(JSON.stringify(encodeSnap(snM, 1, []))));
    ok(vw2.forts.every((f, i) => f.owner === snM.forts[i].owner) && vw2.crates.length === snM.crates.length && vw2.proj.filter(p => p.lob).length === snM.proj.filter(p => p.lob).length, "상태 압축: 포대·상자·곡사 탄까지 복원", `탄 ${vw2.proj.length} · 상자 ${vw2.crates.length}`);
  }
  if (want("S")) { // 상점 (v0.4) — brief 5절 '자체 검사' 목록
    const mk = (a, b, kitA, kitB) => { const ro = [{ id: "a", team: 0, lo: a, bot: true, kit: kitA }, { id: "b", team: 1, lo: b, bot: true, kit: kitB }]; return newMatch(11, ro); };
    let m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }); const A = m.ships[0], B = m.ships[1]; A.cd = B.cd = 99;
    const g0 = A.gold; for (let i = 0; i < 30; i++) { step(m, [{}, {}]); A.cd = B.cd = 99; }
    ok(Math.abs(A.gold - g0 - ECON.perSec) < .05 && g0 === ECON.start, "크레딧: 시작 " + ECON.start + " · 시간 수입 초당 " + ECON.perSec, `1초 뒤 ${A.gold.toFixed(2)}`);
    m.score = [0, ECON.cbGap]; const ga = A.gold, gb = B.gold; for (let i = 0; i < 30; i++) { step(m, [{}, {}]); A.cd = B.cd = 99; }
    ok(Math.abs((A.gold - ga) / (B.gold - gb) - ECON.cbK) < .02, `따라잡기: ${ECON.cbGap}점 이상 지면 시간 수입 ×${ECON.cbK}`, `${(A.gold - ga).toFixed(2)} vs ${(B.gold - gb).toFixed(2)}`);
    m = newMatch(12, [{ id: "a", team: 0, lo: { s: "cr", w: "gun" }, bot: true }, { id: "c", team: 0, lo: { s: "dd", w: "gun" }, bot: true }, { id: "b", team: 1, lo: { s: "dd", w: "gun" }, bot: true }]);
    { const [a, c, b] = m.ships; b.inv = 0; b.streak = 4; const ga2 = a.gold, gc = c.gold; damage(m, c, b, 5, "gun"); m.t += 1; b.hp = 1; damage(m, a, b, 10, "gun");
      ok(a.gold - ga2 === ECON.kill + Math.min(ECON.bMax, ECON.bBase + ECON.bStep * (4 - ECON.bAt)) && c.gold - gc === ECON.assist && b.streak === 0 && a.streak === 1, `격침 +${ECON.kill} · 도움 +${ECON.assist} · 현상금(연속 4회 격침한 적) +${ECON.bBase + ECON.bStep}`, `격침한 배 +${a.gold - ga2} · 도운 배 +${c.gold - gc}`); }
    m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }); const F = m.forts[2], fa = m.ships[0]; m.ships[1].x = 1500; m.ships[1].y = 100; const gf = fa.gold;
    for (let i = 0; i < (FORT.capT + .5) / DT; i++) { step(m, [{}, {}]); m.ships.forEach(s => s.cd = 99); fa.x = F.x + 100; fa.y = F.y; fa.inv = 1; fa.hp = fa.max; }
    ok(F.owner === 0 && fa.gold - gf >= ECON.cap, `포대 점령: 팀 전원 +${ECON.cap}`, `+${(fa.gold - gf).toFixed(0)}`);
    // 사기·되팔기·자리
    m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }); let s0 = m.ships[0]; s0.gold = 1000;
    ok(shopDo(m, s0, { k: "buy", it: "mg" }) === "" && s0.sec === "mg" && s0.gold === 1000 - SUBW.mg.cost, "사기: 부두 안이면 보조 무기 칸에", `남은 크레딧 ${s0.gold}`);
    ok(shopDo(m, s0, { k: "buy", it: "shot" }) === "" && s0.sec === "shot" && s0.gold === 1000 - SUBW.mg.cost + Math.floor(SUBW.mg.cost * ECON.sell) - SUBW.shot.cost, "바꾸기: 같은 칸 = 되팔기(60%) + 사기 한 번에", `${s0.gold}`);
    const gs = s0.gold; ok(shopDo(m, s0, { k: "sell", it: "sec" }) === "" && s0.gold - gs === Math.floor(SUBW.shot.cost * .6) && !s0.sec, "되팔기: 산 값의 60%", `+${s0.gold - gs}`);
    shopDo(m, s0, { k: "buy", it: "whale" }); shopDo(m, s0, { k: "buy", it: "dolphin" });
    ok(shopDo(m, s0, { k: "buy", it: "whale" }) === "dup" && shopDo(m, s0, { k: "buy", it: "wind" }) === "full", "모듈: 같은 것 두 개 금지 · 기본 2칸");
    const mx0 = s0.max; ok(shopDo(m, s0, { k: "buy", it: "hull", lv: s0.hull + 1 }) === "" && slotsOf(s0) === 3 && shopDo(m, s0, { k: "buy", it: "wind" }) === "" && shopDo(m, s0, { k: "buy", it: "hull", lv: s0.hull + 1 }) === "" && slotsOf(s0) === 4 && shopDo(m, s0, { k: "buy", it: "hull", lv: s0.hull + 1 }) === "max" && Math.abs(s0.max - SHIPS.cr.hp * 1.14) < .2 && s0.max > mx0,
      "장갑 보강: Armor Belt(칸 3·장갑 +8%) → Citadel Armor(칸 4·장갑 +14%·속도 +4%) · 3단까지", `장갑 ${mx0} → ${s0.max} · 속도 +${(s0.spdK * 100).toFixed(0)}%`);
    { const g0 = s0.gold = 500, md0 = s0.mods.slice(); s0.x = 800; s0.y = 1200; const r1 = shopDo(m, s0, { k: "buy", it: "barnacle" }), paid = g0 - s0.gold, r2 = shopDo(m, s0, { k: "buy", it: "ghost" }); m.noRemote = 1; const r3 = shopCheck(m, s0, { k: "buy", it: "wind" }); m.noRemote = 0;
      ok(r1 === "" && paid === Math.ceil(MODS.barnacle.cost * ECON.remote) && r2 === "away" && r3 === "away", `v0.9 원격 보급: 부두 밖에서도 무기·모듈은 값 ×${ECON.remote} · 전설 배는 부두·시장에서만`, `모듈 ${r1 || "됨"} ${paid} · 전설 ${r2}`); s0.mods = md0; applyStats(s0); } s0.dead = 2; s0.gold = 500; ok(shopDo(m, s0, { k: "buy", it: "barnacle" }) === "", "가라앉아 기다리는 동안은 어디서든 사기"); s0.dead = 0;
    const p0 = m.ships[1]; p0.gold = 50; ok(shopDo(m, p0, { k: "buy", it: "arc" }) === "poor" && p0.gold === 50 && shopDo(m, p0, { k: "buy", it: "nope" }) === "bad" && shopDo(m, p0, null) === "bad", "크레딧 모자람·없는 품목 거절(크레딧 그대로)");
    m = newMatch(13, [{ id: "a", team: 0, lo: { s: "cr", w: "gun" }, bot: true }, { id: "c", team: 0, lo: { s: "dd", w: "gun" }, bot: true }, { id: "b", team: 1, lo: { s: "dd", w: "gun" }, bot: true }, { id: "d", team: 1, lo: { s: "dd", w: "gun" }, bot: true }]);
    m.ships.forEach(s => s.gold = 999); m.t = 30; const e1 = shopDo(m, m.ships[0], { k: "buy", it: "fish" }); m.t = ECON.magicAt;
    ok(e1 === "early" && shopDo(m, m.ships[0], { k: "buy", it: "fish" }) === "" && shopDo(m, m.ships[1], { k: "buy", it: "fish" }) === "magic1" && shopDo(m, m.ships[2], { k: "buy", it: "fish" }) === "", `마법: ${ECON.magicAt}초 뒤부터 · 팀마다 같은 마법 1개(상대 팀은 따로)`);
    // 상한
    const capS = { s: "dd", w: "gun", sec: null, mods: ["dolphin", "whale", "wind", "bubble"], hull: 3, hp: 84, max: 84, dead: 0 }; applyStats(capS);
    ok(capS.hpK <= CAPS.hp && capS.spdK <= CAPS.spd && capS.dr <= CAPS.dr && capS.cdK <= CAPS.cd, "상한: 장갑 +35% · 속도 +20% · 피해 감소 −40% · 스킬 대기 −30% 안", `장갑 +${(capS.hpK * 100).toFixed(0)}% · 속도 +${(capS.spdK * 100).toFixed(0)}% · 감소 ${(capS.dr * 100).toFixed(0)}% · 대기 −${(capS.cdK * 100).toFixed(0)}%`);
    m = mk({ s: "cr", w: "gun" }, { s: "bb", w: "gun" }, null, { mods: ["whale"] }); const wb = m.ships[1]; wb.inv = 0; wb.wall = 1; const dw = damage(m, m.ships[0], wb, 20, "torp");
    ok(Math.abs(dw - Math.round(20 * MULT.torp.bb * SKILL.wall.k * 10) / 10) < .11, "방벽과 Reactive Armor은 곱하지 않고 큰 쪽만", `${dw}`);
    wb.wall = 0; const dsm = damage(m, m.ships[0], wb, 3, "gun"), dbig = damage(m, m.ships[0], wb, 20, "gun");
    ok(Math.abs(dsm - Math.round(Math.max(.2, 3 * MULT.gun.bb * (1 - MODS.whale.dr) - 1) * 10) / 10) < .11 && Math.abs(dbig - Math.round(20 * MULT.gun.bb * (1 - MODS.whale.dr) * 10) / 10) < .11, `Reactive Armor: −${Math.round(MODS.whale.dr * 100)}% · 작은 탄(4 이하) 추가 −1`, `${dsm} · ${dbig}`);
    // Chaff Decoy
    m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, null, { mods: ["bubble"] }); const bb2 = m.ships[1]; bb2.inv = 0; m.ships.forEach(s => { s.cd = 99; }); bb2.x = 1500; bb2.y = 100; m.ships[0].x = 100; m.ships[0].y = 2300;
    const h0 = bb2.hp, d1 = damage(m, m.ships[0], bb2, 30, "torp"), d2 = damage(m, m.ships[0], bb2, 10, "gun");
    let back = -1; for (let i = 0; i < (MODS.bubble.regen + 1) / DT; i++) { step(m, [{}, {}]); m.ships.forEach(s => s.cd = 99); if (bb2.bub && back < 0) back = m.t; }
    ok(d1 === 0 && d2 > 0 && bb2.hp === Math.max(0, h0 - d2) && back > 0, `Chaff Decoy: 첫 공격 1번 막고 터짐 → ${MODS.bubble.regen}초 안 맞으면 다시`, `다시 생김 ${back.toFixed(1)}초`);
    // Railgun: 섬에 가리면 모으기 0
    const I0 = ISLES[2]; m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "snipe" }); const sn = m.ships[0], tg = m.ships[1]; m.ships.forEach(s => s.cd = 99);
    sn.x = 400; sn.y = 2100; tg.x = 400; tg.y = 2100 - 240; tg.inv = 0; let chg = 0; for (let i = 0; i < 45; i++) { step(m, [{}, {}]); m.ships.forEach(s => s.cd = 99); sn.x = 400; sn.y = 2100; tg.x = 400; tg.y = 1860; chg = Math.max(chg, sn.chg); }
    tg.x = I0[0]; tg.y = I0[1] - I0[2] - 30; sn.x = I0[0]; sn.y = I0[1] + I0[2] + 40; step(m, [{}, {}]);
    ok(chg > 1 && sn.chg === 0 && losBlocked(sn.x, sn.y, tg.x, tg.y), "Railgun: 같은 적을 보고 모으다가 섬에 가리면 0부터", `모은 최대 ${chg.toFixed(1)}초 → ${sn.chg}`);
    m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "snipe" }); const sn2 = m.ships[0], tg2 = m.ships[1]; m.ships.forEach(s => s.cd = 99); sn2.x = 500; sn2.y = 2200; tg2.x = 500; tg2.y = 2200 - 250; tg2.inv = 0; let snHit = 0;
    for (let i = 0; i < 5 / DT; i++) { step(m, [{}, {}], (k, d) => { if (k === "hit" && d.w === "snipe") snHit = d.d; }); m.ships.forEach(s => s.cd = 99); sn2.x = 500; sn2.y = 2200; tg2.x = 500; tg2.y = 1950; tg2.hp = tg2.max; }
    ok(Math.abs(snHit - Math.round(SUBW.snipe.d1 * MULT.snipe.cr * 10) / 10) < .11 && SUBW.snipe.d1 >= 3 * SUBW.snipe.d0, `Railgun: 다 모으면 사거리 ${SUBW.snipe.rngMax}·피해 ${SUBW.snipe.d1}(안 모은 ${SUBW.snipe.d0}의 3배+)`, `250 거리에서 다 모은 한 발 ${snHit}`);
    // CIWS · EMP Burst · Depth Charge Pattern
    m = mk({ s: "cr", w: "msl" }, { s: "dd", w: "gun" }, null, { mods: ["aa"] }); const am = m.ships[1]; m.ships[1].cd = 99; am.inv = 0; am.x = 800; am.y = 1900; m.ships[0].x = 800; m.ships[0].y = 2100; let aaN = 0, mHit = 0;
    const aaT = Math.ceil(MODS.aa.every + 1.5);   // v0.9 격추 간격이 3초로 늘어 검사 시간도 간격에 맞춤(두 번 이상 격추)
    for (let i = 0; i < aaT / DT; i++) { step(m, [{}, {}], (k, d) => { if (k === "aa") aaN++; if (k === "hit" && d.w === "msl") mHit++; }); m.ships[1].cd = 99; am.x = 800; am.y = 1900; am.hp = am.max; m.ships[0].x = 800; m.ships[0].y = 2100; }
    ok(aaN >= 2, `CIWS: 나를 쫓는 미사일을 ${MODS.aa.every}초마다 ${MODS.aa.n}발 떨굼`, `${aaT}초 격추 ${aaN} · 맞은 미사일 ${mHit}`);
    m = newMatch(14, [{ id: "a", team: 0, lo: { s: "cr", w: "gun" }, bot: true, kit: { sec: "fish" } }, { id: "b", team: 1, lo: { s: "dd", w: "gun" }, bot: true }, { id: "c", team: 1, lo: { s: "dd", w: "gun" }, bot: true }, { id: "d", team: 1, lo: { s: "dd", w: "gun" }, bot: true }]);
    m.ships.forEach((s, i) => { s.cd = 99; s.inv = 0; s.x = 800 + (i ? (i - 1) * 60 : 0); s.y = i ? 1900 : 2100; }); let zaps = 0, slowed = false;
    for (let i = 0; i < 1 / DT; i++) { step(m, [{}, {}, {}, {}], (k) => { if (k === "zap") zaps++; }); m.ships.forEach((s, i) => { s.cd = 99; s.x = 800 + (i ? (i - 1) * 60 : 0); s.y = i ? 1900 : 2100; }); if (m.ships.slice(1).some(s => s.slow > 0)) slowed = true; }
    ok(zaps === 3 && slowed, "EMP Burst: 0.5초 예고 뒤 붙은 적 3척을 차례로(14→9→6) · 느려짐", `튐 ${zaps}`);
    m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "clam" }); const cl = m.ships[1]; m.ships.forEach(s => { s.cd = 99; s.cd2 = 99; s.inv = 0; }); m.ships[0].x = 800; m.ships[0].y = 2100; cl.x = 800; cl.y = 1920;
    m.proj.push({ id: 500, k: "clam", team: 0, o: 0, x: 860, y: 1920, sx: 800, sy: 2000, tx: 860, ty: 1920, fly: 0, life: 2, age: 0 }); const cx0 = cl.x;
    for (let i = 0; i < 1 / DT; i++) { step(m, [{}, {}]); m.ships.forEach(s => s.cd = 99); m.ships[0].x = 800; m.ships[0].y = 2100; m.ships[0].cd2 = 99; }
    ok(cl.x > cx0 + 25, "Depth Charge Pattern: 반경 90 안의 적을 가운데로 끌어당김", `${cx0} → ${cl.x.toFixed(0)}`);
    // 상태 압축 · 판 끝 초기화
    m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "arc", mods: ["whale", "bubble", "wind"], hull: 2 }); m.ships[0].gold = 321.7;
    const vw = viewFromRoster(m.ships.map(s => ({ id: s.id, name: s.name, team: s.team, lo: { s: s.s, w: s.w } }))), snp = encodeSnap(m, 1, []); applySnap(vw, JSON.parse(JSON.stringify(snp)));
    const v0 = vw.ships[0];
    ok(v0.gold === 321 && v0.sec === "arc" && v0.hull === 2 && v0.mods.join() === "whale,bubble,wind" && v0.bub === 1 && Math.abs(v0.max - m.ships[0].max) < .1, "상태 압축: 크레딧·무기 칸·모듈 칸·선체 단계·거품까지", `배 하나 ${JSON.stringify(snp.sh[0]).length}바이트`);
    const fresh = newMatch(15, [{ id: "a", team: 0, lo: { s: "cr", w: "gun" } }]).ships[0];
    ok(fresh.gold === ECON.start && !fresh.sec && !fresh.mods.length && fresh.hull === 1 && fresh.max === SHIPS.cr.hp, "판이 새로 시작하면 크레딧·칸·선체 단계 처음부터");
    // 변형 배(조선대): 스킬 하나만 다르다
    { const mm = newMatch(16, [{ id: "a", team: 0, lo: { s: "dd", w: "gun", v: 1 }, bot: true }, { id: "c", team: 0, lo: { s: "cr", w: "gun", v: 1 }, bot: true }, { id: "e", team: 0, lo: { s: "bb", w: "gun", v: 1 }, bot: true }, { id: "f", team: 0, lo: { s: "ss", w: "gun", v: 1 }, bot: true }, { id: "b", team: 1, lo: { s: "dd", w: "gun" }, bot: true }]);
      const [d2, c2, b2, s2] = mm.ships; mm.ships.forEach(o => { o.scd = 0; o.cd = 99; });
      const two = useSkill(mm, d2) && useSkill(mm, d2) && !useSkill(mm, d2);
      d2.x = c2.x + 40; d2.y = c2.y; d2.hp = 30; c2.hp = c2.max - 30; useSkill(mm, c2); const healed = d2.hp === 30 + VARS.cr.ally && c2.hp === c2.max - 30 + VARS.cr.heal;
      useSkill(mm, b2); const wallT = b2.wall; useSkill(mm, s2); const sm = mm.proj.find(p => p.smine && p.o === s2.i);
      ok(two && healed && wallT === VARS.bb.wall && sm && sm.dmg === VARS.ss.mine && d2.max === VARS.dd.hp && Math.abs(b2.spd0 - VARS.bb.spd) < .01 && s2.scd === VARS.ss.cd && c2.scd === VARS.cr.cd,
        "변형 배: DD Viper II 가속 2회 · CG Sentinel R 주변 아군 수리 · BB Ironclad H 방호 연장 · SS Phantom M 잠항 기뢰", `가속 ${two} · 수리 ${healed} · 방벽 ${wallT} · 기뢰 ${sm ? sm.dmg : "-"}`); }
    // 봇 경제
    const fb = [], earn = []; for (let s = 0; s < 12; s++) { const mm = simMatch(500 + s, botRosterFill([], mulberry32(500 + s), .7)); for (const sh of mm.ships) { fb.push(sh.firstBuy >= 0 ? sh.firstBuy : 999); earn.push(sh.earn); } }
    const md = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
    ok(md(fb) <= 75 && md(earn) >= 450 && md(earn) <= 950, "봇 경제: 첫 구매 중앙값·1인 수입(v0.6 자원 거점·중앙 보급·중앙 거점 수입이 더해져 전설 배 " + LEG.ghost.cost + "~" + LEG.nuke.cost + "을 노릴 수 있게 — 12판 표본 450~950)", `첫 구매 ${md(fb).toFixed(0)}초 · 수입 ${md(earn).toFixed(0)} (12판)`);
  }
  if (want("V")) { // v0.6: 전설 배 · 새 무기 · 중앙 보급 · 수리 도크 · 자원 거점 · 맵 시장
    const mk = (a, b, kitA, kitB) => newMatch(21, [{ id: "a", team: 0, lo: a, bot: true, kit: kitA }, { id: "b", team: 1, lo: b, bot: true, kit: kitB }]);
    const hold = (m, f) => m.ships.forEach(o => { o.cd = 99; if (f) f(o); });
    // 1) 능력치·가격 순서: 최고가 2척은 기본 배 모두보다 체력·속도·방어·화력이 높고 능력 합도 더 싼 배 전부보다 높다 · 중저가는 강점 하나 + 약점 하나(옆 선택)
    const byCost = LEG_KEYS.slice().sort((a, b) => LEG[a].cost - LEG[b].cost), base = SHIP_KEYS.map(k => ({ hp: SHIPS[k].hp, spd: SHIPS[k].spd, def: 0, fire: 1 }));
    const power = L => L.hp / 100 + L.spd / 50 + L.def * 6 + L.fire * 1.5 + (L.slot + L.ws) * .25, avg = k => base.reduce((x, b) => x + b[k], 0) / base.length;
    const top = byCost.slice(-2), cheaper = byCost.slice(0, -2);
    const topOk = top.every(k => base.every(b => LEG[k].hp > b.hp && LEG[k].spd > b.spd && LEG[k].def > b.def && LEG[k].fire > b.fire) && cheaper.every(c => power(LEG[k]) > power(LEG[c])));
    const mids = cheaper,   // v0.9 값 사다리를 내려(블랙쉽 560·핵잠 640) '중저가 = 최고가 2척 밖'으로
    trade = mids.every(k => { const L = LEG[k], r = [L.hp / avg("hp"), L.spd / avg("spd"), L.fire, (L.slot + L.ws) / 3]; return r.some(x => x >= 1.15) && r.some(x => x <= .85); });
    ok(topOk && trade && byCost.join() === LEG_KEYS.join(), "전설 배 가격 순서: 최고가 2척은 기본 배보다 모든 능력치 우수 · 중저가는 강점+약점(옆 선택) · 화면 순서 = 가격 순서", byCost.map(k => `${LEG[k].n} ${LEG[k].cost}(${power(LEG[k]).toFixed(1)})`).join(" < "));
    // 2) 핵잠: 무기·모듈 칸 가장 적고 스킬 대기 가장 김
    const inv = k => 1 + LEG[k].ws + LEG[k].slot, cds = SHIP_KEYS.map(k => SHIPS[k].cd).concat(LEG_KEYS.map(k => LEG[k].cd));
    ok(LEG_KEYS.every(k => k === "nuke" || inv(k) > inv("nuke")) && inv("nuke") < 1 + 1 + 2 && LEG.nuke.cd === Math.max(...cds) && cds.filter(c => c === LEG.nuke.cd).length === 1, "핵잠수함: 칸 가장 적음(무기 1·모듈 1) · 궁극기 대기 가장 김", `칸 ${inv("nuke")} · 대기 ${LEG.nuke.cd}초`);
    // 3) 4개 상점(근·중·장·특수)마다 무기 2개 이상
    const cnt = c => SUB_KEYS.filter(k => SUBW[k].cls === c).length;
    ok(["short", "mid", "long", "magic"].every(c => cnt(c) >= 2) && SUB_KEYS.every(k => ["short", "mid", "long", "magic"].includes(SUBW[k].cls)), "무기 상점 4곳(근거리·중거리·장거리·특수)마다 무기 2개 이상", ["short", "mid", "long", "magic"].map(c => `${c} ${cnt(c)}`).join(" · "));
    // 4) 전설 배 사기: 부두에서 크레딧으로 → 능력치·스킬 바뀜, 핵잠은 보조 무기 칸이 없어 보조 무기 되팔고 넘친 모듈도 되팖, 바꿔 타면 60% 돌려받음
    { const m = mk({ s: "dd", w: "gun" }, { s: "cr", w: "gun" }), a = m.ships[0]; a.gold = 2000; shopDo(m, a, { k: "buy", it: "mg" }); shopDo(m, a, { k: "buy", it: "whale" }); shopDo(m, a, { k: "buy", it: "dolphin" });
      const g1 = a.gold, w1 = shopDo(m, a, { k: "buy", it: "turtle" }), okT = w1 === "" && a.L === "turtle" && a.s === "bb" && a.max === LEG.turtle.hp && a.hp === a.max && skOf(a) === "ram" && a.gold === g1 - LEG.turtle.cost;
      const g2 = a.gold, w2 = shopDo(m, a, { k: "buy", it: "nuke" }), back = Math.floor(LEG.turtle.cost * .6) + Math.floor(SUBW.mg.cost * .6) + Math.floor(MODS.dolphin.cost * .6);
      const okN = w2 === "" && a.L === "nuke" && !a.sec && a.mods.length === 1 && a.gold === g2 - LEG.nuke.cost + back && shopDo(m, a, { k: "buy", it: "mg" }) === "full" && a.scd >= LSK.nuke.delay;
      a.x = 800; a.y = 1200; const away = shopDo(m, a, { k: "buy", it: "ghost" }); const mk0 = MARKETS[0]; a.x = mk0[0]; a.y = mk0[1]; const atMk = shopDo(m, a, { k: "buy", it: "ghost" });
      ok(okT && okN && away === "away" && atMk === "", "전설 배: 부두·맵 시장에서 크레딧으로 갈아탐(체력 가득) · 핵잠은 보조 무기·넘친 모듈 되팖 · 바꿔 타면 60% 환급 · 바다 한가운데선 못 삼", `거북선 ${okT} · 핵잠 ${okN} · 밖 ${away} · 시장 ${atMk === "" ? "됨" : atMk}`); }
    // 5) 레일건 반동: 다 모아 쏘면 쏜 배가 뒤로 밀림
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "snipe" }), a = m.ships[0], t = m.ships[1]; hold(m); a.x = 500; a.y = 2200; t.x = 500; t.y = 1950; t.inv = 0; a.chg = SUBW.snipe.chg - DT / 2; a.ctg = 1; const y0 = a.y; let fired = false;
      for (let i = 0; i < 12; i++) { step(m, [{}, {}], k => { if (k === "fire") fired = true; }); hold(m); t.x = 500; t.y = 1950; t.hp = t.max; }
      ok(fired && a.y - y0 > 8, "레일건: 쏘는 순간 쏜 배가 뒤로 밀림(반동)", `뒤로 ${(a.y - y0).toFixed(1)}`); }
    // 6) 레이저: 쏜 그 걸음에 바로 닿음 · 섬이 가리면 빔이 섬에서 멈추고 피해 없음
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "laser" }), a = m.ships[0], t = m.ships[1]; hold(m); a.x = 500; a.y = 2200; t.x = 500; t.y = 2050; t.inv = 0; a.cd2 = 0; let first = -1, n = 0;
      for (let i = 0; i < 20; i++) { step(m, [{}, {}], (k, d) => { if (k === "hit" && d.w === "laser") { n++; if (first < 0) first = i; } }); hold(m); a.x = 500; a.y = 2200; t.x = 500; t.y = 2050; }
      const I0 = ISLES[3], m2 = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "laser" }), b = m2.ships[0], u = m2.ships[1]; hold(m2); b.x = I0[0]; b.y = I0[1] + I0[2] + 30; u.x = I0[0]; u.y = I0[1] - I0[2] - 22; u.inv = 0; b.cd2 = 0; let hb = 0, endY = 0;
      for (let i = 0; i < 10; i++) { step(m2, [{}, {}], (k, d) => { if (k === "hit" && d.w === "laser") hb++; }); hold(m2); const lp = m2.proj.find(p => p.k === "laser"); if (lp) endY = lp.ty; }
      ok(first === 0 && n >= 4 && hb === 0 && endY > I0[1], "레이저: 투사체 없이 즉시 닿음(0.1초마다 피해) · 섬에 막힘", `첫 피해 ${first}걸음 · ${n}번 · 섬 뒤 ${hb}번`); }
    // 7) 수리 도크: 위에 있으면 회복
    { const m = mk({ s: "bb", w: "gun" }, { s: "cr", w: "gun" }), a = m.ships[0], R0 = REPAIR.at[0]; hold(m); m.ships[1].x = 1500; m.ships[1].y = 100; a.hp = 50; a.x = R0[0]; a.y = R0[1];
      for (let i = 0; i < 30; i++) { step(m, [{}, {}]); hold(m); a.x = R0[0]; a.y = R0[1]; }
      const m2 = mk({ s: "bb", w: "gun" }, { s: "cr", w: "gun" }), b = m2.ships[0]; hold(m2); m2.ships[1].x = 1500; m2.ships[1].y = 100; b.hp = 50; b.x = 300; b.y = 2250; for (let i = 0; i < 30; i++) { step(m2, [{}, {}]); hold(m2); b.x = 300; b.y = 2250; }
      ok(Math.abs(a.hp - 50 - REPAIR.hps) < 1 && b.hp === 50 && Math.abs(REPAIR.at[1][0] - (AW - R0[0])) < .01 && Math.abs(REPAIR.at[1][1] - (AH - R0[1])) < .01, `수리 도크: 위에 있으면 초당 +${REPAIR.hps} · 밖에선 그대로 · 양 팀 대칭`, `1초 ${(a.hp - 50).toFixed(1)} · 밖 ${(b.hp - 50).toFixed(1)}`); }
    // 8) 자원 거점: 혼자 머물면 점령 → 우리 팀 수입, 중앙 거점을 가지면 추가 수입
    { const m = newMatch(22, [{ id: "a", team: 0, lo: { s: "cr", w: "gun" }, bot: true }, { id: "c", team: 0, lo: { s: "dd", w: "gun" }, bot: true }, { id: "b", team: 1, lo: { s: "dd", w: "gun" }, bot: true }]), [a, c, b] = m.ships, P = m.posts[0]; hold(m);
      for (let i = 0; i < (POST.capT + .3) / DT; i++) { step(m, [{}, {}, {}]); hold(m, o => { o.inv = 1; o.hp = o.max; }); a.x = P.x; a.y = P.y; b.x = 1500; b.y = 100; c.x = 700; c.y = 2250; }
      const own = P.owner, gc = c.gold, gb = b.gold; for (let i = 0; i < 8 / DT; i++) { step(m, [{}, {}, {}]); hold(m, o => { o.inv = 1; o.hp = o.max; }); b.x = 1500; b.y = 100; c.x = 700; c.y = 2250; }
      const extra = (c.gold - gc) - (b.gold - gb);
      ok(own === 0 && Math.abs(extra - 2 * POST.g) < .6 && symOk2(POSTS) && symOk2(MARKETS), `자원 거점: ${POST.capT}초 머물면 점령 → 우리 팀 배마다 ${POST.every}초에 +${POST.g} · 거점·시장 180° 대칭`, `점령 ${own} · 8초 추가 수입 ${extra.toFixed(1)}`); }
    // 9) 중앙 보급: 처음 ${CENTER.first}초, 그 뒤 180초마다(예고 ${CENTER.warn}초 전) · 주우면 큰 돈
    { const m = newMatch(23, [{ id: "a", team: 0, lo: { s: "cr", w: "gun" }, bot: true }, { id: "b", team: 1, lo: { s: "dd", w: "gun" }, bot: true }]), a = m.ships[0], b = m.ships[1]; hold(m); m.forts.forEach(f => f.cd = 999); let warns = 0;
      while (m.t < CENTER.first + CENTER.every + 2 && !m.over) { step(m, [{}, {}], k => { if (k === "cenWarn") warns++; }); hold(m, o => { o.inv = 1; o.hp = o.max; }); a.x = 300; a.y = 2250; b.x = 1300; b.y = 150; m.forts.forEach(f => f.cd = 999); }
      const L = m.cenLog || [], gap = L.length > 1 ? L[1] - L[0] : 0, cr = m.crates.find(c => c.cen), g0 = a.gold; if (cr) { a.x = cr.x; a.y = cr.y; step(m, [{}, {}]); }
      ok(L.length === 2 && Math.abs(L[0] - CENTER.first) < .1 && Math.abs(gap - CENTER.every) < .1 && warns === 2 && (cr && cr.k === "gold" ? a.gold - g0 >= CENTER.gold : a.pow >= CENTER.elite - .1 && a.hp === a.max), `중앙 보급: ${CENTER.first}초에 처음 → ${CENTER.every}초마다(3분) · 예고 · 주우면 보상`, `생김 ${L.map(x => x.toFixed(1)).join(", ")}초 · 간격 ${gap.toFixed(1)} · ${cr ? cr.k : "-"} 줍기 ${cr && cr.k === "gold" ? "+" + (a.gold - g0).toFixed(0) : "연사 " + a.pow.toFixed(0) + "초"}`); }
    // 10) 항공모함 함재기: 날아가 적을 공격 · 수명 끝나면 사라짐 · CIWS 가 떨굼
    { const m = mk({ s: "bb", w: "gun" }, { s: "cr", w: "gun" }, { L: "cv" }), a = m.ships[0], t = m.ships[1]; hold(m); a.x = 700; a.y = 2200; t.x = 700; t.y = 1900; t.inv = 0; a.scd = 0;
      const used = useSkill(m, a), jets0 = m.proj.filter(p => p.k === "jet").length; let jd = 0, maxD = 0;
      for (let i = 0; i < (LSK.jets.life + .5) / DT; i++) { step(m, [{}, {}], (k, d) => { if (k === "hit" && d.w === "jet") jd += d.d; }); hold(m); a.x = 700; a.y = 2200; t.x = 700; t.y = 1900; t.hp = t.max; for (const p of m.proj) if (p.k === "jet") maxD = Math.max(maxD, hyp(p.x - a.x, p.y - a.y)); }
      const m2 = mk({ s: "bb", w: "gun" }, { s: "cr", w: "gun" }, { L: "cv" }, { mods: ["aa"] }), a2 = m2.ships[0], t2 = m2.ships[1]; hold(m2); a2.x = 700; a2.y = 2200; t2.x = 700; t2.y = 1950; t2.inv = 0; a2.scd = 0; useSkill(m2, a2); let shot = 0;
      for (let i = 0; i < 6 / DT; i++) { step(m2, [{}, {}], k => { if (k === "aa") shot++; }); hold(m2); a2.x = 700; a2.y = 2200; t2.x = 700; t2.y = 1950; t2.hp = t2.max; }
      ok(used && jets0 === LSK.jets.n && jd > 10 && maxD > 150 && !m.proj.some(p => p.k === "jet") && shot >= 1, "항공모함: 함재기 3대가 실제로 날아가 적을 공격 · 수명 끝나면 귀환 · CIWS 에 격추", `피해 ${jd.toFixed(0)} · 최대 비행 거리 ${maxD.toFixed(0)} · 격추 ${shot}`); }
    // 11) 핵 미사일: 예고 2초 뒤 반경 안 적 큰 피해(가장자리는 약하게) · 아군 피해 없음 · 보이는 적이 없으면 안 쏨(대기 그대로)
    { const ro = [{ id: "a", team: 0, lo: { s: "ss", w: "gun" }, bot: true, kit: { L: "nuke" } }, { id: "c", team: 0, lo: { s: "cr", w: "gun" }, bot: true }, { id: "b", team: 1, lo: { s: "bb", w: "gun" }, bot: true }, { id: "d", team: 1, lo: { s: "cr", w: "gun" }, bot: true }];
      const m = newMatch(24, ro), [a, c, b, d] = m.ships; hold(m, o => { o.inv = 0; }); a.x = 800; a.y = 2250; c.x = 860; c.y = 1720; b.x = 800; b.y = 1700; d.x = 800 + LSK.nuke.rad * .8; d.y = 1700; a.scd = 0;
      const far = newMatch(25, ro), fa = far.ships[0]; far.ships.forEach(o => { o.cd = 99; }); fa.scd = 0; fa.x = 800; fa.y = 2300; far.ships[2].x = 800; far.ships[2].y = 100; far.ships[3].x = 900; far.ships[3].y = 100;
      const noT = !useSkill(far, fa) && fa.scd === 0, fired = useSkill(m, a), warnT = m.proj.find(p => p.k === "nuke");
      let boomAt = -1; for (let i = 0; i < 3 / DT && boomAt < 0; i++) { step(m, [{}, {}, {}, {}], k => { if (k === "nukeBoom") boomAt = m.t; }); hold(m); a.x = 800; a.y = 2250; c.x = 860; c.y = 1720; b.x = 800; b.y = 1700; d.x = 800 + LSK.nuke.rad * .8; d.y = 1700; }
      const hb = b.max - b.hp, hd = d.max - d.hp;
      ok(noT && fired && warnT && Math.abs(boomAt - LSK.nuke.warn) < .1 && hb > 50 && hd > 0 && hd < hb && c.hp === c.max && a.scd > 70, "핵 미사일: 바닥 원 예고 2초 → 큰 광역 피해(가장자리 약함) · 아군 무사 · 표적 없으면 안 쏨", `가운데 −${hb.toFixed(0)} · 가장자리 −${hd.toFixed(0)} · 아군 −${(c.max - c.hp).toFixed(0)}`); }
    // 12) 다른 전설 스킬: 유령화(무적·투명) · 충각(부딪힌 적 피해) · 현측 일제포 · 검은 포화 · 공중 폭격
    { const m = mk({ s: "dd", w: "gun" }, { s: "cr", w: "gun" }, { L: "ghost" }), a = m.ships[0]; hold(m); a.scd = 0; useSkill(m, a); a.inv = 0; const dg = damage(m, m.ships[1], a, 30, "gun");
      const m2 = mk({ s: "bb", w: "gun" }, { s: "cr", w: "gun" }, { L: "turtle" }), r = m2.ships[0], t = m2.ships[1]; hold(m2); r.x = 800; r.y = 2200; r.a = -Math.PI / 2; t.x = 800; t.y = 2150; t.inv = 0; r.scd = 0; useSkill(m2, r); let rh = 0;
      for (let i = 0; i < 20; i++) { step(m2, [{ mx: 0, my: -1 }, {}], (k, d) => { if (k === "hit" && d.w === "ram") rh = d.d; }); hold(m2); }
      const sk = (L, place) => { const mm = mk({ s: LEG[L].c, w: "gun" }, { s: "cr", w: "gun" }, { L }), x = mm.ships[0], y = mm.ships[1]; hold(mm); x.x = 800; x.y = 2200; x.a = -Math.PI / 2; place(y); y.inv = 0; x.scd = 0; let dm = 0; const u = useSkill(mm, x, (k, d) => { if (k === "hit") dm += d.d; });
        for (let i = 0; i < 3 / DT; i++) { step(mm, [{}, {}], (k, d) => { if (k === "hit" && d.by === 0) dm += d.d; }); hold(mm); x.x = 800; x.y = 2200; place(y); } return u && dm > 0 ? dm : 0; };
      const vd = sk("pan", y => { y.x = 800 + 140; y.y = 2212; }), sd = sk("black", y => { y.x = 800; y.y = 2100; }), ad = sk("air", y => { y.x = 800; y.y = 1900; });
      ok(dg === 0 && rh > 0, "유령화: 그동안 피해 0 · 충각 돌격: 부딪힌 적 피해", `유령 ${dg} · 충각 ${rh.toFixed(1)}`);
      // v1.0 좋은 전설 배 두 번째 스킬 · 새 모듈 3종
      { const bad = LEG_KEYS.filter(k => SK2[k]).filter(L => { const mm = mk({ s: LEG[L].c, w: "gun" }, { s: "cr", w: "gun" }, { L }), x = mm.ships[0], y = mm.ships[1]; hold(mm); x.x = 800; x.y = 2200; x.a = -Math.PI / 2; y.x = 800; y.y = 2080; y.inv = 0; x.scd2 = 0; x.hp = x.max * .5;
          const u = useSkill2(mm, x), again = useSkill2(mm, x); return !(u && !again && Math.abs(x.scd2 - SK2[L].cd) < .01); });
        const mb = mk({ s: "bb", w: "gun" }, { s: "cr", w: "gun" }), b0 = mb.ships[0]; b0.scd2 = 0;
        ok(!bad.length && useSkill2(mb, b0) && SHIP_KEYS.every(k => SK2B[k]) && LEG_KEYS.filter(k => SK2[k]).every(k => LEG[k].cost >= 320), "두 번째 스킬: 전설 배는 값 320 이상만 · 쓰면 대기 시작 · 연타 불가 · v1.9 일반 배 8종 필살기", bad.join(",") || LEG_KEYS.filter(k => SK2[k]).map(k => SK2[k].n).join("·")); }
      { const m0 = mk({ s: "bb", w: "gun" }, { s: "bb", w: "gun" }), m1 = mk({ s: "bb", w: "gun" }, { s: "bb", w: "gun" }, { mods: ["plate", "fcs"] }), p0 = m0.ships[0], p1 = m1.ships[0];
        m0.ships[1].inv = m1.ships[1].inv = 0; const d0 = damage(m0, p0, m0.ships[1], 10, "gun"), d1 = damage(m1, p1, m1.ships[1], 10, "gun");
        const m2 = mk({ s: "bb", w: "gun" }, { s: "dd", w: "gun" }, { mods: ["salvage"] }), q = m2.ships[0], t = m2.ships[1]; t.inv = 0; t.hp = 1; const g0 = q.gold; damage(m2, q, t, 5, "gun");
        ok(Math.abs(p1.max / p0.max - 1.12) < .01 && Math.abs(d1 / d0 - 1.08) < .01 && q.gold - g0 >= Math.round(ECON.kill * 1.4), "새 모듈: 강화 선체 체력 +12% · 사격 통제 피해 +8% · 인양 크레인 격침 +40%", `체력 ${p0.max}→${p1.max} · 피해 ${d0.toFixed(1)}→${d1.toFixed(1)} · 격침 +${q.gold - g0}`); }
      ok(vd > 0 && sd > 0 && ad > 0, "현측 일제포(옆 적) · 검은 포화(사방) · 공중 폭격(예고 뒤 줄) 모두 적에게 피해", `일제포 ${vd.toFixed(0)} · 포화 ${sd.toFixed(0)} · 폭격 ${ad.toFixed(0)}`); }
    // 13) 상태 압축: 전설 배·자원 거점·중앙 보급·레이저 끝점까지 복원
    { const m = mk({ s: "dd", w: "gun" }, { s: "cr", w: "gun" }, { L: "black", sec: "laser" }); hold(m); m.posts[1].owner = 1; m.posts[1].prog = -1; m.crates.push({ id: 900, x: 720, y: 1200, k: "gold", spot: -1, cen: 1 }); m.cenT = 42.5;
      const a = m.ships[0], t = m.ships[1]; a.x = 500; a.y = 2200; t.x = 500; t.y = 2060; t.inv = 0; a.cd2 = 0; step(m, [{}, {}]);
      const vw = viewFromRoster(m.ships.map(s => ({ id: s.id, name: s.name, team: s.team, lo: { s: "dd", w: s.w } }))); applySnap(vw, JSON.parse(JSON.stringify(encodeSnap(m, 1, []))));
      const lp = vw.proj.find(p => p.k === "laser"), v0 = vw.ships[0];
      ok(v0.L === "black" && v0.s === "cr" && vw.posts[1].owner === 1 && vw.crates.some(c => c.k === "gold" && c.cen) && Math.abs(vw.cenT - m.cenT) < .2 && lp && Math.abs(lp.ty - 2060) < 30, "상태 압축: 전설 배·자원 거점·중앙 보급·레이저 빔 끝점까지", `배 ${v0.L} · 거점 ${vw.posts.map(p => p.owner).join("")} · 빔 ${lp ? lp.ty : "-"}`); }
  }
  if (want("W")) { // v0.7 새 무기 12종: 이름이 약속한 것 → 실제 동작
    const mk = (a, b, kitA, kitB, extra) => newMatch(31, [{ id: "a", team: 0, lo: a, bot: true, kit: kitA }, { id: "b", team: 1, lo: b, bot: true, kit: kitB }].concat(extra || []));
    const hold = m => { m.ships.forEach(o => { o.cd = 99; }); m.forts.forEach(f => { f.cd = 99; }); };
    const put = (o, x, y) => { o.x = x; o.y = y; o.vx = o.vy = 0; };
    const NEW7 = ["flame", "harp", "drone", "plasma", "atorp", "cruise", "cluster", "howz", "smoke", "jam", "sonar", "repd"];
    const cls = c => SUB_KEYS.filter(k => SUBW[k].cls === c);
    ok(NEW7.every(k => SUBW[k] && (SUBW[k].sup ? !MULT[k] : MULT[k])) && ["short", "mid", "long", "magic"].every(c => cls(c).length >= 4) && SUB_KEYS.slice(0, 8).join() === "shot,mg,arc,snipe,fish,clam,rkt,laser" && NEW7.every(k => SUBW[k].cost >= 120 && SUBW[k].cost <= 260 && (SUBW[k].magic ? SUBW[k].cost >= 200 : SUBW[k].cost <= 210)),
      "새 무기 12종: 4분류마다 4개 이상 · 옛 무기 번호 그대로(상태 압축) · 값 사다리(일반 120~210 · 특수 200~260)", ["short", "mid", "long", "magic"].map(c => `${c} ${cls(c).length}`).join(" · "));
    // 1) 화염방사기: 부채꼴 안 여러 척 + 불붙음(끝난 뒤에도 탐) · 부채꼴 밖·뒤는 안 맞음 · 잠항하면 꺼짐
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "flame" }, null, [{ id: "c", team: 1, lo: { s: "dd", w: "gun" }, bot: true }, { id: "d", team: 1, lo: { s: "ss", w: "gun" }, bot: true }]); hold(m);
      const [a, b, c, d] = m.ships; const place = () => { put(a, 200, 330); put(b, 185, 410); put(c, 225, 405); put(d, 200, 230); }; [b, c, d].forEach(o => o.inv = 0); a.cd2 = 0; place();
      for (let i = 0; i < 24; i++) { step(m, [{}, {}, {}, {}]); hold(m); place(); }
      const hb = b.max - b.hp, hc = c.max - c.hp, hd = d.max - d.hp, burnOn = b.burn > 0 && b.burnBy === 0; a.cd2 = 99; const hb0 = b.hp;
      for (let i = 0; i < 45; i++) { step(m, [{}, {}, {}, {}]); hold(m); place(); } const after = hb0 - b.hp;
      c.burn = 2; c.dive = 1; step(m, [{}, {}, {}, {}]);
      ok(hb > 0 && hc > 0 && hd === 0 && burnOn && after > 1 && c.burn === 0, "Flamethrower: 부채꼴 안 적 2척 동시 · 뒤쪽 적은 안 맞음 · 불붙어 끝난 뒤에도 탐 · 잠항하면 꺼짐", `앞 ${hb.toFixed(1)}·${hc.toFixed(1)} · 뒤 ${hd} · 불 ${after.toFixed(1)}`); }
    // 2) 작살: 맞으면 끌려옴
    { const m = mk({ s: "bb", w: "gun" }, { s: "dd", w: "gun" }, { sec: "harp" }); hold(m); const [a, b] = m.ships; b.inv = 0; put(a, 200, 300); put(b, 200, 450); a.cd2 = 0; let d0 = 150, tow = 0;
      for (let i = 0; i < 1.6 / DT; i++) { step(m, [{}, {}]); hold(m); put(a, 200, 300); if (b.tow > 0) tow++; b.vx = b.vy = 0; }
      const d1 = hyp(b.x - a.x, b.y - a.y);
      ok(tow > 0 && d1 < d0 - 50 && b.hp < b.max, "Harpoon: 맞은 적을 내 쪽으로 끌어옴", `거리 ${d0} → ${d1.toFixed(0)} · 끌린 ${(tow * DT).toFixed(1)}초`); }
    // 3) 공격 드론: 내 사거리 밖(드론 사거리 안에서 띄운 뒤 멀어진) 적도 쫓아가 쏨 · CIWS 가 떨굼
    { const m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "drone" }); hold(m); const [a, b] = m.ships; b.inv = 0; put(a, 300, 600); put(b, 300, 800); a.cd2 = 0; step(m, [{}, {}]); hold(m);
      const nD = m.proj.filter(p => p.k === "drone").length; put(b, 300, 960); a.cd2 = 99; let hits = 0;
      for (let i = 0; i < 5 / DT; i++) { step(m, [{}, {}], (k, d) => { if (k === "hit" && d.w === "drone") hits++; }); hold(m); put(a, 300, 600); put(b, 300, 960); b.hp = b.max; }
      const m2 = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "drone" }, { mods: ["aa"] }); hold(m2); const [a2, b2] = m2.ships; b2.inv = 0; put(a2, 300, 600); put(b2, 300, 800); a2.cd2 = 0; let aa = 0;
      for (let i = 0; i < 4 / DT; i++) { step(m2, [{}, {}], k => { if (k === "aa") aa++; }); hold(m2); put(a2, 300, 600); put(b2, 300, 800); a2.cd2 = 99; }
      ok(nD === SUBW.drone.n && hits >= 4 && aa >= 1, `Attack Drone: ${SUBW.drone.n}대가 사거리 밖(360) 적을 쫓아가 쏨 · CIWS 에 격추`, `명중 ${hits} · 격추 ${aa}`); }
    // 4) 플라스마: 한 줄에 선 두 척을 뚫고 지나감(두 번째는 70%)
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "plasma" }, null, [{ id: "c", team: 1, lo: { s: "cr", w: "gun" }, bot: true }]); hold(m); const [a, b, c] = m.ships; b.inv = c.inv = 0; const hs = [];
      const place = () => { put(a, 200, 280); put(b, 200, 400); put(c, 200, 450); }; place(); a.cd2 = 0;
      for (let i = 0; i < 1.2 / DT; i++) { step(m, [{}, {}, {}], (k, d) => { if (k === "hit" && d.w === "plasma") hs.push([d.i, d.d]); }); hold(m); place(); a.cd2 = 99; }
      ok(hs.length === 2 && hs[0][0] === 1 && hs[1][0] === 2 && Math.abs(hs[1][1] / hs[0][1] - SUBW.plasma.pierce) < .08, "Plasma Bolt: 느린 탄이 배를 뚫고 다음 배까지(70%)", hs.map(h => h[1]).join(" → ")); }
    // 5) 음향 어뢰: 잠항한 잠수함도 쫓아가 맞힘(다른 탄은 위로 지나감)
    { const m = mk({ s: "cr", w: "gun" }, { s: "ss", w: "gun" }, { sec: "atorp" }); hold(m); const [a, b] = m.ships; b.inv = 0; put(a, 200, 300); put(b, 260, 470); a.cd2 = 0; let hit = 0;
      for (let i = 0; i < 2 / DT; i++) { b.dive = 1; step(m, [{}, {}], (k, d) => { if (k === "hit" && d.w === "atorp") hit = d.d; }); hold(m); put(a, 200, 300); b.y = 470; b.x = 260; }
      ok(hit > 0 && Math.abs(hit - Math.round(SUBW.atorp.dmg * MULT.atorp.ss * 10) / 10) < .2, "Acoustic Torpedo: 잠항한 잠수함도 맞힘(잠수함 ×1.3)", `피해 ${hit}`); }
    // 6) 순항 미사일: 옆으로 꺾여 나갔다 돌아 들어와 먼 적(우리 편이 본 적)에게 · 아무도 못 본 적에겐 안 쏨
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "cruise" }); hold(m); const [a, b] = m.ships; b.inv = 0; put(a, 300, 500); put(b, 300, 880); a.cd2 = 0; step(m, [{}, {}]); hold(m);
      const cm = m.proj.find(p => p.k === "cruise"), off = cm ? Math.abs(Math.atan2(cm.vy, cm.vx) - Math.PI / 2) : 0; let hit = 0; a.cd2 = 99;
      for (let i = 0; i < 4 / DT && !hit; i++) { step(m, [{}, {}], (k, d) => { if (k === "hit" && d.w === "cruise") hit = d.d; }); hold(m); put(a, 300, 500); put(b, 300, 880); }
      const m2 = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "cruise" }); hold(m2); const [a2, b2] = m2.ships; put(a2, 300, 300); put(b2, 300, 300 + VIS.ship + 10); a2.cd2 = 0; step(m2, [{}, {}]);
      ok(cm && off > .6 && hit > 0 && !m2.proj.some(p => p.k === "cruise"), "Cruise Missile: 옆으로 꺾여 나갔다가 380 떨어진 적에게 명중 · 아무도 못 본 적은 안 노림", `꺾임 ${off.toFixed(2)}rad · 피해 ${hit}`); }
    // 7) 집속탄: 떨어질 자리 위에서 6발로 갈라짐
    { const m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "cluster" }); hold(m); const [a, b] = m.ships; b.inv = 0; put(a, 300, 300); put(b, 300, 560); a.cd2 = 0; let split = 0, bombs = 0, dmg = 0;
      for (let i = 0; i < 2.2 / DT; i++) { step(m, [{}, {}], (k, d) => { if (k === "split") split++; if (k === "hit" && d.w === "bomb") dmg += d.d; }); hold(m); bombs = Math.max(bombs, m.proj.filter(p => p.k === "bomb").length); put(a, 300, 300); put(b, 300, 560); a.cd2 = 99; }
      ok(split === 1 && bombs === SUBW.cluster.n && dmg > 0, "Cluster Shell: 공중에서 6발로 갈라져 넓게 떨어짐", `갈라짐 ${split} · 작은 탄 ${bombs} · 피해 ${dmg.toFixed(1)}`); }
    // 8) 장거리 곡사포: 500 밖 적(우리 편이 봄)에 떨어짐 · 220 안은 못 쏨
    { const m = mk({ s: "bb", w: "gun" }, { s: "bb", w: "gun" }, { sec: "howz" }, null, [{ id: "c", team: 0, lo: { s: "dd", w: "gun" }, bot: true }]); hold(m); const [a, b, c] = m.ships; b.inv = 0;
      const place = () => { put(a, 300, 200); put(b, 300, 720); put(c, 330, 560); }; place(); a.cd2 = 0; let hit = 0;
      for (let i = 0; i < 3.2 / DT && !hit; i++) { step(m, [{}, {}, {}], (k, d) => { if (k === "hit" && d.w === "howz") hit = d.d; }); hold(m); place(); }
      const m2 = mk({ s: "bb", w: "gun" }, { s: "bb", w: "gun" }, { sec: "howz" }); hold(m2); put(m2.ships[0], 300, 300); put(m2.ships[1], 300, 450); m2.ships[0].cd2 = 0; step(m2, [{}, {}]);
      ok(hit > 0 && !m2.proj.some(p => p.k === "howz"), "Long-Range Howitzer: 520 떨어진 적에 떨어짐(전함 ×1.3) · 220 안은 못 쏨", `피해 ${hit}`); }
    // 9) 연막: 구름 안 배는 60 밖 적이 조준 못 함
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "smoke" }); hold(m); const [a, b] = m.ships; put(a, 200, 300); put(b, 200, 450); a.hp = a.max * .6; a.cd2 = 0; step(m, [{}, {}]);
      const sm = m.proj.find(p => p.k === "smoke"), hid = hidden(a, b), near = (put(b, 200, 340), hidden(a, b));
      ok(!!sm && a.smk > 0 && hid && !near, "Smoke Screen: 다치고 적이 가까우면 연막 → 구름 안 배는 60 밖 적에게 안 보임(가까우면 보임)", `구름 ${!!sm} · 숨음 ${hid} · 가까이 ${!near}`); }
    // 10) 전자전 교란: 나를 쫓던 적 미사일이 표적을 잃고 빗나감
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "msl" }, { sec: "jam" }); hold(m); const [a, b] = m.ships; a.inv = 0; put(a, 200, 300); put(b, 200, 480);
      for (let j = 0; j < 2; j++) m.proj.push({ id: 700 + j, k: "msl", team: 1, o: 1, tg: 0, x: 200 + j * 20, y: 420, vx: 0, vy: -175, spd: 175, turn: 2.2, life: 2.2, age: 0, dmg: 3.9 }); a.cd2 = 0; let mh = 0;
      for (let i = 0; i < 1.5 / DT; i++) { step(m, [{}, {}], (k, d) => { if (k === "hit" && d.w === "msl") mh++; }); hold(m); put(a, 200, 300); put(b, 200, 480); }
      const m2 = mk({ s: "cr", w: "gun" }, { s: "cr", w: "msl" }); hold(m2); const a2 = m2.ships[0]; a2.inv = 0; put(a2, 200, 300); put(m2.ships[1], 200, 480); let mh2 = 0;
      for (let j = 0; j < 2; j++) m2.proj.push({ id: 700 + j, k: "msl", team: 1, o: 1, tg: 0, x: 200 + j * 20, y: 420, vx: 0, vy: -175, spd: 175, turn: 2.2, life: 2.2, age: 0, dmg: 3.9 });
      for (let i = 0; i < 1.5 / DT; i++) { step(m2, [{}, {}], (k, d) => { if (k === "hit" && d.w === "msl") mh2++; }); hold(m2); put(a2, 200, 300); }
      ok(m.proj.every(p => p.k !== "msl" || p.tg == null) && mh < mh2, "Jammer: 들어온 적 유도탄이 표적을 잃고 빗나감", `맞은 미사일 ${mh} (교란 없이 ${mh2})`); }
    // 11) 소나 핑: 숨은 잠수함·잠항한 배를 드러내고(4초) 받는 피해 +15%
    { const m = mk({ s: "cr", w: "gun" }, { s: "ss", w: "gun" }, { sec: "sonar" }, null, [{ id: "c", team: 1, lo: { s: "ss", w: "gun" }, bot: true }]); hold(m); const [a, b, c] = m.ships; b.inv = c.inv = 0;
      put(a, 200, 300); put(b, 200, 560); put(c, 260, 420); c.dive = 2; const h0 = hidden(b, a); a.cd2 = 0; let ping = 0; step(m, [{}, {}, {}], k => { if (k === "ping") ping++; });
      const h1 = hidden(b, a), surf = c.dive === 0, d = damage(m, a, b, 10, "gun");
      ok(h0 && !h1 && surf && ping === 1 && Math.abs(d - Math.round(10 * MULT.gun.ss * (1 + SUBW.sonar.amp) * 10) / 10) < .11, `Sonar Ping: 숨은 잠수함이 보이고 잠항한 배는 떠오름 · 받는 피해 +${Math.round(SUBW.sonar.amp * 100)}%`, `숨음 ${h0} → ${h1} · 떠오름 ${surf} · 피해 ${d}`); }
    // 12) 수리 드론: 가장 다친 우리 배에게 날아가 +16
    { const m = mk({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }, { sec: "repd" }, null, [{ id: "c", team: 0, lo: { s: "dd", w: "gun" }, bot: true }]); hold(m); const [a, b, c] = m.ships; put(a, 200, 300); put(c, 300, 380); put(b, 1400, 2000);
      c.hp = c.max * .4; a.hp = a.max * .7; const h0 = c.hp; a.cd2 = 0; let done = 0;
      for (let i = 0; i < 5 / DT; i++) { step(m, [{}, {}, {}], (k, d) => { if (k === "repdone") done = d.d; }); hold(m); put(a, 200, 300); put(c, 300, 380); a.cd2 = 99; }
      ok(Math.abs(c.hp - h0 - SUBW.repd.heal) < .3 && done === SUBW.repd.heal, `Repair Drone: 가장 다친 우리 배에게 날아가 3초 동안 +${SUBW.repd.heal}`, `+${(c.hp - h0).toFixed(1)}`); }
    // 13) 상태 압축: 작살 줄(박힘)·불·표시·연막·끌림 비트 · 드론
    { const m = mk({ s: "bb", w: "gun" }, { s: "dd", w: "gun" }, { sec: "harp" }); hold(m); const [a, b] = m.ships; b.inv = 0; put(a, 200, 300); put(b, 200, 420); a.cd2 = 0;
      for (let i = 0; i < 12; i++) { step(m, [{}, {}]); hold(m); put(a, 200, 300); }
      b.burn = 1; b.mark = 2; b.smk = .2; m.proj.push({ id: 801, k: "drone", team: 0, o: 0, x: 250, y: 350, vx: 100, vy: 0, life: 3, age: 0, jt: 1, cd: 1, jam: 1 });
      const vw = viewFromRoster(m.ships.map(s => ({ id: s.id, name: s.name, team: s.team, lo: { s: s.s, w: s.w } }))); applySnap(vw, JSON.parse(JSON.stringify(encodeSnap(m, 1, []))));
      const hp = vw.proj.find(p => p.k === "harp"), dp = vw.proj.find(p => p.k === "drone"), vb = vw.ships[1];
      ok(hp && hp.att > 0 && Math.abs(hp.tx - a.x) < 2 && vb.burn && vb.mark && vb.smk && vb.tow && dp && dp.jam, "상태 압축: 작살 줄(박힘·쏜 배)·불·소나 표시·연막·끌림·드론 길 잃음", `작살 ${hp ? hp.att : "-"} · 비트 ${[vb.burn, vb.mark, vb.smk, vb.tow].join("")}`); }
    // 14) 봇: 계열 계획이 새 무기를 고르고, 특수 계획은 팀에 없는 특수 4종 중 하나
    { const seen = new Set(); for (let s = 0; s < 400; s++) { const R = mulberry32(60 + s), m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }), sh = m.ships[0]; sh.plan = ["short", "mid", "long"][s % 3]; const L = botPlan(m, sh, { R }); seen.add(L[0]); }
      const miss = SUB_KEYS.filter(k => !SUBW[k].magic && !seen.has(k));
      ok(!miss.length && MAGIC_KEYS.length === 6, "봇 사는 순서: 근·중·장 계획이 새 무기까지 고르게 · 특수 6종", miss.length ? "안 고른 " + miss.join(",") : `${seen.size}종`); }
  }
  if (want("G")) { // v0.8 지시 #103-1: 목록(SUBW·MODS·LEG·배)을 돌며 자동 검사 — 새 무기·모듈·배를 넣으면 손으로 항목을 더하지 않아도 여기에 저절로 들어간다
    const mkG = (a, b, kitA, kitB) => newMatch(41, [{ id: "a", team: 0, lo: a, bot: true, kit: kitA }, { id: "b", team: 1, lo: b, bot: true, kit: kitB }]);
    const holdG = m => { m.ships.forEach(o => { o.cd = 99; }); m.forts.forEach(f => { f.cd = 99; }); m.crateT = 99; };
    const atDock = (m, sh) => { const d = dockOf(sh.team); sh.x = d.x; sh.y = d.y - 60; };
    const botGets = (m, sh, it) => { const mem = { R: mulberry32(5), plan: [it], pi: 0, leg: null }; m.t = Math.max(m.t, ECON.magicAt + 1); sh.gold = 3000; atDock(m, sh); const a = botBuy(m, sh, mem); return !!a && a.it === it; };
    // 1) 보조 무기 전부: 값·분류·상성 표 · 부두에서 사기 · 봇이 살 수 있음 · 사거리 안 적에게 8초 동안 실제로 쏘고(피해 무기는 피해까지) 오류 없음
    const wBad = [];
    for (const k of SUB_KEYS) { const W = SUBW[k]; let why = "";
      try {
        if (!(W.cost > 0) || !["short", "mid", "long", "magic"].includes(W.cls) || (!W.sup && !(MULT[k] && SHIP_KEYS.every(s => MULT[k][s] > 0)))) why = "표";
        const m = mkG({ s: "cr", w: "gun" }, { s: "bb", w: "gun" }), a = m.ships[0], b = m.ships[1];
        if (!why) { m.t = ECON.magicAt + 1; a.gold = 2000; atDock(m, a); if (shopDo(m, a, { k: "buy", it: k }) !== "" || a.sec !== k) why = "사기"; }
        if (!why && !botGets(mkG({ s: "dd", w: "gun" }, { s: "cr", w: "gun" }), mkG({ s: "dd", w: "gun" }, { s: "cr", w: "gun" }).ships[0], k)) { const m2 = mkG({ s: "dd", w: "gun" }, { s: "cr", w: "gun" }); if (!botGets(m2, m2.ships[0], k)) why = "봇"; }
        if (!why) { holdG(m); const d = W.min ? (W.min + Math.min(W.rng, W.rngMax || W.rng)) / 2 : Math.min(W.rng, W.rngMax || W.rng) * .55; a.x = 800; a.y = 1900; a.a = -Math.PI / 2; b.x = 800; b.y = 1900 - d; b.inv = 0; a.inv = 0; a.hp = a.max * .5; a.cd2 = 0;
          let fired = 0, hp0 = b.hp + 0; for (let i = 0; i < 8 / DT; i++) { step(m, [{}, {}], (e, dd) => { if (e === "fire" && dd.w === k && dd.i === 0) fired++; }); holdG(m); b.x = 800; b.y = 1900 - d; b.vx = b.vy = 0; a.x = 800; a.y = 1900; a.vx = a.vy = 0; if (b.dead) break; }
          if (!fired) why = "안 쏨"; else if (!W.sup && (W.dmg || W.d1 || W.d) && !(b.hp < hp0 || b.dead)) why = "피해 0"; } }
      catch (e) { why = "오류 " + (e && e.message || e); }
      if (why) wBad.push(k + ":" + why); }
    ok(!wBad.length, `보조 무기 ${SUB_KEYS.length}종 전부(목록 순회): 값·분류·상성 · 사기 · 봇 구매 · 8초 안에 실제로 쏨(피해 무기는 피해) · 오류 없음`, wBad.length ? wBad.join(", ") : SUB_KEYS.length + "종");
    // 2) 모듈 전부: 값 · 사기·같은 것 금지 · 봇 구매 · 상태 압축에 실림 · 같은 시드 판에서 '끼우면 결과가 달라짐'(효과가 실제로 있음) · 오류 없음
    const mBad = [];
    for (const k of MOD_KEYS) { let why = "";
      try {
        const m = mkG({ s: "cr", w: "gun" }, { s: "bb", w: "gun" }), a = m.ships[0]; a.gold = 2000; atDock(m, a);
        if (!(MODS[k].cost > 0)) why = "값"; else if (shopDo(m, a, { k: "buy", it: k }) !== "" || !hasMod(a, k) || shopDo(m, a, { k: "buy", it: k }) !== "dup") why = "사기";
        if (!why) { const m2 = mkG({ s: "dd", w: "gun" }, { s: "cr", w: "gun" }); if (!botGets(m2, m2.ships[0], k)) why = "봇"; }
        if (!why) { const vw = viewFromRoster(m.ships.map(s => ({ id: s.id, name: s.name, team: s.team, lo: { s: s.s, w: s.w } }))); applySnap(vw, JSON.parse(JSON.stringify(encodeSnap(m, 1, [])))); if (!vw.ships[0].mods.includes(k)) why = "압축"; }
        if (!why) { const sig = withMod => {   // 6척이 서로 다른 배·보조 무기(불·작살·전자파·연막·레일건·기관포, 잠수함 2척)를 들고 90초 — 모듈마다 효과가 날 상황이 생긴다
            const L0 = [["ss", "gun", "flame"], ["cr", "torp", "smoke"], ["bb", "msl", "snipe"], ["dd", "mine", "harp"], ["ss", "gun", "fish"], ["cr", "gun", "mg"]];
            const ro = L0.map(([s, w, sec], j) => ({ id: "g" + j, team: j < 3 ? 0 : 1, lo: { s, w }, bot: true, q: .8, plan: ["hull", "dolphin", "hull"], kit: withMod ? { sec, mods: [k], hull: 2 } : { sec, hull: 2 } }));
            const mm = newMatch(62, ro), mem = mm.ships.map(() => ({})); for (let i = 0; i < 90 / DT && !mm.over; i++) step(mm, mm.ships.map((s, j) => botInput(mm, s, mem[j])));
            return mm.ships.map(s => [Math.round(s.x), Math.round(s.y), Math.round(s.hp), s.kills, s.deaths, Math.round(s.dmg)].join()).join("|") + mm.score.join(); };
          if (sig(true) === sig(false)) why = "효과 없음"; } }
      catch (e) { why = "오류 " + (e && e.message || e); }
      if (why) mBad.push(k + ":" + why); }
    ok(!mBad.length, `모듈 ${MOD_KEYS.length}종 전부(목록 순회): 값 · 사기·중복 금지 · 봇 구매 · 상태 압축 · 끼우면 같은 시드 판 결과가 달라짐(효과 있음) · 오류 없음`, mBad.length ? mBad.join(", ") : MOD_KEYS.length + "종");
    // 3) 전설 배 전부: 부두에서 사기(능력치·스킬 바뀜) · 앞에 적이 있으면 스킬이 실제로 나감 · 그 뒤 4초 판이 오류 없이 돎
    const lBad = [];
    for (const k of LEG_KEYS) { let why = "";
      try { const m = mkG({ s: "cr", w: "gun" }, { s: "cr", w: "gun" }), a = m.ships[0], b = m.ships[1]; a.gold = 3000; atDock(m, a);
        if (shopDo(m, a, { k: "buy", it: k }) !== "" || a.L !== k || a.max !== LEG[k].hp || skOf(a) !== LEG[k].sk) why = "사기";
        if (!why) { holdG(m); a.x = 800; a.y = 1700; a.a = -Math.PI / 2; b.x = 800; b.y = 1560; b.inv = 0; a.scd = 0; let ev = 0;
          const used = useSkill(m, a, () => { ev++; }); if (!used) why = "스킬 안 나감"; for (let i = 0; i < 4 / DT; i++) { step(m, [{}, {}]); holdG(m); } } }
      catch (e) { why = "오류 " + (e && e.message || e); }
      if (why) lBad.push(k + ":" + why); }
    ok(!lBad.length, `전설 배 ${LEG_KEYS.length}척 전부(목록 순회): 사기 · 스킬 실제로 나감 · 4초 판 오류 없음`, lBad.length ? lBad.join(", ") : LEG_KEYS.length + "척");
    // 4) 배 클래스(#104-2): 기본·변형·전설 배마다 역할 태그·색·고유 능력(스킬)이 있다
    const allShips = SHIP_KEYS.concat(VAR_KEYS.map(s => s + "2"), LEG_KEYS), noCls = allShips.filter(k => { const C = CLASS[SHIP_CLASS[k]]; const sk = LEG[k] ? LEG[k].skn : k.endsWith("2") ? VARS[k[0] + k[1]].sk : SHIPS[k].skn; return !C || !C.n || !/^#[0-9a-f]{6}$/i.test(C.c) || !sk; });
    const used = new Set(allShips.map(k => SHIP_CLASS[k]));
    ok(!noCls.length && used.size >= 5, `배 클래스: ${allShips.length}척 모두 역할 태그·색·고유 능력 · 역할 ${used.size}종`, noCls.length ? "빠짐 " + noCls.join(",") : [...used].map(c => CLASS[c].n).join("·"));
  }
  if (want("M")) { // v0.8 새 모듈 6종: 이름이 약속한 것 → 실제 동작
    const mk = (a, b, kitA, kitB) => newMatch(51, [{ id: "a", team: 0, lo: a, bot: true, kit: kitA }, { id: "b", team: 1, lo: b, bot: true, kit: kitB }]);
    const hold = m => { m.ships.forEach(o => { o.cd = 99; }); m.forts.forEach(f => { f.cd = 99; }); m.crateT = 99; };
    // 보호막 부스터: 35% 아래로 떨어지는 순간 3초 보호막(−45%) · 22초에 한 번
    { const m = mk({ s: "cr", w: "gun" }, { s: "bb", w: "gun" }, null, { mods: ["sboost"] }), a = m.ships[0], b = m.ships[1]; b.inv = 0; b.hp = b.max * .4; let ev = 0; const on = k => { if (k === "mod") ev++; };
      damage(m, a, b, 20, "torp", on); const on1 = b.shb === MODS.sboost.t; const h = b.hp; const d2 = damage(m, a, b, 10, "torp", on); const plain = Math.round(10 * MULT.torp.bb * 10) / 10;
      b.shb = 0; b.hp = b.max * .2; damage(m, a, b, 2, "torp", on); const again = b.shb > 0;
      ok(on1 && ev === 1 && Math.abs(d2 - Math.round(plain * (1 - MODS.sboost.cut) * 10) / 10) < .11 && !again, `Shield Booster: 체력 ${MODS.sboost.at * 100}% 아래로 떨어지면 ${MODS.sboost.t}초 보호막(−${MODS.sboost.cut * 100}%) · ${MODS.sboost.every}초에 한 번`, `켜짐 ${on1} · ${plain} → ${d2} · 다시 ${again}`); }
    // 에너지 충전팩: 적을 맞히면 스킬 대기 −0.3초, 0.5초에 한 번
    { const m = mk({ s: "cr", w: "gun" }, { s: "bb", w: "gun" }, { mods: ["cap"] }), a = m.ships[0], b = m.ships[1]; b.inv = 0; a.scd = 5; damage(m, a, b, 3, "gun"); const s1 = a.scd; damage(m, a, b, 3, "gun"); const s2 = a.scd;
      const m2 = mk({ s: "cr", w: "gun" }, { s: "bb", w: "gun" }), a2 = m2.ships[0]; m2.ships[1].inv = 0; a2.scd = 5; damage(m2, a2, m2.ships[1], 3, "gun");
      ok(Math.abs(s1 - (5 - MODS.cap.cut)) < 1e-6 && s2 === s1 && a2.scd === 5, `Capacitor Pack: 적을 맞히면 스킬 대기 −${MODS.cap.cut}초(${MODS.cap.gap}초에 한 번) · 없으면 그대로`, `5 → ${s1.toFixed(2)} → ${s2.toFixed(2)}`); }
    // 소나 부표: 숨은 잠수함 260 · 연막 120 까지 꿰뚫어 봄
    { const m = mk({ s: "cr", w: "gun" }, { s: "ss", w: "gun" }, { mods: ["buoy"] }, null, null), a = m.ships[0], b = m.ships[1], plainS = { x: 0, y: 0, mods: [] };
      a.x = 400; a.y = 1000; b.x = 400; b.y = 1000 - 220; b.seen = 0; plainS.x = 400; plainS.y = 1000; const sub = hidden(b, plainS) && !hidden(b, a);
      b.y = 1000 - 300; const far = hidden(b, a); b.y = 1000 - 100; b.smk = 2; const smoke = hidden(b, plainS) && !hidden(b, a);
      ok(sub && far && smoke, `Sonar Buoy: 숨은 잠수함 ${MODS.buoy.far}까지(기본 ${SUB.far}) · 연막 속 ${MODS.buoy.smoke}까지(기본 ${SMOKE_NEAR}) 조준`, `잠수함 ${sub} · 그 너머 숨음 ${far} · 연막 ${smoke}`); }
    // 화재 진압: 불·감속·끌림 지속 ×0.35
    { const m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "flame" }, { mods: ["foam"] }), a = m.ships[0], b = m.ships[1]; hold(m); a.x = 800; a.y = 1900; a.a = -Math.PI / 2; b.x = 800; b.y = 1820; b.inv = 0; a.cd2 = 0; m.t = 70;
      for (let i = 0; i < 8; i++) { step(m, [{}, {}]); hold(m); b.x = 800; b.y = 1820; }
      const burnK = b.burn > 0 && b.burn <= SUBW.flame.burn * MODS.foam.k + .01;
      const m2 = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "harp" }, { mods: ["foam"] }), a2 = m2.ships[0], b2 = m2.ships[1]; hold(m2); a2.x = 800; a2.y = 1900; b2.x = 800; b2.y = 1780; b2.inv = 0; a2.cd2 = 0; let towMax = 0;
      for (let i = 0; i < 40; i++) { step(m2, [{}, {}]); hold(m2); towMax = Math.max(towMax, b2.tow); }
      ok(burnK && towMax > 0 && towMax <= SUBW.harp.tow * MODS.foam.k + .01, `Fire Suppression: 불붙음·작살 끌림(전자파 감속도) 지속 ×${MODS.foam.k}`, `불 ${b.burn.toFixed(2)}초 · 끌림 ${towMax.toFixed(2)}초`); }
    // 추진기 과급: 맞으면 1.5초 동안 +35% · 6초에 한 번
    { const run = mods => { const m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, null, { mods }), a = m.ships[0], b = m.ships[1]; hold(m); b.x = 800; b.y = 1600; b.inv = 0; b.boost = 0; damage(m, a, b, 2, "gun"); const ob = b.ob; const y0 = b.y;
        for (let i = 0; i < 1 / DT; i++) { step(m, [{}, { mx: 0, my: -1 }]); hold(m); b.boost = 0; } damage(m, a, b, 2, "gun"); return { d: y0 - b.y, ob, again: b.ob > 0 && b.ob < MODS.afterb.t }; };
      const w = run(["afterb"]), n = run([]);
      ok(w.ob === MODS.afterb.t && w.d > n.d * 1.2 && w.again, `Thruster Overcharge: 맞으면 ${MODS.afterb.t}초 동안 속도 +${Math.round((MODS.afterb.k - 1) * 100)}% · ${MODS.afterb.every}초에 한 번`, `1초 이동 ${n.d.toFixed(0)} → ${w.d.toFixed(0)}`); }
    // 탄약 확장: 보조 무기 대기 ×0.82 · 레일건 충전도 빠르게
    { const m = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "mg", mods: ["mag"] }), a = m.ships[0], b = m.ships[1]; hold(m); a.x = 800; a.y = 1900; b.x = 800; b.y = 1780; b.inv = 0; a.cd2 = 0; step(m, [{}, {}]); const cd = a.cd2;
      const railT = mods => { const mm = mk({ s: "cr", w: "gun" }, { s: "dd", w: "gun" }, { sec: "snipe", mods }), x = mm.ships[0], y = mm.ships[1]; hold(mm); let t = -1; for (let i = 0; i < 6 / DT && t < 0; i++) { x.x = 800; x.y = 1900; y.x = 800; y.y = 1700; y.inv = 1; step(mm, [{}, {}], (k, d) => { if (k === "fire" && d.w === "snipe") t = mm.t; }); hold(mm); } return t; };
      const t0 = railT([]), t1 = railT(["mag"]);
      ok(Math.abs(cd - SUBW.mg.rof * MODS.mag.k) < .02 && t1 > 0 && t1 < t0 - .4, `Extended Magazine: 보조 무기 대기 ×${MODS.mag.k} · 레일건 충전 빠르게`, `기관포 대기 ${SUBW.mg.rof} → ${cd.toFixed(3)} · 레일건 첫 발 ${t0.toFixed(2)} → ${t1.toFixed(2)}초`); }
    ok(MOD_KEYS.length >= 12 && MOD_KEYS.slice(0, 6).join() === "whale,bubble,dolphin,wind,barnacle,aa", `모듈 ${MOD_KEYS.length}종(6 → 12, 옛 모듈 순서 그대로 — 상태 압축 비트)`, MOD_KEYS.join(","));
  }
  if (want("L")) { // 밸런스: 조합 리그
    const L = league(6);
    const rs = L.rate.map((r, i) => ({ r, c: COMBOS[i] })).sort((a, b) => b.r - a.r);
    const nm = c => SHIPS[c.s].n + "+" + WEAPONS[c.w].n;
    // v0.4 줄다리기 뒤 '같은 조합 3척' 리그는 목표(60/40)에 못 미쳐 기록만 남긴다(통과 기준은 실제 판에 가까운 섞인 팀 리그) — brief 구현 메모 v0.4 '열린 결정'
    out.push(`[기록] 리그(같은 조합 3척 팀 · 전 쌍 1440판): 최강 ${nm(rs[0].c)} ${(rs[0].r * 100).toFixed(0)}% · 최약 ${nm(rs[rs.length - 1].c)} ${(rs[rs.length - 1].r * 100).toFixed(0)}% (목표 60% 미만·40% 초과 — 미달)`);
    ok(rs[rs.length - 1].r > .15 && rs[0].r < .8, "리그(같은 조합 3척): 버릴 조합(15% 이하)·필승 조합(80% 이상) 없음", `${nm(rs[0].c)} ${(rs[0].r * 100).toFixed(0)}% ~ ${nm(rs[rs.length - 1].c)} ${(rs[rs.length - 1].r * 100).toFixed(0)}%`);
    const noCounter = COMBOS.filter((c, a) => !L.h2h[a].some(x => x !== null && x <= .45));
    ok(noCounter.length === 0, "모든 조합에 천적(맞대결 55%+로 이기는 조합) 있음", noCounter.length ? noCounter.map(nm).join(",") : "16/16");
    out.push("    조합 승률: " + rs.map(x => `${nm(x.c)} ${(x.r * 100).toFixed(0)}`).join(" · "));
    const X = mixedLeague(1000);
    const mx = Math.max(...X.rate), mn = Math.min(...X.rate);
    ok(mx < .63 && mn > .37, "섞인 팀 1000판: 조합별 승률 최고 60%·최저 40% 근처(±3%p)", `최고 ${(mx * 100).toFixed(0)}% · 최저 ${(mn * 100).toFixed(0)}%`);
    const sd = X.side[0] / Math.max(1, X.side[0] + X.side[1]); ok(sd > .4 && sd < .6, "아래·위 편 유불리 없음", `아래 편 승 ${(sd * 100).toFixed(0)}%`);
    { const md = Object.entries(X.mod).filter(([, v]) => v.n >= 40), top = md.slice().sort((a, b) => b[1].win - a[1].win)[0], most = md.slice().sort((a, b) => b[1].buy - a[1].buy)[0];   // v0.8 #104-1 모듈 독식 금지
      out.push("    모듈(판 끝에 든 배 기준) 구매율/승률: " + MOD_KEYS.map(k => `${k} ${(X.mod[k].buy * 100).toFixed(0)}%/${(X.mod[k].win * 100).toFixed(0)}`).join(" · "));
      ok(md.length === MOD_KEYS.length && top[1].win < .6 && most[1].buy < .4, "섞인 팀 1000판: 모듈 하나가 독식하지 않음(모듈마다 표본 40+ · 승률 60% 미만 · 구매율 40% 미만)", `최고 승률 ${top[0]} ${(top[1].win * 100).toFixed(0)}% · 최고 구매율 ${most[0]} ${(most[1].buy * 100).toFixed(0)}%`); }
  }
  if (want("C")) { // 꼼수
    const nm = c => SHIPS[c.s].n + "+" + WEAPONS[c.w].n;
    // 가만히 있기(입력 0) 봇 3척은 보통 봇 팀에 진다
    let idleWin = 0; for (let s = 0; s < 40; s++) { const ro = botRosterFill([], mulberry32(900 + s)); const m = newMatch(900 + s, ro), mems = m.ships.map(() => ({})); while (!m.over) step(m, m.ships.map((sh, i) => sh.team === 0 ? { mx: 0, my: 0 } : botInput(m, sh, mems[i]))); if (m.win === 0) idleWin++; }
    ok(idleWin <= 12, "꼼수: 제자리 자동 사격만(이동·스킬 없음) 팀은 30% 이하로 이김", `40판 중 ${idleWin}승`);
    // 스킬 연타(재사용 대기 무시 시도)
    const m = newMatch(1, ro2({ s: "bb", w: "gun" }, { s: "cr", w: "gun" })); let used = 0; for (let i = 0; i < 300; i++) { const b = m.ships[0].scd; step(m, [{ mx: 0, my: 0, sk: true }, {}]); if (m.ships[0].scd > b) used++; }
    ok(used <= Math.ceil(300 * DT / SHIPS.bb.cd) + 1, "꼼수: 스킬 연타 = 재사용 대기대로만", `10초에 ${used}번`);
    // 같은 조합 쌓기: 한 조합 3척이 섞인 봇 팀 상대로
    let best = 0, bc = null;
    for (const c of COMBOS) { let w = 0; for (let s = 0; s < 12; s++) { const ro = [0, 1, 2].map(k => ({ id: "x" + k, team: s % 2, lo: c, bot: true, q: .8 })); botRosterFill(ro, mulberry32(40 + s), .8); const m = simMatch(1200 + s, ro); w += m.win === s % 2 ? 1 : m.win === -1 ? .5 : 0; } if (w / 12 > best) { best = w / 12; bc = c; } }
    ok(best <= .84, "꼼수: 한 조합 3척 몰기가 무작위 팀을 늘 이기진 않음", `최고 ${nm(bc)} ${(best * 100).toFixed(0)}%`);
  }
  if (want("N")) try { // 온라인 규약 (가짜 통신망)
    let now = 0; const clock = () => now, hub = memHub(clock, .06), evs = { a: [], b: [], c: [] };
    const mk = (id, lo) => makeOnline(hub, { id, name: id, lo, clock, prefix: "t", R: mulberry32(id.charCodeAt(0)), on: (k, d) => evs[id].push([k, d]) });
    const A = mk("a", { s: "bb", w: "torp" }), B = mk("b", { s: "dd", w: "msl" }), C = mk("c", { s: "ss", w: "mine" });
    const run = (sec, f) => { for (let i = 0; i < sec / DT; i++) { now += DT; hub.pump(); [A, B, C].forEach(o => o.tick(DT)); if (f) f(); } };
    A.selectServer(1); B.selectServer(1); C.selectServer(2); run(.3);
    ok(A.counts[1] === 2 && A.counts[2] === 1, "서버: 서버별 접속 인원", `서버1 ${A.counts[1]} · 서버2 ${A.counts[2]}`);
    const code = A.openParty(); B.selectServer(1); B.openParty(code); run(.3);
    const pe = evs.b.filter(e => e[0] === "party").pop();
    ok(validCode(code) && pe && pe[1].members.length === 2 && pe[1].members.some(x => x.lo.s === "bb"), "파티: 코드로 참가 · 서로 배·무기 보임", `${code} · ${pe ? pe[1].hint.t : "-"}`);
    ok(A.isLeader() && !B.isLeader() && !B.joinQueue(), "파티: 방장만 매칭 시작");
    A.joinQueue(); run(.4); C.selectServer(1); C.joinQueue(); run(.3);
    const qe = evs.a.filter(e => e[0] === "queue" && e[1]).pop();
    ok(qe && qe[1].n === 3, "빠른 매칭: 파티째 대기열(사람 3)", qe ? `${qe[1].n}명` : "-");
    run(NET.FILL_WAIT + NET.HELLO_WAIT + 1, () => { if (A.match && A.match.host) A.hostStep({ mx: .5, my: -.3 }); if (B.match && B.match.phase === "play") B.clientInput({ mx: -1, my: 0 }); });
    const ma = A.match, mb = B.match, mc = C.match;
    ok(ma && mb && mc && ma.mid === mb.mid && mb.mid === mc.mid && ma.host && !mb.host, "매칭: 같은 판 · 먼저 선 파티 방장이 방장", ma ? ma.mid : "-");
    const ro = ma && ma.roster;
    ok(ro && ro.length === 6 && ro.filter(p => !p.bot).length === 3 && ro.find(p => p.id === "a").team === ro.find(p => p.id === "b").team && ro.find(p => p.id === "c").team !== ro.find(p => p.id === "a").team, "팀: 파티는 같은 팀 · 빈자리는 봇", ro ? ro.map(p => (p.bot ? "AI" : p.id) + p.team).join(" ") : "-");
    // 동기화: 참가자 화면이 방장 판과 가까운지 · 참가자 입력이 방장 판에서 배를 움직이는지
    let maxErr = 0, bx0 = null;
    const ib = ro ? ro.findIndex(p => p.id === "b") : -1;
    run(3, () => { A.hostStep({ mx: 0, my: 0 }); B.clientInput({ mx: 1, my: 0 }); C.clientInput({ mx: 0, my: 0 }); if (bx0 === null && ma.m) bx0 = ma.m.ships[ib].x; });
    const out = viewFromRoster(ro); B.clientView(out);
    for (let i = 0; i < 6; i++) { const s = ma.m.ships[i], v = out.ships[i]; if (!s.dead && !v.dead) maxErr = Math.max(maxErr, hyp(s.x - v.x, s.y - v.y)); }
    ok(maxErr < 40, "동기화: 참가자 화면 ≈ 방장 판 (지연 60ms·보간 100ms)", `최대 차 ${maxErr.toFixed(1)}px`);
    ok(ma.m.ships[ib].x > bx0 + 30 || ma.m.ships[ib].dead, "입력: 참가자 조작이 방장 판에 반영", `${bx0 && bx0.toFixed(0)} → ${ma.m.ships[ib].x.toFixed(0)}`);
    // 사기(방장 권위): 참가자는 '사고 싶다'만 보내고 방장이 크레딧·자리·칸을 확인해 반영. 가짜·모자란 요청은 거절
    { const sb = ma.m.ships[ib], hs = () => { A.hostStep({ mx: 0, my: 0 }); B.clientInput({ mx: 0, my: 0 }); C.clientInput({ mx: 0, my: 0 }); };
      sb.dead = 3; sb.gold = 200; sb.sec = null; B.clientShop({ k: "buy", it: "mg" }); run(.3, hs);
      const okBuy = sb.sec === "mg" && Math.abs(sb.gold - (200 + ma.m.t * 0 - SUBW.mg.cost)) < 5;
      const g1 = sb.gold; B.clientShop({ k: "buy", it: "arc" }); B.clientShop({ k: "buy", it: "nope" }); const ia = ro.findIndex(p => p.id === "a"), sa = ma.m.ships[ia]; sa.dead = 3; sa.gold = 999; sa.mods = []; applyStats(sa);
      C.match.ch.send("buy", { id: "zzzz", k: "buy", it: "whale" }); C.match.ch.send("buy", { id: "a", k: "buy", it: "whale" }); run(.3, hs);
      const okRej = sb.sec === "mg" && Math.abs(sb.gold - g1) < 3 && !hasMod(sa, "whale") && sa.gold >= 999; sa.dead = 0;
      run(.4, hs); const vb = viewFromRoster(ro); B.clientView(vb);
      ok(okBuy && okRej && vb.ships[ib].sec === "mg", "사기(온라인): 참가자 요청 → 방장이 확인해 반영 · 크레딧 모자람·없는 품목·남의 배 요청 거절 · 참가자 화면에 보임", `크레딧 ${Math.floor(sb.gold)} · 칸 ${sb.sec}`);
      sb.dead = 0; }
    // 끊김: C 입력이 끊기면 4초 뒤 봇이 맡음
    hub.drop.add("c"); run(NET.PEER_TIMEOUT + .5, () => { A.hostStep({ mx: 0, my: 0 }); B.clientInput({ mx: 0, my: 0 }); });
    const ic = ro.findIndex(p => p.id === "c");
    ok(ro[ic].away === 1 && ma.m.ships[ic].bot, "끊김: 4초 입력 없음 → 봇이 대신 조종");
    // 끝: 결과 확인(참가자가 같은 결과 해시를 돌려줌)
    ma.m.t = MATCH_T - .01; ma.m.score = [3, 1];
    run(.6, () => A.hostStep({ mx: 0, my: 0 }));
    const be = evs.b.find(e => e[0] === "end");
    ok(be && be[1].h === resultHash(ma.mid, ma.m) && ma.confirms.b === be[1].h, "결과 확인: 방장·참가자 해시 일치 → 기록 가능", be ? be[1].h : "-");
    // 방장 끊김 감지
    hub.drop.add("a"); const mb2 = B.match; run(NET.HOST_TIMEOUT + .5);
    ok(evs.b.some(e => e[0] === "hostLost") || (mb2 && mb2.phase === "end"), "방장 끊김 → 참가자에게 알림(또는 이미 끝난 판)");
    // 혼자 빠른 매칭: 10초 뒤 봇으로 채워 시작
    now = 0; const hub2 = memHub(clock, .05), e2 = [];
    const S = makeOnline(hub2, { id: "s", name: "s", clock, prefix: "t", R: mulberry32(9), on: (k, d) => e2.push(k) });
    S.selectServer(2); S.joinQueue();
    for (let i = 0; i < (NET.FILL_WAIT + NET.HELLO_WAIT + 1) / DT; i++) { now += DT; hub2.pump(); S.tick(DT); }
    ok(S.match && S.match.phase === "play" && S.match.roster.filter(p => p.bot).length === 5, "혼자 매칭: 대기 뒤 봇 5척으로 바로 시작", `${(NET.FILL_WAIT)}초`);
    const pl = planMatch([{ pid: "x", n: 2, t: 0 }, { pid: "y", n: 3, t: 1 }, { pid: "z", n: 1, t: 2 }], 3);
    ok(pl && pl.A.join() === "x,z" && pl.B.join() === "y", "짝짓기: 2+1 대 3 (다 차면 바로)");
    ok(planMatch([{ pid: "x", n: 1, t: 0 }], 5) === null && !!planMatch([{ pid: "x", n: 1, t: 0 }], NET.FILL_WAIT), "짝짓기: 덜 차면 대기 → 시간 지나면 시작");
  } catch (e) { ok(false, "온라인 규약 검사 중 오류", String(e && e.message || e)); }
  if (want("R")) try { // 판 결과 기록(가짜 Net·가짜 DB): 어떤 응답이 와도 판은 끝나고 다음 판으로 간다
    const M0 = { mid: "TESTm1", end: { win: 1, h: "7" }, roster: [{ id: "u1aaaa", team: 0 }, { id: "u2bbbb", team: 1 }, { id: "bot1", team: 1, bot: true }] };
    const r0 = rankArgs(M0, "u1aaaa", 2, "아주아주긴이름을가진선장님입니다"), r1 = rankArgs(M0, "u2bbbb", 2, "b");
    ok(r0 && r0.p_outcome === 0 && r1.p_outcome === 1 && r0.p_humans === 2 && r0.p_h === "0007" && r0.p_name.length <= 16 && r0.p_server === 2 && rankArgs(M0, "zz", 1, "x") === null, "기록 인자: 승패·사람 수·해시 4자 이상·이름 16자", JSON.stringify(r0));
    // 가짜 DB: online.sql 과 같은 규칙(같은 해시 2명 → confirmed, 이미 확인 → already, 사람 1명 → unranked)
    const fakeDb = (clock, lat) => { const subs = {}, done = {}, q = []; const D = { calls: 0, q };
      D.rpc = (name, b, cb) => { D.calls++; q.push({ at: clock() + lat, fn: () => {
        if (done[b.p_mid]) return cb(null, "already");
        const L = subs[b.p_mid] || (subs[b.p_mid] = {}); if (!L[b.p_player]) L[b.p_player] = b.p_h;
        if (b.p_humans < 2) return cb(null, "unranked");
        if (Object.values(L).filter(h => h === b.p_h).length < 2) return cb(null, "pending");
        done[b.p_mid] = 1; cb(null, "confirmed"); } }); };
      D.pump = () => { const n = clock(); for (let i = 0; i < q.length; i++) if (q[i].at <= n) q.splice(i--, 1)[0].fn(); }; return D; };
    // 사람 2명 판 하나를 끝까지: 파티(A 방장 + B) → 매칭 → 판 끝
    const duel = (rpcA, rpcB, extra) => {
      let now = 0; const clock = () => now, hub = memHub(clock, .05), ev = { a: [], b: [] };
      const mk = (id, rpc) => makeOnline(hub, { id, name: id, lo: { s: "cr", w: "gun" }, clock, prefix: "r", midTag: "TEST", R: mulberry32(id.length * 7), rpc: rpc && rpc(clock), on: (k, d) => ev[id[0]].push([k, d]) });
      const A = mk("aaaa", rpcA), B = mk("bbbb", rpcB);
      const run = (sec, f) => { for (let i = 0; i < sec / DT; i++) { now += DT; hub.pump(); if (extra) extra.forEach(x => x.pump && x.pump()); [A, B].forEach(o => o.tick(DT)); if (A.match && A.match.host && A.match.phase === "play") A.hostStep({ mx: 0, my: 0 }); if (f) f(); } };
      A.selectServer(2); B.selectServer(2); const code = A.openParty(); B.openParty(code); run(.4); A.joinQueue();
      run(NET.FILL_WAIT + NET.HELLO_WAIT + 1);
      if (A.match && A.match.m) { A.match.m.t = MATCH_T - .01; A.match.m.score = [2, 1]; }
      run(.5);
      return { A, B, ev, run, mid: A.match && A.match.mid };
    };
    const last = (L, k) => { const e = L.filter(x => x[0] === k).pop(); return e ? e[1] : null; };
    let db, D = duel(c => (db = fakeDb(c, .2), db.rpc), () => (...x) => db.rpc(...x), []);
    D.run(.1, () => db.pump()); D.run(RANK.RETRY[0] + 1, () => db.pump());
    const ra = last(D.ev.a, "rank"), rb = last(D.ev.b, "rank");
    ok(D.mid && D.mid.startsWith("TEST") && ra && rb && ra.st === "confirmed" && rb.st === "confirmed" && ra.mid === D.mid, "기록: 두 사람 같은 해시 → 양쪽 다 '확인됨'(먼저 낸 쪽은 다시 물어 확인)", `방장 ${ra && ra.st}(${ra && ra.tries}회) · 참가자 ${rb && rb.st}`);
    const bad = [["4xx 오류", () => (n, b, cb) => cb(400)], ["즉시 예외", () => () => { throw new Error("net"); }], ["이상한 답", () => (n, b, cb) => cb(null, { code: "23514" })], ["무응답", () => () => {}]];
    for (const [nm, mkRpc] of bad) {
      const E = duel(mkRpc, mkRpc); E.run(RANK.TIMEOUT + .5);
      const ea = last(E.ev.a, "rank"), eb = last(E.ev.b, "rank");
      const ended = E.ev.a.some(x => x[0] === "end") && E.ev.b.some(x => x[0] === "end");
      E.A.leaveMatch(); E.B.leaveMatch(); E.A.joinQueue(); E.run(NET.FILL_WAIT + NET.HELLO_WAIT + 1);
      ok(ended && ea && eb && ea.st === "error" && eb.st === "error" && E.A.match && E.A.match.phase === "play" && E.B.match && E.B.match.mid === E.A.match.mid, `기록 실패(${nm}) → '실패' 표시 · 판 끝·다음 판 정상`, `${ea && ea.st}/${eb && eb.st}`);
    }
    // 끝까지 혼자 낸 경우: 다시 물어도 pending → '확인 없음'
    const P = duel(() => (n, b, cb) => cb(null, "pending"), null); P.run(RANK.RETRY.reduce((x, y) => x + y, 0) + 1);
    const pa = last(P.ev.a, "rank");
    ok(pa && pa.st === "lonely" && pa.tries === RANK.RETRY.length + 1, "기록: 확인해 줄 사람이 끝까지 없으면 '확인 없음'으로 멈춤", pa ? `${pa.st} · ${pa.tries}회` : "-");
    // 사람 1명 판(나머지 AI)은 보내지 않음
    let now = 0, calls = 0; const clock = () => now, hub = memHub(clock, .05), es = [];
    const S = makeOnline(hub, { id: "solo1", name: "s", clock, prefix: "r1", R: mulberry32(5), rpc: (n, b, cb) => { calls++; cb(null, "unranked"); }, on: (k, d) => es.push([k, d]) });
    S.selectServer(1); S.joinQueue(); for (let i = 0; i < (NET.FILL_WAIT + NET.HELLO_WAIT + 1) / DT; i++) { now += DT; hub.pump(); S.tick(DT); }
    if (S.match && S.match.m) { S.match.m.t = MATCH_T - .01; S.match.m.score = [1, 0]; } for (let i = 0; i < 10; i++) { now += DT; hub.pump(); S.tick(DT); S.hostStep({ mx: 0, my: 0 }); }
    const su = last(es, "rank");
    ok(su && su.st === "unranked" && calls === 0, "기록: 사람 1명 판은 보내지 않고 '랭크 제외'", su ? su.st : "-");
  } catch (e) { ok(false, "결과 기록 검사 중 오류", String(e && e.message || e)); }
  return { out, pass, total, res };
}
// ── logic:end ──
const $ = id => document.getElementById(id);
const cv = $("cv"), ctx = cv.getContext("2d");
const VER = "1.3.0";
const QS = new URLSearchParams(location.search);
const AUTO = QS.has("autoplay"), TEST = QS.has("selftest");

// ───────── 저장 (키 g038, 막혀도 동작) ─────────
const store = { get() { try { return JSON.parse(localStorage.getItem("g038") || "{}"); } catch (e) { return {}; } }, set(v) { try { localStorage.setItem("g038", JSON.stringify(v)); } catch (e) {} } };
let save = Object.assign({ mute: 0, matches: 0, wins: 0, best: {}, lo: { s: "cr", w: "gun" }, tips: 0, tip3: 0, lite: 0, rating: {}, server: 1, name: "", shell: 0, owned: {}, sail: {}, sg: {} }, store.get());   // v0.4 필드: 조개돈·변형 배·돛 단계·배별 판 수(옛 저장은 그대로 두고 없는 칸만 채움)
if (!save.lo || !SHIPS[save.lo.s] || !WEAPONS[save.lo.w]) save.lo = { s: "cr", w: "gun" };
if (!save.inv) save.inv = [];   // v1.5 무기 인벤토리(출전 준비 슬롯)
if (!save.name) save.name = "선장 " + (100 + Math.floor(Math.random() * 900));
const persist = () => { if (!AUTO && !TEST) store.set(save); };
// v1.0 테스트 빌드(사용자 2026-12-04): 메달(캐시) 무제한 · 변형 배 전부 열림(체험 선택 없음) · 혼자 판에서 내 크레딧 무제한(출전 준비의 ∞ 칩으로 끔). ?selftest 는 원래 규칙
const FREE = !TEST;
if (FREE) { save.owned = Object.assign({}, save.owned); SHIP_KEYS.forEach(k => { save.owned[k] = 1; }); if (save.inf == null) save.inf = 1; }
const shellOk = n => FREE || (save.shell || 0) >= n;
const shellPay = n => { if (!FREE) save.shell -= n; };

// ───────── 오락실 신호 ─────────
const emitLog = [];
function emit(ev, data = {}) { emitLog.push(ev); try { if (parent !== window) parent.postMessage({ type: "nhc-game", game: "G038", ev, data }, "*"); } catch (e) {} }
let lastInputEmit = 0;
function noteInput() { const t = Date.now(); if (mode === "play" && t - lastInputEmit > 4000) { lastInputEmit = t; emit("input"); } }

// ───────── 소리 (SFX: Web Audio 합성, 소리 파일 없음) ─────────
let ac = null, noiseBuf = null, master = null;
function audio() {
  if (ac) return ac;
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = save.mute ? 0 : .7; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * .6, ac.sampleRate); setTimeout(() => { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }, 0); } catch (e) { ac = null; }   // v0.9 첫 터치 반응: 잡음 버퍼 채우기는 터치 처리 뒤로
  return ac;
}
const vary = (k = .08) => 1 + (Math.random() - .5) * 2 * k;
function tone(f, d, type = "sine", v = .05, w = 0, f2) { if (!ac) return; try { const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(master); o.start(t); o.stop(t + d + .02); } catch (e) {} }
function noise(d, v = .08, lp = 1200, w = 0, lp2) { if (!ac) return; try { const t = ac.currentTime + w, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = "lowpass"; f.frequency.setValueAtTime(lp, t); if (lp2) f.frequency.exponentialRampToValueAtTime(lp2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + d + .02); } catch (e) {} }
const SFX = {
  gun(v) { noise(.05, .05 * v, 2400 * vary()); tone(120 * vary(), .08, "sine", .07 * v, 0, 60); },
  torp(v) { noise(.35, .05 * v, 500, 0, 140); tone(70 * vary(), .3, "sine", .05 * v, 0, 45); },
  msl(v) { tone(380 * vary(), .16, "sawtooth", .025 * v, 0, 900); noise(.12, .03 * v, 3000); },
  mine(v) { tone(300 * vary(), .1, "triangle", .05 * v, 0, 180); },
  hit(v, strong) { noise(.12, .09 * v, strong ? 1800 : 900); tone((strong ? 240 : 160) * vary(.1), .1, "square", .03 * v, 0, 80); },
  boom(v) { noise(.6, .16 * v, 900, 0, 80); tone(70 * vary(), .5, "sine", .14 * v, 0, 30); },
  kill() { SFX.boom(1); tone(523, .12, "triangle", .05, .12); tone(784, .18, "triangle", .05, .2); },
  hurt() { noise(.2, .14, 700, 0, 200); tone(110, .2, "square", .04, 0, 55); },
  skill(k) { if (k === "dash") { noise(.3, .06, 600, 0, 3000); tone(300, .25, "sawtooth", .03, 0, 900); } else if (k === "heal") { [523, 659, 784].forEach((f, i) => tone(f, .14, "triangle", .05, i * .07)); } else if (k === "wall") { tone(220, .35, "triangle", .06, 0, 440); tone(660, .3, "sine", .03, .05); } else { tone(300, .5, "sine", .06, 0, 90); noise(.4, .05, 400, 0, 120); } },
  splash() { noise(.18, .05, 1400, 0, 300); },
  respawn() { tone(392, .1, "triangle", .05); tone(523, .14, "triangle", .05, .08); },
  ready() { tone(880, .06, "triangle", .04); },
  crate() { [660, 880, 1320].forEach((f, i) => tone(f, .1, "triangle", .05, i * .05)); },
  cap() { [392, 523, 659, 784].forEach((f, i) => tone(f, .16, "triangle", .06, i * .08)); noise(.4, .04, 1600, 0, 400); },
  lose1() { tone(330, .18, "triangle", .05); tone(247, .26, "triangle", .05, .12); },
  whistle() { tone(1500 * vary(.05), .55, "sine", .022, 0, 520); },
  lock() { tone(1180, .05, "square", .02); tone(1180, .05, "square", .02, .09); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, "triangle", .07, i * .12)); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, .28, "triangle", .06, i * .16)); },
  tick() { tone(1200, .04, "square", .02); },
  click() { tone(660, .04, "triangle", .04); },
  buy() { [880, 1320].forEach((f, i) => tone(f, .09, "triangle", .05, i * .06)); noise(.05, .03, 4000); },
  equip() { tone(420, .05, "square", .035); tone(840, .07, "triangle", .04, .045); noise(.03, .025, 2400); },   // v2.1.2 짧은 장착음
  pop() { tone(520, .12, "sine", .05, 0, 1300); noise(.05, .03, 3000); },
  zap(v) { noise(.14, .05 * v, 5000); tone(1400 * vary(), .12, "square", .015 * v, 0, 300); },
  aa() { tone(1600 * vary(), .05, "square", .02); noise(.06, .03, 3200); },
  shot(v) { noise(.08, .05 * v, 1800 * vary()); tone(150 * vary(), .06, "sine", .04 * v, 0, 80); },
  mg(v) { noise(.03, .025 * v, 3200 * vary()); },
  arc(v) { tone(240 * vary(), .25, "sine", .04 * v, 0, 560); noise(.06, .03 * v, 2000); },
  snipe(v) { noise(.12, .06 * v, 1700); tone(170, .2, "sine", .07 * v, 0, 55); },
  fish(v) { tone(900, .22, "sine", .03 * v, 0, 1900); },
  clam(v) { tone(200, .4, "sine", .04 * v, 0, 90); },
  // v0.6
  rkt(v) { noise(.16, .045 * v, 2600 * vary(), 0, 600); tone(260 * vary(), .12, "sawtooth", .02 * v, 0, 700); },
  laser(v) { tone(1900 * vary(.04), .42, "sawtooth", .018 * v, 0, 1500); tone(950, .42, "square", .012 * v, 0, 760); noise(.4, .02 * v, 6000, 0, 2500); },
  rail(v) { noise(.25, .12 * v, 5200, 0, 400); tone(95, .35, "sine", .11 * v, 0, 38); tone(2600, .09, "square", .025 * v, 0, 900); },
  charge(u) { tone(300 + 900 * u, .08, "sine", .012 + .015 * u); },
  jet(v) { noise(.7, .04 * v, 900, 0, 3200); tone(140 * vary(), .6, "sawtooth", .012 * v, 0, 260); },
  air(v) { noise(.5, .05 * v, 1500, 0, 300); tone(600, .5, "sine", .02 * v, 0, 160); },
  nukeL() { tone(90, 1.8, "sawtooth", .03, 0, 260); noise(1.6, .04, 400, 0, 2200); },
  nuke() { noise(1.2, .3, 700, 0, 40); tone(55, 1.2, "sine", .22, 0, 22); tone(110, .5, "triangle", .06, .05, 40); },
  ram() { noise(.3, .14, 600, 0, 120); tone(90, .3, "square", .05, 0, 45); },
  // v0.7 새 무기(모두 Web Audio 합성)
  flame(v) { noise(.6, .07 * v, 700 * vary(), 0, 300); tone(70 * vary(), .5, "sawtooth", .014 * v, 0, 55); noise(.25, .03 * v, 3200, .05, 900); },
  harp(v) { tone(420 * vary(), .09, "square", .03 * v, 0, 1500); noise(.08, .04 * v, 2600); tone(180, .3, "triangle", .02 * v, .05, 120); },
  harpHit(v) { tone(1100, .06, "square", .03 * v); tone(700, .12, "triangle", .03 * v, .03, 420); noise(.06, .05 * v, 4000); },
  drone(v) { tone(240 * vary(), .55, "sawtooth", .013 * v, 0, 360); tone(480, .5, "square", .005 * v, .02, 700); },
  plasma(v) { tone(160 * vary(), .38, "sine", .06 * v, 0, 640); tone(900, .32, "triangle", .022 * v, 0, 260); noise(.12, .02 * v, 5000); },
  atorp(v) { noise(.2, .05 * v, 900, 0, 200); tone(1350, .1, "sine", .03 * v, .1); tone(1350, .08, "sine", .015 * v, .32); },
  cruise(v) { noise(.7, .07 * v, 1100, 0, 3200); tone(170 * vary(), .7, "sawtooth", .014 * v, 0, 460); },
  cluster(v) { tone(150 * vary(), .22, "sine", .06 * v, 0, 60); noise(.1, .04 * v, 1500); },
  split(v) { noise(.09, .05 * v, 3000); [0, .04, .08].forEach(w => tone(900 * vary(.1), .05, "square", .012 * v, w)); },
  howz(v) { noise(.55, .13 * v, 480, 0, 60); tone(52, .55, "sine", .13 * v, 0, 28); },
  smoke(v) { noise(.9, .06 * v, 520, 0, 180); noise(.3, .03 * v, 2400, 0, 700); },
  jam(v) { [700, 1100, 700, 1100, 820].forEach((f, i) => tone(f * vary(.03), .06, "square", .014 * v, i * .06)); noise(.35, .025 * v, 6000, 0, 1500); },
  jammed(v) { tone(2000 * vary(), .1, "square", .012 * v, 0, 500); },
  sonar(v) { tone(1450, .9, "sine", .055 * v, 0, 1380); tone(1450, .6, "sine", .022 * v, .38, 1400); tone(1450, .4, "sine", .01 * v, .7, 1420); },
  repd(v) { tone(520, .1, "triangle", .035 * v, 0, 780); tone(780, .14, "triangle", .03 * v, .08); },
  heal() { [659, 880, 1175].forEach((f, i) => tone(f, .12, "triangle", .045, i * .06)); },
  cen() { [523, 784, 1047, 1568].forEach((f, i) => tone(f, .2, "triangle", .06, i * .09)); noise(.5, .03, 3000, 0, 800); },
  // v0.8 새 모듈 · 레일건 마지막 충전 · 출항 연출(모두 Web Audio 합성)
  sboost(v) { tone(330, .45, "sine", .06 * v, 0, 990); tone(660, .4, "triangle", .025 * v, .05, 1320); noise(.3, .025 * v, 5000, 0, 1500); },
  capk(v) { tone(1250 * vary(.05), .06, "square", .016 * v, 0, 1900); },
  afterb(v) { noise(.45, .07 * v, 1300, 0, 3200); tone(110, .4, "sawtooth", .03 * v, 0, 260); },
  magk(v) { tone(2400 * vary(.08), .025, "square", .008 * v); },
  coil(v) { tone(500, .3, "sawtooth", .02 * v, 0, 2600); tone(1000, .3, "sine", .03 * v, 0, 4200); noise(.3, .02 * v, 7000, 0, 3000); },
  horn() { tone(98, 1.1, "sawtooth", .035, 0, 96); tone(147, 1.1, "sawtooth", .022, 0, 145); tone(196, 1, "triangle", .02, .05); noise(.9, .02, 500, 0, 300); },
  whoosh() { noise(.7, .05, 900, 0, 2600); },
};
// v0.9 소리 끄기(판 안 오른쪽 위 · 메뉴 위 칩): 저장 필드 mute 추가만(키 g038 그대로)
function setMute(v) { save.mute = v ? 1 : 0; persist(); if (master && ac) { try { master.gain.setTargetAtTime(save.mute ? 0 : .7, ac.currentTime, .02); } catch (e) { master.gain.value = save.mute ? 0 : .7; } } sndIcon(); }
function sndIcon() { const u = document.getElementById("sndIco"); if (u) u.setAttribute("href", save.mute ? "#i-volume-x" : "#i-volume-2"); document.querySelectorAll("[data-snd]").forEach(b => { b.setAttribute("aria-pressed", String(!save.mute)); const x = b.querySelector("use"); if (x) x.setAttribute("href", save.mute ? "#i-volume-x" : "#i-volume-2"); }); }
const buzz = ms => { if (!ac || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

// ───────── 손맛 (GameFeel + 캔버스 파티클, ?nojuice 면 끔) ─────────
const JUICE = !QS.has("nojuice");
const GF = window.GameFeel && JUICE ? window.GameFeel : null;
const RMOT = !!(window.GameFeel && window.GameFeel.reduced);   // 1.2: 움직임 줄이기 설정이면 화면 흔들림·배 반동 끔(번쩍임·입자는 남김)
if (GF) GF.setRoot($("stage"));
// 화질: 보통 / 가볍게(화면 배율 1, 파티클 90, 물결·섬 꾸밈·배 층 줄임). 판 중 프레임이 느리면 자동으로 가볍게. ?lite 이번 방문만 가볍게 · ?hq 자동 전환 끔
let LITE = QS.has("lite") || (!!save.lite && !QS.has("hq"));
// 파티클: 미리 만든 풀을 돌려 쓴다(판 중 새 객체 없음). 상한 보통 400 · 가볍게 160(GPU 점 그림) — 기본 100에서 올린 근거(풀 + 측정 fps)는 brief 구현 메모
const PART_HI = 400, PART_LO = 160;
let PART_MAX = LITE ? PART_LO : PART_HI;
const POOL = []; for (let i = 0; i < PART_HI; i++) POOL.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, r: 1, grow: 0, k: 0, c: "#fff", g: 0 });
const RAIL_COIL = .3;
const RECOIL_GUN = .6, HMARK_T = .2, CHIP_WAIT = .35, SINK_N = 20, SINK_C = ["#fffdf4", "#fff1b8", "#ffe27a"];   // 1.2 손맛 값(#124) — 격침 불티 20개 · 명중 X 0.2초 · 깎인 체력 흰 조각 0.35초   // 1.2 주포 반동 세기(× 5 월드 단위 ≈ 휴대폰 3px) — 줄어드는 빠르기 6/초라 0.1초에 제자리   // v0.8 레일건 발사 직전 코일 충전 연출(초)
const fx = { coil: {}, parts: [], free: POOL.slice(), pops: [], rings: [], cards: [], glows: [], wrecks: [], cols: [], zaps: [], ciws: [], rails: [], strafes: [], later: [], pings: [], flash: 0, dark: 0, darkT: 0, dmgT: {}, stop: 0, edge: 0, wakes: {}, recoil: {}, chip: {}, hmarks: [], aim: {}, trails: new Map(), locks: new Set(), whist: new Set() };
// k: 0 불꽃(더해 그림) · 1 연기 · 2 물보라 · 3 파편 · 4 불똥
function part(x, y, z, k, o) {
  if (!JUICE || fx.parts.length >= PART_MAX || !fx.free.length) return;
  const p = fx.free.pop(), a = Math.random() * 6.283, s = (o.spd || 40) * (.35 + Math.random() * .65), life = (o.life || .5) * (.7 + Math.random() * .6);
  p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s; p.vz = (o.up || 0) * (.6 + Math.random() * .7);
  p.life = p.max = life; p.r = (o.r || 2) * (.6 + Math.random() * .8); p.grow = o.grow || 0; p.k = k; p.g = o.g == null ? (k === 2 || k === 3 ? 260 : k === 1 ? -14 : 0) : o.g;
  p.c = o.cols ? o.cols[(Math.random() * o.cols.length) | 0] : "#fff"; p.seed = .05 + Math.random() * .85;   // 1.1: 입자마다 모양 씨앗(3D 점 셰이더)
  fx.parts.push(p);
}
const burst = (x, y, z, n, k, o) => { for (let i = 0; i < n; i++) part(x, y, z, k, o); };
// v2.0.4 지시 #162: 그림 이펙트(포격 폭발 fx_boom · 어뢰 물기둥 fx_splash) — 바닥에 선 그림이 커지며 사라짐. 3D는 view3d 스프라이트, 2D는 캔버스
function fxCard(x, y, k, sz = 1, dur = .7) { if (JUICE && fx.cards.length < (LITE ? 8 : 16)) fx.cards.push({ x, y, k, sz, t: 0, dur }); }
const FX_IMG = {}; const fxImg = k => FX_IMG[k] || (ART_URL[k] ? (FX_IMG[k] = Object.assign(new Image(), { src: ART_URL[k] })) : null);
function ring(x, y, col, max = 40, dur = .35, w = 3) { if (JUICE && fx.rings.length < (LITE ? 24 : 44)) fx.rings.push({ x, y, col, t: 0, max, dur, w }); }
function glow(x, y, z, r, dur, col) { if (JUICE && fx.glows.length < (LITE ? 12 : 32)) fx.glows.push({ x, y, z, r, dur, t: 0, col: col || "255,190,90" }); }
function dmgPop(d) {
  const acc = fx.dmgAcc || (fx.dmgAcc = {}), a = acc[d.i], now = performance.now(), sz = v => 17 + Math.min(15, v * .55);
  if (a && now - a.t0 < 400 && fx.pops.includes(a.p)) { a.v += d.d; a.t0 = now; Object.assign(a.p, { x: d.x, y: d.y, txt: "−" + Math.max(1, Math.round(a.v)), sz: sz(a.v), t: Math.min(a.p.t, .12) }); if (d.strong) a.p.col = "#ffcf4d"; return; }
  const p = { x: d.x, y: d.y, txt: "−" + Math.max(1, Math.round(d.d)), col: d.strong ? "#ffcf4d" : "#ffffff", t: 0, big: true, sz: sz(d.d) };
  if (fx.pops.length > 10) fx.pops.shift(); fx.pops.push(p); acc[d.i] = { p, v: d.d, t0: now };
}
// 1.2 명중 확인 표시(#124): 내 탄이 맞으면 맞은 자리에 X 모양 짧은 획 4개가 0.2초 튀었다 사라짐(치명타는 금색) · 같은 배에 잇따라 맞으면 하나만 다시 시작
function hitMark(x, y, z, strong) { const o = fx.hmarks.find(h => Math.hypot(h.x - x, h.y - y) < 30); if (o) { Object.assign(o, { x, y, z, t: 0, strong: o.strong || !!strong }); return; } if (fx.hmarks.length > 5) fx.hmarks.shift(); fx.hmarks.push({ x, y, z, t: 0, strong: !!strong }); }
function pop(x, y, txt, col, big) { if (!JUICE && !big) return; if (fx.pops.length > 10) fx.pops.shift(); fx.pops.push({ x, y, txt, col, t: 0, big: !!big }); }
// 흔들림(v0.4): 페이지(CSS) 대신 3D 카메라를 흔든다(HUD 는 그대로) · 0.3초 이하 · 6px 이하
let kickAt = 0, shakeT = 0, shakeDur = .2, shakeAmp = 0;
function kick(px, ms) { if (!JUICE || RMOT) return; const now = performance.now(); if (now - kickAt < 120 && px <= shakeAmp) return; kickAt = now; shakeAmp = Math.min(6, px); shakeDur = Math.min(.3, (ms || 150) / 1000); shakeT = shakeDur; }
function col(x, y, h, r, dur) { if (JUICE && fx.cols.length < (LITE ? 8 : 12)) fx.cols.push({ x, y, h, r, dur: dur || .8, t: 0 }); }
// 묶음 효과
const FIRE_C = ["#fff4c2", "#ffd166", "#ff9f3d", "#ff6a2b"], SMOKE_C = ["#3a3f44", "#2e3236", "#4a5056"], WATER_C = ["#ffffff", "#d8f0ff", "#a9d8f5"];
function muzzle(x, y, z, a) {   // v2.6 포구: 따뜻한 섬광(40-70ms) + 반동 방향 불티 + 연기
  glow(x + Math.cos(a) * 4, y + Math.sin(a) * 4, z, 22, .055, "255,240,190");   // 중심 섬광(55ms ≈ 40-70ms 범위)
  glow(x + Math.cos(a) * 2, y + Math.sin(a) * 2, z, 11, .04, "255,255,240");   // 흰 심
  burst(x + Math.cos(a) * 5, y + Math.sin(a) * 5, z, 3, 4, { spd: 90, life: .12, r: 1.4, cols: ["#fff6c8", "#ffd166", "#ffb347"] });   // 방향성 불티
  for (let j = 0; j < 2; j++) part(x + Math.cos(a) * 6, y + Math.sin(a) * 6, z + 1, 1, { spd: 12, up: 5, life: .8, r: 3, grow: 8, g: -5, cols: ["#c0c8d0", "#a8b2ba"] });   // 연기
  if (!LITE) burst(x + Math.cos(a) * 9, y + Math.sin(a) * 9, 1, 2, 2, { spd: 20, up: 45, life: .4, r: 1, cols: WATER_C }); }   // 포구 물보라
// v1.0 화려함: 스킬 오라(빛기둥 + 솟는 불티 + 겹 고리) · 격침 연쇄 폭발 · 결정 순간 느린 화면
const AURA_C = { heal: ["#7dff9a", "#d6ffe0"], wall: ["#7fe3ff", "#e0f8ff"], dive: ["#9fb3c8", "#e6eef5"], dash: ["#ffcf4d", "#fff4c2"], phase: ["#9be8c6", "#e9fff5"], volley: ["#ffb347", "#fff0c8"], ram: ["#ff9a4d", "#ffe0b8"], strike: ["#ff6b6b", "#ffd0c8"], jets: ["#bfe6ff", "#ffffff"], storm: ["#ff8a3d", "#ffe08a"], nuke: ["#fff1c2", "#ffffff"] };
function skillAura(s, k, mine, two) {
  if (!JUICE || !s) return; const C = two ? ["#c9a0ff", "#f0e6ff"] : AURA_C[k] || ["#ffcf4d", "#fff"], z = LOOK[s.s].hh + 4, rgb = hexRgb(C[0]);
  glow(s.x, s.y, z, mine ? 34 : 24, .35, rgb); glow(s.x, s.y, z + 22, mine ? 18 : 12, .4, rgb); glow(s.x, s.y, z + 46, 10, .45, "255,255,255");
  ring(s.x, s.y, C[0], mine ? 52 : 40, .45, 4); ring(s.x, s.y, C[1], mine ? 30 : 22, .3, 2);
  burst(s.x, s.y, z, mine ? 12 : 7, 4, { spd: 26, up: 150, life: .7, r: 1.7, g: 40, cols: C });
  if (two) { for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283; part(s.x + Math.cos(a) * 18, s.y + Math.sin(a) * 18, z, 4, { spd: 10, up: 90, life: .6, r: 1.5, g: 0, cols: C }); } }
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`; }
function killFx(x, y, mine) {
  if (!JUICE) return;
  // v2.6 격침: 주황 폭발(중심 80-120ms) → 어두운 연기(0.5-0.9초부터)
  glow(x, y, 14, 60, .1, "255,250,230");   // 밝은 중심(100ms)
  glow(x, y, 10, 30, .06, "255,255,255");   // 흰 심
  ring(x, y, "rgba(255,240,200,.95)", 70, .5, 5); ring(x, y, "rgba(255,150,70,.8)", 110, .8, 3);
  burst(x, y, 6, 8, 3, { spd: 90, up: 180, life: 1.3, r: 2.2, cols: ["#2b3138", "#4a5056", "#ff8a3d"] });   // 불붙은 파편
  burst(x, y, 8, 10, 4, { spd: 200, up: 120, life: .5, r: 1.6, cols: ["#fff6c8", "#ffd166", "#ff9f3d"] });
  burst(x, y, 10, SINK_N, 4, { spd: 260, up: 60, life: .3, r: 2, g: 0, cols: SINK_C });
  // 늦게 남는 어두운 연기(v2.6)
  setTimeout(() => { if (mode !== "play") return; for (let j = 0; j < (LITE ? 2 : 4); j++) part(x + (Math.random() - .5) * 12, y + (Math.random() - .5) * 12, 8 + j * 3, 1, { spd: 4, up: 12, life: 1.4, r: 5, grow: 10, g: -3, cols: ["#2a2e33", "#3a3f44", "#4a5056"] }); }, 500);
  const D = [[120, 1.3], [260, 1.0], [430, 1.5]];   // 연쇄 폭발 3번(탄약고 유폭)
  D.forEach(([ms, sz], j) => setTimeout(() => { if (mode !== "play") return; const a = Math.random() * 6.283, r = 10 + j * 6; explode(x + Math.cos(a) * r, y + Math.sin(a) * r, 6, sz); if (j === 2) { col(x, y, 46, 5, 1); glow(x, y, 30, 54, .3, "255,140,50"); } }, ms));
  if (mine) slowMo(.45, .3);
}
function slowMo(t, k) { if (!JUICE || matchKind !== "local") return; fx.slowT = Math.max(fx.slowT || 0, t); fx.slowK = Math.min(fx.slowT > t ? fx.slowK || 1 : 1, k); }
function splash(x, y, sz, noRing) {   // v0.5 물기둥: 흰 원뿔 + 위로 솟았다 떨어지는 물방울 + 흰 물안개 + 물결 고리
  col(x, y, 13 * sz, 2.2 * sz, .75); burst(x, y, 2, Math.round(5 * sz), 2, { spd: 18 * sz, up: 120 * Math.sqrt(sz), life: 1, r: 1.6 * sz, cols: WATER_C });
  part(x, y, 4, 1, { spd: 8, up: 18, life: 1, r: 4 * sz, grow: 9, g: -4, cols: ["#eef7fc"] }); if (!noRing) ring(x, y, "rgba(230,245,255,.8)", 16 * sz, .45, 2); }
function explode(x, y, z, sz) {   // v0.4: 불덩이(더해 그리는 빛 1장이 커졌다 꺼짐) + 회색 연기 구름 + 파편·불똥 + 충격파 고리 1개 + 물 위면 물기둥 · 국소 빛(화면 번쩍임 없음)
  fxCard(x, y, "fx_boom", sz, .55 + .15 * sz);
  glow(x, y, z + 5, 32 * sz, .3, "255,165,60"); glow(x, y, z + 3, 13 * sz, .12, "255,245,210");
  burst(x, y, z + 3, Math.round(6 * sz), 0, { spd: 34 * sz, up: 42, life: .5, r: 4.8 * sz, g: -40, cols: FIRE_C });
  burst(x, y, z + 6, Math.round(3 + 2 * sz), 1, { spd: 10 * sz, up: 26, life: 1.7, r: 5 * sz, grow: 13, cols: SMOKE_C });
  if (sz >= 1.2) burst(x, y, z + 3, Math.round(4 * sz), 3, { spd: 70 * sz, up: 130, life: 1, r: 1.8, cols: ["#2b3138", "#3d454e", "#7a5a3a"] });
  burst(x, y, z + 2, Math.round(3 + 2 * sz), 4, { spd: 150, up: 70, life: .28, r: 1.4, cols: ["#fff2b0", "#ffcf4d"] });
  if (!LITE) { burst(x, y, z + 8, Math.round(2 + sz), 0, { spd: 12 * sz, up: 70, life: .45, r: 3.4 * sz, g: -30, cols: ["#ffd166", "#ff9f3d"] });   // 1.1 위로 솟는 불 혀
    if (z < 8) burst(x, y, 1, Math.round(4 + 2 * sz), 2, { spd: 60 * sz, up: 90, life: .7, r: 1.3 * sz, cols: WATER_C }); }   // 물 위 폭발: 물보라 왕관
  ring(x, y, "rgba(255,200,120,.85)", 26 * sz, .45, 4);
  if (z < 12 && sz >= 1) col(x, y, 20 * sz, 3.2 * sz, .8);
  if (sz >= 2) setTimeout(() => { if (mode === "play") { burst(x + 6, y - 4, z + 8, 6, 0, { spd: 50, up: 60, life: .45, r: 5.5, g: -30, cols: FIRE_C }); glow(x, y, z + 10, 42, .22, "255,150,60"); } }, 160);
}

// v0.6 무기·스킬 연출 — 이펙트 기준(research/2026-12-02_게임_이펙트_기준.md): 예고 → 터짐 → 사라짐, 한 효과 3~5겹(흰 심 + 색 + 빛번짐 + 입자 + 바닥 표시), ease-out
// 레일건: 충전(코일 빛 줄, fxStep) → 발사 순간 흰 섬광·충격 고리·히트스톱·카메라 킥·배 반동·뒤 물보라 → 직선 잔상(0.6초, 가늘어지며 사라짐)
function railFx(s, d) {
  const a = d.a || s.a, R = SHIPS[s.s].r * VS, z = LOOK[s.s].hh + 6, x = s.x + Math.cos(a) * R * .9, y = s.y + Math.sin(a) * R * .9, L = SUBW.snipe.rngMax + 30;
  let ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L; const be = beamEnd(x, y, ex, ey); if (be) { ex = be.x; ey = be.y; }
  fx.rails.push({ x1: x, y1: y, x2: ex, y2: ey, z, t: 0, dur: .65, mine: d.i === meIdx });   // 잔상은 "어디로 쐈나" 정보라 ?nojuice 에서도 남긴다
  glow(x, y, z, 34, .12, "235,250,255"); glow(x, y, z, 16, .06, "255,255,255"); ring(x, y, "rgba(190,235,255,.95)", 34, .3, 4);
  burst(x, y, z, 6, 4, { spd: 160, up: 40, life: .22, r: 1.5, cols: ["#ffffff", "#bfe6ff", "#7fd0ff"] });
  splash(s.x - Math.cos(a) * R, s.y - Math.sin(a) * R, 1.3); fx.recoil[d.i] = 2.4; fx.aim[d.i] = a;   // 쏜 배 뒤로 물보라 + 그림 반동(실제 밀림은 로직)
  for (let j = 0; j < 6; j++) { const u = j / 6; part(x + (ex - x) * u, y + (ey - y) * u, z, 4, { spd: 12, up: 8, life: .5, r: 1.3, g: 0, cols: ["#e6f7ff", "#9fdcff"] }); }
  const near = nearMe(s.x, s.y);
  if (d.i === meIdx) { SFX.rail(1); kick(6, 220); if (JUICE) fx.stop = Math.max(fx.stop, .06); buzz(30); } else if (near > .15) { SFX.rail(near * .6); if (near > .6) kick(3, 140); }
}
// v0.8 새 모듈 연출 — 이펙트 기준(예고 → 터짐 → 사라짐 · 흰 심 + 색 + 빛번짐 + 입자). 기존 입자 풀 안, ?nojuice 면 입자·빛·흔들림 없음(고리·글은 남음)
const MOD_C = { sboost: "127,227,255", cap: "150,200,255", afterb: "255,170,80" };
function modFx(d, near) {
  const s = shipAt(d.i); if (!s) return; const R = SHIPS[s.s].r * VS, z = LOOK[s.s].hh + 4, me = d.i === meIdx;
  if (d.k === "sboost") {   // 보호막 부스터: 흰 섬광 → 하늘색 고리 2겹(퍼짐) + 빛 조각이 둘레로 → 3초 돔(3D·2D 배 그림)
    glow(s.x, s.y, z, R * 2.6, .2, MOD_C.sboost); glow(s.x, s.y, z, R, .08, "255,255,255"); ring(s.x, s.y, "rgba(170,240,255,.95)", R * 2.4, .4, 4); ring(s.x, s.y, "rgba(127,227,255,.6)", R * 3.4, .6, 2);
    burst(s.x, s.y, z, 8, 4, { spd: 60, up: 40, life: .45, r: 1.5, g: 0, cols: ["#ffffff", "#bff3ff", "#7fe3ff"] });
    if (me) { pop(s.x, s.y, "보호막", "#7fe3ff", true); kick(2, 120); buzz(20); } if (me || near > .3) SFX.sboost(me ? 1 : near * .6); }
  else if (d.k === "afterb") {   // 추진기 과급: 배 뒤 주황 분사 + 물보라(1.5초 동안은 fxStep 이 분사 자국을 이음)
    const bx = s.x - Math.cos(s.a) * R, by = s.y - Math.sin(s.a) * R; glow(bx, by, z, 18, .2, MOD_C.afterb); glow(bx, by, z, 7, .08, "255,250,220");
    burst(bx, by, z, 6, 4, { spd: 90, up: 20, life: .3, r: 1.6, cols: ["#fff4c2", "#ffb347", "#ff7a3d"] }); splash(bx, by, 1, true);
    if (me) { buzz(15); } if (me || near > .3) SFX.afterb(me ? .9 : near * .5); }
  else if (d.k === "cap") {   // 에너지 충전팩: 배 위로 푸른 전기 알갱이 + 내 스킬 버튼 반짝
    glow(s.x, s.y, z + 6, 12, .14, MOD_C.cap); burst(s.x, s.y, z + 4, 3, 4, { spd: 30, up: 50, life: .35, r: 1.2, g: -20, cols: ["#e6f3ff", "#9fd0ff"] });
    if (me) { const b = $("sk"); if (b && GF) GF.bump(b, 1.06); if (sfxGate("capk", 140)) SFX.capk(.8); } }
}
function magFx(s, d) {   // 탄피 두 개가 옆으로 튀어 물에 떨어짐(나·가까운 배만)
  if (!JUICE || nearMe(s.x, s.y) < .3) return; const a = (d.a || s.a) + Math.PI / 2, R = SHIPS[s.s].r * VS * .3;
  for (let j = 0; j < 2; j++) part(s.x + Math.cos(a) * R, s.y + Math.sin(a) * R, LOOK[s.s].hh + 4, 3, { spd: 40, up: 70, life: .45, r: 1.1, g: 240, cols: ["#ffd76a", "#e0a63a"] });
  if (d.i === meIdx && sfxGate("magk", 160)) SFX.magk(.7); }
// v0.7 새 무기 연출 — 이펙트 기준 3단계(예고·모임 → 터짐 → 사라짐) · 겹(흰 심 + 색 + 빛번짐 + 입자 + 바닥 표시). 모두 기존 입자 풀 안, ?nojuice 면 입자·빛·흔들림 없음(정보 표시인 줄·원은 남음)
function sfx7(k, s, d, near, gap) { if (d.i === meIdx ? sfxGate("my" + k, gap || 80) : near > .2 && sfxGate("fire" + k, (gap || 80) + 50)) SFX[k](d.i === meIdx ? .9 : near * .5); }
// v1.9 내 필살기를 쓴 순간: 화면 테두리 금빛 번쩍 + 진동 + 강조음
function ultFlash() { const el = $("ultFlash"); if (el) { el.classList.remove("on"); void el.offsetWidth; el.classList.add("on"); } buzz([20, 30, 40]); tone(196, .25, "sawtooth", .05); tone(392, .35, "triangle", .06, .05); tone(784, .3, "sine", .04, .12); return true; }
const bowOf = (s, a, f) => { const R = SHIPS[s.s].r * VS * (f || .8); return { x: s.x + Math.cos(a) * R, y: s.y + Math.sin(a) * R, z: LOOK[s.s].hh + 5 }; };
const FIRE7 = {
  flame(s, d, near) { const a = d.a || s.a, b = bowOf(s, a); glow(b.x, b.y, b.z, 18, .2, "255,170,70"); glow(b.x, b.y, b.z, 7, .1, "255,250,220"); burst(b.x, b.y, b.z, 4, 4, { spd: 60, up: 30, life: .25, r: 1.4, cols: ["#fff4c2", "#ffd166"] }); sfx7("flame", s, d, near, 300); },
  harp(s, d, near) { const a = d.a || s.a, b = bowOf(s, a); muzzle(b.x, b.y, b.z, a); burst(b.x, b.y, b.z, 3, 4, { spd: 90, life: .15, r: 1.2, cols: ["#e9eef2", "#ffffff"] }); sfx7("harp", s, d, near); },
  drone(s, d, near) { const b = bowOf(s, s.a, -.4); for (let j = 0; j < 2; j++) part(b.x, b.y, b.z, 1, { spd: 18, up: 30, life: .9, r: 3, grow: 8, g: -6, cols: ["#d9dee3", "#c3cad0"] }); ring(s.x, s.y, "rgba(150,220,255,.7)", 30, .35, 2); glow(b.x, b.y, b.z + 4, 12, .12, "160,220,255"); sfx7("drone", s, d, near, 200); },
  plasma(s, d, near) { const a = d.a || s.a, b = bowOf(s, a); glow(b.x, b.y, b.z, 26, .22, "190,120,255"); glow(b.x, b.y, b.z, 10, .12, "255,255,255"); ring(b.x, b.y, "rgba(205,160,255,.9)", 22, .3, 3); burst(b.x, b.y, b.z, 5, 4, { spd: 80, up: 20, life: .3, r: 1.5, cols: ["#ffffff", "#d8b8ff", "#a77bff"] }); if (d.i === meIdx) kick(2, 90); sfx7("plasma", s, d, near); },
  atorp(s, d, near) { const a = d.a || s.a, b = bowOf(s, a, .5); splash(b.x, b.y, .9, true); ring(b.x, b.y, "rgba(170,230,255,.8)", 20, .5, 2); sfx7("atorp", s, d, near, 150); },
  cruise(s, d, near) { const z = LOOK[s.s].hh + 4; glow(s.x, s.y, z + 6, 30, .25, "255,190,100"); glow(s.x, s.y, z + 4, 12, .1, "255,250,220"); burst(s.x, s.y, z, 6, 1, { spd: 22, up: 50, life: 1.3, r: 4.5, grow: 10, g: -10, cols: ["#eef1f4", "#d9dee3", "#c3cad0"] }); burst(s.x, s.y, z, 5, 4, { spd: 70, up: 90, life: .3, r: 1.5, cols: FIRE_C }); if (d.i === meIdx) kick(3, 140); sfx7("cruise", s, d, near, 150); },
  cluster(s, d, near) { const a = d.a || s.a, b = bowOf(s, a, .9); muzzle(b.x, b.y, b.z, a); sfx7("cluster", s, d, near); },
  howz(s, d, near) { const a = d.a || s.a, b = bowOf(s, a, 1); muzzle(b.x, b.y, b.z, a); glow(b.x, b.y, b.z, 30, .14, "255,220,150"); ring(s.x, s.y, "rgba(255,230,180,.75)", 40, .4, 3); burst(b.x, b.y, b.z, 5, 1, { spd: 26, up: 24, life: 1.4, r: 4, grow: 10, g: -6, cols: ["#c9ced2", "#b4babf"] }); fx.recoil[d.i] = 1.6; fx.aim[d.i] = a; if (d.i === meIdx) { kick(4, 180); buzz(20); } else if (near > .6) kick(2, 100); sfx7("howz", s, d, near, 150); },
  smoke(s, d, near) { const z = LOOK[s.s].hh; for (let j = 0; j < 10; j++) { const a = j / 10 * 6.283, r = 20 + Math.random() * 30; part(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, z, 1, { spd: 30, up: 20, life: 2.2, r: 8, grow: 14, g: -3, cols: ["#e4e8eb", "#cfd5da", "#b9c0c6"] }); } burst(s.x, s.y, z + 4, 4, 4, { spd: 60, up: 70, life: .5, r: 1.5, g: 120, cols: ["#fff4d6", "#ffd27a"] }); sfx7("smoke", s, d, near, 300); },
  jam(s, d, near) { ring(s.x, s.y, "rgba(255,200,110,.95)", SUBW.jam.rad, .45, 4); ring(s.x, s.y, "rgba(255,255,255,.8)", SUBW.jam.rad * .5, .3, 2); glow(s.x, s.y, LOOK[s.s].hh + 14, 22, .2, "255,210,140"); sfx7("jam", s, d, near, 200); },
  sonar(s, d, near) { sfx7("sonar", s, d, near, 400); },
  repd(s, d, near) { const b = bowOf(s, s.a, -.3); ring(s.x, s.y, "rgba(125,255,154,.8)", 26, .35, 2); burst(b.x, b.y, b.z + 4, 4, 4, { spd: 40, up: 50, life: .4, r: 1.3, g: -10, cols: ["#7dff9a", "#c8ffd4"] }); sfx7("repd", s, d, near, 200); },
};
// 전설 배 스킬 연출(스킬 쓰는 순간)
function legFx(d, near) {
  const s = shipAt(d.i); if (!s) return; const mine = d.i === meIdx, me = meShip(), en = me && s.team !== me.team, R = SHIPS[s.s].r * VS, z = LOOK[s.s].hh + 5;
  if (d.sk === "phase") { burst(s.x, s.y, 6, 14, 1, { spd: 30, up: 30, life: 1, r: 4, grow: 8, g: -6, cols: ["#bff5d8", "#8fe9c0", "#d7fff0"] }); ring(s.x, s.y, "rgba(120,255,190,.8)", 40, .45, 3); if (mine || near > .3) SFX.skill("dive"); }
  else if (d.sk === "volley") { const ax = Math.cos(s.a), ay = Math.sin(s.a); for (let j = 0; j < 8; j++) { const sd = j % 2 ? 1 : -1, al = ((j >> 1) / 3 - .5) * R * 1.4; muzzle(s.x + ax * al - ay * sd * R * .5, s.y + ay * al + ax * sd * R * .5, z, s.a + sd * Math.PI / 2); } if (mine || near > .2) { SFX.boom(mine ? .6 : near * .4); SFX.gun(1); } if (mine) kick(4, 180); }
  else if (d.sk === "ram") { ring(s.x, s.y, "rgba(255,170,80,.9)", 36, .35, 4); glow(s.x + Math.cos(s.a) * R, s.y + Math.sin(s.a) * R, z, 20, .3, "255,180,90"); if (mine || near > .3) SFX.skill("dash"); }
  else if (d.sk === "storm") { for (let j = 0; j < 16; j++) { const a = s.a + j / 16 * 6.283; muzzle(s.x + Math.cos(a) * R * .8, s.y + Math.sin(a) * R * .8, z, a); } glow(s.x, s.y, z, 50, .25, "255,150,60"); ring(s.x, s.y, "rgba(255,190,110,.9)", LSK.storm.core + 20, .4, 5); explode(s.x, s.y, z, 1.2);
    if (mine) { kick(6, 260); if (JUICE) fx.stop = Math.max(fx.stop, .05); } if (mine || near > .2) SFX.boom(mine ? 1 : near * .6); }
  else if (d.sk === "torp3" || d.sk === "torp5") { const b = bowOf(s, s.a, .9); for (let j = 0; j < (d.sk === "torp5" ? 5 : 3); j++) splash(b.x + (Math.random() - .5) * 14, b.y + (Math.random() - .5) * 14, 1.6, true); ring(s.x, s.y, "rgba(120,220,255,.95)", 60, .45, 4); burst(b.x, b.y, z, 16, 4, { spd: 120, up: 40, life: .35, r: 1.6, cols: ["#ffffff", "#bff0ff", "#7fd7ff"] }); if (mine || near > .3) SFX.boom(mine ? .7 : near * .5); }
  else if (d.sk === "fleet") { ring(s.x, s.y, "rgba(125,255,154,.95)", LSK.fleet.rad, .7, 6); ring(s.x, s.y, "rgba(220,255,230,.8)", LSK.fleet.rad * .6, .5, 3); glow(s.x, s.y, z, 60, .4, "125,255,154");
    for (const o of view.ships) if (o.team === s.team && !o.dead && Math.hypot(o.x - s.x, o.y - s.y) < LSK.fleet.rad) { burst(o.x, o.y, LOOK[o.s].hh + 4, 10, 1, { spd: 20, up: 70, life: .9, r: 2.4, g: -30, cols: ["#7dff9a", "#d7ffe2", "#ffffff"] }); pop(o.x, o.y, "+35%", "#7dff9a", o.i === meIdx); } if (mine || near > .3) SFX.skill("heal"); }
  else if (d.sk === "ring8") { for (let j = 0; j < 8; j++) { const a = s.a + j / 8 * 6.2832; muzzle(s.x + Math.cos(a) * R * .5, s.y + Math.sin(a) * R * .5, z, a); } ring(s.x, s.y, "rgba(255,180,80,.95)", 90, .5, 5); glow(s.x, s.y, z, 50, .3, "255,170,80"); if (near > .5) kick(5, 220); if (mine || near > .3) SFX.boom(mine ? .9 : near * .6); }
  else if (d.sk === "depth") { ring(s.x, s.y, "rgba(90,140,200,.9)", LSK.depth.r1, .8, 5); splash(s.x, s.y, 2.2, true); burst(s.x, s.y, 4, 14, 1, { spd: 40, up: 30, life: 1, r: 3, grow: 6, cols: ["#cfe6ff", "#9fc6ee"] }); if (mine || near > .3) SFX.skill("dive"); }
  else if (d.sk === "zig") { ring(s.x, s.y, "rgba(120,240,255,.95)", 54, .35, 4); burst(s.x, s.y, z, 18, 4, { spd: 150, up: 30, life: .3, r: 1.4, cols: ["#ffffff", "#9ff3ff", "#4fd8ff"] }); if (mine || near > .3) SFX.ram(); }
  else if (d.sk === "bigshot") { muzzle(s.x + Math.cos(s.a) * R, s.y + Math.sin(s.a) * R, z + 2, s.a); glow(s.x, s.y, z + 4, 70, .35, "255,200,120"); burst(s.x, s.y, z, 20, 1, { spd: 50, up: 40, life: 1.2, r: 4.5, grow: 10, g: -8, cols: ["#e9edf1", "#cfd5da", "#b4bcc3"] }); if (near > .4) kick(8, 300); if (mine || near > .3) SFX.boom(1); }
  else if (d.sk === "yamato") { glow(s.x, s.y, z + 6, 90, .6, "255,200,90"); ring(s.x, s.y, "rgba(255,210,110,.95)", 80, .4, 6); const lp = view.proj.find(p => p.ym && p.o === d.i);
    if (lp) for (let j = 1; j <= 12; j++) { const u = j / 12; burst(s.x + (lp.tx - s.x) * u, s.y + (lp.ty - s.y) * u, 8, 3, 4, { spd: 60, up: 60, life: .45, r: 1.8, cols: ["#ffffff", "#ffe08a", "#ff9f3d"] }); }
    if (near > .2) kick(10, 420); if (mine || near > .2) { SFX.boom(1); SFX.cruise(1); } }
  else if (d.sk === "fire2" || d.sk === "burn2") { const ring2 = d.sk === "burn2"; ring(s.x, s.y, "rgba(255,140,40,.95)", ring2 ? LSK.burn2.r : 90, .55, 6); glow(s.x, s.y, z + 4, 70, .45, "255,130,40");   // v2.0
    burst(s.x, s.y, z, 26, 0, { spd: 120, up: 60, life: .6, r: 3, grow: 4, cols: ["#fff3b0", "#ffb13d", "#ff5a2e"] }); if (near > .4) kick(6, 260); if (mine || near > .3) SFX.boom(mine ? .9 : near * .6); }
  else if (d.sk === "dash2" || d.sk === "ram2" || d.sk === "rush2") { ring(s.x, s.y, d.sk === "rush2" ? "rgba(120,240,255,.95)" : "rgba(255,210,120,.95)", 60, .4, 5); splash(s.x, s.y, 1.8, true);
    burst(s.x, s.y, z, 22, 4, { spd: 160, up: 40, life: .35, r: 1.6, cols: ["#ffffff", "#ffe08a", "#9ff3ff"] }); if (mine || near > .3) SFX.ram(); }
  else if (d.sk === "jam2") { ring(s.x, s.y, "rgba(170,120,255,.95)", LSK.jam2.rad, .8, 5); ring(s.x, s.y, "rgba(220,200,255,.7)", LSK.jam2.rad * .55, .6, 3); glow(s.x, s.y, z + 4, 80, .5, "170,120,255");
    for (const o of view.ships) if (o.team !== s.team && !o.dead && Math.hypot(o.x - s.x, o.y - s.y) < LSK.jam2.rad) burst(o.x, o.y, 10, 8, 4, { spd: 50, up: 40, life: .6, r: 1.6, cols: ["#d9c4ff", "#ffffff"] }); if (mine || near > .3) SFX.skill("dive"); }
  else if (d.sk === "beam2") { glow(s.x, s.y, z + 6, 90, .6, "120,200,255"); ring(s.x, s.y, "rgba(140,220,255,.95)", 80, .4, 6); const lp = view.proj.find(p => p.ym && p.o === d.i);
    if (lp) for (let j = 1; j <= 14; j++) { const u = j / 14; burst(s.x + (lp.tx - s.x) * u, s.y + (lp.ty - s.y) * u, 8, 3, 4, { spd: 60, up: 60, life: .45, r: 1.8, cols: ["#ffffff", "#bff0ff", "#5fc8ff"] }); }
    if (near > .2) kick(10, 420); if (mine || near > .2) { SFX.boom(1); SFX.cruise(1); } }
  else if (d.sk === "swarm2") { ring(s.x, s.y, "rgba(230,240,255,.9)", 70, .5, 4); burst(s.x, s.y, z + 6, 20, 4, { spd: 140, up: 50, life: .4, r: 1.5, cols: ["#ffffff", "#cfe6ff"] }); if (mine || near > .3) SFX.cruise(.8); }
  else if (d.sk === "toma") { if (mine || near > .2) SFX.cruise(mine ? 1 : near * .7); if (mine) banner(`${I("w-cruise")}토마호크 발사`, "b", 1200); else if (en) banner(`${I("target")}토마호크 접근 · 피하세요`, "r", 1300); const s0 = shipAt(d.i); if (s0) burst(s0.x, s0.y, LOOK[s0.s].hh + 6, 8, 1, { spd: 26, up: 60, life: 1.2, r: 4.5, grow: 10, g: -10, cols: ["#eef1f4", "#d9dee3", "#c3cad0"] }); }
  else if (d.sk === "strike") { if (mine || near > .2) SFX.air(mine ? 1 : near * .7); if (en) banner(`${I("target")}폭격 예고 · 피하세요`, "r", 1300); }
  else if (d.sk === "jets") { ring(s.x, s.y, "rgba(200,230,255,.8)", 46, .4, 3); for (let j = 0; j < 3; j++) burst(s.x, s.y, z + 4, 3, 4, { spd: 60, up: 40, life: .3, r: 1.4, cols: ["#ffd18a", "#fff"] }); if (mine || near > .2) SFX.jet(mine ? 1 : near * .7); if (mine) banner(`${I("jet")}함재기 출격`, "b", 1200); }
  else if (d.sk === "nuke") { glow(s.x, s.y, 10, 30, .4, "255,220,150"); burst(s.x, s.y, 4, 14, 1, { spd: 30, up: 40, life: 1.6, r: 5, grow: 10, g: -4, cols: ["#eef1f4", "#d9dee3"] }); splash(s.x, s.y, 2.6);
    if (JUICE) { fx.darkT = LSK.nuke.warn + .3; } SFX.nukeL(); banner(`${I("nuke")}${en ? "적 핵 미사일 · 원 밖으로" : "핵 미사일 발사"}`, en ? "r" : "b", 2000); if (mine) kick(4, 300); }
}
// 핵 폭발: 흰 섬광(짧게) → 화구 + 충격파 고리 3겹 + 버섯 연기 기둥 + 파편 → 연기·잔불이 천천히
function nukeFx(d, near) {
  const x = d.x, y = d.y, N = LSK.nuke;
  if (JUICE) { fx.flash = 1; fx.darkT = 0; }
  glow(x, y, 30, 140, .9, "255,190,100"); glow(x, y, 20, 70, .35, "255,250,230");
  for (let j = 0; j < 3; j++) fx.later.push({ t: j * .12, x, y, k: "ring", r: N.rad * (1 + j * .35), w: 7 - j * 2 });
  burst(x, y, 10, 26, 0, { spd: 120, up: 90, life: .9, r: 9, g: -30, cols: FIRE_C }); burst(x, y, 20, 18, 1, { spd: 40, up: 110, life: 2.6, r: 10, grow: 16, g: -12, cols: SMOKE_C });
  burst(x, y, 8, 16, 3, { spd: 220, up: 220, life: 1.3, r: 2.2, cols: ["#2b3138", "#3d454e", "#7a5a3a"] }); burst(x, y, 6, 20, 4, { spd: 260, up: 120, life: .5, r: 1.8, cols: ["#fff2b0", "#ffcf4d"] });
  col(x, y, 120, 22, 1.4); for (let j = 0; j < 6; j++) { const a = j * 1.047; fx.later.push({ t: .15 + j * .05, x: x + Math.cos(a) * N.rad * .55, y: y + Math.sin(a) * N.rad * .55, k: "boom" }); }
  SFX.nuke(); if (JUICE) { kick(6, 300); fx.stop = Math.max(fx.stop, .08); } buzz([40, 30, 60]);
}
function laterStep(dt) {   // 시간차 연출(폭격 줄 폭발 · 핵 고리) — 짧은 대기열
  for (let i = fx.later.length - 1; i >= 0; i--) { const L = fx.later[i]; L.t -= dt; if (L.t > 0) continue; fx.later.splice(i, 1);
    if (L.k === "air") { explode(L.x, L.y, 3, 1.5); splash(L.x, L.y, 1.6); if (nearMe(L.x, L.y) > .35 && sfxGate("airb", 60)) { SFX.boom(.5); kick(3, 120); } }
    else if (L.k === "ring") ring(L.x, L.y, "rgba(255,235,200,.95)", L.r, .7, L.w);
    else if (L.k === "boom") { explode(L.x, L.y, 4, 1.6); splash(L.x, L.y, 1.8, true); } }
}

// ───────── 그림 (배·무기, 메뉴용 위에서 본 모양) ─────────
const TEAMC = ["#4d9bff", "#ff5d5d"], TEAMD = ["#1d4f94", "#93262a"];
function hullPath(c, s, r) {
  c.beginPath();
  if (s === "dd") { c.moveTo(r * 1.5, 0); c.quadraticCurveTo(r * .5, -r * .62, -r * 1.15, -r * .46); c.lineTo(-r * 1.25, r * .46); c.quadraticCurveTo(r * .5, r * .62, r * 1.5, 0); }
  else if (s === "cr") { c.moveTo(r * 1.35, 0); c.quadraticCurveTo(r * .7, -r * .72, -r * .95, -r * .6); c.lineTo(-r * 1.15, 0); c.lineTo(-r * .95, r * .6); c.quadraticCurveTo(r * .7, r * .72, r * 1.35, 0); }
  else if (s === "bb") { c.moveTo(r * 1.3, 0); c.quadraticCurveTo(r * .9, -r * .78, -r * .8, -r * .72); c.quadraticCurveTo(-r * 1.2, -r * .5, -r * 1.2, 0); c.quadraticCurveTo(-r * 1.2, r * .5, -r * .8, r * .72); c.quadraticCurveTo(r * .9, r * .78, r * 1.3, 0); }
  else if (s === "ff") { c.moveTo(r * 1.6, 0); c.quadraticCurveTo(r * .4, -r * .5, -r * 1.2, -r * .36); c.lineTo(-r * 1.3, r * .36); c.quadraticCurveTo(r * .4, r * .5, r * 1.6, 0); }
  else if (s === "mn") { c.moveTo(r * 1.1, 0); c.quadraticCurveTo(r * .8, -r * .9, -r * .7, -r * .82); c.quadraticCurveTo(-r * 1.1, -r * .6, -r * 1.15, 0); c.quadraticCurveTo(-r * 1.1, r * .6, -r * .7, r * .82); c.quadraticCurveTo(r * .8, r * .9, r * 1.1, 0); }
  else if (s === "pt") { c.moveTo(r * 1.7, 0); c.quadraticCurveTo(r * .3, -r * .4, -r * 1.3, -r * .3); c.lineTo(-r * 1.4, r * .3); c.quadraticCurveTo(r * .3, r * .4, r * 1.7, 0); }
  else if (s === "bs") { c.moveTo(r * 1.25, 0); c.quadraticCurveTo(r * .95, -r * .84, -r * .85, -r * .78); c.quadraticCurveTo(-r * 1.25, -r * .55, -r * 1.3, 0); c.quadraticCurveTo(-r * 1.25, r * .55, -r * .85, r * .78); c.quadraticCurveTo(r * .95, r * .84, r * 1.25, 0); }
  else { c.ellipse(0, 0, r * 1.45, r * .5, 0, 0, Math.PI * 2); }
  c.closePath();
}
// v2.0 SHIP_IMGS: 그림 배(역사·미래 8종) 스프라이트 — 흰 배경은 art/make_topships.py 가 미리 투명으로 지움(알파 webp). 그림이 준비 안 됐으면 기존 도형
let SHIP_IMGS = {};
const shipImgOk = k => { const im = SHIP_IMGS[k]; return im && im.complete && im.naturalWidth > 0 ? im : null; };
// v2.0.6 지시 #164: 그림 배 포탑 — 그림 이름별 [앞뒤 위치(r 배수), 크기(r 배수)]. 범선·갈레이·정크·롱쉽·항공모함은 없음
const IMG_TUR = { v2_destroyer: [[.6, .25]], v2_battleship: [[.7, .25], [.3, .25], [-.7, .25]], v2_railgun: [[.8, .35]] };
const turAim = s => { let best = null, bd = 520; for (const o of view.ships) if (!o.dead && !o.gone && o.team !== s.team && !o.dive) { const d = Math.hypot(o.x - s.x, o.y - s.y); if (d < bd) { bd = d; best = o; } }   // 가까운 적 → 없으면 마지막 쏜 방향
  return (best ? Math.atan2(best.y - s.y, best.x - s.x) : fx.aim[s.i] != null ? fx.aim[s.i] : s.a) - s.a; };
function drawImgShip(c, im, r, col, me, ta = 0, k) { const L = r * 2.9, W = L * im.naturalHeight / im.naturalWidth;
  c.fillStyle = "rgba(0,10,20,.35)"; c.beginPath(); c.ellipse(2, 3, L * .5, W * .42, 0, 0, 6.283); c.fill();
  c.strokeStyle = col; c.lineWidth = me ? 3 : 2; c.beginPath(); c.ellipse(0, 0, L * .56, W * .62 + r * .35, 0, 0, 6.283); c.stroke(); c.drawImage(im, -L / 2, -W / 2, L, W);
  for (const [f, z] of IMG_TUR[k && SHIPS[k] && SHIPS[k].img] || []) { c.save(); c.translate(f * r, 0); c.rotate(ta); turret(c, 0, 0, z * r); c.restore(); } }
function drawShip(c, s, x, y, a, r, team, o = {}) {
  c.save(); c.translate(x, y); c.rotate(a);
  const col = o.col || TEAMC[team], dk = o.dk || TEAMD[team];
  c.globalAlpha = o.alpha == null ? 1 : o.alpha;
  { const im = shipImgOk(s); if (im) { drawImgShip(c, im, r, col, o.me, o.ta || 0, s); c.restore(); return; } }
  // 그림자
  c.save(); c.translate(2, 3); hullPath(c, s, r); c.fillStyle = "rgba(0,10,20,.35)"; c.fill(); c.restore();
  hullPath(c, s, r);
  const g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, col); g.addColorStop(1, dk); c.fillStyle = g; c.fill();
  c.lineWidth = o.me ? 2.2 : 1.2; c.strokeStyle = o.me ? "#fff" : "rgba(255,255,255,.35)"; c.stroke();
  // 갑판·포탑
  c.fillStyle = "rgba(255,255,255,.22)";
  if (s === "dd") { c.fillRect(-r * .5, -r * .18, r * .9, r * .36); turret(c, r * .7, 0, r * .22); }
  else if (s === "cr") { c.fillRect(-r * .45, -r * .26, r * .7, r * .52); turret(c, r * .7, 0, r * .26); turret(c, -r * .6, 0, r * .22); }
  else if (s === "bb") { c.fillRect(-r * .35, -r * .3, r * .55, r * .6); turret(c, r * .75, 0, r * .28); turret(c, r * .3, 0, r * .26); turret(c, -r * .75, 0, r * .26); }
  else { c.fillStyle = "rgba(255,255,255,.3)"; c.beginPath(); c.ellipse(r * .15, 0, r * .4, r * .22, 0, 0, 7); c.fill(); }
  if (o.flash) { hullPath(c, s, r); c.fillStyle = "rgba(255,255,255,.75)"; c.fill(); }
  c.restore();
}
function turret(c, x, y, r) { c.save(); c.fillStyle = "rgba(10,20,30,.55)"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillRect(x, y - r * .25, r * 1.6, r * .5); c.restore(); }
function drawWeapon(c, w, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (w === "gun") { c.fillStyle = "#3b4b5e"; c.fillRect(-14, -6, 18, 12); c.fillStyle = "#6f8399"; c.fillRect(4, -3, 14, 6); c.fillStyle = "#ffcf4d"; c.beginPath(); c.arc(21, 0, 3.2, 0, 7); c.fill(); }
  else if (w === "torp") { c.fillStyle = "#8fa3b8"; c.beginPath(); c.ellipse(0, 0, 15, 4.5, 0, 0, 7); c.fill(); c.fillStyle = "#ff5d5d"; c.beginPath(); c.arc(13, 0, 3.6, -1.6, 1.6); c.fill(); c.strokeStyle = "#cfe6ff"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-15, -5); c.lineTo(-18, 5); c.stroke(); }
  else if (w === "msl") { c.fillStyle = "#dfe7ef"; c.beginPath(); c.moveTo(16, 0); c.lineTo(6, -4); c.lineTo(-10, -4); c.lineTo(-10, 4); c.lineTo(6, 4); c.closePath(); c.fill(); c.fillStyle = "#ff5d5d"; c.beginPath(); c.moveTo(-6, -4); c.lineTo(-12, -9); c.lineTo(-12, -4); c.fill(); c.beginPath(); c.moveTo(-6, 4); c.lineTo(-12, 9); c.lineTo(-12, 4); c.fill(); c.fillStyle = "#ffcf4d"; c.beginPath(); c.arc(-13, 0, 3, 0, 7); c.fill(); }
  else { c.strokeStyle = "#2a3644"; c.lineWidth = 2.4; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); c.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); c.stroke(); } c.fillStyle = "#3b4b5e"; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); c.fillStyle = "#ff5d5d"; c.beginPath(); c.arc(0, 0, 2.6, 0, 7); c.fill(); }
  c.restore();
}
function miniCanvas(kind, key, size = 52, team = 0) {
  const c = document.createElement("canvas"), d = Math.min(3, devicePixelRatio || 1); c.width = c.height = size * d;
  const g = c.getContext("2d"); g.scale(d, d);
  if (kind === "s") drawShip(g, key, size / 2, size / 2, -Math.PI / 4, size * .27, team);
  else drawWeapon(g, key, size / 2, size / 2, size / 48);
  return c;
}

// ───────── 화면 크기 ─────────
let FAM = "sans-serif";
let VW = 360, VH = 640, DPR = 1;
let G3D_OK = false, LOWRES = false;
function resize() {
  const r = $("game").getBoundingClientRect(); VW = r.width || 375; VH = r.height || 760;
  DPR = Math.min(LITE ? 1 : 1.5, devicePixelRatio || 1); cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  camFit(CAM, VW, VH); miniCache = null; menuDrawn = false;
  if (G3D_OK) G3D.resize(VW, VH, LOWRES ? .6 : Math.min(LITE ? 1 : 2, devicePixelRatio || 1) * (LITE ? .85 : 1));
}
addEventListener("resize", resize);

// ───────── 입력: 끌기 = 가상 막대(손 댄 곳이 중심), 스킬 버튼 ─────────
const IS_TOUCH = matchMedia("(hover:none) and (pointer:coarse)").matches;
const MOVE_TIP_HTML = IS_TOUCH
  ? `${UI.icon("pointer")}화면을 꾹 누르고 끌면 이동 · 포는 자동`   // v2.4: '꾹 누른 채로 끌어' → 더 직관적 문장
  : `${UI.icon("pointer")}WASD · 방향키 이동  또는  마우스 드래그`;
const stick = { on: false, id: -1, x0: 0, y0: 0, x: 0, y: 0, mx: 0, my: 0 };
let keys = {}, skPress = false, sk2Press = false;
cv.addEventListener("pointerdown", e => { audio(); if (mode !== "play") return; stick.on = true; stick.id = e.pointerId; stick.x0 = stick.x = stick.sx = e.clientX; stick.y0 = stick.y = stick.sy = e.clientY; stick.t0 = performance.now(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} noteInput(); hideTip("move"); });
cv.addEventListener("pointermove", e => { if (!stick.on || e.pointerId !== stick.id) return; stick.x = e.clientX; stick.y = e.clientY; const R = 46; let dx = stick.x - stick.x0, dy = stick.y - stick.y0; const d = Math.hypot(dx, dy); if (d > R) { stick.x0 += dx * (1 - R / d); stick.y0 += dy * (1 - R / d); dx = stick.x - stick.x0; dy = stick.y - stick.y0; } stick.mx = dx / R; stick.my = dy / R; noteInput(); });
const stickEnd = e => { if (e.pointerId !== stick.id) return; stick.on = false; stick.mx = stick.my = 0;
  if (e.type === "pointerup" && mode === "play" && performance.now() - (stick.t0 || 0) < 300 && Math.hypot(e.clientX - stick.sx, e.clientY - stick.sy) < 10) tapWorld(e.clientX, e.clientY); };
// v0.6 바다 위를 톡 누르면: 기지 상점 키오스크 → 그 분류 목록 · 맵 시장 → 상점 (멀면 한 줄 안내)
function tapWorld(cx, cy) {
  const me = meShip(); if (!me) return; const r = cv.getBoundingClientRect(), w = camU(CAM, cx - r.left, cy - r.top); if (!w) return;
  const pd = PADS.find(q => q.t === me.team && hyp(q.x - w.x, q.y - w.y) < 34), mk = MARKETS.find(q => hyp(q[0] - w.x, q[1] - w.y) < 50);
  if (!pd && !mk) { if (!save.drag) showTip("move", MOVE_TIP_HTML, 4); return; }
  if (!shopReady(me)) {
    if (pd) {
      const dk = dockOf(me.team), dist = Math.round(hyp(me.x - dk.x, me.y - dk.y));
      UI.toast(dist > ECON.dock * 2 ? `부두까지 ${dist}m — 금화 칩으로 원격 보급(+35%)` : `부두 근처에서 열려요 (${dist}m)`, 2000, "top");
    } else { UI.toast("시장 원 안에서 열려요", 1200, "top"); }
    return;
  }
  SFX.click(); openShop(false, pd ? pd.tab : "ship");
}
cv.addEventListener("pointerup", stickEnd); cv.addEventListener("pointercancel", stickEnd);
$("snd").addEventListener("click", () => { audio(); setMute(!save.mute); if (!save.mute) SFX.click(); if (GF) GF.bump($("snd"), 1.12); });
$("sk").addEventListener("pointerdown", e => { e.preventDefault(); audio(); if (mode === "play") { skPress = true; noteInput(); hideTip("skill"); } });
$("sk2").addEventListener("pointerdown", e => { e.preventDefault(); audio(); if (mode === "play") { sk2Press = true; noteInput(); hideTip("skill2"); } });
addEventListener("keydown", e => { keys[e.key] = true; if (e.key === " " && mode === "play") { skPress = true; audio(); noteInput(); } if ((e.key === "e" || e.key === "Shift") && mode === "play") { sk2Press = true; audio(); noteInput(); } if (mode === "play" && /^Arrow|^[wasd]$/.test(e.key)) { noteInput(); audio(); } });
addEventListener("keyup", e => { keys[e.key] = false; });
function myInput() {
  let mx = stick.mx, my = stick.my;
  if (keys.ArrowLeft || keys.a) mx = -1; if (keys.ArrowRight || keys.d) mx = 1; if (keys.ArrowUp || keys.w) my = -1; if (keys.ArrowDown || keys.s) my = 1;
  const sk = skPress; skPress = false; const sk2 = sk2Press; sk2Press = false;
  if (sk) noTargetHint();
  const w = camInput(CAM, mx, my);   // 화면 위 = 앞(빨강 팀은 카메라가 돌아 있어 조작도 돌린다)
  const buy = pendBuy; pendBuy = null;
  return { mx: w.mx, my: w.my, sk, sk2, buy };
}

// v0.6: 핵·폭격·함재기는 표적이 없으면 쓰지 않는다 → 버튼을 누르면 한 줄 안내 + 버튼 흔들림
function noTargetHint() {
  const me = meShip(); if (!me || me.dead || (me.scd || 0) > 0) return;
  const k = me.L ? LEG[me.L].sk : SHIPS[me.s].sk, P = LSK[k]; if (!P || (k !== "nuke" && k !== "strike" && k !== "jets" && k !== "volley" && k !== "bigshot" && k !== "storm" && k !== "fleet" && k !== "jam2")) return;   // v2.1.10: 사거리·표적 기반 스킬 전부(전설 배 + 일반 배)
  const rng = k === "jets" ? P.rng + 120 : k === "fleet" || k === "jam2" ? P.rad : P.rng || 300, any = k === "fleet" ? view.ships.some(o => o.team === me.team && !o.dead && !o.gone && o.hp < o.max && Math.hypot(o.x - me.x, o.y - me.y) < rng) : view.ships.some(o => o.team !== me.team && !o.dead && !o.gone && o.dive <= 0 && spotted(view, me.team, o) && Math.hypot(o.x - me.x, o.y - me.y) < rng);
  if (any) return; UI.toast("사거리 안 적 없음", 1100, "top"); SFX.lose1(); if (GF) GF.bump($("sk"), .92);
}
// ───────── 한 줄 안내 (동시에 하나) ─────────
let tipKey = "", tipT = 0;
function showTip(key, html, sec = 4) { tipKey = key; tipT = sec; const t = $("tip"); t.innerHTML = html; t.classList.add("on"); }
function hideTip(key) { if (!key || key === tipKey) { tipKey = ""; tipT = 0; $("tip").classList.remove("on"); } }

// ───────── 통신 전송 계층 (BroadcastChannel · Supabase Realtime) ─────────
// 같은 브라우저 탭끼리: BroadcastChannel. presence 는 1초마다 '나 여기' 알림, 3.5초 소식 없으면 나감
function bcHub() {
  const H = {};
  H.channel = function (topic, key) {
    let bc = null; try { bc = new BroadcastChannel("g038:" + topic); } catch (e) {}
    const fns = [], pfns = [], pres = {}; let meta = null, hb = null, open = true;
    const list = () => Object.values(pres).filter(p => Date.now() - p.at < 3500).map(p => p.meta);
    const notify = () => { const l = list().concat(meta ? [meta] : []); pfns.forEach(f => f(l)); };
    if (bc) bc.onmessage = ev => { const m = ev.data; if (!open || !m) return; if (m.k === "b") fns.forEach(f => f(m.ev, m.p)); else if (m.k === "p") { pres[m.key] = { meta: m.meta, at: Date.now() }; notify(); } else if (m.k === "l") { delete pres[m.key]; notify(); } else if (m.k === "?") { if (meta) bc.postMessage({ k: "p", key, meta }); } };
    const gc = setInterval(() => { let ch = false; for (const k in pres) if (Date.now() - pres[k].at >= 3500) { delete pres[k]; ch = true; } if (ch) notify(); }, 1000);
    if (bc) bc.postMessage({ k: "?" });
    return {
      on: f => fns.push(f), onPresence: f => { pfns.push(f); setTimeout(notify, 0); },
      send: (ev, p) => { if (bc && open) bc.postMessage({ k: "b", ev, p }); },
      track: m => { meta = m; if (bc) bc.postMessage({ k: "p", key, meta }); clearInterval(hb); hb = setInterval(() => { if (bc && meta) bc.postMessage({ k: "p", key, meta }); }, 1000); notify(); },
      untrack: () => { meta = null; clearInterval(hb); if (bc) bc.postMessage({ k: "l", key }); notify(); },
      close: () => { if (!open) return; if (meta && bc) bc.postMessage({ k: "l", key }); open = false; clearInterval(hb); clearInterval(gc); if (bc) bc.close(); },
    };
  };
  return H;
}
// Supabase Realtime: 라이브러리 없이 WebSocket(Phoenix 규약 vsn 1.0.0)으로 broadcast·presence 만 쓴다. DB 표는 읽지도 쓰지도 않는다
function supaHub(url, key) {
  const H = { status: "connecting", err: "" }, chans = {}, pending = [];
  let ws = null, ref = 0, hb = null, backoff = 1000;
  const wsUrl = url.replace(/^http/, "ws").replace(/\/$/, "") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(key) + "&vsn=1.0.0";
  function raw(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); else pending.push(o); }
  function connect() {
    try { ws = new WebSocket(wsUrl); } catch (e) { H.status = "error"; H.err = String(e); return; }
    ws.onopen = () => { H.status = "open"; backoff = 1000; for (const t in chans) joinMsg(chans[t]); while (pending.length) raw(pending.shift()); clearInterval(hb); hb = setInterval(() => raw({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++ref) }), 25000); };
    ws.onclose = e => { H.status = "closed"; H.err = "close " + e.code + (e.reason ? " " + e.reason : ""); clearInterval(hb); for (const t in chans) chans[t].joined = false; if (Object.keys(chans).length) setTimeout(connect, backoff = Math.min(15000, backoff * 2)); };
    ws.onerror = () => { H.status = "error"; H.err = H.err || "websocket error"; };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      const C = chans[m.topic]; if (!C) return;
      if (m.event === "phx_reply" && m.ref === C.joinRef) { if (m.payload && m.payload.status === "ok") { C.joined = true; if (C.meta) C.trackNow(); C.q.splice(0).forEach(raw); } else { H.err = "join " + JSON.stringify(m.payload).slice(0, 160); C.err = H.err; } }
      else if (m.event === "broadcast" && m.payload) C.fns.forEach(f => f(m.payload.event, m.payload.payload));
      else if (m.event === "presence_state") { C.pres = {}; for (const k in m.payload) C.pres[k] = m.payload[k].metas; C.notify(); }
      else if (m.event === "presence_diff") { const d = m.payload; for (const k in d.joins || {}) C.pres[k] = d.joins[k].metas; for (const k in d.leaves || {}) { const left = (d.leaves[k].metas || []).map(x => x.phx_ref); C.pres[k] = (C.pres[k] || []).filter(x => !left.includes(x.phx_ref)); if (!C.pres[k].length) delete C.pres[k]; } C.notify(); }
      else if (m.event === "phx_error" || m.event === "phx_close") { C.joined = false; }
    };
  }
  function joinMsg(C) { C.joinRef = String(++ref); raw({ topic: C.topic, event: "phx_join", payload: { config: { broadcast: { self: false, ack: false }, presence: { key: C.key }, private: false } }, ref: C.joinRef, join_ref: C.joinRef }); }
  H.channel = function (topic, pkey) {
    const C = { topic: "realtime:" + topic, key: pkey, fns: [], pfns: [], pres: {}, meta: null, joined: false, q: [] };
    C.notify = () => { const l = []; for (const k in C.pres) { const ms = C.pres[k]; if (ms && ms.length) { const x = Object.assign({}, ms[ms.length - 1]); delete x.phx_ref; delete x.phx_ref_prev; l.push(x); } } C.pfns.forEach(f => f(l)); };
    C.trackNow = () => raw({ topic: C.topic, event: "presence", payload: { type: "presence", event: "track", payload: C.meta }, ref: String(++ref), join_ref: C.joinRef });
    const send = o => { if (C.joined) raw(o); else C.q.push(o); };
    chans[C.topic] = C;
    if (!ws) connect(); else if (ws.readyState === 1) joinMsg(C);
    return {
      on: f => C.fns.push(f), onPresence: f => C.pfns.push(f),
      send: (ev, p) => send({ topic: C.topic, event: "broadcast", payload: { type: "broadcast", event: ev, payload: p }, ref: String(++ref), join_ref: C.joinRef }),
      track: m => { C.meta = m; if (C.joined) C.trackNow(); },
      untrack: () => { C.meta = null; send({ topic: C.topic, event: "presence", payload: { type: "presence", event: "untrack" }, ref: String(++ref), join_ref: C.joinRef }); },
      close: () => { raw({ topic: C.topic, event: "phx_leave", payload: {}, ref: String(++ref), join_ref: C.joinRef }); delete chans[C.topic]; if (!Object.keys(chans).length && ws) { const w = ws; ws = null; clearInterval(hb); setTimeout(() => { try { w.close(); } catch (e) {} }, 300); } },
    };
  };
  H.closeAll = function () { for (const t in chans) raw({ topic: t, event: "phx_leave", payload: {}, ref: String(++ref) }); for (const t in chans) delete chans[t]; if (ws) { const w = ws; ws = null; clearInterval(hb); setTimeout(() => { try { w.close(); } catch (e) {} }, 300); } };
  return H;
}
// 온라인 설정: 기본 꺼짐. ?online=1 → Supabase(오락실과 같은 프로젝트, anon 공개 키만) · ?net=bc → 같은 브라우저 탭끼리
const SUPA = { url: "https://uwcwcwyzeakhzyszkeyb.supabase.co", key: "sb_publishable_br0xfMhnTRTJCZ_LtHiW5A_vCQGEhds" };
const ONLINE_DEFAULT = true;
const NETMODE = QS.get("net") === "bc" ? "bc" : (QS.has("online") ? QS.get("online") !== "0" : ONLINE_DEFAULT) ? "supa" : "off";
const NET_PREFIX = QS.get("netprefix") || "g038";
const NET_PROTO = "v11";   // v2.1.8 = g038-v11(상태에 방장 id hid 필수 · 로스터 밖 배 메타 xm) — hid 없는 v2.1.6 이전 판과 채널 분리
//   // v1.0 = g038-v10(두 번째 스킬 입력 k2 · 상태 끝에 scd2 · 새 모듈 3종 비트) · 상태 모양이 다른 판끼리 섞이지 않게 채널 이름에 규약 버전(v0.3.x = g038-v3, v0.4 = g038-v4, v0.5 = g038-v5, v0.6 = g038-v6, v0.7 = g038-v7, v0.8 = g038-v8(새 모듈 6종 · 모듈 상태 비트), v0.9 = g038-v9(원격 보급·값 표 변경 — 상태 모양은 같지만 규칙이 달라 섞지 않음) → 서로 다른 방). 결과 기록(DB)과는 무관
if (+QS.get("fillwait") > 0) NET.FILL_WAIT = Math.max(2, +QS.get("fillwait")); // 검사용: 대기열 봇 채움 시간
let hub = null, online = null;
const ID_TAG = /^[A-Z]{3,8}$/.test(QS.get("idtag") || "") ? QS.get("idtag") : ""; // 검사용: 판 id·사람 id 앞에 붙는 표시(정리하기 쉽게)
const myId = (() => { let id = null; try { id = sessionStorage.getItem("g038id"); } catch (e) {} if (!id || !id.startsWith(ID_TAG)) { id = ID_TAG + "u" + Math.random().toString(36).slice(2, 9); try { sessionStorage.setItem("g038id", id); } catch (e) {} } return id; })();
if (ID_TAG) save.name = ID_TAG + " " + myId.slice(-3);
// Supabase rpc · 표 읽기 (anon 공개 키). 실패는 cb(err) 로만 알린다
const SUPA_H = { apikey: SUPA.key, Authorization: "Bearer " + SUPA.key, "Content-Type": "application/json" };
function supaRpc(name, body, cb) {
  fetch(`${SUPA.url}/rest/v1/rpc/${name}`, { method: "POST", headers: SUPA_H, body: JSON.stringify(body) })
    .then(r => r.ok ? r.json().then(d => cb(null, d), () => cb("json")) : cb(r.status)).catch(e => cb(e || "net"));
}
function supaBoard(server, cb) {
  fetch(`${SUPA.url}/rest/v1/g038_leaderboard?select=name,rating,games,wins,rk&server=eq.${server | 0}&order=rk.asc,rating.desc&limit=50`, { headers: SUPA_H })
    .then(r => r.ok ? r.json().then(d => cb(null, Array.isArray(d) ? d : []), () => cb("json")) : cb(r.status)).catch(e => cb(e || "net"));
}
function ensureOnline() {
  if (NETMODE === "off") return null;
  if (online) return online;
  hub = NETMODE === "bc" ? bcHub() : supaHub(SUPA.url, SUPA.key);
  online = makeOnline(hub, { id: myId, name: save.name, lo: save.lo, prefix: NET_PREFIX + "-" + NET_PROTO, midTag: ID_TAG, rpc: NETMODE === "supa" ? supaRpc : null, clock: () => Date.now() / 1000, on: onNet });
  online.watchServers(); online.selectServer(save.server || 1);
  return online;
}
addEventListener("pagehide", () => { try { if (online) online.close(); if (hub && hub.closeAll) hub.closeAll(); } catch (e) {} });

// ───────── 판 진행 ─────────
let mode = "menu", m = null, mems = [], meIdx = 0, roster = null, acc = 0, lastT = 0, isClient = false, view = null, matchKind = "local", resultShown = false, endInfo = null;
let lastSkReady = true, clockShown = "", seenPeers = {};
function startLocal(seed) {
  const lo = save.lo, R = mulberry32((seed || Date.now()) % 1e9);
  const ro = [{ id: myId, name: save.name, team: 0, lo: Object.assign({}, lo, { sl: sailOf(shipKey(lo)) }), bot: AUTO, q: .8 }];
  const easyQ = save.matches < 2 ? .45 : save.matches < 5 ? .55 : .62;   // v2.4: 첫 2판은 쉬운 봇(0.45), 5판까지 중간(0.55), 이후 정상(0.62) — 첫 성공·재플레이 유도
  botRosterFill(ro, R, easyQ);
  // v2.9.5: noMapShop으로 대체 (beginMatch에서 설정)   // v2.9: 판 중 상점 비활성화 (?shop으로 복원 가능)
  beginMatch("local", seed || Math.floor(R() * 1e6), ro, 0, null);
}
function beginMatch(kind, seed, ro, me, mm) {
  matchKind = kind; roster = ro; meIdx = me; isClient = kind === "client"; resultShown = false; endInfo = null; seenPeers = {};
  if (kind === "local") { m = newMatch(seed, ro); mems = m.ships.map(() => ({})); view = m; if (FREE && save.inf && !AUTO) m.ships[me].inf = 1; }
  else if (kind === "host") { m = mm; view = m; }
  else { m = null; view = viewFromRoster(ro); }
  if (m && !TEST && !AUTO && !QS.has("shop")) { m.noMapShop = true; if (G3D_OK && G3D.setShopVisible) G3D.setShopVisible(false); }   // v2.9: 모든 경로에서 상점 비활성화 (2D+3D)
  while (fx.parts.length) fx.free.push(fx.parts.pop()); fx.pops = []; fx.rings = []; fx.cards = []; fx.glows = []; fx.wrecks = []; fx.wakes = {}; fx.aim = {}; fx.trails.clear(); fx.whist.clear(); acc = 0; perfA = []; fortTipDone = warnTipDone = moveTip2Done = false;
  { const s0 = view.ships[me]; CAM.flip = s0.team === 1; CAM.x = s0.x; CAM.y = s0.y + (CAM.flip ? 200 : -200); miniCache = null; const f = $("feed"); if (f) f.innerHTML = ""; }
  mode = "play"; $("ov").classList.remove("on", "show", "lo"); $("hud").hidden = false; $("sk").hidden = false; $("snd").hidden = false;  sndIcon(); dragT = 0; guideSaid = false; firstWin = false; handShow(!save.drag && !TEST && !AUTO);
  seaIdx = QS.has("sea") ? +QS.get("sea") | 0 : ((seed >>> 0) * 2654435761 >>> 0) % SEA2D.length; if (G3D_OK) G3D.setSea(seaIdx);   // v1.9 바다 테마: 판 시드로 골라 온라인도 같은 바다
  closeShop(); fx.slowT = 0; fx.slowK = 1; shopFirstOpen = true; magicSaid = false; shopTab = MAIN_TAB[ro[me].lo.w] === "mid" ? "short" : "mid"; pendBuy = null; shopPick = null; buyFx = null; goldAnim = null; cmpOpen = null; hudGold = -1; hudReadyShop = hudRec = null; hudSc = [-1, -1]; hudTrack = ""; fx.cols = []; fx.zaps = []; fx.ciws = []; fx.dmgT = {}; fx.chip = {}; fx.hmarks = []; shakeT = 0; fx.rails = []; fx.coil = {}; fx.strafes = []; fx.later = []; fx.pings = []; fx.flash = 0; fx.dark = 0; fx.darkT = 0; hudL = null; padsOn = null;
  const S = SHIPS[ro[me].lo.s]; $("skT").textContent = S.skn + (ro[me].lo.v && VARS[ro[me].lo.s].ch ? "×2" : ""); $("skIco").setAttribute("href", "#i-" + SKILL_ICON[S.sk]);
  save.matches++; persist();
  const ci = COMBOS.findIndex(c => c.s === ro[me].lo.s && c.w === ro[me].lo.w) + 1;
  emit("level_start", { level: ci, mode: kind === "local" ? "local" : "online", ship: ro[me].lo.s, weapon: ro[me].lo.w, humans: ro.filter(p => !p.bot).length, ver: VER });
  startIntro();
  if (!save.tips && !introT) showTip("move", MOVE_TIP_HTML, 8);
}
const SKILL_ICON = { dash: "zap", heal: "wrench", wall: "shield", dive: "eye-off", phase: "eye-off", volley: "flame", ram: "chevrons-up", strike: "target", jets: "jet", storm: "sparkles", nuke: "nuke", toma: "w-cruise", torp3: "w-torp", torp5: "w-torp", fleet: "wrench", ring8: "flame", depth: "w-mine", zig: "chevrons-up", bigshot: "target", yamato: "zap", fire2: "flame", burn2: "flame", dash2: "chevrons-up", ram2: "chevrons-up", rush2: "zap", jam2: "w-jam", beam2: "zap", swarm2: "jet" };

function shipAt(i) { return view && i >= 0 ? view.ships[i] : null; }
function nearMe(x, y) { const s = shipAt(meIdx); return s ? Math.max(0, 1 - Math.hypot(x - s.x, y - s.y) / 700) : .5; }
const sfxAt = {};
function sfxGate(key, ms) { const t = performance.now(); if (t - (sfxAt[key] || 0) < ms) return false; sfxAt[key] = t; return true; }
function onEv(k, d) {
  const meS = shipAt(meIdx), mine = d.by === meIdx && d.i !== -1 || (k === "hit" || k === "kill") && d.by === meIdx, onMe = d.i === meIdx;
  const near = nearMe(d.x || 0, d.y || 0);
  if (k === "fire") {
    if (d.i === -1) { const f = view.forts && view.forts[d.by]; if (f) { const I = ISL[FORT_ISLE[d.by]]; muzzle(f.x, f.y, I.h + 26, d.a || 0); } if (near > .2 && sfxGate("ffire", 160)) (d.w === "sh" ? SFX.gun : SFX.msl)(near * .45); return; }
    const s = shipAt(d.i); if (!s) return;
    if (d.sub && s.mods && s.mods.includes("mag")) magFx(s, d);   // v0.8 탄약 확장: 탄피가 튐
    if (d.w === "snipe") { railFx(s, d); return; }   // v0.6 레일건: 섬광 + 직선 잔상 + 반동 + 카메라 킥
    if (d.w === "laser") { const a = d.a || s.a, R = SHIPS[s.s].r * VS, x = s.x + Math.cos(a) * R * .7, y = s.y + Math.sin(a) * R * .7, z = LOOK[s.s].hh + 6;
      glow(x, y, z, 16, .18, d.i === meIdx || s.team === (meShip() || s).team ? "140,230,255" : "255,120,120"); glow(x, y, z, 7, .1, "255,255,255"); burst(x, y, z, 3, 4, { spd: 40, up: 20, life: .2, r: 1.2, cols: ["#ffffff", "#bff3ff"] });
      if (d.i === meIdx ? sfxGate("mylaser", 80) : near > .2 && sfxGate("laser", 140)) SFX.laser(d.i === meIdx ? .9 : near * .5); return; }
    if (d.w === "rkt") { const a = d.a || s.a, R = SHIPS[s.s].r * VS; for (let j = 0; j < 2; j++) muzzle(s.x + Math.cos(a) * R * .5, s.y + Math.sin(a) * R * .5, LOOK[s.s].hh + 5, a + (j - .5) * .3);
      if (d.i === meIdx ? sfxGate("myrkt", 80) : near > .2 && sfxGate("rkt", 120)) SFX.rkt(d.i === meIdx ? .9 : near * .5); return; }
    if (FIRE7[d.w]) { FIRE7[d.w](s, d, near); return; }   // v0.7 새 무기: 쏘는 순간(예고·발사) 연출 + 소리
    if (SUBW[d.w]) {   // 보조 무기: 작은 포구 빛 · 소리는 묶어서
      if (d.i === meIdx ? sfxGate("my" + d.w, 70) : near > .2 && sfxGate("fire" + d.w, 110)) SFX[d.w] && SFX[d.w](d.i === meIdx ? .8 : near * .5);
      if (d.w === "shot" || d.w === "snipe") { const a = d.a || s.a, R = SHIPS[s.s].r * VS; muzzle(s.x + Math.cos(a) * R * .6, s.y + Math.sin(a) * R * .6, LOOK[s.s].hh + 4, a); }
      return; }
    const a = d.a || s.a; fx.aim[d.i] = a;
    if (JUICE && !RMOT) fx.recoil[d.i] = Math.max(fx.recoil[d.i] || 0, RECOIL_GUN);   // 1.2 반동(#124): 모든 배, 쏜 방향 반대로 약 3px → 0.1초에 제자리
    if (d.i === meIdx) SFX[d.w] && SFX[d.w](1); else if (near > .15 && sfxGate("fire" + d.w, 90)) SFX[d.w] && SFX[d.w](near * .5);
    const L = LOOK[s.s], R = SHIPS[s.s].r * VS; muzzle(s.x + Math.cos(a) * R * .9, s.y + Math.sin(a) * R * .9, L.hh + 5, a);
    if (d.w === "msl" || d.w === "torp") part(s.x, s.y, L.hh, 1, { spd: 10, life: .8, r: 4, grow: 8, cols: ["#c9d2d8"] });
  }
  else if (k === "hit") {
    const col = onMe ? "#ff8a8a" : d.strong ? "#ffcf4d" : d.weak ? "#9fb3c8" : "#fff";
    if (JUICE && mine && !onMe) dmgPop(d);   // v0.9 내 탄 명중: 잦은 작은 피해는 0.4초 안에 한 숫자로 합쳐 크게(피해가 클수록 큰 글자)
    else if (mine || onMe) { if (d.d >= 1 || d.strong) pop(d.x, d.y, "−" + Math.round(d.d), col, d.strong); }   // 치명타(강한 상성)는 크게·노랗게(글자 접두 없음)
    const s = shipAt(d.i), z = s ? LOOK[s.s].hh + 3 : 6, small = d.w === "mg" || d.w === "shot" || d.w === "flame" || d.w === "drone" || d.w === "bomb";
    // v2.6 명중 이펙트: 흰 중심광(50-90ms) + 방향성 불꽃
    glow(d.x, d.y, z, small ? 10 : 16, .07, "255,255,255");   // 흰 중심 섬광(70ms)
    burst(d.x, d.y, z, (small ? 2 : d.strong ? 8 : 5) + (mine && !small ? 3 : 0), 4, { spd: 140, up: 80, life: .22, r: 1.4, cols: ["#fff6d0", "#ffd166", "#ff8a3d"] });   // 방향성 불꽃(150-250ms)
    if (JUICE && d.strong && !small) { ring(d.x, d.y, "rgba(255,207,77,.95)", 30, .3, 4); glow(d.x, d.y, z, 26, .14, "255,207,77"); }   // v1.0 상성 치명타: 금빛 고리
    if (d.w === "snipe") { glow(d.x, d.y, z, 16, .14, "200,240,255"); ring(d.x, d.y, "rgba(200,240,255,.9)", 18, .25, 3); burst(d.x, d.y, z, 5, 4, { spd: 170, up: 50, life: .3, r: 1.3, cols: ["#ffffff", "#bfe6ff", "#ffd166"] }); part(d.x, d.y, z, 1, { spd: 4, up: 16, life: .9, r: 3, grow: 6, g: -5, cols: ["#3a3f44"] }); }   // v0.8 레일건 관통
    if (!small) { burst(d.x, d.y, z, 2, 0, { spd: 20, up: 20, life: .3, r: 3, g: -20, cols: FIRE_C }); glow(d.x, d.y, z, 14, .08); }
    if (JUICE && mine && !onMe) { hitMark(d.x, d.y, z, d.strong);
      glow(d.x, d.y, z, d.d >= 6 ? 30 : 18, .08, "255,255,255"); if (d.d >= 4 || sfxGate("hring", 160)) ring(d.x, d.y, "rgba(255,255,255,.95)", d.d >= 6 ? 26 : 16, .18, 3);   // 맞은 배 흰 번쩍임
      if (d.d >= 6 && sfxGate("hstop", 220)) { fx.stop = Math.max(fx.stop, .045); kick(2, 90); } }   // 큰 한 방은 짧은 히트스톱
    if (onMe) { SFX.hurt(); kick(d.d >= 15 ? 6 : 4, d.d >= 15 ? 200 : 100); fx.edge = Math.min(1, .5 + d.d / 30); buzz(25); }
    else if (mine) SFX.hit(1, d.strong); else if (near > .3 && sfxGate("hit", 80)) SFX.hit(near * .5, false);
    if (d.wall) ring(d.x, d.y, "#7fe3ff", 26, .25);
  }
  else if (k === "kill") {
    const s = shipAt(d.i);
    explode(d.x, d.y, 4, 2.6); splash(d.x, d.y, 2.4, true); killFx(d.x, d.y, mine);
    if (JUICE && s) fx.wrecks.push({ x: d.x, y: d.y, s: d.s, team: d.team, t: 0, a: s.a, smoke: 0 });
    feedAdd(d.by, d.i, d.w);
    if (mine && !firstWin && !save.fs1) firstSuccess("첫 격침!", d.x, d.y);
    if (mine) { SFX.kill(); fx.stop = .06; kick(5, 260); if (GF) GF.scorePop($("gold"), "+" + ECON.kill, { color: "#ffcf4d" }); pop(d.x, d.y, "격침!", "#ffcf4d", true); buzz([15, 30, 15]); if (GF) GF.bump($(view.ships[meIdx].team === 0 ? "scB" : "scR"), 1.25); }
    else if (onMe) { SFX.boom(1); kick(6, 300); pop(d.x, d.y, "침몰", "#ff8a8a", true); buzz(60); }
    else if (near > .1) { SFX.boom(near * .7); if (near > .6) kick(3, 140); }
  }
  else if (k === "boom") {
    const kk = d.k;
    if (kk === "air") { fx.later.push({ t: d.d * .07, x: d.x, y: d.y, k: "air" }); return; }
    if (kk === "harp") { burst(d.x, d.y, 8, d.d === 2 ? 6 : 4, 4, { spd: 110, up: 40, life: .2, r: 1.3, cols: ["#ffffff", "#e9eef2", "#ffd166"] }); if (d.d === 2) { ring(d.x, d.y, "rgba(230,240,250,.85)", 22, .25, 3); if (near > .3 && sfxGate("harpHit", 80)) SFX.harpHit(Math.max(.4, near)); } return; }
    if (kk === "drone") { burst(d.x, d.y, 24, 3, 1, { spd: 10, up: 6, life: .8, r: 2.5, grow: 6, g: -2, cols: ["#d9dee3"] }); burst(d.x, d.y, 24, 3, 4, { spd: 70, life: .2, r: 1.2, cols: ["#ffd166"] }); return; }
    if (kk === "plasma") { const big = d.d === 2; glow(d.x, d.y, 9, big ? 30 : 18, big ? .25 : .15, "190,120,255"); glow(d.x, d.y, 9, big ? 12 : 7, .1, "255,255,255"); ring(d.x, d.y, "rgba(205,160,255,.9)", big ? 34 : 18, .35, 3); burst(d.x, d.y, 9, big ? 7 : 4, 4, { spd: 120, up: 50, life: .3, r: 1.5, cols: ["#ffffff", "#d8b8ff", "#a77bff"] }); if (big && near > .3 && sfxGate("plasmaHit", 80)) SFX.zap(Math.max(.4, near)); return; }
    if (kk === "atorp") { explode(d.x, d.y, 2, 1.2); splash(d.x, d.y, 2); fxCard(d.x, d.y, "fx_splash", 1.4, .9); if (near > .3 && sfxGate("boom", 90)) SFX.boom(near * .5); return; }
    if (kk === "cruise" && d.tm) { explode(d.x, d.y, 4, 2.6); splash(d.x, d.y, 2.4, true); ring(d.x, d.y, "rgba(255,190,90,.95)", 70, .5, 5); glow(d.x, d.y, 12, 46, .35, "255,170,80"); SFX.boom(Math.max(.5, near)); if (near > .4) kick(6, 240); return; }   // v1.7 토마호크 명중
    if (kk === "cruise") { explode(d.x, d.y, d.d === 2 ? 6 : 14, 1.5); if (near > .2 && sfxGate("boom", 90)) SFX.boom(near * .7); if (near > .7 && d.d === 2) kick(3, 140); return; }
    if (kk === "howz") { if (d.d === 1) { explode(d.x, d.y, 8, 1.2); } else { explode(d.x, d.y, 4, d.d === 2 ? 1.8 : 1.2); splash(d.x, d.y, 2.4); ring(d.x, d.y, "rgba(255,230,180,.8)", SUBW.howz.rad * 1.6, .5, 4); } if (near > .1) SFX.boom(near * .8); if (near > .6) kick(4, 180); return; }
    if (kk === "jet") { part(d.x, d.y, 40, 1, { spd: 6, life: .8, r: 3, grow: 6, cols: ["#eef3f7"] }); return; }
    if (kk === "ram") { explode(d.x, d.y, 6, 1.4); ring(d.x, d.y, "rgba(255,190,90,.9)", 40, .35, 4); SFX.ram(); if (near > .6) kick(5, 200); return; }
    if (kk === "gun" || kk === "sh" || kk === "arc" || kk === "vol" || kk === "storm" || kk === "bomb") { if (d.d === 1) { burst(d.x, d.y, 10, 4, 1, { spd: 14, up: 20, life: .8, r: 3, grow: 6, cols: ["#8a7a62", "#6f6656"] }); burst(d.x, d.y, 10, 3, 4, { spd: 90, up: 50, life: .2, r: 1.2, cols: ["#ffd166"] }); } else if (d.d === 2) explode(d.x, d.y, 4, kk === "sh" ? 1.3 : 1); else { // v2.6 물 빗나감: 차가운 물기둥 + 얇은 물결 고리(선체 명중과 색·모양 구분, 흔들림 없음)
        col(d.x, d.y, 15 * (kk === "sh" ? 1.5 : kk === "arc" ? 1.8 : 1), 2.5, .7);
        burst(d.x, d.y, 2, 4, 2, { spd: 16, up: 100, life: .8, r: 1.5, cols: ["#d8f0ff", "#a9d8f5", "#ffffff"] });
        ring(d.x, d.y, "rgba(200,230,250,.7)", 18, .5, 2); }   // 차가운 물결 고리
      if (near > .5 && sfxGate("splash", 70)) (d.d === 2 ? SFX.boom(near * .35) : SFX.splash()); }
    else if (kk === "mine") { explode(d.x, d.y, 2, 1.8); splash(d.x, d.y, 2.6); ring(d.x, d.y, "#ffcf4d", MINE.rad, .3); if (near > .1) SFX.boom(near * .8); if (near > .7) kick(4, 160); }
    else { explode(d.x, d.y, kk === "torp" ? 2 : 10, kk === "torp" ? 1.4 : 1); if (kk === "torp") { splash(d.x, d.y, 1.8); fxCard(d.x, d.y, "fx_splash", 1.3, .9); } if (near > .3 && sfxGate("boom", 90)) SFX.boom(near * .5); }
  }
  else if (k === "splash") { splash(d.x, d.y, 1); if (near > .7) SFX.splash(); }
  else if (k === "fizz") { splash(d.x, d.y, .7); }
  else if (k === "skill" && (d.two && d.i === meIdx && ultFlash(), skillAura(shipAt(d.i), d.sk, d.i === meIdx, d.two), LSK[d.sk])) legFx(d, near);   // v1.9 내 필살기: 화면 테두리 번쩍
  else if (k === "skill") { const s = shipAt(d.i); if (d.i === meIdx) SFX.skill(d.sk); if (s) { ring(s.x, s.y, d.sk === "heal" ? "#7dff9a" : d.sk === "wall" ? "#7fe3ff" : d.sk === "dive" ? "#9fb3c8" : "#ffcf4d", 34, .4); if (d.sk === "dive") splash(s.x, s.y, 1.4); } if (d.sk === "heal" && s) pop(s.x, s.y, "+" + SKILL.heal.hp, "#7dff9a", d.i === meIdx); }
  else if (k === "respawn") { if (d.i === meIdx) { SFX.respawn(); if (!shopOn && $("pads")) { $("pads").hidden = false; padsOn = true; $("game").classList.add("pads"); } } }   // v1.6 다시 출항 때 패드 복구
  else if (k === "crate") { const s = shipAt(d.i); ring(d.x, d.y, "#ffcf4d", 30, .4); burst(d.x, d.y, 6, 6, 4, { spd: 60, up: 80, life: .4, r: 1.6, cols: ["#ffe08a", "#fff"] });
    if (d.w === "gold" || d.w === "elite") { ring(d.x, d.y, "#ffcf4d", 70, .6, 4); glow(d.x, d.y, 20, 40, .3, "255,214,110"); const me = meShip(), mine2 = me && s && s.team === me.team; banner(`${I(d.w === "gold" ? "coins" : "star")}${mine2 ? "중앙 보급 확보" : "적이 중앙 보급 확보"}`, mine2 ? "b" : "r", 1500); }
    if (d.i === meIdx) { SFX.crate(); pop(d.x, d.y, d.w === "rep" ? "+" + CRATE.rep : d.w === "gold" ? "+" + CENTER.gold : d.w === "elite" ? "정예" : "연사", d.w === "rep" ? "#7dff9a" : "#ffcf4d", true); if (d.w === "gold" && GF) GF.scorePop($("gold"), "+" + CENTER.gold, { color: "#ffcf4d" }); if (GF) GF.scorePop($("gold"), "+" + ECON.crate, { color: "#ffcf4d" }); } else if (s && near > .4) SFX.ready(); }
  else if (k === "cap") { const f = view.forts[d.by]; ring(d.x, d.y, TEAMC[d.d], FORT.cap, .7, 4); burst(d.x, d.y, 40, 8, 4, { spd: 80, up: 120, life: .5, r: 1.6, cols: ["#fff", TEAMC[d.d]] });
    feedAdd(-1, -1, "cap", d.d); const myT = meS ? meS.team : 0;
    { const i = d.by, mine2 = d.d === myT, en = i === (myT === 0 ? 3 : 1), own = i === (myT === 0 ? 1 : 3);
      banner(`${UI.icon("flag")}${mine2 ? (i === 2 ? "중앙 거점 확보" : en ? "적 전초 확보" : HOME.includes(i) ? "적 기지 점령!" : "거점 탈환") : (i === 2 ? "중앙 거점 상실" : own ? "전초 상실" : HOME.includes(i) ? "기지 상실" : "거점 상실")}`, mine2 ? "b" : "r");
      if (!mine2 && own) setTimeout(() => { if (mode === "play") showTip("home", `${UI.icon("shield")}기지를 지켜요`, 3); }, 1700); }
    if (d.d === myT) { SFX.cap(); if (GF) GF.scorePop($("gold"), "+" + ECON.cap, { color: "#ffcf4d" }); } else SFX.lose1();
    if (JUICE) { glow(d.x, d.y, 40, 70, .4, d.d === myT ? "120,190,255" : "255,120,110"); burst(d.x, d.y, 30, 14, 4, { spd: 50, up: 220, life: .9, r: 2, g: 60, cols: ["#ffffff", TEAMC[d.d], "#ffe08a"] }); if (HOME.includes(d.by)) slowMo(.9, .35); } }
  else if (k === "neut") { ring(d.x, d.y, "#ffffff", FORT.cap, .5, 2); }
  else if (k === "reinforce") { for (let t = 0; t < 2; t++) burst(720, t === 0 ? AH - 90 : 90, 24, 10, 5, { spd: 60, up: 80, life: .6, r: 2.2, cols: [TEAMC[t], "#fff"] }); feedAdd(-1, -1, "reinforce", null); }
  else if (k === "minion") { feedAdd(-1, -1, "minion", null); }   // v1.5
  else if (k === "boss") { for (let t = 0; t < 2; t++) burst(AW / 2, t === 0 ? AH - 110 : 110, 36, 12, 8, { spd: 80, up: 100, life: .8, r: 3, cols: [TEAMC[t], "#fff", "#ffcf4d"] }); feedAdd(-1, -1, "boss", null); }   // v1.6
  else if (k === "shop") onShopEv(d);
  else if (k === "push") { banner(`${UI.icon("flame")}최후 돌격 · 잠김 해제`, "n", 2200); SFX.cap(); }
  else if (k === "pop") {   // Chaff Decoy: 플레어(밝은 불꽃이 위로 솟았다 떨어짐) + 은빛 채프 구름
    burst(d.x, d.y, 10, 7, 4, { spd: 55, up: 110, life: .9, r: 1.5, g: 140, cols: ["#fff4d6", "#ffd27a", "#ffb04a"] }); burst(d.x, d.y, 12, 4, 1, { spd: 20, up: 20, life: 1.2, r: 4, grow: 8, g: -3, cols: ["#d9dee3", "#c3cad0"] });
    glow(d.x, d.y, 14, 12, .12, "255,225,170"); if (d.i === meIdx || near > .4) SFX.pop(); }
  else if (k === "aa") {   // CIWS: 배에서 미사일까지 예광탄 줄기 + 공중 폭발
    const sh0 = shipAt(d.i); if (sh0 && JUICE) fx.ciws.push({ x1: sh0.x, y1: sh0.y, x2: d.x, y2: d.y, t: 0 });
    burst(d.x, d.y, 14, 5, 4, { spd: 90, up: 40, life: .25, r: 1.4, cols: ["#fff6c8", "#ffd166"] }); part(d.x, d.y, 15, 1, { spd: 6, up: 6, life: .8, r: 3, grow: 6, g: -2, cols: ["#4a5056"] }); glow(d.x, d.y, 14, 10, .08, "255,230,160"); if (d.i === meIdx || near > .4) SFX.aa(); }
  else if (k === "zap") { const t = shipAt(d.i); if (t) { if (JUICE) fx.zaps.push({ x1: d.x, y1: d.y, x2: t.x, y2: t.y, t: 0 }); glow(t.x, t.y, 10, 14, .15, "150,200,255"); burst(t.x, t.y, 10, 3, 4, { spd: 70, up: 30, life: .2, r: 1.2, cols: ["#e6f3ff", "#9fd0ff"] }); } if (sfxGate("zap", 60)) SFX.zap(Math.max(.3, near)); }
  else if (k === "clam") { ring(d.x, d.y, "rgba(190,150,255,.8)", SUBW.clam.rad, .5, 3); splash(d.x, d.y, 1, true); if (near > .3) SFX.clam(near); }
  else if (k === "bounty") { const s = shipAt(d.i); if (s && meS && s.team !== meS.team) UI.toast(`${SHIPS[s.s].n} 현상금!`, 1500, "top"); }
  else if (k === "bountyGet") { if (d.i === meIdx) { pop(d.x, d.y, "+" + d.d, "#ffcf4d", true); if (GF) GF.scorePop($("gold"), "+" + d.d, { color: "#ffcf4d" }); } }
  else if (k === "strafe") { const t = shipAt(d.i); if (t && JUICE) fx.strafes.push({ x1: d.x, y1: d.y, x2: t.x, y2: t.y, t: 0, z: d.d ? 24 : 44 }); if (t) burst(t.x, t.y, 8, 3, 4, { spd: 80, up: 30, life: .2, r: 1.2, cols: ["#fff6c8", "#ffd166"] }); if (near > .3 && sfxGate("strafe", 90)) SFX.mg(near * .8); }
  else if (k === "split") { glow(d.x, d.y, 40, 24, .18, "255,220,150"); glow(d.x, d.y, 40, 9, .08, "255,255,255"); burst(d.x, d.y, 40, 6, 4, { spd: 90, up: 20, life: .3, r: 1.4, cols: ["#fff6c8", "#ffd166"] }); part(d.x, d.y, 42, 1, { spd: 6, life: 1, r: 4, grow: 8, g: -2, cols: ["#4a5056"] }); if (near > .2 && sfxGate("split", 80)) SFX.split(Math.max(.4, near)); }
  else if (k === "jammed") { burst(d.x, d.y, 14, 3, 4, { spd: 80, up: 20, life: .2, r: 1.2, cols: ["#ffffff", "#ffe0a0"] }); glow(d.x, d.y, 14, 9, .1, "255,220,160"); if (near > .2 && sfxGate("jammed", 90)) SFX.jammed(Math.max(.4, near)); }
  else if (k === "ping") { ring(d.x, d.y, "rgba(110,255,220,.95)", SUBW.sonar.rng, .9, 4); ring(d.x, d.y, "rgba(200,255,240,.7)", SUBW.sonar.rng * .6, .7, 2); glow(d.x, d.y, 10, 20, .2, "120,255,220"); fx.pings.push({ x: d.x, y: d.y, t: 0 }); }
  else if (k === "repdone") { const s = shipAt(d.i); ring(d.x, d.y, "rgba(125,255,154,.85)", 30, .45, 3); burst(d.x, d.y, 14, 5, 4, { spd: 40, up: 60, life: .5, r: 1.5, g: -10, cols: ["#7dff9a", "#c8ffd4", "#ffffff"] });
    if (s && meS && s.team === meS.team && (d.i === meIdx || d.by === meIdx)) { pop(d.x, d.y, "+" + d.d, "#7dff9a", d.i === meIdx); if (d.i === meIdx) SFX.heal(); } }
  else if (k === "nukeBoom") nukeFx(d, near);
  else if (k === "mod") modFx(d, near);
  else if (k === "post" && meS && d.d === meS.team && !meS.dead && Math.hypot(meS.x - d.x, meS.y - d.y) < POST.r + 40 && !firstWin && !save.fs1) { firstSuccess("첫 점령! 크레딧 들어와요", d.x, d.y); onEv("post2", d); }
  else if (k === "post" || k === "post2") { ring(d.x, d.y, TEAMC[(meShip() || { team: 0 }).team === d.d ? 0 : 1], POST.r, .6, 3); burst(d.x, d.y, 12, 8, 4, { spd: 60, up: 90, life: .5, r: 1.5, cols: ["#ffe08a", "#fff"] });
    const me = meShip(); if (me && me.team === d.d) { if (near > .2) SFX.cap(); pop(d.x, d.y, "+수입", "#ffcf4d", true); } else if (near > .3) SFX.lose1(); }
  else if (k === "cenWarn") { banner(`${I("gift")}중앙 보급 ${CENTER.warn}초 뒤`, "n", 1800); SFX.tick(); }
  else if (k === "cen") { banner(`${I("crown")}중앙 보급 도착`, "n", 2000); SFX.cen(); ring(d.x, d.y, "#ffcf4d", 80, .8, 5); glow(d.x, d.y, 30, 60, .5, "255,214,110"); burst(d.x, d.y, 20, 16, 4, { spd: 70, up: 160, life: .8, r: 2, cols: ["#fff6c8", "#ffcf4d"] }); splash(d.x, d.y, 2); }
  else if (k === "ot") { showTip("ot", `${UI.icon("flame")}연장 · 다음 득점이 승리`, 3); SFX.tick(); }
}
function evFromSnap(a) { const K = a[0]; return [K, { x: a[1], y: a[2], i: a[3] < 0 ? -1 : a[3], by: a[4], d: a[5], w: a[6], sk: a[6], k: a[6], strong: a[7] === 1, weak: a[7] === 2, s: a[3] >= 0 && view.ships[a[3]] ? view.ships[a[3]].s : "cr", team: a[3] >= 0 && view.ships[a[3]] ? view.ships[a[3]].team : 0 }]; }

// 격침 소식(오른쪽 위, 최대 3줄, 3.5초): 아이콘 먼저, 배 이름만
function feedAdd(by, i, w, team) {
  const el = $("feed"); if (!el || !view) return;
  const nm = s => s ? (!s.bot && matchKind !== "local" ? esc(s.name || "") : shipName(s.s, s.v)) : "";
  const A = shipAt(by), B = shipAt(i), myT = view.ships[meIdx] ? view.ships[meIdx].team : 0;
  let html;
  if (w === "reinforce") html = `${I("rocket")}<span style="color:#ffcf4d">양 진영 지원 전함 출격!</span>`;
  else if (w === "minion") html = `${I("zap")}<span style="color:#89cff0">초계정 웨이브!</span>`;
  else if (w === "boss") html = `${I("skull")}<span style="color:#ffcf4d">기함 야마토 출격!</span>`;
  else if (w === "cap") html = `<i class="g-dot ${team === 0 ? "b" : "r"}"></i>${I("flag")}<span>${team === myT ? "우리" : "적"} 거점 점령</span>`;
  else html = A ? `<i class="g-dot ${A.team === 0 ? "b" : "r"}"></i><span${by === meIdx ? ' class="me"' : ""}>${nm(A)}</span>${I("target")}<span${i === meIdx ? ' class="me"' : ""}>${nm(B)}</span><i class="g-dot ${B && B.team === 0 ? "b" : "r"}"></i>`
    : `${I(w === "sh" ? "triangle-alert" : "flag")}<span${i === meIdx ? ' class="me"' : ""}>${nm(B)}</span><i class="g-dot ${B && B.team === 0 ? "b" : "r"}"></i>`;
  const d = document.createElement("div"); d.className = "g-fd"; d.innerHTML = html; el.prepend(d);
  while (el.children.length > 3) el.lastChild.remove();
  setTimeout(() => d.remove(), 3500);
}

let perfA = [], perfDone = false, fpsEma = 60;
// v0.9 기준 v2 성능: '화질 가볍게'는 그림자를 끄므로 셰이더를 모두 다시 만든다(소프트웨어 GPU 2.4초 멈춤 — v0.8 은 판 7초쯤 켜졌다).
//   그래서 바꾸기는 판 소개(출항 연출·VS·3·2·1, 판 시간 멈춤) 동안에만 한다. 판이 돌고 있으면 셰이더를 건드리지 않는 것만(입자 줄이기·3D 해상도) 하고 다음 판부터 가볍게
function perfWatch(dt, force) {
  if (dt > 0) fpsEma += (1 / dt - fpsEma) * .05;
  if (perfDone || (TEST && !force) || QS.has("hq") || mode !== "play") return;
  const intro = introT > 0;
  perfA.push(dt); if (perfA.length < (intro ? 45 : 120)) return;
  const s = perfA.slice().sort((a, b) => a - b), med = s[s.length >> 1]; perfA = [];
  if (!LITE && med > .022) {          // 약 45fps 아래 → 가볍게
    if (intro) { setLite(1); UI.toast("화질 가볍게", 1300, "top"); }
    else { save.lite = 1; persist(); PART_MAX = PART_LO; while (fx.parts.length > PART_MAX) fx.free.push(fx.parts.pop()); if (!LOWRES) { LOWRES = true; resize(); } perfDone = true; } }
  else if (LITE && med > .03) { perfDone = true; LOWRES = true; resize(); }               // 가볍게도 33fps 아래 → 3D 해상도 더 낮춤(이번 방문만)
  else if (LITE && !intro) perfDone = true;
}
function setLite(v) { LITE = !!v; save.lite = v ? 1 : 0; persist(); PART_MAX = LITE ? PART_LO : PART_HI; while (fx.parts.length > PART_MAX) fx.free.push(fx.parts.pop()); if (G3D_OK) G3D.setLite(LITE); resize(); }

// 그리기 보간 (2026-12-01): 시뮬레이션은 30Hz 고정 걸음, 화면은 60~120Hz → 걸음이 없는 프레임에 배·탄이 멈춰 보이고(끊김) 카메라만 미끄러졌다.
//   걸음 직전 위치를 기억해 두고, 그리는 동안만 '직전 ↔ 지금'을 acc/DT 비율로 이어 그린 뒤 되돌린다(판정·상태·온라인 규약은 그대로, 화면은 최대 한 걸음 늦게)
function keepPrev(mm) { if (!mm) return; for (const s of mm.ships) { s._px = s.x; s._py = s.y; s._pa = s.a; s._pd = s.dead > 0; } for (const p of mm.proj) { p._px = p.x; p._py = p.y; p._pu = p.u; p._ok = 1; } }
let ipOn = false;
function interpBegin(v, u) {
  if (!v || ipOn) return; ipOn = true; u = clamp(u, 0, 1);
  for (const s of v.ships) { s._tx = s.x; s._ty = s.y; s._ta = s.a;
    if (s._px == null || s.dead > 0 || s._pd || hyp(s.x - s._px, s.y - s._py) > 60) continue;   // 부활 순간 이동은 잇지 않는다
    s.x = s._px + (s.x - s._px) * u; s.y = s._py + (s.y - s._py) * u; let d = s.a - s._pa; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; s.a = s._pa + d * u; }
  for (const p of v.proj) { p._tx = p.x; p._ty = p.y; p._tu = p.u; if (!p._ok) continue;
    p.x = p._px + (p.x - p._px) * u; p.y = p._py + (p.y - p._py) * u; if (p.lob) p.u = p._pu + (p.u - p._pu) * u; }
}
function interpEnd(v) {
  if (!v || !ipOn) return; ipOn = false;
  for (const s of v.ships) { s.x = s._tx; s.y = s._ty; s.a = s._ta; }
  for (const p of v.proj) { p.x = p._tx; p.y = p._ty; p.u = p._tu; }
}
let frameN = 0, menuDrawn = false, hudB = 52, warmShown = -1;
// v0.9 3D 준비 막대(메뉴·출전 준비 위쪽 얇은 줄): 셰이더를 뒤에서 데우는 동안만. 눌러도 되고, 판 소개 동안 마저 끝난다
function warmBar() { const v = G3D_OK && mode !== "play" ? G3D.warm() : 1, k = v >= 1 ? 1 : Math.round(v * 20) / 20; if (k === warmShown) return; warmShown = k; const b = $("warmBar"); if (!b) return; b.hidden = k >= 1; b.style.setProperty("--w", (k * 100).toFixed(0) + "%"); }
function loop(t) {
  const dtR = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t; frameN++;
  hudB = hudBottom();   // DOM 을 고치기 전에 한 번만 읽는다(그리는 중에 읽으면 강제 레이아웃)
  if (online) online.tick(dtR);
  if (mode === "play") {
    perfWatch(dtR);
    if (stick.on && !save.drag) dragTick(dtR);
    if (introT > 0) introTick(dtR);
    if (introT > 0 && matchKind !== "client") acc = 0;   // 판 소개(VS 3·2·1) 동안 판 멈춤
    else if (fx.stop > 0) fx.stop -= dtR;
    else if (matchKind === "local") {
      if (fx.slowT > 0) { fx.slowT -= dtR; acc += dtR * (fx.slowK || 1); } else acc += dtR;
      let stepCount = 0;
      while (acc >= DT && stepCount < STEP_MAX) { acc -= DT; keepPrev(m); const mine = AUTO ? botInput(m, m.ships[meIdx], mems[meIdx]) : myInput(); const inp = m.ships.map((s, i) => i === meIdx ? mine : botInput(m, s, mems[i])); step(m, inp, onEv); if (m.over) break; }
      if (m.over) finishMatch({ win: m.win, score: m.score.slice(), h: null });
    } else if (matchKind === "host") {
      acc += dtR;
      while (acc >= DT && online && online.match) { acc -= DT; keepPrev(online.match.m); const mm = online.hostStep(myInput(), onEv); if (!mm || mm.over) break; }
    } else if (matchKind === "client" && online && online.match) {
      online.clientInput(myInput());
      const M = online.match;
      for (const sn of M.snaps) if (!sn.played) { sn.played = true; (sn.ev || []).forEach(a => { const [k, d] = evFromSnap(a); onEv(k, d); }); }
      online.clientView(view);
    }
    hud(dtR); shopTick();
  }
  if (tipT > 0) { tipT -= dtR; if (tipT <= 0) hideTip(); }
  const live = mode === "play" || !$("ov").classList.contains("on");
  if (live) {
    fxStep(fx.slowT > 0 && mode === "play" ? dtR * Math.max(.45, fx.slowK || 1) : dtR);
    const ip = mode === "play" && (matchKind === "local" || matchKind === "host") && view === m && m;
    if (ip) interpBegin(view, acc / DT);
    if (view && !cineOn) { const me = view.ships[meIdx]; if (me && !me.dead) camFollow(CAM, me, dtR); }
    const cineMv = cineOn && view && mode === "play" && cineOffset(1);   // v0.8 첫 등장 씬: 출항(그릴 때만 위치를 물림)
    let sx = 0, sy = 0; if (shakeT > 0) { shakeT -= dtR; const k = Math.max(0, shakeT / shakeDur) * shakeAmp / CAM.s0; sx = (Math.random() * 2 - 1) * k; sy = (Math.random() * 2 - 1) * k; CAM.x += sx; CAM.y += sy; }   // 카메라 흔들림
    try { draw(t / 1000, dtR); } finally { if (cineMv) cineOffset(-1); if (ip) interpEnd(view); CAM.x -= sx; CAM.y -= sy; }
    menuDrawn = false;
  } else if (frameN < 3 && mode !== "play") { /* v0.9 첫 두 프레임은 3D 를 건너뛰어 메뉴(DOM)를 먼저 보여 준다 — 첫 셰이더 준비가 첫 화면을 막지 않게 */ }
  else if (showKey) { fxStep(dtR); resetT(ctx); ctx.clearRect(0, 0, VW, VH); G3D.showcase({ key: showKey, T: t / 1000, dt: dtR, y: showY, x: showX, fx, vw: VW, vh: VH, sl: sailOf(shipKey(save.lo)) }); }
  else if (!menuDrawn) { menuScene(); menuDrawn = !G3D_OK || G3D.warm() >= 1; }
  warmBar();
  requestAnimationFrame(loop);
}
function fxStep(dt) {
  for (let i = fx.parts.length - 1; i >= 0; i--) { const p = fx.parts[i]; p.life -= dt;
    if (p.life <= 0 || (p.z < -1 && (p.k === 2 || p.k === 3))) { fx.parts[i] = fx.parts[fx.parts.length - 1]; fx.parts.pop(); fx.free.push(p); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= p.g * dt; const dr = p.k === 1 ? .97 : .94; p.vx *= dr; p.vy *= dr; p.r += p.grow * dt; }
  fx.rings = fx.rings.filter(r => (r.t += dt) < r.dur); fx.cards = fx.cards.filter(r => (r.t += dt) < r.dur); fx.glows = fx.glows.filter(g => (g.t += dt) < g.dur); fx.pops = fx.pops.filter(p => (p.t += dt) < (p.big ? 1.1 : .8));
  fx.wrecks = fx.wrecks.filter(w => { w.t += dt; w.smoke -= dt; if (w.smoke <= 0 && w.t < 2) { w.smoke = .12; part(w.x + (Math.random() - .5) * 10, w.y + (Math.random() - .5) * 10, 4, Math.random() < .3 ? 0 : 1, { spd: 6, up: 24, life: 1.1, r: 4, grow: 8, g: -10, cols: Math.random() < .3 ? FIRE_C : SMOKE_C }); } return w.t < 2.4; });
  fx.edge = Math.max(0, fx.edge - dt * 2.5); for (const k in fx.recoil) fx.recoil[k] = Math.max(0, fx.recoil[k] - dt * 6); if (fx.hmarks.length) fx.hmarks = fx.hmarks.filter(h => (h.t += dt) < HMARK_T);
  if (fx.cols.length) fx.cols = fx.cols.filter(c => (c.t += dt) < c.dur); if (fx.zaps.length) fx.zaps = fx.zaps.filter(z => (z.t += dt) < .3); if (fx.ciws.length) fx.ciws = fx.ciws.filter(z => (z.t += dt) < .28);
  if (fx.rails.length) fx.rails = fx.rails.filter(r => (r.t += dt) < r.dur); if (fx.strafes.length) fx.strafes = fx.strafes.filter(z => (z.t += dt) < .18);
  if (fx.later.length) laterStep(dt); fx.flash = Math.max(0, fx.flash - dt * 7); if (fx.darkT > 0) { fx.darkT -= dt; fx.dark = Math.min(.5, fx.dark + dt * 1.5); } else fx.dark = Math.max(0, fx.dark - dt * 1.2);
  // v0.6: 레일건 충전 = 선체를 따라 뱃머리로 달리는 푸른 빛(모을수록 빠르고 밝게) · 수리 도크 = 초록 빛 방울 · 유령화 = 녹빛 안개 · 충각 = 뱃머리 물보라 · 레이저 맞는 곳 = 지지는 불꽃·그을음
  if (JUICE && view && mode === "play" && dt > 0) for (const s of view.ships) { if (s.dead) continue; const R = SHIPS[s.s].r * VS, z = LOOK[s.s].hh + 3;
    if (s.chg > 0 && s.sec === "snipe" && Math.random() < dt * (6 + 22 * Math.min(1, s.chg / SUBW.snipe.chg))) { const u = Math.random(), off = (u - .5) * 2 * R; part(s.x + Math.cos(s.a) * off, s.y + Math.sin(s.a) * off, z, 4, { spd: 6, up: 6, life: .3, r: 1.3 + s.chg / SUBW.snipe.chg, g: 0, cols: ["#bff0ff", "#7fd0ff", "#ffffff"] }); if (s.i === meIdx && Math.random() < dt * 4) SFX.charge(Math.min(1, s.chg / SUBW.snipe.chg)); }
    if (s.L && !s.dive && Math.random() < dt * (LITE ? 3 : 7)) { const a = Math.random() * 6.283; part(s.x + Math.cos(a) * R * .7, s.y + Math.sin(a) * R * .7, z, 4, { spd: 4, up: 26, life: .8, r: 1.4, g: -4, cols: s.L === "black" ? ["#ff6a3d", "#ffd166"] : s.L === "nuke" ? ["#b6ff6a", "#eaffc8"] : s.L === "ghost" ? ["#9be8c6", "#e9fff5"] : ["#ffd166", "#fff4c2"] }); }   // v1.0 전설 배: 반짝이는 불티
    if (s.rep && Math.random() < dt * 8) part(s.x + (Math.random() - .5) * R, s.y + (Math.random() - .5) * R, z, 4, { spd: 4, up: 30, life: .7, r: 1.6, g: -10, cols: ["#7dff9a", "#c8ffd4"] });
    if (s.ph && Math.random() < dt * 10) part(s.x + (Math.random() - .5) * R * 1.6, s.y + (Math.random() - .5) * R * 1.6, 4, 1, { spd: 6, up: 8, life: .9, r: 4, grow: 6, g: -2, cols: ["#bff5d8", "#9be8c6"] });
    if (s.ram && Math.random() < dt * 30) part(s.x + Math.cos(s.a) * R * 1.2, s.y + Math.sin(s.a) * R * 1.2, 2, 2, { spd: 40, up: 60, life: .45, r: 1.8, cols: WATER_C });
    // v0.8 모듈: 추진기 과급 = 뒤 분사·물보라 · 화재 진압 = 불·감속·끌림이 걸리면 흰 소화 안개 · 보호막 = 둘레 빛 조각 · 소나 부표 = 내 배 둘레 3초마다 잔잔한 파동
    if (s.ob && Math.random() < dt * 40) part(s.x - Math.cos(s.a) * R, s.y - Math.sin(s.a) * R, z, Math.random() < .5 ? 4 : 2, { spd: 30, up: 30, life: .3, r: 1.6, cols: ["#ffd27a", "#ff9a3d", "#eaf6ff"] });
    if (s.mods && (s.burn || s.slow || s.tow) && s.mods.includes("foam") && Math.random() < dt * 14) part(s.x + (Math.random() - .5) * R, s.y + (Math.random() - .5) * R, z + 2, 1, { spd: 10, up: 26, life: .7, r: 3, grow: 7, g: -6, cols: ["#ffffff", "#e8f4ff"] });
    if (s.shb && Math.random() < dt * 16) { const a = Math.random() * 6.283; part(s.x + Math.cos(a) * R * 1.6, s.y + Math.sin(a) * R * 1.6, z, 4, { spd: 4, up: 14, life: .5, r: 1.3, g: 0, cols: ["#ffffff", "#bff3ff"] }); }
    if (s.i === meIdx && s.mods && s.mods.includes("buoy") && (fx.buoyT = (fx.buoyT || 0) - dt) <= 0 && (fx.buoyT = 3)) ring(s.x, s.y, "rgba(110,255,220,.35)", MODS.buoy.far, 1.2, 2); }
  if (JUICE && view && mode === "play" && dt > 0) for (const p of view.proj) if (p.k === "laser" && p.tx != null && Math.random() < dt * 30) { part(p.tx, p.ty, 6, 4, { spd: 70, up: 50, life: .25, r: 1.3, cols: ["#ffffff", "#ffe08a", "#ff9f3d"] }); if (Math.random() < .3) part(p.tx, p.ty, 7, 1, { spd: 5, up: 14, life: .9, r: 3, grow: 6, g: -6, cols: ["#3a3f44", "#55595e"] }); }
  if (fx.pings.length) fx.pings = fx.pings.filter(q => (q.t += dt) < 1);
  // v0.7: 화염방사기 부채꼴 불꽃 · 불붙은 배 · 연막 구름 · 플라스마 꼬리(가볍게면 절반)
  if (JUICE && view && mode === "play" && dt > 0) { const k = LITE ? .5 : 1, F = SUBW.flame;
    for (const p of view.proj) {
      if (p.k === "flame") { const o = shipAt(p.o != null ? p.o : -1) || p, a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), n = Math.random() < dt * 70 * k ? 2 : 0, z = LOOK[(o.s || "cr")].hh + 3;
        for (let j = 0; j < n; j++) { const u = Math.pow(Math.random(), .7), aa = a + (Math.random() - .5) * 2 * F.cone * u, r = 10 + u * F.rng; part(p.x + Math.cos(aa) * r, p.y + Math.sin(aa) * r, z + u * 4, u > .75 ? 1 : 0, u > .75 ? { spd: 8, up: 18, life: .7, r: 4, grow: 8, g: -8, cols: SMOKE_C } : { spd: 14, up: 24, life: .22 + u * .2, r: 2.5 + u * 4.5, g: -30, cols: u < .25 ? ["#fff4c2", "#ffe08a"] : FIRE_C }); } }
      else if (p.k === "smoke" && Math.random() < dt * 9 * k) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * SUBW.smoke.rad * .85; part(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 6, 1, { spd: 5, up: 6, life: 1.8, r: 9, grow: 9, g: -2, cols: ["#e4e8eb", "#cfd5da", "#b9c0c6"] }); }
      else if (p.k === "cruise" && p.tm) { const tl = p._tl || (p._tl = { x: p.x, y: p.y }); if (hyp(p.x - tl.x, p.y - tl.y) > (LITE ? 14 : 8)) { tl.x = p.x; tl.y = p.y; part(p.x, p.y, 22, 1, { spd: 3, up: 4, life: LITE ? 1.1 : 1.8, r: 3.5, grow: 9, g: -2, cols: ["#eef1f4", "#d9dee3", "#c3cad0"] }); part(p.x, p.y, 22, 0, { spd: 6, life: .18, r: 2.4, g: 0, cols: FIRE_C }); } }   // v1.7 토마호크 연기 궤적(거리 간격·가볍게면 절반)
      else if (p.k === "plasma" && Math.random() < dt * 40 * k) part(p.x, p.y, 9, 0, { spd: 10, life: .3, r: 3, g: 0, cols: ["#d8b8ff", "#a77bff", "#ffffff"] }); }
    for (const s of view.ships) { if (s.dead || !s.burn || Math.random() > dt * 14 * k) continue; const R = SHIPS[s.s].r * VS, z = LOOK[s.s].hh + 2;
      part(s.x + (Math.random() - .5) * R, s.y + (Math.random() - .5) * R, z, Math.random() < .35 ? 1 : 0, Math.random() < .35 ? { spd: 4, up: 22, life: 1, r: 3, grow: 7, g: -8, cols: SMOKE_C } : { spd: 8, up: 26, life: .35, r: 2.6, g: -20, cols: FIRE_C }); } }
  // v0.5: 다친 배는 검은 연기(장갑 55% 아래)·불길(30% 아래)이 오르고, 폭뢰 패턴 안에서는 물기둥이 연달아 솟는다(가볍게면 절반)
  if (JUICE && view && mode === "play" && dt > 0) { const k = LITE ? .5 : 1;
    for (const s of view.ships) { if (s.dead || s.dive || s.hp >= s.max * .55) continue; const L = LOOK[s.s]; fx.dmgT[s.i] = (fx.dmgT[s.i] || 0) - dt * k; if (fx.dmgT[s.i] > 0) continue; fx.dmgT[s.i] = s.hp < s.max * .3 ? .16 : .3;
      const ox = (Math.random() - .5) * 8, oy = (Math.random() - .5) * 8; part(s.x + ox, s.y + oy, L.hh + 4, 1, { spd: 4, up: 22, life: 1.4, r: 3, grow: 7, g: -8, cols: SMOKE_C });
      if (s.hp < s.max * .3) part(s.x + ox, s.y + oy, L.hh + 2, 0, { spd: 6, up: 18, life: .4, r: 2.6, g: -10, cols: FIRE_C }); }
    for (const p of view.proj) if (p.k === "clam" && !(p.fly > 0) && Math.random() < dt * 3.5 * k) { const a = Math.random() * 6.283, r = Math.random() * SUBW.clam.rad * .8; splash(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, .7, true); } }
}

let hudL = null, padsOn = null, hudLeft2 = null;
// v0.9 기준 v2 첫 경험: 첫 성공(거점 점령·격침)을 아직 못 해 본 사람에게 가장 가까운 남의 금화 거점을 금색 원·화살표로 안내 → 해내면 큰 칭찬
let dragT = 0, guideSaid = false, firstWin = false, guideTgt = null, enemyTgt = null, enemyTipDone = false;
function dragTick(dt) { dragT += dt; if (dragT > 1) { save.drag = 1; persist(); handShow(false); } }   // v0.9 손짓: 1초쯤 누르고 끌면 다 배움
function handShow(on) { const h = $("hand"); if (h) h.classList.toggle("on", !!on); }
function firstSuccess(txt, x, y) {
  if (firstWin) return; firstWin = true; guideTgt = null; if (!save.fs1) { save.fs1 = 1; persist(); }
  banner(`${I("star")}${txt}`, "b", 1800); SFX.cap(); buzz([15, 30, 15]); hideTip("guide");
  if (x != null) { ring(x, y, "#ffcf4d", 80, .7, 5); burst(x, y, 20, 18, 4, { spd: 130, up: 160, life: .8, r: 2, cols: ["#fff6c8", "#ffcf4d", "#7dff9a"] }); glow(x, y, 24, 50, .35, "255,214,110"); }
  if (GF) GF.bump($("gold"), 1.2);
}
let fortTipDone = false, warnTipDone = false, moveTip2Done = false, hudSc = [-1, -1], hudRing = "", hudReady = null, hudTrack = "", hudL2 = null, hudRing2 = "", hudReady2 = null;
function hud(dt) {
  if (!view) return;
  // v2.9.5 디버그 모드: ?debug URL 파라미터
  if (QS.has("debug") && m) {
    let dbg = $("dbg"); if (!dbg) { dbg = document.createElement("div"); dbg.id = "dbg"; dbg.style.cssText = "position:fixed;top:52px;right:8px;z-index:99;background:rgba(0,0,0,.7);color:#0f0;font:bold 12px monospace;padding:4px 8px;border-radius:4px;pointer-events:none"; document.body.appendChild(dbg); }
    const alive = m.ships.filter(s => !s.gone && !s.dead).length, total = m.ships.length, gone = m.ships.filter(s => s.gone).length;
    dbg.textContent = `FPS ${Math.round(fpsEma)} | ships ${alive}/${total} (gone ${gone}) | proj ${m.proj.length} | t ${m.t.toFixed(0)}s`;
  }
  if (view.score[0] !== hudSc[0]) { hudSc[0] = view.score[0]; $("scB").textContent = hudSc[0]; } if (view.score[1] !== hudSc[1]) { hudSc[1] = view.score[1]; $("scR").textContent = hudSc[1]; }
  const left = view.ot ? Math.max(0, MATCH_T + OT_T - view.t) : Math.max(0, MATCH_T - view.t), txt = Math.floor(left / 60) + ":" + String(Math.floor(left % 60)).padStart(2, "0");
  if (txt !== clockShown) { clockShown = txt; $("clockT").textContent = txt; $("clock").classList.toggle("ot", !!view.ot); if (left <= 10 && left > 0) SFX.tick(); }
  const me = view.ships[meIdx], S = SHIPS[me.s];
  if ((me.L || null) !== hudL) { hudL = me.L || null; if (me.L) { const L = LEG[me.L]; $("skT").textContent = L.skn; $("skIco").setAttribute("href", "#i-" + SKILL_ICON[L.sk]); } }   // v0.6 전설 배로 갈아타면 스킬 버튼도
  const cd0 = me.cd0 || (me.L ? LEG[me.L].cd : S.cd), chg = me.v && VARS[me.s].ch, frac = me.dead ? 1 : chg && me.ch > 0 ? 0 : Math.min(1, (me.scd || 0) / cd0), ready = !me.dead && frac <= 0;
  const ord = me.team === 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0], ft = frontOf(view, me.team), sig = view.forts.map(f => f.owner + ":" + (f.lock > 0 ? 1 : 0)).join() + ft + canAttack(view, me.team, ft);
  if (sig !== hudTrack) { hudTrack = sig; $("track").innerHTML = `${I("anchor")}` + ord.map(i => { const f = view.forts[i]; return `<i class="tp ${f.owner < 0 ? "n" : f.owner === me.team ? "b" : "r"}${HOME.includes(i) ? " home" : ""}${f.lock > 0 ? " lock" : ""}${i === ft && canAttack(view, me.team, i) ? " tgt" : ""}"></i>`; }).join("") + `${I("flag")}`; }
  const ro = (270.2 * frac).toFixed(1); if (ro !== hudRing) { hudRing = ro; $("skRing").setAttribute("stroke-dashoffset", ro); }
  const b = $("sk"); if (ready !== hudReady) { hudReady = ready; b.classList.toggle("ready", ready); }
  if (ready && !lastSkReady) { SFX.ready(); if (GF) GF.bump(b, 1.1); }
  lastSkReady = ready;
  { const Q = sk2Of(me), b2 = $("sk2"), qk = Q ? (me.L || me.s) : "";   // v1.0 두 번째 스킬 버튼 → v1.9 일반 배도 필살기
    if (qk !== hudL2) { hudL2 = qk; b2.hidden = !Q; hudReady2 = null; if (Q) { $("sk2T").textContent = Q.n; $("sk2Ico").setAttribute("href", "#i-" + (SKILL_ICON[Q.sk] || "zap")); if (!save.sk2Tip && !TEST) { save.sk2Tip = 1; persist(); showTip("skill2", `${UI.icon("sparkles")}두 번째 스킬 열림`, 3); } } }
    if (Q) { const f2 = me.dead ? 1 : Math.min(1, (me.scd2 || 0) / Q.cd), r2 = !me.dead && f2 <= 0, ro2 = (207.3 * f2).toFixed(1);
      if (ro2 !== hudRing2) { hudRing2 = ro2; $("sk2Ring").setAttribute("stroke-dashoffset", ro2); }
      const left2 = r2 || me.dead ? "" : String(Math.ceil(me.scd2 || 0)); if (left2 !== hudLeft2) { hudLeft2 = left2; $("sk2N").textContent = left2; }   // v1.9 남은 초
      if (r2 !== hudReady2) { const was = hudReady2; hudReady2 = r2; b2.classList.toggle("ready", r2); if (r2 && was === false) { SFX.ready(); if (GF) GF.bump(b2, 1.12); } } } }
  guideTgt = null;
  if (!save.fs1 && !firstWin && !me.dead && view.t < 120 && view.posts) { let bd = 1e9; for (const p of view.posts) if (p.owner !== me.team) { const d = Math.hypot(p.x - me.x, p.y - me.y); if (d < bd) { bd = d; guideTgt = p; } } }
  if (guideTgt && !guideSaid && view.t > 2.5 && (!tipKey || tipKey === "move")) { guideSaid = true; showTip("guide", `${UI.icon("coins")}금색 원 거점에 3초 머물기`, 6); }
  // v2.4 첫 적 하이라이트: 첫 판 5초 뒤 가장 가까운 보이는 적에게 붉은 화살표 → 격침하면 칭찬 (v2.3: 8초→5초, 팁 12초→8초 — 30초 내 첫 성공 유도)
  enemyTgt = null;
  if (!save.fs1 && !firstWin && !me.dead && view.t > 5 && view.t < 90) {
    let bd = 1e9; for (const s of view.ships) { if (s.team === me.team || s.dead || s.dive || !spotted(view, me.team, s)) continue; const d = Math.hypot(s.x - me.x, s.y - me.y); if (d < bd) { bd = d; enemyTgt = s; } }
    if (enemyTgt && !enemyTipDone && view.t > 8 && (!tipKey || tipKey === "guide")) { enemyTipDone = true; showTip("enemy", `${UI.icon("crosshair")}가까운 적을 노려 보세요`, 4); }
  }
  // 이동 미입력 10초 후 한 번 더 안내
  if (!save.drag && !moveTip2Done && view.t > 7 && !tipKey) { moveTip2Done = true; showTip("move", MOVE_TIP_HTML, 6); }   // v2.4: 10초→7초(이동 미입력 시 재안내 빠르게)
  // 첫 판 안내(한 번에 하나): 이동 → 포대 → 스킬. 처음 보는 붉은 원은 한 번 알려 준다
  if (!save.tip3 && !fortTipDone && view.t > 5 && !tipKey && !guideTgt) { fortTipDone = true; showTip("fort", `${UI.icon("flag")}거점 원 안에서 점령`, 5); }   // v2.4: 7초→5초
  if (!save.tips && view.t > 15 && !tipKey && ready) { showTip("skill", `${UI.icon(SKILL_ICON[me.L ? LEG[me.L].sk : S.sk])}${me.L ? LEG[me.L].skn : S.skn} 버튼 · 위기에 누르기`, 5); b.classList.add("pulse"); save.tips = 1; persist(); }
  if (!save.tip3 && !warnTipDone && !tipKey && view.t > 4 && view.proj.some(p => p.lob && p.team !== me.team && Math.hypot(p.tx - me.x, p.ty - me.y) < 90)) { warnTipDone = true; showTip("warn", `${UI.icon("target")}붉은 원 = 포탄 떨어질 자리`, 3.5); }
  if (fortTipDone && warnTipDone && !save.tip3) { save.tip3 = 1; persist(); }
  if (tipKey !== "skill" && b.classList.contains("pulse")) b.classList.remove("pulse");
}

// ───────── 그리기 (쿼터뷰 의사 3D: 원근 바다 + 층 쌓은 배·섬 + 그림자) ─────────
// const CAM = makeCam();  // moved to core/camera.js
const VS = 1.4;   // 배는 부딪힘 크기보다 1.4배 크게 그린다(휴대폰에서 잘 보이게)
const LOOK = {
  dd: { hh: 8, sup: [[-.15, .7, .42, 8, "#d6dde3"]], tur: [[.72, .2], [-.82, .17]], fun: [[-.42, .12, 14]] },
  cr: { hh: 9, sup: [[-.15, .9, .54, 11, "#dbe1e6"]], tur: [[.78, .23], [-.8, .22]], fun: [[-.4, .13, 16]] },
  bb: { hh: 11, sup: [[-.05, .85, .6, 12, "#cfd7de"], [-.1, .38, .34, 24, "#e3e8ec"]], tur: [[.82, .27], [.42, .25], [-.82, .25]], fun: [[-.42, .15, 19]] },
  ss: { hh: 3, sup: [[.12, .4, .22, 11, "#3c4650"]], tur: [], fun: [] },
  ff: { hh: 7, sup: [[-.1, .6, .36, 7, "#d4dbe2"]], tur: [[.76, .18], [-.88, .16]], fun: [[-.4, .11, 13]] },   // v1.1 호위함: 슬림·빠름
  mn: { hh: 9, sup: [[-.05, .88, .58, 10, "#b8c4cc"]], tur: [[.72, .3], [-.72, .3]], fun: [[-.25, .15, 12]] },   // 모니터함: 넓고 낮음·중포 2문
  pt: { hh: 5, sup: [[-.05, .45, .28, 5, "#d0dae0"]], tur: [[.82, .13]], fun: [[-.38, .09, 11]] },   // v1.3 어뢰정: 초슬림·단일 함수포
  bs: { hh: 13, sup: [[-.05, .92, .68, 15, "#c5d0d8"], [.1, .42, .4, 30, "#dbe0e4"]], tur: [[.78, .32], [.32, .3], [-.78, .3]], fun: [[-.38, .18, 24], [-.55, .18, 24]] },   // 초중전함: 최대 크기·3포탑·2연돌
  // v2.6 소형 함선 고유 실루엣
  ctr: { hh: 6, sup: [[-.1, .55, .34, 9, "#d8e0e6"]], tur: [[.72, .15]], fun: [[-.35, .1, 12]] },   // 초계함: 조타실 높고, 단포탑 1기
  skf: { hh: 4, sup: [[-.05, .4, .24, 4, "#d0dae0"]], tur: [[.85, .11]], fun: [[-.4, .08, 9]] },   // 쾌속정: 낮고 작은 조타실, 극소포탑
  smb: { hh: 5, sup: [[-.15, .5, .3, 6, "#d4c8a0"]], tur: [[.65, .14]], fun: [] },   // 삼판: 돛 대용 상부, 작은 함포
};
fillNew(LOOK);   // v2.0 새 배: 3D 높이·2D 대체 그림은 기준 함종 치수
const SUN = { x: .55, y: .85 };   // 그림자 방향(세계)
// 섬 모양: 들쭉날쭉한 둘레(부딪힘은 원) · 위 나무/바위
const ISL = ISLES.map((I, idx) => { const R = mulberry32(idx * 131 + 7), n = 22, v = [];
  for (let j = 0; j < n; j++) { const a = j / n * 6.283, r = I[2] * (.96 + R() * .16); v.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const trees = []; const nt = I[2] > 40 ? Math.round(I[2] / 9) : 2; for (let j = 0; j < nt; j++) { const a = R() * 6.283, r = I[2] * .62 * Math.sqrt(R()); trees.push([Math.cos(a) * r, Math.sin(a) * r, 3 + R() * 4, R() < .25]); }
  return { x: I[0], y: I[1], r: I[2], h: I[3], v, trees, fort: FORT_AT.findIndex(f => f[0] === I[0] && f[1] === I[1]) }; });
const FORT_ISLE = FORT_AT.map(f => ISL.findIndex(I => I.x === f[0] && I.y === f[1]));
const _a = { x: 0, y: 0, k: 1 }, _b = { x: 0, y: 0, k: 1 }, _c = { x: 0, y: 0, k: 1 }, _d = { x: 0, y: 0, k: 1 };
function P(x, y, z) { return camP(CAM, x, y, z, _a); }
// 한 점 둘레의 바다 평면을 화면으로 펴는 1차 근사(작은 물체는 이것으로 충분)
const BS = { ox: 0, oy: 0, ax: 0, ay: 0, bx: 0, by: 0, zx: 0, zy: 0, k: 1 };
function basis(x, y, out = BS) { camP(CAM, x, y, 0, _a); camP(CAM, x + 10, y, 0, _b); camP(CAM, x, y + 10, 0, _c); camP(CAM, x, y, 10, _d);
  out.ox = _a.x; out.oy = _a.y; out.k = _a.k; out.ax = (_b.x - _a.x) / 10; out.ay = (_b.y - _a.y) / 10; out.bx = (_c.x - _a.x) / 10; out.by = (_c.y - _a.y) / 10; out.zx = (_d.x - _a.x) / 10; out.zy = (_d.y - _a.y) / 10; return out; }
function setB(c, b, h) { c.setTransform(DPR * b.ax, DPR * b.ay, DPR * b.bx, DPR * b.by, DPR * (b.ox + b.zx * h), DPR * (b.oy + b.zy * h)); }
const resetT = c => c.setTransform(DPR, 0, 0, DPR, 0, 0);
function gCircle(c, x, y, r) { const b = basis(x, y); setB(c, b, 0); c.beginPath(); c.arc(0, 0, r, 0, 6.2832); return b; }
const onScreen = (x, y, m = 60) => x > -m && x < VW + m && y > -m && y < VH + m;

// v1.9 바다 테마 10종(3D 물 셰이더는 view3d.js SEAS) — 3D 를 못 쓰는 기기의 2D 대체 화면 색(위·가운데·아래)
const SEA2D = [["#22597c", "#174a6a", "#0c2d49"], ["#2a3f78", "#1c2d5e", "#0f1a3c"], ["#1f8c88", "#15706f", "#0b4a52"], ["#4f6670", "#3b4f58", "#273840"], ["#173f78", "#0e2c5c", "#061a3a"],
  ["#4b5f8c", "#3a4a78", "#2a2f5a"], ["#3a8ea0", "#2c7488", "#1d566c"], ["#1f6c9c", "#185a86", "#0f3f66"], ["#1e6a98", "#175682", "#0e3c62"], ["#1d6496", "#155080", "#0d3860"]];
let seaIdx = 0;
function drawSea(c, T) {
  resetT(c);
  const SC = SEA2D[seaIdx] || SEA2D[0], g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, SC[0]); g.addColorStop(.4, SC[1]); g.addColorStop(1, SC[2]); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
  // 물결 반짝임(세계에 붙어 있어 배가 움직이면 바다가 흘러간다)
  const cs = [camU(CAM, 0, 0), camU(CAM, VW, 0), camU(CAM, 0, VH), camU(CAM, VW, VH)].filter(Boolean);
  if (cs.length) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of cs) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const G = LITE ? 180 : 120, paths = [new Path2D(), new Path2D()];   // v2.5 물결 반짝임 간격 넓혀 바다 이펙트 축소
    for (let gx = Math.floor(x0 / G) * G; gx <= x1; gx += G) for (let gy = Math.floor(y0 / G) * G; gy <= y1; gy += G) {
      const h = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1, h2 = (h * 7.13) % 1, ph = h * 6.283, a = Math.sin(T * 1.6 + ph);
      if (a < -.1) continue;
      camP(CAM, gx + h * G, gy + h2 * G + Math.sin(T * .7 + ph) * 5, 0, _a); if (!onScreen(_a.x, _a.y, 10)) continue;
      const w = (5 + h2 * 6) * _a.k, P2 = paths[a > .55 ? 1 : 0]; P2.moveTo(_a.x - w, _a.y); P2.quadraticCurveTo(_a.x, _a.y - 2.2 * _a.k, _a.x + w, _a.y);
    }
    c.lineCap = "round"; c.lineWidth = 1 * CAM.s0; c.strokeStyle = "rgba(190,230,255,.06)"; c.stroke(paths[0]); c.strokeStyle = "rgba(220,245,255,.12)"; c.stroke(paths[1]);   // v2.5 바다 이펙트 대폭 축소
  }
  // 바다 끝 밖은 어둡게 + 경계선
  const poly = clipFw([[0, 0], [AW, 0], [AW, AH], [0, AH]], -900);
  if (poly.length > 2) {
    c.beginPath(); c.rect(-10, -10, VW + 20, VH + 20); poly.forEach((p, i) => { camP(CAM, p[0], p[1], 0, _a); i ? c.lineTo(_a.x, _a.y) : c.moveTo(_a.x, _a.y); }); c.closePath();
    c.fillStyle = "rgba(3,12,24,.55)"; c.fill("evenodd");
    c.beginPath(); poly.forEach((p, i) => { camP(CAM, p[0], p[1], 0, _a); i ? c.lineTo(_a.x, _a.y) : c.moveTo(_a.x, _a.y); }); c.closePath();
    c.setLineDash([10, 8]); c.lineWidth = 2; c.strokeStyle = "rgba(255,255,255,.22)"; c.stroke(); c.setLineDash([]);
  }
}
// 카메라 뒤쪽(아주 가까운 앞뒤 거리 fwMin 미만)을 잘라 낸 다각형
function clipFw(pts, fwMin) {
  const out = [], f = p => camFw(CAM, p[0], p[1]) - fwMin;
  for (let i = 0; i < pts.length; i++) { const A = pts[i], B = pts[(i + 1) % pts.length], fa = f(A), fb = f(B);
    if (fa >= 0) out.push(A); if ((fa >= 0) !== (fb >= 0)) { const u = fa / (fa - fb); out.push([A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u]); } }
  return out;
}

function islePoly(c, I, z, sc) { I.v.forEach((v, j) => { camP(CAM, I.x + v[0] * sc, I.y + v[1] * sc, z, _a); j ? c.lineTo(_a.x, _a.y) : c.moveTo(_a.x, _a.y); }); c.closePath(); }
function drawIsleBase(c, I, T) {   // 바다 위(얕은 물빛·거품) — 땅 그림 단계
  const b = gCircle(c, I.x, I.y, I.r + 46); const g = c.createRadialGradient(0, 0, I.r * .8, 0, 0, I.r + 46); g.addColorStop(0, "rgba(110,210,215,.35)"); g.addColorStop(1, "rgba(110,210,215,0)"); c.fillStyle = g; c.fill(); void b;
  resetT(c);
  c.beginPath(); islePoly(c, I, 0, 1.13 + .01 * Math.sin(T * 1.5 + I.x)); c.strokeStyle = "rgba(235,250,255,.2)"; c.lineWidth = 1 * CAM.s0; c.stroke();   // v2.5 섬 파도 축소
}
function drawIsle(c, I, T) {
  resetT(c);
  c.beginPath(); islePoly(c, I, 0, 1.1); c.fillStyle = "#d8c48f"; c.fill();
  // 절벽: 카메라를 보는 면만, 해 방향으로 밝기
  const n = I.v.length, view = CAM.flip ? -1 : 1, z0 = 2, z1 = I.h;
  for (let j = 0; j < n; j++) { const v0 = I.v[j], v1 = I.v[(j + 1) % n], mx = (v0[0] + v1[0]) / 2, my = (v0[1] + v1[1]) / 2, ml = Math.hypot(mx, my) || 1, nx = mx / ml, ny = my / ml;
    if (ny * view < -.25) continue;
    const lit = .45 + .55 * Math.max(0, -(nx * SUN.x + ny * SUN.y) * -1 * .5 + .5 * (1 - Math.abs(nx)));
    c.beginPath(); camP(CAM, I.x + v0[0], I.y + v0[1], z0, _a); c.moveTo(_a.x, _a.y); camP(CAM, I.x + v1[0], I.y + v1[1], z0, _a); c.lineTo(_a.x, _a.y);
    camP(CAM, I.x + v1[0] * .9, I.y + v1[1] * .9, z1, _a); c.lineTo(_a.x, _a.y); camP(CAM, I.x + v0[0] * .9, I.y + v0[1] * .9, z1, _a); c.lineTo(_a.x, _a.y); c.closePath();
    const L = Math.round(70 + 70 * lit); c.fillStyle = `rgb(${L + 18},${L + 4},${L - 18})`; c.fill(); }
  // 윗면
  camP(CAM, I.x, I.y, z1, _a); const cx = _a.x, cy = _a.y, kk = _a.k;
  c.beginPath(); islePoly(c, I, z1, .9);
  const g = c.createRadialGradient(cx - I.r * .3 * kk, cy - I.r * .3 * kk, 2, cx, cy, I.r * kk); g.addColorStop(0, "#7fae5c"); g.addColorStop(1, "#46733d"); c.fillStyle = g; c.fill();
  c.strokeStyle = "rgba(220,240,180,.35)"; c.lineWidth = 1.2; c.stroke();
  if (!LITE) for (const t of I.trees) { if (I.fort >= 0 && Math.hypot(t[0], t[1]) < 22) continue; camP(CAM, I.x + t[0], I.y + t[1], z1 + t[2], _a); const r = (t[3] ? 3 : 4.2) * _a.k;
    c.fillStyle = t[3] ? "#8d8f88" : "#2f5a2e"; c.beginPath(); c.arc(_a.x, _a.y, r, 0, 6.283); c.fill(); c.fillStyle = t[3] ? "#b9bbb3" : "#5f9a4c"; c.beginPath(); c.arc(_a.x - r * .3, _a.y - r * .35, r * .5, 0, 6.283); c.fill(); }
  if (I.fort >= 0) drawFort(c, I, view_fort(I.fort), T);
}
const view_fort = i => (view && view.forts ? view.forts[i] : { owner: -1, prog: 0 });
function drawFort(c, I, f, T) {   // 섬 위 포탑: 팔각 기둥 + 깃발(주인 색)
  const z0 = I.h, z1 = I.h + 22, r = 15, n = 8, vdir = CAM.flip ? -1 : 1;
  for (let j = 0; j < n; j++) { const a0 = j / n * 6.283, a1 = (j + 1) / n * 6.283, am = (a0 + a1) / 2; if (Math.sin(am) * vdir < -.2) continue;
    c.beginPath(); camP(CAM, I.x + Math.cos(a0) * r, I.y + Math.sin(a0) * r, z0, _a); c.moveTo(_a.x, _a.y); camP(CAM, I.x + Math.cos(a1) * r, I.y + Math.sin(a1) * r, z0, _a); c.lineTo(_a.x, _a.y);
    camP(CAM, I.x + Math.cos(a1) * r, I.y + Math.sin(a1) * r, z1, _a); c.lineTo(_a.x, _a.y); camP(CAM, I.x + Math.cos(a0) * r, I.y + Math.sin(a0) * r, z1, _a); c.lineTo(_a.x, _a.y); c.closePath();
    const L = Math.round(120 + 70 * Math.max(0, Math.cos(am - .9))); c.fillStyle = `rgb(${L},${L + 4},${L + 10})`; c.fill(); }
  c.beginPath(); for (let j = 0; j < n; j++) { const a = j / n * 6.283; camP(CAM, I.x + Math.cos(a) * r, I.y + Math.sin(a) * r, z1, _a); j ? c.lineTo(_a.x, _a.y) : c.moveTo(_a.x, _a.y); } c.closePath();
  c.fillStyle = "#9aa3ab"; c.fill(); c.strokeStyle = "#5d666e"; c.lineWidth = 2; c.stroke();
  const col = f.owner >= 0 ? TEAMC[f.owner] : "#e9eef2";
  camP(CAM, I.x, I.y, z1, _a); const bx = _a.x, by = _a.y; camP(CAM, I.x, I.y, z1 + 26, _b);
  c.strokeStyle = "#2a3037"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(bx, by); c.lineTo(_b.x, _b.y); c.stroke();
  const fl = 14 * _b.k, wv = Math.sin(T * 6 + I.x) * 2.5 * _b.k; c.fillStyle = col; c.beginPath(); c.moveTo(_b.x, _b.y); c.quadraticCurveTo(_b.x + fl * .5, _b.y + wv, _b.x + fl, _b.y + 4 * _b.k); c.lineTo(_b.x, _b.y + 8 * _b.k); c.closePath(); c.fill();
  // 포구 불빛: 중립이면 붉게 깜빡(포격 중)
  if (f.owner < 0) { c.fillStyle = `rgba(255,90,70,${.5 + .5 * Math.sin(T * 7)})`; c.beginPath(); c.arc(bx, by, 3 * _a.k, 0, 6.283); c.fill(); }
}
const ZONE_RINGS = false;   // v2.0.3 사용자 요청: 등대·거점·중앙 보급 점령 구역 원을 화면·미니맵에 그리지 않음(점령·보급 규칙은 그대로). 진행 고리(점령 중에만)는 남김
const zoneOn = (x, y, r) => { camP(CAM, x, y, 0, _a); return onScreen(_a.x, _a.y, r * _a.k + 40); };   // 원 없이 '화면 안인가'만
function drawFortZone(c, f, T, myTeam, me) {   // 바다 위 점령 원(채운 원 + 진행 고리) · 중립 포대 포격 범위는 내가 가까이 있을 때만 얇은 붉은 테
  const col = f.owner >= 0 ? TEAMC[f.owner] : "#ffffff";
  if (ZONE_RINGS && f.owner < 0 && me && !me.dead && hyp(me.x - f.x, me.y - f.y) < FORT.nz + 80) { gCircle(c, f.x, f.y, FORT.nz); c.fillStyle = "rgba(255,70,60,.05)"; c.fill(); c.lineWidth = 1.5 / CAM.s0; c.strokeStyle = "rgba(255,110,90,.45)"; c.stroke(); }
  gCircle(c, f.x, f.y, FORT.cap); if (ZONE_RINGS) { c.fillStyle = f.owner >= 0 ? (f.owner === myTeam ? "rgba(77,155,255,.08)" : "rgba(255,93,93,.08)") : "rgba(255,255,255,.05)"; c.fill(); c.lineWidth = 2 / CAM.s0; c.strokeStyle = f.owner >= 0 ? (f.owner === myTeam ? "rgba(77,155,255,.5)" : "rgba(255,93,93,.5)") : "rgba(255,255,255,.35)"; c.stroke(); }
  if (f.lock > 0) { c.beginPath(); c.arc(0, 0, FORT.cap + 10, -Math.PI / 2, -Math.PI / 2 + f.lock / (f.lockMax || FORT.lock) * 6.283); c.lineWidth = 4 / CAM.s0; c.strokeStyle = "rgba(255,255,255,.75)"; c.stroke(); }   // 잠김 남은 시간(60초)
  else if (ZONE_RINGS && canAttack(view, myTeam, f.i) && frontOf(view, myTeam) === f.i) { c.beginPath(); c.arc(0, 0, FORT.cap + 10, 0, 6.283); c.lineWidth = (2 + Math.sin(T * 5)) / CAM.s0; c.strokeStyle = "rgba(255,207,77,.6)"; c.stroke(); }   // 지금 공격할 등대
  if (Math.abs(f.prog) > .01 && Math.abs(f.prog) < .999 || (f.owner < 0 && Math.abs(f.prog) > .01)) { c.beginPath(); c.arc(0, 0, FORT.cap, -Math.PI / 2, -Math.PI / 2 + Math.abs(f.prog) * 6.283); c.lineWidth = 7 / CAM.s0; c.strokeStyle = f.prog > 0 ? TEAMC[0] : TEAMC[1]; c.stroke(); }
  void col; resetT(c);
}

// 배: 같은 모양을 높이별로 겹쳐 쌓아(층 쌓기) 옆면·갑판·함교·포탑을 만든다
function shipShadow(c, s, alpha) { const L = LOOK[s.s], R = SHIPS[s.s].r * VS, b = basis(s.x, s.y); setB(c, b, 0); c.translate(SUN.x * L.hh * .7, SUN.y * L.hh * .7); c.rotate(s.a); hullPath(c, s.s, R); c.fillStyle = `rgba(0,10,22,${.32 * alpha})`; c.fill(); resetT(c); }
function drawShip3(c, s, T, o) {
  const L = LOOK[s.s], R = SHIPS[s.s].r * VS, b = basis(s.x, s.y), team = s.team;
  const zl = Math.hypot(b.zx, b.zy), bob = Math.sin(T * 2.2 + s.i) * .5 + (o.sink || 0), roll = o.roll || 0;
  c.globalAlpha = o.alpha == null ? 1 : o.alpha;
  { const im = shipImgOk(s.s); if (im) { if (4 + bob > -.5) { setB(c, b, 4 + bob); c.rotate(s.a); drawImgShip(c, im, R, TEAMC[team], o.me, turAim(s), s.s); } c.globalAlpha = 1; resetT(c); return; } }   // v2.0
  const n = LITE ? 2 : Math.max(2, Math.min(7, Math.round(L.hh * zl / 1.4)));
  const side = TEAMD[team], top = TEAMC[team], rec = (fx.recoil[s.i] || 0) * 5, ra = fx.aim[s.i] != null ? fx.aim[s.i] : s.a;   // 1.2 반동은 쏜 방향 반대로
  const lay = (h, fn) => { if (h + bob < -.5) return; setB(c, b, h + bob); c.translate(-Math.cos(ra) * rec + roll * h * Math.cos(s.a + 1.57), -Math.sin(ra) * rec + roll * h * Math.sin(s.a + 1.57)); c.rotate(s.a); fn(); };
  for (let j = 0; j < n; j++) { const h = L.hh * j / n; lay(h, () => { hullPath(c, s.s, R * (.93 + .07 * j / n)); c.fillStyle = j === 0 ? "#0c1420" : side; c.fill(); }); }
  lay(L.hh, () => { hullPath(c, s.s, R); const g = c.createLinearGradient(0, -R, 0, R); g.addColorStop(0, top); g.addColorStop(1, side); c.fillStyle = g; c.fill(); c.lineWidth = (o.me ? 2.4 : 1.1) / b.k; c.strokeStyle = o.me ? "#ffffff" : "rgba(255,255,255,.4)"; c.stroke();
    if (s.s !== "ss") { c.fillStyle = "rgba(225,215,190,.55)"; hullPath(c, s.s, R * .72); c.fill(); } });
  for (const [cx, len, wid, hh, col] of L.sup) { const m2 = LITE ? 1 : Math.max(1, Math.round(hh * zl / 2));
    for (let j = 0; j <= m2; j++) lay(L.hh + hh * j / m2, () => { c.fillStyle = j === m2 ? col : "#6f7a84"; c.fillRect((cx - len / 2) * R, -wid / 2 * R, len * R, wid * R); }); }
  for (const [fx0, fr, fh] of L.fun) { lay(L.hh + fh, () => { c.fillStyle = "#2b3138"; c.beginPath(); c.arc(fx0 * R, 0, fr * R, 0, 6.283); c.fill(); }); }
  const aim = (fx.aim[s.i] != null ? fx.aim[s.i] : s.a) - s.a;
  for (const [tx, tr] of L.tur) lay(L.hh + 2.5, () => { c.fillStyle = "#4c5660"; c.beginPath(); c.arc(tx * R, 0, tr * R, 0, 6.283); c.fill(); c.strokeStyle = "#20262c"; c.lineWidth = tr * R * .45; c.beginPath(); c.moveTo(tx * R, 0); c.lineTo(tx * R + Math.cos(aim) * tr * R * 2.1, Math.sin(aim) * tr * R * 2.1); c.stroke(); });
  if (o.flash) lay(L.hh + .5, () => { hullPath(c, s.s, R); c.fillStyle = "rgba(255,255,255,.7)"; c.fill(); });
  c.globalAlpha = 1; resetT(c);
}
function drawWakes(c, T, myTeam) {
  for (const s of view.ships) { if (s.dead) continue; const w = fx.wakes[s.i] || (fx.wakes[s.i] = []); const last = w[w.length - 1]; if (!last || Math.hypot(last.x - s.x, last.y - s.y) > 7) { w.push({ x: s.x, y: s.y, a: s.a, t: T }); if (w.length > 16) w.shift(); } }
  c.lineCap = "round";
  for (const k in fx.wakes) { const w = fx.wakes[k], s = view.ships[k]; if (!s || s.dead || (s.dive && s.team !== myTeam)) continue; const R = SHIPS[s.s].r * VS;
    for (const sd of LITE ? [0] : [-1, 1]) { let prev = null;
      for (let i = w.length - 1; i >= 0; i--) { const p = w[i], age = T - p.t; if (age > 1.5) break; const spread = sd * (R * .45 + age * 20), x = p.x - Math.sin(p.a) * spread, y = p.y + Math.cos(p.a) * spread; camP(CAM, x, y, 0, _a);
        if (prev) { c.strokeStyle = `rgba(230,245,255,${.42 * (1 - age / 1.5)})`; c.lineWidth = (sd ? 2.2 : R * .7) * _a.k * (1 - age / 1.5) + .6; c.beginPath(); c.moveTo(prev.x, prev.y); c.lineTo(_a.x, _a.y); c.stroke(); }
        prev = { x: _a.x, y: _a.y }; } } }
}
function drawCrate(c, cr, T) {
  const b = basis(cr.x, cr.y), bob = 1.5 + Math.sin(T * 3 + cr.id) * 1.2, s = 8, zl = Math.hypot(b.zx, b.zy), n = LITE ? 2 : 4;
  setB(c, b, 0); c.beginPath(); c.arc(0, 0, 18 + Math.sin(T * 4) * 2, 0, 6.283); c.fillStyle = "rgba(255,207,77,.16)"; c.fill();
  for (let j = 0; j <= n; j++) { setB(c, b, bob + 8 * j / n); c.rotate(T * .6 + cr.id); c.fillStyle = j === n ? "#e0a84a" : "#8a5a2a"; c.fillRect(-s, -s, s * 2, s * 2); if (j === n) { c.strokeStyle = "#5a3a18"; c.lineWidth = 1.5 / b.k; c.strokeRect(-s, -s, s * 2, s * 2);
    c.fillStyle = cr.k === "rep" ? "#7dff9a" : "#ffcf4d"; if (cr.k === "rep") { c.fillRect(-1.8, -5, 3.6, 10); c.fillRect(-5, -1.8, 10, 3.6); } else { c.beginPath(); c.moveTo(1.5, -6); c.lineTo(-3.5, 1); c.lineTo(0, 1); c.lineTo(-1.5, 6); c.lineTo(3.5, -1); c.lineTo(0, -1); c.closePath(); c.fill(); } } }
  void zl; resetT(c);
}
function drawWreck(c, w, T) {
  const u = w.t / 2.4, L = LOOK[w.s], s = { s: w.s, x: w.x, y: w.y, a: w.a, team: w.team, i: -1 };
  drawShip3(c, s, T, { alpha: Math.max(0, 1 - Math.max(0, u - .6) / .4), sink: -u * (L.hh + 14), roll: u * .9 });
}
function trailOf(p, z) { let tr = fx.trails.get(p.id); if (!tr) { tr = { pts: [], seen: 0, gone: 0, k: p.k, team: p.team }; fx.trails.set(p.id, tr); }
  tr.seen = frameN; const L = tr.pts[tr.pts.length - 1]; if (!L || Math.hypot(L.x - p.x, L.y - p.y) > 5) { tr.pts.push({ x: p.x, y: p.y, z }); if (tr.pts.length > (p.k === "torp" ? 12 : LITE ? 8 : 16)) tr.pts.shift(); } return tr; }
function drawTrail(c, tr, fade) {
  const pts = tr.pts; if (pts.length < 2) return;
  if (tr.k === "torp") { c.lineCap = "round"; for (let i = 1; i < pts.length; i++) { const u = i / pts.length; camP(CAM, pts[i - 1].x, pts[i - 1].y, 0, _a); camP(CAM, pts[i].x, pts[i].y, 0, _b); c.strokeStyle = `rgba(225,245,255,${.5 * u * fade})`; c.lineWidth = (1 + u * 3) * _b.k; c.beginPath(); c.moveTo(_a.x, _a.y); c.lineTo(_b.x, _b.y); c.stroke(); } return; }
  const smoke = tr.k === "msl" || tr.k === "fm"; c.lineCap = "round";
  for (let i = 1; i < pts.length; i++) { const u = i / pts.length; camP(CAM, pts[i - 1].x, pts[i - 1].y, pts[i - 1].z, _a); camP(CAM, pts[i].x, pts[i].y, pts[i].z, _b);
    c.strokeStyle = smoke ? `rgba(215,222,228,${.45 * u * fade})` : `rgba(255,200,120,${.55 * u * fade})`; c.lineWidth = smoke ? (5 - u * 3.2) * _b.k : 2.2 * u * _b.k; c.beginPath(); c.moveTo(_a.x, _a.y); c.lineTo(_b.x, _b.y); c.stroke(); }
}

const FOG = 0;
// v0.8 2D 대체 화면(?no3d)의 항구: 바다 끝 너머 부두 띠 + 잔교 4개 + 창고 지붕 + 등대 2개(3D 와 같은 자리, 빨강 기지는 180°)
function drawHarbor2D(c, T) {
  const q = (pts, fill) => { c.beginPath(); pts.forEach(([x, y, z], j) => { camP(CAM, x, y, z || 0, _a); j ? c.lineTo(_a.x, _a.y) : c.moveTo(_a.x, _a.y); }); c.closePath(); c.fillStyle = fill; c.fill(); };
  const my = view && view.ships[meIdx] ? view.ships[meIdx].team : 0;
  for (const t of [0, 1]) { const f = (x, y) => t ? [AW - x, -y] : [x, AH + y], box = (x0, y0, x1, y1, col) => q([f(x0, y0), f(x1, y0), f(x1, y1), f(x0, y1)], col);
    box(390, 10, 1210, 110, "#b9bfc4"); box(390, 10, 1210, 16, "#8e959b");
    for (const x of [620, 740, 860, 980]) box(x - 7, -48, x + 7, 12, "#7b5c3e");
    for (const [x, w] of [[520, 90], [800, 120], [1080, 90]]) box(x - w / 2, 56, x + w / 2, 100, t === my ? "#1d4f94" : "#93262a");
    for (const x of [395, 1205]) { const [px, py] = f(x, 26); camP(CAM, px, py, 0, _a); const k = _a.k, bx = _a.x, by = _a.y;
      if (!onScreen(bx, by, 80)) continue; c.fillStyle = "#f1f3f4"; c.fillRect(bx - 5 * k, by - 50 * k, 10 * k, 50 * k); c.fillStyle = "#d9433b"; c.fillRect(bx - 5 * k, by - 38 * k, 10 * k, 10 * k); c.fillRect(bx - 5 * k, by - 18 * k, 10 * k, 10 * k);
      c.fillStyle = `rgba(255,209,102,${.7 + .3 * Math.sin(T * 3 + x)})`; c.beginPath(); c.arc(bx, by - 54 * k, 4.5 * k, 0, 6.283); c.fill(); } }
}
function draw(T, dt) {
  const c = ctx; resetT(c);
  const me = view && mode !== "menu" ? view.ships[meIdx] : null, myTeam = me ? me.team : 0;
  // v1.7 fog of war + 블라인드: 연막(smk) 안 적은 60 이내 아군 없으면 숨김, 소나(mark)는 연막 뚫음
  const smokeHide = o => o.smk > 0 && !view.ships.some(s => s.team === myTeam && !s.dead && hyp(s.x - o.x, s.y - o.y) <= SMOKE_NEAR);
  const seen = o => o.team === myTeam || o.mark > 0 || (spotted(view, myTeam, o) && !smokeHide(o));
  if (G3D_OK) { c.clearRect(0, 0, VW, VH); G3D.render(view && mode !== "menu" ? view : null, { C: CAM, T, dt: dt || 0, me: meIdx, myTeam, fx, part, seen, tAim: turAim, warm: introT > 0 ? 70 : mode === "play" ? null : 25 }); }
  else { drawSea(c, T); drawHarbor2D(c, T); }
  if (!view || mode === "menu") return;
  if (G3D_OK) drawV6Ground(c, T, me, myTeam);
  if (G3D_OK) {   // 3D 화면 위 덧그림(v0.4: 점선 원 대신 채운 원 하나씩): 부두 · 점령 원 · 기뢰 작동 원 · 잠항한 적 물결 · 저격 조준선 · 번개
    if (me && !me.dead) { const dk = dockOf(me.team); if (hyp(dk.x - me.x, dk.y - me.y) < ECON.dock + 260) { gCircle(c, dk.x, dk.y, ECON.dock); c.fillStyle = "rgba(255,207,77,.07)"; c.fill(); c.lineWidth = 2 / CAM.s0; c.strokeStyle = "rgba(255,207,77,.5)"; c.stroke(); resetT(c); } }
    for (const f of view.forts) { camP(CAM, f.x, f.y, 0, _a); if (onScreen(_a.x, _a.y, FORT.nz * _a.k)) drawFortZone(c, f, T, myTeam, me); }
    for (const p of view.proj) if (p.k === "mine" && !(p.fly > 0)) { camP(CAM, p.x, p.y, 0, _a); if (!onScreen(_a.x, _a.y)) continue; const en = p.team !== myTeam; gCircle(c, p.x, p.y, MINE.trig); c.fillStyle = en ? "rgba(255,70,60,.16)" : "rgba(120,180,255,.1)"; c.fill(); if (en) { c.lineWidth = 1.4 / _a.k; c.strokeStyle = "rgba(255,93,93,.6)"; c.stroke(); } resetT(c); }
    for (const s of view.ships) if (!s.dead && s.chg > 0 && s.ctg >= 0) { const t = view.ships[s.ctg]; if (!t || t.dead) continue; const atUs = s.team !== myTeam && t.team === myTeam; if (!atUs && s.i !== meIdx) continue;
      camP(CAM, s.x, s.y, 10, _a); camP(CAM, t.x, t.y, 8, _b); const u = Math.min(1, s.chg / SUBW.snipe.chg); c.strokeStyle = atUs ? `rgba(255,60,50,${.35 + .55 * u})` : "rgba(255,255,255,.35)"; c.lineWidth = 1 + 2 * u; c.beginPath(); c.moveTo(_a.x, _a.y); c.lineTo(_b.x, _b.y); c.stroke(); }
    // v0.8 지시 #104-3 레일건 마지막 0.3초 충전(이펙트 기준 3절): 선체 코일 3줄이 뱃머리로 달리며 밝아지고, 뱃머리에 빛이 모이며 고리가 조여든다 → 발사(railFx)
    //   '곧 쏜다'는 예고 정보라 ?nojuice 에서도 줄·고리는 그림(입자·빛번짐만 juice)
    for (const s of view.ships) { if (s.dead || s.sec !== "snipe" || !(s.chg > 0)) { if (fx.coil[s.i]) fx.coil[s.i] = 0; continue; }
      const W = SUBW.snipe, k = magK(s), u = clamp((s.chg - (W.chg - RAIL_COIL / k)) / (RAIL_COIL / k), 0, 1); if (u <= 0 || (s.team !== myTeam && !seen(s))) { fx.coil[s.i] = 0; continue; }
      if (!fx.coil[s.i]) { fx.coil[s.i] = 1; const nr = nearMe(s.x, s.y); if (s.i === meIdx || nr > .3) SFX.coil(s.i === meIdx ? 1 : nr * .6); }
      const R = SHIPS[s.s].r * VS, z = LOOK[s.s].hh + 5, ca = Math.cos(s.a), sa = Math.sin(s.a), en = s.team !== myTeam, col = en ? "255,120,110" : "160,230,255";
      c.globalCompositeOperation = "lighter"; c.lineCap = "round";
      for (const off of [-.32, 0, .32]) { const ox = -sa * off * R * .55, oy = ca * off * R * .55; camP(CAM, s.x - ca * R * .9 + ox, s.y - sa * R * .9 + oy, z, _a); camP(CAM, s.x + ca * R * .95 + ox, s.y + sa * R * .95 + oy, z, _b);
        const h = Math.min(1, u * 1.6 + (T * 6 % 1) * .2); c.strokeStyle = `rgba(${col},${.35 + .5 * u})`; c.lineWidth = ((off ? 1.6 : 2.8) + 3 * u) * Math.max(1, _a.k); c.beginPath(); c.moveTo(_a.x, _a.y); c.lineTo(_a.x + (_b.x - _a.x) * h, _a.y + (_b.y - _a.y) * h); c.stroke(); }
      camP(CAM, s.x + ca * R, s.y + sa * R, z, _a); const rr = (48 * (1 - u) + 6) * _a.k;
      c.strokeStyle = `rgba(255,255,255,${.45 + .55 * u})`; c.lineWidth = 2.5; c.beginPath(); c.arc(_a.x, _a.y, rr, 0, 6.283); c.stroke();
      c.strokeStyle = `rgba(${col},${.5 * u})`; c.lineWidth = 5; c.beginPath(); c.arc(_a.x, _a.y, rr * 1.35 + 4, -T * 9, -T * 9 + 4.2); c.stroke();   // 도는 바깥 호(충전 중)
      if (JUICE) { const gr = (10 + 26 * u) * _a.k, g = c.createRadialGradient(_a.x, _a.y, 0, _a.x, _a.y, gr); g.addColorStop(0, `rgba(255,255,255,${.95 * u})`); g.addColorStop(.35, `rgba(${col},${.6 * u})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(_a.x, _a.y, gr, 0, 6.283); c.fill(); }
      c.globalCompositeOperation = "source-over"; c.lineCap = "butt"; }
    for (const z of fx.ciws) { camP(CAM, z.x1, z.y1, 14, _a); camP(CAM, z.x2, z.y2, 14, _b); const u = z.t / .28; c.strokeStyle = `rgba(255,214,120,${1 - u * .6})`; c.lineWidth = 1.6;   // CIWS 예광탄 줄기
      for (let j = 0; j < 5; j++) { const f = ((j / 5 + u * 2.2) % 1), f2 = Math.min(1, f + .08); c.beginPath(); c.moveTo(_a.x + (_b.x - _a.x) * f, _a.y + (_b.y - _a.y) * f); c.lineTo(_a.x + (_b.x - _a.x) * f2, _a.y + (_b.y - _a.y) * f2); c.stroke(); } }
    for (const z of fx.zaps) { camP(CAM, z.x1, z.y1, 12, _a); camP(CAM, z.x2, z.y2, 10, _b); const n = 6, a = 1 - z.t / .3; c.strokeStyle = `rgba(200,230,255,${a})`; c.lineWidth = 2.5; c.beginPath(); c.moveTo(_a.x, _a.y);
      for (let j = 1; j < n; j++) { const u = j / n; c.lineTo(_a.x + (_b.x - _a.x) * u + (Math.random() - .5) * 14, _a.y + (_b.y - _a.y) * u + (Math.random() - .5) * 14); } c.lineTo(_b.x, _b.y); c.stroke(); }
    for (const s of view.ships) if (!s.dead && s.dive && s.team !== myTeam) { gCircle(c, s.x, s.y, SHIPS[s.s].r * (1.2 + .3 * Math.sin(T * 5))); c.strokeStyle = "rgba(200,225,255,.35)"; c.lineWidth = 1.5 / CAM.s0; c.stroke(); resetT(c); }
  } else {
  // 1) 바다 위 그림: 얕은 물·점령 원·물결 자국·그림자·기뢰
  for (const I of ISL) { camP(CAM, I.x, I.y, 0, _a); if (onScreen(_a.x, _a.y, (I.r + 60) * _a.k)) drawIsleBase(c, I, T); }
  for (const f of view.forts) { camP(CAM, f.x, f.y, 0, _a); if (onScreen(_a.x, _a.y, FORT.nz * _a.k)) drawFortZone(c, f, T, myTeam, me); }
  drawWakes(c, T, myTeam); resetT(c); drawV6Ground(c, T, me, myTeam);
  for (const s of view.ships) if (!s.dead && !(s.dive && s.team !== myTeam) && seen(s)) { camP(CAM, s.x, s.y, 0, _a); if (onScreen(_a.x, _a.y)) shipShadow(c, s, s.dive ? .4 : 1); }
  for (const p of view.proj) if (p.k === "mine") { const en = p.team !== myTeam; camP(CAM, p.x, p.y, 0, _a); if (!onScreen(_a.x, _a.y)) continue;
    if (p.fly > 0) continue;
    gCircle(c, p.x, p.y, MINE.trig); c.setLineDash([4, 5]); c.lineWidth = 1.6 / _a.k; c.strokeStyle = en ? "rgba(255,93,93,.7)" : "rgba(120,180,255,.5)"; c.stroke(); c.setLineDash([]); resetT(c);
    camP(CAM, p.x, p.y, 3 + Math.sin(T * 3 + p.id) * .8, _a); const r = 5 * _a.k; c.fillStyle = "#2a3644"; c.beginPath(); c.arc(_a.x, _a.y, r, 0, 6.283); c.fill(); c.strokeStyle = "#2a3644"; c.lineWidth = 1.4; for (let j = 0; j < 6; j++) { const a = j * 1.047; c.beginPath(); c.moveTo(_a.x + Math.cos(a) * r, _a.y + Math.sin(a) * r * .8); c.lineTo(_a.x + Math.cos(a) * r * 1.6, _a.y + Math.sin(a) * r * 1.3); c.stroke(); }
    c.fillStyle = "rgba(255,255,255,.35)"; c.beginPath(); c.arc(_a.x - r * .35, _a.y - r * .35, r * .35, 0, 6.283); c.fill();
    if (!(p.arm > 0) && Math.sin(T * 8 + p.id) > 0) { c.fillStyle = en ? "#ff3b3b" : "#7fb8ff"; c.beginPath(); c.arc(_a.x, _a.y - r * .2, 2.2 * _a.k, 0, 6.283); c.fill(); } }
  for (const q of fx.cards) { const im = fxImg(q.k); if (!im || !im.complete) continue; camP(CAM, q.x, q.y, 0, _a); if (!onScreen(_a.x, _a.y, 80)) continue;   // v2.0.4 그림 이펙트(2D)
    const u = q.t / q.dur, S = 46 * q.sz * _a.k * (.6 + .55 * u); c.globalAlpha = 1 - u * u; c.drawImage(im, _a.x - S / 2, _a.y - S * .85, S, S); c.globalAlpha = 1; }
  for (const r of fx.rings) { const u = r.t / r.dur; gCircle(c, r.x, r.y, r.max * (.3 + .7 * u)); c.globalAlpha = 1 - u; c.strokeStyle = r.col; c.lineWidth = (r.w * (1 - u) + .5) / CAM.s0; c.stroke(); c.globalAlpha = 1; resetT(c); }
  // 2) 서 있는 것(섬·배·상자·잔해)을 먼 것부터 (2D 대체 화면)
  const solids = [];
  for (const I of ISL) { camP(CAM, I.x, I.y, 0, _a); if (onScreen(_a.x, _a.y, (I.r + 40) * _a.k + 40)) solids.push([camFw(CAM, I.x, I.y) + I.r * .4, 0, I]); }
  for (const s of view.ships) if (!s.dead && seen(s)) { camP(CAM, s.x, s.y, 0, _a); if (onScreen(_a.x, _a.y)) solids.push([camFw(CAM, s.x, s.y), 1, s]); }
  for (const cr of view.crates || []) { camP(CAM, cr.x, cr.y, 0, _a); if (onScreen(_a.x, _a.y)) solids.push([camFw(CAM, cr.x, cr.y), 2, cr]); }
  for (const w of fx.wrecks) solids.push([camFw(CAM, w.x, w.y), 3, w]);
  solids.sort((a, b) => b[0] - a[0]);
  for (const [, k, o] of solids) {
    if (k === 0) drawIsle(c, o, T);
    else if (k === 2) drawCrate(c, o, T);
    else if (k === 3) drawWreck(c, o, T);
    else { const s = o, en = s.team !== myTeam;
      if (s.tower) {   // v1.5 포탑: 사각형 렌더링
        camP(CAM, s.x, s.y, 0, _a); if (!onScreen(_a.x, _a.y)) continue;
        const k2 = _a.k, bx = _a.x, by2 = _a.y, sz = 16 * k2;
        const hpR = Math.max(0, s.hp / s.max), tcol = TEAMC[s.team];
        c.globalAlpha = 0.9;
        c.fillStyle = s.team === 0 ? "rgba(50,120,200,0.45)" : "rgba(200,50,50,0.45)"; c.fillRect(bx - sz, by2 - sz, sz * 2, sz * 2);
        c.strokeStyle = tcol; c.lineWidth = 2.8; c.strokeRect(bx - sz, by2 - sz, sz * 2, sz * 2);
        c.fillStyle = tcol; c.fillRect(bx - sz * .28, by2 - sz * .28, sz * .56, sz * .56);
        c.fillStyle = "#1a2630"; c.fillRect(bx - sz * 1.2, by2 + sz * 1.1, sz * 2.4, 3.5 * k2);
        c.fillStyle = hpR > 0.5 ? "#4fc3f7" : "#ff5252"; c.fillRect(bx - sz * 1.2, by2 + sz * 1.1, sz * 2.4 * hpR, 3.5 * k2);
        c.globalAlpha = 1; resetT(c); continue;
      }
      if (s.dive && en) { gCircle(c, s.x, s.y, SHIPS[s.s].r * (1.2 + .3 * Math.sin(T * 5))); c.strokeStyle = "rgba(200,225,255,.3)"; c.lineWidth = 1.5 / CAM.s0; c.stroke(); resetT(c); continue; }
      if (s.dash || s.boost) { const R = SHIPS[s.s].r * VS; for (let j = 0; j < 2; j++) part(s.x - Math.cos(s.a) * R, s.y - Math.sin(s.a) * R, 2, 2, { spd: 18, up: 30, life: .35, r: 1.6, cols: WATER_C }); }
      drawShip3(c, s, T, { me: s.i === meIdx, flash: s.flash > 0 && JUICE, alpha: s.dive ? .35 : s.inv ? .55 + .3 * Math.sin(T * 20) : 1 });
      if (s.shb && !s.wall) { gCircle(c, s.x, s.y, SHIPS[s.s].r * VS + 12); c.strokeStyle = `rgba(170,240,255,${.5 + .3 * Math.sin(T * 16)})`; c.lineWidth = 2.5 / CAM.s0; c.stroke(); c.fillStyle = "rgba(127,227,255,.1)"; c.fill(); resetT(c); }
      if (s.wall) { gCircle(c, s.x, s.y, SHIPS[s.s].r * VS + 9); c.strokeStyle = `rgba(127,227,255,${.6 + .2 * Math.sin(T * 10)})`; c.lineWidth = 3 / CAM.s0; c.stroke(); c.fillStyle = "rgba(127,227,255,.12)"; c.fill(); resetT(c); }
      if (s.pow) { camP(CAM, s.x, s.y, LOOK[s.s].hh + 6, _a); c.strokeStyle = `rgba(255,207,77,${.5 + .3 * Math.sin(T * 12)})`; c.lineWidth = 2; c.beginPath(); c.arc(_a.x, _a.y, SHIPS[s.s].r * VS * _a.k * 1.25, 0, 6.283); c.stroke(); } }
  }
  }
  drawV6Air(c, T, me, myTeam);
  // 3) 경고(늘 위에): 떨어질 자리 · 어뢰 앞길 · 나를 쫓는 미사일
  const live = new Set();
  for (const p of view.proj) {
    live.add(p.id);
    if (p.lob) { const en = p.team !== myTeam; if (!en) continue; camP(CAM, p.tx, p.ty, 0, _a); if (!onScreen(_a.x, _a.y)) continue;
      const u = clamp(p.u, 0, 1), R = p.rad + 6; gCircle(c, p.tx, p.ty, R); c.fillStyle = `rgba(255,60,50,${.08 + .22 * u})`; c.fill(); c.lineWidth = (1.5 + u * 1.5) / CAM.s0; c.strokeStyle = p.k === "sh" ? `rgba(255,150,60,${.5 + .5 * u})` : `rgba(255,70,60,${.5 + .5 * u})`; c.stroke();
      c.beginPath(); c.arc(0, 0, R * (1 - u), 0, 6.283); c.lineWidth = 1 / CAM.s0; c.stroke(); resetT(c);
      if (me && !me.dead && !fx.whist.has(p.id) && Math.hypot(p.tx - me.x, p.ty - me.y) < R + me.r + 10) { fx.whist.add(p.id); if (sfxGate("whistle", 250)) SFX.whistle(); } }
    else if ((p.k === "torp" || p.k === "atorp") && p.team !== myTeam) { camP(CAM, p.x, p.y, 0, _a); if (!onScreen(_a.x, _a.y, 80)) continue; c.setLineDash([5, 6]); c.strokeStyle = "rgba(255,93,93,.55)"; c.lineWidth = 1.6; c.beginPath(); c.moveTo(_a.x, _a.y); camP(CAM, p.x + Math.cos(p.a != null ? p.a : Math.atan2(p.vy, p.vx)) * 90, p.y + Math.sin(p.a != null ? p.a : Math.atan2(p.vy, p.vx)) * 90, 0, _b); c.lineTo(_b.x, _b.y); c.stroke(); c.setLineDash([]); }
  }
  if (fx.whist.size > 200) fx.whist.clear();
  const lockOn = me && !me.dead && view.proj.some(p => p.tg === meIdx && p.team !== myTeam);
  if (lockOn) { camP(CAM, me.x, me.y, LOOK[me.s].hh, _a); const r = SHIPS[me.s].r * VS * _a.k * 1.7, sp = T * 3; c.strokeStyle = `rgba(255,70,60,${.6 + .4 * Math.sin(T * 14)})`; c.lineWidth = 2.5;
    for (let j = 0; j < 4; j++) { const a = sp + j * 1.5708; c.beginPath(); c.arc(_a.x, _a.y, r, a, a + .7); c.stroke(); } if (sfxGate("lock", 520)) SFX.lock(); }
  if (!G3D_OK) {
  // 4) 하늘: 곡사 포탄(그림자 + 빛나는 탄 + 꼬리) · 미사일(연기) · 어뢰(물속 자국)
  for (const p of view.proj) {
    if (p.k === "mine") { if (p.fly > 0) { const u = p.st != null && !m ? .5 : 1 - Math.max(0, p.fly) / MINE.fly, z = 50 * 4 * u * (1 - u) + 3; camP(CAM, p.x, p.y, 0, _b); c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(_b.x, _b.y, 5 * _b.k, 2.6 * _b.k, 0, 0, 6.283); c.fill(); camP(CAM, p.x, p.y, z, _a); c.fillStyle = "#2a3644"; c.beginPath(); c.arc(_a.x, _a.y, 5 * _a.k, 0, 6.283); c.fill(); } continue; }
    if (p.lob) { const u = clamp(p.u, 0, 1), z = 4 * p.H * u * (1 - u) + 4, tr = trailOf(p, z); camP(CAM, p.x, p.y, 0, _b); if (!onScreen(_b.x, _b.y, 200)) continue;
      c.fillStyle = `rgba(0,10,20,${.18 + .2 * (1 - z / (p.H + 4))})`; c.beginPath(); c.ellipse(_b.x, _b.y, 3.2 * _b.k, 1.8 * _b.k, 0, 0, 6.283); c.fill();
      drawTrail(c, tr, 1); camP(CAM, p.x, p.y, z, _a); const big = p.k === "sh" ? 1.4 : 1;
      c.globalCompositeOperation = "lighter"; c.fillStyle = p.team === myTeam ? "rgba(255,220,140,.35)" : "rgba(255,120,80,.4)"; c.beginPath(); c.arc(_a.x, _a.y, 6 * big * _a.k, 0, 6.283); c.fill(); c.globalCompositeOperation = "source-over";
      c.fillStyle = "#fff6d8"; c.beginPath(); c.arc(_a.x, _a.y, 2.2 * big * _a.k, 0, 6.283); c.fill(); continue; }
    if (p.k === "torp" || p.k === "atorp") { const tr = trailOf(p, 0); drawTrail(c, tr, 1); camP(CAM, p.x, p.y, 0, _a); if (!onScreen(_a.x, _a.y)) continue; const a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), b = basis(p.x, p.y); setB(c, b, -.5); c.rotate(a); c.fillStyle = p.team !== myTeam ? "rgba(255,150,140,.85)" : "rgba(200,230,255,.8)"; c.beginPath(); c.ellipse(0, 0, 7, 2.4, 0, 0, 6.283); c.fill(); resetT(c); continue; }
    if (p.k === "fish" || p.k === "clam" || NOSKY2D.has(p.k)) continue;
    // 미사일
    const z = p.k === "fm" ? 24 : 15, tr = trailOf(p, z); drawTrail(c, tr, 1); camP(CAM, p.x, p.y, z, _a); if (!onScreen(_a.x, _a.y)) continue;
    const pr = tr.pts.length > 1 ? tr.pts[tr.pts.length - 2] : null; let ang = 0; if (pr) { camP(CAM, pr.x, pr.y, pr.z, _b); ang = Math.atan2(_a.y - _b.y, _a.x - _b.x); }
    c.save(); c.translate(_a.x, _a.y); c.rotate(ang); const k2 = _a.k; c.fillStyle = p.team !== myTeam ? "#ff8a80" : "#eef4ff"; c.beginPath(); c.moveTo(7 * k2, 0); c.lineTo(-4 * k2, -2.6 * k2); c.lineTo(-4 * k2, 2.6 * k2); c.closePath(); c.fill(); c.restore();
    c.globalCompositeOperation = "lighter"; c.fillStyle = "rgba(255,190,90,.7)"; c.beginPath(); c.arc(_a.x - Math.cos(ang) * 5 * k2, _a.y - Math.sin(ang) * 5 * k2, 3.4 * k2, 0, 6.283); c.fill(); c.globalCompositeOperation = "source-over";
  }
  for (const [id, tr] of fx.trails) if (!live.has(id)) { tr.gone += dt || .016; if (tr.gone > .6 || tr.k === "torp" || tr.k === "gun" || tr.k === "sh") fx.trails.delete(id); else drawTrail(c, tr, 1 - tr.gone / .6); }
  // 5) 파티클(연기·물보라·파편 → 불꽃·불똥은 더해 그림) · 국소 불빛
  for (let pass = 0; pass < 2; pass++) { if (pass) c.globalCompositeOperation = "lighter";
    for (const p of fx.parts) { const add = p.k === 0 || p.k === 4; if (add !== !!pass) continue; camP(CAM, p.x, p.y, Math.max(0, p.z), _a); if (!onScreen(_a.x, _a.y, 20)) continue; const u = p.life / p.max;
      c.globalAlpha = p.k === 1 ? .55 * u : p.k === 2 ? .85 * Math.min(1, u * 2) : u; c.fillStyle = p.c; c.beginPath(); c.arc(_a.x, _a.y, Math.max(.6, p.r * _a.k * (p.k === 0 ? .6 + u * .6 : 1)), 0, 6.283); c.fill(); } }
  c.globalAlpha = 1;
  for (const g of fx.glows) { camP(CAM, g.x, g.y, g.z, _a); const u = g.t / g.dur, r = g.r * _a.k * (1 + u * .6); const gr = c.createRadialGradient(_a.x, _a.y, 0, _a.x, _a.y, r); gr.addColorStop(0, `rgba(${g.col},${.85 * (1 - u)})`); gr.addColorStop(1, `rgba(${g.col},0)`); c.fillStyle = gr; c.beginPath(); c.arc(_a.x, _a.y, r, 0, 6.283); c.fill(); }
  c.globalCompositeOperation = "source-over";
  }
  // 6) 머리 위: 체력 막대 · 내 표시 · 사람 이름 · 숫자
  const fam = FAM;
  for (const s of view.ships) { if (s.dead || (s.dive && s.team !== myTeam) || !seen(s)) continue; const L = LOOK[s.s]; camP(CAM, s.x, s.y, L.hh + (L.sup[L.sup.length - 1] || [0, 0, 0, 8])[3] + 16, _a); if (!onScreen(_a.x, _a.y)) continue;
    const isMe = s.i === meIdx, w = 34, hpf = Math.max(0, s.hp / s.max), x = _a.x, y = _a.y;
    c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    if (JUICE) { let ch = fx.chip[s.i]; if (!ch || hpf >= ch.v) ch = fx.chip[s.i] = { v: hpf, w: 0 }; else if (hpf < ch.last) ch.w = CHIP_WAIT; else if ((ch.w -= dt || .016) <= 0) ch.v = Math.max(hpf, ch.v - (dt || .016) * 1.6);   // 1.2 깎인 체력이 흰 조각으로 0.35초 남았다 줄어듦(#124)
      ch.last = hpf; if (ch.v > hpf) { c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(x - w / 2 + w * hpf, y, w * (ch.v - hpf), 4); } }
    c.fillStyle = isMe ? "#7dff9a" : s.team === myTeam ? TEAMC[0] : TEAMC[1]; c.fillRect(x - w / 2, y, w * hpf, 4);
    if (isMe) { c.fillStyle = "#fff"; c.beginPath(); c.moveTo(x, y - 3); c.lineTo(x - 5, y - 10); c.lineTo(x + 5, y - 10); c.closePath(); c.fill(); }
    else if (!s.bot && matchKind !== "local") { c.font = "700 10px " + fam; c.textAlign = "center"; c.fillStyle = "rgba(255,255,255,.85)"; c.fillText(s.name || "", x, y - 4); } }
  for (const h of fx.hmarks) { camP(CAM, h.x, h.y, h.z, _a); if (!onScreen(_a.x, _a.y, 30)) continue; const u = h.t / HMARK_T, r0 = 7 + 5 * Math.min(1, u * 4), r1 = r0 + 6;   // 명중 확인 X
    c.globalAlpha = u < .5 ? 1 : (1 - u) * 2; c.lineCap = "round"; c.lineWidth = 3.6; c.strokeStyle = "rgba(0,0,0,.55)"; for (let pass = 0; pass < 2; pass++) { c.beginPath(); for (let q = 0; q < 4; q++) { const a = .785 + q * 1.571, ca = Math.cos(a), sa = Math.sin(a); c.moveTo(_a.x + ca * r0, _a.y + sa * r0); c.lineTo(_a.x + ca * r1, _a.y + sa * r1); } c.stroke(); c.lineWidth = 2; c.strokeStyle = h.strong ? "#ffcf4d" : "#ffffff"; } }
  c.globalAlpha = 1; c.lineCap = "butt";
  for (const p of fx.pops) { const dur = p.big ? 1.1 : .8, u = p.t / dur, sc = u < .15 ? .6 + u / .15 * .5 : 1.1 - Math.min(.1, (u - .15)); camP(CAM, p.x, p.y, 34, _a); c.save(); c.globalAlpha = u > .7 ? (1 - u) / .3 : 1; c.translate(_a.x, _a.y - u * 24); c.scale(sc, sc); c.font = `800 ${p.sz ? Math.round(p.sz) : p.big ? 18 : 13}px ${fam}`; c.textAlign = "center"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.6)"; c.strokeText(p.txt, 0, 0); c.fillStyle = p.col; c.fillText(p.txt, 0, 0); c.restore(); }
  // 7) 먼 곳 안개(화면 위쪽만) · 화면 밖 위협 화살표 · 작은 지도
  if (!LITE && !G3D_OK) { const hz = c.createLinearGradient(0, 0, 0, VH * .2); hz.addColorStop(0, "rgba(150,190,215,.22)"); hz.addColorStop(1, "rgba(150,190,215,0)"); c.fillStyle = hz; c.fillRect(0, 0, VW, VH * .2); }
  if (me && !me.dead) drawArrows(c, T, me, myTeam);
  if (me && !me.dead && guideTgt && !cineOn) drawGuide(c, T, guideTgt);
  if (me && !me.dead && enemyTgt && !cineOn) drawEnemyHL(c, T, enemyTgt);
  if (me && me.dead) { c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(0, VH / 2 - 30, VW, 60); c.font = `800 22px ${fam}`; c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText(`부활 ${Math.ceil(me.dead)}`, VW / 2, VH / 2 + 8); }
  if (fx.edge > 0 && JUICE) { const e = c.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * .42, VW / 2, VH / 2, Math.max(VW, VH) * .75); e.addColorStop(0, "rgba(255,40,40,0)"); e.addColorStop(1, `rgba(255,40,40,${.45 * fx.edge})`); c.fillStyle = e; c.fillRect(0, 0, VW, VH); }
  if (fx.flash > 0) { c.fillStyle = `rgba(255,252,240,${.75 * fx.flash})`; c.fillRect(0, 0, VW, VH); }   // 핵 섬광(짧게, ?nojuice 면 없음)
  if (!cineOn) drawMini(c, myTeam);
  if (stick.on && mode === "play") { c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2; c.beginPath(); c.arc(stick.x0, stick.y0, 46, 0, 7); c.stroke(); c.fillStyle = "rgba(255,255,255,.4)"; c.beginPath(); c.arc(stick.x0 + stick.mx * 46, stick.y0 + stick.my * 46, 18, 0, 7); c.fill(); }
}
// v0.6 덧그림: 바닥 표시(수리 도크·자원 거점·맵 시장·기지 상점·중앙 보급) → 화면 어두워짐 → 예고(폭격 줄·핵 원) → 빛(레이저·레일 잔상·기총)
const icImgs = {};
function iconImg(name, color) { const k = name + color; if (icImgs[k]) return icImgs[k]; const sym = document.getElementById("i-" + name), im = new Image();
  if (sym) im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sym.getAttribute("viewBox") || "0 0 24 24"}" width="48" height="48" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${sym.innerHTML}</svg>`);
  return icImgs[k] = im; }
function badge(c, x, y, z, ic, col, sc = 1) { camP(CAM, x, y, z, _a); if (!onScreen(_a.x, _a.y, 30)) return; const r = 13 * sc * Math.min(1.3, Math.max(.75, _a.k * 1.2)); c.fillStyle = "rgba(10,26,44,.82)"; c.beginPath(); c.arc(_a.x, _a.y, r, 0, 6.283); c.fill(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); const im = iconImg(ic, col); if (im.complete && im.naturalWidth) c.drawImage(im, _a.x - r * .62, _a.y - r * .62, r * 1.24, r * 1.24); }
function groundFill(c, x, y, r, fill, stroke, lw) { camP(CAM, x, y, 0, _a); if (!onScreen(_a.x, _a.y, r * _a.k + 40)) return false; gCircle(c, x, y, r); c.fillStyle = fill; c.fill(); if (stroke) { c.lineWidth = (lw || 2) / CAM.s0; c.strokeStyle = stroke; c.stroke(); } resetT(c); return true; }
function drawV6Ground(c, T, me, myTeam) {
  if (!view.noMapShop) {
  REPAIR.at.forEach((R0, t) => { if (groundFill(c, R0[0], R0[1], REPAIR.r, t === myTeam ? `rgba(125,255,154,${.1 + .05 * Math.sin(T * 3)})` : "rgba(255,120,120,.06)", t === myTeam ? "rgba(125,255,154,.6)" : "rgba(255,120,120,.3)")) badge(c, R0[0], R0[1], 30, "wrench", t === myTeam ? "#7dff9a" : "#ff8a8a"); });
  for (const p of view.posts || []) { const own = p.owner < 0 ? null : p.owner === myTeam, col = own == null ? "233,238,242" : own ? "77,155,255" : "255,93,93";
    if (!(ZONE_RINGS ? groundFill(c, p.x, p.y, POST.r, `rgba(${col},.1)`, `rgba(${col},.55)`) : zoneOn(p.x, p.y, POST.r))) continue;
    const pr = Math.abs(p.prog); if (pr > .02 && pr < .99) { gCircle(c, p.x, p.y, POST.r - 4); c.beginPath(); c.arc(0, 0, POST.r - 4, -Math.PI / 2, -Math.PI / 2 + pr * 6.283); c.lineWidth = 5 / CAM.s0; c.strokeStyle = p.prog > 0 === (myTeam === 0) ? "rgba(77,155,255,.9)" : "rgba(255,93,93,.9)"; c.stroke(); resetT(c); }
    badge(c, p.x, p.y, 34, "coins", own == null ? "#ffe08a" : own ? "#8fc6ff" : "#ff9a9a"); }
  for (const q of MARKETS) if (groundFill(c, q[0], q[1], MARKET.r, "rgba(180,100,255,.09)", "rgba(185,140,255,.55)")) badge(c, q[0], q[1], 36, "swords", "#c084fc", 1.15);
  if (me) for (const pd of PADS) if (pd.t === myTeam) { if (groundFill(c, pd.x, pd.y, 14, "rgba(255,255,255,.06)", pd.c, 2)) badge(c, pd.x, pd.y, 26, pd.ic, pd.c, .9); }
  }
  const ca = CENTER.at[(view.cenN || 0) % 2];
  if (view.cenT != null && view.cenT < CENTER.warn && !view.over) { const u = 1 - view.cenT / CENTER.warn; if (ZONE_RINGS) groundFill(c, ca[0], ca[1], 26 + 30 * (1 - u), `rgba(255,207,77,${.1 + .15 * u})`, `rgba(255,207,77,${.5 + .4 * Math.sin(T * 10)})`, 3);
    camP(CAM, ca[0], ca[1], 40, _a); if (onScreen(_a.x, _a.y)) { c.font = `900 18px ${FAM}`; c.textAlign = "center"; c.lineWidth = 3; c.strokeStyle = "rgba(0,0,0,.6)"; c.strokeText(Math.ceil(view.cenT), _a.x, _a.y); c.fillStyle = "#ffe08a"; c.fillText(Math.ceil(view.cenT), _a.x, _a.y); } }
  for (const cr of view.crates || []) if (cr.cen) { camP(CAM, cr.x, cr.y, 0, _a); camP(CAM, cr.x, cr.y, 170, _b); if (!onScreen(_a.x, _a.y, 60)) continue; const w = 16 * _a.k, gr = c.createLinearGradient(_a.x, _a.y, _b.x, _b.y);
    gr.addColorStop(0, cr.k === "elite" ? "rgba(200,160,255,.55)" : "rgba(255,214,110,.6)"); gr.addColorStop(1, "rgba(255,240,200,0)"); c.globalCompositeOperation = "lighter"; c.fillStyle = gr; c.beginPath(); c.moveTo(_a.x - w, _a.y); c.lineTo(_b.x - w * .4, _b.y); c.lineTo(_b.x + w * .4, _b.y); c.lineTo(_a.x + w, _a.y); c.closePath(); c.fill(); c.globalCompositeOperation = "source-over";
    groundFill(c, cr.x, cr.y, 30 + 4 * Math.sin(T * 5), "rgba(255,214,110,.16)", "rgba(255,214,110,.7)", 2); }
}
const NOSKY2D = new Set(["laser", "flame", "harp", "drone", "plasma", "smoke", "jam", "repd"]);   // 2D 대체 화면에서 '미사일'로 그리지 않는 것(덧그림이 따로 그림)
// v0.7 바닥 표시: 연막 구름 자리(회색 원) · 전자전 원(우리 = 주황 점선, 적 = 붉은 점선, 돌며 깜빡) — 정보라 ?nojuice 에서도 그린다
function drawV7Ground(c, T, myTeam) {
  for (const p of view.proj) {
    if (p.k === "smoke") { const R = SUBW.smoke.rad; if (!groundFill(c, p.x, p.y, R, "rgba(214,220,226,.28)", "rgba(235,240,244,.5)", 2)) continue; }
    else if (p.k === "jam") { const en = p.team !== myTeam, R = SUBW.jam.rad; camP(CAM, p.x, p.y, 0, _a); if (!onScreen(_a.x, _a.y, R * _a.k + 40)) continue;
      gCircle(c, p.x, p.y, R); c.fillStyle = en ? "rgba(255,90,70,.06)" : "rgba(255,190,90,.06)"; c.fill(); c.setLineDash([10, 8]); c.lineDashOffset = -T * 40; c.lineWidth = 2.5 / CAM.s0; c.strokeStyle = en ? `rgba(255,110,90,${.55 + .3 * Math.sin(T * 12)})` : `rgba(255,200,110,${.55 + .3 * Math.sin(T * 12)})`; c.stroke(); c.setLineDash([]);
      for (let j = 0; j < 3; j++) { const a = T * 2.2 + j * 2.094; c.beginPath(); c.moveTo(Math.cos(a) * R * .82, Math.sin(a) * R * .82); c.lineTo(Math.cos(a) * R, Math.sin(a) * R); c.lineWidth = 3 / CAM.s0; c.stroke(); } resetT(c); }
  }
}
function drawV6Air(c, T, me, myTeam) {
  if (fx.dark > .01) { c.fillStyle = `rgba(4,8,20,${fx.dark})`; c.fillRect(0, 0, VW, VH); }
  drawV7Ground(c, T, myTeam);
  for (const p of view.proj) {
    if (p.k === "air") { const en = p.team !== myTeam, u = 1 - clamp((p.warn || 0) / LSK.strike.warn, 0, 1), S0 = LSK.strike, a = Math.atan2(p.vy, p.vx), b = basis(p.x, p.y); setB(c, b, 0); c.rotate(a);
      c.beginPath(); c.roundRect ? c.roundRect(-S0.len / 2, -S0.w, S0.len, S0.w * 2, S0.w) : c.rect(-S0.len / 2, -S0.w, S0.len, S0.w * 2); c.fillStyle = en ? `rgba(255,60,50,${.12 + .2 * u})` : `rgba(255,200,90,${.08 + .12 * u})`; c.fill(); c.lineWidth = (2 + u * 2) / CAM.s0; c.strokeStyle = en ? `rgba(255,80,60,${.6 + .4 * Math.sin(T * 14)})` : "rgba(255,210,120,.6)"; c.stroke();
      c.fillStyle = en ? "rgba(255,120,100,.8)" : "rgba(255,220,150,.7)"; for (let j = 0; j < 4; j++) { const xx = -S0.len / 2 + ((j / 4 + T * .8) % 1) * S0.len; c.beginPath(); c.moveTo(xx + 10, 0); c.lineTo(xx - 4, -8); c.lineTo(xx - 4, 8); c.closePath(); c.fill(); } resetT(c); }
    else if (p.k === "nuke") { const en = p.team !== myTeam, u = 1 - clamp((p.warn || 0) / LSK.nuke.warn, 0, 1), R = LSK.nuke.rad; gCircle(c, p.x, p.y, R);
      c.fillStyle = en ? `rgba(255,40,30,${.1 + .2 * u})` : `rgba(255,170,60,${.08 + .14 * u})`; c.fill(); c.lineWidth = (3 + 3 * u) / CAM.s0; c.strokeStyle = en ? `rgba(255,70,50,${.65 + .35 * Math.sin(T * 16)})` : "rgba(255,190,90,.75)"; c.stroke();
      c.beginPath(); c.arc(0, 0, R * (1 - u), 0, 6.283); c.lineWidth = 2 / CAM.s0; c.stroke(); resetT(c); badge(c, p.x, p.y, 8, "nuke", en ? "#ff5d5d" : "#ffcf4d", 1.5); }
  }
  c.globalCompositeOperation = "lighter";
  for (const p of view.proj) if (p.k === "laser" && p.tx != null) {   // 레이저: 색 외곽 2겹 + 흰 심, 굵기가 떨리고 끝에 빛
    const en = p.team !== myTeam, col = p.ym === 2 ? (en ? "255,90,120" : "120,210,255") : p.ym ? (en ? "255,70,60" : "255,190,70") : en ? "255,80,70" : "90,210,255"; camP(CAM, p.x, p.y, 12, _a); camP(CAM, p.tx, p.ty, 7, _b); const k = Math.max(.85, (_a.k + _b.k) / 2), w = (10 + 3 * Math.sin(T * 63 + p.id)) * k * (p.ym ? 3.4 * Math.min(1, (p.life || 0) / .35 + .25) : 1);   // v1.9 야마토 포: 3배 굵기·금빛, 사라지며 가늘어짐
    const mx = (_a.x + _b.x) / 2 + (Math.random() - .5) * 2, my = (_a.y + _b.y) / 2 + (Math.random() - .5) * 2;
    c.lineCap = "round"; for (const [ww, al, cc] of [[w * 2.3, .16, col], [w * 1.15, .5, col], [w * .45, 1, "255,255,255"]]) { c.strokeStyle = `rgba(${cc},${al})`; c.lineWidth = ww; c.beginPath(); c.moveTo(_a.x, _a.y); c.lineTo(mx, my); c.lineTo(_b.x, _b.y); c.stroke(); }
    for (const [P0, r0] of [[_a, 10], [_b, 15]]) { const g = c.createRadialGradient(P0.x, P0.y, 0, P0.x, P0.y, r0 * k); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(.35, `rgba(${col},.6)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(P0.x, P0.y, r0 * k, 0, 6.283); c.fill(); } }
  // v0.7: 화염 부채꼴(흰 심 + 노랑 + 주황 외곽, 끝이 흔들림) · 플라스마 빛 덩어리 · 수리 드론 초록 줄 · 소나 파동
  for (const p of view.proj) {
    if (p.k === "flame") { const F = SUBW.flame, a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), fl = 1 + .08 * Math.sin(T * 47 + p.id);
      for (const [len, cone, al, col] of [[F.rng * fl, F.cone, .22, "255,120,40"], [F.rng * .78 * fl, F.cone * .7, .38, "255,190,80"], [F.rng * .45, F.cone * .45, .6, "255,245,210"]]) {
        camP(CAM, p.x, p.y, 8, _a); if (!onScreen(_a.x, _a.y, 160)) break; const g = c.createRadialGradient(_a.x, _a.y, 0, _a.x, _a.y, len * _a.k); g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g;
        c.beginPath(); c.moveTo(_a.x, _a.y); for (let j = 0; j <= 6; j++) { const aa = a - cone + cone * 2 * j / 6, rr = len * (.9 + .1 * Math.sin(T * 30 + j * 1.7)); camP(CAM, p.x + Math.cos(aa) * rr, p.y + Math.sin(aa) * rr, 8, _b); c.lineTo(_b.x, _b.y); } c.closePath(); c.fill(); } }
    else if (p.k === "plasma") { camP(CAM, p.x, p.y, 9, _a); if (!onScreen(_a.x, _a.y)) continue; const r = (13 + 2 * Math.sin(T * 40 + p.id)) * _a.k, g = c.createRadialGradient(_a.x, _a.y, 0, _a.x, _a.y, r * 1.8);
      g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(.3, "rgba(215,170,255,.75)"); g.addColorStop(1, "rgba(150,90,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(_a.x, _a.y, r * 1.8, 0, 6.283); c.fill(); }
    else if (p.k === "repd" && p.tx != null) { camP(CAM, p.x, p.y, 22, _a); camP(CAM, p.tx, p.ty, 8, _b); if (!onScreen(_a.x, _a.y)) continue; const near = Math.hypot(p.x - p.tx, p.y - p.ty) < 16;
      if (near) { c.strokeStyle = `rgba(125,255,154,${.5 + .3 * Math.sin(T * 20)})`; c.lineWidth = 3; c.beginPath(); c.moveTo(_a.x, _a.y); c.lineTo(_b.x, _b.y); c.stroke(); }
      const g = c.createRadialGradient(_a.x, _a.y, 0, _a.x, _a.y, 10 * _a.k); g.addColorStop(0, "rgba(220,255,230,.95)"); g.addColorStop(1, "rgba(125,255,154,0)"); c.fillStyle = g; c.beginPath(); c.arc(_a.x, _a.y, 10 * _a.k, 0, 6.283); c.fill(); }
  }
  for (const q of fx.pings) { const u = q.t, R = SUBW.sonar.rng * (.15 + .85 * (1 - Math.pow(1 - u, 2.2))); gCircle(c, q.x, q.y, R); c.lineWidth = (18 * (1 - u) + 2) / CAM.s0; c.strokeStyle = `rgba(110,255,220,${.35 * (1 - u)})`; c.stroke(); resetT(c); }
  for (const r of fx.rails) {   // 레일건 잔상: 빠르게 그어지고 천천히 가늘어지며 사라짐(ease-out)
    const u = r.t / r.dur, e = 1 - Math.pow(u, .6), head = Math.min(1, r.t / .05); camP(CAM, r.x1, r.y1, r.z, _a); camP(CAM, r.x1 + (r.x2 - r.x1) * head, r.y1 + (r.y2 - r.y1) * head, r.z, _b);
    c.lineCap = "round"; for (const [ww, al, cc] of [[16 * e + 1, .2 * e, "120,200,255"], [6 * e + .8, .6 * e, "170,225,255"], [2.4 * e + .5, e, "255,255,255"]]) { c.strokeStyle = `rgba(${cc},${al})`; c.lineWidth = ww; c.beginPath(); c.moveTo(_a.x, _a.y); c.lineTo(_b.x, _b.y); c.stroke(); } }
  for (const z of fx.strafes) { camP(CAM, z.x1, z.y1, z.z || 44, _a); camP(CAM, z.x2, z.y2, 8, _b); const u = z.t / .18; c.strokeStyle = `rgba(255,214,120,${1 - u})`; c.lineWidth = 1.8;
    for (let j = 0; j < 4; j++) { const f = (j / 4 + u) % 1, f2 = Math.min(1, f + .1); c.beginPath(); c.moveTo(_a.x + (_b.x - _a.x) * f, _a.y + (_b.y - _a.y) * f); c.lineTo(_a.x + (_b.x - _a.x) * f2, _a.y + (_b.y - _a.y) * f2); c.stroke(); } }
  c.globalCompositeOperation = "source-over"; c.lineCap = "butt";
  for (const p of view.proj) if (p.k === "harp" && p.tx != null) {   // v0.7 작살: 쏜 배에서 작살까지 줄(박히면 팽팽하게 떨림) + 쇠 촉
    camP(CAM, p.tx, p.ty, 8, _a); camP(CAM, p.x, p.y, p.att >= 0 ? 6 : 9, _b); if (!onScreen(_a.x, _a.y, 200) && !onScreen(_b.x, _b.y, 40)) continue; const taut = p.att >= 0;
    const mx = (_a.x + _b.x) / 2 + (taut ? (Math.random() - .5) * 2 : 0), my = (_a.y + _b.y) / 2 + (taut ? (Math.random() - .5) * 2 : 10);
    c.strokeStyle = "rgba(20,24,28,.55)"; c.lineWidth = 3.2; c.beginPath(); c.moveTo(_a.x, _a.y); c.quadraticCurveTo(mx, my, _b.x, _b.y); c.stroke(); c.strokeStyle = "#d8c7a0"; c.lineWidth = 1.6; c.stroke();
    const a = Math.atan2(_b.y - my, _b.x - mx), k = Math.max(.8, _b.k); c.save(); c.translate(_b.x, _b.y); c.rotate(a); c.fillStyle = "#e9eef2"; c.strokeStyle = "#5a6470"; c.lineWidth = 1; c.beginPath(); c.moveTo(7 * k, 0); c.lineTo(-3 * k, -4 * k); c.lineTo(-1 * k, 0); c.lineTo(-3 * k, 4 * k); c.closePath(); c.fill(); c.stroke(); c.restore(); }
  for (const s of view.ships) if (!s.dead && s.mark && s.team !== myTeam) {   // v0.7 소나 표시: 찍힌 적 둘레 꺾쇠(시야 밖이어도)
    camP(CAM, s.x, s.y, LOOK[s.s].hh, _a); if (!onScreen(_a.x, _a.y)) continue; const r = SHIPS[s.s].r * VS * _a.k * 1.6 + 2 * Math.sin(T * 8), q = r * .45; c.strokeStyle = "rgba(110,255,220,.95)"; c.lineWidth = 2.2;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(_a.x + sx * r, _a.y + sy * (r - q)); c.lineTo(_a.x + sx * r, _a.y + sy * r); c.lineTo(_a.x + sx * (r - q), _a.y + sy * r); c.stroke(); } }
  if (!G3D_OK) for (const p of view.proj) if (p.k === "drone") { camP(CAM, p.x, p.y, 24, _a); if (!onScreen(_a.x, _a.y)) continue; const a = Math.atan2(p.vy, p.vx), b = basis(p.x, p.y); setB(c, b, 24); c.rotate(a); c.fillStyle = p.team === myTeam ? TEAMC[0] : TEAMC[1]; c.beginPath(); c.moveTo(5, 0); c.lineTo(-3, -6); c.lineTo(-1, 0); c.lineTo(-3, 6); c.closePath(); c.fill(); resetT(c); }
  if (!G3D_OK) for (const p of view.proj) if (p.k === "jet") { camP(CAM, p.x, p.y, 46, _a); if (!onScreen(_a.x, _a.y)) continue; const a = Math.atan2(p.vy, p.vx), b = basis(p.x, p.y); setB(c, b, 46); c.rotate(a); c.fillStyle = p.team === myTeam ? TEAMC[0] : TEAMC[1]; c.beginPath(); c.moveTo(8, 0); c.lineTo(-5, -7); c.lineTo(-2, 0); c.lineTo(-5, 7); c.closePath(); c.fill(); resetT(c); }
}
// 화면 밖: 나를 노리는 탄(굵은 붉은 화살) · 보이는 적 배(작은 세모)
function drawArrows(c, T, me, myTeam) {
  const mg = 26, top = hudB + 8, edge = (x, y, col, sz) => {
    const cx = VW / 2, cy = (VH + top) / 2, dx = x - cx, dy = y - cy, sx = (VW / 2 - mg) / Math.abs(dx || 1e-6), sy = ((VH - top) / 2 - mg) / Math.abs(dy || 1e-6), s = Math.min(sx, sy), ex = cx + dx * s, ey = cy + dy * s, a = Math.atan2(dy, dx);
    c.save(); c.translate(ex, ey); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(sz, 0); c.lineTo(-sz * .7, -sz * .7); c.lineTo(-sz * .3, 0); c.lineTo(-sz * .7, sz * .7); c.closePath(); c.fill(); c.restore(); };
  for (const s of view.ships) { if (s.team === myTeam || s.dead || s.dive || !spotted(view, myTeam, s)) continue; camP(CAM, s.x, s.y, 0, _a); if (onScreen(_a.x, _a.y, -10) && _a.y > top) continue; if (Math.hypot(s.x - me.x, s.y - me.y) > 900) continue; edge(_a.x, _a.y, "rgba(255,93,93,.55)", 7); }
  for (const p of view.proj) { if (p.team === myTeam) continue;
    const threat = p.tg === meIdx || (p.lob && Math.hypot(p.tx - me.x, p.ty - me.y) < 80) || ((p.k === "torp" || p.k === "atorp") && Math.hypot(p.x - me.x, p.y - me.y) < 330);
    if (!threat) continue; camP(CAM, p.x, p.y, p.lob ? 20 : 10, _a); if (onScreen(_a.x, _a.y, -10) && _a.y > top) continue; edge(_a.x, _a.y, `rgba(255,60,50,${.7 + .3 * Math.sin(T * 12)})`, 11); }
}
// v0.9 첫 성공 안내: 금색 원(바닥) + 위아래로 뛰는 화살표, 화면 밖이면 가장자리 금색 화살
function drawGuide(c, T, p) {
  const pu = .5 + .5 * Math.sin(T * 5);
  if (ZONE_RINGS ? groundFill(c, p.x, p.y, POST.r, `rgba(255,207,77,${.1 + .08 * pu})`, `rgba(255,214,110,${.65 + .3 * pu})`, 3) : zoneOn(p.x, p.y, POST.r)) {
    camP(CAM, p.x, p.y, 40 + 8 * Math.sin(T * 6), _a); const x = _a.x, y = _a.y, k = 1.1;
    if (!(x > 20 && x < VW - 20 && y > hudB + 20 && y < VH - 20)) return drawGuideEdge(c, p, pu);   // 원은 걸쳐 보여도 가운데가 화면 밖이면 가장자리 화살
    c.fillStyle = "#ffcf4d"; c.strokeStyle = "rgba(40,24,0,.65)"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y + 12 * k); c.lineTo(x - 11 * k, y - 2 * k); c.lineTo(x - 4 * k, y - 2 * k); c.lineTo(x - 4 * k, y - 14 * k); c.lineTo(x + 4 * k, y - 14 * k); c.lineTo(x + 4 * k, y - 2 * k); c.lineTo(x + 11 * k, y - 2 * k); c.closePath(); c.stroke(); c.fill(); return; }
  drawGuideEdge(c, p, pu);
}
function drawGuideEdge(c, p, pu) {
  const top = hudB + 8, mg = 30; camP(CAM, p.x, p.y, 0, _a);
  const cx = VW / 2, cy = (VH + top) / 2, dx = _a.x - cx, dy = _a.y - cy, sc = Math.min((VW / 2 - mg) / Math.abs(dx || 1e-6), ((VH - top) / 2 - mg) / Math.abs(dy || 1e-6)), ex = cx + dx * sc, ey = cy + dy * sc, a = Math.atan2(dy, dx), sz = 13 + 2 * pu;
  c.save(); c.translate(ex, ey); c.rotate(a); c.fillStyle = "#ffcf4d"; c.strokeStyle = "rgba(40,24,0,.6)"; c.lineWidth = 2; c.beginPath(); c.moveTo(sz, 0); c.lineTo(-sz * .7, -sz * .75); c.lineTo(-sz * .3, 0); c.lineTo(-sz * .7, sz * .75); c.closePath(); c.stroke(); c.fill(); c.restore();
}
// v2.3 첫 적 하이라이트: 가장 가까운 적에게 붉은 맥동 원 + 화면 밖이면 가장자리 화살
function drawEnemyHL(c, T, s) {
  const pu = .5 + .5 * Math.sin(T * 6);
  camP(CAM, s.x, s.y, 0, _a);
  const L = LOOK[s.s], hh = L ? L.hh : 8;
  if (onScreen(_a.x, _a.y, 10) && _a.y > hudB + 10) {
    const r = (hh + 18) * _a.k + 4 * pu;
    c.strokeStyle = `rgba(255,93,93,${.45 + .35 * pu})`; c.lineWidth = 2.5;
    c.beginPath(); c.arc(_a.x, _a.y, r, 0, 6.283); c.stroke();
    camP(CAM, s.x, s.y, hh + 30 + 6 * Math.sin(T * 7), _b);
    c.fillStyle = "#ff5d5d"; c.strokeStyle = "rgba(80,0,0,.5)"; c.lineWidth = 2;
    const ax = _b.x, ay = _b.y, k = .9;
    c.beginPath(); c.moveTo(ax, ay + 10 * k); c.lineTo(ax - 8 * k, ay - 2 * k); c.lineTo(ax - 3 * k, ay - 2 * k); c.lineTo(ax - 3 * k, ay - 11 * k); c.lineTo(ax + 3 * k, ay - 11 * k); c.lineTo(ax + 3 * k, ay - 2 * k); c.lineTo(ax + 8 * k, ay - 2 * k); c.closePath(); c.stroke(); c.fill();
    return;
  }
  const top = hudB + 8, mg = 26, cx = VW / 2, cy = (VH + top) / 2, dx = _a.x - cx, dy = _a.y - cy, sc = Math.min((VW / 2 - mg) / Math.abs(dx || 1e-6), ((VH - top) / 2 - mg) / Math.abs(dy || 1e-6)), ex = cx + dx * sc, ey = cy + dy * sc, a = Math.atan2(dy, dx), sz = 10 + 2 * pu;
  c.save(); c.translate(ex, ey); c.rotate(a); c.fillStyle = `rgba(255,93,93,${.6 + .3 * pu})`; c.strokeStyle = "rgba(80,0,0,.5)"; c.lineWidth = 1.5; c.beginPath(); c.moveTo(sz, 0); c.lineTo(-sz * .7, -sz * .7); c.lineTo(-sz * .3, 0); c.lineTo(-sz * .7, sz * .7); c.closePath(); c.stroke(); c.fill(); c.restore();
}
function hudBottom() { const r = $("hud").getBoundingClientRect(); return r.bottom || 52; }
// 작은 지도(왼쪽 위): 섬·포대·상자·우리 배·보이는 적·지금 보는 곳. 빨강 팀이면 돌려서 내 앞이 위
let miniCache = null;
function miniRect() { const w = VW < 600 ? 84 : 120; return { x: 10, y: hudB + 6, w, h: w * 1.5 }; }
function miniXY(r, x, y) { let u = x / AW, v = y / AH; if (CAM.flip) { u = 1 - u; v = 1 - v; } return [r.x + u * r.w, r.y + v * r.h]; }
function drawMini(c, myTeam) {
  const r = miniRect(), key = r.w + ":" + CAM.flip + ":" + DPR;
  if (!miniCache || miniCache.key !== key) { const cc = document.createElement("canvas"); cc.width = Math.round(r.w * DPR); cc.height = Math.round(r.h * DPR); const g = cc.getContext("2d"); g.scale(DPR, DPR);
    g.fillStyle = "rgba(10,34,56,.86)"; g.fillRect(0, 0, r.w, r.h);
    const mp = (x, y) => { let u = x / AW, v = y / AH; if (CAM.flip) { u = 1 - u; v = 1 - v; } return [u * r.w, v * r.h]; };
    for (const c0 of CURRENTS) { const [a1, b1] = mp(c0[0], c0[1]), [a2, b2] = mp(c0[2], c0[3]); g.fillStyle = "rgba(120,200,240,.18)"; g.fillRect(Math.min(a1, a2), Math.min(b1, b2), Math.abs(a2 - a1), Math.abs(b2 - b1)); }
    for (const R0 of REEFS) { const [x, y] = mp(R0[0], R0[1]); g.fillStyle = "rgba(110,225,200,.28)"; g.beginPath(); g.arc(x, y, R0[2] / AW * r.w, 0, 6.283); g.fill(); }
    for (const I of ISL) { const [x, y] = mp(I.x, I.y); g.fillStyle = "#6f9a58"; g.beginPath(); g.arc(x, y, Math.max(1.6, I.r / AW * r.w), 0, 6.283); g.fill(); }
    for (const R0 of ROCKS) { const [x, y] = mp(R0[0], R0[1]); g.fillStyle = "#9a8f7e"; g.beginPath(); g.arc(x, y, 1.3, 0, 6.283); g.fill(); }
    miniCache = { key, cc }; }
  c.save(); c.beginPath(); c.roundRect ? c.roundRect(r.x, r.y, r.w, r.h, 8) : c.rect(r.x, r.y, r.w, r.h); c.clip();
  c.drawImage(miniCache.cc, r.x, r.y, r.w, r.h);
  const tgtI = frontOf(view, myTeam), tP = .5 + .5 * Math.sin(performance.now() / 180);
  for (const f of view.forts) { const [x, y] = miniXY(r, f.x, f.y), home = HOME.includes(f.i), hs = home ? 4.5 : 3.5;
    if (ZONE_RINGS && f.i === tgtI && canAttack(view, myTeam, f.i)) { c.strokeStyle = `rgba(255,207,77,${.5 + .5 * tP})`; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 7 + tP * 2, 0, 6.283); c.stroke(); }
    c.fillStyle = f.owner < 0 ? "#e9eef2" : f.owner === myTeam ? TEAMC[0] : TEAMC[1]; c.beginPath(); c.arc(x, y, hs, 0, 6.283); c.fill(); c.strokeStyle = "#0a1a2c"; c.lineWidth = 1; c.stroke();
    if (f.lock > 0) { c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, hs + 2.5, -Math.PI / 2, -Math.PI / 2 + f.lock / (f.lockMax || FORT.lock) * 6.283); c.stroke(); } }
  for (const cr of view.crates || []) { const [x, y] = miniXY(r, cr.x, cr.y); if (cr.cen) { c.fillStyle = `rgba(255,207,77,${.6 + .4 * tP})`; c.beginPath(); c.arc(x, y, 4 + tP * 1.5, 0, 6.283); c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 1; c.stroke(); } else { c.fillStyle = "#ffcf4d"; c.fillRect(x - 2, y - 2, 4, 4); } }
  for (const p of view.posts || []) { const [x, y] = miniXY(r, p.x, p.y); c.fillStyle = p.owner < 0 ? "#e9eef2" : p.owner === myTeam ? TEAMC[0] : TEAMC[1]; c.fillRect(x - 2.5, y - 2.5, 5, 5); c.strokeStyle = "#ffcf4d"; c.lineWidth = 1; c.strokeRect(x - 2.5, y - 2.5, 5, 5); }
  if (!view.noMapShop) for (const q of MARKETS) { const [x, y] = miniXY(r, q[0], q[1]); c.fillStyle = "#c084fc"; c.beginPath(); c.moveTo(x, y - 3.5); c.lineTo(x + 3.5, y); c.lineTo(x, y + 3.5); c.lineTo(x - 3.5, y); c.closePath(); c.fill(); }
  { const R0 = REPAIR.at[myTeam], [x, y] = miniXY(r, R0[0], R0[1]); c.fillStyle = "#7dff9a"; c.fillRect(x - 3, y - 1, 6, 2); c.fillRect(x - 1, y - 3, 2, 6); }
  if (ZONE_RINGS && view.cenT != null && view.cenT < CENTER.warn) { const ca = CENTER.at[(view.cenN || 0) % 2], [x, y] = miniXY(r, ca[0], ca[1]); c.strokeStyle = `rgba(255,207,77,${.5 + .5 * tP})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 5 + tP * 2, 0, 6.283); c.stroke(); }
  for (const p of view.proj) if (p.k === "nuke") { const [x, y] = miniXY(r, p.x, p.y); c.strokeStyle = p.team === myTeam ? "#ffcf4d" : "#ff3b3b"; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, LSK.nuke.rad / AW * r.w, 0, 6.283); c.stroke(); }
  // 지금 보는 곳
  const cs = [camU(CAM, 0, hudB), camU(CAM, VW, hudB), camU(CAM, VW, VH), camU(CAM, 0, VH)];
  if (cs.every(Boolean)) { c.beginPath(); cs.forEach((p, i) => { const [x, y] = miniXY(r, p.x, p.y); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1; c.stroke(); }
  for (const s of view.ships) { if (s.dead) continue; const ally = s.team === myTeam; if (!ally && (s.dive || !spotted(view, myTeam, s))) continue; const [x, y] = miniXY(r, s.x, s.y);
    c.fillStyle = s.i === meIdx ? "#ffffff" : ally ? TEAMC[0] : TEAMC[1]; c.beginPath(); c.arc(x, y, s.i === meIdx ? 3.4 : 2.6, 0, 6.283); c.fill(); if (s.i === meIdx) { c.strokeStyle = TEAMC[0]; c.lineWidth = 1.2; c.stroke(); } }
  c.restore();
  c.strokeStyle = "rgba(255,255,255,.25)"; c.lineWidth = 1; c.beginPath(); c.roundRect ? c.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8) : c.rect(r.x, r.y, r.w, r.h); c.stroke();
}
// 메뉴 뒤 배경: 한 번만 그린다(위에 흐림 막이 있어 매 프레임 그리면 휴대폰이 무겁다)
function menuScene() { if (G3D_OK) { CAM.flip = false; CAM.x = 760; CAM.y = 1560; resetT(ctx); ctx.clearRect(0, 0, VW, VH); G3D.render(null, { C: CAM, T: 1.2, dt: 0, me: -1, myTeam: 0, fx, part, seen: () => true, warm: 25 }); return; } const keep = view; view = null; CAM.flip = false; CAM.x = 760; CAM.y = 1560; draw(1.2, 0); const c = ctx; for (const I of ISL) { camP(CAM, I.x, I.y, 0, _a); if (onScreen(_a.x, _a.y, 200)) drawIsleBase(c, I, 1.2); } const sol = ISL.filter(I => { camP(CAM, I.x, I.y, 0, _a); return onScreen(_a.x, _a.y, 200); }).sort((a, b) => camFw(CAM, b.x, b.y) - camFw(CAM, a.x, a.y)); for (const I of sol) drawIsle(c, I, 1.2); view = keep; }
void FOG;

// ───────── 판 끝 ─────────
function finishMatch(info) {
  if (resultShown) return; resultShown = true; endInfo = info;
  const me = view.ships[meIdx], won = info.win === me.team, draw = info.win === -1;
  const stars = won ? 1 + (me.kills >= 3 ? 1 : 0) + (me.kills >= 3 && me.deaths <= 1 ? 1 : 0) : 0;
  const key = comboKey({ s: me.s, w: me.w }), prev = save.best[key] || 0;
  if (won) { save.wins++; save.best[key] = Math.max(prev, stars); }
  const sk2 = me.s + (me.v ? "2" : ""); save.sg = Object.assign({}, save.sg, { [sk2]: ((save.sg || {})[sk2] || 0) + 1 });
  info.shell = info.lost ? 0 : shellReward(won, draw, me.kills, roster.filter(p => !p.bot).length);
  let rd = 0; const humansOpp = roster.filter(p => p.team !== me.team && !p.bot).length;
  if (matchKind !== "local" && !info.lost && NETMODE !== "supa") { const sv = "s" + (online && online.server || 1); rd = ratingDelta(won ? 1 : draw ? .5 : 0, humansOpp === 0); save.rating[sv] = Math.max(0, (save.rating[sv] || 1000) + rd); }
  persist();
  const ci = COMBOS.findIndex(c => c.s === me.s && c.w === me.w) + 1, data = { level: ci, stars, kills: me.kills, deaths: me.deaths, score: info.score.join(":"), mode: matchKind === "local" ? "local" : "online" };
  if (won) emit("level_clear", data); else emit("fail", Object.assign(data, { why: draw ? "draw" : info.lost ? "host_lost" : "lose" }));
  mode = "over"; stick.on = false; stick.mx = stick.my = 0; closeShop(); $("gold").hidden = true; introT = 0; $("vs").hidden = true; cineOn = false; $("cine").hidden = true; $("game").classList.remove("cine");
  if (won) { SFX.win(); buzz([20, 40, 20]); } else SFX.lose();
  setTimeout(() => showResult(info, won, draw, stars, rd), won ? 900 : 700);
}
function showResult(info, won, draw, stars, rd) {
  $("hud").hidden = true; $("sk").hidden = true; $("sk2").hidden = true; hudL2 = null; $("snd").hidden = true; handShow(false); hideTip();
  const me = view.ships[meIdx], mvp = mvpIdx(view);
  const title = info.lost ? "연결 끊김" : won ? "승리" : draw ? "무승부" : "패배";
  const back = online && online.party ? `<button class="ui-btn ghost" id="bParty">${I("users")}파티로</button>` : `<button class="ui-btn ghost" id="bLo">${I("ship")}배 바꾸기</button>`;
  const confirm = matchKind === "local" || info.lost ? "" : NETMODE === "supa" ? `<p class="g-line ui-enter-3" id="rkLine">${rankLine(online && online.match ? online.rankOf(online.match.mid) : null)}</p>` : `<p class="g-line ui-enter-3" id="rcLine">${I("check")}결과 확인 <b id="rcN">${online && online.match ? Object.keys(online.match.confirms || {}).length : 0}</b>명${rd ? ` · 랭크 <b>${rd > 0 ? "+" : ""}${rd}</b>` : ""}</p>`;
  const wt = info.win, flag = wt === 0 || wt === 1 ? `<span class="g-flag ${wt === 0 ? "b" : "r"} ui-enter"><i class="g-dot"></i>${wt === 0 ? "BLUE FLEET 승리" : "RED FLEET 승리"}</span>` : "";
  openOv(`<div class="ui-center">
    ${flag}
    <p class="g-big ${won ? "win" : "lose"} ui-enter">${title}</p>
    ${wt === 0 || wt === 1 ? (view.forts[HOMES_OF(1 - wt)].owner === wt ? `<p class="g-line ui-enter-2">${I("flame")}${won ? "적 기지 점령" : "기지 상실"}</p>` : `<p class="g-line ui-enter-2">${I("timer")}시간 종료 · 거점 ${ownedBy(view, 0)}:${ownedBy(view, 1)}</p>`) : ""}
    <div class="ui-enter-2" id="stars">${UI.stars(stars, 3, "big")}</div>
    <div class="g-track ui-enter-2" style="margin:0">${I("anchor")}${(me.team === 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0]).map(i => { const f = view.forts[i]; return `<i class="tp ${f.owner < 0 ? "n" : f.owner === me.team ? "b" : "r"}${HOME.includes(i) ? " home" : ""}"></i>`; }).join("")}${I("flag")}</div>
    <p class="g-line ui-enter-2">${I("target")}격침 <b class="g-sc b" style="font-size:var(--ui-t4);min-width:0">${info.score[0]}</b>:<b class="g-sc r" style="font-size:var(--ui-t4);min-width:0">${info.score[1]}</b>${mvp === meIdx ? `<span class="ui-badge" style="position:static;background:var(--ui-accent);color:var(--ui-on-accent)">MVP</span>` : ""}</p>
    <div class="g-res ui-enter-3"><div><b data-cu="${me.kills}">0</b><span>${I("target")}격침</span></div><div><b data-cu="${Math.round(me.dmg)}">0</b><span>${I("flame")}피해</span></div><div><b data-cu="${Math.round(me.earn || 0)}">0</b><span>${I("coins")}크레딧</span></div></div>
    <p class="g-line ui-enter-3">${I("cart")}산 것 <b>${me.buys || 0}</b>개${me.L ? ` · ${I("ship")}${LEG[me.L].n}` : ""}${me.sec ? ` · ${icItem(me.sec)}${ITEM[me.sec].n}` : ""}</p>
    ${info.shell ? `<p class="g-line ui-enter-3">${SHELL_IC}메달 <b>+${info.shell}</b></p>` : ""}
    ${confirm}
    ${MONEY && !won && matchKind === "local" ? `<button class="ui-btn ghost" id="adBtn">${I("coins")}<span>광고 보고 코인 +${AD_COINS}</span></button>` : ""}
    <button class="ui-btn primary ui-enter-3" id="bAgain">${I("rotate-ccw")}${matchKind === "local" ? "다시" : "다시 매칭"}</button>
    ${back}
  </div>`, { key: me.s + "0", y: .17 });
  document.querySelectorAll("[data-cu]").forEach((el, k) => countUp(el, +el.dataset.cu, 700, 250 + k * 150));
  if (GF && won) GF.stars($("stars"));
  $("bAgain").onclick = () => { SFX.click(); if (matchKind === "local") startLocal(); else { if (online && online.match) online.leaveMatch(); if (online && online.party && !online.isLeader()) partyScreen(); else { startOnlineQueue(); } } };
  if ($("bLo")) $("bLo").onclick = () => { SFX.click(); if (online && online.match) online.leaveMatch(); loadout(); };
  if ($("bParty")) $("bParty").onclick = () => { SFX.click(); if (online && online.match) online.leaveMatch(); partyScreen(); };
  if ($("adBtn")) { refreshAd(); $("adBtn").onclick = () => { const s = RewardedAd.status(); if (!s.canShow) return; RewardedAd.show({ coins: AD_COINS, onComplete: c => { UI.toast(`코인 +${c}`, 1400); $("adBtn").disabled = true; }, onSkipped: () => refreshAd() }); }; }
}
function countUp(el, to, ms, delay) { const t0 = performance.now() + (delay || 0); const f = () => { const u = Math.min(1, Math.max(0, (performance.now() - t0) / ms)); el.textContent = Math.round(to * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(f); else if (GF && to) GF.bump(el, 1.15); }; requestAnimationFrame(f); }
// 판 결과 기록 상태 한 줄 (아이콘 + 글)
const RANK_LINE = { sending: ["hourglass", "랭크 기록 중"], pending: ["hourglass", "결과 확인 기다리는 중"], confirmed: ["circle-check", "랭크 반영"], already: ["circle-check", "이미 기록된 판"], unranked: ["user-x", "AI 판 · 랭크 제외"], lonely: ["hourglass", "확인한 사람 없음 · 미반영"], full: ["circle-x", "기록 마감된 판"], expired: ["clock", "기록 시간 지남"], error: ["triangle-alert", "기록 실패 · 랭크 미반영"] };
function rankLine(st) { const L = RANK_LINE[st || "sending"] || RANK_LINE.error; return `${I(L[0])}<span>${L[1]}</span>`; }
function mvpIdx(v) { let b = 0, bs = -1; v.ships.forEach((s, i) => { const x = s.kills * 100 + s.dmg - s.deaths * 30; if (x > bs) { bs = x; b = i; } }); return b; }

// ───────── 코인 (공용 모듈, 결과 화면 광고만 · 판에는 영향 없음) ─────────
const MONEY = !!(window.CoinSystem && window.RewardedAd) && !AUTO && !TEST;
const AD_COINS = 5;
function refreshAd() { const b = $("adBtn"); if (!b || !MONEY) return; const s = RewardedAd.status(); b.disabled = !s.canShow; b.querySelector("span").textContent = s.canShow ? `광고 보고 코인 +${AD_COINS}` : s.label; }
const coinChip = () => MONEY ? `<span class="ui-chip g-coin" aria-label="코인">${I("coins")}<span class="g-coin-n">${CoinSystem.getCoins()}</span></span>` : "";
if (MONEY) addEventListener("gl-coins", () => document.querySelectorAll(".g-coin-n").forEach(e => e.textContent = CoinSystem.getCoins()));

// ───────── 게임 밖 화면 (공용 UI 키트) ─────────
const I = (n, c) => UI.icon(n, c);
// v0.5.1 그림: Higgsfield 생성 이미지(사용자가 웹에서 생성 · 이미지 일부 AI 생성). build.mjs 가 art/web/*.webp 를 window.G038_ART(base64)로 넣고,
// 여기서 한 번 blob 주소로 바꿔 쓴다(실행 중 외부 요청 없음). 그림이 없는 항목·읽기 실패는 원래 선 아이콘·3D 초상 그대로
const ART_OF = { gun: "wpn_naval_gun", torp: "wpn_torpedo", msl: "wpn_antiship_missile", mg: "wpn_autocannon", snipe: "wpn_railgun", clam: "wpn_depth_charge",
  mine: "wpn_mine",
  whale: "mod_reactive_armor", bubble: "wpn_smoke_chaff", dolphin: "mod_gas_turbine", wind: "mod_radar", barnacle: "mod_damage_control", aa: "wpn_ciws" };
const SHIP_ART = { dd: "ship_destroyer", cr: "ship_cruiser", bb: "ship_battleship", ss: "ship_submarine",
  ff: "ship_ff", mn: "ship_monitor", pt: "ship_pt", bs: "ship_yamato" };
for (const k of NEW_SHIPS) SHIP_ART[k] = SHIPS[k].img;   // v2.0 위에서 본 그림(뱃머리 오른쪽)
const ART_URL = {}, artImgs = [];
try { for (const [k, b] of Object.entries(window.G038_ART || {})) { const bin = atob(b), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  ART_URL[k] = URL.createObjectURL(new Blob([u8], { type: "image/webp" })); const im = new Image(); im.src = ART_URL[k]; artImgs.push(im); } } catch (e) { }
for (const k of NEW_SHIPS) if (ART_URL[SHIPS[k].img]) { const im = new Image(); im.src = ART_URL[SHIPS[k].img]; SHIP_IMGS[k] = im; }   // v2.0 그림 배 미리 읽기
const artOk = () => artImgs.length > 0 && artImgs.every(im => im.complete && im.naturalWidth > 0);
const artTag = (n, cls) => ART_URL[n] ? `<img class="g-art${cls ? " " + cls : ""}" src="${ART_URL[n]}" alt="" draggable="false">` : "";
const icItem = (it, cls) => artTag(ART_OF[it], cls) || I(ITEM[it] ? ITEM[it].ic : it === "hull" ? "hull" : "ship", cls);   // v2.1.2: ITEM 에 없는 키(hull·배)도 예외 없이
const icMain = (w, cls) => artTag(ART_OF[w], cls) || I(MAIN_IC[w], cls);
function shipArt(s) { const u = ART_URL[SHIP_ART[s]]; if (!u) return shipPic(s, 0); const im = new Image(); im.className = "g-art g-ship"; im.alt = ""; im.draggable = false; im.src = u; return im; }
// 판 밖 화면. show = 뒤에 실제 3D 배(쇼케이스, 흐림 막 없음) · y = 배가 놓일 화면 높이
let showKey = null, showY = .3, showX = .5;
function openOv(html, show) { const ov = $("ov"); ov.classList.remove("key"); $("box").innerHTML = html; const fd = $("feed"); if (fd) fd.innerHTML = ""; $("banner").classList.remove("on"); ov.classList.add("on"); ov.scrollTop = 0; closeShop(); $("gold").hidden = true; $("vs").hidden = true; cineOn = false; $("cine").hidden = true; $("game").classList.remove("cine"); $("pads").hidden = true; $("game").classList.remove("pads"); padsOn = null;
  const on3 = !!(show && G3D_OK); ov.classList.toggle("show", on3); ov.classList.toggle("lo", on3 && !!show.lo); showKey = on3 ? show.key : null; showY = show && show.y || .3; showX = show && show.x || .5; menuDrawn = false; }
function srvChip() { if (NETMODE === "off") return ""; const o = ensureOnline(); const n = o.counts[o.server]; return `<button class="ui-btn ghost" id="bSrv" style="min-height:40px;padding:0 var(--ui-s3)">${I("server")}서버 ${o.server}<span class="ui-cap" id="srvN">${n != null ? " · " + n + "명" : ""}</span></button>`; }
function menu() {
  mode = "menu"; m = null; view = null; $("hud").hidden = true; $("sk").hidden = true; $("sk2").hidden = true; hudL2 = null; $("snd").hidden = true; handShow(false); hideTip();
  const key = ART_URL.keyart ? `<div class="g-key" aria-hidden="true" style="background-image:url(${ART_URL.keyart})"></div>` : "";
  openOv(`${key}<div class="g-top fix">${srvChip()}<span class="ui-spacer"></span>${shellChip()}${coinChip()}<button class="ui-btn icon" data-snd aria-label="소리" aria-pressed="${!save.mute}">${I(save.mute ? "volume-x" : "volume-2")}</button></div>
  <div class="ui-center">
    ${G3D_OK ? "" : `<div class="g-hero ui-enter"><span id="heroC"></span></div>`}
    <h1 class="g-titleL ui-enter">파이트쉽</h1>
    <p class="ui-sub ui-enter-2">적 기지를 점령하라</p>
    <p class="ui-sub ui-enter-2" style="font-size:11px;opacity:.45;margin-top:-4px">v1.4 · 2026-12-08 업데이트 · 전설 배 13척·비밀 항구</p>
    <button class="ui-btn primary ui-enter-3" id="bGo">${I("play")}출전</button>
    ${NETMODE !== "off" ? `<button class="ui-btn ghost ui-enter-3" id="bFriend">${I("users")}친구와 함께</button>` : ""}
    <button class="ui-btn ghost ui-enter-3" id="bYard">${I("anchor")}조선소</button>
    <button class="ui-btn ghost ui-enter-3" id="bName" style="font-size:13px;opacity:.75">${I("user")}${esc(save.name)}</button>
  </div>`, { key: save.lo.s + "0", y: key ? .5 : .3 });
  $("ov").classList.toggle("key", !!key);
  $("bYard").onclick = () => { SFX.click(); audio(); yard(); };
  document.querySelectorAll("[data-snd]").forEach(b => b.onclick = () => { audio(); setMute(!save.mute); if (!save.mute) SFX.click(); });
  if ($("heroC")) $("heroC").replaceWith(miniCanvas("s", save.lo.s, 120));
  $("bGo").onclick = () => { SFX.click(); audio(); loadout(); };
  if ($("bFriend")) $("bFriend").onclick = () => { SFX.click(); audio(); const o = ensureOnline(); if (!o.party) o.openParty(); partyScreen(); };
  if ($("bSrv")) $("bSrv").onclick = serverSheet;
  $("bName").onclick = () => { SFX.click(); audio(); nameSheet(); };
}
function nameSheet() {
  openOv(`<div class="g-top"><button class="ui-btn icon" id="bBack" aria-label="뒤로">${I("chevron-left")}</button><span class="ui-h">닉네임 설정</span></div>
  <div class="ui-center" style="gap:var(--ui-s3)">
    <p class="ui-sub" style="margin:0">멀티에서 상대방에게 보이는 이름입니다</p>
    <input class="g-input" id="nameIn" maxlength="12" placeholder="닉네임 입력" value="${esc(save.name)}" style="max-width:280px;letter-spacing:.05em;text-transform:none">
    <button class="ui-btn primary" id="bNameOk">${I("check")}저장</button>
  </div>`, { key: "name" });
  $("bBack").onclick = () => menu();
  const inp = $("nameIn");
  inp.style.textAlign = "left"; inp.style.paddingLeft = "16px";
  inp.focus(); inp.select();
  $("bNameOk").onclick = () => { const v = inp.value.trim().slice(0, 12); if (!v) return; save.name = v; persist(); menu(); };
  inp.addEventListener("keydown", e => { if (e.key === "Enter") $("bNameOk").click(); });
}
// v2.1.4 지시 #169 P2-D: 배 고르기 = 큰 실루엣 타일(3D 초상 통일 · 역할 배지 · 보유/잠김) + 선택한 배 상세(스킬 카드 2장 · 체력/속도 ▲▼ · 다음 해금 1줄)
let loLook = null, loPrev = null;
const loThumb = k => ART_URL[SHIP_THUMB[k]] || "";
function loRot() { document.querySelectorAll("#box .lo-row .lo-th img").forEach(im => { const f = () => im.classList.toggle("rot", im.naturalWidth > 0 && im.naturalHeight >= im.naturalWidth); if (im.complete) f(); else im.onload = f; }); }   // 정사각 썸네일 = 위에서 본 세로 그림 → 옆으로 눕혀 4척 방향을 맞춤
function loDet(k) {
  const S = SHIPS[k], R = LO_ROWS[k]; if (!S || !R) return "";
  const base = loPrev && loPrev !== k && SHIPS[loPrev] ? loPrev : k !== save.lo.s ? save.lo.s : null, B = base ? SHIPS[base] : null;
  const mx = { hp: Math.max(...PICK_SHIPS.map(x => SHIPS[x].hp)), spd: Math.max(...PICK_SHIPS.map(x => SHIPS[x].spd)) };
  const st = (lb, v, b, max, c) => `<span class="lo-bar"><span>${lb}</span><i><b style="width:${Math.round(v / max * 100)}%;background:${c}"></b></i><em>${v}${b != null && b !== v ? ` <span class="${v > b ? "up" : "dn"}">${v > b ? "▲" : "▼"}${Math.abs(v - b)}</span>` : ""}</em></span>`;
  const cur = k === save.lo.s && !save.lo.v, dw = cur && WEAPONS[save.lo.w] ? save.lo.w : SHIP_DEFAULT_W[k], W = WEAPONS[dw], lk = !shipOpen(k), sl = sailOf(k + ""), nx = SAILS[sl + 1], games = (save.sg && save.sg[k]) || 0;
  const next = lk ? `${I("lock")}메달 ${SHIP_PRICE[k] || 0} · 두 번 눌러 해금` : nx ? `${I("flag")}${nx[0]}: ${!FREE && nx[2] - games > 0 ? `이 배로 ${nx[2] - games}판 더 · ` : ""}메달 ${nx[3]} · 조선소` : `${I("flag")}최고 페넌트`;
  return `<div class="lo-dh"><b>${S.n}</b><span class="lo-tr">${R.tr}</span></div>
  <div class="lo-sk"><span class="lo-skc">${I(SKILL_ICON[S.sk] || "zap")}<b>${S.skn}</b><small>스킬 · ${S.cd}초</small></span>${W ? `<span class="lo-skc">${icMain(dw, "ui-icon")}<b>${W.n}</b><small>${cur && dw !== SHIP_DEFAULT_W[k] ? "장착 무기" : "기본 무기"}</small></span>` : ""}</div>
  <div class="lo-bars">${st("체력", S.hp, B && B.hp, mx.hp, "#5ee08a")}${st("속도", S.spd, B && B.spd, mx.spd, "#5aa9ff")}${st("화력", R.fp, base ? LO_ROWS[base].fp : null, 100, "#ff6b6b")}</div>
  ${B ? `<p class="lo-vs">${LO_ROWS[base].id} 대비</p>` : ""}<p class="lo-nx">${next}</p>`;
}
function pickHtml() {
  // v1.5: 4종 함선만 표시, 무기 선택 제거, 인벤토리 슬롯 6개 추가
  // v1.6: 배 카드 간결화 — 무기 텍스트 제거, 함종 특징 2태그로 교체
  const lo = save.lo;
  // v1.7(지시 #143): 미션 브리핑 — 세로 목록 4행(실루엣 · ID+역할+특성 · 속도/HP/화력 미니 막대 · 라디오), CG 추천
  const shipCards = PICK_SHIPS.map(k => {
    const dw = SHIP_DEFAULT_W[k] || "gun", R = LO_ROWS[k];
    const bar = (lb, v, c) => `<span class="lo-bar"><span>${lb}</span><i><b style="width:${v}%;background:${c}"></b></i></span>`;
    const lk = !shipOpen(k), pr = SHIP_PRICE[k] || 0;
    return `<button class="g-tile lo-row t-${SHIP_TONE[k] || "gold"}${lk ? " locked" : ""}" data-s="${k}" data-dw="${dw}"${lk ? ` data-lock="1" aria-disabled="true"` : ""} aria-pressed="${lo.s === k && !lo.v}" style="--rc:${R.c}" aria-label="${R.id} ${R.role} ${R.tr}${lk ? " 잠김" : ""}"><span class="lo-th"><img src="${loThumb(k)}" alt="" draggable="false"><span class="lo-role">${R.role}</span>${lk ? I("lock") : ""}</span><span class="lo-id"><b>${R.id}</b>${lk ? `<span class="lo-st">${SHELL_IC}${pr}</span>` : `<span class="lo-st own">${I("check")}</span>`}</span></button>`;
  }).join("");
  const invSlots = Array(6).fill(0).map((_, i) => {
    const wId = (save.inv || [])[i];
    if (wId && WEAPONS[wId]) {
      const sel = lo.w === wId;
      return `<button class="lo-inv-slot has${sel ? " sel" : ""}" data-inv-w="${wId}" title="${WEAPONS[wId].n}">${icMain(wId, "ui-icon")}</button>`;
    }
    return `<span class="lo-inv-slot">${I("lock")}</span>`;
  }).join("");
  return `<div class="lo-op"><span class="lo-opb">OP</span><b>해역 제압</b><span class="lo-goal">적 기함 격침 / 10분</span></div><div class="lo-list">${shipCards}</div><div class="lo-det" id="loDet">${loDet(loLook || lo.s)}</div><p class="g-sec">장착 무기 슬롯</p><div class="lo-inv">${invSlots}</div>`;
}
const LO_ROWS = {   // v1.7 출전 준비 목록 표시값(지시 #143 고정 수치, 실제 능력치는 SHIPS)
  dd: { id: "DD", role: "기동", tr: "빠름·이동 특화", spd: 90, hp: 35, fp: 40, c: "#5aa9ff", sil: "M2 20h48l-4 5H7zM19 14h11v6H19zM24 8h1.6v6H24zM35 17h6v3h-6zM41 18h6v1.2h-6z" },
  cr: { id: "CG", role: "균형", tr: "균형·치유 스킬", spd: 55, hp: 46, fp: 50, c: "#5fdc8a", rec: 1, sil: "M2 19h50l-5 6H6zM15 12h17v7H15zM22 5h2v7h-2zM19 6.5h8V8h-8zM37 16h6v3h-6zM43 16.8h5V18h-5zM6 16h5v3H6z" },
  bb: { id: "BB", role: "중장", tr: "느림·최고 화력", spd: 20, hp: 100, fp: 88, c: "#ff6b6b", sil: "M1 18h52l-5 8H5zM20 8h12v10H20zM24 3h4v5h-4zM8 14h8v4H8zM36 14h8v4h-8zM44 15h7v1.5h-7zM2 15h6v1.5H2z" },
  cv: { id: "항공모함", role: "미래", tr: "함재기 공격·최고 체력", spd: 12, hp: 100, fp: 72, c: "#8fb4d9" },
  gal: { id: "갈레온", role: "역사", tr: "측면 일제포·튼튼함", spd: 40, hp: 62, fp: 70, c: "#e0b04a" },   // v2.0 새 배: 그림(img)으로 표시
  drak: { id: "드래카르", role: "역사", tr: "빠른 돌격선", spd: 85, hp: 30, fp: 45, c: "#e0b04a" },
  tri: { id: "삼단갈레이", role: "역사", tr: "충각 돌격", spd: 75, hp: 39, fp: 50, c: "#e0b04a" },
  junk: { id: "정크선", role: "역사", tr: "화포 수리·버팀", spd: 45, hp: 54, fp: 55, c: "#e0b04a" },
  stlth: { id: "스텔스함", role: "미래", tr: "레이더 스텔스", spd: 78, hp: 33, fp: 55, c: "#7fe3ff" },
  rg: { id: "레일건함", role: "미래", tr: "느림·초장거리", spd: 15, hp: 100, fp: 95, c: "#7fe3ff" },
  hov: { id: "호버크래프트", role: "미래", tr: "최고 속도", spd: 95, hp: 35, fp: 45, c: "#7fe3ff" },
  gbk: { id: "거북선", role: "역사", tr: "철갑 지붕·단단함", spd: 42, hp: 80, fp: 60, c: "#e0b04a" },
  gcor: { id: "유령 해적선", role: "역사", tr: "유령화·기습", spd: 70, hp: 42, fp: 55, c: "#e0b04a" },
  drc: { id: "드론 모함", role: "미래", tr: "드론 떼 출격", spd: 30, hp: 68, fp: 65, c: "#7fe3ff" },
  ss: { id: "SS", role: "은신", tr: "잠항·기습 특화", spd: 45, hp: 56, fp: 72, c: "#b48cff", sil: "M4 21q0-5 10-5h30q8 0 8 5t-8 4H12q-8 0-8-4zM22 10h8l2 6H21zM26 5h1.5v5H26z" },
  ff: { id: "FF", role: "쾌속", tr: "최고속·기습 특화", spd: 100, hp: 37, fp: 42, c: "#5aa9ff" },   // v2.1 추가
};
function clsBadge(s, v, L) { const C = classOf(s, v, L); return C ? `<span class="g-cls" style="--cc:${C.c}">${I(C.ic)}${C.n}</span>` : ""; }   // v0.8 클래스 배지(색 테마 + 선 아이콘)
function loInfo(lo) { // v0.6: 배 능력치 막대(체력·속도·방어·화력·칸·스킬) + 주무기 상성 기호(강함 ▲ / 약함 ▼) · v0.8 클래스 배지 + 함종
  return `<div class="g-clsrow">${clsBadge(lo.s, lo.v)}<span>${SHIPS[lo.s].cls}</span></div>${statHtml(shipStat(lo.s, lo.v))}<div class="g-wsym">${icMain(lo.w, "ui-icon")}${symHtml(lo.w)}</div>`;
}
function bindPick(onChange) {
  loRot();
  document.querySelectorAll("[data-mc]").forEach(el => { const [k, v] = el.dataset.mc.split(":"); el.replaceWith(k === "s" ? shipArt(v) : miniCanvas(k, v)); });
  document.querySelectorAll(".g-tile").forEach(b => b.onclick = () => {
    if (b.dataset.lock) {   // v2.0.3 잠긴 배: 한 번 = 가격 안내, 3초 안에 한 번 더 = 메달로 구매
      const k = b.dataset.s, pr = SHIP_PRICE[k] || 0;
      if (!shellOk(pr)) { SFX.click(); UI.toast(`메달 ${pr} 필요`, 1300); if (GF) GF.bump(b, .97); return; }
      if (b.dataset.arm && Date.now() - +b.dataset.arm < 3000) { shellPay(pr); save.ships = Object.assign({}, save.ships, { [k]: 1 }); save.lo.s = k; save.lo.v = 0; const dw = SHIP_DEFAULT_W[k]; if (dw && WEAPONS[dw]) save.lo.w = dw; persist(); SFX.buy(); UI.toast(`${LO_ROWS[k].id} 입항!`, 1400); loadout(); return; }
      b.dataset.arm = Date.now(); SFX.click(); UI.toast(`메달 ${pr} · 한 번 더 누르면 구매`, 2600); if (GF) GF.bump(b, 1.03); loLook = k; loPrev = null; if ($("loDet")) $("loDet").innerHTML = loDet(k); return;
    }
    SFX.click();
    if (b.dataset.s) { if (b.dataset.s !== save.lo.s) loPrev = save.lo.s; loLook = null; save.lo.s = b.dataset.s; save.lo.v = b.dataset.v ? 1 : 0; const dw = b.dataset.dw; if (dw && WEAPONS[dw]) save.lo.w = dw; }   // v1.5 배 클릭 시 기본 무기 자동 장착
    if (b.dataset.w) save.lo.w = b.dataset.w; save.lo.sl = sailOf(shipKey(save.lo)); persist();
    document.querySelectorAll(".g-tile").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.s ? x.dataset.s === save.lo.s && !!x.dataset.v === !!save.lo.v : x.dataset.w === save.lo.w)));
    document.querySelectorAll(".lo-inv-slot.has").forEach(x => x.classList.toggle("sel", x.dataset.invW === save.lo.w));
    if ($("loInfo")) $("loInfo").innerHTML = loInfo(save.lo); if ($("loDet")) $("loDet").innerHTML = loDet(save.lo.s); if (GF) GF.bump(b, 1.06);
    if (showKey && b.dataset.s) { showKey = save.lo.s + "0"; const A = G3D.showAt; burst(A.x, A.y, 2, 14, 2, { spd: 40, up: 110, life: .9, r: 2.4, cols: WATER_C }); ring(A.x, A.y, "rgba(230,245,255,.8)", 46, .5, 2); SFX.splash(); }
    if (onChange) onChange();
  });
  // v1.5 인벤토리 슬롯 클릭: 소유한 무기 선택
  document.querySelectorAll(".lo-inv-slot.has").forEach(b => b.onclick = () => {
    const w = b.dataset.invW; if (!w || !WEAPONS[w]) return; SFX.click(); save.lo.w = w; persist();
    document.querySelectorAll(".lo-inv-slot").forEach(x => x.classList.toggle("sel", x.dataset.invW === w));
    if ($("loInfo")) $("loInfo").innerHTML = loInfo(save.lo);
    if (onChange) onChange();
  });
}
function loadout() {
  mode = "menu"; loLook = null; loPrev = null;
  // v1.5: 4종 외 배 선택 시 cr로 초기화
  if (!PICK_SHIPS.includes(save.lo.s) || !shipOpen(save.lo.s) || save.lo.v) { const k0 = PICK_SHIPS.find(shipOpen) || PICK_SHIPS[0]; save.lo.s = k0; save.lo.v = 0; const dw = SHIP_DEFAULT_W[k0]; if (dw && WEAPONS[dw]) save.lo.w = dw; persist(); }   // v2.1 회귀 R36: 목록 밖 예전 저장 배 → 목록 첫 열린 배
  openOv(`<div class="g-top"><button class="ui-btn icon" id="bBack" aria-label="뒤로">${I("chevron-left")}</button><span class="ui-h">출전 준비</span><span class="ui-spacer"></span>${FREE && NETMODE === "off" && QS.has("dev") ? `<button class="ui-chip g-inf" id="bInf" aria-pressed="${!!save.inf}" aria-label="테스트: 크레딧 무제한">${I("coins")}${save.inf ? "∞" : "기본"}</button>` : ""}${srvChip()}</div>
  ${pickHtml()}
  <div class="g-gobar"><button class="ui-btn primary" id="bGo">${I("play")}${NETMODE === "off" ? "출전" : "빠른 매칭"}</button></div>`, { key: save.lo.s + "0", y: VW > VH && VH < 540 ? .55 : VW < 600 ? (VH < 720 ? .12 : .15) : .21, x: VW > VH && VH < 540 ? .22 : .5, lo: 1 });
  bindPick(() => { if (online) online.setLoadout(save.lo); });
  $("bBack").onclick = () => { SFX.click(); menu(); };
  if ($("bSrv")) $("bSrv").onclick = serverSheet;
  $("bGo").onclick = () => { SFX.click(); audio(); if (NETMODE === "off") startLocal(); else startOnlineQueue(); };
  if ($("bInf")) $("bInf").onclick = () => { SFX.click(); save.inf = save.inf ? 0 : 1; persist(); const b = $("bInf"); b.setAttribute("aria-pressed", !!save.inf); b.innerHTML = `${I("coins")}${save.inf ? "∞" : "기본"}`; UI.toast(save.inf ? "크레딧 무제한" : "크레딧 기본 규칙", 1100); };
}

// ───────── 온라인 화면: 서버 · 파티 · 매칭 대기 ─────────
function serverSheet() {
  const o = ensureOnline(); SFX.click();
  openOv(`<div class="g-top"><button class="ui-btn icon" id="bBack" aria-label="뒤로">${I("chevron-left")}</button><span class="ui-h">서버</span><span class="ui-spacer"></span></div>
  ${NET.SERVERS.map(n => `<button class="ui-card g-srv ui-item" data-sv="${n}" aria-pressed="${o.server === n}">${I("server")}<b>서버 ${n}</b><span class="ui-val">${I("users")}<span data-cnt="${n}">${o.counts[n] != null ? o.counts[n] : "…"}</span></span></button>`).join("")}
  ${NETMODE === "supa" ? `<button class="ui-btn ghost" id="bRank">${I("trophy")}서버 ${o.server} 랭킹</button>` : `<p class="g-line">${I("trophy")}랭크 <b>${save.rating["s" + o.server] || 1000}</b></p>`}`);
  if ($("bRank")) $("bRank").onclick = () => { SFX.click(); rankSheet(o.server); };
  document.querySelectorAll("[data-sv]").forEach(b => b.onclick = () => { const n = +b.dataset.sv; o.selectServer(n); save.server = n; persist(); SFX.click(); serverSheet(); });
  $("bBack").onclick = () => { SFX.click(); menu(); };
}
// 서버 랭킹 (g038_leaderboard 상위 50)
let rankReq = 0;
function rankSheet(server) {
  const my = ++rankReq;
  openOv(`<div class="g-top"><button class="ui-btn icon" id="bBack" aria-label="뒤로">${I("chevron-left")}</button><span class="ui-h">서버 ${server} 랭킹</span><span class="ui-spacer"></span></div>
  <div id="rkList" style="width:100%;display:flex;flex-direction:column;gap:var(--ui-s2)"><p class="g-line">${I("hourglass")}불러오는 중</p></div>`);
  $("bBack").onclick = () => { SFX.click(); serverSheet(); };
  supaBoard(server, (err, rows) => {
    const el = $("rkList"); if (my !== rankReq || !el) return;
    if (err) { el.innerHTML = `<p class="g-line">${I("triangle-alert")}불러오지 못했어요</p><button class="ui-btn ghost" id="bRetry">${I("rotate-ccw")}다시</button>`; $("bRetry").onclick = () => { SFX.click(); rankSheet(server); }; return; }
    if (!rows.length) { el.innerHTML = `<p class="g-line">${I("trophy")}아직 기록이 없어요</p>`; return; }
    el.innerHTML = rows.map(r => `<div class="ui-card g-mem g-rk${r.name === save.name ? " me" : ""}"><b class="rk">${r.rk}</b><div class="nm">${esc(r.name)}<small>${r.games}판 · ${r.wins}승</small></div><b class="pt">${r.rating}</b></div>`).join("");
  });
}
let partyInfo = null, queueInfo = null;
function partyScreen() {
  const o = ensureOnline(); mode = "party"; $("hud").hidden = true; $("sk").hidden = true; $("sk2").hidden = true; hudL2 = null; $("snd").hidden = true; handShow(false);
  if (!o.party) o.openParty();
  const code = o.party.code, lead = o.isLeader();
  openOv(`<div class="g-top"><button class="ui-btn icon" id="bBack" aria-label="나가기">${I("x")}</button><span class="ui-h">파티</span><span class="ui-spacer"></span>${srvChip()}</div>
  <div class="ui-card ui-center" style="width:100%;gap:var(--ui-s2)"><span class="ui-cap">초대 코드</span><div class="g-code" id="pCode">${code}</div>
  <div class="g-row"><button class="ui-btn ghost" id="bCopy">${I("link")}초대 링크</button><button class="ui-btn ghost" id="bJoin">${I("users")}코드 입력</button></div></div>
  <div id="pMem" style="width:100%;display:flex;flex-direction:column;gap:var(--ui-s2)"></div>
  <div class="g-info" id="pHint"></div>
  ${pickHtml()}
  <div id="pQ" style="width:100%"></div>
  <button class="ui-btn primary" id="bQ">${I("swords")}${lead ? "파티 매칭" : "방장 대기"}</button>`);
  bindPick(() => { o.setLoadout(save.lo); });
  $("bBack").onclick = () => { SFX.click(); o.leaveParty(); menu(); };
  if ($("bSrv")) $("bSrv").onclick = serverSheet;
  $("bCopy").onclick = () => { const url = location.origin + location.pathname + "?room=" + code + (NETMODE === "bc" ? "&net=bc" : "&online=1"); try { navigator.clipboard.writeText(url).then(() => UI.toast("링크 복사됨", 1400), () => UI.toast(url, 3000)); } catch (e) { UI.toast(url, 3000); } };
  $("bJoin").onclick = joinSheet;
  $("bQ").onclick = () => { SFX.click(); if (!o.isLeader()) return; if (o.queue) { o.leaveQueue(); } else startOnlineQueue(); };
  $("bQ").disabled = !lead;
  renderParty(); renderQueue();
}
function joinSheet() {
  const o = ensureOnline();
  openOv(`<div class="g-top"><button class="ui-btn icon" id="bBack" aria-label="뒤로">${I("chevron-left")}</button><span class="ui-h">코드 입력</span><span class="ui-spacer"></span></div>
  <input class="g-input" id="cIn" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="••••••" aria-label="초대 코드">
  <button class="ui-btn primary" id="bOk">${I("users")}참가</button>`);
  const inp = $("cIn"); inp.focus();
  $("bBack").onclick = () => { SFX.click(); partyScreen(); };
  $("bOk").onclick = () => { const c = inp.value.trim().toUpperCase(); if (!validCode(c)) { UI.toast("코드 6자리", 1400); return; } SFX.click(); o.openParty(c); partyScreen(); };
}
function renderParty() {
  if (mode !== "party" || !online || !online.party || !$("pMem")) return;
  const o = online, ms = partyInfo && partyInfo.code === o.party.code ? partyInfo.members : [{ id: myId, name: save.name, lo: save.lo }], lead = o.leader();
  const rows = ms.map(x => `<div class="ui-card g-mem"><span data-pm="${x.lo ? x.lo.s : "cr"}"></span><div class="nm">${esc(x.name || "선장")}${x.id === myId ? " (나)" : ""}<small>${x.lo ? SHIPS[x.lo.s].n + " · " + WEAPONS[x.lo.w].n : ""}</small></div>${x.id === lead ? I("crown") : ""}</div>`);
  for (let k = ms.length; k < TEAM_N; k++) rows.push(`<div class="ui-card g-mem empty">${I("users")}<div class="nm">빈자리<small>매칭 때 AI가 채움</small></div></div>`);
  $("pMem").innerHTML = rows.join("");
  document.querySelectorAll("[data-pm]").forEach(el => el.replaceWith(shipArt(el.dataset.pm)));
  const h = partyInfo ? partyInfo.hint : partyHint([save.lo]); $("pHint").innerHTML = `${I(h.k === "ok" ? "check" : h.k === "rec" ? "lightbulb" : "triangle-alert")}<span>${h.t}</span>`;
  const b = $("bQ"); if (b) { b.disabled = !o.isLeader(); b.innerHTML = `${I("swords")}${o.isLeader() ? (o.queue ? "매칭 취소" : "파티 매칭") : "방장 대기"}`; b.classList.toggle("primary", !o.queue); b.classList.toggle("ghost", !!o.queue); }
}
function renderQueue() {
  const el = $("pQ") || $("qBox"); if (!el) return;
  if (!queueInfo) { el.innerHTML = ""; return; }
  const w = Math.min(1, queueInfo.wait / NET.FILL_WAIT);
  el.innerHTML = `<p class="g-line">${I("timer")}매칭 중 <b>${queueInfo.n}</b>/6 · ${Math.floor(queueInfo.wait)}초</p><div class="g-wait"><i style="width:${(w * 100).toFixed(0)}%"></i></div>`;
}
function startOnlineQueue() {
  const o = ensureOnline(); if (save.lo.v && !ownsVar(save.lo.s)) save.lo.v = 0; o.setLoadout(save.lo);
  if (!o.party) o.openParty();
  if (o.party.members.length <= 1 && mode !== "party") { // 혼자: 대기 화면
    mode = "queue";
    openOv(`<div class="g-top fix"><span class="ui-spacer"></span>${srvChip()}</div><div class="ui-center">${G3D_OK ? "" : `<div class="g-hero"><span id="heroC"></span></div>`}<p class="ui-h">빠른 매칭</p><div id="qBox" style="width:100%"></div><button class="ui-btn ghost" id="bCancel">${I("x")}취소</button></div>`, { key: save.lo.s + "0", y: .3 });
    if ($("heroC")) $("heroC").replaceWith(miniCanvas("s", save.lo.s, 120));
    $("bCancel").onclick = () => { SFX.click(); o.leaveQueue(); loadout(); };
  }
  setTimeout(() => { o.joinQueue(); renderParty(); }, 300); // 파티 presence 가 먼저 자리 잡게
}
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
function onNet(k, d) {
  if (k === "counts") { const o = online; const el = $("srvN"); if (el) el.textContent = d[o.server] != null ? " · " + d[o.server] + "명" : ""; document.querySelectorAll("[data-cnt]").forEach(e => { const n = d[e.dataset.cnt]; e.textContent = n != null ? n : "…"; }); }
  else if (k === "party") { const prevN = partyInfo ? partyInfo.members.length : 0; partyInfo = d; renderParty(); if (d.members.length > prevN && prevN) { SFX.ready(); UI.toast("파티 합류", 1200); } }
  else if (k === "queue") { queueInfo = d; renderQueue(); renderParty(); }
  else if (k === "matchFound") { queueInfo = null; if (mode === "queue" || mode === "party") openOv(`<div class="ui-center"><p class="ui-h">${I("swords")}상대를 찾았어요</p></div>`); }
  else if (k === "start") { const kind = d.host ? "host" : "client"; beginMatch(kind, online.match.seed, d.roster, Math.max(0, d.me), d.host ? online.match.m : null); }
  else if (k === "end") { if (mode === "play") finishMatch({ win: d.win, score: d.score, h: d.h }); }
  else if (k === "confirm") { const el = $("rcN"); if (el) el.textContent = d.n; }
  else if (k === "rank") { const el = $("rkLine"); if (el && online && online.match && online.match.mid === d.mid) { el.innerHTML = rankLine(d.st); if (d.st === "confirmed" && GF) GF.bump(el, 1.08); } }
  else if (k === "peer") { const p = roster && roster[d.i]; if (p && mode === "play") UI.toast(`${p.name} ${d.away ? "연결 끊김 · AI가 대신" : "돌아옴"}`, 1800, "top"); }
  else if (k === "hostLost") { if (mode === "play") finishMatch({ win: -2, score: view.score.slice(), lost: true }); else if (mode !== "menu") { UI.toast("방장 연결 끊김", 1800); partyScreen(); } }
}

// ───────── 덤덤항 상점 (v0.4) — 글은 world.md (화면 한 줄 15자 안팎, 도감 글은 꾹 눌러 시트 안에서만) ─────────
const ITEM = {   // v0.5: 실제 함정 장비 용어(일반 구경·등급 + 가상 마크 번호, 실제 상표·제품·해군 이름 없음)
  shot: { n: "76mm Flak", s: "가까이서 넓게 터짐", c: "근접 신관 76mm 대공포. 가까운 적에게 파편을 넓게 뿌린다. 멀면 흩어져 약해진다.", ic: "w-shot", tab: "short" },
  mg: { n: "40mm Autocannon", s: "작은 탄을 빠르게 연사", c: "예광탄이 섞인 40mm 기관포. 한 발은 약하지만 쉬지 않고 쏜다.", ic: "w-mg", tab: "mid" },
  arc: { n: "Mortar Mk.3", s: "섬 너머로 곡사", c: "높이 쏘아 올리는 함정용 박격포. 섬 뒤의 적 머리 위로 떨어지고, 떨어질 자리가 미리 보인다.", ic: "w-arc", tab: "long" },
  snipe: { n: "Railgun Mk.1", s: "충전했다가 한 발", c: "전자기로 탄을 쏘는 시험 무기. 오래 충전할수록 세지고 멀리 간다. 섬에 막힌다.", ic: "w-snipe", tab: "long" },
  fish: { n: "EMP Burst", s: "적 사이로 튀는 전자파", c: "전자기 펄스를 터뜨린다. 가까이 붙은 적들 사이를 차례로 튀며 잠깐 느리게 만든다.", ic: "w-fish", tab: "magic" },
  clam: { n: "Depth Charge Pattern", s: "폭압으로 적을 끌어모음", c: "폭뢰를 원형으로 깔아 터뜨린다. 물살이 가운데로 빨려 들어 근처 적을 끌어 모은다.", ic: "w-clam", tab: "magic" },
  rkt: { n: "Rocket Pod", s: "가까이 4연발 로켓", c: "무유도 로켓 4발을 부채꼴로 한꺼번에 쏜다. 가까울수록 다 맞는다.", ic: "w-rkt", tab: "short" },
  laser: { n: "Laser Mk.2", s: "즉시 닿는 빔", c: "탄이 날아가지 않고 바로 닿는 고출력 빔. 0.5초 동안 지지며, 섬에 막힌다.", ic: "w-laser", tab: "mid" },
  // v0.7 새 무기(일반 함종·구경 + 가상 마크 번호, 실제 제품·해군 이름 없음)
  flame: { n: "Flamethrower Mk.4", s: "앞쪽 부채꼴 화염", c: "선수 화염 방사기. 앞쪽 부채꼴 안의 적을 한꺼번에 태우고, 불이 붙은 배는 잠시 더 탄다. 잠항하면 꺼진다.", ic: "w-flame", tab: "short" },
  harp: { n: "Grapple Gun Mk.2", s: "맞히면 끌어당김", c: "줄 달린 갈고리 작살포. 맞은 적을 잠깐 내 쪽으로 끌어온다. 섬에 막히고, 채프에 빗나간다.", ic: "w-harp", tab: "short" },
  drone: { n: "Attack Drone Mk.1", s: "쫓아가 쏘는 드론 2대", c: "소형 공격 드론 두 대를 띄운다. 7초 동안 가까운 적을 쫓아가 기총을 쏜다. CIWS에 떨어지고 전자전에 길을 잃는다.", ic: "w-drone", tab: "mid" },
  plasma: { n: "Plasma Bolt Mk.1", s: "느리게 뚫고 지나감", c: "느린 플라스마 덩어리. 배를 뚫고 지나가 뒤의 배까지 맞힌다. 섬에 막힌다.", ic: "w-plasma", tab: "mid" },
  atorp: { n: "Acoustic Torpedo Mk.5", s: "잠항한 배도 추적", c: "소리를 따라가는 느린 유도 어뢰. 잠항한 잠수함까지 쫓아가 맞힌다. 바위와 섬에 막힌다.", ic: "w-atorp", tab: "mid" },
  cruise: { n: "Cruise Missile Mk.4", s: "옆으로 돌아 들어옴", c: "옆으로 크게 꺾여 나갔다가 돌아 들어오는 장거리 미사일. 우리 편이 본 적이면 시야 밖도 노린다. CIWS와 전자전에 약하다.", ic: "w-cruise", tab: "long" },
  cluster: { n: "Cluster Shell Mk.2", s: "공중에서 6발로 갈라짐", c: "떨어질 자리 위에서 작은 탄 여섯 발로 갈라져 넓게 떨어진다. 모여 있는 적에게 좋다.", ic: "w-cluster", tab: "long" },
  howz: { n: "155mm Howitzer", s: "아주 멀리 크게 한 방", c: "가장 멀리 닿는 곡사포. 우리 편이 본 적에게 느리고 크게 떨어진다. 가까운 적은 못 쏜다.", ic: "w-howz", tab: "long" },
  smoke: { n: "Smoke Screen", s: "구름 안은 조준 불가", c: "다쳤을 때 짙은 연막을 피운다. 구름 안의 배는 가까이 온 적만 조준할 수 있다.", ic: "w-smoke", tab: "magic", sym: [["조준", 0]] },
  jam: { n: "EW Jammer Mk.1", s: "유도탄이 빗나감", c: "전자전 교란 장비. 잠깐 내 둘레에 들어온 적 미사일·드론·함재기가 표적을 잃는다.", ic: "w-jam", tab: "magic", sym: [["미사일", 0]] },
  sonar: { n: "Sonar Ping", s: "숨은 적을 드러냄", c: "강한 음파를 쏜다. 둘레의 적이 4초 동안 드러나고(잠항도 풀림) 조금 더 아프게 맞는다.", ic: "w-sonar", tab: "magic", sym: [["잠수함", 0]] },
  repd: { n: "Repair Drone", s: "다친 아군 수리", c: "가장 다친 우리 배(나 포함)에게 수리 드론이 날아가 3초 동안 고친다.", ic: "w-repd", tab: "magic" },
  whale: { n: "Reactive Armor", s: "모든 피해 조금 감소", c: "반응 장갑판. 모든 피해를 조금씩 덜 받고, 작은 탄은 더 잘 막는다.", ic: "m-whale", tab: "mod", sym: [["기관포", 0]] },
  bubble: { n: "Chaff Decoy", s: "첫 공격 한 번 회피", c: "채프와 플레어를 뿌려 첫 공격 한 번을 빗나가게 한다. 잠시 뒤 다시 장전된다.", ic: "m-bubble", tab: "mod", sym: [["어뢰", 0]] },
  dolphin: { n: "Gas Turbine Boost", s: "평소 속도 증가", c: "가스 터빈 출력을 올려 평소 속도가 빨라진다.", ic: "m-dolphin", tab: "mod" },
  wind: { n: "Combat Data Link", s: "스킬 대기 짧게", c: "전투 정보 연동. 함 스킬을 더 빨리 다시 쓸 수 있다.", ic: "m-wind", tab: "mod" },
  barnacle: { n: "Damage Control Team", s: "교전 밖에서 천천히 수리", c: "손상 통제반. 한동안 맞지 않으면 구멍을 조금씩 막는다.", ic: "m-barnacle", tab: "mod" },
  aa: { n: "CIWS Mk.9", s: "다가오는 미사일 격추", c: "근접 방어 기관포. 나를 노리는 미사일을 쏘아 떨어뜨린다. 어뢰와 포탄은 못 막는다.", ic: "m-aa", tab: "mod", sym: [["미사일", 0]] },
  // v0.8 새 모듈 6종(일반 장비 이름 + 가상 마크 번호, 실제 제품·해군 이름 없음)
  sboost: { n: "Shield Booster Mk.2", s: "위기 때 3초 보호막", c: "체력이 35% 아래로 떨어지는 순간 3초 동안 보호막을 펼쳐 받는 피해를 크게 줄인다. 22초에 한 번.", ic: "m-sboost", tab: "mod" },
  cap: { n: "Capacitor Pack Mk.1", s: "맞히면 스킬 빨리 참", c: "에너지 충전팩. 적에게 피해를 줄 때마다 함 스킬 대기 시간이 조금씩 줄어든다.", ic: "m-cap", tab: "mod" },
  buoy: { n: "Sonar Buoy Mk.3", s: "숨은 적 멀리서 조준", c: "선체 둘레에 소나 부표를 띄운다. 숨은 잠수함과 연막 속 적을 더 멀리서 조준한다.", ic: "m-buoy", tab: "mod", sym: [["잠수함", 0], ["연막", 0]] },
  foam: { n: "Fire Suppression Mk.2", s: "불·감속·끌림 짧게", c: "소화·응급 복구 장비. 불붙음, 전자파 감속, 작살 끌림이 훨씬 빨리 풀린다.", ic: "m-foam", tab: "mod", sym: [["화염", 0], ["작살", 0]] },
  afterb: { n: "Thruster Overcharge Mk.1", s: "맞으면 잠깐 가속", c: "추진기 과급 장치. 맞는 순간 1.5초 동안 빨라져 위험에서 빠져나간다. 6초에 한 번.", ic: "m-afterb", tab: "mod" },
  mag: { n: "Extended Magazine Mk.2", s: "보조 무기 빨리 장전", c: "탄약 확장 탄창. 보조 무기 재장전이 빨라지고, 레일건은 더 빨리 충전된다.", ic: "m-mag", tab: "mod" },
  plate: { n: "Reinforced Hull Mk.3", s: "최대 체력 +12%", c: "선체 늑골을 덧대 보강했다. 최대 체력이 늘어난다.", ic: "heart", tab: "mod" },
  salvage: { n: "Salvage Crane Mk.1", s: "격침 보상 +40%", c: "인양 크레인. 적을 격침하거나 도울 때 건지는 크레딧이 늘어난다.", ic: "piggy-bank", tab: "mod" },
  fcs: { n: "Fire Control Mk.5", s: "무기 피해 +8%", c: "사격 통제 레이더. 모든 무기의 명중 피해가 조금 오른다.", ic: "target", tab: "mod" },
  hull2: { n: "Armor Belt", s: "모듈 칸 +1, 장갑 +", c: "현측에 장갑 띠를 둘렀다. 모듈 칸이 하나 늘고 장갑이 오른다.", ic: "hull", tab: "hull" },
  hull3: { n: "Citadel Armor", s: "모듈 칸 +1, 더 단단", c: "핵심 구역 장갑 강화. 모듈 칸이 또 하나 늘고 속도도 조금 오른다.", ic: "hull", tab: "hull" },
};
const MAIN_IC = { gun: "w-gun", torp: "w-torp", msl: "w-msl", mine: "w-mine", scatter: "w-scatter", coil: "w-coil" }, MAIN_TAB = { mine: "short", scatter: "short", gun: "mid", msl: "mid", torp: "long", coil: "long" };
const MAIN_TXT = { gun: "곡사 3연발", torp: "두 발, 큰 한 방", msl: "끝까지 추적", mine: "앞길에 설치", scatter: "근거리 5발 퍼짐", coil: "초장거리 단발 고속" };
const SHOP_TABS = [["short", "w-shot", "근거리"], ["mid", "w-mg", "중거리"], ["long", "w-snipe", "장거리"], ["magic", "zap", "특수"], ["mod", "shield", "모듈"], ["hull", "hull", "장갑"], ["ship", "ship", "조선"]];   // v0.8 지시 #103-3: 배를 사는 조선(가장 큰 '상점')은 탭 줄 맨 끝
// v0.6 기지 상점 5곳(근·중·장·특수 무기 + 조선소) + 장비점: 부두 안에 키오스크로 서 있고, 누르면 그 분류 목록이 열린다. 빨강 팀은 180° 돌린 자리
const PAD_DEF = [["short", "w-shot", "#ff9f43", "근거리"], ["mid", "w-mg", "#4fc3f7", "중거리"], ["long", "w-snipe", "#7ddc8a", "장거리"], ["magic", "zap", "#b98cff", "특수"], ["ship", "ship", "#ffcf4d", "조선소"], ["mod", "shield", "#cfd8dc", "장비"]];
const PAD_AT = [[700, 2215], [760, 2195], [840, 2195], [900, 2215], [650, 2255], [950, 2255]];
const PADS = [0, 1].flatMap(t => PAD_DEF.map((d, j) => ({ t, tab: d[0], ic: d[1], c: d[2], lb: d[3], x: t ? AW - PAD_AT[j][0] : PAD_AT[j][0], y: t ? AH - PAD_AT[j][1] : PAD_AT[j][1] })));
const LEG_DESC = { ghost: "안개 속에서 나타난다는 유령선. 빠르지만 선체가 약하고, 잠깐 투명해져 모든 공격을 흘려 보낸다.",
  pan: "넓은 갑판에 2층 누각을 올린 판옥선. 칸이 많고 튼튼하지만 느리고 화력이 약하다. 양옆으로 일제히 포를 쏜다.",
  turtle: "쇠못 박힌 등딱지를 덮은 거북선. 단단하지만 느리고, 들이받아 적을 밀어낸다.",
  air: "헬기 갑판을 단 지원함. 쿨타임이 길지만 예고 뒤 줄 폭격으로 적을 한꺼번에 때린다.",
  cv: "긴 비행갑판의 항공모함. 직접 화력은 약하지만 전투기 3대가 날아가 대신 싸운다.",
  black: "전설 속 검은 해적선. 모든 능력치가 뛰어나고, 사방으로 포탄을 퍼붓는다.",
  nuke: "가장 비싼 최강의 배. 무기 칸이 적고 궁극기 대기가 아주 길지만, 핵 미사일은 넓은 바다를 한 번에 휩쓴다.",
  bismarck: "대서양의 사냥꾼. 거대한 측면 포탑으로 일제히 쏘고, 두꺼운 장갑이 적의 포탄을 튕겨낸다. 맵 중간 비밀 항구 전용.",
  hood: "영국 고속 순양전함. 빠른 속도로 적을 압도하며, 순간 가속으로 사거리 밖으로 빠져나온다. 두 번째 스킬 토마호크로 멀리 있는 적을 노린다. 맵 중간 비밀 항구 전용.",
  pearl: "전설의 해적선. 사상 최고속이지만 선체가 약하고, 사방으로 포탄을 흩뿌린다. 맵 중간 비밀 항구 전용.",
  enterprise_e: "미 해군 최정예 항공모함. 직접 화력은 약하지만 전투기 편대가 멀리서 대신 싸운다. 모듈 칸 4개. 맵 중간 비밀 항구 전용.",
  titan: "미래형 초대형 전함. 느리지만 불침이고, 위성에서 유도 폭격을 내린다. 맵 중간 비밀 항구 전용.",
  leviathan: "심해의 거대 괴물 잠수함. 위협적인 화력을 갖추고, 완전 투명화로 모든 공격을 흘려낸다. 맵 중간 비밀 항구 전용." };
const STAT_MAX = { hp: Math.max(...SHIP_KEYS.map(k => SHIPS[k].hp), ...LEG_KEYS.map(k => LEG[k].hp)), spd: Math.max(...SHIP_KEYS.map(k => SHIPS[k].spd), ...LEG_KEYS.map(k => LEG[k].spd)), def: Math.max(...LEG_KEYS.map(k => LEG[k].def)), fire: Math.max(...LEG_KEYS.map(k => LEG[k].fire)) };
const STAT_AVG = { hp: SHIP_KEYS.reduce((a, k) => a + SHIPS[k].hp, 0) / SHIP_KEYS.length, spd: SHIP_KEYS.reduce((a, k) => a + SHIPS[k].spd, 0) / SHIP_KEYS.length };
function shipStat(s, v, L) {   // 화면용 능력치 한 묶음(기본 배·변형 배·전설 배)
  if (L) { const X = LEG[L]; return { hp: X.hp, spd: X.spd, def: X.def, fire: X.fire, ws: X.ws, slot: X.slot, sk: X.skn, cd: X.cd, skk: X.sk }; }
  const S = SHIPS[s], V = v ? VARS[s] : null; return { hp: V && V.hp || S.hp, spd: V && V.spd || S.spd, def: 0, fire: 1, ws: 1, slot: 2, sk: V ? V.sk : S.skn, cd: V && V.cd || S.cd, skk: S.sk };
}
function statHtml(st, mini) {   // 막대 + 숫자(아이콘 먼저). 평균보다 확실히 높으면 금색, 낮으면 붉은색
  const bar = (ic, lb, u, txt, cls) => `<span class="st" title="${lb}">${I(ic)}<span class="lb">${lb}</span><i class="bar"><b class="${cls}" style="width:${Math.round(clamp(u, .05, 1) * 100)}%"></b></i><em>${txt}</em></span>`;
  const rel = (v, a) => v >= a * 1.12 ? "hi" : v <= a * .88 ? "lo" : "";
  const pips = `<span class="st" title="칸">${I("layers")}<span class="lb">칸</span><span class="pips">${'<i class="pip"></i>'.repeat(1 + st.ws)}${st.ws ? "" : '<i class="pip x"></i>'}<i class="sp"></i>${'<i class="pip m"></i>'.repeat(st.slot)}</span></span>`;
  return `<div class="g-stat${mini ? " mini" : ""}">${bar("heart", "체력", st.hp / STAT_MAX.hp, st.hp, rel(st.hp, STAT_AVG.hp))}${bar("gauge", "속도", st.spd / STAT_MAX.spd, st.spd, rel(st.spd, STAT_AVG.spd))}${bar("shield", "방어", st.def / STAT_MAX.def, Math.round(st.def * 100) + "%", st.def >= .15 ? "hi" : "")}${bar("flame", "화력", st.fire / STAT_MAX.fire, "×" + st.fire, st.fire > 1.05 ? "hi" : st.fire < .95 ? "lo" : "")}${pips}${mini ? "" : `<span class="st sk">${I(SKILL_ICON[st.skk] || "zap")}<b>${st.sk}</b><span class="lb" style="width:auto">· 대기 ${st.cd}초</span></span>`}</div>`;
}
const legPic = {};   // 전설 배 초상(3D 모델 3/4 각도, 한 번만 그림)
function legImg(k) { if (!(k in legPic)) { const c = G3D_OK && G3D.portrait ? G3D.portrait(k + "0") : null; legPic[k] = c ? c.toDataURL() : ""; } if (legPic[k]) { const im = new Image(); im.src = legPic[k]; im.alt = ""; return im; } return miniCanvas("s", LEG[k].c, 56); }
const KEEPER = {   // v0.5: 보급관(항만 보급소) 한 줄 — 짧은 작전 말투
  first: "보급관입니다. 장비 하나 골라 가세요.",
  enter: "보급소 열렸습니다. 필요한 것 말씀하세요.",
  tip: "어뢰 상대라면 채프부터 챙기세요.",
  poor: "크레딧 부족. 전투로 더 벌어 오세요.",
  hull: "장갑 보강 완료. 훨씬 단단해졌습니다.",
  upgrade: "장착 완료. 무운을 빕니다.",
  neutral: "어느 함대든 보급은 공평합니다.",
  magic: "실험 장비입니다. 사용 전 확인하세요.",
  bounty: "적 에이스 확인. 격침하면 보너스입니다.",
  yard: "조선소입니다. 크레딧으로 배를 바꿔 탈 수 있습니다.",
  remote: "보급선 배달입니다. 부두 밖은 값 +35%.",
  ship: "출항 준비 완료. 새 배입니다.",
  market: "비밀 항구에 오신 걸 환영합니다. 역사·미래 전설 함선만 취급합니다.",
  mkShip: "전설 함선 취급소입니다. 맵 중간에서만 살 수 있는 배입니다.",
};
// 문 사장(여덟손 문어) 얼굴 — 캐릭터 그림이라 아이콘 대신 색 그림
const KEEPER_FACE = `<svg class="sh-face" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#1d3a5c" stroke="#ffcf4d" stroke-width="2.5"/><circle cx="24" cy="24" r="16.5" fill="none" stroke="#ffcf4d" stroke-width="1" opacity=".55"/><g fill="none" stroke="#e9f1ff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M24 35V17"/><path d="M15.5 26a8.5 8.5 0 0 0 17 0"/><path d="M13 26h4M31 26h4"/><circle cx="24" cy="13.5" r="3"/><path d="M19 20h10"/></g></svg>`;   // 보급관 배지(닻 휘장)
let shopPick = null, buyFx = null, goldAnim = null, cmpOpen = null, shopSess = 0;   // cmpOpen: 상세(수치·상성)를 펼친 카드(고른 카드와 같을 때만 펼침)   // v2.1.2 P1-B: 고른 카드 · 구매 성공 연출 대기 · 크레딧 줄어드는 숫자
let remoteSaid = false, shopOn = false, shopAuto = false, shopTab = "mid", shopSay = null, shopSig = "", sellArm = null, pendBuy = null, shopFirstOpen = true, magicSaid = false, lpTimer = 0, lpFired = false, shopDetail = null, atMarketShop = false, lockedTab = null;
const meShip = () => view && mode === "play" ? view.ships[meIdx] : null;
const shopReady = s => !!s && canShop(s);   // 부두·시장(제값·전설 배·상점 패드)
const shopOpen = s => !!s && !!view;   // v0.9 원격 보급: 살아 있으면 어디서든 시트를 연다
const itemTab = it => ITEM[it] ? ITEM[it].tab : "mod";
function symHtml(it) {   // 상성 기호(글 대신): 무기 = 강한 배 ▲ / 약한 배 ▼, 막는 모듈 = 막는 것 ▼
  const M = MULT[it];
  if (M) { const up = SHIP_KEYS.filter(k => M[k] >= 1.15).map(k => SHIPS[k].cls), dn = SHIP_KEYS.filter(k => M[k] < .9).map(k => SHIPS[k].cls); return up.length || dn.length ? `<span class="g-sym">${up.map(x => `<span class="up">${x}▲</span>`).join(" ")} ${dn.map(x => `<span class="dn">${x}▼</span>`).join(" ")}</span>` : ""; }
  const S = ITEM[it] && ITEM[it].sym; return S ? `<span class="g-sym">${S.map(x => `<span class="dn">${x[0]}▼</span>`).join(" ")}</span>` : "";
}
// v2.1.4 #169 상세(비교 패널 아래): 설명 · 지금 장비와 나란히 수치 · 전체 상성표
function cmpDetail(me, it) {
  const I0 = ITEM[it], W = SUBW[it]; if (!I0 && !W) return "";
  const cur = W && me.sec && me.sec !== it ? SUBW[me.sec] : null, a = wStats(cur), b = wStats(W);
  const tbl = W ? `<table class="cm-tb"><tr><th></th><th>${cur ? esc(ITEM[me.sec].n) : "지금"}</th><th>${esc(I0.n)}</th></tr>${b.map((x, i) => `<tr><td>${x[0]}</td><td>${cur && a[i][1] != null && a[i][0] === x[0] ? a[i][1] : "—"}</td><td>${x[1] != null ? x[1] : "—"}${cur && x[1] != null && a[i][1] != null && x[0] === a[i][0] ? " " + dTag("", x[1] - a[i][1]).replace(/<span class="(up|dn)"> /, '<span class="$1">') : ""}</td></tr>`).join("")}</table>` : "";
  return `<div class="cm-d"><p>${esc(I0.c || I0.s)}</p>${tbl}${symHtml(it) ? `<div class="cm-sym">${symHtml(it)}</div>` : ""}</div>`;
}
// v2.1.2 P1-A: 카드 → 사기 요청. 장갑 카드(hull2·hull3)는 단계(lv)를 그대로 실어 보낸다
const buyAct = it => it === "hull2" || it === "hull3" ? { k: "buy", it: "hull", lv: it === "hull2" ? 2 : 3 } : { k: "buy", it };
// 결제 전 견적: 값 · 교체로 돌려받는 돈(보조 무기 매각 / 배 보상) · 실제 차감
function buyQuote(me, a) {
  const it = a.it; let cost = 0, refund = 0, old = "";
  if (it === "hull") cost = priceOf(me, HULL[a.lv || me.hull + 1].cost);
  else if (LEG[it]) { const lb = legBack(me, it); cost = LEG[it].cost; refund = legTrade(me) + lb.back; old = [me.L ? LEG[me.L].n : "", ...lb.out.map(x => ITEM[x] ? ITEM[x].n : x)].filter(Boolean).join(" · "); }
  else if (SUBW[it]) { cost = priceOf(me, SUBW[it].cost); if (me.sec && me.sec !== it) { refund = Math.floor(SUBW[me.sec].cost * ECON.sell); old = ITEM[me.sec] ? ITEM[me.sec].n : me.sec; } }
  else if (MODS[it]) cost = priceOf(me, MODS[it].cost);
  return { cost, refund, net: cost - refund, old };
}
function shopAct(a) {   // 방장·혼자 판: 다음 걸음에 반영 · 참가자: 방장에게 요청(방장이 확인해 반영)
  if (matchKind === "client") {
    if (online) {
      online.clientShop(a);
      // LEG ship 구매 시 클라이언트 view 즉시 반영 — 스냅샷 도착 전 freeze 방지
      if (a.k === "buy" && LEG[a.it]) { const ms = meShip(); if (ms) { const tr = legTrade(ms); ms.gold = Math.max(0, ms.gold - LEG[a.it].cost + tr); setLegend(ms, a.it); renderShop(); } }
    }
  } else pendBuy = a;
}
function recItem(me) {   // 추천 카드: 상대 조합을 보고 막는 품목 하나(살 수 있고 아직 없을 때만)
  const it = counterPick(view, me); return it && !shopCheck(view, me, { k: "buy", it }) ? it : null;
}
function openShop(auto, tab) {
  const me = meShip(); if (!me || mode !== "play") return;
  atMarketShop = inMarket(me);
  $("shop").dataset.mk = atMarketShop ? "1" : "";
  shopOn = true; shopSess++; shopAuto = !!auto; sellArm = null; shopDetail = null; shopPick = null; cmpOpen = null;
  const sheet = $("shop"); sheet.classList.add("on"); if ($("pads")) $("pads").hidden = true; padsOn = false;
  if (tab) { shopTab = tab; lockedTab = atMarketShop ? null : tab; const d = PAD_DEF.find(x => x[0] === tab); shopSay = { t: atMarketShop && tab === "ship" ? KEEPER.market : tab === "ship" ? KEEPER.yard : `${d ? d[3] : ""} 상점입니다.` }; shopFirstOpen = false; shopSig = ""; renderShop(); hideTip(); return; }
  if (shopFirstOpen) { shopFirstOpen = false; shopSay = { t: !save.shopT ? KEEPER.first : KEEPER.enter }; if (!save.shopT) { save.shopT = 1; persist(); } }
  else if (!canShop(me) && !remoteSaid) { remoteSaid = true; shopSay = { t: KEEPER.remote }; }
  else if (view.t >= ECON.magicAt && !magicSaid) { magicSaid = true; shopSay = { t: KEEPER.magic }; shopTab = "magic"; }
  else if (view.ships.some(o => o.team !== me.team && (o.streak || 0) >= ECON.bAt)) shopSay = { t: KEEPER.bounty };
  else { const r = recItem(me); shopSay = r ? { rec: r } : { t: KEEPER.neutral }; if (r) shopTab = itemTab(r); }
  shopSig = ""; renderShop(); hideTip();
}
function closeShop() { shopSess++; shopPick = null; buyFx = null; cmpOpen = null; shopOn = false; shopAuto = false; shopTouch = false; lockedTab = null; const el = $("shop"); el.classList.remove("on"); el.dataset.tab = ""; sellArm = null; closeQuickBar(); const me = meShip(); if (me && !me.dead && $("pads")) { $("pads").hidden = false; padsOn = true; } }
// v2.1.4 지시 #169 P1-C: 목록 카드 = 아이콘 · 이름 · 한 줄 · 값/상태 · 내 장비 대비 ▲▼ · 상성 한 줄(최대 2). 전체 상성표·수치는 선택했을 때 비교 패널에만
const wDmg = W => W ? (W.dmg != null ? W.dmg * (W.nb || 1) : W.d1 != null ? W.d1 : Array.isArray(W.d) ? W.d[0] : W.heal || 0) : 0;
const wStats = W => W ? [["사거리", W.rngMax || W.rng ? Math.round(W.rngMax || W.rng) : null], [W.heal && W.dmg == null ? "회복" : "피해", wDmg(W) ? Math.round(wDmg(W) * 10) / 10 : null], ["연사", W.rof ? Math.round(10 / W.rof) / 10 : null]] : [];   // 없는 값 = null(비교 안 함)
const hullSum = (lv, k) => { let t = 0; for (let j = 2; j <= lv; j++) t += HULL[j][k] || 0; return t; };   // Codex 검수: 장갑 보너스는 단계마다 쌓임
const dTag = (lb, d, unit = "") => d ? `<span class="${d > 0 ? "up" : "dn"}">${lb} ${d > 0 ? "▲+" : "▼"}${Math.abs(Math.round(d * 10) / 10)}${unit}</span>` : "";
function diffLine(me, it) {   // 지금 장비와 차이 2개(변화가 큰 순)
  if (it === "hull2" || it === "hull3") { const lv = it === "hull2" ? 2 : 3, H = HULL[lv], H0 = HULL[me.hull]; return [dTag("칸", H.slots - H0.slots), dTag("체력", Math.round((hullSum(lv, "hp") - hullSum(me.hull, "hp")) * 100), "%"), dTag("속도", Math.round((hullSum(lv, "spd") - hullSum(me.hull, "spd")) * 100), "%")].filter(Boolean).slice(0, 2).join(" "); }
  const W = SUBW[it]; if (W) { if (!me.sec || me.sec === it) return me.sec ? "" : `<span class="up">빈 칸에 장착</span>`; const a = wStats(SUBW[me.sec]), b = wStats(W);
    return b.map((x, i) => [x[0], x[1] != null && a[i][1] != null && x[0] === a[i][0] ? x[1] - a[i][1] : 0, x[1] != null && a[i][1] != null ? Math.abs(x[1] - a[i][1]) / Math.max(1, a[i][1]) : 0]).filter(x => x[1]).sort((x, y) => y[2] - x[2]).slice(0, 2).map(x => dTag(x[0], x[1])).join(" "); }
  if (MODS[it]) return `<span>칸 ${(me.mods || []).length + 1}/${slotsOf(me)}</span>`;
  return "";
}
function matchLine(it) {   // 상성 한국어 짧은 문장 최대 2개
  const M = MULT[it];
  if (M) { const ks = SHIP_KEYS.filter(k => !SHIPS[k].b), up = ks.filter(k => M[k] >= 1.15).sort((a, b) => M[b] - M[a]), dn = ks.filter(k => M[k] < .9).sort((a, b) => M[a] - M[b]);
    return [up[0] ? `${SHIPS[up[0]].cls}에 강함` : "", dn[0] ? `${SHIPS[dn[0]].cls}에 약함` : ""].filter(Boolean).join(" · "); }
  const S = ITEM[it] && ITEM[it].sym; return S ? S.slice(0, 2).map(x => `${x[0]} 막음`).join(" · ") : "";
}
function shopCard(it, me) {
  const I0 = ITEM[it], isHull = it === "hull2" || it === "hull3", a = buyAct(it);
  const owned = isHull ? me.hull >= (it === "hull2" ? 2 : 3) : me.sec === it || (me.mods || []).includes(it);
  const why = owned ? "own" : shopCheck(view, me, a);
  const cost = priceOf(me, isHull ? HULL[it === "hull2" ? 2 : 3].cost : itemCost(it)), magic = SUBW[it] && SUBW[it].magic;
  const tag = owned ? `${I("check")}내 칸` : why === "early" ? `${I("lock")}${ECON.magicAt}초` : why === "magic1" ? `${I("users")}팀에 있음` : why === "full" ? `${I("lock")}칸 없음` : `${I("coins")}${cost}`;
  const cls = ["sh-card", magic ? "mg" : "", owned ? "own" : "", why === "poor" ? "poor" : "", why && why !== "poor" && !owned ? "no" : "", shopSay && shopSay.rec === it ? "glow" : "", shopPick === it ? "pick" : ""].join(" ");
  const tier = isHull ? 2 : cost >= 230 ? 4 : cost >= 180 ? 3 : cost >= 145 ? 2 : 1;   // v1.0 등급 테두리(값 기준)
  const df = owned ? "" : diffLine(me, it), mu = isHull ? "" : matchLine(it);
  return `<button class="${cls}" data-it="${it}" data-tier="${tier}"><span class="ic">${isHull ? I("hull") : icItem(it)}</span><b>${isHull ? `장갑 Lv.${it === "hull2" ? 2 : 3}` : I0.n}</b><span class="ln">${isHull ? "모듈 칸 +1 · 더 단단하게" : I0.s}</span><span class="ft"><span class="pr">${tag}</span>${df ? `<span class="df">${df}</span>` : ""}</span>${mu ? `<span class="mu">${mu}</span>` : ""}</button>`;
}
function legCard(k, me) {   // v0.6 조선소 카드: 초상 · 이름 · 값 · 스킬 · 능력치 막대(가격이 오를수록 강함)
  const L = LEG[k], own = me.L === k, why = own ? "own" : shopCheck(view, me, { k: "buy", it: k });
  const awayLabel = L.mk ? `<span style="opacity:.8">☠</span> 비밀 항구` : `${I("anchor")}부두`;
  const tag = own ? `${I("check")}내 배` : why === "away" ? awayLabel : `${I("coins")}${L.cost}`;
  return `<button class="sh-card leg${L.cost >= 540 ? " top" : ""}${own ? " own" : ""}${why === "poor" ? " poor" : ""}${why === "away" ? " no" : ""}" data-it="${k}" style="--cc:${classOf(null, 0, k).c}"><span class="ic" data-lp="${k}"></span><b>${L.n} ${clsBadge(null, 0, k)}</b><span class="pr">${tag}</span><span class="ln" style="grid-column:2/4">${I(SKILL_ICON[L.sk])} ${L.skn}${SK2[k] ? ` <span class="sk2tag">${I(SKILL_ICON[SK2[k].sk] || "zap")}${SK2[k].n}</span>` : ""} · ${L.line}</span>${statHtml(shipStat(null, 0, k), true)}${me.hull > 1 ? `<span style="grid-column:2/4;font-size:11px;color:#9fd0ff;opacity:.8;margin-top:2px">🛡 장갑 Lv.${me.hull} 계승됩니다</span>` : ""}</button>`;
}
function mainCard(w, me) {
  const W = WEAPONS[w];
  const r = Math.min(100, Math.round(W.rng / 300 * 100));
  const d = Math.min(100, Math.round((W.dmg * (W.nb || 1)) / 55 * 100));
  const f = Math.min(100, Math.round((1 / W.rof) / 2 * 100));
  return `<button class="sh-card main" data-main="${w}"><span class="ic">${icMain(w)}</span><b>${W.n}</b><span class="ln">${MAIN_TXT[w]}</span><span class="ft"><span class="pr" style="color:var(--ui-muted)">${me.w === w ? "내 주무기" : "출전 무기"}</span>${symHtml(w)}</span><span class="wst"><span class="wr"><b style="width:${r}%;background:#5aa9ff"></b></span><span class="wr"><b style="width:${d}%;background:#ff8a7a"></b></span><span class="wr"><b style="width:${f}%;background:#7dff9a"></b></span></span></button>`;
}
// v0.8 지시 #103-2: 목록을 내리는 중에 크레딧이 들어와 시트를 다시 그리면(innerHTML) 스크롤이 맨 위로 튀던 버그.
//   ① 같은 탭이면 다시 그린 뒤 스크롤 위치를 그대로 돌려놓고 ② 손가락이 시트에 닿아 있거나 막 스크롤한 0.4초 동안은 다시 그리기를 미룬다(관성 스크롤·누르던 카드 보존)
let shopScrollT = 0, shopTouch = false, litSel = null, litT = 0;
const shopBusy = () => shopTouch || performance.now() - shopScrollT < 400;
{ const sh = $("shop"); sh.addEventListener("scroll", () => { shopScrollT = performance.now(); }, true);
  sh.addEventListener("pointerdown", () => { shopTouch = true; }); for (const e of ["pointerup", "pointercancel", "pointerleave"]) sh.addEventListener(e, () => { shopTouch = false; }); }
function renderShop() {
  const me = meShip(), el = $("shop"); if (!me || !shopOn) return;
  const g0 = el.querySelector(".sh-grid"), keepY = g0 && el.dataset.tab === shopTab ? g0.scrollTop : 0;
  const its = shopTab === "hull" ? ["hull2", "hull3"] : shopTab === "ship" ? [] : Object.keys(ITEM).filter(k => {
    if (ITEM[k].tab !== shopTab) return false;
    const owned2 = me.sec === k || (me.mods || []).includes(k);
    if (owned2) return true;
    const why2 = shopCheck(view, me, { k: "buy", it: k });
    return !why2 || why2 === "poor";
  }).sort((a, b) => (SUBW[a] && SUBW[b] ? itemCost(a) - itemCost(b) : 0));   // v1.9 살 수 없는 아이템 숨김(poor=돈 부족만 표시)
  const mains = [];   // 출전 무기 카드 상점에서 숨김 (판 중 변경 불가로 혼란 유발)
  let say;
  let cmp = "";
  if (shopPick && shopCheck(view, me, buyAct(shopPick))) shopPick = null;   // 돈 부족·이미 보유 등으로 못 사게 되면 선택 취소
  if (shopPick && !shopCheck(view, me, buyAct(shopPick))) { const a = buyAct(shopPick), q = buyQuote(me, a), N = shopPick === "hull2" || shopPick === "hull3" ? `장갑 Lv.${a.lv}` : ITEM[shopPick] ? ITEM[shopPick].n : LEG[shopPick] ? LEG[shopPick].n : shopPick;   // v2.1.2 P1-B 비교 패널
    const line = me.inf ? `${N} · 크레딧 무제한` : q.refund ? `${N} ${q.cost} − ${LEG[shopPick] ? "배·장비 보상" : "무기 매각"} ${q.refund} = ${q.net} 차감` : `${N} ${q.cost} 차감`;
    cmp = `<div class="sh-cmp">${LEG[shopPick] ? I("ship") : a.it === "hull" ? I("hull") : icItem(shopPick)}<span class="cm-t">${q.old ? `<small>${esc(q.old)} → ${esc(N)}</small>` : ""}<b>${line}</b></span><button class="ui-btn sm cm-x" data-pickx aria-label="취소">${I("x")}</button><button class="ui-btn sm pri cm-buy" data-buy>${I("cart")}구매</button>${cmpDetail(me, shopPick) ? `<button class="ui-btn sm cm-more" data-cmpd aria-expanded="${cmpOpen === shopPick}">${I(cmpOpen === shopPick ? "chevron-up" : "chevron-down")}상세</button>${cmpOpen === shopPick ? cmpDetail(me, shopPick) : ""}` : ""}</div>`; }
  if (shopDetail) { const D0 = ITEM[shopDetail] || (LEG[shopDetail] ? { n: LEG[shopDetail].n, c: LEG_DESC[shopDetail] } : { n: WEAPONS[shopDetail].n, c: "출전 전에 고른 주무기. 판 중에는 바꿀 수 없다." }); say = `<div class="sh-say">${D0.n}<small>${D0.c}</small></div>`; }
  else if (shopSay && shopSay.rec) { const r = ITEM[shopSay.rec]; say = `<div class="sh-say rec" data-it="${shopSay.rec}">${icItem(shopSay.rec)}<span>${r.n} <span class="ui-cap">추천</span>${symHtml(shopSay.rec) ? "<br>" + symHtml(shopSay.rec) : ""}</span></div>`; }
  else say = `<div class="sh-say">${esc(shopSay ? shopSay.t : KEEPER.neutral)}</div>`;
  const slots = slotsOf(me), mods = me.mods || [];
  let inv = `<span class="sh-slot main" title="${WEAPONS[me.w].n}">${icMain(me.w)}</span>`;
  inv += !wsOf(me) ? `<span class="sh-slot lock" aria-label="보조 무기 칸 없음">${I("lock")}</span>` : me.sec ? `<button class="sh-slot${sellArm === "sec" ? " arm" : ""}" data-sell="sec" aria-label="되팔기">${icItem(me.sec)}${sellArm === "sec" ? `<span class="sell">+${Math.floor(SUBW[me.sec].cost * ECON.sell)}</span>` : ""}</button>` : `<button class="sh-slot empty" data-go="${me.t < ECON.magicAt ? "mid" : "magic"}" aria-label="보조 무기 칸"></button>`;
  inv += `<span class="sh-sep"></span>`;
  for (let k = 0; k < 4; k++) { const md = mods[k];
    if (k >= slots) inv += `<button class="sh-slot lock" data-go="hull" aria-label="잠긴 칸">${I("lock")}</button>`;
    else if (md) inv += `<button class="sh-slot${sellArm === md ? " arm" : ""}" data-sell="${md}" aria-label="되팔기">${icItem(md)}${sellArm === md ? `<span class="sell">+${Math.floor(MODS[md].cost * ECON.sell)}</span>` : ""}</button>`;
    else inv += `<button class="sh-slot empty" data-go="mod" aria-label="모듈 칸"></button>`; }
  inv += `<span class="sh-gold">${canShop(me) ? "" : `<small class="sh-rm">${I("ship")}+35%</small>`}${I("coins")}<b class="sh-gn">${me.inf ? "∞" : Math.floor(goldAnim ? goldAnim.v : me.gold || 0)}</b></span>`;
  const locBadge = atMarketShop ? `<span style="font-size:10px;padding:1px 8px;border-radius:20px;background:rgba(192,132,252,.2);color:#c084fc;letter-spacing:.05em;font-weight:700;align-self:center">☠ 비밀 항구</span>` : `<span style="font-size:10px;padding:1px 8px;border-radius:20px;background:rgba(255,207,77,.15);color:#ffcf4d;letter-spacing:.05em;font-weight:700;align-self:center">⚓ 보급항</span>`;
  // v1.5 카테고리 헤더
  const curTabDef = SHOP_TABS.find(([k]) => k === shopTab) || SHOP_TABS[0];
  const shopHeadHtml = `<div class="sh-head"><span class="sh-title">${I(curTabDef[1])}${shopTab === "ship" ? (atMarketShop ? "비밀 항구 조선소" : "조선소") : curTabDef[2] + " 상점"}</span></div>`;
  el.classList.toggle("picking", !!cmp);   // 비교 중엔 탭 제목 줄을 숨겨 목록 자리 확보(Codex 재검수: 375px 목록 0px)
  el.innerHTML = `<div class="sh-top">${KEEPER_FACE}${say}${locBadge}<button class="ui-btn icon sh-x" id="shX" aria-label="닫기">${I("x")}</button></div>
  ${cmp}${shopHeadHtml}
  <div class="sh-tabs">${(lockedTab ? SHOP_TABS.filter(([k]) => k === lockedTab) : SHOP_TABS).map(([k, ic, lb]) => `<button class="sh-tab${k === "magic" ? " mg" : ""}" data-tab="${k}" aria-pressed="${k === shopTab}">${I(ic)}${k === "hull" ? "Lv." + me.hull : lb}</button>`).join("")}</div>
  <div class="sh-grid">${shopTab === "ship" ? LEG_KEYS.filter(k => { const ow=me.L===k; if(ow) return true; const wy=shopCheck(view,me,{k:"buy",it:k}); return !wy||wy==="poor"; }).map(k => legCard(k, me)).join("") : its.map(it => shopCard(it, me)).join("") + mains.map(w => mainCard(w, me)).join("")}</div>
  <div class="sh-inv">${inv}</div>`;
  el.querySelectorAll("[data-lp]").forEach(sp => sp.appendChild(legImg(sp.dataset.lp)));
  el.dataset.tab = shopTab; if (keepY) { const g1 = el.querySelector(".sh-grid"); if (g1) g1.scrollTop = keepY; }
  $("shX").onclick = () => { SFX.click(); closeShop(); };
  el.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { SFX.click(); shopTab = b.dataset.tab; shopDetail = null; shopPick = null; cmpOpen = null; sellArm = null; renderShop(); });
  el.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { SFX.click(); shopTab = b.dataset.go; shopPick = null; cmpOpen = null; sellArm = null; renderShop(); });
  el.querySelectorAll("[data-sell]").forEach(b => b.onclick = () => { if (sellArm === b.dataset.sell) { shopAct({ k: "sell", it: b.dataset.sell }); sellArm = null; } else { sellArm = b.dataset.sell; SFX.click(); } renderShop(); });
  el.querySelectorAll(".sh-card[data-it], .sh-say.rec").forEach(b => {   // 한 번 = 바로 사기 · 꾹 = 도감 글
    b.onpointerdown = () => { lpFired = false; clearTimeout(lpTimer); lpTimer = setTimeout(() => { lpFired = true; shopDetail = b.dataset.it; renderShop(); }, 450); };
    b.onpointerleave = () => clearTimeout(lpTimer);
    b.onclick = () => { clearTimeout(lpTimer); if (lpFired) { lpFired = false; return; } const it = b.dataset.it, a = buyAct(it); shopDetail = null;   // v2.1.2 P1-B: 한 번 = 선택(비교 패널) · 구매는 패널 버튼
      const why = shopCheck(view, meShip(), a); if (why === "poor") { shopSay = { t: KEEPER.poor }; shopPick = null; SFX.lose1(); if (GF) GF.bump(b, .96); renderShop(); return; } if (why) { SFX.click(); if (why === "seq") UI.toast(`Lv.${meShip().hull + 1} 먼저`, 1200); return; }
      shopPick = shopPick === it ? null : it; cmpOpen = null; SFX.click(); if (GF) GF.bump(b, 1.04); renderShop(); };
  });
  { const bb = el.querySelector("[data-buy]"); if (bb) bb.onclick = () => { const it = shopPick, me = meShip(); if (!it || !me) return; const a = buyAct(it); if (shopCheck(view, me, a)) { shopPick = null; renderShop(); return; } buyFx = { it: a.it, g0: Math.floor(me.gold || 0) }; shopPick = null; shopAct(a); if (GF) GF.bump(bb, 1.08); }; }
  { const bc = el.querySelector("[data-pickx]"); if (bc) bc.onclick = () => { SFX.click(); shopPick = null; cmpOpen = null; renderShop(); }; }
  { const bd = el.querySelector("[data-cmpd]"); if (bd) bd.onclick = () => { SFX.click(); cmpOpen = cmpOpen === shopPick ? null : shopPick; renderShop(); }; }   // 상세 접기/펴기(375px 에서 목록이 가려지지 않게 기본은 접힘)
  el.querySelectorAll("[data-main]").forEach(b => { b.onpointerdown = () => { clearTimeout(lpTimer); lpTimer = setTimeout(() => { shopDetail = b.dataset.main; renderShop(); }, 450); }; b.onclick = () => clearTimeout(lpTimer); });
  if (litSel && performance.now() - litT < 700) { const e = el.querySelector(litSel); if (e) e.classList.add("lit"); }   // v2.3 구매 슬롯 점등 보존
}
function goldFly(n) { const c = $("gold"); if (!c) return; const f = document.createElement("span"); f.className = "g-fly"; f.textContent = n; c.appendChild(f); setTimeout(() => f.remove(), 900); }
function shopTick() {   // 매 프레임: 금화 칩 · 시트 자동 열고 닫기 · 바뀐 것만 다시 그림
  const me = meShip(), chip = $("gold");
  if (goldAnim) { const u = Math.min(1, (performance.now() - goldAnim.t0) / 450), v = Math.round(goldAnim.from + (goldAnim.to - goldAnim.from) * (1 - (1 - u) ** 3)); goldAnim.v = v; $("goldN").textContent = v; const sg = document.querySelector("#shop .sh-gn"); if (sg) sg.textContent = v; if (u >= 1) { goldAnim = null; hudGold = -1; } }
  if (!me) { if (!chip.hidden) chip.hidden = true; if (shopOn) closeShop(); return; }
  if (chip.hidden) chip.hidden = false;
  const g = Math.floor(me.gold || 0), ready = shopReady(me);
  if (g !== hudGold && !goldAnim) { hudGold = g; $("goldN").textContent = me.inf ? "∞" : g; }
  const rec = frameN % 10 ? hudRec : !shopOn && !!recItem(me);   // 추천 점: 10프레임에 한 번만 계산
  const opn = shopOpen(me); if (opn !== hudReadyShop) { hudReadyShop = opn; chip.classList.toggle("off", !opn); }
  const rm = !me.dead && !canShop(me); if (rm !== hudRemote) { hudRemote = rm; chip.classList.toggle("remote", rm); }
  if (rec !== hudRec) { hudRec = rec; chip.classList.toggle("dot", rec); }
  if (me.dead > 0 && !shopOn && !me._shopped) { me._shopped = 1; openShop(true); }
  if (!me.dead) me._shopped = 0;
  if (shopOn && shopAuto && !me.dead) closeShop();
  const padNow = ready && !me.dead && !shopOn && !(view && view.noMapShop);   // v2.9: noShop이면 패드도 안 나옴
  if (padNow !== padsOn) { padsOn = padNow; const pe = $("pads"); if (padNow && !pe.childElementCount) { pe.innerHTML = PAD_DEF.slice(0, 5).map(d => `<button data-pad="${d[0]}" style="--pc:${d[2]}" aria-label="${d[3]}">${I(d[1])}${d[3].slice(0, 3)}</button>`).join(""); pe.querySelectorAll("[data-pad]").forEach(b => b.onclick = () => { audio(); SFX.click(); if (GF) GF.bump(b, 1.08); openQuickBar(b.dataset.pad, b); }); } pe.hidden = !padNow; if (!padNow) closeQuickBar(); $("game").classList.toggle("pads", padNow); }
  if (shopOn) { const sig = [g, me.L, me.sec, (me.mods || []).join(), me.hull, ready, view.t >= ECON.magicAt, view.ships.map(o => o.team === me.team ? o.sec : "").join()].join("|"); if (sig !== shopSig && !shopBusy()) { shopSig = sig; renderShop(); } }
}
let hudGold = -1, hudReadyShop = null, hudRec = null, hudRemote = null;
// v1.5 빠른 구매 바
let qBarTab = null, qBarTimer = null;
function openQuickBar(tab, fromEl) {
  clearTimeout(qBarTimer); qBarTimer = null;
  const el = $("qBar"); if (!el) return;
  if (qBarTab === tab && el.classList.contains("on")) { closeQuickBar(); return; }
  qBarTab = tab;
  el.hidden = false;
  renderQuickBar();
  requestAnimationFrame(() => el.classList.add("on"));
  qBarTimer = setTimeout(closeQuickBar, 7000);
}
function closeQuickBar() {
  clearTimeout(qBarTimer); qBarTimer = null; qBarTab = null;
  const el = $("qBar"); if (!el) return;
  el.classList.remove("on");
  setTimeout(() => { if (!el.classList.contains("on")) el.hidden = true; }, 220);
}
function renderQuickBar() {
  const me = meShip(); const el = $("qBar"); if (!me || !qBarTab || !el) return;
  const tab = qBarTab;
  let its = [];
  if (tab === "hull") {
    if (me.hull < 2) its = ["hull2"];
    else if (me.hull < 3) its = ["hull3"];
  } else if (tab === "ship") {
    closeQuickBar(); openShop(false, "ship"); return;
  } else {
    its = Object.keys(ITEM).filter(k => {
      if (ITEM[k].tab !== tab) return false;
      const owned3 = me.sec === k || (me.mods || []).includes(k);
      if (owned3) return true;
      const why3 = shopCheck(view, me, { k: "buy", it: k });
      return !why3 || why3 === "poor";
    }).sort((a, b) => itemCost(a) - itemCost(b)).slice(0, 5);
  }
  const html = its.map(it => {
    const isHull = it === "hull2" || it === "hull3";
    const lv = isHull ? (it === "hull2" ? 2 : 3) : 0;
    const I0 = isHull ? { n: `장갑 Lv.${lv}` } : ITEM[it];
    const a = buyAct(it);
    const owned = isHull ? me.hull >= lv : me.sec === it || (me.mods || []).includes(it);
    const why = owned ? "own" : shopCheck(view, me, a);
    const cost = isHull ? priceOf(me, HULL[lv].cost) : priceOf(me, itemCost(it));
    const tag = owned ? `${I("check")}보유` : `${I("coins")}${cost}`;
    const cls = ["qb-it", owned ? "own" : "", why === "poor" ? "poor" : "", !why && !owned ? "can" : ""].filter(Boolean).join(" ");
    return `<button class="${cls}" data-qit="${it}"><span class="qic">${icItem(isHull ? "hull" : it)}</span><span><div class="qnm">${I0.n}</div><div class="qpr">${tag}</div></span></button>`;
  }).join("") + `<button class="qb-more" data-qmore="${tab}">${I("grid")} 전체</button>`;
  el.innerHTML = html;
  el.querySelectorAll("[data-qit]").forEach(b => {
    b.onclick = () => {
      const it = b.dataset.qit, isHull = it === "hull2" || it === "hull3";
      const a = buyAct(it); void isHull;
      const me2 = meShip(); if (!me2) return;
      const why = shopCheck(view, me2, a);
      if (why === "poor") { SFX.lose1(); if (GF) GF.bump(b, .96); return; }
      if (why && why !== "") { SFX.click(); return; }
      SFX.click(); if (GF) GF.bump(b, 1.08);
      shopAct(a);
      clearTimeout(qBarTimer); qBarTimer = setTimeout(closeQuickBar, 1500);
      renderQuickBar();
    };
  });
  el.querySelectorAll("[data-qmore]").forEach(b => {
    b.onclick = () => { closeQuickBar(); openShop(false, b.dataset.qmore); };
  });
}
$("gold").addEventListener("click", () => { audio(); const me = meShip(); if (!me) return; if (shopOn) { closeShop(); return; } if (!shopOpen(me)) return; SFX.click(); openShop(false); });
addEventListener("keydown", e => { if ((e.key === "b" || e.key === "B") && mode === "play") $("gold").click(); });
function onShopEv(d) {
  if (d.d && LEG[d.w] && d.i !== meIdx && view) { const s = shipAt(d.i), me = meShip(); if (s && me && s.team !== me.team && LEG[d.w].cost >= 400) UI.toast(`적 ${LEG[d.w].n} 등장`, 1600, "top"); }   // 적이 비싼 배를 사면 알려 준다(의도 표시)
  if (d.i !== meIdx) return;
  if (d.d) { const it = d.w, me = meShip();
    if (d.k !== "sell" && me && !me.inf) { const to = Math.floor(me.gold || 0), from = buyFx && buyFx.it === it ? buyFx.g0 : hudGold; if (from > to) { goldAnim = { from, to, v: from, t0: performance.now() }; goldFly(to - from); } }   // ① 크레딧 차감
    buyFx = null; SFX.buy(); if (GF) GF.bump($("gold"), 1.15);
    if (d.k !== "sell") { const sel = it === "hull" ? '.sh-tab[data-tab="hull"]' : SUBW[it] ? '[data-sell="sec"]' : MODS[it] ? `[data-sell="${it}"]` : null;   // ② 장착 슬롯 점등 ③ 장착음
      litSel = sel; litT = performance.now(); setTimeout(() => { const e = sel && document.querySelector("#shop " + sel); if (e) { e.classList.remove("lit"); void e.offsetWidth; e.classList.add("lit"); } setTimeout(() => { litSel = null; }, 500); }, 220); setTimeout(() => SFX.equip(), 420); }
    if (LEG[it]) { shopSay = { t: KEEPER.ship }; banner(`${I("ship")}${LEG[it].n} 출항`, "b", 1600); const s = meShip(); if (s) { ring(s.x, s.y, "#ffcf4d", 60, .6, 4); burst(s.x, s.y, 10, 14, 4, { spd: 90, up: 120, life: .6, r: 1.8, cols: ["#fff6c8", "#ffcf4d"] }); splash(s.x, s.y, 2.2); if (s.hull > 1) setTimeout(() => banner(`🛡 장갑 Lv.${s.hull} 계승`, "b", 1800), 1700); } { const ss = shopSess; setTimeout(() => { if (ss !== shopSess || !shopOn) return; closeShop(); const me2 = meShip(); if ($("pads") && me2 && !me2.dead) { $("pads").hidden = false; padsOn = true; $("game").classList.add("pads"); } }, 1800); } }   // v2.1.9 Codex: 닫기 타이머는 산 그 상점 세션에만(다시 열면 무시)   // v1.6 시장을 벗어나 있어도 패드 강제 복구
    else if (it === "hull") shopSay = { t: KEEPER.hull }; else if (SUBW[it] && SUBW[it].magic) shopSay = { t: KEEPER.magic }; else if (d.k === "sell") shopSay = { t: KEEPER.neutral }; else shopSay = { t: KEEPER.upgrade };
    if (!save.shopT2 && d.k !== "sell") { save.shopT2 = 1; persist(); setTimeout(() => { if (mode === "play" && !tipKey) showTip("shop2", `${UI.icon("cart")}부두는 제값`, 3.5); }, 4200); }
    if (me && (me.mods || []).length >= slotsOf(me) && me.hull < 3 && !save.shopT3) { save.shopT3 = 1; persist(); shopSay = { t: "보강하면 칸 +1" }; }
    shopSig = ""; renderShop(); }
  else { const why = SHOP_WHY[d.by]; if (why === "poor") { shopSay = { t: KEEPER.poor }; shopSig = ""; renderShop(); } }
}
// 판 소개: VS 카드(양 팀 배 3척) → 3·2·1 (혼자·방장 판은 이 동안 판이 멈춘다)
let introT = 0, introN = -1;
const INTRO = 2.6;
function shipPic(s, team) { const c = G3D_OK && G3D.portrait ? G3D.portrait(s + (team ? 1 : 0)) : null;   // s 는 "dd" 또는 변형 "ddV"(v0.8 변형 배 실루엣)
  if (!c && s.endsWith("V")) return shipPic(s.slice(0, -1), team); if (c) { const im = new Image(); im.src = c.toDataURL(); return im; } return miniCanvas("s", s, 34, team); }
// v0.8 지시 #103-4 첫 등장 씬(VS 카드 앞, 화면만): 우리 항구 잔교에서 함대가 미끄러져 나오고(뒤 물보라·뱃고동) → 카메라가 부두에서 전장 쪽으로 훑는다 → VS 카드 → 3·2·1.
//   판 시간은 이 동안도 멈춘 채(혼자·방장 판 acc = 0, 참가자는 원래대로 방장 상태만 그림). 위치 이동은 그릴 때만 더했다 빼서 판 상태는 그대로.
//   건너뛰기: 혼자 판은 곧바로 VS 카드로(남은 시간도 줄임) · 온라인은 화면만 VS 카드로(판이 시작되는 시각은 방장과 같게 그대로) · ?nojuice 면 0.9초
const CINE = JUICE ? 2.4 : .9, CINE_SAIL = 70, CINE_FAR = 760;
let cineOn = false, cineSkipped = false;
function cineU() { return clamp(1 - (introT - INTRO) / CINE, 0, 1); }
const easeIO = u => u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
function cineCam() {   // 카메라가 보는 점: 우리 부두(함대) → 앞으로 CINE_FAR 만큼(전장 쪽)
  const me = view.ships[meIdx], dir = me.team === 0 ? -1 : 1, hy = me.team === 0 ? AH - 40 : 40, e = easeIO(clamp((cineU() - .18) / .82, 0, 1));
  CAM.x = MID.x + (me.x - MID.x) * .3 * (1 - e); CAM.y = hy + dir * CINE_FAR * e;
}
function cineOffset(sign) {   // 출항: 우리 팀 배를 잔교 쪽으로 물려 그렸다가 제자리로(그릴 때만)
  const me = view.ships[meIdx], back = (1 - easeIO(clamp(cineU() / .7, 0, 1))) * CINE_SAIL * (me.team === 0 ? 1 : -1) * sign;
  if (back) for (const s of view.ships) if (s.team === me.team && !s.dead) s.y += back;
  return back !== 0;
}
function cineEnd(skip) {
  if (!cineOn) return; cineOn = false; const c = $("cine"); c.classList.remove("on"); setTimeout(() => { if (!c.classList.contains("on")) c.hidden = true; }, 360); $("game").classList.remove("cine");
  if (skip) { cineSkipped = true; if (matchKind === "local" && introT > INTRO) introT = INTRO; }   // 혼자 판만 남은 시간을 줄인다(온라인은 방장과 시각을 맞춤)
  showVs();
}
$("cineSkip").addEventListener("click", () => { audio(); SFX.click(); cineEnd(true); });
function startIntro(force) {
  cineOn = false; cineSkipped = false; $("cine").hidden = true; $("game").classList.remove("cine");
  if (TEST && !force) { introT = 0; return; }
  introT = INTRO + CINE; introN = -1; const el = $("vs"), myT = view.ships[meIdx].team;
  const row = t => view.ships.filter(s => s.team === t && (!s.bot || matchKind === "local")).map(s => `<div class="vs-m${s.i === meIdx ? " me" : ""}" data-pic="${s.s}${s.v ? "V" : ""}:${t === myT ? 0 : 1}"><span></span>${esc(matchKind !== "local" ? s.name || "" : shipName(s.s, s.v))}</div>`).join("");
  el.innerHTML = `<div class="vs-row"><div class="vs-team b">${row(myT)}</div><span class="vs-x">VS</span><div class="vs-team r">${row(1 - myT)}</div></div><div id="vsN" style="height:72px"></div>`;
  el.querySelectorAll("[data-pic]").forEach(d => { const [s, t] = d.dataset.pic.split(":"); d.querySelector("span").replaceWith(shipPic(s, +t)); });
  el.hidden = true; el.classList.remove("on");
  cineOn = true; const c = $("cine"); $("cineCap").textContent = myT === 0 ? "덤덤항 함대 출항" : "함대 출항"; c.hidden = false; requestAnimationFrame(() => { if (cineOn) c.classList.add("on"); }); $("game").classList.add("cine");
  cineCam(); SFX.horn(); if (JUICE) setTimeout(() => { if (cineOn) SFX.whoosh(); }, 650);
}
function showVs() { const el = $("vs"); if (!el.hidden) return; el.hidden = false; requestAnimationFrame(() => el.classList.add("on")); }
function introTick(dt) {
  if (introT <= 0) return; introT -= dt;
  if (cineOn) { if (introT > INTRO) { cineCam(); if (JUICE && dt > 0) for (const s of view.ships) if (s.team === view.ships[meIdx].team && !s.dead && Math.random() < dt * 24 * (1 - cineU())) { const R0 = SHIPS[s.s].r * VS, bk = (1 - easeIO(clamp(cineU() / .7, 0, 1))) * CINE_SAIL * (s.team === 0 ? 1 : -1); part(s.x - Math.cos(s.a) * R0, s.y + bk - Math.sin(s.a) * R0, 2, 2, { spd: 16, up: 26, life: .45, r: 1.5, cols: WATER_C }); } return; } cineEnd(false); }
  const n = Math.ceil((introT - .1) / .55); const el = $("vsN");
  if (introT < 1.75 && n !== introN && n >= 1 && n <= 3 && el) { introN = n; el.innerHTML = `<div class="vs-n">${n}</div>`; SFX.tick(); }
  if (introT <= 0) { cineOn = false; $("game").classList.remove("cine"); const v = $("vs"); v.classList.remove("on"); setTimeout(() => { if (!v.classList.contains("on")) v.hidden = true; }, 220); SFX.respawn(); banner(`${I("flag")}적 거점을 점령하고 기지를 함락하세요`, "n", 3500);   // v2.5 미션 안내
    if (!save.tips) setTimeout(() => showTip("move", MOVE_TIP_HTML, 8), 3600); handShow(!save.drag && !TEST && !AUTO); }
}
// 등대 점화 배너
let bannerTO = 0;
function banner(html, cls, ms = 1600) { const b = $("banner"); b.className = cls; b.innerHTML = html; requestAnimationFrame(() => b.classList.add("on")); clearTimeout(bannerTO); bannerTO = setTimeout(() => b.classList.remove("on"), ms); }

// ───────── 덤덤항 조선대 (판 밖, v0.4 기본판) — 조개돈으로 변형 배 4척 사기 · 배마다 돛 단계 1~5(겉모습만, PvP 수치 이득 0) ─────────
// 조개돈: 승 30 · 패 20 · 무승부 25 · 격침 1척당 +3(판당 +15까지) · 오늘 첫 승 +60 · 하루 300까지 · 사람 1명 판(나머지 AI) ×0.5 (brief 4절)
const SHELL = { win: 30, lose: 20, draw: 25, kill: 3, killMax: 15, first: 60, day: 300, aiK: .5 };
const VAR_COST = { dd: 400, cr: 500, bb: 500, ss: 600, ff: 420, mn: 460, pt: 380, bs: 580 };
const SAILS = [["페넌트 I", "#f4f6f8", 0, 0], ["페넌트 II", "#8fd3ff", 5, 60], ["페넌트 III", "#c9d2dc", 12, 120], ["페넌트 IV", "#ffcf4d", 25, 200], ["페넌트 V", "rainbow", 40, 300]];   // 이름 · 색 · 그 배로 판 수 · 값
const SHIP_LINE = { dd: "빠른 호위 구축함", cr: "수리 가능한 순양함", bb: "두꺼운 장갑 전함", ss: "숨어서 기습", ff: "빠른 경비 호위함", mn: "느리고 단단한 모니터함", pt: "초고속 어뢰정", bs: "최고 화력 초중전함",
  gal: "측면 일제포 범선", drak: "빠른 바이킹 돌격선", tri: "충각으로 들이받는 갈레이", junk: "화포·수리 중국 전선", stlth: "레이더에 안 잡히는 구축함", rg: "초장거리 레일건 전함", hov: "수면 위를 나는 고속함", drc: "드론 떼를 띄우는 모함", gbk: "철갑 지붕 거북선", gcor: "안개 속 유령 해적선", cv: "함재기를 띄우는 거대 항공모함" };
const shipKey = lo => lo.s + (lo.v ? "2" : "");
const today = () => { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
function shellReward(won, draw, kills, humans) {
  if (save.day !== today()) { save.day = today(); save.dayGot = 0; save.dayWin = 0; }
  let g = (draw ? SHELL.draw : won ? SHELL.win : SHELL.lose) + Math.min(SHELL.killMax, kills * SHELL.kill);
  if (won && !save.dayWin) { g += SHELL.first; save.dayWin = 1; }
  if (humans < 2) g = Math.round(g * SHELL.aiK);
  g = Math.max(0, Math.min(g, SHELL.day - (save.dayGot || 0)));
  save.dayGot = (save.dayGot || 0) + g; save.shell = (save.shell || 0) + g; return g;
}
const sailOf = k => (save.sail && save.sail[k]) || 0;
const ownsVar = s => !!(save.owned && save.owned[s]);
const SHELL_IC = `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8l-2 7h-4z"/><circle cx="12" cy="15" r="6"/><path d="m12 12 .9 1.9 2.1.3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1-1.5-1.4 2.1-.3z"/></svg>`;   // 메달(판 밖 화폐)
const shellChip = () => `<span class="ui-chip g-coin" aria-label="메달">${SHELL_IC}<span>${FREE ? "∞" : save.shell || 0}</span></span>`;
function yard(keep) {   // keep: 여기서 사고 다시 그릴 때 스크롤 위치 유지(v0.8 #103-2)
  mode = "menu"; const keepY = keep ? $("ov").scrollTop : 0;
  const row = (s, v) => { const k = s + (v ? "2" : ""), own = !v || ownsVar(s), sl = sailOf(k), nx = SAILS[sl + 1], games = (save.sg && save.sg[k]) || 0;
    const name = v ? VARS[s].n : SHIPS[s].n, line = v ? VARS[s].sk : SHIP_LINE[s];
    const act = !own ? `<button class="ui-btn ${shellOk(VAR_COST[s]) ? "" : "ghost"}" style="width:auto;min-height:44px;padding:0 var(--ui-s3)" data-buy="${s}">${SHELL_IC}${VAR_COST[s]}</button>`
      : nx ? `<button class="ui-btn ghost" style="width:auto;min-height:44px;padding:0 var(--ui-s3)" data-sail="${k}" ${(FREE || games >= nx[2]) && shellOk(nx[3]) ? "" : "disabled"}>${nx[0]} ${SHELL_IC}${nx[3]}</button>` : `<span class="ui-cap">${SAILS[sl][0]}</span>`;
    const dots = own ? `<span style="display:inline-flex;gap:3px;margin-top:3px">${SAILS.map((x, j) => `<i style="width:8px;height:8px;border-radius:50%;background:${j <= sl ? (x[1] === "rainbow" ? "linear-gradient(90deg,#ff6b6b,#ffd166,#7dff9a,#6bc8ff)" : x[1]) : "rgba(255,255,255,.15)"}"></i>`).join("")}</span>` : "";
    return `<div class="ui-card g-mem" style="--cc:${classOf(s, v).c}"><span data-pp="${s}"></span><div class="nm">${name}${!own ? ` ${I("lock")}` : ""} ${clsBadge(s, v)}<small>${line}${own && nx ? ` · ${games}/${nx[2]}판` : ""}</small>${dots}</div>${act}${statHtml(shipStat(s, v), true)}</div>`; };
  const legRow = k => `<div class="ui-card g-leg" style="--cc:${classOf(null, 0, k).c}"><span class="pic" data-lg="${k}"></span><div class="nm">${LEG[k].n} ${clsBadge(null, 0, k)}<small>${I(SKILL_ICON[LEG[k].sk])} ${LEG[k].skn}${SK2[k] ? ` <span class="sk2tag">${I(SKILL_ICON[SK2[k].sk] || "zap")}${SK2[k].n}</span>` : ""} · ${LEG[k].line}</small></div><span class="pr">${I("coins")}${LEG[k].cost}</span>${statHtml(shipStat(null, 0, k), true)}</div>`;
  openOv(`<div class="g-top"><button class="ui-btn icon" id="bBack" aria-label="뒤로">${I("chevron-left")}</button><span class="ui-h">조선소</span><span class="ui-spacer"></span>${shellChip()}</div>
  <p class="g-sec">기본 배</p>${SHIP_KEYS.map(s => row(s, 0)).join("")}
  <p class="g-sec">변형 배</p>${VAR_KEYS.map(s => row(s, 1)).join("")}
  <p class="g-sec">전설 배 · 판 중 조선소에서 크레딧으로</p>${LEG_KEYS.map(legRow).join("")}
  ${Object.keys(ART_URL).length ? `<p class="g-ai">이미지 일부 AI 생성</p>` : ""}`);
  document.querySelectorAll("[data-pp]").forEach(el => el.replaceWith(shipArt(el.dataset.pp)));
  document.querySelectorAll("[data-lg]").forEach(el => el.appendChild(legImg(el.dataset.lg)));
  if (keepY) $("ov").scrollTop = keepY;
  $("bBack").onclick = () => { SFX.click(); menu(); };
  document.querySelectorAll("[data-buy]").forEach(b => b.onclick = () => { const s = b.dataset.buy; if (!shellOk(VAR_COST[s])) { UI.toast("메달이 모자라요", 1300); SFX.lose1(); return; }
    shellPay(VAR_COST[s]); save.owned = Object.assign({}, save.owned, { [s]: 1 }); persist(); SFX.buy(); UI.toast(`${VARS[s].n} 입항!`, 1400); yard(true); });
  document.querySelectorAll("[data-sail]").forEach(b => b.onclick = () => { const k = b.dataset.sail, sl = sailOf(k), nx = SAILS[sl + 1]; if (!nx || !shellOk(nx[3])) return;
    shellPay(nx[3]); save.sail = Object.assign({}, save.sail, { [k]: sl + 1 }); persist(); SFX.buy(); UI.toast(nx[0], 1200); yard(true); });
}

// ───────── 자체 검사 (?selftest) ─────────
function selftest() {
  document.title = "SELFTEST …";
  const t00 = performance.now(), nGlb = window.G038_GLB ? Object.keys(window.G038_GLB).length : 0;
  const wait = () => (((G3D_OK && nGlb && Object.keys(G3D.glb || {}).length < nGlb) || (artImgs.length && !artImgs.every(im => im.complete))) && performance.now() - t00 < 5000) ? setTimeout(wait, 50) : run();   // 모델(glb)·그림 읽기를 기다렸다 시작
  setTimeout(wait, 50);
  const run = () => {
    const t0 = performance.now(), r = selftestRun();
    // 화면 쪽: 오락실 신호 · 손맛 끄기 · 저장
    const total0 = r.total; let pass = r.pass; const out = r.out.slice();
    let nScr = 0; const ok = (c, n, info) => { nScr++; out.push(`[${c ? "OK" : "FAIL"}] ${n}${info ? " — " + info : ""}`); if (c) pass++; };   // v0.8: 화면 검사 수도 자동으로 셈(손으로 더하지 않음)
    emitLog.length = 0; startLocal(4242); const sent = emitLog.slice();
    for (let i = 0; i < 30; i++) { const inp = m.ships.map((s, k) => botInput(m, s, mems[k])); step(m, inp, onEv); }
    mode = "play"; lastInputEmit = 0; noteInput();
    m.t = MATCH_T - .01; m.score = [5, 2]; step(m, m.ships.map(() => ({})), onEv); finishMatch({ win: m.win, score: m.score.slice() });
    const evs = sent.concat(emitLog);
    ok(evs.includes("level_start") && evs.includes("input") && evs.includes("level_clear"), "오락실 신호: level_start · input · level_clear", evs.join(","));
    emitLog.length = 0; startLocal(4243); m.t = MATCH_T - .01; m.score = [1, 4]; step(m, m.ships.map(() => ({})), onEv); finishMatch({ win: m.win, score: m.score.slice() });
    ok(emitLog.includes("fail"), "오락실 신호: 지면 fail", emitLog.join(","));
    for (let i = 0; i < 1000; i++) part(800, 1200, 5, i % 5, { spd: 40, life: 1 });
    ok(fx.parts.length <= PART_MAX && fx.parts.length + fx.free.length === PART_HI, "파티클: 풀 재사용 · 상한(보통 400·가볍게 160)", `${fx.parts.length}/${PART_MAX}`);
    // 화면: 카메라가 내 배를 따라가고, 빨강 팀이면 돌려 본다 · 3D(또는 2D 대체) 한 장면이 오류 없이 그려진다
    startLocal(4244); for (let i = 0; i < 60; i++) { step(m, m.ships.map((s, k) => botInput(m, s, mems[k])), onEv); camFollow(CAM, view.ships[meIdx], DT); }
    const me0 = view.ships[meIdx], pp = camP(CAM, me0.x, me0.y, 0, {});
    let drawErr = ""; try { fxStep(.016); draw(1, .016); draw(1.1, .016); } catch (e) { drawErr = String(e && e.message || e); }
    ok(!drawErr && Math.abs(pp.x - CAM.cx) < VW * .25 && pp.y > 0 && pp.y < VH && !CAM.flip, "화면: 카메라가 내 배를 따라감 · 한 장면 그리기 오류 없음", drawErr || `${G3D_OK ? "3D " + JSON.stringify(G3D.info()) : "2D 대체"} · 배 ${pp.x.toFixed(0)},${pp.y.toFixed(0)}`);
    const roT = botRosterFill([{ id: myId, name: "t", team: 1, lo: { s: "bb", w: "torp" }, bot: true }], mulberry32(7)); beginMatch("local", 4245, roT, 0, null);
    ok(CAM.flip && myInput().my === 0 && (keys.ArrowUp = true, myInput().my === 1) && !(keys.ArrowUp = false), "화면: 빨강 팀은 카메라·조작을 돌려 내 앞이 위");
    const mr = miniRect(); ok(mr.x >= 0 && mr.y > 0 && mr.x + mr.w < VW && mr.y + mr.h < VH, "작은 지도: 화면 안 왼쪽 위", `${mr.w}×${mr.h.toFixed(0)}`);
    const lite0 = LITE; setLite(1); const liteOk = LITE && PART_MAX === PART_LO && DPR === 1 && (!G3D_OK || !G3D.info().shadows); setLite(lite0);
    ok(liteOk && PART_MAX === (lite0 ? PART_LO : PART_HI), "가볍게: 배율 1 · 그림자 끔 · 파티클 줄임 → 되돌리기", `3D ${G3D_OK ? "켜짐" : "없음(2D 대체)"}`);
    mode = "menu";
    ok(!!document.querySelector("#nhc-ui-kit") && !!window.GameFeel, "공용 키트·손맛 모듈 들어 있음");
    const gl = G3D_OK ? Object.keys(G3D.glb || {}) : [];
    ok(!G3D_OK || !nGlb || gl.length === nGlb, "모델: Blender glb 읽음(배 4·섬 3·거점 1, 실패하면 절차 모델)", G3D_OK ? `${gl.length}/${nGlb} ${gl.join(",")}` : "2D 대체");
    if (G3D_OK && G3D.vis) { const V = G3D.vis(), nTex = window.G038_TEX ? Object.keys(window.G038_TEX).length : 0;   // 1.1 비주얼(지시 #117)
      ok(!nGlb || V.tex === nTex, "배 질감: 함종 PNG 4장 읽음(갑판 나무·선체 철판)", `${V.tex}/${nTex}`);
      ok(LITE ? V.refl === 0 : V.refl >= 64, "바다 반사: 보통 화질에서 켜짐 · 가볍게에서 꺼짐", LITE ? "가볍게" : `반사 ${V.refl}px`);
      ok(V.flow && V.kinds, "바다 물결 흐름(Water2 주기) · 입자 모양(화염·연기·물보라) 셰이더"); }
    // v0.4 화면: 상점 시트(가라앉으면 열림 → 카드 한 번 = 사기) · 저장 키 g038 그대로 + 새 필드 · 메달 계산
    startLocal(4246); introT = 0; const sm = m.ships[meIdx]; sm.gold = 500; sm.dead = 3; shopTick(); const opened = $("shop").classList.contains("on");
    shopTab = "mid"; renderShop(); const card = document.querySelector('#shop .sh-card[data-it="mg"]'); if (card) card.click(); step(m, m.ships.map((s, k) => k === meIdx ? myInput() : botInput(m, s, mems[k])), onEv);
    ok(opened && sm.sec === "mg" && sm.gold === 500 - SUBW.mg.cost, "상점 시트: 가라앉으면 열림 · 카드 한 번 누르면 사기(다음 걸음에 반영)", `열림 ${opened} · 칸 ${sm.sec} · 금화 ${Math.floor(sm.gold)}`);
    sm.dead = 0; sm.x = 800; sm.y = 1200; shopTick(); const autoClosed = !$("shop").classList.contains("on"), chipOn = !$("gold").classList.contains("off");
    // v0.9 원격 보급: 바다 한가운데서도 금화 칩으로 시트가 열리고(+35% 표시), 값은 ×ECON.remote, 전설 배는 '부두'로 잠김
    $("gold").click(); shopTab = "mod"; renderShop(); const rmTag = !!document.querySelector("#shop .sh-rm"), wc = document.querySelector('#shop .sh-card[data-it="wind"] .pr'), rmPrice = !!wc && wc.textContent.includes(String(Math.ceil(MODS.wind.cost * ECON.remote)));
    shopTab = "ship"; renderShop(); const legLock = !!document.querySelector('#shop .sh-card.leg.no[data-it="ghost"]'); closeShop();
    ok(autoClosed && chipOn && rmTag && rmPrice && legLock, "부두 밖: 저절로 연 시트는 닫히고, 금화 칩으로 원격 보급(값 ×1.35 · +35% 표시) · 전설 배는 부두에서만", `닫힘 ${autoClosed} · 칩 ${chipOn} · 표시 ${rmTag} · 값 ${rmPrice} · 전설 잠김 ${legLock}`);
    const sv0 = JSON.stringify({ shell: save.shell, day: save.day, dayGot: save.dayGot, dayWin: save.dayWin }); save.day = ""; save.shell = 0;
    const r1 = shellReward(true, false, 9, 1), r2 = shellReward(false, false, 0, 3); Object.assign(save, JSON.parse(sv0));
    ok(r1 === Math.round((SHELL.win + SHELL.killMax + SHELL.first) * SHELL.aiK) && r2 === SHELL.lose && typeof save.owned === "object" && save.lo && SHIPS[save.lo.s] && store.get && localStorage.getItem.length >= 0, "메달: 승 30 + 격침(15까지) + 오늘 첫 승 60, AI 판 ×0.5 · 저장 키 g038 그대로(새 필드만 추가)", `AI 판 승 ${r1} · 사람 판 패 ${r2}`);
    // v0.5.1 그림: 넣은 그림이 모두 해독되고(webp), 상점·배 고르기·조선소·메뉴에 실제로 들어감
    const need = [...new Set(Object.values(ART_OF).concat(Object.values(SHIP_ART), ["keyart"]))], miss = need.filter(n => !ART_URL[n]);
    ok(!miss.length && artOk(), "그림: 장비·배 아이콘·키아트 모두 읽힘(인라인 webp, 외부 요청 없음)", `${artImgs.filter(im => im.naturalWidth > 0).length}/${artImgs.length}장${miss.length ? " · 없음 " + miss.join(",") : ""}`);
    shopOn = true; shopTab = "mod"; renderShop(); const shopArt = document.querySelectorAll("#shop .sh-card img.g-art").length, invArt = document.querySelectorAll("#shop .sh-slot img.g-art").length;
    closeShop(); loadout(); const pickShip = document.querySelectorAll('#box .lo-row[data-s] .lo-th img').length === PICK_SHIPS.length ? 4 : 0, pickW = document.querySelectorAll("#box .g-tile[data-w] img.g-art").length;
    yard(); const yardShip = document.querySelectorAll("#box .g-mem img.g-ship").length; menu(); const keyOn = !!document.querySelector("#ov.key .g-key");
    const artMods = MOD_KEYS.filter(k => ART_OF[k]).length; ok(shopArt === artMods && invArt >= 1 && pickShip === 4 && yardShip === 8 && keyOn, `그림: 상점 모듈 ${artMods}장 · 인벤토리 · 배 고르기(4종, v1.5 무기선택 제거) · 조선소 8 · 메뉴 키아트`, `상점 ${shopArt} · 칸 ${invArt} · 배 ${pickShip} · 조선소 ${yardShip} · 키아트 ${keyOn}`);
    closeShop(); mode = "menu";
    // v0.6 화면: 배 능력치 막대(출전 준비·조선소) · 기지 상점 패드 → 분류 목록 · 조선소 탭에서 전설 배 사기 · 레일건·레이저·핵 연출
    loadout(); const stRows = document.querySelectorAll("#box .lo-row").length + document.querySelectorAll("#box .lo-det .lo-bar").length - 1; yard(); const legRows = document.querySelectorAll("#box .g-leg .g-stat").length, yardBars = document.querySelectorAll("#box .g-mem .g-stat").length; menu();
    ok(stRows >= 6 && legRows === LEG_KEYS.length && yardBars === 8, "능력치 표시: 출전 준비(체력·속도·방어·화력·칸·스킬) · 조선소 기본/변형 8척 + 전설 7척 막대", `출전 ${stRows}칸 · 조선소 ${yardBars} + 전설 ${legRows}`);
    startLocal(4247); introT = 0; { const me = m.ships[meIdx], dk = dockOf(me.team); me.x = dk.x; me.y = dk.y - 60; me.gold = 900; me.dead = 0; shopTick();
      const padN = document.querySelectorAll("#pads:not([hidden]) [data-pad]").length; const lb = document.querySelector('#pads [data-pad="long"]'); if (lb) lb.click();
      const longOk = shopOn && shopTab === "long" && !!document.querySelector('#shop .sh-card[data-it="snipe"]') && !!document.querySelector('#shop .sh-card[data-it="arc"]'); closeShop();
      const pd = PADS.find(q => q.t === me.team && q.tab === "ship"), r = cv.getBoundingClientRect(); camFollow(CAM, me, 1); for (let i = 0; i < 40; i++) camFollow(CAM, me, DT); const sp = camP(CAM, pd.x, pd.y, 0, {}); tapWorld(r.left + sp.x, r.top + sp.y);
      const tapOk = shopOn && shopTab === "ship" && document.querySelectorAll("#shop .sh-card.leg").length === LEG_KEYS.length;
      const card = document.querySelector('#shop .sh-card.leg[data-it="turtle"]'); if (card) card.click(); step(m, m.ships.map((s, k) => k === meIdx ? myInput() : botInput(m, s, mems[k])), onEv); shopTick(); hud(.016);
      ok(padN === 5 && longOk && tapOk && me.L === "turtle" && $("skT").textContent === LEG.turtle.skn, "기지 상점: 부두에서 패드 5개(근·중·장·특수·조선) → 누르면 그 분류 목록 · 바다 위 키오스크 톡 → 조선소 · 카드 한 번 = 전설 배 구매(스킬 버튼도 바뀜)", `패드 ${padN} · 장거리 ${longOk} · 톡 ${tapOk} · 배 ${me.L}`);
      closeShop();
      // 연출: 레일건(잔상·반동) · 레이저 빔 그리기 · 핵 폭발(섬광·고리·입자 상한) — 오류 없이, 입자 풀 상한 안
      const rl = fx.rails.length; onEv("fire", { i: meIdx, w: "snipe", x: me.x, y: me.y, a: -Math.PI / 2 }); const railOk = fx.rails.length === rl + 1 && (fx.recoil[meIdx] || 0) > 1;
      m.proj.push({ id: 9e5, k: "laser", team: me.team, o: meIdx, lt: -1, x: me.x, y: me.y, tx: me.x, ty: me.y - 150, vx: 0, vy: -150, life: .4, tick: 1, age: 0, dmg: 0 });
      let dErr = "", flashOk = false; try { nukeFx({ x: me.x, y: me.y - 200 }, 1); flashOk = fx.flash > 0 || !JUICE; for (let i = 0; i < 20; i++) { fxStep(.03); } draw(2, .016); } catch (e) { dErr = String(e && e.message || e); }
      ok(railOk && !dErr && fx.parts.length <= PART_MAX && flashOk && fx.later.length === 0, "연출: 레일건 잔상·반동 · 레이저 빔 · 핵 폭발(섬광·고리 3겹·버섯 연기) — 그리기 오류 없음 · 입자 상한 안", dErr || `입자 ${fx.parts.length}/${PART_MAX}`); }
    mode = "menu";
    // v0.7 화면: 새 무기 12종 — 상점 4분류 카드(값 순서)·선 아이콘·효과음 · 쏘는 순간·날아가는 탄·맞음 연출이 오류 없이 · 입자 상한 안
    { const NEW7 = ["flame", "harp", "drone", "plasma", "atorp", "cruise", "cluster", "howz", "smoke", "jam", "sonar", "repd"];
      startLocal(4248); introT = 0; const me = m.ships[meIdx], dk = dockOf(me.team); me.x = dk.x; me.y = dk.y - 60; me.gold = 900; me.dead = 0; shopOn = true; const cnt = {}, sorted = {};
      for (const tb of ["short", "mid", "long", "magic"]) { shopTab = tb; renderShop(); const cs = [...document.querySelectorAll("#shop .sh-card[data-it]")].map(b => b.dataset.it); cnt[tb] = cs.length; sorted[tb] = cs.every((k, j) => !j || itemCost(cs[j - 1]) <= itemCost(k)); }
      const g = document.querySelector("#shop .sh-grid"), scrollOk = !!g && getComputedStyle(g).overflowY !== "visible"; closeShop();
      ok(["short", "mid", "long", "magic"].every(t => cnt[t] >= 4 && sorted[t]) && scrollOk && NEW7.every(k => document.getElementById("i-" + ITEM[k].ic) && typeof SFX[k] === "function" && ITEM[k].s.length <= 14),
        "새 무기: 상점 근·중·장·특수 카드 4개 이상(값 순서·목록 스크롤) · 선 아이콘 · 효과음 · 카드 한 줄 14자 이하", Object.entries(cnt).map(([k, v]) => `${k} ${v}`).join(" · "));
      let err = ""; const p0 = PART_HI; try {
        for (const w of NEW7) { me.sec = w; me.cd2 = 0; onEv("fire", { i: meIdx, w, x: me.x, y: me.y, a: -Math.PI / 2, sub: 1 }); }
        const en = m.ships.find(o => o.team !== me.team); en.x = me.x; en.y = me.y - 120; en.inv = 0; en.burn = 1; en.mark = 2; en.tow = 1;
        m.proj.push({ id: 9e5 + 1, k: "flame", team: me.team, o: meIdx, lt: en.i, x: me.x, y: me.y, a: -Math.PI / 2, vx: 0, vy: -1, life: .5, tick: 1, age: 0 },
          { id: 9e5 + 2, k: "harp", team: me.team, o: meIdx, x: en.x, y: en.y, tx: me.x, ty: me.y, vx: 0, vy: -430, life: .5, age: 0, dmg: 0, att: en.i },
          { id: 9e5 + 3, k: "drone", team: me.team, o: meIdx, x: me.x + 40, y: me.y - 60, vx: 100, vy: 0, life: 1, age: 0, jt: -1, cd: 9, jam: 0 },
          { id: 9e5 + 4, k: "plasma", team: me.team, o: meIdx, x: me.x, y: me.y - 60, vx: 0, vy: -240, life: .5, age: 0, dmg: 0, hit: [] },
          { id: 9e5 + 5, k: "atorp", team: me.team, o: meIdx, x: me.x, y: me.y - 40, vx: 0, vy: -150, spd: 150, turn: 0, life: .5, age: 0, dmg: 0 },
          { id: 9e5 + 6, k: "cruise", team: me.team, o: meIdx, x: me.x, y: me.y - 80, vx: 0, vy: -210, spd: 210, turn: 0, life: .5, age: 0, dmg: 0 },
          { id: 9e5 + 7, k: "smoke", team: me.team, o: meIdx, x: me.x, y: me.y, vx: 0, vy: 0, life: 1, age: 0 },
          { id: 9e5 + 8, k: "jam", team: 1 - me.team, o: en.i, x: en.x, y: en.y, vx: 0, vy: 0, life: 1, age: 0 },
          { id: 9e5 + 9, k: "repd", team: me.team, o: meIdx, ht: meIdx, x: me.x + 20, y: me.y, tx: me.x, ty: me.y, vx: 0, vy: 0, life: 1, heal: 0, age: 0 });
        lob(m, "cluster", me.team, meIdx, me.x, me.y, me.x, me.y - 200, 1, 0, 55, 190); lob(m, "howz", me.team, meIdx, me.x, me.y, me.x, me.y - 300, 2, 0, 28, 420); lob(m, "bomb", me.team, meIdx, me.x, me.y - 200, me.x + 30, me.y - 220, .3, 0, 15, 28);
        for (const [k, d] of [["boom", { x: me.x, y: me.y - 100, k: "plasma", d: 2 }], ["boom", { x: me.x, y: me.y - 100, k: "harp", d: 2 }], ["boom", { x: me.x, y: me.y - 100, k: "howz", d: 2 }], ["boom", { x: me.x, y: me.y - 100, k: "cruise", d: 2 }], ["boom", { x: me.x, y: me.y - 100, k: "bomb", d: 2 }], ["boom", { x: me.x, y: me.y - 100, k: "atorp", d: 2 }], ["boom", { x: me.x, y: me.y - 100, k: "drone", d: 0 }],
          ["split", { x: me.x, y: me.y - 200 }], ["jammed", { x: en.x, y: en.y }], ["ping", { x: me.x, y: me.y, i: meIdx, d: 1 }], ["repdone", { x: me.x, y: me.y, i: meIdx, d: 14, by: meIdx }], ["strafe", { x: me.x, y: me.y, i: en.i, by: meIdx, d: 1 }], ["hit", { x: en.x, y: en.y, d: 1, i: en.i, by: meIdx, w: "flame" }]]) onEv(k, d);
        for (let i = 0; i < 30; i++) { fxStep(.03); } camFollow(CAM, me, 1); draw(3, .016); draw(3.1, .016);
        const vw = viewFromRoster(roster), sn = JSON.parse(JSON.stringify(encodeSnap(m, 1, []))); applySnap(vw, sn); const v0 = view; view = vw; try { draw(3.2, .016); } finally { view = v0; }   // 참가자 화면(압축 상태)으로도
      } catch (e) { err = String(e && e.message || e); }
      ok(!err && fx.parts.length <= PART_MAX && fx.parts.length + fx.free.length === p0, "연출: 새 무기 12종 쏨·탄·맞음·갈라짐·교란·소나·수리 — 방장·참가자 화면 모두 그리기 오류 없음 · 입자 상한 안", err || `입자 ${fx.parts.length}/${PART_MAX}`); }
    // ── v0.8 화면 (지시 #103·#104) — 목록 순회라 새 무기·모듈·배를 넣으면 저절로 검사에 들어간다 ──
    { startLocal(4250); introT = 0; const me = m.ships[meIdx], dk = dockOf(me.team); me.x = dk.x; me.y = dk.y - 60; me.gold = 5000; me.dead = 0; m.t = ECON.magicAt + 1; shopOn = true;
      // 1) 상점 품목 전부: 자기 탭에 카드 · 아이콘(그림 또는 선 아이콘) · 한 줄 14자 이하 · 무기는 효과음
      const seen = new Set(), bad = [];
      for (const [tb] of SHOP_TABS) { shopTab = tb; renderShop(); document.querySelectorAll("#shop .sh-card[data-it]").forEach(b => seen.add(b.dataset.it)); }
      for (const k of SUB_KEYS.concat(MOD_KEYS)) { const it = ITEM[k]; if (!it) { bad.push(k + ":이름표"); continue; }
        if (!seen.has(k)) bad.push(k + ":카드"); if (!(ART_OF[k] && ART_URL[ART_OF[k]]) && !document.getElementById("i-" + it.ic)) bad.push(k + ":아이콘"); if (it.s.length > 14) bad.push(k + ":한 줄");
        if (SUBW[k] && typeof SFX[k] !== "function") bad.push(k + ":소리"); if ((SUBW[k] ? SUBW[k].cls === "magic" ? "magic" : SUBW[k].cls : "mod") !== it.tab) bad.push(k + ":탭"); }
      for (const k of LEG_KEYS) if (!seen.has(k) || !LEG_DESC[k] || !SKILL_ICON[LEG[k].sk]) bad.push(k + ":조선");
      ok(!bad.length, `상점 품목 전부(목록 순회): 무기 ${SUB_KEYS.length} · 모듈 ${MOD_KEYS.length} · 전설 배 ${LEG_KEYS.length} — 자기 탭 카드 · 아이콘 · 한 줄 14자 · 무기 효과음`, bad.join(", ") || `${seen.size}장`);
      // 2) 탭 줄: 조선(배 상점)이 맨 끝 · 부두 패드 줄도 조선소가 끝
      shopTab = "mid"; renderShop(); const tabs = [...document.querySelectorAll("#shop .sh-tab")].map(b => b.dataset.tab); closeShop(); shopTick();
      const pads = [...document.querySelectorAll("#pads [data-pad]")].map(b => b.dataset.pad);
      ok(tabs[tabs.length - 1] === "ship" && tabs.length === 7 && (!pads.length || pads[pads.length - 1] === "ship"), "상점 탭 순서: 조선(배 상점)이 탭 줄·부두 패드 줄 맨 끝(#103-3)", `탭 ${tabs.join(",")} · 패드 ${pads.join(",")}`);
      // 3) 스크롤 유지(#103-2): 모듈 목록을 내린 뒤 크레딧이 4초 동안 계속 들어와도(시트가 다시 그려져도) 위치 그대로 · 손가락이 닿아 있으면 다시 그리기를 미룸
      openShop(false, "mod"); $("shop").style.maxHeight = "250px"; const g = document.querySelector("#shop .sh-grid"); const maxY = g.scrollHeight - g.clientHeight; g.scrollTop = Math.min(maxY, 140); const y0 = g.scrollTop;
      shopScrollT = 0; let renders = 0; for (let i = 0; i < 4 / DT; i++) { me.gold += 3; m.t += DT; const before = document.querySelector("#shop .sh-grid"); shopTick(); const g2 = document.querySelector("#shop .sh-grid"); if (g2 !== before) renders++; }
      const y1 = document.querySelector("#shop .sh-grid").scrollTop;
      shopTouch = true; const gA = document.querySelector("#shop .sh-grid"); me.gold += 50; shopTick(); const deferred = document.querySelector("#shop .sh-grid") === gA; shopTouch = false; shopTick(); const caught = document.querySelector("#shop .sh-grid") !== gA;
      ok(maxY > 40 && y0 > 0 && Math.abs(y1 - y0) <= 2 && renders >= 3 && deferred && caught, "상점 스크롤: 내린 뒤 4초 동안 크레딧이 들어와 다시 그려져도 위치 유지 · 손가락이 닿아 있으면 다시 그리기를 미뤘다가 떼면 반영", `위치 ${y0} → ${y1} · 다시 그림 ${renders}번 · 미룸 ${deferred} · 반영 ${caught}`);
      $("shop").style.maxHeight = ""; closeShop();
      // 4) 연출 전부: 무기 쏨 · 모듈 발동 · 전설 배 스킬(실제 판 이벤트) — 방장·참가자 화면 그리기 오류 없음 · 입자 상한 안
      let err = ""; try {
        for (const w of SUB_KEYS) { me.sec = w; onEv("fire", { i: meIdx, w, x: me.x, y: me.y, a: -Math.PI / 2, sub: 1 }); }
        me.mods = MOD_KEYS.slice(0, 4); me.shb = 1; me.ob = 1; me.burn = 1;
        for (const k of MOD_KEYS) onEv("mod", { i: meIdx, x: me.x, y: me.y, k });
        const en = m.ships.find(o => o.team !== me.team);
        for (const k of LEG_KEYS) { me.gold = 5000; me.x = dk.x; me.y = dk.y - 60; shopDo(m, me, { k: "buy", it: k }, onEv); en.x = me.x; en.y = me.y - 160; en.inv = 0; en.dead = 0; me.scd = 0; useSkill(m, me, onEv);
          for (let i = 0; i < 12; i++) { step(m, m.ships.map(() => ({})), onEv); m.ships.forEach(o => o.cd = 99); } fxStep(.03); camFollow(CAM, me, 1); draw(4, .016); }
        for (let i = 0; i < 30; i++) fxStep(.03); draw(4.2, .016);
        const vw = viewFromRoster(roster), sn = JSON.parse(JSON.stringify(encodeSnap(m, 1, []))); applySnap(vw, sn); const v0 = view; view = vw; try { draw(4.3, .016); } finally { view = v0; }
      } catch (e) { err = String(e && e.message || e); }
      ok(!err && fx.parts.length <= PART_MAX && fx.parts.length + fx.free.length === PART_HI, `연출 전부(목록 순회): 무기 ${SUB_KEYS.length} 쏨 · 모듈 ${MOD_KEYS.length} 발동 · 전설 배 ${LEG_KEYS.length} 스킬 — 방장·참가자 화면 오류 없음 · 입자 상한 안`, err || `입자 ${fx.parts.length}/${PART_MAX}`);
      // 5) 레일건 마지막 0.3초 코일 충전(#104-3): 충전 끝 0.3초 안이면 코일 연출 켜짐 · 그 전엔 없음 → 발사 순간 섬광·잔상·반동
      if (G3D_OK) {   // v0.9: 코일 덧그림은 3D 화면 전용 → WebGL 없는 기기(2D 대체 화면)에선 이 검사를 건너뜀
      me.L = null; me.sec = "snipe"; me.mods = []; me.dead = 0; me.chg = SUBW.snipe.chg - .5; fx.coil = {}; draw(5, .016); const before = !!fx.coil[meIdx];
      me.chg = SUBW.snipe.chg - .1; draw(5.1, .016); const during = !!fx.coil[meIdx];
      const rl = fx.rails.length; onEv("fire", { i: meIdx, w: "snipe", x: me.x, y: me.y, a: -Math.PI / 2, sub: 1 }); me.chg = 0; draw(5.2, .016);
      ok(!before && during && !fx.coil[meIdx] && fx.rails.length === rl + 1 && (fx.recoil[meIdx] || 0) > 1 && RAIL_COIL === .3, "레일건: 발사 0.3초 전 코일 충전 연출(줄·고리·빛) → 발사 섬광·직선 잔상·반동", `0.5초 전 ${before} · 0.1초 전 ${during} · 쏜 뒤 ${!!fx.coil[meIdx]}`); }
      mode = "menu"; }
    // 6) 배 클래스 배지(#104-2): 출전 준비 · 조선소 · 상점 조선 탭
    { loadout(); const lo = document.querySelectorAll("#box .lo-role").length + 1; yard(); const yd = document.querySelectorAll("#box .g-cls").length; menu();
      startLocal(4251); introT = 0; const me = m.ships[meIdx]; me.dead = 2; shopOn = true; shopTab = "ship"; renderShop(); const sh = document.querySelectorAll("#shop .sh-card.leg .g-cls").length; closeShop(); mode = "menu";
      ok(lo >= SHIP_KEYS.length + 1 && yd === SHIP_KEYS.length * 2 + LEG_KEYS.length && sh === LEG_KEYS.length, "배 클래스 배지: 출전 준비(배 4 + 고른 배) · 조선소(기본·변형 8 + 전설 7) · 상점 조선 탭(전설 7)", `출전 ${lo} · 조선소 ${yd} · 상점 ${sh}`); }
    // 7) 첫 등장 씬(#103-4): 항구(부두·등대) → 출항·카메라 훑기 → 건너뛰기 → VS 카드 → 3·2·1. 판 상태는 그대로(그릴 때만 위치를 물림)
    { startLocal(4252); const me = m.ships[meIdx], pos0 = m.ships.map(s => s.x + "," + s.y).join("|"), t0m = m.t; startIntro(true);
      const on0 = cineOn && !$("cine").hidden && $("vs").hidden && introT > INTRO && $("game").classList.contains("cine"); const camA = CAM.y;
      let dErr = ""; try { for (let i = 0; i < 50; i++) { introTick(.03); const mv = cineOffset(1); try { draw(6 + i * .03, .03); } finally { if (mv) cineOffset(-1); } } } catch (e) { dErr = String(e && e.message || e); }
      const swept = Math.abs(CAM.y - camA) > 100, same = m.ships.map(s => s.x + "," + s.y).join("|") === pos0 && m.t === t0m;
      $("cineSkip").click(); const skipped = !cineOn && !$("vs").hidden && introT <= INTRO + 1e-6;
      for (let i = 0; i < 120 && introT > 0; i++) introTick(.03); const done = introT <= 0 && !cineOn && !$("game").classList.contains("cine");
      const hb = G3D_OK ? G3D.harbor() : { lamps: 4, beams: 4 };
      ok(on0 && swept && same && skipped && done && !dErr && hb.lamps === 4 && CINE <= 3, `첫 등장 씬: 항구 등대 ${hb.lamps}개 · 출항·카메라 훑기 ${CINE}초 · 판 상태 그대로 · 건너뛰기 → VS 카드 → 3·2·1`, dErr || `시작 ${on0} · 훑음 ${swept} · 판 그대로 ${same} · 건너뜀 ${skipped} · 끝 ${done}`);
      mode = "menu"; }
    // 8) v0.9 기준 v2: 출전 버튼 화면 안 · '누르고 끌기' 손짓 · 첫 성공 안내(금색 거점)와 칭찬 · 소리 끄기 · 내 탄 명중(숫자 합치기·흰 번쩍임·히트스톱) · 판 중 셰이더 다시 만들기 금지 · 3D 데우기
    { loadout(); const r = $("bGo").getBoundingClientRect(), goIn = r.top >= 0 && r.bottom <= innerHeight + .5 && r.height >= 44; menu();
      const keep = { drag: save.drag, fs1: save.fs1, mute: save.mute, lite: save.lite };
      save.drag = 0; save.fs1 = 0; startLocal(4253); introT = 0; handShow(!save.drag); const handOn = $("hand").classList.contains("on");
      for (let i = 0; i < 25; i++) dragTick(.05); const handOff = save.drag === 1 && !$("hand").classList.contains("on");
      const me = m.ships[meIdx], en = m.ships.find(o => o.team !== me.team); hud(.016); const gt = guideTgt, gOk = !!gt && gt.owner !== me.team;
      let dErr = ""; try { draw(7, .016); } catch (e) { dErr = String(e && e.message || e); }
      me.x = gt.x; me.y = gt.y; onEv("post", { x: gt.x, y: gt.y, by: gt.i, d: me.team }); const fsOk = firstWin && save.fs1 === 1 && $("banner").innerHTML.includes("첫 점령"); hud(.016); const gOff = !guideTgt;
      ok(goIn && handOn && handOff && gOk && fsOk && gOff && !dErr, "첫 경험: 출전 버튼 화면 안(고정) · '누르고 끌기' 손짓(1초 끌면 사라짐) · 첫 판 금색 거점 안내 → 점령하면 '첫 점령!' 칭찬", dErr || `출전 ${goIn} · 손짓 ${handOn}/${handOff} · 안내 ${gOk} · 칭찬 ${fsOk} · 안내 끝 ${gOff}`);
      setMute(1); const muted = save.mute === 1 && ($("sndIco").getAttribute("href") || "").includes("volume-x"); setMute(0); const unm = save.mute === 0 && ($("sndIco").getAttribute("href") || "").includes("volume-2");
      ok(muted && unm && !$("snd").hidden && $("snd").getBoundingClientRect().width >= 44, "소리 끄기: 판 안 오른쪽 위 버튼(44px) · 저장 필드 mute(추가만)", `끔 ${muted} · 켬 ${unm}`);
      fx.pops = []; fx.dmgAcc = {}; fx.stop = 0; for (let k = 0; k < 3; k++) onEv("hit", { i: en.i, by: meIdx, x: en.x, y: en.y, d: 2, w: "mg" }); const pn = fx.pops.length, pt = fx.pops[0] && fx.pops[0].txt;
      sfxAt.hstop = 0; onEv("hit", { i: en.i, by: meIdx, x: en.x, y: en.y, d: 9, w: "torp" }); const hs = fx.stop;
      ok(JUICE ? pn === 1 && pt === "−6" && hs > 0 : pn === 0 && hs === 0, JUICE ? "내 탄 명중: 잦은 작은 피해는 한 숫자로 합쳐 크게 · 큰 한 방은 짧은 히트스톱 · 흰 번쩍임" : "내 탄 명중(?nojuice): 합친 숫자·히트스톱 없음", `숫자 ${pn}개 ${pt || ""} · 멈춤 ${hs.toFixed(3)}`);
      // 1.2 벤치마킹 손맛(#124): 반동 · 격침 불티 · 맞으면 흔들림 · 명중 X · 깎인 체력 조각 — ?nojuice·움직임 줄이기면 끔
      { fx.recoil = {}; fx.aim = {}; fx.hmarks = []; fx.chip = {}; onEv("fire", { i: en.i, w: "gun", x: en.x, y: en.y, a: .5 }); const rc = fx.recoil[en.i] || 0, rAim = fx.aim[en.i];
        fxStep(.05); const rcMid = fx.recoil[en.i] || 0; fxStep(.05); const rcEnd = fx.recoil[en.i] || 0;
        shakeT = 0; kickAt = 0; onEv("hit", { i: meIdx, by: en.i, x: me.x, y: me.y, d: 5, w: "gun" }); const shk = [shakeT, shakeAmp];
        while (fx.parts.length) fx.free.push(fx.parts.pop()); const by3 = m.ships.find(o => o.i !== meIdx && o.i !== en.i).i; onEv("kill", { i: en.i, by: by3, x: en.x, y: en.y, s: en.s, team: en.team, w: "gun" }); const sp = fx.parts.filter(p => SINK_C.includes(p.c)), spOk = sp.length === SINK_N && sp.every(p => p.max <= .3 * 1.3 + 1e-9);
        sfxAt.hring = 0; onEv("hit", { i: en.i, by: meIdx, x: en.x, y: en.y, d: 3, w: "gun" }); const hm = fx.hmarks.length; fxStep(HMARK_T + .01); const hmGone = fx.hmarks.length === 0;
        fx.chip = {}; const s0 = view.ships[meIdx], hp0 = s0.hp, cx0 = CAM.x, cy0 = CAM.y; CAM.x = s0.x; CAM.y = s0.y; let cErr = ""; try { draw(7, .016); s0.hp = Math.max(1, hp0 * .5); draw(7.02, .016); } catch (e) { cErr = String(e && e.message || e); }
        CAM.x = cx0; CAM.y = cy0; const ch = fx.chip[s0.i], chOk = JUICE ? !!ch && ch.v > s0.hp / s0.max + .1 && ch.w > 0 : !ch; s0.hp = hp0; fx.chip = {};
        const on = JUICE && !RMOT;
        ok(on ? rc === RECOIL_GUN && rAim === .5 && rcMid > 0 && rcEnd < 1e-9 && Math.abs(shk[0] - .1) < 1e-6 && shk[1] === 4 : rc === 0 && shk[0] === 0, on ? "1.2 반동: 쏘면 쏜 방향 반대로 약 3px → 0.1초에 제자리 · 적 포탄에 맞으면 화면 4px 0.1초 흔들림" : "1.2 반동·흔들림 꺼짐(?nojuice·움직임 줄이기)", `반동 ${rc}→${rcMid.toFixed(2)}→${rcEnd} · 흔들림 ${shk[0].toFixed(2)}초 ${shk[1]}px`);
        ok((JUICE ? spOk && hm === 1 && hmGone : sp.length === 0 && hm === 0) && chOk && !cErr, JUICE ? "1.2 격침 불티 20개 0.3초 · 내 탄 명중 X(0.2초) · 깎인 체력 흰 조각(0.35초 뒤 줄어듦)" : "1.2 격침 불티·명중 X·체력 조각 없음(?nojuice)", cErr || `불티 ${sp.length} · X ${hm}/${hmGone} · 조각 ${ch ? ch.v.toFixed(2) : "-"}`); }
      const lite0 = LITE, low0 = LOWRES; perfDone = false; perfA = []; introT = 0; mode = "play"; for (let k = 0; k < 130; k++) perfWatch(.04, true); const noRecompile = LITE === lite0 && (lite0 || LOWRES) && (lite0 || save.lite === 1);
      LOWRES = low0; perfDone = false; perfA = []; resize();
      ok(noRecompile, "판이 돌고 있을 때 느려도 화질 바꾸기(셰이더 다시 만들기 — 2.4초 멈춤)는 하지 않음: 해상도·입자만 줄이고 다음 판부터 가볍게", `LITE ${lite0} → ${LITE} · 해상도 낮춤 ${!lite0}`);
      if (G3D_OK) { G3D.warmStep(1e9); ok(G3D.warm() === 1 && G3D.info().progs > 0, "3D 데우기: 메뉴·판 소개 동안 조금씩 → 다 끝남", `셰이더 ${G3D.info().progs}`); }
      Object.assign(save, keep); persist(); sndIcon(); mode = "menu"; }
    mode = "menu";
    const total = total0 + nScr;
    document.body.insertAdjacentHTML("beforeend", `<pre id="selftest" style="position:fixed;inset:0;background:#000;color:#0f0;z-index:2147483600;margin:0;padding:10px;font-size:11px;overflow:auto;white-space:pre-wrap">${esc(out.join("\n"))}\n\n${pass}/${total} · ${((performance.now() - t0) / 1000).toFixed(1)}초</pre>`);
    document.title = `SELFTEST ${pass}/${total}`;
    mode = "menu";
  };
}

// ───────── 시작 ─────────
FAM = getComputedStyle(document.body).fontFamily || FAM;
// 3D 화면(three.js). WebGL 이 안 되면 같은 카메라로 캔버스 2D 대체 화면을 쓴다
const BOOT = { t0: Math.round(performance.now()) };   // v0.9 로딩 시간 기록(자체 검사·성능 표)
if (window.G3D && !QS.has("no3d")) { try { G3D_OK = G3D.init($("gl"), { AW, AH, isles: ISL, look: LOOK, ships: SHIPS, vs: VS, RESPAWN, rocks: ROCKS, reefs: REEFS, currents: CURRENTS, whirls: WHIRLS, posts: POSTS, repair: REPAIR.at, markets: MARKETS, pads: PADS, legBase: Object.fromEntries(Object.keys(LEG).map(k => [k, LEG[k].c])), shipImg: Object.fromEntries(NEW_SHIPS.map(k => [k, SHIPS[k].img])) }); if (G3D_OK && LITE) G3D.setLite(true); if (G3D_OK && window.G038_GLB && !QS.has("noglb")) G3D.useGlb(window.G038_GLB).then(() => { menuDrawn = false; }, () => {}); } catch (e) { G3D_OK = false; } }
BOOT.init = Math.round(performance.now() - BOOT.t0);
if (!G3D_OK) $("gl").hidden = true;
resize(); BOOT.resize = Math.round(performance.now());
if (TEST) selftest();
else if (AUTO) { startLocal(Number(QS.get("autoplay")) || 1); if (QS.has("warp")) { const until = Number(QS.get("warp")); while (m.t < until && !m.over) step(m, m.ships.map((s, i) => botInput(m, s, mems[i])), null); } }
else {
  const room = QS.get("room");
  if (room && NETMODE !== "off" && validCode(room.toUpperCase())) { const o = ensureOnline(); o.openParty(room.toUpperCase()); partyScreen(); }
  else if (QS.has("lo")) loadout();   // 검사·스크린샷용: 출전 준비 바로 열기
  else menu();
}
BOOT.ready = Math.round(performance.now());
window.__g038 = { boot: BOOT, get guide() { return guideTgt ? { x: guideTgt.x, y: guideTgt.y } : null; }, get m() { return m; }, get view() { return view; }, get online() { return online; }, get mode() { return mode; }, startLocal, finishMatch, emitLog, save: () => save, myId, NETMODE, get hub() { return hub; }, get fps() { return fpsEma; }, get lite() { return LITE; }, get g3d() { return G3D_OK ? G3D.info() : null; }, CAM, setLite };
requestAnimationFrame(t => { lastT = t; loop(t); });