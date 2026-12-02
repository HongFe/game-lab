/* G014 자체 검사 계산 (DOM 없음 — ?selftest 의 Worker 와 node tools/test_logic.mjs 가 같이 쓴다)
   각 함수는 [{ok, id, msg}] 를 돌려준다 */
var MART_CHECKS = (function (M) {
  "use strict";
  const P = M.P, L8 = M.LEVELS;
  const line = (ok, id, msg) => ({ ok: !!ok, id, msg });
  const near = (a, b, tol) => Math.abs(a - b) <= tol;

  // 빈 바닥에서 카트만 시험 (진열대 없는 가운데 가로 통로)
  function freeRun(lv, inputs, steps, setup) {
    const S = M.newRun(lv, 0); S.quiet = true; S.custs.length = 0; S.objs.length = 0; S.towers.length = 0;
    S.cart.x = 120; S.cart.y = M.CY[1]; S.cart.a = 0;
    if (setup) setup(S);
    const out = [];
    for (let i = 0; i < steps; i++) { M.step(S, typeof inputs === "function" ? inputs(i, S) : inputs); out.push(Math.hypot(S.cart.vx, S.cart.vy)); }
    return { S, v: out };
  }
  // [A] 물리 수치
  function A() {
    const r = [];
    const fw = { x: 1, y: 0, mag: 1 };
    let a = freeRun(1, fw, 240);
    const vmax = Math.max(...a.v);
    r.push(line(near(vmax, P.VMAX, 1), "A", `최고 속도 ${vmax.toFixed(1)} = ${P.VMAX}`));
    const v025 = a.v[29];
    r.push(line(near(v025, P.ACC * 0.25, 4), "A", `가속 0.25초 ${v025.toFixed(1)} ≈ ${P.ACC}×0.25`));
    a = freeRun(1, fw, 300, S => { S.cart.load = ["apple", "pear", "meat", "soy"]; });
    r.push(line(near(Math.max(...a.v), P.VMAX * (1 - 4 * P.LOAD_SLOW), 1), "A", `짐 4개 최고 속도 ${Math.max(...a.v).toFixed(1)} = −12%`));
    a = freeRun(1, fw, 300, S => { S.cart.load = "apple pear meat soy rice egg fish mush juice".split(" "); });
    r.push(line(near(Math.max(...a.v), P.VMAX * (1 - P.LOAD_SLOW_MAX), 1), "A", `짐 9개 최고 속도 ${Math.max(...a.v).toFixed(1)} = −24% 상한`));
    // 놓으면 감속 · 브레이크
    const coast = freeRun(1, (i) => i < 120 ? fw : null, 150), dv1 = coast.v[129] - coast.v[149];
    r.push(line(near(dv1 / (20 * M.DT), P.COAST, 6), "A", `놓으면 감속 ${(dv1 / (20 * M.DT)).toFixed(0)}/초² = ${P.COAST}`));
    const br = freeRun(1, (i) => i < 120 ? fw : { x: 0, y: 0, mag: 0, brake: true }, 135), dv2 = br.v[121] - br.v[131];
    r.push(line(near(dv2 / (10 * M.DT), P.BRAKE, 15), "A", `브레이크 ${(dv2 / (10 * M.DT)).toFixed(0)}/초² = ${P.BRAKE}`));
    // 반대로 끌면 브레이크 → 멈춘 뒤 후진
    const rv = freeRun(1, (i) => i < 120 ? fw : { x: -1, y: 0, mag: 1 }, 400);
    const minVx = Math.min(...[rv.S.cart.vx]);
    r.push(line(rv.v[125] < rv.v[120] && rv.S.cart.spd < P.VMAX, "A", `반대로 끌기 → 감속·돌기 (끝 속도 ${rv.S.cart.spd.toFixed(0)}, vx ${minVx.toFixed(0)})`));
    // 드리프트 감쇠 3단
    r.push(line(M.latK(0.5, false) === P.LAT_LOW && M.latK(0.75, false) === P.LAT_HIGH && M.latK(0.5, true) === P.LAT_WET && near(M.latK(0.65, false), (P.LAT_LOW + P.LAT_HIGH) / 2, 0.01), "A", `옆 미끄럼 감쇠 ${P.LAT_LOW}(<60%) · ${P.LAT_HIGH}(≥70%) · 물바닥 ${P.LAT_WET}`));
    const lat = (spd, wet) => { const S = M.newRun(1, 0); S.quiet = true; S.custs.length = 0; S.cart.x = 600; S.cart.y = M.CY[1]; S.cart.a = 0; S.cart.vx = 0; S.cart.vy = spd; if (wet) S.wet.push({ x: 0, y: 0, w: M.W, h: M.H }); M.step(S, null); return S.cart.vy; };
    const k1 = -Math.log(lat(100, false) / 100) / M.DT, k2 = -Math.log(lat(200, false) / 200) / M.DT, k3 = -Math.log(lat(100, true) / 100) / M.DT;
    r.push(line(near(k1, P.LAT_LOW, 0.6) && near(k2, P.LAT_HIGH, 0.6) && near(k3, P.LAT_WET, 0.3), "A", `실제 감쇠 ${k1.toFixed(1)} · ${k2.toFixed(1)} · 물 ${k3.toFixed(1)}`));
    // 벽 충돌: 반사 0.35, 속도 40% 감소 (정면)
    const wall = (lv, spd, load) => { const S = M.newRun(lv, 0); S.quiet = true; S.custs.length = 0; S.objs.length = 0; S.towers.length = 0; S.cart.x = 600; S.cart.y = M.UP[1] + 24; S.cart.a = -Math.PI / 2; S.cart.load = load || []; S.list.forEach((q, i) => { q.got = i < (load || []).length; }); S.cart.vx = 0; S.cart.vy = -spd; let hit = null; for (let i = 0; i < 200 && !hit; i++) { M.step(S, null); if (S.cart.vy > 0) hit = S.cart.vy; } return { back: hit, spills: S.spills, S }; };
    const w1 = wall(1, 120);
    r.push(line(w1.back && near(w1.back, 120 * P.REST * P.HIT_KEEP, 12), "A", `벽 정면 120 → 튕김 ${w1.back ? w1.back.toFixed(0) : "?"} ≈ ${(120 * P.REST * P.HIT_KEEP).toFixed(0)}`));
    const ld = ["apple", "pear", "meat"];
    const s1 = wall(3, P.SPILL1 - 12, ld.slice()), s2 = wall(3, P.SPILL1 + 10, ld.slice()), s3 = wall(3, P.SPILL2 + 12, ld.slice()), s0 = wall(2, P.SPILL2 + 12, ld.slice());
    r.push(line(s1.spills === 0 && s2.spills === 1 && s3.spills === 2 && s0.spills === 0, "A", `짐 튀어나감 문턱 ${P.SPILL1}·${P.SPILL2} → ${s1.spills}·${s2.spills}·${s3.spills}개, 2단계 ${s0.spills}`));
    return r;
  }
  // [B] 경로 봇: 목록 전부 + 계산대, 시간 = 표 ±10%
  function B(lv) {
    const L = L8[lv - 1], res = M.runBot(lv, "route", 0);
    return [line(res.win && res.got === res.need && Math.abs(res.sec - L.route) <= L.route * 0.1, "B", `${lv}단계 경로 봇 ${res.win ? res.sec.toFixed(1) + "초" : "실패"} (표 ${L.route}초 ±10%) 변상 ${res.damages}`)];
  }
  // [C] 재현
  function C(lv) {
    const a = M.runBot(lv, "human", 7), b = M.runBot(lv, "human", 7);
    const same = JSON.stringify(a) === JSON.stringify(b);
    return [line(same, "C", `${lv}단계 같은 입력 = 같은 결과 (${a.sec}초 · 난장판 ${a.chaos})`)];
  }
  // [D] 곡선용 원자료 (사람 근사 통과, 전문가 ★★★)
  function D(lv, n, from) {
    let pass = 0, s3 = 0, sec = [], first = [];
    for (let i = 0; i < n; i++) { const r = M.runBot(lv, "human", 1000 + (from || 0) + i); if (r.win) { pass++; sec.push(r.sec); } if (lv === 1) first.push(r.first); }
    for (let i = 0; i < n; i++) { const r = M.runBot(lv, "expert", 5000 + (from || 0) + i); if (r.stars === 3) s3++; }
    return { lv, n, pass, s3, sec, first };
  }
  // [E] 꼼수 봇 원자료
  function E(kind, lv, n) {
    let win = 0, s3 = 0, boosts = 0, medal = 0;
    for (let i = 0; i < n; i++) { const r = M.runBot(lv, kind, 9000 + i); if (r.win) win++; if (r.stars === 3) s3++; boosts = Math.max(boosts, r.boosts); if (r.medal) medal++; }
    return { kind, lv, n, win, s3, boosts, medal };
  }
  // [G] 규칙 일치
  function G() {
    const r = [];
    const firstLv = { cust: L8.findIndex(L => L.cust > 0) + 1, wet: L8.findIndex(L => L.wet) + 1, taste: L8.findIndex(L => L.taste) + 1, egg: L8.findIndex(L => L.items.some(i => i[0] === "egg")) + 1, shutter: L8.findIndex(L => L.shut) + 1, gift: L8.findIndex(L => L.towers.some(t => t[0] === "gift")) + 1, orange: L8.findIndex(L => L.towers.some(t => t[0] === "orange")) + 1, can: L8.findIndex(L => L.towers.some(t => t[0] === "can")) + 1 };
    const want = { can: 1, cust: 2, orange: 2, wet: 4, taste: 5, egg: 6, shutter: 7, gift: 8 };
    const bad = Object.keys(want).filter(k => firstLv[k] !== want[k]);
    r.push(line(!bad.length, "G", `새 요소 첫 레벨 ${Object.keys(want).map(k => k + firstLv[k]).join(" ")}${bad.length ? " 틀림:" + bad : ""}`));
    r.push(line(L8.every((L, i) => L.n === i + 1 && L.nw && M.NEW_OF[L.nw] === L.n), "G", "레벨 카드 새 요소 = 표 순서"));
    // 짐 튀어나감은 3단계부터
    // 모든 목록 자리에 닿을 수 있음
    let unreach = [];
    for (const L of L8) { const S = M.newRun(L.n, 0), pl = M.planFor(S, 0); for (const q of S.list) { const f = M.field(pl, q.ax, q.ay), gx = Math.floor(M.START.x / 10), gy = Math.floor(M.START.y / 10); if (!(f[gy * (M.W / 10) + gx] < 1e8)) unreach.push(L.n + q.k); } }
    r.push(line(!unreach.length, "G", `목록 물건 모두 닿는 자리${unreach.length ? " 못 닿음:" + unreach : ""}`));
    r.push(line(L8.every(L => L.items.filter(i => !(i[1] === "T" || i[1] === "W" || i[1] === "E")).length >= Math.ceil(L.items.length / 2)), "G", "목록 절반 이상이 섬 진열대(벽에서 먼 쪽)"));
    r.push(line(L8.every(L => new Set(L.items.map(i => i[0])).size === L.items.length && L.items.length === [3, 4, 5, 5, 6, 6, 7, 8][L.n - 1] && L.cust === [0, 2, 3, 4, 5, 6, 7, 8][L.n - 1]), "G", "목록 수 3·4·5·5·6·6·7·8, 손님 0·2·3·4·5·6·7·8 = 표"));
    // 목록 미완성이면 계산대 닫힘
    const sk = M.runBot(1, "skip", 1);
    r.push(line(!sk.win, "G", `목록 없이 계산대 직행 → 계산 ${sk.win ? 1 : 0}`));
    // 계란: 떨어지면 깨짐 → 다시 담아야 함
    { const S = M.newRun(6, 0); S.quiet = true; S.custs.length = 0; const eg = S.list.find(q => q.k === "egg"); eg.got = true; S.cart.load.push("egg"); S.cart.x = 600; S.cart.y = M.CY[1]; S.cart.a = -Math.PI / 2; S.cart.vy = -P.SPILL1 - 20;
      for (let i = 0; i < 240; i++) M.step(S, { x: 0, y: -1, mag: 1 });
      const ok1 = !eg.got && S.eggs === 1 && S.splats.length === 1 && !S.floor.some(o => o.k === "egg");
      r.push(line(ok1, "G", `계란 떨어짐 = 깨짐 (${S.eggs}개) · 목록 체크 풀림 · 바닥에서 못 주움`)); }
    // 짐은 다시 지나가면 담김
    { const S = M.newRun(3, 0); S.quiet = true; S.custs.length = 0; const q0 = S.list[0]; q0.got = true; S.cart.load.push(q0.k); S.cart.x = 600; S.cart.y = M.CY[1]; S.cart.a = -Math.PI / 2; S.cart.vy = -P.SPILL1 - 20;
      for (let i = 0; i < 60; i++) M.step(S, { x: 0, y: -1, mag: 1 });
      const fl = S.floor[0]; let back = false;
      if (fl) { for (let i = 0; i < 400 && !q0.got; i++) { const dx = fl.x - S.cart.x, dy = fl.y - S.cart.y, d = Math.hypot(dx, dy) || 1; M.step(S, { x: dx / d, y: dy / d, mag: 0.5 }); } back = q0.got; }
      r.push(line(fl && back, "G", "떨어진 짐 다시 지나가면 담김")); }
    // 💥는 계산한 판만
    { const S = M.newRun(1, 0); S.quiet = true; S.chaos = 99; S.t = S.L.limit - M.DT / 2; M.step(S, null); r.push(line(S.res && !S.res.win && !S.res.medal, "G", "마감 실패 판은 난장판 99여도 💥 없음")); }
    // 시식 부스트 2회 상한 · 8초 재사용
    { const L = L8[4], S = M.newRun(5, 0); S.quiet = true; S.custs.length = 0; S.cart.x = L.taste[0]; S.cart.y = L.taste[1] - 40; let n = []; for (let i = 0; i < 120 * 30; i++) { M.step(S, null); n.push(S.boosts); S.cart.x = L.taste[0]; S.cart.y = L.taste[1] - 40; }
      r.push(line(S.boosts === 2 && n[120 * 7] === 1 && n[120 * 8.5] === 2, "G", `시식 부스트 ${S.boosts}회 상한 · 8초 뒤 재사용`)); }
    return r;
  }
  // [H] 영수증
  function H() {
    const r = [], S = M.newRun(8, 0); S.quiet = true;
    S.fallen = { can: 23, orange: 7, gift: 3 }; S.list.forEach((q, i) => q.got = i % 2 === 0);
    const rc = M.receipt(S), want = 23 * 1000 + 7 * 500 + 3 * 5000;
    r.push(line(rc.dsum === want && rc.dmg.length === 3 && rc.dmg[0].p === 23000, "H", `변상 줄 합계 ${rc.dsum} = 캔23·귤7·선물3 × 단가 ${want}`));
    r.push(line(rc.total === rc.goods + rc.dsum && rc.goods === S.list.filter(q => q.got).reduce((a, q) => a + M.ITEMS[q.k].p, 0), "H", "합계 = 물건 + 변상"));
    const L = L8[0];
    r.push(line(M.starsOf(L, L.s3, 3000) === 3 && M.starsOf(L, L.s3, 3500) === 2 && M.starsOf(L, L.s2, 0) === 2 && M.starsOf(L, L.s2 + 0.1, 0) === 1, "H", "★★★ = 시간 + 변상 ≤ 3,000P, ★★ = 시간"));
    // 실제 판의 변상 = 넘어진 수 × 단가
    const c = M.runBot(8, "chaos", 3);
    const S2 = M.newRun(8, 0);
    r.push(line(c.damages === c.fallen.can * 1000 + c.fallen.orange * 500 + c.fallen.gift * 5000, "H", `난장판 봇 변상 ${c.damages} = 캔${c.fallen.can}·귤${c.fallen.orange}·선물${c.fallen.gift}`));
    return r;
  }
  // [I] 물리 1프레임 시간 (가장 어지러운 판)
  function I(now) {
    const S = M.newRun(8, 0); S.quiet = true;
    for (const T of S.towers) for (const o of T.bodies) { o.stand = false; o.awake = true; o.fell = true; o.vx = (Math.random() - 0.5) * 300; o.vy = (Math.random() - 0.5) * 300; o.vz = 50; }
    for (const T of S.towers) T.left = 0;
    for (const u of S.custs) { u.spilled = false; }
    S.cart.x = 600; S.cart.y = M.CY[1] + 60;
    let worst = 0, sum = 0; const n = 240;
    for (let i = 0; i < n; i++) { const t0 = now(); M.step(S, { x: Math.cos(i / 30), y: Math.sin(i / 30), mag: 1 }); const d = now() - t0; sum += d; if (i > 10) worst = Math.max(worst, d); }
    return [line(sum / n * 2 <= 2, "I", `8단계 탑 전부 무너진 판: 물리 1걸음 평균 ${(sum / n).toFixed(3)}ms · 최악 ${worst.toFixed(2)}ms (프레임당 2걸음 ≤ 2ms: ${(sum / n * 2).toFixed(3)}ms) · 물체 ${S.objs.length}개`)];
  }
  return { A, B, C, D, E, G, H, I };
})(typeof MART !== "undefined" ? MART : require("./logic.js"));
if (typeof module !== "undefined") module.exports = MART_CHECKS;
