// G038 파이트쉽 — 로직 단위 테스트 (브라우저 없이)
//   node test/logic.test.js            전부: 규칙[A] · 상점[S] · 전설 배·맵(v0.6)[V] · 새 무기 12종(v0.7)[W] · 목록 순회 무기·모듈·배(v0.8)[G] · 새 모듈 6종(v0.8)[M] · 조합 리그[L] · 꼼수[C] · 온라인 규약(가짜 통신망)[N] · 결과 기록(가짜 DB)[R]  (약 2분 15초)
//   node test/logic.test.js --only=W   칸 골라 돌리기(예: 새 무기만)
// index.html 의 '// ── logic:start' ~ '// ── logic:end' 구간(규칙·전투·봇·리그·통신 규약, DOM 없음)만 떼어 돌린다
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const a = html.indexOf("// ── logic:start"), b = html.indexOf("// ── logic:end");
if (a < 0 || b < 0) throw new Error("logic 구간 표시를 찾지 못함");
const names = ["newMatch", "step", "botInput", "simMatch", "league", "mixedLeague", "planMatch", "partyHint", "makeOnline", "memHub", "encodeSnap", "applySnap", "rankArgs", "RANK", "SHIPS", "WEAPONS", "MULT", "COMBOS", "selftestRun"];
const api = new Function(html.slice(a, b) + "\nreturn {" + names.join(",") + "};")();
module.exports = api;

if (require.main === module) {
  const only = (process.argv.slice(2).find(x => x.startsWith("--only=")) || "").slice(7) || undefined;
  const t0 = Date.now(), r = api.selftestRun(only);
  console.log(r.out.join("\n"));
  console.log(`\n결과 ${r.pass}/${r.total} (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
  process.exit(r.pass === r.total ? 0 : 1);
}
