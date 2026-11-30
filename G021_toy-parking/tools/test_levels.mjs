#!/usr/bin/env node
// G021 레벨 로직 단위 테스트 (브라우저 없이): node tools/test_levels.mjs
// game/index.html 에서 LEVELS·TABLE 과 게임의 규칙 함수(mkModel … analyze, starsFor)를 그대로 꺼내 돌리고,
// 따로 짠 단순 BFS(문자열 열쇠)와 최소 수가 같은지, 못 푸는 상태가 없는지, 곡선이 완만한지 본다
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(HERE, "game", "index.html"), "utf8");
const LEVELS = JSON.parse(html.match(/\/\*LEVELS_START\*\/(.*?)\/\*LEVELS_END\*\//s)[1]);
const a = html.indexOf("function mkModel(lv) {"), b = html.indexOf("function distOf(");
const TABLE = vm.runInNewContext("(" + html.match(/const TABLE = (\[[\s\S]*?\]\]);/)[1] + ")");
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(a, b) + "\n" + html.match(/function starsFor\([^\n]*\n/)[0] + "\nthis.api = { mkModel, solveFrom, analyze, movesOf, isGoal, starsFor };", ctx);
const { mkModel, solveFrom, analyze, starsFor } = ctx.api;

function plainBfs(lv) {   // 게임 코드와 따로: 칸 배열을 직접 그려 가며 BFS
  const n = lv.n, cars = lv.cars, cone = new Set(lv.cones.map(([r, c]) => r * n + c));
  const start = cars.map(([r, c, ln, d]) => d === "H" ? c : r);
  const goal = p => cars.every((x, i) => x[4] !== "C" || p[i] === x[6]);
  if (goal(start)) return 0;
  const seen = new Set([start.join()]); let fr = [start], d = 0, found = false;
  while (fr.length) {
    d++; const nf = [];
    for (const p of fr) {
      const occ = new Set(cone);
      cars.forEach(([r, c, ln, dd], i) => { for (let j = 0; j < ln; j++) occ.add(dd === "H" ? r * n + p[i] + j : (p[i] + j) * n + c); });
      cars.forEach(([r, c, ln, dd], i) => {
        if (found) return;
        const at = v => dd === "H" ? r * n + v : v * n + c;
        for (let j = 0; j < ln; j++) occ.delete(at(p[i] + j));
        for (const st of [-1, 1]) for (let v = p[i] + st; v >= 0 && v + ln <= n; v += st) {
          if (occ.has(at(st < 0 ? v : v + ln - 1))) break;
          const q = p.slice(); q[i] = v; const k = q.join();
          if (seen.has(k)) continue; seen.add(k);
          if (goal(q)) { found = true; return; }
          nf.push(q);
        }
        for (let j = 0; j < ln; j++) occ.add(at(p[i] + j));
      });
      if (found) return d;
    }
    fr = nf;
  }
  return null;
}

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log("FAIL", msg); } };
const t0 = Date.now();
LEVELS.forEach((lv, k) => {
  const m = mkModel(lv), acts = solveFrom(m, m.start), an = analyze(m), tb = TABLE[k];
  ok(acts && acts.length === lv.opt_moves, `L${k + 1} 게임 풀이 ${acts && acts.length} ≠ ${lv.opt_moves}`);
  ok(plainBfs(lv) === lv.opt_moves, `L${k + 1} 따로 짠 BFS`);
  ok(an.unreached === 0, `L${k + 1} 못 푸는 상태 ${an.unreached}`);
  ok(lv.n === tb[0] && m.colorIdx.length === tb[1] && m.kind.filter(x => x === "G").length === tb[2] && lv.cones.length === tb[3] && Math.abs(lv.opt_moves - tb[4]) <= 1, `L${k + 1} 표와 다름`);
  ok(starsFor(lv.opt_moves, lv.opt_moves) === 3 && starsFor(lv.opt_moves + 2, lv.opt_moves) === 2, `L${k + 1} 별`);
});
const opt = LEVELS.map(l => l.opt_moves), jumps = opt.slice(30).map((v, k) => v - opt[29 + k]);
ok(Math.max(...jumps) <= 2 && Math.max(...opt.slice(30)) <= 25, "31~60 완만");
ok(LEVELS.length === 60, "레벨 60개");
const blocks = [0, 1, 2, 3, 4, 5].map(b => opt.slice(b * 10, b * 10 + 10).reduce((x, y) => x + y, 0) / 10);
console.log(`G021 단위 테스트 ${pass}/${pass + fail} · 레벨 ${LEVELS.length}개 · 10판 평균 최소 수 ${blocks.map(v => v.toFixed(1)).join(" → ")} · ${Date.now() - t0}ms`);
process.exit(fail ? 1 : 0);
