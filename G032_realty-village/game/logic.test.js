// G032 복덕방 마을 2.0 — 규칙·경제·선거 + 동네 모드·온라인(G037 통합) 로직 단위 테스트 (브라우저 없이)
// 실행: node G032_realty-village/game/logic.test.js
// index.html 안의 엔진 구역(DOM 없음)만 잘라 실행한다. 화면 검사는 index.html?selftest 몫
"use strict";
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
const a = src.indexOf('"use strict";\n/* ===================== 엔진'), b = src.indexOf("/* ===================== 그림");
if (a < 0 || b < 0) throw new Error("엔진 구역 표시를 찾지 못함");
const E = new Function(src.slice(a, b) + "\nreturn { runBot, newGame, endTurn, botTurn, castVote, tallyElection, setPolicy, polOf, stepPolicyIndex, ltv, dsrCap, ptaxOf, renewP, tenantOffers, mkListing, newHome, LOT, R, nw, sheetOf, myRank, rebuildRivals, buildMarket, STRAT_IDS, ELEC_T, CAMPS, chapCard, CHAP_T, CHAPTERS, BROKER, STORY_T, RATE_T, storyAt, pickStory, useProp, propPlan, PROP_BLOCK, PROP_IDS, PROPS, ctaxOf, loanRate, nightPay, offerP, offer, inspect, MK, hash, FAVOR_P, LOTS, TYPES, NPC_T, TEN_T, K_T, CHIEF_T, TEN_IDS, NPCS, kListing, buyShop, shopOk, SHOP, SHOP_IDS, LOTTO_MAX, LOTTO_WIN, LOTTO_P, ENERGY_LTV, PUSH_R, K_P, K_ASK, SUIT, CHIEF_BONUS, repOf, tenOrder, quoteBuy, buy, leakFix, hv, nw, lesson, ltv, townChecks, chatCheck, NET_CFG, makeNet, parseId, weekKey, ONLINE_MENU, CHAT_FREE, devPlan, DECO, endTurn, botTurn, STRAT_IDS, jobFeeFor, SELL_MAX, USED_ASK, ALBA_CAP };")();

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
// 8. 소품 꼼수 없음: 한 번만 · 무료 임장 안 쌓임 · 떡은 이번 분기 매물만 · 판을 뒤집지 않음
{
  let reuse = 0, stack = 0, carry = 0, freeOk = 0, freeN = 0;
  for (let i = 0; i < 150; i++) { const g = E.newGame(8000 + i, { noTut: true }); for (let t = 0; t < 24 && !g.done; t++) {
    if (g.prop) { const k = g.prop.k; E.useProp(g); if (E.useProp(g)) reuse++; if (k === "laundry") { g.prop.used = false; E.useProp(g); if (g.freeInsp > 1) stack++; const L = g.list.find(x => !x.seen); if (L) { const st = g.steps; freeN++; if (E.inspect(g, L) && g.steps === st && g.freeInsp === 0) freeOk++; } } }
    const cof = g.prop && g.prop.k === "tteok"; E.endTurn(g); if (cof && !g.done && g.list.some(L => L.boost)) carry++; } }
  ck("소품: 재사용 0 · 무료 임장 1번(발걸음 안 씀) · 떡 효과 넘어감 0", !reuse && !stack && !carry && freeOk === freeN, "재사용 " + reuse + " · 쌓임 " + stack + " · 무료 임장 " + freeOk + "/" + freeN + " · 넘어감 " + carry);
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1]; const rows = [];
  for (const sid of E.STRAT_IDS) { const on = [], off = []; for (let i = 0; i < 20; i++) { on.push(E.runBot(1000 + i, sid).nw); off.push(E.runBot(1000 + i, sid, { props: false }).nw); } rows.push([sid, med(on) / med(off) - 1]); }
  ck("소품이 판을 뒤집지 않음(중앙 +5% 안)", rows.every(x => x[1] < .05), rows.map(([s, v]) => s + " " + (v * 100).toFixed(1) + "%").join(" · "));
  let exp = 0, got = 0; const gc = E.newGame(78, { noTut: true }); while (E.MK(gc).ph === "up") gc.t++;
  for (let i = 0; i < 4000; i++) { const L = E.mkListing(gc, { l: E.LOTS[i % E.LOTS.length], u: 1 }, "g", E.R(E.hash(i, "cf"))); L.boost = E.FAVOR_P; const k = i % 3; exp += E.offerP(L, k); const r = E.offer(gc, L, k); if (r && r.ok) got++; }
  ck("떡 돌리기 흥정: 화면 확률 = 실제(±2.5%p)", Math.abs(got - exp) / 4000 <= .025, (got / 40).toFixed(1) + "% vs " + (exp / 40).toFixed(1) + "%");
}

