// G038 빌드: src/view3d.js(three.js r158, MIT)를 esbuild 로 묶어 src/template.html 의 <!-- g3d --> 자리에 넣고 game/index.html 을 만든다
//   node G038_broadside/build.mjs      (의존성: tools/js 에서 npm install — three 0.158.0 · esbuild 0.19.12 고정)
// 공용 블록(nhc-feel · nhc-shared · nhc-ui-kit)은 tools/*.py 가 game/index.html 에 넣은 최신본을 그대로 옮겨 온다(손으로 고치지 않음)
import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url)), tools = path.resolve(here, "../tools/js");
const esbuild = createRequire(path.join(tools, "package.json"))("esbuild");
const out = process.env.G038_OUT || path.join(here, "game/index.html");   // G038_OUT: 다른 곳에 만들기(성능 분석용)
const r = await esbuild.build({ entryPoints: [path.join(here, "src/view3d.js")], bundle: true, minify: !process.env.G038_NOMIN, format: "iife", write: false, target: "es2020", nodePaths: [path.join(tools, "node_modules")], legalComments: "none",
  banner: { js: "/*! three.js r158 | MIT License | Copyright © 2010-2023 three.js authors | https://github.com/mrdoob/three.js */" } });
// Blender 모델(models/*.glb, make_models.py 로 생성) → base64 로 같이 넣는다. 없으면 절차 모델만
const mdir = path.join(here, "models"), glb = {};
if (fs.existsSync(mdir)) for (const f of fs.readdirSync(mdir).filter(f => f.endsWith(".glb")).sort()) glb[f.slice(0, -4)] = fs.readFileSync(path.join(mdir, f)).toString("base64");
// 그림(Higgsfield 생성 이미지, 사용자가 웹에서 생성 — art/make_web.py 로 화면 크기 webp) → base64. 없으면 기존 선 아이콘·3D 초상
const adir = path.join(here, "art/web"), art = {};
if (fs.existsSync(adir)) for (const f of fs.readdirSync(adir).filter(f => f.endsWith(".webp")).sort()) art[f.slice(0, -5)] = fs.readFileSync(path.join(adir, f)).toString("base64");
// 1.1 배 질감(game/assets/ship_*.png, art/make_ship_tex.py 로 생성) → base64
const tdir = path.join(here, "game/assets"), tex = {};
if (fs.existsSync(tdir)) for (const f of fs.readdirSync(tdir).filter(f => /^ship_\w+\.png$/.test(f)).sort()) tex[f.slice(5, -4)] = fs.readFileSync(path.join(tdir, f)).toString("base64");
// v3.5 AI SFX (sfx/*.mp3) → base64
const sfxDir = path.join(here, "sfx"), sfx = {};
if (fs.existsSync(sfxDir)) for (const f of fs.readdirSync(sfxDir).filter(f => f.endsWith(".mp3")).sort()) sfx[f.slice(0, -4)] = fs.readFileSync(path.join(sfxDir, f)).toString("base64");
const glbJs = `window.G038_GLB=${JSON.stringify(glb)};window.G038_ART=${JSON.stringify(art)};window.G038_TEX=${JSON.stringify(tex)};window.G038_SFX=${JSON.stringify(sfx)};`;
const code = (glbJs + "\n" + r.outputFiles[0].text).replace(/<\/script/gi, "<\\/script");
let html = fs.readFileSync(path.join(here, "src/template.html"), "utf8");
{ const curP = fs.existsSync(out) ? out : path.join(here, "game/index.html"), cur = fs.readFileSync(curP, "utf8");
  for (const k of ["nhc-feel", "nhc-shared", "nhc-ui-kit"]) { const a = `<!-- ${k}:start -->`, b = `<!-- ${k}:end -->`, i = cur.indexOf(a), j = cur.indexOf(b), ti = html.indexOf(a), tj = html.indexOf(b);
    if (i >= 0 && j > i && ti >= 0 && tj > ti) html = html.slice(0, ti) + cur.slice(i, j) + html.slice(tj); } }
if (!html.includes("<!-- g3d -->")) throw new Error("template 에 <!-- g3d --> 자리 없음");
html = html.replace("<!-- g3d -->", () => `<!-- g3d:start (자동 생성: node build.mjs — 직접 고치지 않음) -->\n<script>${code}</script>\n<!-- g3d:end -->`);
fs.writeFileSync(out, html);
console.log(`game/index.html ${(html.length / 1024).toFixed(0)}KB (3D 묶음 ${(r.outputFiles[0].text.length / 1024).toFixed(0)}KB · 모델 ${Object.keys(glb).length}개 · 그림 ${Object.keys(art).length}장 ${(JSON.stringify(art).length / 1024).toFixed(0)}KB · 배 질감 ${Object.keys(tex).length}장 ${(JSON.stringify(tex).length / 1024).toFixed(0)}KB · 모델+그림 ${(glbJs.length / 1024).toFixed(0)}KB)`);
