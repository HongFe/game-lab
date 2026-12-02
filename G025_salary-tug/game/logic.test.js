// G025 연봉 줄다리기 — 규칙·봇·저장 로직 단위 테스트 (브라우저 없이)
// 실행: node G025_salary-tug/game/logic.test.js
// index.html 안의 규칙 구역(==CORE START== ~ ==CORE END==, DOM 없음)만 잘라 실행한다. 화면 검사는 index.html?selftest 몫
"use strict";
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const a = src.indexOf("// ==CORE START=="), b = src.indexOf("// ==CORE END==");
if (a < 0 || b < 0) throw new Error("규칙 구역 표시를 찾지 못함");
const E = new Function(src.slice(a, b) + "\nreturn { STAGES, ENDLESS, RANKS, NST, EN, CARD_ORDER, CARD_AT, ownedCards, deal, useCard, freshRun, newState, step, finish, hitDmg, migrateSave, totOf, playRun, selfChecks, DT, YEL, CUT_LOSS, CUT_K, BLUFF_GAIN, BLUFF_LOSS, ENV_WIN, EXTEND_S, EXTEND_ROPE, LAST_ADD, LAST_ROPE };")();

let pass = 0, fail = 0;
const ck = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? "PASS " : "FAIL ") + name + (info ? " — " + info : "")); };
const idle = { press: false, stamp: false, card: -1 }, hold = { press: true, stamp: false, card: -1 };
// 예고를 손으로 세워 결과 순간까지 돌린다
function act(stageN, k, inp, setup) {
  const st = E.newState(1, E.STAGES[stageN - 1], {}); st.nextR = 1e9; st.evs = []; if (setup) setup(st);
  st.react = { k, t0: st.t, w: .5, phase: "warn", bluff: k === "bluff" }; if (k === "bluff") st.react.k = "cough";
  for (let i = 0; i < 60 && st.react && st.react.phase === "warn"; i++) E.step(st, inp(st));
  return st;
}

// 1. 사다리: 10단계 + 무한, 단계마다 새 규칙 하나
ck("단계 10개 + 무한 협상 11번", E.STAGES.length === 10 && E.NST === 10 && E.EN === 11 && E.ENDLESS.n === 11);
ck("1~9단계 새 규칙이 모두 다름", new Set(E.STAGES.slice(0, 9).map(c => c.nw)).size === 9, E.STAGES.map(c => c.nw).join(","));
ck("직급 10개 · 상대마다 그림 번호", E.RANKS.length === 10 && E.STAGES.every((c, i) => c.rank === i && c.opp === i));

// 2. 후려치기: 노랑 이상으로 당기고 있으면 막고 +, 놓으면 깎임
{ const keep = act(3, "cut", () => hold, st => { st.ten = 60; st.raise = 20; });
  const drop = act(3, "cut", () => idle, st => { st.ten = 0; st.raise = 20; });
  ck("후려치기 버티면 막음(+1~2%)", keep.react.res === "block" && keep.raise >= 21, keep.raise.toFixed(2));
  ck("후려치기 놓으면 −max(4, 15%)", drop.react.res === "cut" && Math.abs(drop.raise - (20 - Math.max(E.CUT_LOSS, 20 * E.CUT_K))) < .3, drop.raise.toFixed(2)); }

// 3. 허세 헛기침: 피해 없음, 버티면 +2, 놓으면 −3
{ const keep = act(9, "bluff", () => hold, st => { st.ten = 60; st.raise = 20; }), drop = act(9, "bluff", () => idle, st => { st.raise = 20; });
  ck("허세 버티면 간파 +2%, 줄 그대로", keep.react.res === "read" && keep.raise > 21.5 && keep.log.every(l => l.d === 0), keep.raise.toFixed(2));
  ck("허세 놓으면 −3%", drop.react.res === "pushed" && Math.abs(drop.raise - 17) < .3, drop.raise.toFixed(2)); }

// 4. 진짜 버럭: 화면 예상 피해(hitDmg)와 실제 피해가 같다
{ const st = E.newState(1, E.STAGES[6], {}); st.nextR = 1e9; st.evs = []; st.ten = 70; st.react = { k: "cough", t0: 0, w: DTn(1), phase: "warn" };
  function DTn(n) { return E.DT * n; }
  const pred = E.hitDmg(st, "cough", false), r0 = st.rope; E.step(st, { press: true, stamp: false, card: -1 });
  ck("예상 피해 = 실제 피해", st.react.res === "counter" || Math.abs((r0 - st.rope) - pred) < 1, `${pred.toFixed(1)} vs ${(r0 - st.rope).toFixed(1)}`); }

// 5. 봉투: 창 안 도장 = 그 금액, 창 밖 도장 = 지금 인상률
{ const c = E.STAGES[5]; const st = E.newState(2, c, {}); st.nextR = 1e9; st.evs = [{ k: "env", at: .2, u: .5, warned: true, done: false, dir: 1 }]; st.raise = 10;
  for (let i = 0; i < 40; i++) E.step(st, idle);
  const v = st.envV; E.step(st, { press: false, stamp: true, card: -1 });
  ck("봉투 금액 ≥ 지금 + 3%", v >= 13 - .01, "봉투 " + v);
  ck("봉투 창 안 도장 → 봉투 금액", st.result && Math.abs(st.result.raise - v) < 1e-9 && st.result.env === true); }

