// G014 로직 단위 테스트 — 브라우저 없이 node 로 [A] 물리 · [B] 경로 봇 · [E] 꼼수 봇 · [G] 규칙 · [H] 영수증
// 사용: node G014_mart-cart/tools/test_logic.mjs [판수=100]   (game/index.html 안의 g-logic 블록을 그대로 꺼내 돌린다)
import { readFileSync } from "node:fs";
import vm from "node:vm";
const html = readFileSync(new URL("../game/index.html", import.meta.url), "utf8");
const m = html.match(/<script id="g-logic">([\s\S]*?)<\/script>/);
if (!m) { console.error("g-logic 블록 없음"); process.exit(2); }
const ctx = { console, Math, JSON, Date };
vm.createContext(ctx); vm.runInContext(m[1] + "\nthis.MART = MART; this.C = MART_CHECKS;", ctx);
const { MART: M, C } = ctx;
const N = +process.argv[2] || 100;
let pass = 0, fail = 0;
const out = (ok, id, msg) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}\t[${id}] ${msg}`); };
const t0 = Date.now();
for (const x of C.A()) out(x.ok, x.id, x.msg);
for (let lv = 1; lv <= 8; lv++) for (const x of C.B(lv)) out(x.ok, x.id, x.msg);
for (const x of C.G()) out(x.ok, x.id, x.msg);
for (const x of C.H()) out(x.ok, x.id, x.msg);
const kinds = ["idle", "line", "random", "wall", "rush", "skip", "chaos", "boost"];
for (const k of kinds) {
  const r = []; for (let lv = k === "boost" ? 5 : 1; lv <= 8; lv++) r.push(C.E(k, lv, N));
  const s3 = r.reduce((a, x) => a + x.s3, 0), wins = r.map(x => x.win), w8 = r[r.length - 1].win / N;
  let ok = s3 === 0;
  if (k === "skip" || k === "idle" || k === "line") ok = ok && wins.every(w => w === 0);
  if (k === "random") ok = ok && r.every(x => x.win / N <= 0.02);
  if (k === "wall") ok = ok && r.slice(2).every(x => x.win / N <= 0.02);
  if (k === "rush") ok = ok && r.slice(5).every(x => x.win / N <= 0.2);
  if (k === "wall") ok = ok && true;
  if (k === "boost") ok = ok && Math.max(...r.map(x => x.boosts)) <= M.P.BOOST_MAX;
  if (!["rush", "chaos", "boost"].includes(k)) ok = ok && w8 <= 0.02;
  out(ok, "E", `${k} ×${N}판×8단계 ★★★ ${s3} · 통과 ${wins.join("·")}${k === "boost" ? " · 부스트 최대 " + Math.max(...r.map(x => x.boosts)) : ""}${k === "chaos" ? " · 💥 " + r.map(x => x.medal).join("·") : ""}`);
}
console.log(`\n${pass}/${pass + fail} (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
process.exit(fail ? 1 : 0);
