// FightShip v3 — 스폰 시스템 (Phase 6)
// gcDeadShips: 죽은 noRespawn 배 GC
// crateStep은 entities/fort.js로 이동

export function gcDeadShips(m) {
  for (const s of m.ships) {
    if (s.noRespawn && s.dead > 0 && s.dead <= .001 && !s.gone) {
      s.gone = true;
    }
  }
}
