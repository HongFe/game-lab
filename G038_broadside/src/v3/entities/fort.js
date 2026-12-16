// FightShip v3 — 거점/등대/맵 시스템 (Phase 6: legacy.js에서 추출)
// mapStep, fortStep, crateStep, endMatch, canAttack 등

// v0.6 맵: 수리 도크 · 자원 거점(점령 → 수입) · 중앙 거점 수입 · 중앙 보급(3분마다)
export function mapStep(m, on) {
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

export function endMatch(m, win, on) { if (m.over) return; m.over = true; m.win = win; if (on) on("end", { win, score: m.score.slice() }); }

// 등대(줄다리기): 0 파랑 본진 · 1 파랑 전진 · 2 가운데 · 3 빨강 전진 · 4 빨강 본진. 진행 prog −1(빨강) ~ 0(중립) ~ +1(파랑)
//   팀 t 는 자기 쪽 바로 옆 등대를 가진 등대만 공격할 수 있다(가운데 → 상대 전진 → 상대 본진). 상대 본진 점령 = 승리
//   점령한 등대는 잠김(처음 30초, 두 번째부터 20초, 그동안 다시 못 빼앗음). 수가 많은 쪽이 민다. 내 등대는 적에게 미사일, 본진 등대는 전진 등대가 있을 때만 더 빠르고 세게(홈 이점). 가운데(중립)는 근처 배 모두에게 포격
export function canAttack(m, t, i) { const F = m.forts, f = F[i]; if (!f || f.owner === t || f.lock > 0) return false; if (i >= 5) return true; return t === 0 ? i === 0 || F[i - 1].owner === 0 : i === 4 || F[i + 1].owner === 1; }   // v1.3 측면 거점 항상 쟁탈 가능
export const frontOf = (m, t) => { const F = m.forts, ord = t === 0 ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0]; for (const i of ord) if (F[i].owner !== t) return i; return -1; };
export const ownedBy = (m, t) => m.forts.filter(f => f.owner === t).length;
export const fwdLost = (m, t) => !!m.forts && m.forts.length >= 5 && m.forts[t === 0 ? 1 : 3].owner !== t;
export const finalPush = m => !m.ot && m.t >= MATCH_T - FORT.pushT;
export function fortStep(m, on) {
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
export function crateStep(m) {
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
