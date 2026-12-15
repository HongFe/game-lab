// FightShip v3 — 이펙트/파티클 (Phase 5: 뼈대)
// Claude 담당 파일
// Phase 6+에서 legacy.js의 fx 시스템을 여기로 이동

/**
 * 파티클 생성
 * @param {number} x
 * @param {number} y
 * @param {number} z - 높이
 * @param {number} k - 종류 (0=불꽃, 1=연기, 2=물보라, 3=파편, 4=불똥)
 * @param {Object} o - 옵션 { spd, up, life, r, grow, g, cols }
 */
export function part(x, y, z, k, o) {
  // Phase 6: legacy.js part() 이동 예정
}

export function burst(x, y, z, n, k, o) {
  // Phase 6
}

export function ring(x, y, col, r, dur, lw) {
  // Phase 6
}

export function glow(x, y, z, r, dur, col) {
  // Phase 6
}

export function splash(x, y, sz, noRing) {
  // Phase 6
}

export function killFx(x, y, mine) {
  // Phase 6
}
