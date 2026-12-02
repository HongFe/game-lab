// G029 규칙 단위 테스트 — 브라우저 없이: node logic.test.js
// index.html 의 CORE 구역(// ==CORE START== ~ // ==CORE END==)만 떼어 돌린다.
var fs = require("fs"), path = require("path");
var html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
var a = html.indexOf("// ==CORE START=="), b = html.indexOf("// ==CORE END==");
if (a < 0 || b < 0) { process.stdout.write("CORE 구역 없음\n"); process.exit(1); }
var C = new Function(html.slice(a, b) + "\nreturn { selfChecks: selfChecks, newRun: newRun, step: step, mult: mult, diam: diam, fmtVal: fmtVal, titleOf: titleOf, playRun: playRun };")();
var rows = [], pass = 0;
function check(name, fn) { var r; try { r = fn(); } catch (e) { r = [false, "오류: " + e.message]; } if (r[0]) pass++; rows.push((r[0] ? "PASS " : "FAIL ") + name + " — " + r[1]); }
check("[U] 배수 1+9s²", function () { return [Math.abs(C.mult(0.5) - 3.25) < 1e-9 && Math.abs(C.mult(1) - 10) < 1e-9, C.mult(0.5) + " · " + C.mult(1)]; });
check("[U] 가치 표기(억P·조P)", function () { var x = C.fmtVal(1234), y = C.fmtVal(32500); return [/1,234억P/.test(x) && /조P/.test(y), x + " · " + y]; });
check("[U] 같은 seed 같은 결과", function () { var p = C.playRun(9, "human"), q = C.playRun(9, "human"); return [p.end === q.end && p.value === q.value && p.t === q.t, p.end + " " + Math.round(p.value)]; });
C.selfChecks().forEach(function (c) { check("[" + c.id + "] " + c.name, c.run); });
process.stdout.write(rows.join("\n") + "\nNODE " + pass + "/" + rows.length + "\n");
process.exit(pass === rows.length ? 0 : 1);
