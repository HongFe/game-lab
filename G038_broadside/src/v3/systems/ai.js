// FightShip v3 — AI/봇 시스템 (Phase 6: legacy.js에서 추출)
// botInput, botGoal, botBuy, botPlan, steer, supFire, fireSub 등

export function losBlocked(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
  for (const I of ISLES) { const u = clamp(((I[0] - x1) * dx + (I[1] - y1) * dy) / L2, 0, 1), px = x1 + dx * u - I[0], py = y1 + dy * u - I[1]; if (px * px + py * py < I[2] * I[2] * .8) return true; }
  return false;
}
// v0.7 특수 무기: 쏠 때를 스스로 고른다. 쏘면 true
//   연막 = 다쳤고(85% 아래) 적이 가까울 때 내 자리에 구름 · 전자전 = 나·우리 편을 노리는 적 유도탄이 가까울 때(없으면 다쳤고 적이 가까울 때)
//   소나 = 320 안에 적이 있으면(숨은 잠수함·잠항한 배 포함) · 수리 드론 = 240 안 우리 배(나 포함) 중 80% 아래로 가장 다친 배에게
export function supFire(m, sh, W, on) {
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
export function fireSub(m, sh, on) {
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
export const BUY_PLANS = {
  short: ["shot", "dolphin", "hull", "whale", "barnacle", "hull", "bubble"],
  mid: ["mg", "wind", "hull", "dolphin", "whale", "hull", "barnacle"],
  long: ["arc", "whale", "hull", "barnacle", "hull", "dolphin", "wind"],
  magic: ["dolphin", "MAGIC", "hull", "bubble", "hull", "wind", "whale"],
  defense: ["whale", "bubble", "hull", "barnacle", "hull", "mg", "dolphin"],
  random: null, counter: null,
};
export const MAGIC_KEYS = SUB_KEYS.filter(k => SUBW[k].magic), BOT_MOD_SWAP = .45;
export const PLAN_KEYS = Object.keys(BUY_PLANS), PLAN_PICK = PLAN_KEYS.concat(["counter"]);   // 눈치 봇은 두 배로 자주
export function counterPick(m, sh) {   // 적 조합을 보고 막는 품목 하나
  const en = m.ships.filter(o => o.team !== sh.team), cnt = k => en.filter(o => o.w === k).length, sc = s => en.filter(o => o.s === s).length;
  const opts = [["aa", cnt("msl") * 1.2 + (m.forts.some(f => f.owner === 1 - sh.team) ? .5 : 0)], ["bubble", cnt("torp") * 1.2 + cnt("mine") * .9], ["whale", cnt("gun") * .9], ["shot", sc("dd") * .8], ["arc", sc("bb") * .9], ["mg", sc("ss") * .5], ["atorp", sc("ss") * .75], ["howz", sc("bb") * .7], ["buoy", sc("ss") * .6], ["foam", en.filter(o => o.sec === "flame" || o.sec === "harp" || o.sec === "fish").length * 1.1]];
  opts.sort((a, b) => b[1] - a[1]); return opts[0][0];
}
export function botPlan(m, sh, mem) {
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
export function botBuy(m, sh, mem) {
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
export function step(m, inputs, on) {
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
export function steer(sh, dx, dy) {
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
export function botGoal(m, sh, mem) {   // 줄다리기: 상자(가까우면) → 위험한 우리 등대 지키기 → 공격할 등대 → 잠겨 있으면 앞줄 등대 지키며 사냥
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
export const BOTMEM = new WeakMap();   // v1.3 판 중간에 생기는 배(지원 전함)는 호출 쪽 mems 배열에 자리가 없어 배별로 따로 둔다
export function botInput(m, sh, mem) {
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

export const NODODGE = new Set(["flame", "smoke", "jam", "repd", "drone"]);   // 피할 '날아오는 탄'이 아닌 것(붙어 있는 빔·구름·드론)
// 봇만으로 한 판 (리그·자체 검사용)
