// FightShip v3 — 전투 시스템 (Phase 6: legacy.js에서 추출)
// damage, fire, useSkill, useSkill2, legSkill, beamEnd, lead, lob
// 모든 상수·유틸은 같은 스코프에 인라인됨 (build-v3.mjs)

export function lead(sx, sy, t, spd) {
  const dx = t.x - sx, dy = t.y - sy, a = t.vx * t.vx + t.vy * t.vy - spd * spd, b = 2 * (dx * t.vx + dy * t.vy), c = dx * dx + dy * dy;
  let tt = 0;
  if (Math.abs(a) < 1e-6) tt = -c / (b || -1); else { const d = b * b - 4 * a * c; if (d >= 0) { const r1 = (-b - Math.sqrt(d)) / (2 * a), r2 = (-b + Math.sqrt(d)) / (2 * a); tt = Math.min(r1, r2) > 0 ? Math.min(r1, r2) : Math.max(r1, r2); } }
  tt = clamp(tt || 0, 0, 3);
  return { x: t.x + t.vx * tt, y: t.y + t.vy * tt };
}

export function damage(m, src, tgt, base, w, on) {
  if (tgt.dead || tgt.inv > 0 || tgt.ph > 0) return 0;
  tgt.lastHit = m.t; if (src && src.team !== tgt.team) tgt.hitBy[src.i] = m.t;
  if (tgt.bub) { tgt.bub = 0; tgt.boost = 0; if (on) on("pop", { x: tgt.x, y: tgt.y, i: tgt.i, by: src ? src.i : -1 }); return 0; }
  let d = base * MULT[w][tgt.s] * (src && src.fk !== 1 && (WEAPONS[w] || SUBW[w]) ? src.fk || 1 : 1) * (src && src.mods && src.mods.includes("fcs") ? 1 + MODS.fcs.k : 1) * (1 - (tgt.def || 0));
  if (tgt.mark > 0) d *= 1 + SUBW.sonar.amp;
  if (tgt.shb > 0) d *= 1 - MODS.sboost.cut;
  const small = d <= 4 && hasMod(tgt, "whale");
  d *= 1 - Math.max(tgt.wall > 0 ? 1 - SKILL.wall.k : 0, tgt.dr || 0);
  if (small) d = Math.max(.2, d - 1);
  d = Math.round(d * 10) / 10;
  tgt.hp -= d; tgt.flash = .12; tgt.lastBy = src ? src.i : -1; tgt.boost = 0;
  if (src) src.dmg += d;
  if (tgt.mods && tgt.mods.length && tgt.hp > 0) {
    if (tgt.shbCd <= 0 && tgt.hp < tgt.max * MODS.sboost.at && hasMod(tgt, "sboost")) { tgt.shb = MODS.sboost.t; tgt.shbCd = MODS.sboost.every; if (on) on("mod", { x: tgt.x, y: tgt.y, i: tgt.i, k: "sboost" }); }
    if (tgt.obCd <= 0 && d > 0 && hasMod(tgt, "afterb")) { tgt.ob = MODS.afterb.t; tgt.obCd = MODS.afterb.every; if (on) on("mod", { x: tgt.x, y: tgt.y, i: tgt.i, k: "afterb" }); } }
  if (src && src.team !== tgt.team && src.capT <= 0 && src.scd > 0 && d > 0 && hasMod(src, "cap")) { src.scd = Math.max(0, src.scd - MODS.cap.cut); src.capT = MODS.cap.gap; if (on) on("mod", { x: src.x, y: src.y, i: src.i, k: "cap" }); }
  if (on) on("hit", { x: tgt.x, y: tgt.y, d, i: tgt.i, by: src ? src.i : -1, w, strong: MULT[w][tgt.s] >= 1.2, weak: MULT[w][tgt.s] < .9, wall: tgt.wall > 0 });
  if (tgt.hp <= 0) {
    tgt.hp = 0; tgt.dead = RESPAWN + (fwdLost(m, tgt.team) ? FORT.fwdLostRespawn : 0); tgt.deaths++; tgt.dash = tgt.wall = tgt.dive = tgt.pow = tgt.ph = tgt.ram = 0; tgt.chg = 0; tgt.ctg = -1; tgt.slow = 0; tgt.burn = tgt.tow = tgt.mark = tgt.smk = 0; tgt.shb = tgt.ob = 0;
    if (src) src.kills++;
    if (src && src.team !== tgt.team) {
      give(m, src, Math.round(ECON.kill * (hasMod(src, "salvage") ? 1 + MODS.salvage.k : 1)));
      if (tgt.streak >= ECON.bAt) { const b = Math.min(ECON.bMax, ECON.bBase + ECON.bStep * (tgt.streak - ECON.bAt)); give(m, src, b); if (on) on("bountyGet", { x: tgt.x, y: tgt.y, i: src.i, d: b }); }
      src.streak++; if (src.streak === ECON.bAt && on) on("bounty", { x: src.x, y: src.y, i: src.i, d: src.streak });
    }
    for (const k in tgt.hitBy) { const a = m.ships[k]; if (a && a !== src && a.team !== tgt.team && m.t - tgt.hitBy[k] <= ECON.assistT) give(m, a, Math.round(ECON.assist * (hasMod(a, "salvage") ? 1 + MODS.salvage.k : 1))); }
    tgt.hitBy = {}; tgt.streak = 0;
    const neutral = w === "sh";
    if (!neutral) m.score[1 - tgt.team]++;
    if (on) on("kill", { x: tgt.x, y: tgt.y, i: tgt.i, by: src ? src.i : -1, s: tgt.s, team: tgt.team, w });
    if (m.ot && !neutral) endMatch(m, 1 - tgt.team, on);
  }
  return d;
}

