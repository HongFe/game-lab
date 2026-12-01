// G040 빌드: src/view.js(three.js r158, MIT)를 esbuild 로 묶고 src/logic.js(판 규칙, DOM 없음)와 함께 src/template.html 에 넣어 game/index.html 하나를 만든다
//   node G040_ember-raid/build.mjs      (의존성: tools/js 에서 npm install — three 0.158.0 · esbuild 0.19.12 고정)
// 공용 블록(nhc-feel · nhc-shared · nhc-ui-kit)은 tools/*.py 가 game/index.html 에 넣은 최신본을 그대로 옮겨 온다(손으로 고치지 않음)
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), tools = path.resolve(here, "../tools/js");
const esbuild = createRequire(path.join(tools, "package.json"))("esbuild");
const out = path.join(here, "game/index.html");
const r = await esbuild.build({ entryPoints: [path.join(here, "src/view.js")], bundle: true, minify: true, format: "iife", write: false, target: "es2020", nodePaths: [path.join(tools, "node_modules")], legalComments: "none",
  banner: { js: "/*! three.js r158 | MIT License | Copyright © 2010-2023 three.js authors | https://github.com/mrdoob/three.js */" } });
const code = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const logic = fs.readFileSync(path.join(here, "src/logic.js"), "utf8").replace(/<\/script/gi, "<\\/script");
let html = fs.readFileSync(path.join(here, "src/template.html"), "utf8");
if (fs.existsSync(out)) { const cur = fs.readFileSync(out, "utf8");
  for (const k of ["nhc-feel", "nhc-shared", "nhc-ui-kit"]) { const a = `<!-- ${k}:start -->`, b = `<!-- ${k}:end -->`, i = cur.indexOf(a), j = cur.indexOf(b), ti = html.indexOf(a), tj = html.indexOf(b);
    if (i >= 0 && j > i && ti >= 0 && tj > ti) html = html.slice(0, ti) + cur.slice(i, j) + html.slice(tj); } }
for (const k of ["<!-- g3d -->", "<!-- logic -->"]) if (!html.includes(k)) throw new Error(`template 에 ${k} 자리 없음`);
html = html.replace("<!-- logic -->", () => `<!-- logic (자동 생성: src/logic.js — 직접 고치지 않음) -->\n<script>\n"use strict";\n${logic}</script>`);
html = html.replace("<!-- g3d -->", () => `<!-- g3d:start (자동 생성: node build.mjs — 직접 고치지 않음) -->\n<script>${code}</script>\n<!-- g3d:end -->`);
fs.writeFileSync(out, html);
console.log(`game/index.html ${(html.length / 1024).toFixed(0)}KB (3D 묶음 ${(code.length / 1024).toFixed(0)}KB · 판 규칙 ${(logic.length / 1024).toFixed(0)}KB)`);
