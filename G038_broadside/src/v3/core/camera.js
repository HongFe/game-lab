// FightShip v3 — 카메라 (고정 각도 쿼터뷰)
// 추출: template_v2.9_frozen.html lines 2374~2388

// 인라인 유틸 (Phase 2에서 math.js로 이동)
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const hyp = (x, y) => Math.sqrt(x * x + y * y);

// 맵 크기 (Phase 2에서 data/map.js로 이동)
const AW = 2000, AH = 3000;
const MID = { x: AW / 2, y: AH / 2 };

export const CAMK = { pitch: 55 * Math.PI / 180, dist: 1100, ahead: .6, smin: .8, smax: 2, near: 1.13 };

export function makeCam() {
  return { x: MID.x, y: MID.y, flip: false, s0: 1, f: CAMK.dist, cx: 180, cy: 384,
    cp: Math.cos(CAMK.pitch), sp: Math.sin(CAMK.pitch), dist: CAMK.dist, vw: 360, vh: 640 };
}

export function camFit(C, vw, vh) {
  C.vw = vw; C.vh = vh;
  C.s0 = clamp(Math.max(Math.min(vw / 400, vh / 700), vw / 850), CAMK.smin, CAMK.smax) * (vw < 600 ? CAMK.near : 1);
  C.f = C.s0 * C.dist; C.cx = vw / 2; C.cy = vh * CAMK.ahead;
  return C;
}

/** 세계(x, y, 높이 z) → 화면 px. out.k = 그 자리 확대 배율 */
export function camP(C, wx, wy, wz, out) {
  let rx = wx - C.x, ry = wy - C.y;
  if (C.flip) { rx = -rx; ry = -ry; }
  const fw = -ry, k = C.f / (C.dist + fw * C.cp - wz * C.sp);
  out.x = C.cx + rx * k; out.y = C.cy - (fw * C.sp + wz * C.cp) * k; out.k = k;
  return out;
}

/** 화면 px → 바다 위 점 (지평선 위면 null) */
export function camU(C, sx, sy) {
  const a = (C.cy - sy) / C.f, den = C.sp - a * C.cp;
  if (den <= .02) return null;
  const fw = a * C.dist / den, k = C.f / (C.dist + fw * C.cp);
  let rx = (sx - C.cx) / k, ry = -fw;
  if (C.flip) { rx = -rx; ry = -ry; }
  return { x: C.x + rx, y: C.y + ry };
}

/** 카메라 앞뒤 거리(멀수록 큼) — 그리는 순서용 */
export function camFw(C, wx, wy) { return C.flip ? wy - C.y : C.y - wy; }

/** 화면 쪽 조작(위=앞) → 세계 방향 */
export function camInput(C, mx, my) { return C.flip ? { mx: -mx, my: -my } : { mx, my }; }

/** 따라가기: 배 앞쪽을 조금 더 보여 주고, 부드럽게 붙는다 */
export function camFollow(C, s, dt) {
  const tx = s.x + (s.vx || 0) * .45, ty = s.y + (s.vy || 0) * .45;
  const k = Math.min(1, dt * 4.5);
  C.x += (clamp(tx, 120, AW - 120) - C.x) * k;
  C.y += (clamp(ty, 160, AH - 160) - C.y) * k;
}

export const CAM = makeCam();