export function lob(m, k, team, o, sx, sy, tx, ty, T, dmg, rad, H) {
  const p = { id: m.nextId++, k, lob: 1, team, o, x: sx, y: sy, sx, sy, tx: clamp(tx, 4, AW - 4), ty: clamp(ty, 4, AH - 4), T, u: 0, age: 0, dmg, rad, H };
  m.proj.push(p); return p;
}

export function fire(m, sh, tgt, on) {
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
    const tm = m.proj.filter(o => o.k === "mine" && o.team === sh.team); if (tm.length >= MINE.teamMax) m.proj.splice(m.proj.indexOf(tm[0]), 1);
    const tp = { x: clamp(sh.x + dx, 8, AW - 8), y: clamp(sh.y + dy, 8, AH - 8) }; pushOut(tp, 10);
    m.proj.push({ id: m.nextId++, k: "mine", team: sh.team, o: sh.i, x: sh.x, y: sh.y, sx: sh.x, sy: sh.y, tx: tp.x, ty: tp.y, fly: MINE.fly, arm: MINE.arm, life: MINE.life, age: 0, dmg: W.dmg });
  }
  if (on) on("fire", { i: sh.i, w: sh.w, x: sh.x, y: sh.y, a: ang, id });
}

export function useSkill(m, sh, on) {
  const S = SHIPS[sh.s], V = sh.v ? VARS[sh.s] : null, cd = (sh.cd0 || S.cd) * (1 - (sh.cdK || 0));
  if (sh.dead || (V && V.ch ? sh.ch <= 0 : sh.scd > 0)) return false;
  if (sh.L) { const k = LEG[sh.L].sk; if (!legSkill(m, sh, k, on)) return false; sh.scd = cd; if (on) on("skill", { i: sh.i, sk: k, x: sh.x, y: sh.y }); return true; }
  if (S.sk === "dash") sh.dash = SKILL.dash.t;
  else if (S.sk === "heal") { const self = V ? V.heal : SKILL.heal.hp; let any = sh.hp < sh.max;
    if (V) for (const o of m.ships) if (o !== sh && o.team === sh.team && !o.dead && !o.gone && o.hp < o.max && hyp(o.x - sh.x, o.y - sh.y) < V.rad) { o.hp = Math.min(o.max, o.hp + V.ally); any = true; }
    if (!any) return false; sh.hp = Math.min(sh.max, sh.hp + self); }
  else if (S.sk === "wall") sh.wall = V ? V.wall : SKILL.wall.t;
  else if (S.sk === "dive") { sh.dive = SKILL.dive.t;
    if (V) { for (let j = m.proj.length - 1; j >= 0; j--) if (m.proj[j].smine && m.proj[j].o === sh.i) m.proj.splice(j, 1);
      m.proj.push({ id: m.nextId++, k: "mine", smine: 1, team: sh.team, o: sh.i, x: sh.x - Math.cos(sh.a) * sh.r * 1.5, y: sh.y - Math.sin(sh.a) * sh.r * 1.5, fly: 0, arm: .4, life: 7, age: 0, dmg: V.mine, trig: V.trig }); } }
  else if (LSK[S.sk]) { if (!legSkill(m, sh, S.sk, on)) return false; }
  if (V && V.ch) { sh.ch--; if (sh.scd <= 0) sh.scd = cd; } else sh.scd = cd;
  if (on) on("skill", { i: sh.i, sk: S.sk, x: sh.x, y: sh.y });
  return true;
}

