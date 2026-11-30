// G032 복덕방 마을 — 규칙·경제·선거 로직 단위 테스트 (브라우저 없이)
// 실행: node G032_realty-village/game/logic.test.js
// index.html 안의 엔진 구역(DOM 없음)만 잘라 실행한다. 화면 검사는 index.html?selftest 몫
"use strict";
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const a = src.indexOf('"use strict";\n/* ===================== 엔진'), b = src.indexOf("/* ===================== 그림");
if (a < 0 || b < 0) throw new Error("엔진 구역 표시를 찾지 못함");
const E = new Function(src.slice(a, b) + "\nreturn { runBot, newGame, endTurn, botTurn, castVote, tallyElection, setPolicy, polOf, stepPolicyIndex, ltv, dsrCap, ptaxOf, renewP, tenantOffers, mkListing, newHome, LOT, R, nw, sheetOf, myRank, rebuildRivals, buildMarket, STRAT_IDS, ELEC_T, CAMPS, chapCard, CHAP_T, CHAPTERS, BROKER, STORY_T, RATE_T, storyAt, pickStory, useProp, propPlan, PROP_BLOCK, PROP_IDS, PROPS, ctaxOf, loanRate, nightPay, offerP, offer, inspect, MK, hash, COFFEE_P, LOTS, TYPES };")();

let pass = 0, fail = 0;
const ck = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? "PASS " : "FAIL ") + name + (info ? " — " + info : "")); };
const pctS = x => Math.round(x * 100) + "%";

// 1. 이번 분기 내 돈: 수입+이자+세금+비용+시세(+급매 손실) = 순자산 변화, 현금+자산−부채−보증금 = 순자산
{
  let turns = 0, bad = [];
  for (const sid of [...E.STRAT_IDS, "saver"]) for (let i = 0; i < 20; i++) { const r = E.runBot(500 + i, sid); turns += r.checksK; bad.push(...r.failK); if (r.err) bad.push(r.err.split("\n")[0]); }
  ck("돈 흐름 칸 합 = 순자산 변화", bad.length === 0, turns + "턴" + (bad.length ? " · " + bad.slice(0, 3).join(", ") : ""));
}

// 2. 선거 결과가 시장 규칙을 바꾼다
{
  const g = E.newGame(3, { noTut: true }); g.t = 6;
  const L = E.mkListing(g, { l: E.LOT.o3, u: 1 }, "g", E.R(7)), h = E.newHome(g, L); h.buyP = L.v; h.loan = 5000; g.homes.push(h); g.everOwned = true;
  h.lease = { k: "w", dep: 1000, rent: 100, start: 1, end: 9, ren: 0, sat: 3, who: "x" };
  const snap = () => ({ ltv: E.ltv(g, "old"), dsr: E.dsrCap(g), pt: E.ptaxOf(g), rp: E.renewP(g, h), rent: E.tenantOffers(g, h)[1].rent });
  const base = snap(); E.setPolicy(g, "cons", 5); const c = snap(); E.setPolicy(g, "prog", 5); const p = snap();
  ck("보수: 대출 한도 +10%p", Math.abs(c.ltv - base.ltv - .1) < 1e-9, pctS(base.ltv) + "→" + pctS(c.ltv));
  ck("보수: 보유세 −40%", Math.abs(c.pt - base.pt * .6) <= 1, base.pt + "→" + c.pt + "만");
  ck("진보: 대출 한도 −10%p · DSR 한도↓", Math.abs(p.ltv - base.ltv + .1) < 1e-9 && p.dsr < base.dsr, pctS(p.ltv));
  ck("진보: 보유세 +60% · 새 월세 상한 · 재계약↑", Math.abs(p.pt - base.pt * 1.6) <= 1 && p.rent < base.rent && p.rp > base.rp, p.pt + "만 · 월세 " + base.rent + "→" + p.rent + " · 재계약 " + pctS(base.rp) + "→" + pctS(p.rp));
  const g2 = E.newGame(3, { noTut: true }); g2.t = 6; E.setPolicy(g2, "cons", 5); const x = g2.pix.redev; E.stepPolicyIndex(g2);
  ck("보수: 재개발 구역 시세 보정↑", g2.pix.redev > x, ((g2.pix.redev / x - 1) * 100).toFixed(1) + "%/분기");
  // 같은 입력이면 같은 결과(나중에 공유 DB로 바꿀 함수의 계약)
  const o = { seed: 9, k: 1, lean: .5, votes: ["cons", "prog", "prog"], me: "cons" };
  ck("집계 함수 결정적", JSON.stringify(E.tallyElection(o)) === JSON.stringify(E.tallyElection(o)));
  let dec = 0, n = 0; for (let s = 0; s < 3000; s++) { const q = { seed: s, k: s % 3, lean: .4 + (s % 21) / 100, votes: ["cons", "cons", "prog"] }; n++; if (E.tallyElection(Object.assign({}, q, { me: "cons" })).winner !== E.tallyElection(Object.assign({}, q, { me: "prog" })).winner) dec++; }
  ck("내 한 표가 가르는 경우 5~40%", dec / n >= .05 && dec / n <= .4, pctS(dec / n));
}

