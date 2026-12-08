// 폰 화면 실측 스크린샷 + 콘솔 오류 수집 (헤드리스 크롬 DevTools 프로토콜, 의존성 없음 · node 22+)
//   node tools/shot.mjs <url> <out.png> [폭=390] [높이=844] [--wait=3000] [--eval="JS 식"] [--click=x,y ...] [--land]
// 왜: macOS 헤드리스 크롬은 --window-size=390,844 를 줘도 화면을 500×757로 그리고 잘라 저장한다(2026-12-08 #143 확인)
//     → 기기 에뮬레이션(Emulation.setDeviceMetricsOverride)으로 실제 폭에서 그린다
// 결과: 첫 줄 JSON {vw, vh, errors:[...], eval:값}
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const args = process.argv.slice(2), pos = args.filter(a => !a.startsWith("--")), opt = k => (args.find(a => a.startsWith(`--${k}=`)) || "").slice(k.length + 3);
const [url, out, W = "390", H = "844"] = pos;
if (!url || !out) { console.error("사용: node tools/shot.mjs <url> <out.png> [폭] [높이] [--wait=ms] [--eval=식] [--click=x,y]"); process.exit(2); }
const wait = +(opt("wait") || 3000), port = 9300 + Math.floor(Math.random() * 500);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), "nhc-shot-"));
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ch = spawn(chrome, ["--headless", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--no-first-run", "--mute-audio", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const done = code => { try { ch.kill(); } catch (e) { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { } process.exit(code); };
try {
  let tabs; for (let i = 0; i < 60 && !tabs; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
  const ws = new WebSocket(tabs.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}, errors = [];
  ws.onmessage = e => { const d = JSON.parse(e.data); if (d.id && pend[d.id]) { pend[d.id](d.result || d.error); delete pend[d.id]; }
    if (d.method === "Runtime.exceptionThrown") errors.push((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map(a => a.value || a.description).join(" ")); };
  const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
  const land = args.includes("--land");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 2, mobile: true, screenOrientation: land ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Page.enable"); await send("Page.navigate", { url }); await sleep(wait);
  for (const c of args.filter(a => a.startsWith("--click="))) { const [x, y] = c.slice(8).split(",").map(Number);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); await sleep(+(opt("gap") || 600)); }
  const ex = opt("eval"); let val = null;
  if (ex) { const r = await send("Runtime.evaluate", { expression: ex, returnByValue: true, awaitPromise: true }); val = r.result ? r.result.value : r; }
  const vw = await send("Runtime.evaluate", { expression: "[innerWidth,innerHeight]", returnByValue: true });
  const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(out, Buffer.from(s.data, "base64"));
  console.log(JSON.stringify({ vw: vw.result.value[0], vh: vw.result.value[1], errors, eval: val }));
  ws.close(); done(0);
} catch (e) { console.error(e); done(1); }
