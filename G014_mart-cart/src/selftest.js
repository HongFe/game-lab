// ───────── ?selftest — 봇 판은 Worker 여러 개로 나눠 돌리고, 화면·신호 검사는 여기서 ─────────
const ST_N = +QS.get("n") || 100;
const CHEATS = [["idle", "① 가만히"], ["line", "② 한 방향"], ["random", "③ 무작위 끌기"], ["wall", "④ 벽 따라"], ["rush", "⑤ 전속력"], ["skip", "⑥ 계산대 직행"], ["chaos", "⑦ 난장판만"], ["boost", "⑧ 시식 무한"]];
function stJobs() {
  const j = [{ f: "A" }, { f: "G" }, { f: "H" }, { f: "I" }];
  for (let lv = 1; lv <= 8; lv++) j.push({ f: "B", lv }, { f: "C", lv });
  for (let lv = 8; lv >= 1; lv--) for (let h = 0; h < 2; h++) j.push({ f: "D", lv, n: ST_N / 2, from: h * 1000 });
  for (const [k] of CHEATS) for (let lv = 8; lv >= (k === "boost" ? 5 : 1); lv--) j.push({ f: "E", kind: k, lv, n: ST_N }); // ⑧은 시식 코너가 있는 5~8단계만
  return j;
}
function selftest() {
  $("hud").hidden = true; closeOv();
  const pre = document.createElement("pre"); pre.id = "selftest"; document.body.appendChild(pre);
  const t0 = performance.now(), jobs = stJobs(), res = new Array(jobs.length);
  let done = 0;
  const say = () => { pre.textContent = `자체 검사 중 ${done}/${jobs.length} (${((performance.now() - t0) / 1000).toFixed(0)}초)…`; };
  say();
  const src = $("g-logic").textContent + "\nonmessage = function (e) { var j = e.data, C = MART_CHECKS, out;\n try { out = j.f === 'I' ? C.I(function () { return performance.now(); }) : j.f === 'D' ? C.D(j.lv, j.n, j.from) : j.f === 'E' ? C.E(j.kind, j.lv, j.n) : C[j.f](j.lv); } catch (er) { out = { err: String(er && er.stack || er) }; }\n postMessage({ i: j.i, out: out }); };";
  let url = null;
  try { url = URL.createObjectURL(new Blob([src], { type: "text/javascript" })); new Worker(url).terminate(); } catch (e) { url = null; }
  const runLocal = j => { const C = MART_CHECKS; try { return j.f === "I" ? C.I(() => performance.now()) : j.f === "D" ? C.D(j.lv, j.n, j.from) : j.f === "E" ? C.E(j.kind, j.lv, j.n) : C[j.f](j.lv); } catch (er) { return { err: String(er) }; } };
  if (!url) { let k = 0; const next = () => { if (k >= jobs.length) return finishST(jobs, res, pre, t0); res[k] = runLocal(jobs[k]); k++; done = k; say(); setTimeout(next, 0); }; next(); return; }
  const nW = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
  let qi = 0;
  for (let w = 0; w < nW; w++) {
    const wk = new Worker(url);
    const feed = () => { if (qi >= jobs.length) { wk.terminate(); return; } const i = qi++; wk.postMessage(Object.assign({ i }, jobs[i])); };
    wk.onmessage = e => { res[e.data.i] = e.data.out; done++; say(); if (done === jobs.length) finishST(jobs, res, pre, t0); feed(); };
    wk.onerror = e => { e.preventDefault(); };
    feed();
  }
}
function finishST(jobs, res, pre, t0) {
  const L = [], add = (ok, id, msg) => L.push({ ok: !!ok, id, msg });
  jobs.forEach((j, i) => { const o = res[i]; if (o && o.err) add(false, j.f, `${j.f}${j.lv || ""} 오류 ${o.err}`); else if (Array.isArray(o)) o.forEach(x => add(x.ok, x.id, x.msg)); });
  // [D] 곡선
  const D = {}; jobs.forEach((j, i) => { if (j.f !== "D" || !res[i] || res[i].err) return; const d = D[j.lv] || (D[j.lv] = { n: 0, pass: 0, s3: 0, first: [] }); d.n += res[i].n; d.pass += res[i].pass; d.s3 += res[i].s3; d.first.push(...res[i].first); });
  let inv = 0, invE = 0;
  for (let lv = 1; lv <= 8; lv++) {
    const d = D[lv], Lv = M.LEVELS[lv - 1]; if (!d) { add(false, "D", `${lv}단계 결과 없음`); continue; }
    const p = d.pass / d.n, e3 = d.s3 / d.n;
    add(Math.abs(p - Lv.human) <= 0.07, "D", `${lv}단계 사람 근사 통과 ${(p * 100).toFixed(0)}% (표 ${Math.round(Lv.human * 100)}% ±7%p, ${d.n}판)`);
    add(Math.abs(e3 - Lv.expert3) <= 0.10, "D", `${lv}단계 전문가 ★★★ ${(e3 * 100).toFixed(0)}% (표 ${Math.round(Lv.expert3 * 100)}% ±10%p)`);
    if (lv > 1 && D[lv - 1]) { if (p > D[lv - 1].pass / D[lv - 1].n + 1e-9) inv++; if (e3 > D[lv - 1].s3 / D[lv - 1].n + 1e-9) invE++; }
  }
  add(inv <= 1, "D", `사람 근사 통과율이 레벨 따라 줄어듦 (역전 ${inv}곳, 1곳까지)`);
  add(invE <= 1, "D", `전문가 ★★★이 레벨 따라 줄어듦 (역전 ${invE}곳, 1곳까지)`);
  // [F] 첫 성공
  if (D[1]) { const f = D[1].first, ok = f.filter(x => x >= 0 && x <= 14).length / f.length; add(ok >= 0.98, "F", `1단계 사람 근사 첫 물건 14초 안 ${(ok * 100).toFixed(0)}% (중앙 ${f.slice().sort((a, b) => a - b)[f.length >> 1].toFixed(1)}초)`); }
  // [E] 꼼수
  const E = {}; jobs.forEach((j, i) => { if (j.f === "E" && res[i] && !res[i].err) (E[j.kind] || (E[j.kind] = {}))[j.lv] = res[i]; });
  for (const [k, name] of CHEATS) {
    const e = E[k]; if (!e) { add(false, "E", `${name} 결과 없음`); continue; }
    const lv = Object.values(e), s3 = lv.reduce((a, x) => a + x.s3, 0), w8 = e[8] ? e[8].win / e[8].n : 1, wins = lv.map(x => x.win);
    let ok = s3 === 0, extra = "";
    if (k === "idle" || k === "line") { ok = ok && wins.every(w => w === 0); extra = ` 통과 ${wins.join("·")}`; }
    else if (k === "random") { ok = ok && lv.every(x => x.win / x.n <= 0.02); extra = ` 통과 ${wins.join("·")}`; }
    else if (k === "wall") { ok = ok && lv.filter(x => x.lv >= 3).every(x => x.win / x.n <= 0.02); extra = ` 통과 ${wins.join("·")}`; }
    else if (k === "rush") { ok = ok && [6, 7, 8].every(l => e[l].win / e[l].n <= 0.2); extra = ` 통과 ${wins.join("·")}`; }
    else if (k === "skip") { ok = ok && wins.every(w => w === 0); extra = ` 계산 ${wins.reduce((a, b) => a + b, 0)}`; }
    else if (k === "chaos") { extra = ` 💥 ${lv.map(x => x.medal).join("·")}`; }
    else if (k === "boost") { const mb = Math.max(...lv.map(x => x.boosts)); ok = ok && mb <= P.BOOST_MAX; extra = ` 부스트 최대 ${mb}회`; }
    if (k !== "rush" && k !== "chaos" && k !== "boost") ok = ok && w8 <= 0.02;
    add(ok, "E", `${name} ×${ST_N}판×${lv.length}단계 ★★★ ${s3}${extra}`);
  }
  // [I] 입자·자국 상한 (화면 쪽)
  for (let i = 0; i < 1000; i++) part(1, 0, 0, 0, 0, 5, 2, "#fff");
  for (let i = 0; i < 500; i++) mark(0, 0, 1, 1, 0.2);
  add(liveParts() <= P.PARTS && marks.length <= P.MARKS, "I", `입자 ${liveParts()}/${P.PARTS} · 타이어 자국 ${marks.length}/${P.MARKS} 상한${JUICE ? "" : " (nojuice: 입자 끔)"}`);
  newVisuals();
  // [J] 오락실 신호 — 실제 판 흐름
  stSignals(add);
  // [K] 화면 3종: 작은 창(iframe)으로 HUD 한 줄·버튼 44px
  stScreens(add, () => {
    const pass = L.filter(x => x.ok).length;
    pre.textContent = `G014 명절 마트 카트 ${VER} 자체 검사 ${JUICE ? "" : "(nojuice) "}— ${((performance.now() - t0) / 1000).toFixed(0)}초\n` + L.map(x => `${x.ok ? "PASS" : "FAIL"}\t[${x.id}] ${x.msg}`).join("\n") + `\n\n${pass}/${L.length}`;
    document.title = `SELFTEST ${pass}/${L.length}`;
  });
}
function stSignals(add) {
  SENT.length = 0;
  const run = (lv, kind, maxT) => { startLevel(lv, { noCard: true }); beginRun(); bot = M.bot(kind, S, 2); while (!S.done && S.t < maxT) { M.step(S, botStep()); S.ev.length = 0; } };
  run(1, "route", 999); onDone();
  const st = SENT.find(x => x.ev === "level_start"), cl = SENT.find(x => x.ev === "level_clear");
  add(st && st.data.level === 1 && st.data.ver === VER, "J", `level_start {level, ver} = ${st ? JSON.stringify(st.data) : "없음"}`);
  const ck = ["level", "sec", "stars", "chaos", "damages", "spills", "medal", "ver"];
  add(cl && ck.every(k => k in cl.data), "J", `level_clear {${ck.join(",")}} = ${cl ? JSON.stringify(cl.data) : "없음"}`);
  SENT.length = 0; run(2, "route", 3); quitRun("quit");
  const f = SENT.find(x => x.ev === "fail");
  add(f && f.data.why === "quit" && ["level", "got", "need", "sec", "ver"].every(k => k in f.data), "J", `fail {level, why, got, need, sec, ver} = ${f ? JSON.stringify(f.data) : "없음"}`);
  SENT.length = 0; startLevel(3, { noCard: true }); beginRun(); quitRun("quit");
  add(!SENT.some(x => x.ev === "fail"), "J", "0초 안 나가기는 fail 안 보냄");
  SENT.length = 0; run(1, "idle", 999); onDone();
  const fc = SENT.find(x => x.ev === "fail");
  add(fc && fc.data.why === "closed" && fc.data.got === 0, "J", `마감 실패 fail why=closed (${fc ? JSON.stringify(fc.data) : "없음"})`);
  SENT.length = 0; lastInput = 0; for (let i = 0; i < 20; i++) noteInput();
  add(SENT.filter(x => x.ev === "input").length === 1, "J", "input 4초에 최대 1번 (20번 눌러 1번)");
  mode = "menu"; S = null; bot = null; $("hud").hidden = true; closeOv();
}
function stScreens(add, done) {
  if (QS.has("noscreens")) { done(); return; }
  const sizes = [[375, 667], [375, 760], [760, 375]], base = location.href.split("?")[0];
  let left = sizes.length;
  const got = {};
  const onMsg = e => { if (e.data && e.data.type === "g014-hud") got[e.data.w + "x" + e.data.h] = e.data; };
  addEventListener("message", onMsg);
  sizes.forEach(([w, h]) => {
    const f = document.createElement("iframe"); f.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;border:0;opacity:0.01;pointer-events:none;z-index:-1`; f.src = base + "?hudcheck&nojuice";
    document.body.appendChild(f);
  });
  let waited = 0;
  const poll = () => {
    waited += 200;
    if (Object.keys(got).length < sizes.length && waited < 15000) { setTimeout(poll, 200); return; }
    removeEventListener("message", onMsg);
    for (const [w, h] of sizes) { const r = got[w + "x" + h]; add(r && r.ok, "K", r ? `${w}×${h} HUD 한 줄 높이 ${r.hudH}px · 목록 ${r.slots}칸 다 보임 ${r.fit} · 버튼 ${r.btn}px · 가장 작은 글자 ${r.minFont}px` : `${w}×${h} 응답 없음`); }
    document.querySelectorAll("iframe").forEach(f => f.remove());
    done();
  };
  setTimeout(poll, 400);
}
// iframe 안: 8단계 HUD를 띄우고 크기를 잰다
if (QS.has("hudcheck")) {
  setTimeout(() => {
    startLevel(8, { noCard: true }); beginRun(); hud(true);
    setTimeout(() => {
      const hd = $("hud").getBoundingClientRect(), list = $("list"), slots = [...list.children], pb = $("pauseBtn").getBoundingClientRect(), tm = $("time").getBoundingClientRect();
      const tops = [list, $("time"), $("pauseBtn")].map(e => e.getBoundingClientRect()).map(r => Math.round(r.top + r.height / 2));
      const oneLine = Math.max(...tops) - Math.min(...tops) <= 4;
      const fit = slots.every(s => { const r = s.getBoundingClientRect(); return r.right <= tm.left + 1 && r.left >= 0; }) && list.scrollWidth <= list.clientWidth + 1 && tm.right <= pb.left + 1 && pb.right <= innerWidth;
      let minFont = 99; document.querySelectorAll("#hud *").forEach(el => { if (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) minFont = Math.min(minFont, parseFloat(getComputedStyle(el).fontSize)); });
      const btn = Math.min(pb.width, pb.height);
      parent.postMessage({ type: "g014-hud", w: innerWidth, h: innerHeight, hudH: Math.round(hd.height), slots: slots.length, fit, btn: Math.round(btn), minFont, ok: oneLine && fit && btn >= 44 && minFont >= 12 && slots.length === 8 }, "*");
    }, 300);
  }, 50);
}
