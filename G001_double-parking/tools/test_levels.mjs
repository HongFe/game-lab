#!/usr/bin/env node
// G001 레벨 로직 단위 테스트 (브라우저 없이): node tools/test_levels.mjs
// game/index.html 에서 LEVELS 와 게임의 풀이 함수(dimsOf·solve)를 그대로 꺼내 돌리고,
// 따로 짠 다익스트라(전화 1번 = 이동 1000번 값, 전화를 아무 때나 거는 원래 규칙 그대로)와 답이 같은지 본다
// 6장(51~)부터: 기둥(walls) · 일방통행(차의 6번째 값) · 세로 내 차(아래 출구) · 내 차 두 대(둘 다 나가야 끝, 나간 차는 자리를 비움)
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(HERE, "game", "index.html"), "utf8");
const LEVELS = JSON.parse(html.match(/\/\*LEVELS_START\*\/(.*?)\/\*LEVELS_END\*\//s)[1]);
const grab = re => { const m = html.match(re); if (!m) throw new Error("못 찾음 " + re); return m[0]; };
const src = [
  grab(/const dimsOf = [^\n]*\n/),
  grab(/function solve\(lvIdx, lvx\) \{[\s\S]*?\n\}\n/),
].join("\n");
const ctx = { LEVELS };
vm.createContext(ctx);
vm.runInContext(src + "\nthis.solve = solve; this.dimsOf = dimsOf;", ctx);

function dijkstra(lv) {   // 상태 = (차 위치, 전화한 차 묶음). 비용 = 전화×1000 + 이동
  const w = lv.w || 6, h = lv.h || 6, cs = lv.cars, n = cs.length;
  const fixed = cs.map(([r, c, ln, d]) => d === "H" ? r : c), start = cs.map(([r, c, ln, d]) => d === "H" ? c : r);
  const me = cs.map((x, i) => x[4] === "ME" ? i : -1).filter(i => i >= 0), end = i => (cs[i][3] === "H" ? w : h) - cs[i][2];
  const gone = (pos, i) => cs[i][4] === "ME" && pos[i] === end(i);
  const pm = cs.reduce((m, x, i) => x[4] === "P" ? m | (1 << i) : m, 0), heap = [], dist = new Map();
  const push = (c, p, m) => { const k = p.join() + "|" + m; if (c >= (dist.get(k) ?? Infinity)) return; dist.set(k, c); heap.push([c, p, m]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  push(0, start, 0);
  while (heap.length) {
    const [cost, pos, mask] = pop();
    if (cost > dist.get(pos.join() + "|" + mask)) continue;
    if (me.every(i => pos[i] === end(i))) return [Math.floor(cost / 1000), cost % 1000];
    const g = Array.from({ length: h }, () => Array(w).fill(-1));
    (lv.walls || []).forEach(([r, c]) => { g[r][c] = -2; });
    cs.forEach(([r, c, ln, d], i) => { if (!gone(pos, i)) for (let j = 0; j < ln; j++) g[d === "H" ? fixed[i] : pos[i] + j][d === "H" ? pos[i] + j : fixed[i]] = i; });
    cs.forEach(([r, c, ln, d, k, ow], i) => {
      if ((pm >> i & 1) && !(mask >> i & 1)) { push(cost + 1000, pos, mask | (1 << i)); return; }
      if (gone(pos, i)) return;
      const lim = d === "H" ? w : h;
      for (const st of [-1, 1]) {
        if (ow && st !== ow) continue;   // 일방통행
        for (let v = pos[i] + st; ; v += st) {
          const head = st < 0 ? v : v + ln - 1; if (head < 0 || head >= lim) break;
          if ((d === "H" ? g[fixed[i]][head] : g[head][fixed[i]]) !== -1) break;
          const np = pos.slice(); np[i] = v; push(cost + 1, np, mask);
        }
      }
    });
  }
  return null;
}

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log("FAIL", msg); } };
const t0 = Date.now();
LEVELS.forEach((lv, n) => {
  const acts = ctx.solve(n), d = ctx.dimsOf(lv);
  const calls = acts.filter(a => a.t === "call").length, moves = acts.length - calls;
  ok(calls === lv.opt_calls && moves === lv.opt_moves, `L${n + 1} 게임 풀이 ${calls}/${moves} ≠ 데이터 ${lv.opt_calls}/${lv.opt_moves}`);
  const r = dijkstra(lv);
  ok(r && r[0] === lv.opt_calls && r[1] === lv.opt_moves, `L${n + 1} 다익스트라 ${r}`);
  ok(lv.opt_moves + 10 * lv.opt_calls <= 48, `L${n + 1} 6시 여유`);
  ok(lv.cars[0][lv.cars[0][3] === "H" ? 0 : 1] === d.exit && lv.cars[0][4] === "ME", `L${n + 1} 내 차가 출구 줄`);
});
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const ch = [...Array(10).keys()].map(c => avg(LEVELS.slice(c * 10, c * 10 + 10).map(l => l.opt_moves)));
ok(ch.every((v, i) => !i || v > ch[i - 1]), "챕터 평균이 오른다 " + ch.join(","));
const opt = LEVELS.map(l => l.opt_moves);
ok(opt.slice(50).every((v, k) => (50 + k) % 10 === 0 || v >= opt[49 + k]), "6~10장 장 안에서 최소 이동이 줄지 않음");
ok([50, 60, 70, 80, 90].every(b => opt[b] < opt[b - 1]), "6~10장 첫 판은 앞 장 끝보다 쉽다");
ok(LEVELS.length === 100, "레벨 100개");
console.log(`G001 단위 테스트 ${pass}/${pass + fail} · 레벨 ${LEVELS.length}개 · 챕터 평균 최소 이동 ${ch.map(v => v.toFixed(1)).join(" → ")} · ${Date.now() - t0}ms`);
process.exit(fail ? 1 : 0);
