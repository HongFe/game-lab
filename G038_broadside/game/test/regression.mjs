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
ok("R02s", both(/setTimeout\(\(\) => \{ if \(ss !== shopSess \|\| !shopOn\) return; closeShop\(\);[^\n]{0,200}padsOn = true[^\n]{0,80}\}, 1800\)/), "전설 배 구매 1.8초 뒤 상점 닫기 + 패드 강제 복구(v1.5 16b7986 → v1.6, v2.1.9 산 그 상점 세션만)");
ok("R01s", both(/k === "respawn"\) \{ if \(d\.i === meIdx\) \{ SFX\.respawn\(\); if \(!shopOn && \$\("pads"\)\)/), "다시 출항(respawn) 이벤트가 패드를 되살림(v1.6)");
{ const v3 = fs.readFileSync(path.resolve(here, "../../src/view3d.js"), "utf8"), m27 = v3.match(/const SEAS = \[([\s\S]*?)\n\];/), n27 = m27 ? (m27[1].match(/^\s*\["/gm) || []).length : 0;
  ok("R27", n27 >= 5 && /G3D\.setSea\(seaIdx\)/.test(src) && /SEA2D\[seaIdx\]/.test(src), "바다 테마 5종 이상 + 판 시작 때 고름(3D·2D 둘 다, v1.9)", `테마 ${n27}종`); }
ok("R29", /IMG_HULL/.test(fs.readFileSync(path.resolve(here, "../../src/view3d.js"), "utf8")) && /function buildImg[\s\S]{0,1600}flatExtrude/.test(fs.readFileSync(path.resolve(here, "../../src/view3d.js"), "utf8")) && fs.existsSync(path.resolve(here, "../../art/topship_hulls.json")), "그림 배 3D: 그림 외곽선으로 선체를 세움(납작한 판 아님, v2.0.2)");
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
  // R47 지시 #166: 참가자 판 = 방장 판 배 수(포탑 4 · 초계정 웨이브 · 지원 전함 · 기함) — 실제 시작 로스터(사람 2)로 상태를 주고받아 확인
  { const api4 = new Function(built.slice(a, b) + "\nreturn {newMatch,step,botInput,DT,encodeSnap,applySnap,viewFromRoster,lerpView,snapOk:typeof snapOk==='function'?snapOk:null};")();
    const r2 = [{ id: "h", name: "h", team: 0, lo: { s: "dd", w: "gun" } }, { id: "c", name: "c", team: 1, lo: { s: "bb", w: "gun" } }];
    const mm = api4.newMatch(31, r2), mem = [], snap = () => { const v = api4.viewFromRoster(r2); api4.applySnap(v, JSON.parse(JSON.stringify(api4.encodeSnap(mm, 1, [])))); return v; };
    const same = v => v.ships.length === mm.ships.length && mm.ships.every((s, i) => v.ships[i] && v.ships[i].id === s.id && !!v.ships[i].tower === !!s.tower && !!v.ships[i].minion === !!s.minion && !!v.ships[i].boss === !!s.boss && v.ships[i].team === s.team && Math.abs(v.ships[i].x - s.x) < 1);
    const v0 = snap(), t0 = same(v0), tw = v0.ships.filter(s => s.tower).length;
    const run = sec => { for (let n = 0; n < sec / api4.DT && !mm.over; n++) api4.step(mm, mm.ships.map((s, i) => i < 2 ? { mx: 0, my: 0 } : api4.botInput(mm, s, mem[i] || (mem[i] = {}))), null); };
    run(41); const v1 = snap(), t1 = same(v1), mn = v1.ships.filter(s => s.minion).length;
    run(150); const v2 = snap(), t2 = same(v2), rb = v2.ships.filter(s => s.boss || /^rf/.test(s.id)).length;
    run(400); const v4 = snap(), t4 = same(v4), late = mm.ships.length;   // Codex 검수: 10분 가까이(후반 100척 넘음)
    const bad = api4.viewFromRoster(r2), sb = JSON.parse(JSON.stringify(api4.encodeSnap(mm, 2, []))); sb.xm.push(["evil", 0, 0, "bb", "gun", 0, 9, 9], ["evil2", 99999, 0, "bb", "gun", 0, 9, 9], [mm.ships[5].id, 6, 0, "bb", "gun", 0, 9, 9]);
    api4.applySnap(bad, sb); const guard = bad.ships[0].id === "h" && bad.ships.length === mm.ships.length && bad.ships.every(Boolean) && bad.ships[6].id === mm.ships[6].id;
    const vA = snap(); vA.ships[7] = { ...vA.ships[7], id: "swap", x: vA.ships[7].x + 300 }; const o2 = api4.viewFromRoster(r2); api4.lerpView(o2, vA, v4, .5); const swap = o2.ships[7].id === v4.ships[7].id && Math.abs(o2.ships[7].x - v4.ships[7].x) < 1;
    const out = api4.viewFromRoster(r2); api4.lerpView(out, v1, v2, .5); const tl = out.ships.length === v2.ships.length && out.ships.every((s, i) => s.id === v2.ships[i].id);
    const v3 = { ...v1, ships: v1.ships.slice() }; api4.lerpView(out, v1, v3, 1); const shrink = out.ships.length === v1.ships.length;
    const M0 = { hostId: "h", lastN: 5, roster: r2 }, good = JSON.parse(JSON.stringify(api4.encodeSnap(mm, 6, []))); good.hid = "h";
    const r51 = !api4.snapOk ? ["없음"] : [api4.snapOk(good, M0), api4.snapOk({ ...good, hid: "x" }, M0), api4.snapOk({ ...good, n: 5 }, M0), api4.snapOk({ ...good, sh: good.sh.slice(0, 1) }, M0), api4.snapOk({ ...good, sh: [[1, 2]].concat(good.sh.slice(1)) }, M0), api4.snapOk({ ...good, pr: null }, M0), api4.snapOk({ ...good, hid: undefined }, M0), api4.snapOk({ ...good, sc: [1] }, M0), api4.snapOk({ ...good, ev: [1, 2] }, M0), api4.snapOk({ ...good, ev: [["hit", "x", 0, 0, 0, 0, "", 0]] }, M0), api4.snapOk({ ...good, sh: [good.sh[0].map((x, j) => j === 0 ? NaN : x)].concat(good.sh.slice(1)) }, M0)];
    ok("R51", r51.join() === "true,false,false,false,false,false,false,false,false,false,false", "참가자: 받은 상태는 보낸 이(방장)·순번·모양을 다 확인한 뒤에만 반영(Codex 재검수)", r51.join());
    ok("R47", t0 && tw === 4 && t1 && mn >= 6 && t2 && rb >= 4 && tl && shrink && t4 && late >= 10 && guard && swap, "온라인 참가자: 로스터 밖 배(포탑·초계정·지원 전함·기함)도 같은 id·팀·역할·위치로 생성, 보간 판도 늘고 줆(v2.6.1 GC로 죽은 배 제거)", JSON.stringify({ t0, tw, t1, mn, t2, rb, tl, shrink, t4, late, guard, swap, n: mm.ships.length, t: Math.round(mm.t) })); }
  // R23 토마호크(후드함 두 번째 스킬): 600 떨어진 적에게 날아가 명중
  { const api2 = new Function(built.slice(a, b) + "\nreturn {newMatch,step,setLegend,useSkill2,LSK,DT};")();
    const m2 = api2.newMatch(5, ro), [me, sp] = m2.ships, foe = m2.ships.find(s => s.team === 1);
    api2.setLegend(me, "hood"); const hold = () => m2.ships.forEach(s => { s.vx = s.vy = 0; if (s === me) { s.x = 800; s.y = 2050; } else if (s === sp) { s.x = 760; s.y = 1470; } else if (s === foe) { s.x = 800; s.y = 1450; } else { s.x = s.team ? 1500 : 100; s.y = s.team ? 100 : 2300; } s.inv = 0; });
    hold(); foe.hp = foe.max; const hp0 = foe.hp; me.scd2 = 0; const fired = api2.useSkill2(m2, me, null); let hit = 0, evs = [];
    for (let i = 0; i < 6 / api2.DT && !hit; i++) { api2.step(m2, m2.ships.map(() => ({})), (k, d) => { if (k === "boom" && d.tm) hit = 1; }); hold(); }
    ok("R23", fired && hit && foe.hp < hp0, "토마호크: 600 떨어진 적에게 날아가 명중(v1.7)", `발사 ${fired} · 명중 ${!!hit} · 적 체력 ${Math.round(hp0)}→${Math.round(foe.hp)}`); }
  // R24 일반 배 8종 필살기(두 번째 스킬): 쓰면 대기 시작 + 실제 효과(적 피해 · 아군 회복 · 잠항)
  { const api3 = new Function(built.slice(a, b) + "\nreturn {newMatch,step,useSkill2,SK2B,SHIP_KEYS,NEW_SHIPS,DT};")(), bad = [], CH = ["ff", "drak", "tri", "hov", "skf"];   // v2.6 skf: zig 돌격은 이동 필요
    for (const k of api3.SHIP_KEYS) {
      const r2 = [{ id: "a", name: "a", team: 0, lo: { s: k, w: "gun" }, bot: true, q: .8 }, { id: "b", name: "b", team: 0, lo: { s: "cr", w: "gun" }, bot: true, q: .8 }, { id: "c", name: "c", team: 1, lo: { s: "bb", w: "gun" }, bot: true, q: .8 }];
      const mm = api3.newMatch(9, r2), [x, al, en] = mm.ships;
      let moved = false; const hold = () => { if (!moved) { x.x = 800; x.y = 1200 + 500; x.a = -Math.PI / 2; x.vx = x.vy = 0; } al.x = 860; al.y = 1720; en.x = 800; en.y = 1700 - (k === "dd" || k === "pt" || k === "bs" || k === "mn" ? 170 : k === "bb" || k === "gcor" ? 150 : 70); en.vx = en.vy = 0; en.inv = 0; en.cd = al.cd = x.cd = 99; };
      hold(); al.hp = al.max * .4; const al0 = al.hp, en0 = en.hp = en.max; x.scd2 = 0;
      const fired = api3.useSkill2(mm, x, null); moved = CH.includes(k); const cdOk = Math.abs(x.scd2 - api3.SK2B[k].cd) < .01, dove = x.dive > 0, blind = en.blind > 0;
      for (let i = 0; i < 3 / api3.DT; i++) { api3.step(mm, mm.ships.map((_, j) => j === 0 && moved ? { mx: 0, my: -1 } : {}), null); hold(); en.cd = al.cd = x.cd = 99; }
      const eff = k === "cr" ? al.hp > al0 + 1 : k === "ss" ? dove : k === "stlth" ? blind : en.hp < en0 - 1;
      if (!(fired && cdOk && eff)) bad.push(`${k}(${api3.SK2B[k].n}: 발사 ${fired} 대기 ${cdOk} 효과 ${eff})`); }
    const b24 = bad.filter(t => !api3.NEW_SHIPS.includes(t.split("(")[0])), b25 = bad.filter(t => api3.NEW_SHIPS.includes(t.split("(")[0])), base = api3.SHIP_KEYS.filter(k => !api3.NEW_SHIPS.includes(k));
    ok("R24", !b24.length, "일반 배 8종 필살기 전부 발동·효과(v1.9)", b24.join(" · ") || base.map(k => api3.SK2B[k].n).join("·"));
    ok("R25", api3.NEW_SHIPS.length === 14 && !b25.length, "v2.0+v2.5 역사·미래·소형 배 14종 필살기 전부 발동·효과", b25.join(" · ") || api3.NEW_SHIPS.map(k => api3.SK2B[k].n).join("·")); }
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
    const start = async seed => { await ev(`(()=>{startLocal(${seed});introT=0;save.drag=1;})()`); await sleep(1200);
      const rd = await ev(`(async()=>{const t0=view.t;for(let i=0;i<60&&view.t<=t0+.05;i++)await new Promise(r=>setTimeout(r,50));return view.t>t0+.05})()`);
      if (!rd) { ok("RS" + seed, false, "판 시작: 3초 안에 판 시계가 움직임(Codex 재검수 — 못 움직이면 그 뒤 검사는 믿을 수 없음)", "판 시계 멈춤"); throw new Error("판 시작 실패 " + seed); } return rd; };   // 판이 실제로 걸음을 시작할 때까지(부하로 프레임이 밀려도)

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
      const it=c&&c.dataset.it;const why0=it?shopCheck(view,meShip(),{k:"buy",it}):"nocard";if(c)c.click();await new Promise(r=>setTimeout(r,120));const pk=shopPick,why1=it?shopCheck(view,meShip(),{k:"buy",it}):"-",bb=document.querySelector('#shop [data-buy]');if(bb)bb.click();const tb=performance.now();let wt=0;while(!meShip().L&&performance.now()-tb<3000)await new Promise(r=>setTimeout(r,30));wt=Math.round(performance.now()-tb);   // 구매가 판에 반영된 순간부터 잰다(부하로 프레임이 밀린 시간은 빼고)
      const shopAtBuy=shopOn;await new Promise(r=>setTimeout(r,500));
      const me=meShip();return {it,L:me.L||null,shopAt600:shopOn&&shopAtBuy,why0,why1,pk,bb:!!bb,wt,d:Math.round(Math.hypot(me.x-mk[0],me.y-mk[1])),t:view.t}})()`);
    await sleep(1500);                                                                     // 반영 뒤 약 2.0초
    const st2 = await ev(`({shop:shopOn,pads:$("pads").hidden,top:${topAt}})`);
    const mv2 = await dragMove();
    ok("R02", buy.L === buy.it && buy.wt < 3000 && buy.shopAt600 && !st2.shop && mv2 > 5, "시장 전설 배 구매 → 1.8초 뒤 상점 닫힘 → 바로 조종됨(v1.5)",
      `반영 ${buy.wt}ms · 산 배 ${buy.L || "없음(" + buy.it + " · 확인 " + buy.why0 + "/" + buy.why1 + " · 선택 " + buy.pk + " · 구매버튼 " + buy.bb + " · 시장까지 " + buy.d + " · t " + buy.t + ")"} · 0.6초 상점 ${buy.shopAt600} · 2.1초 상점 ${st2.shop} · 손가락 위 ${st2.top} · 조종 거리 ${mv2.toFixed(0)}`);
    await start(9103);   // R02b: 전설 배를 사고 1.8초 닫기 타이머가 살아 있을 때 상점을 닫았다 다시 열면, 타이머 기한이 지나도 새 상점은 열려 있어야 한다(Codex 재검수 3)
    const stale = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const s=meShip();const mk=MARKETS[1];s.x=mk[0];s.y=mk[1];s.vx=s.vy=0;s.gold=99999;s.inf=1;await W(200);openShop(false,"ship");shopTab="ship";renderShop();
      const c=document.querySelector('#shop .sh-card.leg:not(.no)');if(!c)return "카드 없음";c.click();await W(100);const bb=document.querySelector('#shop [data-buy]');if(!bb)return "구매 버튼 없음";bb.click();const t=performance.now();while(!meShip().L&&performance.now()-t<3000)await W(30);if(!meShip().L)return "구매 안 됨";
      await W(500);closeShop();openShop(false,"short");await W(1800);const on=shopOn;closeShop();return on})()`);
    ok("R02b", stale === true, "전설 배 구매 뒤 1.8초 타이머가 살아 있을 때 다시 연 상점이 기한이 지나도 열려 있음", `${stale}`);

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

    // R26 v2.0 그림 배 8종: 출전 준비 목록에 그림으로 보이고, 3D 화면에서 그림 판으로 예외 없이 그려진다
    { const n0 = errors.length;
      const pick = await ev(`(async()=>{mode="menu";loadout();await new Promise(r=>setTimeout(r,400));const im=[...document.querySelectorAll('#box .lo-row .lo-th img')],lk=document.querySelector('#box .lo-row[data-lock]'),s0=save.lo.s;lk&&lk.click();
        return {rows:document.querySelectorAll('#box .lo-row[data-s]').length,img:im.length,ok:im.filter(x=>x.complete&&x.naturalWidth>0).length,open:document.querySelectorAll('#box .lo-row[data-s]:not([data-lock])').length,locked:document.querySelectorAll('#box .lo-row[data-lock]').length,lockHeld:save.lo.s===s0}})()`);
      await start(9126); const ks = await ev("NEW_SHIPS"), bad26 = [];
      for (const k of ks) { const n = errors.length; const hasArt = await ev(`!!ART_URL[SHIPS[${JSON.stringify(k)}].img]`);
        await ev(`(()=>{const s=meShip();s.L=null;s.s=${JSON.stringify(k)};s.dead=0;})()`); await sleep(160);
        if (errors.length > n || (hasArt && !(await ev(`!!shipImgOk(${JSON.stringify(k)})`)))) bad26.push(k); }   // v2.6 ART_URL에 없는 소형함은 절차 모델 — 그림 검사 건너뜀
      ok("R26", pick.img === 4 && pick.ok === 4 && pick.rows === 4 && pick.open === 4 && pick.locked === 0 && !bad26.length && errors.length === n0, "함선 카드 4척 전부 열림(v2.1 dd·ff·bb·ss) · 그림 로드 + 그림 배 오류 없음", JSON.stringify(pick) + (bad26.length ? " 실패 " + bad26.join(",") : "")); }

    // R28 판을 다시 시작해도 지난 판의 배 모델이 남지 않는다(지난 판에 미니언·포탑·기함으로 배가 더 많았을 때 — 2026-12-09 사용자 신고 '선박 중복')
    { await start(9128); const r28 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();for(let k=0;k<4;k++){const c=JSON.parse(JSON.stringify(m.ships[1]));c.i=m.ships.length;c.x=me.x+60*(k+1);c.y=me.y-80;c.dead=0;m.ships.push(c);}await W(500);
        const before=m.ships.length;startLocal(9129);introT=0;cineOn=false;$("game").classList.remove("cine");$("vs").hidden=true;$("cine").hidden=true;await W(900);return {before,now:m.ships.length,stale:G3D.liveShips(m.ships.length)}})()`);
      ok("R28", r28.before > r28.now && r28.stale === 0, "다시 시작해도 지난 판 배 모델이 화면에 남지 않음(v2.0.2)", JSON.stringify(r28)); }

    // R30 시작 함선 = 구축함·호위함·전함·잠수함 4척, 모두 무료 개방 (v2.1 사용자 요청 — v2.0.3 의 갈레온 등 4척 무료 + 메달 구매를 대체)
    { const r30 = await ev(`(async()=>{mode="menu";loadout();await new Promise(r=>setTimeout(r,300));return {pick:PICK_SHIPS.join(","),open:[...document.querySelectorAll('#box .lo-row[data-s]:not([data-lock])')].map(b=>b.dataset.s).join(","),lock:document.querySelectorAll('#box .lo-row[data-lock]').length}})()`);
      ok("R30", r30.pick === "dd,ff,bb,ss" && r30.open === "dd,ff,bb,ss" && r30.lock === 0, "시작 함선 dd·ff·bb·ss 4척 모두 무료(v2.1)", JSON.stringify(r30)); }
    // R31 점령 구역 원(등대·거점·중앙 보급)을 그리지 않음 — 점령 규칙은 그대로
    { const r31 = await ev(`ZONE_RINGS === false && typeof POST.r === "number" && typeof FORT.cap === "number"`); ok("R31", r31, "점령 구역 원 끔(ZONE_RINGS=false), 점령 반경 값은 유지"); }
    // R32 v2.1 GLB 3D 통합: 그림 배 9척 + 구축함·전함이 Higgsfield 3D 모델로 그려짐(없으면 v2.0.3 기울인 그림 갑판으로 대체)
    { await start(9132); await ev(`(()=>{const s=meShip();s.L=null;s.s="gal";s.dead=0;})()`); await sleep(400); const hf = await ev("G3D.hfShips()"), tl = await ev("G3D.imgTilt()");
      ok("R32", hf.length === 11 && tl == null, "GLB 3D 모델 11척(그림 판 대신), 갈레온 판 기울임 없음 = 3D 모델 사용", hf.join(",")); }
    // R33 항공모함(cv): 출전 목록에 있고 잠김·1400 메달, 체력 최고·속도 최저, 함재기 스킬 (지시 #162)
    { const r33 = await ev(`(()=>{const P=["gal","drak","tri","junk","gbk","gcor","dd","bb","stlth","rg","cv"].map(k=>SHIPS[k]);return {inPick:PICK_SHIPS.includes("cv"),open:PICK_OPEN.has("cv"),price:SHIP_PRICE.cv,hpTop:Math.max(...P.map(x=>x.hp))===SHIPS.cv.hp,spdLow:Math.min(...P.map(x=>x.spd))===SHIPS.cv.spd,sk:SHIPS.cv.sk,sk2:SK2B.cv&&SK2B.cv.sk,img:!!shipImgOk("cv")}})()`);
      ok("R33", !r33.open && r33.price === 1400 && r33.hpTop && r33.spdLow && r33.sk === "jets" && r33.sk2 === "swarm2" && r33.img, "항공모함: 1400 메달 · 체력 최고 · 속도 최저 · 함재기 출격/대공습 (v2.1 부터 출전 목록에는 없음)", JSON.stringify(r33)); }
    // R34 포격 폭발·어뢰 물기둥이 그림 이펙트로 뜸(2D 캔버스 목록 + 3D 스프라이트)
    { await start(9134); const r34 = await ev(`(async()=>{const me=meShip();onEv("boom",{k:"gun",d:2,x:me.x+40,y:me.y-60});onEv("boom",{k:"torp",x:me.x-40,y:me.y-60});const ks=fx.cards.map(q=>q.k).sort().join(",");await new Promise(r=>setTimeout(r,120));return {ks,art:!!(ART_URL.fx_boom&&ART_URL.fx_splash)}})()`);
      ok("R34", r34.art && r34.ks.includes("fx_boom") && r34.ks.includes("fx_splash"), "포격 = fx_boom · 어뢰 = fx_splash 그림 이펙트(v2.0.4)", JSON.stringify(r34)); }

    // R35 그림 배 포탑(지시 #164): 레일건함 = 포탑 1개, 가까운 적 쪽으로 돎(3D) + 2D 표 값
    { await start(9135); const r35 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const s=meShip();s.L=null;s.s="rg";s.dead=0;s.a=0;const e=m.ships.find(o=>o.team!==s.team);m.ships.forEach(o=>{if(o.team!==s.team&&o!==e)o.dead=9;});e.dead=0;e.dive=0;e.x=s.x;e.y=s.y+200;await W(300);
        const want=+(-(Math.atan2(e.y-s.y,e.x-s.x)-s.a)).toFixed(2),t=G3D.imgTurs();return {t,want,ta:+turAim(s).toFixed(2),tab:IMG_TUR.v2_battleship.length+","+IMG_TUR.v2_destroyer.length+","+IMG_TUR.v2_railgun.length,none:["v2_galleon","v2_trireme","v2_junk","v2_drakkar","v2_carrier"].every(k=>!IMG_TUR[k])}})()`);
      ok("R35", r35.tab === "3,1,1" && r35.none && Math.abs(Math.abs(r35.ta) - Math.abs(r35.want)) < .05 && (r35.t == null || (r35.t.n === 1 && Math.abs(Math.abs(r35.t.rz) - Math.abs(r35.ta)) < .35)), "그림 배 포탑 표(2D·그림 판 대체용): 레일건 1 · 전함 3 · 구축함 1, 범선·항모 없음, 가까운 적 쪽 조준(v2.0.6 · v2.1 GLB 모델은 자체 포탑)", JSON.stringify(r35)); }

    // R36 예전 저장값(목록에서 빠진 배 gal·구매한 gbk·변형)이 남아 있어도 출전 목록 안의 배로 옮겨지고 선택 표시가 있음 (Codex 검수 v2.1)
    { const r36 = await ev(`(async()=>{const out=[];for(const [s,v,sh] of [["gal",0,{}],["gbk",0,{gbk:1}],["dd",1,{}]]){save.lo.s=s;save.lo.v=v;save.ships=sh;mode="menu";loadout();await new Promise(r=>setTimeout(r,200));out.push(save.lo.s+(save.lo.v?"V":"")+":"+!!document.querySelector('#box .lo-row[data-s][aria-pressed="true"]'));}save.ships={};save.lo.s="dd";save.lo.v=0;persist();return out.join(",")})()`);
      ok("R36", r36 === "dd:true,dd:true,dd:true", "목록 밖 예전 저장 배 → 출전 목록 첫 배(dd)로 이관, 선택 표시 있음", r36); }

    // R37 장갑 단계: Lv.1 에서 Lv.3 카드를 눌러도 Lv.2 가 사지지 않음(카드 단계 = 요청 단계, 로직도 현재+1 만) — P1-A
    { await start(9137); const r37 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();me.inf=0;me.gold=2000;me.hull=1;openShop(false,"hull");shopTab="hull";renderShop();await W(80);
        const c3=document.querySelector('#shop .sh-card[data-it="hull3"]');c3&&c3.click();await W(60);const b=document.querySelector('#shop [data-buy]');b&&b.click();await W(400);const h1=me.hull;
        const lg=[shopDo(m,me,{k:"buy",it:"hull",lv:3}),me.hull];closeShop();return {h1,lg:lg.join(":")}})()`);
      ok("R37", r37.h1 === 1 && r37.lg === "seq:1", "Lv.1 에서 Lv.3 카드 → 구매 안 됨(UI) · 로직 lv:3 요청 거부(seq)", JSON.stringify(r37)); }
    // R38~R41 보급소 구매 흐름(P1-B): 카드 = 선택 → 비교 패널 → 구매 버튼, 교체 차감 한 줄, 성공 연출(크레딧 감소 → 슬롯 점등 → 장착음)
    { await start(9138);
      const r38 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();me.inf=0;me.gold=1000;me.sec=null;openShop(false,"mid");shopTab="mid";renderShop();await W(80);
        const c=document.querySelector('#shop .sh-card[data-it="mg"]');c.click();await W(250);const g1=me.gold,sec1=me.sec,panel=!!document.querySelector('#shop .sh-cmp [data-buy]'),txt=(document.querySelector('#shop .sh-cmp')||{}).textContent||"";
        document.querySelector('#shop [data-buy]').click();await W(260);const anim=!!goldAnim;await W(300);const lit=!!document.querySelector('#shop .sh-slot.lit');await W(400);return {g1,sec1,panel,txt,sec:me.sec,spent:1000-me.gold,anim,lit}})()`);
      ok("R38", Math.abs(r38.g1 - 1000) < 5 && r38.sec1 === null && r38.panel && r38.sec === "mg" && r38.spent > 0 && r38.anim && r38.lit, "첫 구매: 카드 한 번은 선택만(비교 패널+구매 버튼), 구매 → 크레딧 감소 연출 + 슬롯 점등", JSON.stringify(r38));
      const r39 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();me.inf=0;me.gold=1000;openShop(false,"long");shopTab="long";renderShop();await W(80);
        const c=document.querySelector('#shop .sh-card[data-it="arc"]');c.click();await W(120);const txt=(document.querySelector('#shop .sh-cmp')||{}).textContent||"",q=buyQuote(me,{k:"buy",it:"arc"});
        document.querySelector('#shop [data-buy]').click();await W(400);return {txt,net:q.net,refund:q.refund,cost:q.cost,sec:me.sec,spent:1000-me.gold}})()`);
      ok("R39", r39.sec === "arc" && r39.refund > 0 && r39.txt.includes("매각 " + r39.refund) && r39.txt.includes(r39.net + " 차감") && Math.abs(r39.spent - r39.net) < 4, "보조 무기 교체: 결제 전 「새 값 − 매각 = 차감」 한 줄, 실제 차감 = 표시값", JSON.stringify(r39));
      const r40 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();me.inf=0;me.gold=1000;me.hull=1;openShop(false,"hull");shopTab="hull";renderShop();await W(80);
        document.querySelector('#shop .sh-card[data-it="hull2"]').click();await W(80);document.querySelector('#shop [data-buy]').click();await W(400);return me.hull})()`);
      ok("R40", r40 === 2, "선체 강화: Lv.2 카드 선택 → 구매 → Lv.2", "Lv." + r40);
      await ev("closeShop()"); await sleep(150); const sh41 = await ev(`({on:shopOn,pads:!$("pads").hidden})`), mv41 = await dragMove();
      ok("R41", !sh41.on && sh41.pads && mv41 > 5, "상점 닫은 직후 조종 복귀(패드 보임·드래그로 이동)", JSON.stringify(sh41) + " 이동 " + mv41.toFixed(0)); }

    // R42~R44 Codex 검수(v2.1.3): 장갑 lv 필수 · 전설 배 견적 = 실제 차감(자동 매각 포함) · 선택/연출 상태 초기화
    { await start(9142); const r42 = await ev(`(()=>{const me=meShip();me.inf=0;me.gold=5000;me.hull=1;return [shopCheck(view,me,{k:"buy",it:"hull"}),shopCheck(view,me,{k:"buy",it:"hull",lv:"2"}),shopCheck(view,me,{k:"buy",it:"hull",lv:1}),shopCheck(view,me,{k:"buy",it:"hull",lv:2})].join(",")})()`);
      ok("R42", r42 === "seq,seq,dup,", "장갑 사기: 단계 없음·문자열 → 거부(seq), 지난 단계 → dup, 현재+1 만 됨", r42);
      const r43 = await ev(`(()=>{const me=meShip();me.inf=0;me.hull=1;me.L=null;const k=LEG_KEYS.find(x=>!LEG[x].ws&&!LEG[x].mk&&LEG[x].slot<2)||LEG_KEYS.find(x=>!LEG[x].mk);me.gold=LEG[k].cost+50;me.sec="mg";me.mods=MOD_KEYS.slice(0,slotsOf(me));const a={k:"buy",it:k},q=buyQuote(me,a),g0=me.gold,why=shopDo(m,me,a);return {k,why,net:q.net,real:Math.round(g0-me.gold),old:q.old}})()`);
      ok("R43", r43.why === "" && Math.abs(r43.net - r43.real) < 1, "전설 배 견적(배 보상 + 자동 매각 보조 무기·넘친 모듈) = 실제 차감", JSON.stringify(r43));
      await start(9144); const r44 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();me.inf=0;me.gold=1000;me.sec=null;openShop(false,"mid");shopTab="mid";renderShop();await W(60);document.querySelector('#shop .sh-card[data-it="mg"]').click();await W(60);const p1=shopPick;
        const go=document.querySelector('#shop [data-go]');go&&go.click();await W(60);const p2=shopPick;goldAnim={from:900,to:800,v:850,t0:performance.now()};buyFx={it:"mg",g0:900};closeShop();startLocal(9143);introT=0;await W(100);return {p1,p2,ga:goldAnim,bf:buyFx,pk:shopPick}})()`);
      ok("R44", r44.p1 === "mg" && r44.p2 === null && r44.ga === null && r44.bf === null && r44.pk === null, "칸 눌러 탭 이동 → 선택 취소 · 새 판 → 크레딧 연출·구매 대기 초기화", JSON.stringify(r44)); }

    // R45~R46 지시 #169 완료 기준: 상점 카드 글 요소 ≤5 · 목록에 전체 상성표 없음 · 배 타일 실루엣 ≥60% · 상세(스킬 카드 2 · 막대 3)
    const cmpH = async () => ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();me.inf=0;me.gold=1000;me.sec="mg";openShop(false,"long");shopTab="long";renderShop();await W(80);const c=document.querySelector('#shop .sh-card'),card=Math.round(c.getBoundingClientRect().height);c.click();await W(80);const g=()=>Math.round(document.querySelector('#shop .sh-grid').getBoundingClientRect().height);const a=g();document.querySelector('#shop [data-cmpd]').click();await W(80);const b=g();closeShop();openShop(false,"long");await W(50);document.querySelector('#shop .sh-card').click();await W(80);const re=!!document.querySelector('#shop .cm-d');document.querySelector('#shop [data-cmpd]').click();await W(60);const cs=document.querySelectorAll('#shop .sh-card');cs[1]&&cs[1].click();await W(60);const re2=!!document.querySelector('#shop .cm-d');closeShop();return {card,fold:a,open:b,re,re2}})()`);
    await send("Emulation.setDeviceMetricsOverride", { width: 375, height: 667, deviceScaleFactor: 2, mobile: true }); await start(9149); const h667 = await cmpH();
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await start(9150); const h844 = await cmpH();
    ok("R52", [h667, h844].every(h => h.fold >= h.card * 1.5 && h.open >= h.card && !h.re && !h.re2), "비교 패널 375×667 · 390×844: 펴도 카드 한 장 이상 보임 · 닫았다 다시 고르면 상세 접힘(Codex 재검수)", JSON.stringify({ h667, h844 }));
    { await start(9145); const r45 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));const me=meShip();me.inf=0;me.gold=1000;me.sec="mg";openShop(false,"long");shopTab="long";renderShop();await W(80);
        const cs=[...document.querySelectorAll('#shop .sh-card')];const n=cs.map(c=>[...c.querySelectorAll('b,.ln,.pr,.df,.mu,.g-sym')].filter(e=>e.textContent.trim()).length);const sym=cs.filter(c=>c.querySelector('.g-sym')).length;
        cs[0].click();await W(80);const g=()=>Math.round(document.querySelector('#shop .sh-grid').getBoundingClientRect().height);const fold=!document.querySelector('#shop .sh-cmp .cm-d'),gh0=g();
        const md=document.querySelector('#shop [data-cmpd]');md&&md.click();await W(80);const det=!!document.querySelector('#shop .sh-cmp .cm-d .g-sym, #shop .sh-cmp .cm-d table'),gh1=g();
        closeShop();return {n,max:Math.max(...n),sym,det,fold,gh0,gh1}})()`);
      ok("R45", r45.max <= 5 && r45.sym === 0 && r45.det, "상점 카드: 글 요소 ≤5 · 목록엔 상성표 없음 · 선택 → 상세 펴면 표·상성", JSON.stringify(r45));
      ok("R49", r45.fold && r45.gh0 >= 120 && r45.gh1 >= 60, "390px 비교 패널: 상세는 기본 접힘, 열어도 무기 목록이 남아 다른 카드 비교 가능(Codex 재검수)", `접힘 ${r45.fold} · 목록 높이 접힘 ${r45.gh0}px · 폄 ${r45.gh1}px`);
      const r50 = await ev(`(()=>{const me=meShip();const heal=SUB_KEYS.find(k=>SUBW[k].heal&&SUBW[k].dmg==null),dmg=SUB_KEYS.find(k=>SUBW[k].dmg!=null&&!SUBW[k].heal);if(!heal||!dmg)return {skip:1};me.sec=dmg;const h=cmpDetail(me,heal),d=document.createElement('div');d.innerHTML=h;const row=[...d.querySelectorAll('.cm-tb tr')].find(r=>r.children[0].textContent==="회복");return {heal,dmg,cur:row?row.children[1].textContent:"없음"}})()`);
      ok("R50", r50.skip || r50.cur === "—", "비교 표: 항목이 다르면(피해 → 회복) 지금 무기 칸은 —", JSON.stringify(r50));
      const r46 = await ev(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));mode="menu";loadout();await W(300);const ts=[...document.querySelectorAll('#box .lo-row')];
        const fr=ts.map(t=>{const th=t.querySelector('.lo-th');return th.offsetWidth*th.offsetHeight/(t.offsetWidth*t.offsetHeight)});const txt=ts.map(t=>[...t.querySelectorAll('b,.lo-role,.lo-st,.lo-tr,.lo-bar')].length);
        const sk=document.querySelectorAll('#box .lo-det .lo-skc').length,bars=document.querySelectorAll('#box .lo-det .lo-bar').length,nx=!!document.querySelector('#box .lo-det .lo-nx');
        const other=ts.find(t=>t.dataset.s!==save.lo.s&&!t.dataset.lock);other&&other.click();await W(100);const arrow=document.querySelectorAll('#box .lo-det .up, #box .lo-det .dn').length;menu();return {fr:Math.min(...fr).toFixed(2),txt:Math.max(...txt),sk,bars,nx,arrow}})()`);
      ok("R46", +r46.fr >= .6 && r46.txt <= 5 && r46.sk === 2 && r46.bars === 3 && r46.nx && r46.arrow >= 1, "배 고르기: 실루엣 ≥60% · 타일 글 ≤5 · 상세 스킬 카드 2 · 체력/속도/화력 · 다음 해금 · 바꾸면 ▲▼", JSON.stringify(r46)); }

    // R48 Codex 검수(v2.1.6): 장갑 카드 ▲▼ = 쌓인 보너스 차이(Lv2→Lv3 체력 +6%), 회복 무기는 '회복', 없는 값은 비교 안 함
    { await start(9148); const r48 = await ev(`(()=>{const me=meShip();me.hull=2;const h=diffLine(me,"hull3");me.hull=1;const heal=SUB_KEYS.find(k=>SUBW[k].heal&&SUBW[k].dmg==null);const st=heal?wStats(SUBW[heal]):[];return {h,heal,lb:st.map(x=>x[0]+":"+x[1]).join(",")}})()`);
      ok("R48", /체력 ▲\+6%/.test(r48.h) && !/▼/.test(r48.h) && (!r48.heal || (/회복:/.test(r48.lb) && !/피해:/.test(r48.lb))), "상점 ▲▼: 장갑은 쌓인 보너스 차이 · 회복 무기는 회복 · 없는 값은 비교 안 함", JSON.stringify(r48)); }

    ok("R99", errors.length === 0, "회귀 검사 중 콘솔 예외 0", errors.slice(0, 3).join(" | "));
    ws.close();
  } catch (e) { rec("RT", "FAIL", "화면 검사 실행 오류", String(e && e.message || e)); }
  finally { try { ch.kill(); } catch { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch { } }
}
if (!STATIC_ONLY) await runtime();
console.log(out.join("\n"));
console.log(`\n회귀 OK ${nOk} · FAIL ${nFail} · WARN ${nWarn}`);
process.exit(nFail ? 1 : 0);