export function useSkill2(m, sh, on) {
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

export function legSkill(m, sh, k, on) {
  const P = LSK[k], foes = m.ships.filter(o => o.team !== sh.team && !o.dead && !o.gone && o.dive <= 0 && !hidden(o, sh) && spotted(m, sh.team, o));
  if (k === "phase") { sh.ph = sh.dive = P.t; sh.boost = 0; return true; }
  if (k === "ram") { sh.ram = P.t; sh.rammed = []; return true; }
  if (k === "volley") { const ax = Math.cos(sh.a), ay = Math.sin(sh.a);
    for (let j = 0; j < P.n; j++) { const side = j % 2 ? 1 : -1, q = (j >> 1) / (P.n / 2 - 1) - .5, r = P.r0 + (P.r1 - P.r0) * m.R(), al = q * 150;
      lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + ax * al - ay * side * r, sh.y + ay * al + ax * side * r, P.T + m.R() * .2, P.dmg, P.rad, 70); }
    sh.seen = SUB.reveal; return true; }
  if (k === "storm") { for (let j = 0; j < P.n; j++) { const a = sh.a + j / P.n * 6.2832; m.proj.push({ id: m.nextId++, k: "storm", team: sh.team, o: sh.i, x: sh.x, y: sh.y, vx: Math.cos(a) * P.spd, vy: Math.sin(a) * P.spd, life: P.rng / P.spd, age: 0, dmg: P.dmg }); }
    for (const o of m.ships) if (o.team !== sh.team && !o.dead && !o.gone && o.dive <= 0 && hyp(o.x - sh.x, o.y - sh.y) < P.core + o.r) damage(m, sh, o, P.coreD, "storm", on);
    sh.seen = SUB.reveal; return true; }
  if (k === "torp3" || k === "torp5") { const W = WEAPONS.torp, ta = sh.a; for (let j = 0; j < P.n; j++) { const aj = ta + (j - (P.n - 1) / 2) * P.fan, sp = W.spd * P.spdK;
      m.proj.push({ id: m.nextId++, k: "torp", team: sh.team, o: sh.i, x: sh.x + Math.cos(aj) * sh.r, y: sh.y + Math.sin(aj) * sh.r, vx: Math.cos(aj) * sp, vy: Math.sin(aj) * sp, life: W.rng * 1.25 / sp, age: 0, dmg: W.dmg * P.dmgK }); }
    sh.seen = SUB.reveal; return true; }
  if (k === "fleet") { let n = 0; for (const o of m.ships) if (o.team === sh.team && !o.dead && !o.gone && !o.tower && hyp(o.x - sh.x, o.y - sh.y) < P.rad) { if (o.hp < o.max) n++; o.hp = Math.min(o.max, o.hp + o.max * P.k); }
    return n > 0; }
  if (k === "ring8") { for (let j = 0; j < P.n; j++) { const a = sh.a + j / P.n * 6.2832; lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * P.r, sh.y + Math.sin(a) * P.r, P.T, P.dmg, P.rad, 80); }
    sh.seen = SUB.reveal; return true; }
  if (k === "depth") { sh.dive = Math.max(sh.dive, SKILL.dive.t); for (let j = 0; j < P.n; j++) { const a = j / P.n * 6.2832 + m.R() * .4, r = P.r0 + (P.r1 - P.r0) * (j % 2); lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r, .45 + j * .12, P.dmg, P.rad, 14); }
    return true; }
  if (k === "fire2") { for (let j = 0; j < P.n; j++) { const a = sh.a + (j / (P.n - 1) - .5) * P.fan, r = P.r0 + (P.r1 - P.r0) * ((j * 7) % P.n) / P.n;
      lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r, P.T + j * .05, P.dmg, P.rad, 60).fire = 1; } sh.seen = SUB.reveal; return true; }
  if (k === "burn2") { for (let j = 0; j < P.n; j++) { const a = j / P.n * 6.2832, r = P.r * (j % 2 ? 1 : .6);
      lob(m, "vol", sh.team, sh.i, sh.x, sh.y, sh.x + Math.cos(a) * r, sh.y + Math.sin(a) * r, .55 + (j % 4) * .12, P.dmg, P.rad, 50).fire = 1; } sh.seen = SUB.reveal; return true; }
  if (k === "dash2" || k === "ram2") { sh.ram = P.t; sh.rammed = []; if (k === "ram2") { sh.dash = .7; sh.inv = .5; } return true; }
  if (k === "rush2") { let t = null, bd = 260; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } sh.ram = sh.zig = P.t; sh.inv = P.t; sh.zigT = t ? t.i : -1; sh.rammed = []; return true; }
  if (k === "jam2") { let n = 0; for (const o of m.ships) if (o.team !== sh.team && !o.dead && !o.gone && hyp(o.x - sh.x, o.y - sh.y) < P.rad) { o.blind = P.t; n++; }
    for (const q of m.proj) if (q.team !== sh.team && hyp(q.x - sh.x, q.y - sh.y) < P.rad) { if (q.k === "drone" || q.k === "jet") { q.jam = P.t; q.jt = -1; } else if (q.tg != null) q.tg = -1; }
    return n > 0; }
  if (k === "swarm2") { for (let j = 0; j < P.n; j++) { const a = sh.a + j / P.n * 6.2832, J = LSK.jets;
      m.proj.push({ id: m.nextId++, k: "jet", team: sh.team, o: sh.i, jt: -1, x: sh.x + Math.cos(a) * sh.r, y: sh.y + Math.sin(a) * sh.r, vx: Math.cos(a) * J.spd, vy: Math.sin(a) * J.spd, life: J.life * .8, age: 0, cd: .5 + j * .12 }); }
    return true; }
  if (k === "zig") { let t = null, bd = 260; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } sh.ram = sh.zig = P.t; sh.zigT = t ? t.i : -1; sh.rammed = []; return true; }
  if (k === "bigshot") { let t = null, bd = P.rng; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } if (!t) return false;
    lob(m, "vol", sh.team, sh.i, sh.x, sh.y, t.x + t.vx * P.T * .7, t.y + t.vy * P.T * .7, P.T, P.dmg, P.rad, 150).big = 1; sh.seen = SUB.reveal; return true; }
  if (k === "yamato" || k === "beam2") { let t = null, bd = P.len; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } }
    const a = t ? Math.atan2(t.y - sh.y, t.x - sh.x) : sh.a; let ex = sh.x + Math.cos(a) * P.len, ey = sh.y + Math.sin(a) * P.len; const be = beamEnd(sh.x, sh.y, ex, ey); if (be) { ex = be.x; ey = be.y; }
    const dx = ex - sh.x, dy = ey - sh.y, L2 = dx * dx + dy * dy || 1;
    for (const o of m.ships) { if (o.team === sh.team || o.dead || o.dive > 0) continue; const u = clamp(((o.x - sh.x) * dx + (o.y - sh.y) * dy) / L2, 0, 1); if (hyp(sh.x + dx * u - o.x, sh.y + dy * u - o.y) < P.w + o.r) damage(m, sh, o, P.dmg, "laser", on); }
    m.proj.push({ id: m.nextId++, k: "laser", ym: k === "beam2" ? 2 : 1, team: sh.team, o: sh.i, lt: -1, x: sh.x, y: sh.y, tx: ex, ty: ey, vx: dx, vy: dy, life: P.life, tick: 99, age: 0, dmg: 0 });
    sh.seen = SUB.reveal; return true; }
  if (k === "toma") { let t = null, bd = 0; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < P.rng && d > bd) { bd = d; t = o; } } if (!t) return false;
    const a = Math.atan2(t.y - sh.y, t.x - sh.x); m.proj.push({ id: m.nextId++, k: "cruise", tm: 1, team: sh.team, o: sh.i, tg: t.i, x: sh.x, y: sh.y, vx: Math.cos(a) * P.spd, vy: Math.sin(a) * P.spd, spd: P.spd, turn: P.turn, life: P.life, age: 0, dmg: P.dmg });
    sh.seen = SUB.reveal; return true; }
  if (k === "strike") { let t = null, bd = P.rng; for (const o of foes) { const d = hyp(o.x - sh.x, o.y - sh.y); if (d < bd) { bd = d; t = o; } } if (!t) return false;
    const a = Math.atan2(t.y - sh.y, t.x - sh.x), tx = t.x + t.vx * P.warn * .6, ty = t.y + t.vy * P.warn * .6;
    m.proj.push({ id: m.nextId++, k: "air", team: sh.team, o: sh.i, x: clamp(tx, 4, AW - 4), y: clamp(ty, 4, AH - 4), vx: Math.cos(a), vy: Math.sin(a), warn: P.warn, life: P.warn + .2, age: 0 }); return true; }
  if (k === "jets") { if (!foes.some(o => hyp(o.x - sh.x, o.y - sh.y) < P.rng + 120)) return false;
    for (let j = 0; j < P.n; j++) { const a = sh.a + (j - 1) * .5; m.proj.push({ id: m.nextId++, k: "jet", team: sh.team, o: sh.i, jt: -1, x: sh.x + Math.cos(sh.a) * sh.r, y: sh.y + Math.sin(sh.a) * sh.r, vx: Math.cos(a) * P.spd, vy: Math.sin(a) * P.spd, life: P.life, age: 0, cd: .8 + j * .3 }); }
    return true; }
  if (k === "nuke") { let best = null, bn = 0;
    for (const o of foes) { if (hyp(o.x - sh.x, o.y - sh.y) > P.rng) continue; const n = foes.filter(q => hyp(q.x - o.x, q.y - o.y) < P.rad * .7).length; if (n > bn) { bn = n; best = o; } }
    if (!best) return false;
    m.proj.push({ id: m.nextId++, k: "nuke", team: sh.team, o: sh.i, x: best.x, y: best.y, sx: sh.x, sy: sh.y, vx: 0, vy: 0, warn: P.warn, life: P.warn + .2, age: 0 }); sh.seen = SUB.reveal; return true; }
  return false;
}

export function beamEnd(x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1; let best = 2;
  for (const I of ISLES) { const fx = x1 - I[0], fy = y1 - I[1], b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - I[2] * I[2] * .8, D = b * b - 4 * L2 * c; if (D < 0) continue; const u = (-b - Math.sqrt(D)) / (2 * L2); if (u > 0 && u < best) best = u; }
  return best <= 1 ? { x: x1 + dx * best, y: y1 + dy * best } : null;
}