// 3. 꼼수 없음 · 균형: 어떤 전략·어떤 표로도 이웃 중 1등이 70% 넘지 않는다, 선거는 한쪽으로 쏠리지 않는다
{
  const rows = [], el = [];
  for (const [sid, vote] of [["safe"], ["lev"], ["rent"], ["redev"], ["saver"], ["lev", "cons"], ["lev", "prog"], ["rent", "cons"]]) {
    let r1 = 0; for (let i = 0; i < 30; i++) { const r = E.runBot(1000 + i, sid, { vote }); if (r.rank === 1) r1++; el.push(...r.elec); }
    rows.push([sid + (vote ? "·" + vote : ""), r1 / 30]);
  }
  ck("어떤 전략도 1등 70% 미만", Math.max(...rows.map(x => x[1])) < .7, rows.map(([n, v]) => n + " " + pctS(v)).join(" · "));
  const cw = el.filter(e => e.camp === "cons").length / el.length;
  ck("보수 당선 35~65%", cw >= .35 && cw <= .65, pctS(cw) + " (" + el.length + "번)");
}

// 4. 저장 → 불러오기: 이웃은 시드 + 선거 기록만으로 똑같이 다시 만들어진다
{
  let ok = 0, n = 0;
  for (let i = 0; i < 20; i++) { const r = E.runBot(3000 + i, "rent"); const c = JSON.parse(JSON.stringify(Object.assign({}, r.G, { rv: undefined, mk: undefined }))); c.mk = E.buildMarket(c.seed); E.rebuildRivals(c); n++; if (c.rv.every((R2, j) => E.nw(R2.G) === E.nw(r.G.rv[j].G))) ok++; }
  ck("이웃 재현", ok === n, ok + "/" + n);
}

// 5. 현실 난이도: 영끌은 실제로 망할 수 있다
{
  let bust = 0; const N = 60; for (let i = 0; i < N; i++) { const r = E.runBot(4000 + i, "safe"); if (r.G.rv[0].G.failed) bust++; }
  ck("영끌 이웃 파산 10~40%", bust / N >= .1 && bust / N <= .4, pctS(bust / N));
  let lf = 0; const M = 100; for (let i = 0; i < M; i++) if (E.runBot(1000 + i, "lev").failed) lf++;
  ck("영끌(레버리지) 플레이 파산 15~35% (100판)", lf / M >= .15 && lf / M <= .35, pctS(lf / M));
}

