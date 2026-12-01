// G040 잿불 원정대 — 로직 단위 테스트 (브라우저 없이)
//   node game/test/logic.test.js                 전부: 규칙[A] · 마법[B] · 보스[C] · v2 고전식[M] · 꼼수[E] · 난이도 곡선[D](시드 20)
//   node game/test/logic.test.js --only=AB       칸 골라 돌리기
//   node game/test/logic.test.js --only=D --seeds=200 --curve   brief 기준 봇 곡선(영웅 3 × 봇 3 × 시드 200) + 목표 표 대조
// game/index.html 의 '// ── logic:start' ~ '// ── logic:end' 구간(규칙·전투·보스·봇, DOM 없음)만 떼어 돌린다
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const a = html.indexOf("// ── logic:start"), b = html.indexOf("// ── logic:end");
if (a < 0 || b < 0) throw new Error("logic 구간 표시를 찾지 못함");
const names = ["newRun", "stepRun", "botInput", "botMem", "simSeg", "simRun", "curveRun", "selftestRun", "campPick", "curveReport", "shopList", "shopBuy", "carryOf", "routeChoices", "CHARGES", "HEROES", "SPELLS", "ENEMY", "STAGES", "CURVE", "DT"];
const api = new Function(html.slice(a, b) + "\nreturn {" + names.join(",") + "};")();
module.exports = api;

if (require.main === module) {
  const arg = k => (process.argv.slice(2).find(x => x.startsWith(`--${k}=`)) || "").split("=")[1];
  const only = arg("only") || undefined, seeds = +(arg("seeds") || 20);
  const t0 = Date.now(), r = api.selftestRun(only, seeds);
  console.log(r.out.join("\n"));
  if (process.argv.includes("--curve") && api.selftestRun.curve) console.log("\n" + api.curveReport(api.selftestRun.curve).join("\n"));
  console.log(`\n결과 ${r.pass}/${r.total} (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
  process.exit(r.pass === r.total ? 0 : 1);
}
