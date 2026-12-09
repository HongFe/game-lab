// G038 파이트쉽 — 회귀 검사 (고친 버그가 다시 생기지 않았는지)
//   node G038_broadside/game/test/regression.mjs            전부 (약 30초, 헤드리스 크롬 필요)
//   node G038_broadside/game/test/regression.mjs --static   코드 검사만 (1초, 크롬 없이)
// 항목 ID(R01…)는 G038_broadside/regression-checklist.md 와 1:1. 버그를 고치면 둘 다에 항목을 더한다
// 결과: [OK]/[FAIL]/[WARN] 줄 + 마지막 줄 "회귀 OK n · FAIL n · WARN n". FAIL 이 하나라도 있으면 exit 1
//   WARN = 사용자 결정 대기 항목(커밋은 막지 않음, 체크리스트에 사유 기록)
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const gameHtml = path.resolve(here, "../index.html"), srcHtml = path.resolve(here, "../../src/template.html");
const STATIC_ONLY = process.argv.includes("--static");
const out = []; let nOk = 0, nFail = 0, nWarn = 0;
const rec = (id, lvl, name, info) => { out.push(`[${lvl}] ${id} ${name}${info ? " — " + info : ""}`); if (lvl === "OK") nOk++; else if (lvl === "FAIL") nFail++; else nWarn++; };
const ok = (id, c, name, info, warnOnly) => rec(id, c ? "OK" : warnOnly ? "WARN" : "FAIL", name, info);

