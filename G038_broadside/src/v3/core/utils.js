// FightShip v3 — 유틸리티 함수 (Phase 6: legacy.js에서 추출)
// 순수 함수 + 지도 충돌/시야 헬퍼. DOM 없음

export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const hyp = (x, y) => Math.sqrt(x * x + y * y);
export function fnv(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
export function isleAt(x, y, pad) { for (const I of ISLES) if (hyp(x - I[0], y - I[1]) < I[2] + pad) return I; return null; }
export function blockAt(x, y, pad) { for (const I of OBST) if (hyp(x - I[0], y - I[1]) < I[2] + pad) return I; return null; }
export const inReef = (x, y) => { for (const r of REEFS) if (hyp(x - r[0], y - r[1]) < r[2]) return true; return false; };
export function pushOut(o, pad) { for (const I of OBST) { const dx = o.x - I[0], dy = o.y - I[1], d = hyp(dx, dy), min = I[2] + pad; if (d < min) { if (d < .01) o.x = I[0] + min; else { o.x = I[0] + dx / d * min; o.y = I[1] + dy / d * min; } } } }
export function spotted(v, team, o) {
  for (const s of v.ships) if (s.team === team && !s.dead && hyp(s.x - o.x, s.y - o.y) < VIS.ship) return true;
  if (v.forts) for (const f of v.forts) if (f.owner === team && hyp(f.x - o.x, f.y - o.y) < VIS.fort) return true;
  return false;
}