// 6. 안건 3개: 도장 세 번, 줄 이어짐, 곱해진 합
{ const c = E.STAGES[7], st = E.newState(3, c, {}); st.nextR = 1e9; st.evs = [];
  const stampAt = (r) => { st.raise = r; for (let i = 0; i < 40; i++) E.step(st, idle); st.raise = r; E.step(st, { press: false, stamp: true, card: -1 }); };
  stampAt(10); const after1 = { item: st.item, rope: st.rope }; stampAt(10); stampAt(10);
  const want = (1.1 * 1.1 * 1.1 - 1) * 100;
  ck("안건 도장 → 다음 안건", after1.item === 1 && st.itemR.length === 3);
  ck("세 인상이 곱해짐(10·10·10 → 33.1%)", st.result && Math.abs(st.result.raise - want) < .05, st.result && st.result.raise.toFixed(2)); }

// 7. 카드 해금: 깬 단계 수에 따라
ck("카드 해금 0→1장, 4→4장, 8→6장", E.ownedCards(0).length === 1 && E.ownedCards(4).length === 4 && E.ownedCards(8).length === 6);

// 8. 옛 저장 이어 받기
{ const m = E.migrateSave({ cleared: 5, stars: { s1: 3, s5: 2 }, best: { s5: 35 }, endlessBest: 0, tut: { press: 1 } });
  ck("옛 부장(5) → 새 부장(7)", m.cleared === 7 && m.stars.s7 === 2 && m.best.s7 === 35 && m.tut.press === 1 && m.v === 2);
  ck("새 저장은 그대로", JSON.stringify(E.migrateSave(m)) === JSON.stringify(m)); }

// 9. 판 하나에 결과 하나 (전 단계·봇 3종)
{ let bad = 0; for (const c of E.STAGES) for (let s = 1; s <= 6; s++) for (const kind of ["human", "idle", "press"]) { const { st } = E.playRun(s, c, { kind }); if (st.results !== 1 || !st.result) bad++; }
  ck("모든 판이 결과 하나로 끝남", bad === 0, "어긋난 판 " + bad); }

// 11. 1단계는 배우는 판 (2026-12-02): 빨강 끝까지 당겨도 추가 소모 없음, 초록에서 누르면 조금 오름, 버럭 피해 ×0.65
{ const c1 = E.STAGES[0], c2 = E.STAGES[1];
  const red = c => { const st = E.newState(1, c, {}); st.nextR = 1e9; st.ten = 100; const r0 = st.rope; for (let i = 0; i < 60; i++) E.step(st, hold); return r0 - st.rope; };
  ck("1단계 빨강 1초 줄 소모 6 (2단계는 18)", Math.abs(red(c1) - 6) < .3 && Math.abs(red(c2) - 18) < .5, red(c1).toFixed(1) + " / " + red(c2).toFixed(1));
  const st = E.newState(1, c1, {}); st.nextR = 1e9; for (let i = 0; i < 60; i++) E.step(st, hold);
  ck("1단계 초록에서 누르면 +0.25%/초", st.raise > .15 && st.raise < .3, st.raise.toFixed(2));
  const f = E.freshRun(1, c1, "follow");
  ck("처음 하는 사람 흉내(예고 보고 떼기) 1단계 30초 안 통과", f.result.type === "clear" && f.result.t < 30, f.result.type + " " + f.result.t.toFixed(1) + "초"); }

// 12. 카드: 커피는 늘 제시, 연장 +20초·줄 +15, 마지노선 +7%·줄 −15
{ let all = true; for (let s = 1; s <= 50; s++) for (const c of E.STAGES) for (const cl of [0, 3, 6, 10]) if (!E.deal(s, c, cl).offer.includes("coffee")) all = false;
  ck("판 전 제시에 커피가 늘 있음", all);
  ck("카드 전부 모으면 두 장 고르는 직급의 제시가 4장", E.deal(1, E.STAGES[6], 10).offer.length === 4 && E.deal(1, E.STAGES[6], 6).offer.length === 3);
  const st = E.newState(1, E.STAGES[6], { hand: ["extend", "last"] }); st.rope = 50; const l0 = st.left; E.useCard(st, 0);
  ck("회의 연장 +20초 · 줄 +15", st.left === l0 + 20 && st.rope === 65);
  st.raise = 10; E.useCard(st, 1); ck("마지노선 +7% · 줄 −15", Math.abs(st.raise - 17) < 1e-9 && st.rope === 50); }

// 10. 자체 검사 전체 (브라우저 ?selftest 와 같은 함수)
{ const t = Date.now(), r = E.selfChecks(); r.out.filter(l => l.startsWith("FAIL")).forEach(l => console.log("   " + l));
  ck(`selfChecks ${r.pass}/${r.total}`, r.pass === r.total, (Date.now() - t) + "ms"); }

console.log(`\n${pass}/${pass + fail} 통과`);
process.exit(fail ? 1 : 0);