// ───────── 1) 코드 검사: 고친 줄이 그대로 있는가 (src/template.html 과 빌드된 game/index.html 둘 다) ─────────
const src = fs.readFileSync(srcHtml, "utf8"), built = fs.readFileSync(gameHtml, "utf8");
const both = re => re.test(src) && re.test(built);
ok("R00", src.length > 0 && built.includes("<!-- g3d:start"), "빌드 산출물 존재(game/index.html 에 g3d 블록)");
ok("R03s", both(/function closeShop\(\)[^\n]*\$\("pads"\)\.hidden = false/), "closeShop 이 pads 를 되살림(v1.4 b8ba414)");
ok("R02s", both(/setTimeout\(\(\) => \{ closeShop\(\);[^\n]{0,200}padsOn = true[^\n]{0,80}\}, 1800\)/), "전설 배 구매 1.8초 뒤 상점 닫기 + 패드 강제 복구(v1.5 16b7986 → v1.6)");
ok("R01s", both(/k === "respawn"\) \{ if \(d\.i === meIdx\) \{ SFX\.respawn\(\); if \(!shopOn && \$\("pads"\)\)/), "다시 출항(respawn) 이벤트가 패드를 되살림(v1.6)");
ok("R17s", /legBase: Object\.fromEntries/.test(src) && /LEG_BASE\[k\]/.test(fs.readFileSync(path.resolve(here, "../../src/view3d.js"), "utf8")), "3D: 전용 모델 없는 전설 배는 바탕 함종 모델로(v1.6)");
ok("R05", both(/!best && d < 80\) \{ sh\.dead = 3/), "미니언이 적 기지 80 안에서 소멸(085565f)");
ok("R06", both(/lockedTab/), "부두 PAD 상점은 자기 탭만(lockedTab, 831dd4a)");
ok("R08", (() => { const m = src.match(/HOST_TIMEOUT: (\d+)/); return !!m && +m[1] >= 15; })(), "멀티 HOST_TIMEOUT ≥ 15초(2e3c2e8)", (src.match(/HOST_TIMEOUT: (\d+)/) || [])[1] + "초");
ok("R10", !/#qBar\{[^}]*env\(safe-area-inset-bottom\)/.test(src), "qBar 바닥 위치에 env(safe-area) 큰 값이 끼지 않음(8da8062)",
  "068fe92 가 max(…, env(safe-area-inset-bottom)) 를 되돌려 넣음 — 노치 기기 확인 후 사용자 결정", true);
ok("R12s", both(/QS\.has\("dev"\) \? `<button class="ui-chip g-inf" id="bInf"/), "테스트 크레딧 버튼은 ?dev 일 때만(594b828)");
ok("R13", both(/-webkit-overflow-scrolling:touch/), "상점·화면 iOS 관성 스크롤(1103d45)");
ok("R14", both(/const mains = \[\];/), "상점에서 출전 무기 카드 숨김(085565f)");
ok("R15", both(/LEG\[it\] && LEG\[it\]\.mk && !inMarket\(sh\)/), "비밀 시장 전용 배는 일반 부두에서 '부두'로 잠김(93e31cb)");
ok("R16", both(/class="g-shn"|\.g-shn\{/), "함선 이름 말줄임(.g-shn, 594b828)");

// ───────── 1b) 로직 시뮬: 봇 6척 판 5분 (브라우저 없이, 약 2초) ─────────
{
  const a = built.indexOf("// ── logic:start"), b = built.indexOf("// ── logic:end");
  const api = new Function(built.slice(a, b) + "\nreturn {newMatch,step,botInput,DT};")();
  const ro = []; for (let t = 0; t < 2; t++) for (let k = 0; k < 3; k++) ro.push({ id: "b" + t + k, name: "b", team: t, lo: { s: ["dd", "cr", "bb"][k], w: "gun" }, bot: true, q: .8 });
  const m = api.newMatch(77, ro), mems = [], hist = {}, diedAt = {}; let stuck = 0, where = null, lingering = 0; const sec = Math.round(1 / api.DT);
  for (let n = 0; n < 300 * sec && !m.over; n++) {
    api.step(m, m.ships.map((s, i) => api.botInput(m, s, mems[i] || (mems[i] = {}))), null);
    if (n % sec) continue;
    for (const s of m.ships) {
      if (s.noRespawn && s.dead > 0) { diedAt[s.id] ??= m.t; if (m.t - diedAt[s.id] > 10 && s.dead > .01) lingering++; }
      if (!s.minion || s.dead) continue;
      const h = hist[s.id] || (hist[s.id] = { x: s.x, y: s.y, t: 0 }); h.t = Math.hypot(s.x - h.x, s.y - h.y) < 3 ? h.t + 1 : 0; h.x = s.x; h.y = s.y;
      if (h.t > stuck) { stuck = h.t; where = [Math.round(s.x), Math.round(s.y)]; } }
  }
  ok("R21", stuck <= 3, "미니언(NPC 초계정)이 섬에 3초 넘게 갇히지 않음(v1.7)", `최장 정지 ${stuck}초 @${where}`);
  // R23 토마호크(후드함 두 번째 스킬): 600 떨어진 적에게 날아가 명중
  { const api2 = new Function(built.slice(a, b) + "\nreturn {newMatch,step,setLegend,useSkill2,LSK,DT};")();
    const m2 = api2.newMatch(5, ro), [me, sp] = m2.ships, foe = m2.ships.find(s => s.team === 1);
    api2.setLegend(me, "hood"); const hold = () => m2.ships.forEach(s => { s.vx = s.vy = 0; if (s === me) { s.x = 800; s.y = 2050; } else if (s === sp) { s.x = 760; s.y = 1470; } else if (s === foe) { s.x = 800; s.y = 1450; } else { s.x = s.team ? 1500 : 100; s.y = s.team ? 100 : 2300; } s.inv = 0; });
    hold(); foe.hp = foe.max; const hp0 = foe.hp; me.scd2 = 0; const fired = api2.useSkill2(m2, me, null); let hit = 0, evs = [];
    for (let i = 0; i < 6 / api2.DT && !hit; i++) { api2.step(m2, m2.ships.map(() => ({})), (k, d) => { if (k === "boom" && d.tm) hit = 1; }); hold(); }
    ok("R23", fired && hit && foe.hp < hp0, "토마호크: 600 떨어진 적에게 날아가 명중(v1.7)", `발사 ${fired} · 명중 ${!!hit} · 적 체력 ${Math.round(hp0)}→${Math.round(foe.hp)}`); }
  ok("R22", lingering === 0, "부활 없는 배(미니언·포탑·기함) 잔해가 10초 안에 사라짐(v1.7)", `10초 넘게 남은 잔해·초 ${lingering}`);
}

// ───────── 2) 실제 화면 검사: 헤드리스 크롬, 휴대폰 390×844, 터치로 조종 ─────────
async function runtime() {
  const port = 9800 + Math.floor(Math.random() * 150), prof = fs.mkdtempSync(path.join(os.tmpdir(), "g038-reg-"));
  const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (!fs.existsSync(chrome)) { rec("RT", "WARN", "크롬 없음 → 화면 검사 건너뜀", chrome); return; }
  const ch = spawn(chrome, ["--headless", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  try {
    let tabs; for (let i = 0; i < 60 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
    const ws = new WebSocket(tabs.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
    let id = 0; const pend = {}, errors = [];
    ws.onmessage = e => { const d = JSON.parse(e.data); if (d.id && pend[d.id]) { pend[d.id](d.result || d.error); delete pend[d.id]; }
      if (d.method === "Runtime.exceptionThrown") errors.push((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text); };
    const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
    const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(expr.slice(0, 60) + " → " + (r.exceptionDetails.exception || {}).description); return r.result.value; };
    const touch = (type, x, y) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    // 사람처럼 화면을 끌어 0.7초 조종 → 배가 움직인 거리(월드 단위)
    const dragMove = async () => {
      const p0 = await ev("(()=>{const s=meShip();return s?[s.x,s.y]:null})()"); if (!p0) return -1;
      await touch("touchStart", 195, 640); for (let k = 1; k <= 6; k++) { await touch("touchMove", 195, 640 - k * 15); await sleep(30); }
      await sleep(700); const p1 = await ev("(()=>{const s=meShip();return s?[s.x,s.y]:null})()"); await touch("touchEnd"); await sleep(100);
      return p1 ? Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) : -1; };
    const topAt = "(()=>{const e=document.elementFromPoint(195,600);return e?(e.id||e.className||e.tagName):'none'})()";

    await send("Runtime.enable"); await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await send("Page.navigate", { url: "file://" + gameHtml + "?online=0" }); await sleep(4000);
    const start = async seed => { await ev(`(()=>{startLocal(${seed});introT=0;save.drag=1;})()`); await sleep(1200); };

    // R01 배가 가라앉았다가 다시 나오면 조이스틱이 살아 있다
    await start(9101);
    const base = await dragMove();
    await touch("touchStart", 195, 640); await touch("touchMove", 195, 600);             // 조종하는 도중에
    await ev("(()=>{const s=meShip();s.hp=0;s.dead=1.2;})()"); await sleep(400);         // 격침 → 상점 자동 열림
    const deadShop = await ev("shopOn"); await touch("touchEnd"); await sleep(1600);      // 다시 출항
    const st1 = await ev(`(()=>{const s=meShip();return {dead:s.dead,shop:shopOn,stick:stick.on,mx:stick.mx,mode,top:${topAt}}})()`);
    const after = await dragMove();
    ok("R01", base > 5 && deadShop && st1.dead === 0 && !st1.shop && after > 5, "격침 → 다시 출항 뒤 끌어서 조종됨(조이스틱 복구)",
      `처음 ${base.toFixed(0)} · 격침 중 상점 ${deadShop} · 출항 뒤 상점 ${st1.shop} · 손가락 위 ${st1.top} · 조종 거리 ${after.toFixed(0)}`);

    // R02 중앙 시장에서 전설 배를 산 뒤 1.8초 안에 상점이 닫히고 바로 조종된다
    await start(9102);
    const buy = await ev(`(async()=>{const s=meShip();const mk=MARKETS[1];s.x=mk[0];s.y=mk[1];s.vx=s.vy=0;s.gold=99999;s.inf=1;await new Promise(r=>setTimeout(r,200));
      openShop(false,"ship");shopTab="ship";renderShop();const c=document.querySelector('#shop .sh-card.leg[data-it="bismarck"]:not(.no)')||document.querySelector('#shop .sh-card.leg:not(.no)');
      const it=c&&c.dataset.it;if(c)c.click();await new Promise(r=>setTimeout(r,300));if(c&&!meShip().L&&c.isConnected)c.click();await new Promise(r=>setTimeout(r,300));
      return {it,L:meShip().L||null,shopAt600:shopOn}})()`);
    await sleep(1500);                                                                     // 구매 뒤 약 2.1초
    const st2 = await ev(`({shop:shopOn,pads:$("pads").hidden,top:${topAt}})`);
    const mv2 = await dragMove();
    ok("R02", !!buy.L && buy.shopAt600 && !st2.shop && mv2 > 5, "시장 전설 배 구매 → 1.8초 뒤 상점 닫힘 → 바로 조종됨(v1.5)",
      `산 배 ${buy.L || "없음(" + buy.it + ")"} · 0.6초 상점 ${buy.shopAt600} · 2.1초 상점 ${st2.shop} · 손가락 위 ${st2.top} · 조종 거리 ${mv2.toFixed(0)}`);
    const stale = await ev(`(async()=>{openShop(false,"short");await new Promise(r=>setTimeout(r,100));return shopOn})()`); await ev("closeShop()");
    ok("R02b", stale === true, "다시 연 상점이 남은 1.8초 타이머에 닫히지 않음(열자마자는 열려 있음)", `${stale}`);

    // R03 상점이 열리면 pads 숨김 → 닫으면 다시 보임(부두 안, 살아 있을 때)
    await start(9103);
    const r3 = await ev(`(async()=>{const a=!$("pads").hidden;openShop(false,"short");const b=$("pads").hidden;closeShop();await new Promise(r=>setTimeout(r,150));return {a,b,c:!$("pads").hidden}})()`);
    ok("R03", r3.a && r3.b && r3.c, "상점 열림 = 패드 숨김 · 닫힘 = 패드 복구", JSON.stringify(r3));

    // R09 빠른 구매 바가 패드 버튼과 겹치지 않는다
    const r9 = await ev(`(async()=>{const b=document.querySelector('#pads [data-pad]');if(!b)return {none:1};b.click();await new Promise(r=>setTimeout(r,300));
      const q=$("qBar").getBoundingClientRect(),p=$("pads").getBoundingClientRect();closeQuickBar();return {qb:Math.round(q.bottom),pt:Math.round(p.top),qh:Math.round(q.height)}})()`);
    ok("R09", !r9.none && r9.qh > 0 && r9.qb <= r9.pt + 1, "빠른 구매 바가 패드 줄 위에 있음(068fe92)", JSON.stringify(r9));

    // R12 공개 빌드(?dev 없음) 출전 준비에 테스트 크레딧 버튼 없음
    const r12 = await ev(`(async()=>{mode="menu";loadout();await new Promise(r=>setTimeout(r,300));return !$("bInf")})()`);
    ok("R12", r12, "출전 준비에 테스트 크레딧(∞) 버튼 없음(?dev 아닐 때)");

    // R17 모든 전설 배(새로 추가한 배 포함)가 3D 화면에서 예외 없이 그려진다 — 없으면 구매 즉시 게임 전체가 멈춤
    await start(9117); const e0 = errors.length;
    const legs = await ev("Object.keys(LEG)"), bad = [];
    for (const k of legs) { const n = errors.length; await ev(`(()=>{const s=meShip();s.L=${JSON.stringify(k)};s.dead=0;})()`); await sleep(160); if (errors.length > n) bad.push(k); }
    const alive = await dragMove();
    ok("R17", bad.length === 0 && errors.length === e0 && alive > 5, `전설 배 ${legs.length}척 전부 3D로 그려지고 조종됨`, bad.length ? "멈춤: " + bad.join(",") : `조종 거리 ${alive.toFixed(0)}`);

    ok("R99", errors.length === 0, "회귀 검사 중 콘솔 예외 0", errors.slice(0, 3).join(" | "));
    ws.close();
  } catch (e) { rec("RT", "FAIL", "화면 검사 실행 오류", String(e && e.message || e)); }
  finally { try { ch.kill(); } catch { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch { } }
}
if (!STATIC_ONLY) await runtime();
console.log(out.join("\n"));
console.log(`\n회귀 OK ${nOk} · FAIL ${nFail} · WARN ${nWarn}`);
process.exit(nFail ? 1 : 0);
