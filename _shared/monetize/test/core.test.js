// 수익화 어댑터 핵심 계산(한도·장부) 단위 테스트 — 브라우저 없이: node _shared/monetize/test/core.test.js
const C = require("../monetize.js");
let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; process.stdout.write("FAIL " + m + "\n"); } }

// 전면 광고 한도: 판 3번에 1번, 90초 간격, 보상형 직후 30초 금지, 보상형 제안 화면 금지
{
  const caps = C.createCaps({}); let t = 1e6;
  ok(!caps.roundEnd(t, {}).show && caps.roundEnd(t, {}).reason === "rounds", "1~2판은 광고 없음");
  ok(caps.roundEnd(t, {}).show, "3판째 광고");
  caps.interShown(t);
  ok(!caps.roundEnd(t += 1000, {}).show, "광고 직후 판 없음");
  caps.roundEnd(t += 1000, {});
  const r = caps.roundEnd(t += 1000, {});
  ok(!r.show && r.reason === "gap", "3판 지났어도 90초 전이면 없음: " + r.reason);
  ok(caps.roundEnd(t += 90000, {}).show, "90초 뒤 다음 판 광고");
}
{
  const caps = C.createCaps({}); const t = 5e6;
  caps.roundEnd(t, {}); caps.roundEnd(t, {});
  const r = caps.roundEnd(t, { offerVisible: true });
  ok(!r.show && r.reason === "rewarded_offer", "보상형 제안이 보이면 전면 광고 없음");
  ok(caps.roundEnd(t, {}).show, "다음 판에 넘어감(누적 유지)");
}
{
  const caps = C.createCaps({}); const t = 7e6;
  caps.rewardedShown(t); caps.roundEnd(t, {}); caps.roundEnd(t, {});
  ok(caps.roundEnd(t + 10000, {}).reason === "after_rewarded", "보상형 직후 30초 안 전면 금지");
  ok(caps.roundEnd(t + 31000, {}).show, "30초 뒤 허용");
  ok(caps.roundEnd(t, { enabled: false }).reason === "disabled", "전면 꺼짐(G001)");
  ok(caps.roundEnd(t, { busy: true }).reason === "busy", "광고 중 겹치지 않음");
}
{   // 300판 시뮬레이션: 30초마다 1판 → 90초 간격·3판 간격을 둘 다 지키는지
  const caps = C.createCaps({}); let t = 1e7, last = -1e9, n = 0, since = 0, bad = 0;
  for (let i = 0; i < 300; i++) { t += 30000; since++; if (caps.roundEnd(t, {}).show) { if (t - last < 90000 || since < 3) bad++; caps.interShown(t); last = t; since = 0; n++; } }
  ok(bad === 0 && n === 100, "300판 시뮬: 위반 " + bad + ", 광고 " + n + "회");
}
// 꾸미기 장부: 산 것만 착용, 같은 칸 하나, 모르는 id·위조 저장값 무시
{
  const items = [{ id: "a", name: "A", price: 1200 }, { id: "b", name: "B", price: 2500 }];
  const st = (() => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = String(v); } }; })();
  const L = C.createLedger(items, st, "k");
  ok(L.owned().length === 0 && !L.equipped("look"), "처음엔 없음");
  ok(!L.equip("a"), "안 산 것은 착용 불가");
  ok(L.grant("a", { id: "a" }) && L.equipped("look") === "a", "구매 → 착용");
  ok(!L.grant("zzz"), "모르는 상품 거부");
  L.grant("b"); ok(L.equipped("look") === "b" && L.owned().length === 2, "같은 칸 하나만");
  ok(L.equip("a") && L.equipped("look") === "a", "보유품 바꿔 끼기");
  ok(L.equip(null) && !L.equipped("look"), "기본으로");
  const L2 = C.createLedger(items, st, "k"); ok(L2.owned().join() === "a,b", "다시 열어도 유지(저장)");
  st.setItem("k", JSON.stringify({ owned: ["a", "hack"], eq: { look: "b" } }));
  ok(L2.owned().join() === "a" && !L2.equipped("look"), "위조 저장값(없는 상품·안 산 착용) 무시");
  st.setItem("k", "{broken"); ok(L2.owned().length === 0, "깨진 저장값 → 빈 장부");
  ok(C.won(1200) === "₩1,200" && C.won(25000) === "₩25,000", "가격 표기");
}
console.log(`monetize core: ${pass}/${pass + fail} 통과`);
process.exit(fail ? 1 : 0);
