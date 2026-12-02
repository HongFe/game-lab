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
  grab(/const starsOf = [^\n]*\n/),
].join("\n");
const ctx = { LEVELS };
vm.createContext(ctx);
vm.runInContext(src + "\nthis.solve = solve; this.dimsOf = dimsOf; this.starsOf = starsOf;", ctx);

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

// 별 (2026-12-02): 힌트(전구)를 본 판은 ★★까지
for (const lv of [LEVELS[0], LEVELS[99]]) {
  ok(ctx.starsOf(lv, lv.opt_moves, lv.opt_calls, false) === 3 && ctx.starsOf(lv, lv.opt_moves + 3, lv.opt_calls, false) === 2 && ctx.starsOf(lv, lv.opt_moves + 7, lv.opt_calls, false) === 1, "별 기준 그대로");
  ok(ctx.starsOf(lv, lv.opt_moves, lv.opt_calls, true) === 2 && ctx.starsOf(lv, lv.opt_moves + 7, lv.opt_calls, true) === 1, "힌트 본 판 ★★까지");
}
// 전구 정직성 (2026-12-02): 판 중간 아무 상태에서 전구가 가리키는 한 수는 남은 최적 풀이의 첫 수다
// = 게임과 같은 '지금 상태 → 레벨 모양'(전화한 P는 N, 나간 내 차는 출구 끝 자리)으로 풀이 함수를 부르고, 따로 짠 다익스트라와 남은 (전화, 이동)이 같고, 그 한 수를 두면 비용이 정확히 1 준다
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
function legal(lv) {   // 지금 레벨 모양에서 둘 수 있는 수 (전화 + 밀기)
  const w = lv.w || 6, h = lv.h || 6, g = Array.from({ length: h }, () => Array(w).fill(-1)), out = [];
  const gone = c => c[4] === "ME" && (c[3] === "H" ? c[1] + c[2] === w : c[0] + c[2] === h);
  (lv.walls || []).forEach(([r, c]) => { g[r][c] = -2; });
  lv.cars.forEach((c, i) => { if (!gone(c)) for (let j = 0; j < c[2]; j++) g[c[3] === "H" ? c[0] : c[0] + j][c[3] === "H" ? c[1] + j : c[1]] = i; });
  lv.cars.forEach((c, i) => {
    if (c[4] === "P") { out.push({ t: "call", i }); return; }
    if (gone(c)) return;
    const hz = c[3] === "H", lim = hz ? w : h, p0 = hz ? c[1] : c[0];
    for (const st of [-1, 1]) { if (c[5] && st !== c[5]) continue; for (let v = p0 + st; ; v += st) { const hd = st < 0 ? v : v + c[2] - 1; if (hd < 0 || hd >= lim || (hz ? g[c[0]][hd] : g[hd][c[1]]) !== -1) break; out.push({ t: "move", i, to: v }); } }
  });
  return out;
}
const play = (lv, a) => ({ ...lv, cars: lv.cars.map((c, i) => i !== a.i ? c : a.t === "call" ? [c[0], c[1], c[2], c[3], "N", c[5] || 0] : c[3] === "H" ? [c[0], a.to, c[2], c[3], c[4], c[5] || 0] : [a.to, c[1], c[2], c[3], c[4], c[5] || 0]) });
let hintCases = 0;
for (const n of [0, 15, 35, 55, 65, 75, 85, 95]) {
  for (let rep = 0; rep < 2; rep++) {
    let st = { w: LEVELS[n].w, h: LEVELS[n].h, exit: LEVELS[n].exit, walls: LEVELS[n].walls, cars: LEVELS[n].cars.map(c => c.slice()) };
    for (let k = 0; k < 6; k++) { const ls = legal(st).filter(a => a.t === "move" || rnd() < .3); if (ls.length) st = play(st, ls[Math.floor(rnd() * ls.length)]); }
    const sol = ctx.solve(-1, st), dj = dijkstra(st);
    if (!sol || !sol.length) { ok(!sol === !dj, `L${n + 1} 전구: 풀이 함수와 다익스트라가 '막힘'을 같게 봄`); hintCases++; continue; }
    const c1 = sol.filter(a => a.t === "call").length, m1 = sol.length - c1;
    ok(dj && dj[0] === c1 && dj[1] === m1, `L${n + 1} 전구: 남은 최적 ${c1}/${m1} = 다익스트라 ${dj}`);
    const after = dijkstra(play(st, sol[0])), cost = x => x ? x[0] * 1000 + x[1] : Infinity;
    ok(cost(after) === cost(dj) - (sol[0].t === "call" ? 1000 : 1), `L${n + 1} 전구 한 수 뒤 남은 비용이 정확히 1 줄어듦`);
    hintCases++;
  }
}
console.log(`전구 정직성 ${hintCases}개 상태 확인`);
console.log(`G001 단위 테스트 ${pass}/${pass + fail} · 레벨 ${LEVELS.length}개 · 챕터 평균 최소 이동 ${ch.map(v => v.toFixed(1)).join(" → ")} · ${Date.now() - t0}ms`);
process.exit(fail ? 1 : 0);