// 9. 단계 NPC 턴(1.3): 세입자 8·12·16 · 왕사장 14 · K 20 · 조합장 24 — 금리 발표·선거·장 시작·T18·T22와 안 겹침
{
  const busy = new Set(E.ELEC_T.concat(E.RATE_T, E.CHAP_T, E.STORY_T)), clash = E.NPC_T.filter(t => busy.has(t));
  const npc = E.CHAPTERS.map(c => c.npc || "-").join(",");
  ck("NPC 턴 겹침 0 · 4·5·6장 NPC", !clash.length && npc === "-,-,-,bossy,rivalK,chief", "NPC 턴 " + E.NPC_T.join(",") + " · 장 NPC " + npc);
}
// 10. 3장 대출 권유: 한도 꽉 = 제휴 +0.4%p, 80% 이하 = 평판 +1(한 번). 받아들인 봇이 평균적으로 손해(또는 같음)
{
  const g = E.newGame(31, { noTut: true }); g.t = 9; g.cash = 30000; const L = E.mkListing(g, { l: E.LOT.o3, u: 1 }, "g", E.R(5)); const lim = E.quoteBuy(g, L, "live", 0).lim;
  const qMax = E.quoteBuy(g, L, "live", lim); E.buy(g, L, "live", lim * .8);
  ck("대출 권유: 꽉 = +0.4%p · 거절 = 평판 +1", Math.abs(qMax.pushR - E.PUSH_R) < 1e-9 && E.repOf(g) === 4, "제휴 +" + qMax.pushR + "%p · 평판 3→" + E.repOf(g));
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1]; const a = [], b = [];
  for (const sid of ["safe", "rent", "redev"]) for (let i = 0; i < 100; i++) { a.push(E.runBot(1000 + i, sid).nw); b.push(E.runBot(1000 + i, sid, { push: true }).nw); }   // 2.0: 표본 300판(개발 호재로 60판 표본이 흔들림 · 기준은 그대로)
  ck("대출 권유를 받아들이면 평균 손해(중앙 ≤ 거절)", med(b) <= med(a), "꽉 채움 " + (med(b) / 1e4).toFixed(2) + "억 · 거절 " + (med(a) / 1e4).toFixed(2) + "억");
}
// 11. K 매물: 시세 96% · 흥정 불가 · 임장하면 50% K가 먼저 · 안 사면 K 차지
{
  let steal = 0; const n = 4000; for (let i = 0; i < n; i++) { const g = E.newGame(7, { noTut: true }); g.t = E.K_T; g.rs.s = E.hash(i, "ks"); g.list = []; const L = E.kListing(g); g.steps = 3; E.inspect(g, L); if (L.gone) steal++; }
  const g = E.newGame(12, { noTut: true }); while (g.t < E.K_T) { g.homes = []; E.endTurn(g); } const L = g.list.find(x => x.k);
  const ask = L && Math.abs(L.ask / L.v - E.K_ASK) < .002, noNego = L && E.offer(g, L, 1) === null; E.endTurn(g);
  ck("K: 96% · 흥정 불가 · 임장 중 50% · 넘기면 K 차지", ask && noNego && Math.abs(steal / n - E.K_P) <= .025 && g.kRes === "lost" && E.lesson(g) === "double", "K 차지 " + (steal / n * 100).toFixed(1) + "% · 넘긴 뒤 " + g.kRes + " · 오늘 배운 것 " + E.lesson(g));
}
// 12. 조합장: 협조(확정 + 정착금) vs 소송(±6%) — 기대값이 거의 같고 소송은 반반
{
  let sa = 0, na = 0, sb = 0, nb = 0, up = 0;
  for (let i = 0; i < 4000; i++) { const g = E.newGame(8000 + (i % 200), { noTut: true }); g.t = E.CHIEF_T; g.everOwned = true; const L = E.mkListing(g, { l: E.LOTS[12 + i % 5], u: 1 }, "g", E.R(i)); const h = E.newHome(g, L); h.buyP = L.v; g.homes.push(h); g.rs.s = E.hash(i, "suit");
    g.story = E.storyAt(g); const v = E.hv(g, h), n0 = E.nw(g); E.pickStory(g, i % 2 ? "sue" : "agree"); const d = (E.nw(g) - n0 + (g.story.a || 0)) / v; if (i % 2) { sb += d; nb++; if (g.story.win) up++; } else { sa += d; na++; } }
  ck("조합장: 기대값 차 ≤ 2% · 소송 이김 50%", Math.abs(sa / na - sb / nb) <= .02 && Math.abs(up / nb - .5) <= .025, "협조 +" + (sa / na * 100).toFixed(2) + "% · 소송 " + (sb / nb * 100).toFixed(2) + "% · 이김 " + (up / nb * 100).toFixed(1) + "%");
}
// 13. 옆 가게: 분기 1개 · 아메리카노 흥정 +1 · 에너지 2분기만 · 복권 3장·기대값 < 1 · 장부 정합
{
  const g = E.newGame(51, { noTut: true }); g.cash = 9999; const t0 = g.list[0].tries; E.buyShop(g, "americano"); const one = !E.buyShop(g, "lotto");
  const g2 = E.newGame(53, { noTut: true }); g2.cash = 99999; g2.everOwned = true; g2.t = 6; const a = E.ltv(g2, "old"); E.buyShop(g2, "energy"); const b = E.ltv(g2, "old"); g2.t = 8; const c = E.ltv(g2, "old");
  ck("가게: 분기 1개 · 흥정 +1 · 에너지 2분기만", one && g.list[0].tries === t0 + 1 && Math.abs(b - a - E.ENERGY_LTV) < 1e-9 && c === a, "흥정 " + t0 + "→" + g.list[0].tries + " · LTV " + Math.round(a * 100) + "→" + Math.round(b * 100) + "→" + Math.round(c * 100) + "%");
  let paid = 0, got = 0, lim = 0; for (let i = 0; i < 4000; i++) { const x = E.newGame(20000 + i, { noTut: true }); x.cash = 9999; paid += E.SHOP.lotto.price; got += E.buyShop(x, "lotto").a; }
  const y = E.newGame(54, { noTut: true }); y.cash = 9999; for (let t = 0; t < 6; t++) { y.shopT = 0; if (E.buyShop(y, "lotto")) lim++; }
  ck("복권: 기대값 < 1 · 판에 3장", got / paid < 1 && lim === E.LOTTO_MAX, "환급 " + (got / paid * 100).toFixed(1) + "% · " + lim + "장");
  const bad = []; for (const sh of E.SHOP_IDS.concat(["rand"])) for (const sid of E.STRAT_IDS) for (let i = 0; i < 6; i++) { const r = E.runBot(600 + i, sid, { shop: sh, story: i % 2 ? "a" : "b" }); bad.push(...r.failK, ...r.failF); if (r.err) bad.push(r.err.split("\n")[0]); }
  ck("가게·NPC 선택을 해도 칸 합 = 순자산 변화", bad.length === 0, "150판" + (bad.length ? " · " + bad.slice(0, 3).join(", ") : " 오차 0"));
}

