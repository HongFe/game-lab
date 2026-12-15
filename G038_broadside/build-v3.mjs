// G038 v3 빌드: src/v3/legacy.js + core/*.js → 단일 HTML (game/index.html)
// ES module → inline script (기존 테스트 호환)
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));

// 1. core/ 모듈 읽기
const coreFiles = ["types.js", "camera.js", "state.js", "input.js", "engine.js", "audio.js"];
const coreCode = coreFiles.map(f => {
  let code = fs.readFileSync(path.join(here, "src/v3/core", f), "utf8");
  // export/import 제거 (inline 번들)
  code = code.replace(/^export\s+/gm, "");
  code = code.replace(/^import\s+.*;\s*$/gm, "// [bundled]");
  return `// ── core/${f} ──\n${code}`;
}).join("\n\n");

// 2. legacy.js 읽기
let legacy = fs.readFileSync(path.join(here, "src/v3/legacy.js"), "utf8");
// import 문 제거 (이미 core 코드가 위에 인라인됨)
legacy = legacy.replace(/^import\s+.*;\s*$/gm, "// [bundled]");
// 첫 줄 주석 제거
legacy = legacy.replace(/^\/\/ FightShip v3.*\n\/\/ 원본.*\n/, "");

// 3. 합치기
const script = `"use strict";\n${coreCode}\n\n// ── legacy ──\n${legacy}`;

// 4. index.html 에서 script 삽입
let html = fs.readFileSync(path.join(here, "src/v3/index.html"), "utf8");
// <script type="module" src="legacy.js"></script> → 인라인
html = html.replace(
  /<script type="module" src="legacy\.js"><\/script>/,
  `<script>\n${script}\n</script>`
);

// 5. three.js 번들 주입 (기존 build.mjs와 동일)
try {
  const { createRequire } = await import("module");
  const tools = path.resolve(here, "../tools/js");
  const esbuild = createRequire(path.join(tools, "package.json"))("esbuild");
  const r = await esbuild.build({
    entryPoints: [path.join(here, "src/view3d.js")],
    bundle: true, minify: !process.env.G038_NOMIN, format: "iife", write: false,
    target: "es2020", nodePaths: [path.join(tools, "node_modules")], legalComments: "none",
    banner: { js: "/*! three.js r158 | MIT */" }
  });
  const mdir = path.join(here, "models"), glb = {};
  if (fs.existsSync(mdir)) for (const f of fs.readdirSync(mdir).filter(f => f.endsWith(".glb")).sort()) glb[f.slice(0, -4)] = fs.readFileSync(path.join(mdir, f)).toString("base64");
  const adir = path.join(here, "art/web"), art = {};
  if (fs.existsSync(adir)) for (const f of fs.readdirSync(adir).filter(f => f.endsWith(".webp")).sort()) art[f.slice(0, -5)] = fs.readFileSync(path.join(adir, f)).toString("base64");
  const tdir = path.join(here, "game/assets"), tex = {};
  if (fs.existsSync(tdir)) for (const f of fs.readdirSync(tdir).filter(f => /^ship_\w+\.png$/.test(f)).sort()) tex[f.slice(5, -4)] = fs.readFileSync(path.join(tdir, f)).toString("base64");
  const glbJs = `window.G038_GLB=${JSON.stringify(glb)};window.G038_ART=${JSON.stringify(art)};window.G038_TEX=${JSON.stringify(tex)};`;
  const code = (glbJs + "\n" + r.outputFiles[0].text).replace(/<\/script/gi, "<\\/script");
  if (html.includes("<!-- g3d -->")) {
    html = html.replace("<!-- g3d -->", `<!-- g3d:start -->\n<script>${code}</script>\n<!-- g3d:end -->`);
  }
} catch (e) {
  console.warn("three.js 번들 스킵:", e.message);
}

// 6. 공용 블록 복사 (기존 game/index.html에서)
const curPath = path.join(here, "game/index.html");
if (fs.existsSync(curPath)) {
  const cur = fs.readFileSync(curPath, "utf8");
  for (const k of ["nhc-feel", "nhc-shared", "nhc-ui-kit"]) {
    const a = `<!-- ${k}:start -->`, b = `<!-- ${k}:end -->`;
    const i = cur.indexOf(a), j = cur.indexOf(b), ti = html.indexOf(a), tj = html.indexOf(b);
    if (i >= 0 && j > i && ti >= 0 && tj > ti) html = html.slice(0, ti) + cur.slice(i, j) + html.slice(tj);
  }
}

// 7. 출력
const out = process.env.G038_OUT || path.join(here, "game/index-v3.html");
fs.writeFileSync(out, html);
const kb = Math.round(Buffer.byteLength(html) / 1024);
console.log(`v3 빌드 완료: ${out} (${kb}KB)`);
