// G040 v2 빌드: src/view2d.js(2D 캔버스 화면) + src/logic.js(판 규칙) + art/(그림, base64) 를 src/template.html 에 넣어 game/index.html 하나를 만든다
//   node G040_ember-raid/build.mjs                      (의존성 없음 — three.js·esbuild 안 씀)
//   node G040_ember-raid/build.mjs --import art/stage1_src  원본 PNG(git 밖) → 배경 지우기·크기 줄이기·발 맞추기·WebP(art/stage1/) + art/manifest.json 다시 쓴 뒤 빌드 (art_import.py, 설정 art/import.json)
//   ART_DIR=… OUT=… node build.mjs                      다른 그림 폴더·출력으로 (시험용)
// 공용 블록(nhc-feel · nhc-shared · nhc-ui-kit)은 tools/*.py 가 game/index.html 에 넣은 최신본을 그대로 옮겨 온다(손으로 고치지 않음)
// 그림: art/manifest.json 이 가리키는 WebP/PNG 만 넣는다(규격 art/ART_SPEC.md). 없으면 화면이 코드로 칠한 자리표시 그림을 쓴다
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";
const here = path.dirname(fileURLToPath(import.meta.url)), out = process.env.OUT ? path.resolve(process.env.OUT) : path.join(here, "game/index.html");
const artDir = process.env.ART_DIR ? path.resolve(process.env.ART_DIR) : path.join(here, "art");
const ai = process.argv.indexOf("--import"); if (ai >= 0) { const dir = path.resolve(process.cwd(), process.argv[ai + 1] || path.join(artDir, "stage1_src")); const r = spawnSync("python3", [path.join(here, "art_import.py"), dir], { stdio: "inherit" }); if (r.status !== 0) process.exit(r.status || 1); }
const esc = s => s.replace(/<\/script/gi, "<\\/script");
const logic = esc(fs.readFileSync(path.join(here, "src/logic.js"), "utf8"));
const view = esc(fs.readFileSync(path.join(here, "src/view2d.js"), "utf8"));
// 그림 묶기
const manPath = path.join(artDir, "manifest.json");
let artJs = "window.G040_ART=null;", nImg = 0, artBytes = 0;
if (fs.existsSync(manPath)) {
  const man = JSON.parse(fs.readFileSync(manPath, "utf8")), files = new Set();
  const walk = o => { if (!o || typeof o !== "object") return; for (const k in o) { const v = o[k]; if (typeof v === "string" && /\.(png|webp)$/.test(v)) files.add(v); else if (k === "file" && typeof v === "string") files.add(v); else walk(v); } };
  walk(man);
  const img = {};
  for (const f of files) { const p = path.join(artDir, f); if (!fs.existsSync(p)) { console.warn("없는 그림:", f); continue; } const b = fs.readFileSync(p); img[f] = `data:image/${f.endsWith(".webp") ? "webp" : "png"};base64,` + b.toString("base64"); nImg++; artBytes += b.length; }
  artJs = `window.G040_ART=${JSON.stringify({ manifest: man, img })};`;
}
let html = fs.readFileSync(path.join(here, "src/template.html"), "utf8");
const keepFrom = fs.existsSync(out) ? out : path.join(here, "game/index.html");
if (fs.existsSync(keepFrom)) { const cur = fs.readFileSync(keepFrom, "utf8");
  for (const k of ["nhc-feel", "nhc-shared", "nhc-ui-kit"]) { const a = `<!-- ${k}:start -->`, b = `<!-- ${k}:end -->`, i = cur.indexOf(a), j = cur.indexOf(b), ti = html.indexOf(a), tj = html.indexOf(b);
    if (i >= 0 && j > i && ti >= 0 && tj > ti) html = html.slice(0, ti) + cur.slice(i, j) + html.slice(tj); } }
for (const k of ["<!-- view -->", "<!-- logic -->"]) if (!html.includes(k)) throw new Error(`template 에 ${k} 자리 없음`);
html = html.replace("<!-- logic -->", () => `<!-- logic (자동 생성: src/logic.js — 직접 고치지 않음) -->\n<script>\n"use strict";\n${logic}</script>`);
html = html.replace("<!-- view -->", () => `<!-- view:start (자동 생성: node build.mjs — src/view2d.js · art/) -->\n<script>${esc(artJs)}</script>\n<script>${view}</script>\n<!-- view:end -->`);
fs.writeFileSync(out, html);
console.log(`game/index.html ${(html.length / 1024).toFixed(0)}KB (화면 ${(view.length / 1024).toFixed(0)}KB · 판 규칙 ${(logic.length / 1024).toFixed(0)}KB · 그림 ${nImg}장 ${(artBytes / 1024).toFixed(0)}KB)`);
