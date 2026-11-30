// G037 복덕방 마을 온라인 — 규칙·경제·동네 온라인 로직 단위 테스트 (브라우저 없이)
// 실행: node G037_realty-town-online/game/logic.test.js
// index.html 안의 엔진 구역(G032 경제 엔진 + 동네 온라인 엔진, DOM 없음)만 잘라 실행한다. 화면 검사는 index.html?selftest 몫
"use strict";
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const a = src.indexOf('"use strict";\n/* ===================== 엔진'), b = src.indexOf("/* ===================== 그림");
if (a < 0 || b < 0) throw new Error("엔진 구역 표시를 찾지 못함");
const E = new Function(src.slice(a, b) + "\nreturn { townChecks, runBot, newGame, endTurn, chatCheck, houseCode, houseDecode, jobOffers, ALBA, NET_CFG, makeNet, parseId, weekKey };")();

let pass = 0, fail = 0;
const ck = (id, name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? "PASS " : "FAIL ") + id + " " + name + (info ? " — " + info : "")); };
E.townChecks(ck);
// 노드 전용: Net 기본값은 local(외부 요청 없음) · ID 해석
ck("N", "Net 기본 local · 외부 요청 없음", E.NET_CFG.mode === "local" && E.makeNet(E.NET_CFG).mode === "local", E.NET_CFG.mode);
ck("N", "동네 ID 해석", !!E.parseId("d-dy24k") && E.parseId("D-DY24K-2").house === 2 && !E.parseId("D-0O1IL") && !E.parseId("hello"), "D-XXXXX(-n)");
ck("N", "주간 키", E.weekKey(Date.UTC(2026, 10, 30, 12)) === "2026-W49", E.weekKey(Date.UTC(2026, 10, 30, 12)));
console.log("\n" + pass + "/" + (pass + fail) + (fail ? " FAIL" : " OK"));
process.exitCode = fail ? 1 : 0;