// 6. 스토리 진행(1.2): 장 카드는 1·5·9·13·17·21턴에만, 중개사 모습 0→1→2, 상황과 어긋나면 대사만 바뀜
{
  const turns = [], lv = []; for (let t = 1; t <= 24; t++) { const c = E.chapCard({ t, homes: [], strikes: 0 }); if (c) { turns.push(t); lv.push(E.BROKER.indexOf(c.broker)); } }
  ck("장 카드 턴 · 중개사 진화", JSON.stringify(turns) === JSON.stringify(E.CHAP_T) && JSON.stringify(lv) === "[0,0,1,1,2,2]", turns.join(",") + " · " + lv.join(""));
  const homeless = E.chapCard({ t: 13, homes: [], strikes: 0 });
  ck("무주택 13턴: '갭투자' 대신 상황 대사", homeless.line !== E.CHAPTERS[3].line, homeless.line);
  const clash = E.STORY_T.filter(t => E.ELEC_T.includes(t) || E.RATE_T.includes(t) || E.CHAP_T.includes(t));
  let propClash = 0; for (let s = 0; s < 200; s++) for (const t of Object.keys(E.propPlan(s))) if (E.PROP_BLOCK.has(+t)) propClash++;
  ck("사연·소품 턴이 선거·금리 발표·장 시작과 안 겹침", !clash.length && !propClash, "사연 " + E.STORY_T.join(",") + " · 소품 겹침 " + propClash);
}
// 7. 사연·소품 돈은 그 분기 정산 줄로 들어가고, 칸 합 = 순자산 변화가 그대로 맞는다
{
  let bad = [], storyN = 0, nightN = 0;
  for (const sid of ["rent", "lev", "safe"]) for (const pick of [null, "a", "b"]) for (let i = 0; i < 8; i++) {
    const r = E.runBot(600 + i, sid, { story: pick }); bad.push(...r.failK, ...r.failF); if (r.err) bad.push(r.err.split("\n")[0]);
    for (const x of r.story) { if (x.booked !== x.a) bad.push("story t" + x.t); if (x.a) storyN++; }
    for (const x of r.props) { if (x.night !== x.night0) bad.push("night t" + x.t); if (x.night) nightN++; }
  }
  ck("사연·야근 돈 = 정산 줄 · 칸 합 = 순자산 변화", bad.length === 0, "사연 " + storyN + "건 · 야근 " + nightN + "건" + (bad.length ? " · " + bad.slice(0, 3).join(", ") : ""));
  const g = E.newGame(21, { noTut: true }); g.t = 18; g.everOwned = true; for (const id of ["s2", "s3", "c3"]) { const L = E.mkListing(g, { l: E.LOT[id], u: 1 }, "g", E.R(E.hash(id))); const h = E.newHome(g, L); h.buyP = L.v; g.homes.push(h); }
  g.story = E.storyAt(g); const c0 = E.ctaxOf(g); E.pickStory(g, "yes"); const c1 = E.ctaxOf(g);
  ck("임대사업자 등록 = 종부세 절반 · 한 번만", Math.abs(c1 - c0 / 2) <= 1 && !E.pickStory(g, "no"), c0 + "→" + c1 + "만");
  let sd = 22; while (E.buildMarket(sd)[23].base === E.buildMarket(sd)[22].base) sd++; const g2 = E.newGame(sd, { noTut: true }); g2.t = 22; g2.story = E.storyAt(g2); const r0 = E.loanRate(g2); E.pickStory(g2, "lock"); g2.t = 23;
  ck("금리 묶기: 다음 발표 뒤에도 같은 금리", E.loanRate(g2) === r0, r0.toFixed(1) + "% (기준금리 " + g2.mk[22].base + "→" + g2.mk[23].base + "%)");
}
// 8. 소품 꼼수 없음: 한 번만 · 무료 임장 안 쌓임 · 커피는 이번 분기 매물만 · 판을 뒤집지 않음
{
  let reuse = 0, stack = 0, carry = 0, freeOk = 0, freeN = 0;
  for (let i = 0; i < 150; i++) { const g = E.newGame(8000 + i, { noTut: true }); for (let t = 0; t < 24 && !g.done; t++) {
    if (g.prop) { const k = g.prop.k; E.useProp(g); if (E.useProp(g)) reuse++; if (k === "laundry") { g.prop.used = false; E.useProp(g); if (g.freeInsp > 1) stack++; const L = g.list.find(x => !x.seen); if (L) { const st = g.steps; freeN++; if (E.inspect(g, L) && g.steps === st && g.freeInsp === 0) freeOk++; } } }
    const cof = g.prop && g.prop.k === "coffee"; E.endTurn(g); if (cof && !g.done && g.list.some(L => L.boost)) carry++; } }
  ck("소품: 재사용 0 · 무료 임장 1번(발걸음 안 씀) · 커피 넘어감 0", !reuse && !stack && !carry && freeOk === freeN, "재사용 " + reuse + " · 쌓임 " + stack + " · 무료 임장 " + freeOk + "/" + freeN + " · 넘어감 " + carry);
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1]; const rows = [];
  for (const sid of E.STRAT_IDS) { const on = [], off = []; for (let i = 0; i < 20; i++) { on.push(E.runBot(1000 + i, sid).nw); off.push(E.runBot(1000 + i, sid, { props: false }).nw); } rows.push([sid, med(on) / med(off) - 1]); }
  ck("소품이 판을 뒤집지 않음(중앙 +5% 안)", rows.every(x => x[1] < .05), rows.map(([s, v]) => s + " " + (v * 100).toFixed(1) + "%").join(" · "));
  let exp = 0, got = 0; const gc = E.newGame(78, { noTut: true }); while (E.MK(gc).ph === "up") gc.t++;
  for (let i = 0; i < 4000; i++) { const L = E.mkListing(gc, { l: E.LOTS[i % E.LOTS.length], u: 1 }, "g", E.R(E.hash(i, "cf"))); L.boost = E.COFFEE_P; const k = i % 3; exp += E.offerP(L, k); const r = E.offer(gc, L, k); if (r && r.ok) got++; }
  ck("커피 흥정: 화면 확률 = 실제(±2.5%p)", Math.abs(got - exp) / 4000 <= .025, (got / 40).toFixed(1) + "% vs " + (exp / 40).toFixed(1) + "%");
}

console.log("\n" + pass + "/" + (pass + fail) + (fail ? " FAIL" : " OK"));
process.exitCode = fail ? 1 : 0;
