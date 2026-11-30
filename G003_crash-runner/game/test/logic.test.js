// G003 폭락 러너 — 로직 단위 테스트 (브라우저 없이)
//   node test/logic.test.js            빠른 검사: 생성 고정성 + 새 아이템 효과[I] + 골드 강화·저장[J] (약 30초)
//   node test/logic.test.js --only=KL  자체 검사 칸 골라 돌리기 (A~L)
//   node test/logic.test.js --full     ?selftest 와 같은 전체 검사 (수십 분)
// index.html 의 '// ── logic:start' ~ '// ── logic:end' 구간(규칙·물리·생성·봇·자체 검사, DOM 없음)만 떼어 돌린다
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const a = html.indexOf("// ── logic:start"), b = html.indexOf("// ── logic:end");
if (a < 0 || b < 0) throw new Error("logic 구간 표시를 찾지 못함");
const names = ["newState", "blankState", "makeWorld", "step", "botDecide", "lev", "STAGES", "ENDLESS", "unlFor", "selftestRun"];
const api = new Function(html.slice(a, b) + "\nreturn {" + names.join(",") + "};")();
module.exports = api;

if (require.main === module) {
  const arg = process.argv.slice(2), full = arg.includes("--full"), only = (arg.find(x => x.startsWith("--only=")) || "").slice(7);
  const t0 = Date.now(); let pass = 0, total = 0; const out = [];
  if (!full && !only) { // 생성 고정성: 같은 시드 = 같은 지형·아이템 (봇 검사와 실제 플레이가 같은 세상을 본다)
    let same = true; for (const c of [...api.STAGES, api.ENDLESS]) { const w1 = api.makeWorld(7, c, api.unlFor(6)), w2 = api.makeWorld(7, c, api.unlFor(6)); w1.ensure(600 * 28); w2.ensure(600 * 28);
      if (JSON.stringify([w1.C, w1.items.map(o => [o.t, o.x, o.y, o.p]), w1.zones, w1.P]) !== JSON.stringify([w2.C, w2.items.map(o => [o.t, o.x, o.y, o.p]), w2.zones, w2.P])) same = false; }
    total++; if (same) pass++; out.push(`[생성] ${same ? "OK" : "FAIL"}\t같은 시드 → 같은 지형·아이템·구간 (단계 1~6 + 무한)`);
    const zs = new Set(); for (const c of [...api.STAGES, api.ENDLESS]) { const w = api.makeWorld(3, c); w.ensure(700 * 28); w.zones.forEach(z => zs.add(z.t)); }
    const okZ = ["rush", "fork", "vi", "shk"].every(k => zs.has(k)); total++; if (okZ) pass++; out.push(`[구간] ${okZ ? "OK" : "FAIL"}\t나오는 구간: ${[...zs].join(", ")}`);
  }
  const r = api.selftestRun(full ? undefined : only || "IJ");
  out.push(...r.out); pass += r.pass; total += r.total;
  console.log(out.join("\n")); console.log(`\n결과 ${pass}/${total} (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  process.exit(pass === total ? 0 : 1);
}
