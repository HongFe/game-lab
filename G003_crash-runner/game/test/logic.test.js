// G003 폭락 러너 — 로직 단위 테스트 (브라우저 없이)
//   node test/logic.test.js            빠른 검사: 생성 고정성 + 새 아이템 효과[I] + 골드 강화·저장[J] + 미션·레벨·저장 이전[N] (약 2분)
//   node test/logic.test.js --only=KL  자체 검사 칸 골라 돌리기 (A~O)  · --stg=5,6  E·F·H·K·M 을 그 단계만
//   node test/logic.test.js --full     ?selftest 와 같은 전체 검사 (수십 분)
// index.html 의 '// ── logic:start' ~ '// ── logic:end' 구간(규칙·물리·생성·봇·자체 검사, DOM 없음)만 떼어 돌린다
"use strict";
const fs = require("fs"), path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const a = html.indexOf("// ── logic:start"), b = html.indexOf("// ── logic:end");
if (a < 0 || b < 0) throw new Error("logic 구간 표시를 찾지 못함");
const names = ["newState", "blankState", "makeWorld", "step", "botDecide", "lev", "STAGES", "ENDLESS", "unlFor", "selftestRun", "applyRun", "ensureSave3", "levelOf", "runStats", "sectionsFor", "RUNNERS", "MIS", "THEMES", "PETS"];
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
    // 3.0 장세: 단계마다 깃발까지 장 수가 맞고, 장 순서는 시드마다 섞이며 4가지가 모두 나온다
    const th = new Set(); let okS = true; for (const c of api.STAGES) { const W = api.makeWorld(5, c); if (W.secs.slice(0, [2, 2, 3, 3, 4, 4][c.n - 1]).reduce((a, x) => a + x.i1 - x.i0 + 1, 0) < c.goal - 2) okS = false; W.secs.slice(0, 8).forEach(x => th.add(x.t)); }
    okS = okS && th.size === 4; total++; if (okS) pass++; out.push(`[장세] ${okS ? "OK" : "FAIL"}\t깃발까지 장 길이 합 = 깃발 · 장세 ${[...th].join(", ")}`);
  }
  const stgArg = (arg.find(x => x.startsWith("--stg=")) || "").slice(6), stg = stgArg ? stgArg.split(",").map(Number) : undefined;
  const r = api.selftestRun(full ? undefined : only || "IJN", stg);
  out.push(...r.out); pass += r.pass; total += r.total;
  console.log(out.join("\n")); console.log(`\n결과 ${pass}/${total} (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  process.exit(pass === total ? 0 : 1);
}
