// FightShip v3 — 경제 시스템 (Phase 6: legacy.js에서 추출)
// legBack, setLegend, applyStats, give, shopCheck, shopDo, hasMod 등

// v2.1.3 Codex 검수: 전설 배로 갈아탈 때 자동으로 되팔리는 것(보조 무기 칸 없는 배 · 넘친 모듈) — setLegend 와 같은 규칙, 상태는 안 바꿈(견적용)
export function legBack(sh, k) { const L = LEG[k], out = []; let back = 0; if (!L.ws && sh.sec) { back += Math.floor(SUBW[sh.sec].cost * ECON.sell); out.push(sh.sec); }
  const cap = HULL[sh.hull].slots - 2 + L.slot, ms = (sh.mods || []).slice(); while (ms.length > cap) { const md = ms.pop(); back += Math.floor(MODS[md].cost * ECON.sell); out.push(md); } return { back, out }; }
// 전설 배로 갈아타기(체력 가득 · 주무기 그대로). 보조 무기 칸이 없는 배면 보조 무기, 모듈 칸이 모자라면 넘친 모듈을 60%에 되판다
export function setLegend(sh, k) {
  const L = LEG[k]; sh.L = k; sh.s = L.c; sh.v = 0; sh.r = SHIPS[L.c].r; sh.hp0 = L.hp; sh.spd0 = L.spd; sh.cd0 = L.cd; sh.ch = 0; sh.def = L.def; sh.fk = L.fire;
  sh.dash = sh.wall = sh.dive = sh.ph = sh.ram = 0; let back = 0;
  if (!L.ws && sh.sec) { back += Math.floor(SUBW[sh.sec].cost * ECON.sell); sh.spent -= SUBW[sh.sec].cost; sh.sec = null; sh.chg = 0; sh.ctg = -1; }
  const cap = HULL[sh.hull].slots - 2 + L.slot; while (sh.mods.length > cap) { const md = sh.mods.pop(); back += Math.floor(MODS[md].cost * ECON.sell); sh.spent -= MODS[md].cost; }
  sh.gold += back; applyStats(sh); if (!sh.dead) sh.hp = sh.max;
  if (L.sk === "nuke") sh.scd = Math.max(sh.scd, LSK.nuke.delay);
  sh.scd2 = SK2[k] ? 2 : 0;
  return back;
}

// (경제·상점 상수 → data/constants.js Phase 6)
export const magK = sh => hasMod(sh, "mag") ? MODS.mag.k : 1;
export const resK = sh => hasMod(sh, "foam") ? MODS.foam.k : 1;
export const DOCK = [0, 1].map(t => spawnPos(t, 1)), dockOf = team => DOCK[team];
export const inDock = sh => hyp(sh.x - dockOf(sh.team).x, sh.y - dockOf(sh.team).y) < ECON.dock;
export const inMarket = sh => MARKETS.some(q => hyp(sh.x - q[0], sh.y - q[1]) < MARKET.r);   // v0.6 맵 시장(중립): 어느 팀이든 무기·배를 산다
export const canShop = sh => sh.dead > 0 || inDock(sh) || inMarket(sh);
// v0.9 원격 보급(기준 v2 경제): 부두·시장 밖에서도 무기·모듈·선체 보강을 산다 — 값 ×ECON.remote(보급선 배달비). 전설 배는 부두·시장에서만
//   (v0.8 까지 '부두에서만' → 사러 돌아가는 손해가 품목 가치보다 커서 '상점 무시' 팀이 74% 이김)
export const remoteK = sh => canShop(sh) ? 1 : ECON.remote;
export const priceOf = (sh, base) => Math.ceil(base * remoteK(sh));
export const slotsOf = sh => HULL[sh.hull].slots - 2 + (sh.L ? LEG[sh.L].slot : 2);
export const hasMod = (sh, k) => !!sh.mods && sh.mods.includes(k);
export function itemCost(it) { return it === "hull" ? null : SUBW[it] ? SUBW[it].cost : MODS[it] ? MODS[it].cost : LEG[it] ? LEG[it].cost : null; }
export const legTrade = sh => sh.L ? Math.floor(LEG[sh.L].cost * ECON.sell) : 0;   // 전설 배를 바꿔 타면 지금 배 값의 60%를 돌려받음
// 산 것에서 나오는 값(상한 적용). 장갑 최대가 오르면 지금 장갑도 같이 오른다
export function applyStats(sh) {
  const S = SHIPS[sh.s]; let hp = 0, spd = 0;
  for (let t = 2; t <= sh.hull; t++) { hp += HULL[t].hp; spd += HULL[t].spd; }
  if (hasMod(sh, "dolphin")) spd += MODS.dolphin.spd;
  if (hasMod(sh, "plate")) hp += MODS.plate.hp;
  sh.hpK = Math.min(CAPS.hp, hp); sh.spdK = Math.min(CAPS.spd, spd);
  sh.cdK = Math.min(CAPS.cd, hasMod(sh, "wind") ? MODS.wind.cd : 0); sh.dr = Math.min(CAPS.dr, hasMod(sh, "whale") ? MODS.whale.dr : 0);
  const nm = Math.round((sh.hp0 || S.hp) * (1 + sh.hpK) * 10) / 10; if (!sh.dead) sh.hp = Math.min(nm, sh.hp + Math.max(0, nm - sh.max)); sh.max = nm;
  if (!hasMod(sh, "bubble")) sh.bub = 0;
}
export function give(m, sh, g) { sh.gold += g; sh.earn += g; }
// 사기·팔기 한 번(방장 권위: 판을 돌리는 쪽만 부른다). a = { k: "buy"|"sell", it }. 돌려주는 값: "" = 됨, 아니면 SHOP_WHY 의 까닭
export function shopCheck(m, sh, a) {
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
export function shopDo(m, sh, a, on) {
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
