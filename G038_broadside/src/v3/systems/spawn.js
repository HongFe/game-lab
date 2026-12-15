// FightShip v3 — 스폰 시스템 (Phase 5: 뼈대)
// Claude 담당 파일

export function crateStep(m) {
  // Phase 6: legacy.js crateStep() 이동 예정
}

/**
 * 죽은 noRespawn 배에 gone=true 플래그 설정 (GC)
 * step() 끝에서 호출
 */
export function gcDeadShips(m) {
  for (const s of m.ships) {
    if (s.noRespawn && s.dead > 0 && s.dead <= .001 && !s.gone) {
      s.gone = true;
    }
  }
}