// 14. 동네 모드·온라인 (2.0 · G037 통합): G037 검사 묶음 TA~TL·TS 를 그대로 + 노드 전용
E.townChecks((id, name, ok, info) => ck("T" + id + " " + name, ok, info));
ck("Net 기본 local · 외부 요청 없음 · 온라인 메뉴 끔(사용자 결정 대기)", E.NET_CFG.mode === "local" && E.makeNet(E.NET_CFG).mode === "local" && E.ONLINE_MENU === false && E.CHAT_FREE === true, E.NET_CFG.mode + " · ONLINE_MENU " + E.ONLINE_MENU + " · CHAT_FREE " + E.CHAT_FREE);
ck("동네 ID 해석", !!E.parseId("d-dy24k") && E.parseId("D-DY24K-2").house === 2 && !E.parseId("D-0O1IL") && !E.parseId("hello"), "D-XXXXX(-n)");
ck("주간 키", E.weekKey(Date.UTC(2026, 10, 30, 12)) === "2026-W49", E.weekKey(Date.UTC(2026, 10, 30, 12)));
{ // 온라인 함수가 없을 때(404) 그 버튼만 숨긴다: local 은 서버 의뢰·거두기 없음
  const n = E.makeNet(E.NET_CFG); ck("혼자 서버: 서버 의뢰·거두기 버튼 없음", n.has("g037_my_jobs") === false && n.has("g037_job_cancel") === false, "has → false"); }
{ // 서버 랭킹 상한(online.sql: 5000 + 턴×12000)이 2.0 곡선을 막지 않는다
  let worst = 0, at = ""; for (const sid of E.STRAT_IDS.concat("saver")) for (let i = 0; i < 30; i++) { const g = E.newGame(1000 + i, { noTut: true }); while (!g.done && g.t <= 24) { E.botTurn(g, sid); E.endTurn(g); const r = E.nw(g) / (5000 + Math.min(25, g.t) * 12000); if (r > worst) { worst = r; at = sid + " T" + g.t; } } }
  ck("서버 랭킹 상한 안(최대 비율 < 0.8)", worst < .8, "최대 " + (worst * 100).toFixed(0) + "% (" + at + ")"); }
{ // 개발 호재는 하나: 노선·재개발 시세는 G032 사건만, 쇼핑몰·학교만 따로
  let dbl = 0, sub = 0, ok = 0; for (let i = 0; i < 300; i++) { const mk = E.buildMarket(7000 + i); for (const D of E.devPlan(7000 + i, mk)) { if (D.fx && (D.zone === "station" || D.zone === "redev")) dbl++; if (D.k === "subway") { sub++; if (!D.fx && mk[D.tE].ev.includes("subway")) ok++; } } }
  ck("개발 호재 하나로(노선·재개발 겹침 0)", dbl === 0 && ok === sub && sub > 0, "겹침 " + dbl + " · 지하철 " + ok + "/" + sub); }
ck("옆 가게 = 할머니 복덕방 골목 건물", Math.abs(E.DECO.kiosk.y - E.DECO.shopG.y) <= 1 && Math.abs(E.DECO.kiosk.x - E.DECO.shopG.x) <= 2, "(" + E.DECO.kiosk.x + "," + E.DECO.kiosk.y + ")");

console.log("\n" + pass + "/" + (pass + fail) + (fail ? " FAIL" : " OK"));
process.exitCode = fail ? 1 : 0;
