// G038 파이트쉽 — 3D 화면 (three.js r158, MIT). build.mjs 가 이 파일을 묶어 game/index.html 안에 넣는다(실행 때 CDN 없음)
// 판·규칙·카메라 수학은 index.html(로직 구간)이 맡고, 여기는 '보이는 것'만 그린다.
//   세계(x, y, 높이 z) → three (x, z높이→Y, y→Z). 배 진행각 a → rotation.y = −a
//   카메라: 게임 쪽 CAM(camP 와 같은 핀홀)을 그대로 따라 한다 → 2D 덧그림(체력 막대·경고 원)과 픽셀 단위로 맞는다
// 모델 바꿔 끼우기(Blender): G3D.useGlb({ dd, cr, bb, ss: base64 glb }) — 이름이 같은 배 틀을 glb 장면으로 바꾼다(없으면 아래 절차 모델 그대로)
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import IMG_HULL from "../art/topship_hulls.json";   // v2.0.2 그림 배 선체 외곽선(art/make_topships.py)
import { Reflector } from "three/examples/jsm/objects/Reflector.js";   // 1.1 바다 반사(지시 #117) — 반사 렌더 타깃만 빌려 물 셰이더가 읽는다

const G3D = { ok: false, err: "" };
let R = null, scene, cam, sun, hemi, water, waterT = { value: 0 }, D = null, lite = false;
const TEAM = [new THREE.Color("#3f8cf0"), new THREE.Color("#e8524f")], TEAMD = [new THREE.Color("#1d4f94"), new THREE.Color("#93262a")];
const tmpC = new THREE.Color();
function col(s) { // "rgba(r,g,b,a)" · "#hex" → [Color, alpha] (경고 로그 없이)
  const m = /rgba?\(([^)]+)\)/.exec(s); if (m) { const p = m[1].split(",").map(Number); return [tmpC.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, THREE.SRGBColorSpace).clone(), p.length > 3 ? p[3] : 1]; }
  return [new THREE.Color(s), 1];
}
const colMemo = new Map(); function colC(s) { let v = colMemo.get(s); if (!v) { v = col(s); colMemo.set(s, v); } return v; }   // 같은 글자색은 한 번만 해석(프레임마다 정규식·객체 생성 없음)
const glowMemo = new Map(); function glowC(s) { let v = glowMemo.get(s); if (!v) { const p = s.split(",").map(Number); v = new THREE.Color().setRGB(p[0] / 255, p[1] / 255, p[2] / 255, THREE.SRGBColorSpace); glowMemo.set(s, v); } return v; }
const C_MINE_EN = new THREE.Color("#ff3b3b"), C_MINE_MY = new THREE.Color("#7fb8ff"), C_TORP_EN = new THREE.Color("#5a2a2a"), C_TORP_MY = new THREE.Color("#2a3540"), C_MSL_EN = new THREE.Color("#ff8a80"), C_MSL_MY = new THREE.Color("#eef4ff"), C_FLAG = new THREE.Color("#e9eef2");
// 팀색 테두리 빛(림): 바다와 섞이지 않게 배 가장자리에 팀색이 돈다(셰이더 한 줄, 프로그램은 배 재질끼리 공유)
const RIM = [new THREE.Color("#5fb0ff").multiplyScalar(.9), new THREE.Color("#ff6a5a").multiplyScalar(.9)];
// 1.1 배 질감(지시 #117): 함종마다 PNG 1장(game/assets/ship_*.png, 위 = 갑판 나무·고무 타일, 아래 = 선체 철판) — 모델에 UV 가 없어 물체 좌표로 투영
//   갑판(deck) = 위에서 내려 찍은 나무 결(배 길이 방향) · 선체(hull) = 옆면에 철판 이음·리벳을 팀색에 곱함, 윗면은 갑판 무늬
const SHIPTEX = {}, TEX_S = 1 / 40;
function loadShipTex(map) {
  const jobs = [];
  for (const k in map || {}) jobs.push(new Promise(ok => { const im = new Image(); im.onload = () => { const half = top => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height / 2; c.getContext("2d").drawImage(im, 0, top ? 0 : -im.height / 2);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, R.capabilities.getMaxAnisotropy()); return t; };
    SHIPTEX[k] = { deck: half(true), hull: half(false) }; ok(1); }; im.onerror = () => ok(0); im.src = "data:image/png;base64," + map[k]; }));
  return Promise.all(jobs);
}
const DECK_GLSL = "diffuseColor.rgb *= texture2D( uTD, vOP.xz * " + TEX_S.toFixed(4) + " ).rgb;";
const HULL_GLSL = `{ vec3 an = abs( normalize( vON ) );
	if ( an.y > 0.6 ) diffuseColor.rgb = mix( diffuseColor.rgb, texture2D( uTD, vOP.xz * ${TEX_S.toFixed(4)} ).rgb, 0.85 );
	else diffuseColor.rgb *= texture2D( uTH, ( an.z > an.x ? vOP.xy : vOP.zy ) * ${TEX_S.toFixed(4)} ).rgb * 1.1; }`;
function rimify(mat, team, tex) {
  mat.userData.rim = { value: RIM[team] };
  const T = tex && SHIPTEX[tex.s], kind = T ? tex.k : "";
  if (T) { mat.userData.tx = { d: { value: T.deck }, h: { value: T.hull } }; if (kind === "deck") mat.color.set("#ffffff"); }
  mat.onBeforeCompile = sh => { sh.uniforms.uRim = mat.userData.rim; sh.fragmentShader = "uniform vec3 uRim;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += uRim * pow( 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 ), 2.0 ) * 1.1;");
    if (kind) { sh.uniforms.uTD = mat.userData.tx.d; sh.uniforms.uTH = mat.userData.tx.h;
      sh.vertexShader = "varying vec3 vOP; varying vec3 vON;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvOP = position; vON = objectNormal;");
      sh.fragmentShader = "uniform sampler2D uTD, uTH; varying vec3 vOP; varying vec3 vON;\n" + sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n\t" + (kind === "deck" ? DECK_GLSL : HULL_GLSL)); } };
  mat.customProgramCacheKey = () => "g038rim" + kind;
  return mat;
}
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .8, metalness: .05, flatShading: true }, o));

// ───────── 배 틀(절차 모델) ─────────
function hullShape(s, r) {
  const c = new THREE.Shape();
  if (s === "dd") { c.moveTo(r * 1.5, 0); c.quadraticCurveTo(r * .5, -r * .62, -r * 1.15, -r * .46); c.lineTo(-r * 1.25, r * .46); c.quadraticCurveTo(r * .5, r * .62, r * 1.5, 0); }
  else if (s === "cr") { c.moveTo(r * 1.35, 0); c.quadraticCurveTo(r * .7, -r * .72, -r * .95, -r * .6); c.lineTo(-r * 1.15, 0); c.lineTo(-r * .95, r * .6); c.quadraticCurveTo(r * .7, r * .72, r * 1.35, 0); }
  else if (s === "bb") { c.moveTo(r * 1.3, 0); c.quadraticCurveTo(r * .9, -r * .78, -r * .8, -r * .72); c.quadraticCurveTo(-r * 1.2, -r * .5, -r * 1.2, 0); c.quadraticCurveTo(-r * 1.2, r * .5, -r * .8, r * .72); c.quadraticCurveTo(r * .9, r * .78, r * 1.3, 0); }
  else if (s === "ff") { c.moveTo(r * 1.6, 0); c.lineTo(r * .35, -r * .44); c.lineTo(-r * 1.1, -r * .4); c.lineTo(-r * 1.2, 0); c.lineTo(-r * 1.1, r * .4); c.lineTo(r * .35, r * .44); c.closePath(); }
  else if (s === "mn") { c.moveTo(r * 1.05, 0); c.quadraticCurveTo(r * .95, -r * .88, 0, -r * .88); c.lineTo(-r * 1.1, -r * .88); c.quadraticCurveTo(-r * 1.28, -r * .6, -r * 1.28, 0); c.quadraticCurveTo(-r * 1.28, r * .6, -r * 1.1, r * .88); c.lineTo(0, r * .88); c.quadraticCurveTo(r * .95, r * .88, r * 1.05, 0); }
  else if (s === "pt") { c.moveTo(r * 1.85, 0); c.lineTo(r * .15, -r * .3); c.lineTo(-r * 1.3, -r * .28); c.lineTo(-r * 1.42, 0); c.lineTo(-r * 1.3, r * .28); c.lineTo(r * .15, r * .3); c.closePath(); }   // v1.3 어뢰정: 극초슬림 첨예
  else if (s === "ctr") { c.moveTo(r * 1.7, 0); c.quadraticCurveTo(r * .6, -r * .4, -r * 1.0, -r * .36); c.lineTo(-r * 1.3, 0); c.lineTo(-r * 1.0, r * .36); c.quadraticCurveTo(r * .6, r * .4, r * 1.7, 0); }   // v2.6 초계함: 뾰족한 선수 + 둥근 선미, pt보다 넓음
  else if (s === "skf") { c.moveTo(r * 1.9, 0); c.lineTo(r * .2, -r * .26); c.lineTo(-r * 1.25, -r * .24); c.lineTo(-r * 1.38, 0); c.lineTo(-r * 1.25, r * .24); c.lineTo(r * .2, r * .26); c.closePath(); }   // v2.6 쾌속정: pt보다 더 가늘고 길다
  else if (s === "smb") { c.moveTo(r * 1.4, 0); c.quadraticCurveTo(r * .8, -r * .52, -r * .7, -r * .48); c.lineTo(-r * 1.1, 0); c.lineTo(-r * .7, r * .48); c.quadraticCurveTo(r * .8, r * .52, r * 1.4, 0); }   // v2.6 삼판: ff보다 작고 둥근 범선형
  else if (s === "bs") { c.moveTo(r * 1.18, 0); c.quadraticCurveTo(r * .92, -r * .92, -r * .4, -r * .95); c.quadraticCurveTo(-r * 1.42, -r * .72, -r * 1.42, 0); c.quadraticCurveTo(-r * 1.42, r * .72, -r * .4, r * .95); c.quadraticCurveTo(r * .92, r * .92, r * 1.18, 0); }   // 초중전함: 최대폭·덩어리감
  else c.absellipse(0, 0, r * 1.45, r * .5, 0, Math.PI * 2, false, 0);
  return c;
}
function flatExtrude(shape, y0, y1, bevel) { const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: !!bevel, bevelSize: bevel || 0, bevelThickness: bevel || 0, bevelSegments: 1, curveSegments: 10 }); g.rotateX(Math.PI / 2); g.translate(0, y1, 0); return g; }
function buildShip(s, team) {
  const L = D.look[s], R0 = D.ships[s].r * D.vs, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const hullM = std(TEAM[team], { roughness: .55 }), keelM = std("#151b22"), deckM = std(TEAM[team].clone().lerp(new THREE.Color("#e6e1d6"), .45), { roughness: .9 }), supM = std("#d9dfe4", { roughness: .6 }), darkM = std("#3a434c", { roughness: .5, metalness: .3 });
  const sh = hullShape(s, R0);
  const keel = new THREE.Mesh(flatExtrude(hullShape(s, R0 * .93), -3, 1.2), keelM); body.add(keel);
  const hull = new THREE.Mesh(flatExtrude(sh, 1, L.hh), hullM); body.add(hull);
  if (s !== "ss") { const dk = new THREE.Mesh(new THREE.ShapeGeometry(hullShape(s, R0 * .78)), deckM); dk.geometry.rotateX(Math.PI / 2); dk.position.y = L.hh + .15; body.add(dk);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(R0 * 1.6, .4, R0 * .08), std(TEAMD[team])); stripe.position.y = L.hh + .3; body.add(stripe); }
  for (const [cx, len, wid, hh] of L.sup) { const b = new THREE.Mesh(new THREE.BoxGeometry(len * R0, hh, wid * R0), s === "ss" ? darkM : supM); b.position.set(cx * R0, L.hh + hh / 2, 0); body.add(b);
    if (s !== "ss") { const w = new THREE.Mesh(new THREE.BoxGeometry(len * R0 * .9, 1.2, wid * R0 * 1.02), std("#2d3a46")); w.position.set(cx * R0, L.hh + hh - 2, 0); body.add(w); } }
  for (const [fx, fr, fh] of L.fun) { const f = new THREE.Mesh(new THREE.CylinderGeometry(fr * R0, fr * R0 * 1.1, fh, 10), darkM); f.position.set(fx * R0, L.hh + fh / 2, 0); body.add(f); }
  const turs = [];
  for (const [tx, tr] of L.tur) { const t = new THREE.Group(); t.position.set(tx * R0, L.hh + .2, 0);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(tr * R0, tr * R0 * 1.15, 3.2, 10), darkM); base.position.y = 1.6; t.add(base);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(tr * R0 * 2.2, 1.1, 1.1), darkM); bar.position.set(tr * R0 * 1.1, 2.2, 0); t.add(bar);
    body.add(t); turs.push(t); }
  if (s === "ss") { const p = new THREE.Mesh(new THREE.BoxGeometry(1, 6, .8), darkM); p.position.set(.12 * R0, L.hh + 14, 0); body.add(p); }
  // v5: 디테일 추가 — 안테나, 갑판 레일, 선수 돌출, 포구 하이라이트
  if (s !== "ss") {
    // 선수 돌출 (뱃머리 첨예화)
    const bowM = std("#4a5568", { roughness: .4, metalness: .5 });
    const bow = new THREE.Mesh(new THREE.ConeGeometry(R0 * .12, R0 * .6, 4), bowM);
    bow.rotation.z = -Math.PI / 2; bow.position.set(R0 * 1.1, L.hh * .7, 0); body.add(bow);
    // 갑판 레일 (양쪽)
    const railM = std("#78838e", { roughness: .6 });
    for (const z of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(R0 * 1.4, .6, .3), railM);
      rail.position.set(0, L.hh + .6, z * R0 * .36); body.add(rail);
    }
    // 안테나/마스트
    const antM = std("#5a636d", { roughness: .5 });
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(.3, .5, R0 * .8, 6), antM);
    ant.position.set(-.1 * R0, L.hh + (L.sup[0] ? L.sup[0][3] : 10) + R0 * .3, 0); body.add(ant);
    // 포탑 포구 하이라이트 (밝은 끝)
    const glowM = std("#e8ecf0", { roughness: .3, metalness: .6 });
    for (const t of turs) {
      const tip = new THREE.Mesh(new THREE.SphereGeometry(.8, 6, 4), glowM);
      tip.position.set(R0 * .3, 2.5, 0); t.add(tip);
    }
  }
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const mats = []; body.traverse(o => { if (o.isMesh && !mats.includes(o.material)) mats.push(o.material); }); mats.forEach(mm => rimify(mm, team, mm === hullM ? { s, k: "hull" } : mm === deckM ? { s, k: "deck" } : null));
  return { g, body, turs, mats, hullM, sail: addSail(body, s) };
}

// v0.6 전설 배(절차 모델): 바탕 함종 크기 R0 를 기준으로 실루엣이 한눈에 갈리게 — 팀색은 선체 띠·돛 끝·깃발
const LEG_LOOK = { ghost: "dd", pan: "cr", turtle: "bb", air: "cr", cv: "bb", black: "cr", nuke: "ss", enterprise_e: "bb" };   // v1.7 USS 엔터프라이즈 = 항공모함 모델(평평한 비행갑판·함교·함재기)
// v1.7 함종 실루엣(사용자 플레이 피드백: 배가 다 뭉툭하게 비슷함) — 화면에 그릴 때만 [길이, 높이, 폭] 비율을 과장(부딪힘 반지름은 그대로)
//   구축함 좁고 길게 · 순양함 중간(상부 조금 높게) · 전함 넓고 묵직 · 잠수함 길고 낮게 · 호위함 날렵 · 모니터함 짧고 넓게 · 어뢰정 작고 낮게 · 초중전함 가장 크고 높게
const CLS_SCALE = { dd: [1.22, 1, .72], cr: [1.08, 1.12, .95], bb: [1.04, 1.25, 1.32], ss: [1.32, .62, .66], ff: [1.16, 1, .8], mn: [.86, .9, 1.36], pt: [1.1, .85, .7], bs: [1.32, 1.28, 1.08],
  ctr: [1.14, 1.05, .76], skf: [1.18, .82, .65], smb: [1.0, .95, .82] };   // v2.6 소형 함선: 초계함(날렵+약간 높은), 쾌속정(극슬림), 삼판(둥근 범선)
const clsShape = (md, s) => { const k = CLS_SCALE[s]; if (k) md.body.scale.set(k[0], k[1], k[2]); return md; };
const VAR_LOOK = { ddV: "dd", crV: "cr", bbV: "bb", ssV: "ss", ffV: "ff", mnV: "mn", ptV: "pt", bsV: "bs" };   // v0.8 변형 배: 바탕 배 + 실루엣 특색 부품(클래스 색 빛)
// v1.6 회귀 R17: 전용 3D 모델이 없는 전설 배(v1.4 시장 전용 6척 등)는 게임 데이터의 바탕 함종(LEG[k].c) 모델로 그린다
//   (없으면 tmpl[key] 가 비어 그리기가 매 프레임 예외 → 게임 멈춤. 2026-12-09 회귀 검사에서 발견)
let LEG_BASE = {};
// v2.0 그림 배(역사·미래 8종, Higgsfield 그림 → art/make_topships.py): 위에서 본 그림을 물 위 판 1장에 붙이고, 아래에 팀색 고리 + 짙은 그림자 판
const IMGTEX = {};
function imgTex(name) { if (IMGTEX[name]) return IMGTEX[name]; const b = (window.G038_ART || {})[name]; if (!b) return null;
  const t = new THREE.TextureLoader().load("data:image/webp;base64," + b); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return IMGTEX[name] = t; }
const IMG_AR = { ship_hover: .5, ship_drone: .57, v2_galleon: .42, v2_drakkar: .61, v2_trireme: .73, v2_junk: .44, v2_turtle: .75, v2_blackpearl: .46, v2_destroyer: .22, v2_battleship: .32, v2_stealth: .39, v2_railgun: .43, v2_carrier: .33 };   // 그림 세로/가로(art/make_topships.py 마지막 줄)
// v2.0.3 사용자 요청: 그림 갑판을 카메라 쪽으로 15° 세움(아이소메트릭 느낌). 배 방향은 그대로, 카메라 가까운 끝은 갑판 높이에 붙이고 먼 끝을 들어 올림
const TILT = 15 * Math.PI / 180, _qF = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), _qY = new THREE.Quaternion(), _qT = new THREE.Quaternion(), _qI = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _yA = new THREE.Vector3(0, 1, 0);
function tiltImg(md, s) {
  const t = md.tilt, dx = cam.position.x - s.x, dz = cam.position.z - s.y, dl = Math.hypot(dx, dz) || 1, hx = dx / dl, hz = dz / dl;
  _n.set(hx * Math.sin(TILT), Math.cos(TILT), hz * Math.sin(TILT)); _qT.setFromUnitVectors(_up, _n); _qY.setFromAxisAngle(_yA, -s.a);
  const w = _qT.multiply(_qY).multiply(_qF);   // 세계 기준 원하는 방향
  _qI.copy(md.g.quaternion).multiply(md.body.quaternion).invert(); t.sp.quaternion.copy(_qI.multiply(w));
  const c = Math.abs(Math.cos(s.a) * hx + Math.sin(s.a) * hz), e = .5 * (t.len * c + t.wid * Math.sqrt(Math.max(0, 1 - c * c)));
  t.sp.position.y = t.deckY + e * Math.sin(TILT);
}
// v2.0.2 사용자 신고 '그림 배가 납작함': 그림 판 한 장 → 그림 외곽선으로 선체를 세우고(나무/강철 옆면 + 팀색 흘수선 띠, 그림자 있음) 그 위 갑판에 그림을 덮는다
// v2.1 GLB 3D 통합: 그림 배를 Higgsfield 3D 모델(models/hf_<이름>.glb, make_hfships.py 로 줄임 — 길이 1·뱃머리 +X)로 그림.
//   모델이 없거나 읽기 실패면 아래 buildImg(외곽선 선체 + 기울인 그림 갑판) 그대로
const hfKey = name => "hf_" + String(name || "").replace(/^v2_/, "");
let HF_RING = null;
const HF_BASE = {};   // v5: AI 3D/빌보드 비활성 → 절차적 3D 모델 사용 (코드로 생성한 선체+포탑)
function buildHf(k, team, key) {
  const R0 = D.ships[k].r * D.vs, len = R0 * 2.9, wid = len * .5, g = new THREE.Group(), body = new THREE.Group(), mats = []; g.add(body);
  // v5: GLB 대신 2D 아트 빌보드 스프라이트
  const tex = imgTex(D.shipImg ? D.shipImg[k] || key.replace("hf_","") : key.replace("hf_",""));
  const spriteMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(len * 1.1, len * 1.1), spriteMat);
  plane.position.y = D.look[k] ? D.look[k].hh + 2 : 12;
  plane.rotation.x = -Math.PI * 0.35;   // 약간 기울여서 3/4 뷰 느낌
  body.add(plane); mats.push(spriteMat);
  // 그림자용 바닥 원
  const shadowM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2 });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(len * .4, 20), shadowM);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.5; body.add(shadow); mats.push(shadowM);
  // 팀 표시 고리
  const ringM = new THREE.MeshBasicMaterial({ color: TEAM[team] }), rg = new THREE.Mesh(HF_RING || (HF_RING = new THREE.RingGeometry(.9, 1, 40)), ringM);
  rg.rotation.x = -Math.PI / 2; rg.scale.set(len * .5, len * .5, 1); rg.position.y = .6; body.add(rg);
  mats.push(ringM);
  return { g, body, turs: [], mats, hullM: spriteMat, sail: null, hf: 1, billboard: plane };
}
const IMG_TUR = { v2_destroyer: [[.6, .25]], v2_battleship: [[.7, .25], [.3, .25], [-.7, .25]], v2_railgun: [[.8, .35]] };   // 템플릿 IMG_TUR 와 같은 값
const IMG_SIDE = { v2_galleon: "#5a3620", v2_drakkar: "#6b3f22", v2_trireme: "#6a4224", v2_junk: "#5e2a1c", v2_turtle: "#4f3421", v2_blackpearl: "#1c1a20" };   // 없으면 강철
function buildImg(k, team) {
  const name = D.shipImg[k], R0 = D.ships[k].r * D.vs, len = R0 * 2.9, wid = len * (IMG_AR[name] || .5), g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const hh = Math.max(5, D.look[k].hh * .9), deckY = hh + .4, pts = IMG_HULL[name];
  const shapeAt = f => { const sh = new THREE.Shape(); if (pts) pts.forEach(([x, y], i) => i ? sh.lineTo(x * len * f, y * wid * f) : sh.moveTo(x * len * f, y * wid * f)); else sh.absellipse(0, 0, len * .45 * f, wid * .4 * f, 0, Math.PI * 2); return sh; };
  const sideM = std(IMG_SIDE[name] || "#3b414c", { roughness: IMG_SIDE[name] ? .85 : .45, metalness: IMG_SIDE[name] ? 0 : .35 }), hullM = std(TEAM[team], { roughness: .5 });
  const keel = new THREE.Mesh(flatExtrude(shapeAt(.9), -3, hh * .45), sideM); body.add(keel);   // 물에 잠긴 아랫부분 + 옆면
  const band = new THREE.Mesh(flatExtrude(shapeAt(.97), hh * .45, hh * .7), hullM); body.add(band);   // 팀색 흘수선 띠(멀리서도 편이 보이게)
  const top = new THREE.Mesh(flatExtrude(shapeAt(.95), hh * .7, hh), sideM); body.add(top);
  const deckM = new THREE.MeshStandardMaterial({ map: imgTex(name), transparent: false, alphaTest: .45, roughness: .7, metalness: 0, side: THREE.DoubleSide });
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(len, wid), deckM); sp.rotation.x = -Math.PI / 2; sp.position.y = deckY; body.add(sp);
  const ringM = new THREE.MeshBasicMaterial({ color: TEAM[team] }), rg = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 40), ringM); rg.rotation.x = -Math.PI / 2; rg.scale.set(len * .58, wid * .62 + R0 * .35, 1); rg.position.y = .6; body.add(rg);
  for (const o of [keel, band, top]) { o.castShadow = true; o.receiveShadow = true; }
  const pturs = [], turM = std("#2c333b", { roughness: .45, metalness: .4 });   // v2.0.6 지시 #164: 그림 갑판(기울어진 판) 위 포탑 — 판 기준 z축으로 돎
  for (const [f, z] of IMG_TUR[name] || []) { const t = new THREE.Group(), q = z * R0, base = new THREE.Mesh(new THREE.CylinderGeometry(q, q * 1.1, q * .7, 14), turM); base.rotation.x = Math.PI / 2; base.position.z = q * .35;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(q * 1.7, q * .32, q * .32), turM); bar.position.set(q * 1.1, 0, q * .5); t.add(base, bar); t.position.set(f * R0, 0, .2); t.castShadow = true; sp.add(t); pturs.push(t); }
  return { g, body, turs: [], pturs, mats: [deckM, sideM, hullM, ringM, turM], hullM, sail: null, tilt: { sp, len, wid, deckY } };
}
const baseOf = key => { const k = key.slice(0, -1); return LEG_LOOK[k] || VAR_LOOK[k] || LEG_BASE[k] || k; };
// v0.8 지시 #104-2 변형 배 실루엣: 기본 배와 스킬 하나가 달라서, 그 능력을 겉모습으로도 보이게
//   DD Viper II(가속 2회) = 뒤쪽 쌍둥이 추진 노즐(하늘빛) + 등 지느러미 · CG Sentinel R(광역 수리) = 레이돔 + 초록 수리 고리
//   BB Ironclad H(방호 연장) = 현측 덧댄 장갑판 + 뒤쪽 방호 발생기(하늘빛 돔) · SS Phantom M(잠항 기뢰) = 뒤 갑판 기뢰 받침 + 붉은 불빛
function varParts(md, s) {
  const L = D.look[s], R0 = D.ships[s].r * D.vs, hh = L.hh, b = md.body, dark = std("#2b333b", { roughness: .5, metalness: .35 });
  const glow = c => new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: .9, roughness: .4 });
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; b.add(m); if (!md.mats.includes(mat)) md.mats.push(mat); return m; };
  if (s === "dd") { const g = glow("#5ad8ff");   // 갑판 뒤 쌍둥이 추진 노즐(하늘빛 분사구) + 높은 등 지느러미(하늘빛 띠)
    for (const z of [-.2, .2]) { add(new THREE.CylinderGeometry(R0 * .13, R0 * .17, R0 * .55, 12), dark, -R0 * .72, hh + R0 * .2, z * R0, 0, 0, Math.PI / 2); add(new THREE.CircleGeometry(R0 * .12, 12), g, -R0 * 1.0, hh + R0 * .2, z * R0, 0, -Math.PI / 2, 0); }
    add(new THREE.BoxGeometry(R0 * .55, R0 * .5, 1), dark, -R0 * .3, hh + R0 * .45, 0, 0, 0, -.4); add(new THREE.BoxGeometry(R0 * .4, R0 * .07, 1.2), g, -R0 * .28, hh + R0 * .62, 0, 0, 0, -.4); }
  else if (s === "cr") { add(new THREE.SphereGeometry(R0 * .27, 14, 10), std("#eef2f5", { roughness: .5 }), -R0 * .45, hh + R0 * .55, 0);
    add(new THREE.CylinderGeometry(R0 * .05, R0 * .05, R0 * .4, 6), dark, -R0 * .45, hh + R0 * .25, 0); const ring = add(new THREE.TorusGeometry(R0 * .32, R0 * .045, 6, 20), glow("#7dff9a"), R0 * .55, hh + R0 * .3, 0, Math.PI / 2); ring.castShadow = false; }
  else if (s === "bb") { const plate = std("#59636d", { roughness: .7, metalness: .2 });   // 갑판 양옆 덧댄 장갑 방벽 + 뒤 방호 발생기(하늘빛 돔 + 기둥 2개)
    for (const z of [-1, 1]) add(new THREE.BoxGeometry(R0 * 1.1, R0 * .22, 1.6), plate, R0 * .05, hh + R0 * .11, z * R0 * .36);
    const dome = add(new THREE.SphereGeometry(R0 * .3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), glow("#7fe3ff"), -R0 * .72, hh + .5, 0); dome.castShadow = false;
    for (const z of [-1, 1]) add(new THREE.CylinderGeometry(R0 * .04, R0 * .04, R0 * .5, 6), glow("#7fe3ff"), -R0 * .72, hh + R0 * .25, z * R0 * .3); }
  else if (s === "ss") { const mine = std("#1d2329", { roughness: .4, metalness: .5 }), red = glow("#ff5a46");
    add(new THREE.BoxGeometry(R0 * .75, 1, R0 * .3), dark, -R0 * .6, hh + .6, 0);
    for (let j = 0; j < 3; j++) { const x = -R0 * (.35 + j * .24); add(new THREE.SphereGeometry(R0 * .1, 10, 8), mine, x, hh + 1.6 + R0 * .08, 0); add(new THREE.SphereGeometry(R0 * .035, 6, 4), red, x, hh + 1.6 + R0 * .19, 0); } }
  return md;
}
function buildLegend(k, team) {
  const b = LEG_LOOK[k], R0 = D.ships[b].r * D.vs, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const T = TEAM[team], add = (geo, mat, x, y, z, ry, rz) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (ry) o.rotation.y = ry; if (rz) o.rotation.z = rz; body.add(o); return o; };
  const box = (l, h, w) => new THREE.BoxGeometry(l, h, w), cyl = (r1, r2, h, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n);
  const shape = (L, W, sharp) => { const c = new THREE.Shape(); c.moveTo(L, 0); c.quadraticCurveTo(L * .45, -W * 1.05, -L * .8, -W * .9); c.quadraticCurveTo(-L * (sharp ? 1 : 1.05), 0, -L * .8, W * .9); c.quadraticCurveTo(L * .45, W * 1.05, L, 0); return c; };
  const teamM = std(T, { roughness: .5 }), dark = std("#1c2228", { roughness: .6, metalness: .3 }), gold = std("#e0b04a", { roughness: .35, metalness: .6 });
  let hullM = teamM, glowSp = [];
  const sailM = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, side: THREE.DoubleSide, roughness: .9, flatShading: true }, o || {}));
  const mast = (x, h, sw, sh, sm, z0) => { add(cyl(.7, .9, h, 6), dark, x, z0 + h / 2, 0); const sl = add(new THREE.PlaneGeometry(sw, sh, 3, 2), sm, x + .4, z0 + h * .58, 0, Math.PI / 2);
    const pa = sl.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.sin(pa.getX(i) / sw * Math.PI + .5) * sw * .14); sl.geometry.computeVertexNormals(); return sl; };
  if (k === "ghost" || k === "black") {   // 범선 두 척: 플라잉 더치맨(삭은 나무·녹빛 넝마 돛·도깨비불) / 블랙쉽(검은 선체·금 테·검은 돛·포문)
    const ghost = k === "ghost", L = R0 * (ghost ? 1.45 : 1.55), W = R0 * (ghost ? .5 : .62), hh = ghost ? 7 : 9;
    const wood = std(ghost ? "#4a4a3e" : "#15171b", { roughness: .9, emissive: ghost ? new THREE.Color("#0c2a20") : new THREE.Color(0) });
    add(flatExtrude(shape(L * .93, W * .9), -3, 1.2), dark, 0, 0, 0); add(flatExtrude(shape(L, W), 1, hh), wood, 0, 0, 0);
    add(box(L * 1.6, 1.1, W * 2.02), teamM, -L * .05, hh - 1.6, 0);   // 팀색 띠
    if (!ghost) { add(box(L * 1.55, .5, W * 2.06), gold, -L * .05, hh + .2, 0); for (let j = -2; j <= 2; j++) for (const sd of [-1, 1]) add(box(2.2, 1.6, .8), dark, j * L * .28, hh - 3.6, sd * W * .92); }
    add(box(L * .55, ghost ? 6 : 8, W * 1.5), wood, -L * .62, hh + (ghost ? 3 : 4), 0);   // 선미 누각
    add(cyl(.35, .6, L * .7, 5), dark, L * 1.15, hh + 2, 0, 0, Math.PI / 2 - .25);       // 뱃머리 기움 돛대
    const sm = ghost ? sailM("#b9d8c0", { transparent: true, opacity: .62, emissive: new THREE.Color("#3fdc9a"), emissiveIntensity: .35 }) : sailM("#1a1c20");
    for (const [x, h, sw] of [[L * .45, 30, 16], [-L * .05, 36, 19], [-L * .5, 26, 13]]) mast(x, h, sw, h * .55, sm, hh);
    const tip = add(new THREE.PlaneGeometry(6, 3), sailM(T), -L * .05, hh + 38, 0, Math.PI / 2);   // 돛대 끝 팀색 깃발
    if (ghost) for (const x of [L * .7, -L * .7]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#5dffb0", blending: THREE.AdditiveBlending, depthWrite: false })); sp.scale.setScalar(9); sp.position.set(x, hh + 5, 0); body.add(sp); glowSp.push(sp); }
    void tip;
  } else if (k === "pan") {   // 판옥선: 넓고 평평한 선체 · 2층 누각(붉은 기둥) · 검푸른 지붕 · 네모 돛 두 장
    const L = R0 * 1.4, W = R0 * .72, hh = 8, wood = std("#7a5534", { roughness: .9 }), red = std("#b8342c", { roughness: .7 }), roof = std("#2d3b3a", { roughness: .8 });
    const sq = new THREE.Shape(); sq.moveTo(L, -W * .55); sq.quadraticCurveTo(L * 1.12, 0, L, W * .55); sq.lineTo(-L * .9, W); sq.lineTo(-L * 1.02, 0); sq.lineTo(-L * .9, -W); sq.closePath();
    add(flatExtrude(sq, -3, 1.2), dark, 0, 0, 0); add(flatExtrude(sq, 1, hh), wood, 0, 0, 0); add(box(L * 1.9, 1.2, W * 2.04), teamM, 0, hh - 1.8, 0);
    add(box(L * 1.5, 6, W * 1.7), wood, -L * .05, hh + 3, 0);   // 갑판 위 판옥(방패벽)
    for (let j = -3; j <= 3; j++) for (const sd of [-1, 1]) add(box(1, 7, 1), red, j * L * .22, hh + 9.5, sd * W * .75);
    add(box(L * 1.5, 1, W * 1.6), wood, -L * .05, hh + 13, 0);
    const rf = add(new THREE.ConeGeometry(W * 1.05, 9, 4), roof, -L * .25, hh + 18, 0, Math.PI / 4); rf.scale.set(1.5, 1, 1);
    for (const x of [L * .5, -L * .55]) mast(x, 34, 15, 18, sailM("#e3cfa3"), hh + 13);
    add(new THREE.PlaneGeometry(6, 3), sailM(T), L * .5, hh + 49, 0, Math.PI / 2);
  } else if (k === "turtle") {   // 거북선: 거북 등 지붕(쇠못) · 용머리 · 양옆 노
    const L = R0 * 1.15, W = R0 * .62, hh = 7, wood = std("#6d4a2c", { roughness: .9 }), shell = std("#2e3a33", { roughness: .55, metalness: .25 });
    add(flatExtrude(shape(L * .95, W * .92, 1), -3, 1.2), dark, 0, 0, 0); add(flatExtrude(shape(L, W, 1), 1, hh), wood, 0, 0, 0);
    const dome = add(new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), shell, -L * .05, hh, 0); dome.scale.set(L * .95, 11, W * .95);
    add(box(L * 1.85, 1.4, W * 1.98), teamM, -L * .05, hh + .3, 0);   // 등딱지 아래 팀색 띠
    const spk = new THREE.ConeGeometry(.7, 3, 4); for (let a = 0; a < 6; a++) for (let ring = .35; ring < 1; ring += .3) { const x = Math.cos(a * 1.047 + ring) * L * .9 * ring, z = Math.sin(a * 1.047 + ring) * W * .9 * ring, y = hh + 11 * Math.sqrt(Math.max(0, 1 - ring * ring)); add(spk, gold, x - L * .05, y + 1.2, z); }
    add(box(7, 5, 4.4), std("#c9452e"), L * 1.02, hh + 3, 0); add(new THREE.ConeGeometry(2.2, 7, 5), gold, L * 1.4, hh + 4, 0, 0, 0, -Math.PI / 2);   // v3: 용머리 — rz로 앞 방향
    for (let j = -2; j <= 2; j++) for (const sd of [-1, 1]) add(box(1, .7, 9), wood, j * L * .32, hh - 2, sd * (W + 3.5), sd * .2);
  } else if (k === "air" || k === "cv" || k === "enterprise_e") {   // 공중지원함(헬기 갑판 순양함) / 항공모함(긴 비행갑판 · 오른쪽 함교 · 함재기)
    const cv = k === "cv" || k === "enterprise_e", L = R0 * (cv ? 1.75 : 1.4), W = R0 * (cv ? .62 : .5), hh = cv ? 12 : 9, grey = std("#9aa4ad", { roughness: .6 }), deck = std("#3c4248", { roughness: .9 }), white = std("#f2f4f6");
    add(flatExtrude(shape(L * .93, W * .88), -3, 1.2), dark, 0, 0, 0); add(flatExtrude(shape(L, W), 1, hh), grey, 0, 0, 0); add(box(L * 1.8, 1.1, W * 2.02), teamM, -L * .05, hh - 2, 0);
    if (cv) { const dk = add(box(L * 2.05, 1.4, W * 2.6), deck, 0, hh + .7, W * .12); dk.rotation.y = .04; add(box(L * 1.9, .3, .9), white, 0, hh + 1.5, W * .12); add(box(L * .9, .3, .7), white, -L * .1, hh + 1.5, -W * .5, .32);
      add(box(L * .32, 14, W * .45), grey, -L * .1, hh + 8, W * 1.05); add(cyl(.5, .5, 12), dark, -L * .1, hh + 21, W * 1.05); add(box(5, 1, 1.4), dark, -L * .1, hh + 25, W * 1.05);
      const jg = new THREE.Group(), jm = std("#eef2f6");   // v1.7 함재기 더 크고 밝게·5대(폰 화면에서 '항공모함'으로 읽히게) jg.add(new THREE.Mesh(box(9, 1.6, 1.8), jm)); const wgm = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(1, 0, 0), new THREE.Vector3(-3.5, 0, 5), new THREE.Vector3(-3.5, 0, -5)]), jm); wgm.geometry.setIndex([0, 1, 2]); wgm.geometry.computeVertexNormals(); jg.add(wgm);
      jg.add(new THREE.Mesh(box(2.2, 3.2, .5), teamM)).position.set(-3.6, 1.6, 0);   // 꼬리 날개 = 팀 색
      for (const [x, z] of [[L * .72, -W * .25], [L * .45, -W * .6], [L * .18, -W * .25], [-L * .55, -W * .55], [-L * .8, -W * .2]]) { const j = jg.clone(); j.scale.setScalar(1.55); j.position.set(x, hh + 2.6, z); j.rotation.y = .6; body.add(j); } }
    else { add(box(L * .7, 10, W * 1.2), grey, L * .15, hh + 5, 0); add(cyl(.6, .6, 14), dark, L * .2, hh + 16, 0); add(box(1, 1, 9), dark, L * .2, hh + 22, 0);
      const pad = add(cyl(W * .95, W * .95, .6, 20), deck, -L * .62, hh + .4, 0); void pad; add(box(7, .3, 1.2), white, -L * .62, hh + .8, 0); add(box(1.2, .3, 5.5), white, -L * .62 - 3, hh + .8, 0); add(box(1.2, .3, 5.5), white, -L * .62 + 3, hh + .8, 0);
      const hb = add(new THREE.CapsuleGeometry(2.2, 5, 3, 6), std("#5d6a52"), -L * .62, hh + 4, 0, 0, Math.PI / 2); void hb; add(box(22, .3, 1.2), dark, -L * .62, hh + 7, 0).rotation.y = .7; }
    const tu = new THREE.Group(); tu.position.set(L * .78, hh + .2, 0); const tb = new THREE.Mesh(cyl(3, 3.4, 3, 8), dark); tb.position.y = 1.5; tu.add(tb); const br = new THREE.Mesh(box(8, 1, 1), dark); br.position.set(4, 2.2, 0); tu.add(br); body.add(tu);
    body.userData.turs = [tu];
  } else if (k === "nuke") {   // 핵잠수함: 길고 검은 선체 · 높은 세일 · 미사일 해치 줄
    const L = R0 * 2.1, W = R0 * .5, hh = 4, hullD = std("#20262c", { roughness: .45, metalness: .35 });
    const e = new THREE.Shape(); e.absellipse(0, 0, L, W, 0, Math.PI * 2, false, 0);
    add(flatExtrude(e, -2, hh), hullD, 0, 0, 0); add(box(L * 1.7, .9, W * 2.02), teamM, 0, hh - 1.2, 0);
    add(box(L * .22, 13, W * .55), hullD, L * .28, hh + 6.5, 0); add(box(.9, 1, W * 2.2), hullD, L * .28, hh + 10, 0);
    for (let j = 0; j < 8; j++) for (const sd of [-1, 1]) add(cyl(1.2, 1.2, .8, 8), std("#59636d"), -L * .05 - j * L * .09, hh + .4, sd * W * .32);
    add(box(4, 6, .7), hullD, -L * .95, hh + 2, 0); add(box(4, .7, 8), hullD, -L * .95, hh + .5, 0);
  }
  if (!body.userData.turs) body.userData.turs = [];
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const mats = []; body.traverse(o => { if (o.isMesh && !mats.includes(o.material)) mats.push(o.material); }); mats.forEach(mm => rimify(mm, team, mm === teamM ? { s: b, k: "hull" } : null));
  return { g, body, turs: body.userData.turs, mats, hullM, sail: null, glow: glowSp };
}

// 돛 단계 깃발(겉모습만): 배 뒤쪽 작은 깃대 + 깃발, 색 = 돛 단계(무명 흰 · 바람 하늘 · 은빛 · 금빛 · 무지개)
const SAIL_C = ["#f4f6f8", "#8fd3ff", "#c9d2dc", "#ffcf4d", null].map(c => c && new THREE.Color(c));
const sailG = new THREE.PlaneGeometry(7, 4.2); sailG.translate(3.5, 0, 0); const poleG = new THREE.CylinderGeometry(.35, .35, 12, 5);
function addSail(body, s) { const R0 = D.ships[s].r * D.vs, L = D.look[s], g = new THREE.Group(); g.position.set(-R0 * .78, L.hh, 0);
  const pole = new THREE.Mesh(poleG, std("#2a3037")); pole.position.y = 6; g.add(pole);
  const m = new THREE.Mesh(sailG, new THREE.MeshBasicMaterial({ color: "#f4f6f8", side: THREE.DoubleSide })); m.position.y = 10; g.add(m); body.add(g); return m; }
// ───────── 섬·포대 ─────────
const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
// v2.2 섬 재질: 높이·법선으로 풀/바위/모래 자연 블렌딩 + 색 변화
function isleMat(baseCol, altCol, rough) {
  const m = new THREE.MeshStandardMaterial({ color: baseCol, roughness: rough, metalness: .02, flatShading: false });
  m.onBeforeCompile = sh => {
    sh.vertexShader = "varying vec3 vWPos; varying vec3 vWNorm;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvWPos = (modelMatrix * vec4(position, 1.0)).xyz; vWNorm = normalize((modelMatrix * vec4(normal, 0.0)).xyz);");
    sh.fragmentShader = `varying vec3 vWPos; varying vec3 vWNorm;
float ihash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float inoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ihash(i),ihash(i+vec2(1,0)),f.x),mix(ihash(i+vec2(0,1)),ihash(i+vec2(1,1)),f.x),f.y);}
\n` + sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
\tfloat hN = vWNorm.y;
\tfloat n1 = inoise(vWPos.xz * .08);
\tfloat n2 = inoise(vWPos.xz * .22 + 50.);
\tvec3 grassC = mix(vec3(.22,.42,.18), vec3(.32,.52,.22), n1);
\tvec3 rockC = mix(vec3(.42,.38,.32), vec3(.52,.48,.38), n2);
\tvec3 dirtC = mix(vec3(.55,.48,.35), vec3(.62,.55,.4), n1 * .5 + n2 * .5);
\tfloat grassF = smoothstep(.55,.85, hN) * smoothstep(1., 12., vWPos.y);
\tfloat rockF = 1. - smoothstep(.3,.7, hN);
\tvec3 tCol = mix(dirtC, grassC, grassF);
\ttCol = mix(tCol, rockC, rockF * .7);
\ttCol *= .85 + .3 * n1;
\tdiffuseColor.rgb = tCol;`);
  };
  m.customProgramCacheKey = () => "g038isle";
  return m;
}
// v2.2 야자수: 줄기(가늘고 약간 휜 원기둥) + 잎사귀(부채꼴 여러 장)
function buildPalmTree() {
  const g = new THREE.Group();
  // 줄기: 갈색 원기둥, 약간 기울임
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.6, 1.0, 14, 6), std("#6b4a2a", { flatShading: false, roughness: .95 }));
  trunk.position.y = 7; g.add(trunk);
  // 잎사귀: 얇은 콘 여러 개를 방사형으로
  const leafG = new THREE.ConeGeometry(1.8, 10, 4); leafG.translate(0, -4, 0); leafG.rotateX(-Math.PI * .35);
  const leafM = std("#2d7a28", { flatShading: false, roughness: .85, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(leafG, leafM);
    leaf.position.y = 14; leaf.rotation.y = i * Math.PI * 2 / 7;
    leaf.rotation.z = (Math.random() - .5) * .15;
    g.add(leaf);
  }
  // 코코넛 2~3개
  const cocoG = new THREE.SphereGeometry(.7, 6, 4), cocoM = std("#5a4020", { roughness: .9 });
  for (let i = 0; i < 2; i++) {
    const c = new THREE.Mesh(cocoG, cocoM);
    c.position.set(Math.cos(i * 2.5) * 1.2, 13.2, Math.sin(i * 2.5) * 1.2); g.add(c);
  }
  return g;
}
let palmProto = null;
function buildIsle(I) {
  const g = new THREE.Group(); g.position.set(I.x, 0, I.y);
  const shp = sc => { const s = new THREE.Shape(); I.v.forEach((v, j) => j ? s.lineTo(v[0] * sc, v[1] * sc) : s.moveTo(v[0] * sc, v[1] * sc)); s.closePath(); return s; };
  const halo = new THREE.Mesh(new THREE.CircleGeometry(I.r + 55, 40), new THREE.MeshBasicMaterial({ map: glowTex, color: "#7fe0e6", transparent: true, opacity: .45, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = .25; g.add(halo);
  // v2.2 해변: 부드러운 모래색 + 약간의 셸/웨이브 패턴
  const beachM = new THREE.MeshStandardMaterial({ color: "#c8b080", roughness: 1, metalness: 0, flatShading: false });
  const beach = new THREE.Mesh(flatExtrude(shp(1.12), -2, 1.2), beachM); beach.receiveShadow = true; g.add(beach);
  const foam = new THREE.Mesh(new THREE.RingGeometry(I.r * 1.12, I.r * 1.25, 48), new THREE.MeshBasicMaterial({ color: "#daf2ff", transparent: true, opacity: .4, depthWrite: false })); foam.rotation.x = -Math.PI / 2; foam.position.y = .35; g.add(foam); g.userData.foam = foam;
  // v2.2 지형: 높이/법선 기반 풀/바위/흙 블렌딩 셰이더
  const rockGeo = flatExtrude(shp(.92), 0, I.h, 3);
  rockGeo.computeVertexNormals();
  const rock = new THREE.Mesh(rockGeo, isleMat("#5e8f48", "#8a7c66", .9));
  rock.castShadow = rock.receiveShadow = true; g.add(rock); g.userData.rock = rock; g.userData.beach = beach;
  // v2.2 나무: 야자수로 교체
  const trees = I.trees.filter(t => !(I.fort >= 0 && Math.hypot(t[0], t[1]) < 24));
  if (trees.length) {
    if (!palmProto) palmProto = buildPalmTree();
    const treeGroup = new THREE.Group();
    trees.forEach(t => {
      const s = t[3] ? .6 : .75 + (t[2] - 5) * .08;
      const p = palmProto.clone(); p.position.set(t[0], I.h, t[1]);
      p.scale.setScalar(s); p.rotation.y = t[0] * .7 + t[1] * .3;
      // 살짝 기울기
      p.rotation.z = Math.sin(t[0] * .5) * .12; p.rotation.x = Math.cos(t[1] * .5) * .08;
      p.traverse(o => { if (o.isMesh) o.castShadow = true; });
      treeGroup.add(p);
    });
    g.add(treeGroup); g.userData.trees = treeGroup;
  }
  if (I.fort >= 0) {
    const f = new THREE.Group(); f.position.y = I.h + 2; g.add(f);
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(14, 17, 22, 8), std("#a6adb3", { roughness: .9 })); tw.position.y = 11; f.add(tw);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 16.5, 3, 8), std("#6e767d")); top.position.y = 23; f.add(top);
    const gun = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 3), std("#2c3339")); gun.position.set(6, 26, 0); f.add(gun);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 26), std("#2a3037")); pole.position.set(-8, 37, 0); f.add(pole);
    const flagM = new THREE.MeshStandardMaterial({ color: "#e9eef2", side: THREE.DoubleSide, roughness: .7 }), flag = new THREE.Mesh(new THREE.PlaneGeometry(14, 8, 6, 1), flagM); flag.position.set(-1, 45, 0); f.add(flag);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff5a46" })); lamp.position.set(0, 27, 0); f.add(lamp);
    f.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.userData.fort = { f, flag, flagM, gun, lamp, proc: [tw, top, gun], base: flag.geometry.attributes.position.array.slice() };
  }
  return g;
}

// ───────── 물 (v0.4 만화풍) ─────────
// 섬까지 거리(시작 때 한 번 굽기)로 얕은 청록 → 깊은 파랑, 섬 둘레 거품 띠 2줄이 숨쉬고, 큰 물결 하나 + 계단식 햇빛 반짝임. 바다 끝 밖은 더 깊은 색 + 하얀 파도 띠
function waterNormals(v = 0) {   // 1.1: v=1 은 Water2 식 두 번째 물결 지도(다른 주파수·위상) — 둘을 흐름 주기로 섞는다
  const N = 128, h = new Float32Array(N * N), c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"), img = x.createImageData(N, N);
  for (let k = 0; k < 5; k++) { const fx = (1 + k + v) * 2 * Math.PI / N, fy = (1 + (k * 2 + v) % 4) * 2 * Math.PI / N * (k % 2 ? -1 : 1), ph = k * 1.7 + v * 2.3, a = 1 / (1 + k * .7);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] += Math.sin(i * fx + j * fy + ph) * a; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = h[j * N + (i + 1) % N] - h[j * N + (i + N - 1) % N], dy = h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i], l = Math.hypot(dx, dy, .35), o = (j * N + i) * 4;
    img.data[o] = (-dx / l * .5 + .5) * 255; img.data[o + 1] = (-dy / l * .5 + .5) * 255; img.data[o + 2] = (.35 / l * .5 + .5) * 255; img.data[o + 3] = 255; }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function distTex() {   // 섬 가장자리까지 거리(바다 단위, 0~160 → 0~255). 8단위 = 1칸
  const W = Math.ceil(D.AW / 8), H = Math.ceil(D.AH / 8), a = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = i * 8 + 4, y = j * 8 + 4; let d = 160;
    for (const I of D.isles) { const e = Math.hypot(x - I.x, y - I.y) - I.r * 1.1; if (e < d) d = e; }
    for (const r of D.rocks || []) { const e = Math.hypot(x - r[0], y - r[1]) - r[2] * 1.15; if (e < d) d = e; }
    let rf = 0; for (const r of D.reefs || []) rf = Math.max(rf, 1 - Math.max(0, Math.min(1, (Math.hypot(x - r[0], y - r[1]) - r[2] + 12) / 14)));   // 암초 얕은 물(가장자리 부드럽게)
    const v = Math.round(Math.max(0, Math.min(1, d / 160)) * 255), o = (j * W + i) * 4; a[o] = v; a[o + 1] = Math.round(rf * 255); a[o + 2] = v; a[o + 3] = 255; }
  const t = new THREE.DataTexture(a, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const sunV = { value: new THREE.Vector3(0, 1, 0) }, _sv = new THREE.Vector3();
const WFLOW = { value: new THREE.Vector3(0, .075, .075) }; let water_U = null, refl = null;
// v1.9 바다 테마 10종(사용자: 물결이 너무 반복적) — 판마다 하나(판 시드로 골라 온라인도 같은 바다). 색 · 바람 · 물결 크기·세기 · 빛 그물 · 백파 · 너울 · 줄 물결 · 심해 빛줄기 · 햇빛 반짝임 · 하늘·안개·조명
//   [이름, 얕은, 깊은, 먼, 거품, 하늘, 안개, 해색, 해세기, 반구 위, 반구 아래, 반구 세기, 바람 x,y, 물결 반복, 물결 세기, 빛그물, 백파, 너울, 줄, 빛줄기, 반짝임 색, 반짝임 세기]
const SEAS = [
  ["맑은 바다", "#2a9fb8", "#1a6fa5", "#0f4a7c", "#e8f4f8", "#7cbfd8", "#8cc8dc", "#fff1d8", 1.75, "#e8f4f8", "#1f7a8a", 1.05, .42, .27, 7, .16, .55, 0, 0, 0, 0, "#ffffff", .28],
  ["새벽 남색", "#2a6a9a", "#122e68", "#0a1c42", "#dae2f0", "#6878aa", "#7880b0", "#ffcfae", 1.35, "#c0cadf", "#1a3560", .95, .21, .48, 6, .2, .22, .1, 0, 0, .25, "#ffd6b8", .45],
  ["열대 에메랄드", "#38c8a8", "#0e8f80", "#086a68", "#e8f8f4", "#78c8c0", "#88cec8", "#fff7de", 1.8, "#ecfaf6", "#1a8a7c", 1.1, .3, .18, 5, .13, .95, 0, 0, 0, 0, "#ffffff", .32],
  ["폭풍 회색", "#5a8890", "#344e56", "#223438", "#dce2e5", "#728690", "#828e96", "#dfe6ea", 1.0, "#b8c2c8", "#2e3e46", 1.15, .6, -.15, 9, .34, .08, .9, 0, 0, 0, "#e8eef2", .12],
  ["심해", "#1e6ca0", "#083060", "#041a3c", "#c8d8ee", "#4878a8", "#5882b0", "#e8f2ff", 1.45, "#b8ccee", "#0e2e58", 1.0, .27, .33, 8, .18, .3, 0, 0, 0, 1, "#cfe6ff", .35],
  ["석양", "#3898a0", "#1e4a80", "#2e3268", "#fce8d0", "#d88a60", "#dca078", "#ffb070", 1.6, "#f0ccaa", "#484068", .95, .36, .3, 7, .17, .3, 0, 0, 0, 0, "#ffb05a", .75],
  ["잔잔한 호수", "#4cb8a0", "#208898", "#186880", "#ecf8f4", "#7ec0cc", "#8ecad0", "#fff4e0", 1.7, "#e8f6f8", "#2a8890", 1.1, .1, .06, 4, .06, .45, 0, 0, 0, 0, "#ffffff", .5],
  ["대각 물결", "#30a8b0", "#146898", "#0e4878", "#e8f4f8", "#70b0cc", "#80b8d0", "#fff0d6", 1.7, "#e0f0f8", "#208890", 1.05, .45, .45, 10, .2, .45, 0, 0, 1, 0, "#ffffff", .3],
  ["원형 너울", "#2ea4ac", "#1464a0", "#0e4674", "#e8f4f8", "#6cacc8", "#7cb4cc", "#fff0d6", 1.7, "#deeef8", "#1e8488", 1.05, .3, .3, 7, .17, .4, 0, 1, 0, 0, "#ffffff", .3],
  ["백파 바다", "#32a0aa", "#125a90", "#0c406c", "#f0f4f8", "#68a4bc", "#78aec4", "#fff3dc", 1.65, "#deeef8", "#1a7a88", 1.1, .54, .36, 8, .26, .3, .75, 0, 0, 0, "#ffffff", .25],
];
// v2.2 스카이 돔: 테마별 [상단색, 하단색, 구름 밝기, 구름 밀도, 해 광채색]
const SEAS_SKY = [
  ["#1a6dcf", "#93d6f7", .85, .45, "#fff8e0"],   // 맑은 바다
  ["#0c1a4a", "#7d8cc4", .4, .3, "#ffcfae"],      // 새벽 남색
  ["#0e88a0", "#a9ecf0", .7, .35, "#fff7de"],      // 열대 에메랄드
  ["#2b3540", "#8b9ba4", 1, .7, "#dfe6ea"],        // 폭풍 회색
  ["#061a4e", "#5f91ca", .6, .4, "#e8f2ff"],       // 심해
  ["#2a1a5e", "#f3a978", .5, .3, "#ffb070"],       // 석양
  ["#1a7caa", "#a6e2f2", .65, .3, "#fff4e0"],      // 잔잔한 호수
  ["#1468a8", "#93d3f2", .75, .4, "#fff0d6"],      // 대각 물결
  ["#1264a4", "#90d0f0", .7, .38, "#fff0d6"],      // 원형 너울
  ["#0e5890", "#8fcbea", .8, .5, "#fff3dc"],       // 백파 바다
];
let skyDome = null, skyU = null;
function buildSkyDome() {
  const vs = `varying vec3 vWP;void main(){vWP=normalize((modelMatrix*vec4(position,1.)).xyz-cameraPosition);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const fs = `
uniform vec3 uTop,uBot,uSun;uniform float uCloud,uDens,uT;
varying vec3 vWP;
// value noise with smooth interpolation
float hash(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float vnoise(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*f*(f*(f*6.-15.)+10.);
  float a=hash(i),b=hash(i+vec3(1,0,0)),c=hash(i+vec3(0,1,0)),d=hash(i+vec3(1,1,0)),
        e=hash(i+vec3(0,0,1)),g=hash(i+vec3(1,0,1)),h=hash(i+vec3(0,1,1)),k=hash(i+vec3(1,1,1));
  return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),mix(mix(e,g,f.x),mix(h,k,f.x),f.y),f.z);}
float fbm(vec3 p){float v=0.,a=.6;for(int i=0;i<5;i++){v+=a*vnoise(p);p=p*2.05+vec3(.1);a*=.45;}return v;}
void main(){
  vec3 dir=normalize(vWP);
  float h=dir.y*.5+.5;
  vec3 grad=mix(uBot,uTop,smoothstep(0.,.65,h));
  // 큰 뭉글 구름: 낮은 주파수, xz 평면에 넓게 펼침
  float cht=smoothstep(.18,.5,h)*smoothstep(.85,.65,h);
  vec3 cp=dir*vec3(.6,.15,.6)+vec3(uT*.006,0.,uT*.004);
  float c1=fbm(cp*.8);
  float c2=fbm(cp*1.6+vec3(3.3,1.7,2.1));
  float c=mix(c1,c2,.35)*cht;
  c=smoothstep(.32-uDens*.12,.58,c)*uCloud;
  // 구름 가장자리 부드럽게 + 밝기 변화
  vec3 cBright=mix(vec3(1.),uSun,.2);
  vec3 cDark=mix(uBot,vec3(.85),.5);
  vec3 cCol=mix(cDark,cBright,smoothstep(.1,.6,c));
  grad=mix(grad,cCol,c*.82);
  // 수평선 헤이즈: 안개와 자연스럽게 연결
  float haze=1.-smoothstep(0.,.15,abs(h-.48));
  grad=mix(grad,mix(uBot,vec3(1.),.3),haze*.4);
  gl_FragColor=vec4(grad,1.);}`;
  const u = {
    uTop: { value: new THREE.Color("#1a6dcf") },
    uBot: { value: new THREE.Color("#93d6f7") },
    uSun: { value: new THREE.Color("#fff8e0") },
    uCloud: { value: .85 }, uDens: { value: .45 }, uT: waterT
  };
  const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5500, 32, 24), m);
  dome.renderOrder = -100;
  skyU = u; skyDome = dome;
  return dome;
}
let seaNow = 0, waterMat = null;
G3D.seaNames = SEAS.map(q => q[0]);
G3D.setSea = function (i) {
  if (!water_U) return -1; const q = SEAS[((i | 0) % SEAS.length + SEAS.length) % SEAS.length]; seaNow = SEAS.indexOf(q); const U = water_U, C = v => new THREE.Color(v);
  U.uShallow.value.set(q[1]); U.uDeep.value.set(q[2]); U.uFar.value.set(q[3]); U.uFoam.value.set(q[4]); U.uSky.value.set(q[5]);
  if (skyU) { const sk = SEAS_SKY[seaNow] || SEAS_SKY[0]; skyU.uTop.value.set(sk[0]); skyU.uBot.value.set(sk[1]); skyU.uCloud.value = sk[2]; skyU.uDens.value = sk[3]; skyU.uSun.value.set(sk[4]); }
  scene.background = null; scene.fog.color.set(q[6]); sun.color.set(q[7]); sun.intensity = q[8]; hemi.color.set(q[9]); hemi.groundColor.set(q[10]); hemi.intensity = q[11];
  U.uWind.value.set(q[12], q[13]); if (waterMat) { waterMat.normalMap.repeat.set(q[14], q[14]); waterMat.normalScale.set(q[15], q[15]); }
  U.uCaus.value = q[16]; U.uCap.value = q[17]; U.uSwell.value = q[18]; U.uStripe.value = q[19]; U.uRay.value = q[20]; U.uGlint.value.set(q[21]); U.uGl.value = q[22];
  return seaNow; };
G3D.sea = () => seaNow;
function flowStep(T) { const cyc = .15, half = cyc / 2, x = (T * .03) % cyc; let y = x + half; if (y >= cyc) y -= cyc; WFLOW.value.set(x, y, half); }   // Water2 와 같은 주기(0.15)·속도(0.03)
function buildWater() {
  const n = waterNormals(); n.repeat.set(7, 7);
  const m = new THREE.MeshStandardMaterial({ color: "#2a8fd0", roughness: .42, metalness: 0, normalMap: n, normalScale: new THREE.Vector2(.16, .16) });
  const cr = (D.currents || []).slice(0, 4), CR = [], CV = []; for (let k = 0; k < 4; k++) { const c = cr[k] || [0, 0, 0, 0, 0, 0]; CR.push(new THREE.Vector4(c[0], c[1], c[2], c[3])); CV.push(new THREE.Vector2(c[4], c[5])); }
  const U = { uCurR: { value: CR }, uCurV: { value: CV }, uT: waterT, uDist: { value: distTex() }, uArena: { value: new THREE.Vector2(D.AW, D.AH) }, uShallow: { value: new THREE.Color("#3fd6cf") }, uDeep: { value: new THREE.Color("#1f86c9") }, uFar: { value: new THREE.Color("#185f9c") }, uFoam: { value: new THREE.Color("#f2fbff") }, uSunV: sunV,
    uN1: { value: waterNormals(1) }, uFlow: WFLOW, uRefl: { value: null }, uTexM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uSky: { value: new THREE.Color("#93d6f7") },
    uWind: { value: new THREE.Vector2(.4, .25) }, uCaus: { value: .55 }, uCap: { value: 0 }, uSwell: { value: 0 }, uStripe: { value: 0 }, uRay: { value: 0 }, uGlint: { value: new THREE.Color("#ffffff") }, uGl: { value: .28 } };   // v1.9 바다 테마
  U.uN1.value.wrapS = U.uN1.value.wrapT = THREE.RepeatWrapping; water_U = U;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = "uniform mat4 uTexM; varying vec2 vW; varying vec4 vRC;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvW = ( modelMatrix * vec4( transformed, 1.0 ) ).xz; vRC = uTexM * vec4( transformed, 1.0 );");
    // Water2(three.js r158 examples/jsm/objects/Water2.js, MIT) 의 흐름 주기 기법: 물결 지도 2장을 흐름 방향으로 밀고, 반 주기 엇갈려 섞어 끊김 없이 흐르게 한다.
    //   흐름 방향 = 바람(기본) · 해류 칸 안에서는 해류 방향(셰이더가 색 단계에서 gFlow 로 정함). 반사 = Reflector 렌더 타깃을 물결로 일렁여 배·섬만 비친다(하늘색은 빼서 만화 색 유지)
    sh.fragmentShader = "uniform float uT; uniform sampler2D uDist, uN1, uRefl; uniform vec2 uArena; uniform vec3 uShallow, uDeep, uFar, uFoam, uSunV, uFlow, uSky; uniform float uReflOn, uCaus, uCap, uSwell, uStripe, uRay, uGl; uniform vec2 uWind; uniform vec3 uGlint; uniform vec4 uCurR[4]; uniform vec2 uCurV[4]; varying vec2 vW; varying vec4 vRC; float gFoam; vec2 gFlow; vec3 gN;\n" + sh.fragmentShader
      .replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;", `vec2 wob = vec2( sin( vW.y * 0.0042 + vW.x * 0.0011 ), cos( vW.x * 0.0037 - vW.y * 0.0013 ) ) * 0.42;   // v1.9 7×7 타일 반복이 눈에 띄지 않게
	vec3 n0 = texture2D( normalMap, vNormalMapUv + wob + gFlow * uFlow.x ).xyz * 2.0 - 1.0;
	vec3 n1 = texture2D( uN1, vNormalMapUv * 0.83 - wob * 0.7 + gFlow * uFlow.y ).xyz * 2.0 - 1.0;
	vec3 nb = texture2D( normalMap, vNormalMapUv * 0.31 + vec2( -uT * 0.002, uT * 0.003 ) ).xyz * 2.0 - 1.0;
	vec3 mapN = normalize( mix( n0, n1, abs( uFlow.z - uFlow.x ) / uFlow.z ) + nb * 0.6 ); gN = mapN;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
	vec2 auv = vW / uArena;
	float inA = step( 0.0, auv.x ) * step( auv.x, 1.0 ) * step( 0.0, auv.y ) * step( auv.y, 1.0 );
	vec4 dt4 = texture2D( uDist, clamp( auv, 0.0, 1.0 ) );
	float di = mix( 160.0, dt4.r * 160.0, inA ), reef = dt4.g * inA;
	gFlow = uWind;
	vec2 rq = vec2( sin( vW.y * 0.045 + uT * 1.1 ), cos( vW.x * 0.04 - uT * 0.9 ) );   // 굴절: 얕은 물 바닥 경계가 물결에 일렁임
	float diR = mix( 160.0, texture2D( uDist, clamp( auv + rq * 0.0016, 0.0, 1.0 ) ).r * 160.0, inA );
	float shal = 1.0 - smoothstep( 0.0, 120.0, diR );
	vec3 wc = mix( uDeep, uShallow, shal * shal );
	wc *= 1.0 + 0.02 * sin( vW.x * 0.011 + uT * 0.45 ) * sin( vW.y * 0.008 - uT * 0.32 );   // v2.5 물색 흔들림 축소
	{ vec2 cp = vW * 0.05; float cs = 0.0; for ( int i = 0; i < 3; i ++ ) { cp += vec2( sin( cp.y * 1.3 + uT * 0.8 ), cos( cp.x * 1.1 - uT * 0.7 ) ) * 0.7; cs += abs( sin( cp.x + cp.y ) ); }
	  wc += vec3( 0.75, 1.0, 0.95 ) * pow( max( 0.0, 1.0 - cs / 3.0 ), 3.0 ) * shal * uCaus; }   // 얕은 물 바닥 빛 그물(굴절된 햇빛) · v1.9 테마별 세기
	float b1 = 1.0 - smoothstep( 0.0, 2.6, abs( di - ( 5.0 + 2.0 * sin( uT * 1.3 + vW.x * 0.01 ) ) ) );
	float b2 = 1.0 - smoothstep( 0.0, 2.0, abs( di - ( 18.0 + 3.0 * sin( uT * 0.9 + vW.y * 0.013 ) ) ) );
	gFoam = max( b1, b2 * 0.5 ) * inA * 0.4;   // v2.5 바다 이펙트 축소: 거품 40%로
	{ vec2 wd = normalize( uWind ), wn = vec2( -wd.y, wd.x );   // v1.9 테마: 백파(바람 따라 부서지는 흰 물마루) · 원형 너울 · 대각 줄 물결 · 심해 빛줄기
	  float cp1 = sin( dot( vW, wd ) * 0.055 - uT * 1.7 + sin( dot( vW, wn ) * 0.021 + uT * 0.3 ) * 2.6 ), cp2 = sin( dot( vW, wn ) * 0.043 + uT * 0.6 + sin( dot( vW, wd ) * 0.017 ) * 2.0 );
	  gFoam = max( gFoam, smoothstep( 0.9, 1.0, cp1 * cp2 ) * uCap * 0.3 * inA );   // v2.5 백파 축소
	  float sw = sin( length( vW - uArena * 0.5 ) * 0.032 - uT * 1.15 ); wc *= 1.0 + 0.03 * uSwell * sw; gFoam = max( gFoam, smoothstep( 0.975, 1.0, sw ) * uSwell * 0.12 * inA );   // v2.5 너울 축소
	  float ds = sin( dot( vW, vec2( 0.7071, 0.7071 ) ) * 0.045 - uT * 1.0 + sin( dot( vW, vec2( -0.7071, 0.7071 ) ) * 0.012 ) * 1.5 ); wc *= 1.0 + 0.025 * uStripe * ds; gFoam = max( gFoam, smoothstep( 0.985, 1.0, ds ) * uStripe * 0.1 * inA );   // v2.5 줄무늬 축소
	  wc += vec3( 0.25, 0.55, 0.75 ) * uRay * pow( max( 0.0, sin( vW.x * 0.0065 + vW.y * 0.0035 + sin( uT * 0.21 ) * 2.0 ) ), 10.0 ) * 0.15 * ( 1.0 - shal ); }   // v2.5 심해 빛줄기 축소
	wc = mix( wc, vec3( 0.55, 0.92, 0.84 ), reef * 0.55 );   // 암초: 밝은 청록 + 잔 거품 점
	gFoam = max( gFoam, reef * step( 0.86, sin( vW.x * 0.21 + sin( vW.y * 0.13 ) * 2.0 ) * sin( vW.y * 0.19 + uT * 0.6 ) ) * 0.2 );   // v2.5 암초 거품 축소
	for ( int k = 0; k < 4; k ++ ) { vec4 r = uCurR[ k ]; vec2 cv = uCurV[ k ]; if ( length( cv ) < 0.1 ) continue;   // 해류: 흐르는 하얀 줄무늬
		float inR = step( r.x, vW.x ) * step( vW.x, r.z ) * step( r.y, vW.y ) * step( vW.y, r.w ); if ( inR < 0.5 ) continue;
		vec2 d = normalize( cv ), n = vec2( -d.y, d.x ); float along = dot( vW, d ) - uT * length( cv ) * 1.4, across = dot( vW, n );
		float st = smoothstep( 0.82, 1.0, sin( along * 0.09 ) ) * smoothstep( 0.55, 1.0, sin( across * 0.12 ) );
		wc = mix( wc, uShallow, 0.18 ); gFoam = max( gFoam, st * 0.25 ); gFlow = d * clamp( length( cv ) / 25.0, 1.0, 3.0 ); }   // v2.5 해류 거품 축소
	float ox = max( max( -vW.x, vW.x - uArena.x ), max( -vW.y, vW.y - uArena.y ) );
	wc = mix( wc, uFar, smoothstep( 0.0, 260.0, ox ) );
	gFoam = max( gFoam, ( 1.0 - smoothstep( 0.0, 3.0, abs( ox - 7.0 - 3.0 * sin( uT * 1.1 + ( vW.x + vW.y ) * 0.02 ) ) ) ) * 0.35 );   // v2.5 경계 거품 축소
	diffuseColor.rgb = mix( wc, uFoam, gFoam );`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>
	vec3 rv = reflect( -normalize( vViewPosition ), normal );
	gl_FragColor.rgb += step( 0.996, max( dot( rv, uSunV ), 0.0 ) ) * uGlint * uGl * 0.4 * ( 1.0 - gFoam );   // v2.5 햇빛 반짝임 대폭 축소
	if ( uReflOn > 0.5 ) { vec2 ruv = vRC.xy / vRC.w + gN.xy * 0.03; vec3 rf = texture2D( uRefl, ruv ).rgb;
	  float ob = smoothstep( 0.06, 0.22, length( rf - uSky ) ) * ( 1.0 - gFoam );   // 하늘이 아닌 것(배·섬·불빛)만
	  gl_FragColor.rgb = mix( gl_FragColor.rgb, rf * vec3( 0.62, 0.78, 0.86 ) + vec3( 0.02, 0.06, 0.1 ), ob * 0.5 ); }`); };
  m.customProgramCacheKey = () => "g038water"; waterMat = m;
  const w = new THREE.Mesh(new THREE.PlaneGeometry(6400, 6400), m); w.rotation.x = -Math.PI / 2; w.receiveShadow = true; return w;
}

// ───────── 탄·상자 풀 ─────────
function pool(make, n) { const a = []; for (let i = 0; i < n; i++) { const o = make(); o.visible = false; scene.add(o); a.push(o); } a.n = 0; return a; }
const take = P => { if (P.n >= P.length) return null; const o = P[P.n++]; o.visible = true; return o; };
const endPool = P => { for (let i = P.n; i < P.length; i++) P[i].visible = false; P.n = 0; };
let cardP, shellP, bigShellP, mslP, torpP, mineP, crateP, ringP, glowP, tracerP, zoneP, colP, jetP;
function buildPools() {
  const shellG = new THREE.SphereGeometry(1.9, 8, 6);
  shellP = pool(() => { const o = new THREE.Mesh(shellG, new THREE.MeshBasicMaterial({ color: "#fff2c8" })); o.castShadow = true; return o; }, 160);
  bigShellP = pool(() => { const o = new THREE.Mesh(shellG, new THREE.MeshBasicMaterial({ color: "#ffb36b" })); o.scale.setScalar(1.5); o.castShadow = true; return o; }, 60);
  const mslG = new THREE.ConeGeometry(1.4, 8, 6); mslG.rotateZ(-Math.PI / 2);
  mslP = pool(() => { const g = new THREE.Group(), b = new THREE.Mesh(mslG, std("#e8eef4", { flatShading: false })); b.castShadow = true; g.add(b);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#ffb45a", blending: THREE.AdditiveBlending, depthWrite: false })); fl.scale.setScalar(9); fl.position.x = -5; g.add(fl); g.userData.b = b; return g; }, 70);
  const torG = new THREE.CapsuleGeometry(1.4, 9, 3, 6); torG.rotateZ(Math.PI / 2);
  torpP = pool(() => new THREE.Mesh(torG, new THREE.MeshStandardMaterial({ color: "#2a3540", transparent: true, opacity: .75 })), 40);
  const mineG = new THREE.IcosahedronGeometry(4.5, 0);
  mineP = pool(() => { const g = new THREE.Group(), b = new THREE.Mesh(mineG, std("#2a3644", { metalness: .4, roughness: .5 })); b.castShadow = true; g.add(b);
    const l = new THREE.Mesh(new THREE.SphereGeometry(1.3, 6, 4), new THREE.MeshBasicMaterial({ color: "#ff3b3b" })); l.position.y = 4.5; g.add(l); g.userData.l = l; return g; }, 20);
  const icon = k => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#e0a84a"; x.fillRect(0, 0, 64, 64); x.strokeStyle = "#5a3a18"; x.lineWidth = 6; x.strokeRect(3, 3, 58, 58); x.fillStyle = k ? "#ffcf4d" : "#3fd170";
    if (!k) { x.fillRect(26, 12, 12, 40); x.fillRect(12, 26, 40, 12); } else { x.beginPath(); x.moveTo(38, 8); x.lineTo(16, 36); x.lineTo(30, 36); x.lineTo(24, 56); x.lineTo(48, 26); x.lineTo(34, 26); x.closePath(); x.fill(); x.strokeStyle = "#6a4a10"; x.lineWidth = 2; x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const icon2 = k => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, k ? "#b98cff" : "#ffe27a"); gr.addColorStop(1, k ? "#6b3fd0" : "#d99a1e"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); x.strokeStyle = "#fff6d6"; x.lineWidth = 5; x.strokeRect(3, 3, 58, 58);
    x.fillStyle = "#fffbe8"; x.beginPath(); if (!k) { x.arc(32, 32, 14, 0, 7); x.fill(); x.fillStyle = "#d99a1e"; x.font = "900 20px sans-serif"; x.textAlign = "center"; x.fillText("$", 32, 39); } else { for (let i = 0; i < 10; i++) { const r = i % 2 ? 8 : 19, a = i * Math.PI / 5 - Math.PI / 2; x.lineTo(32 + Math.cos(a) * r, 33 + Math.sin(a) * r); } x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };   // v0.6 중앙 보급: 금괴(금색 동전) · 정예 보급(보라 별)
  const topT = [icon(0), icon(1), icon2(0), icon2(1)], side = std("#9a6a34");
  crateP = pool(() => { const g = new THREE.Group(), mt = [side, side, new THREE.MeshStandardMaterial({ map: topT[0] }), side, side, side], b = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 14), mt); b.castShadow = true; g.add(b);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(20, 24), new THREE.MeshBasicMaterial({ map: glowTex, color: "#ffcf4d", transparent: true, opacity: .5, depthWrite: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = -4.5; g.add(halo);
    g.userData = { b, mt, topT }; return g; }, 8);
  cardP = pool(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); sp.center.set(.5, .15); return sp; }, 16);   // v2.0.4 그림 이펙트
  const ringG = new THREE.RingGeometry(.86, 1, 48); ringG.rotateX(-Math.PI / 2);
  ringP = pool(() => new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 44);
  glowP = pool(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), 34);
  // v0.4: 외눈 저격포 탄(가늘고 긴 빛) · 마법 자리(소용돌이·번개 예고, 보라 소용돌이 무늬) · 물기둥(격침·큰 폭발)
  const trG = new THREE.BoxGeometry(18, 1.2, 1.2);
  tracerP = pool(() => new THREE.Mesh(trG, new THREE.MeshBasicMaterial({ color: "#fff6c8", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 60);
  const swirl = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.translate(64, 64);
    for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); for (let a = 0; a < 5.5; a += .1) { const r = 6 + a * 10.5; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.strokeStyle = "rgba(255,255,255,.95)"; x.lineWidth = 6; x.lineCap = "round"; x.stroke(); }
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 64); g.addColorStop(0, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(-64, -64, 128, 128);
    return new THREE.CanvasTexture(c); })();
  const zG = new THREE.CircleGeometry(1, 40); zG.rotateX(-Math.PI / 2);
  zoneP = pool(() => new THREE.Mesh(zG, new THREE.MeshBasicMaterial({ map: swirl, color: "#b98cff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 8);
  const cG = new THREE.CylinderGeometry(.35, 1, 1, 14, 1, true); cG.translate(0, .5, 0);
  colP = pool(() => new THREE.Mesh(cG, new THREE.MeshBasicMaterial({ color: "#eaf8ff", transparent: true, opacity: .7, depthWrite: false, side: THREE.DoubleSide })), 12);
  // v0.6 전투기(함재기·폭격기): 동체 + 삼각 날개 + 꼬리 · 팀색 날개 · 뒤에 불꽃
  const fus = new THREE.CylinderGeometry(.9, 1.4, 12, 6); fus.rotateZ(-Math.PI / 2);
  const wing = new THREE.BufferGeometry(); wing.setAttribute("position", new THREE.Float32BufferAttribute([2, 0, 0, -4, 0, 7.5, -4, 0, -7.5, 2, 0, 0, -4, 0, -7.5, -4, 0, 7.5], 3)); wing.computeVertexNormals();
  const tail = new THREE.BufferGeometry(); tail.setAttribute("position", new THREE.Float32BufferAttribute([-3, 0, 0, -6, 4, 0, -6.5, 0, 0, -3, 0, 0, -6.5, 0, 0, -6, 4, 0], 3)); tail.computeVertexNormals();
  jetP = pool(() => { const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const bm = std("#eef2f5", { roughness: .35, metalness: .2, side: THREE.DoubleSide }), wm = std("#3f8cf0", { roughness: .5, side: THREE.DoubleSide, emissive: new THREE.Color("#1a2a40") });
    const f = new THREE.Mesh(fus, bm), w = new THREE.Mesh(wing, wm), t = new THREE.Mesh(tail, bm); f.castShadow = w.castShadow = true; body.add(f, w, t);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: "#ffb45a", blending: THREE.AdditiveBlending, depthWrite: false })); fl.scale.setScalar(6); fl.position.x = -7; body.add(fl); g.userData = { body, wm }; return g; }, 16);
}

// ───────── 파티클(게임 쪽 풀을 GPU 점으로) ─────────
const PCAP = 400;   // GPU 점 묶음(일반·더해 그림) 각각 최대 400 = 게임 쪽 파티클 풀 상한(보통 400 · 가볍게 160)과 같은 수
function makePoints(additive) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PCAP * 3), 3)); geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(PCAP * 4), 4)); geo.setAttribute("size", new THREE.BufferAttribute(new Float32Array(PCAP), 1)); geo.setAttribute("kind", new THREE.BufferAttribute(new Float32Array(PCAP), 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    // 1.1 입자 모양(지시 #117): kind = 종류 + 0~0.9 씨앗. 0 화염(흰 심 → 노랑 → 주황 혀) · 1 연기(울퉁불퉁 뭉게 + 아래 그늘) · 2 물보라(밝은 물방울 + 반짝) · 3 파편(모난 조각) · 4 불똥(빛 십자) · 5 물거품(납작 흰 거품)
    vertexShader: "attribute float size; attribute vec4 color; attribute float kind; varying vec4 vC; varying float vK; varying float vS; uniform float uScale; void main(){ vC = color; vK = floor(kind + 0.001); vS = fract(kind + 0.001) * 6.2831; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: `varying vec4 vC; varying float vK; varying float vS;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d), an = atan(d.y, d.x); vec3 c = vC.rgb; float a;
  if (vK < 0.5) { float lobe = 0.40 + 0.08 * sin(an * 5.0 + vS) + 0.04 * sin(an * 9.0 - vS * 2.0); a = smoothstep(lobe, lobe * 0.35, r);
    c = mix(c, vec3(1.0, 0.98, 0.86), smoothstep(0.22, 0.0, r)); c = mix(c, vec3(1.0, 0.45, 0.12), smoothstep(0.18, 0.42, r) * 0.6); }
  else if (vK < 1.5) { float edge = 0.44 + 0.05 * sin(an * 4.0 + vS) + 0.035 * sin(an * 7.0 + vS * 1.7); a = smoothstep(edge, edge - 0.16, r);
    float bump = 0.5 + 0.5 * sin(d.x * 18.0 + vS) * sin(d.y * 16.0 - vS); c *= 0.78 + 0.32 * (0.5 - d.y) + 0.1 * bump; }
  else if (vK < 2.5) { a = smoothstep(0.5, 0.22, r); c = mix(c, vec3(1.0), smoothstep(0.3, 0.0, length(d + vec2(0.1, 0.12)))); }
  else if (vK < 3.5) { vec2 q = mat2(cos(vS), -sin(vS), sin(vS), cos(vS)) * d; float b = max(abs(q.x) * 1.3, abs(q.y) * 0.9 + abs(q.x) * 0.35); a = step(b, 0.36); c *= 0.8 + 0.5 * step(q.y, -0.05); }
  else if (vK < 4.5) { float cr = min(abs(d.x), abs(d.y)); a = max(smoothstep(0.5, 0.0, r) * smoothstep(0.08, 0.0, cr), smoothstep(0.22, 0.0, r)); c = mix(c, vec3(1.0), smoothstep(0.15, 0.0, r)); }
  else { float e = 0.42 + 0.06 * sin(an * 6.0 + vS); a = smoothstep(e, e - 0.2, r) * (0.75 + 0.25 * sin(d.x * 30.0 + vS)); }
  if (a < 0.01) discard; gl_FragColor = vec4(c, vC.a * a); }` });
  const p = new THREE.Points(geo, mat); p.frustumCulled = false; p.renderOrder = 5; scene.add(p); return p;
}
let ptsN, ptsA; const PKEYS = ["position", "color", "size", "kind"];
const cCache = new Map(); const pc = s => { let v = cCache.get(s); if (!v) { const [c] = col(s); v = [c.r, c.g, c.b]; cCache.set(s, v); } return v; };
function fillPoints(parts, glows) {
  const fill = (P, add) => { const pos = P.geometry.attributes.position.array, cl = P.geometry.attributes.color.array, sz = P.geometry.attributes.size.array, kd = P.geometry.attributes.kind.array; let n = 0;
    for (const p of parts) { if (n >= PCAP) break; const isAdd = p.k === 0 || p.k === 4; if (isAdd !== add) continue; const u = p.life / p.max, c = pc(p.c);
      pos[n * 3] = p.x; pos[n * 3 + 1] = Math.max(.2, p.z); pos[n * 3 + 2] = p.y; cl[n * 4] = c[0]; cl[n * 4 + 1] = c[1]; cl[n * 4 + 2] = c[2];
      cl[n * 4 + 3] = p.k === 1 ? .6 * u : p.k === 2 ? .9 * Math.min(1, u * 2) : p.k === 5 ? .5 * u : u; sz[n] = p.r * (p.k === 5 ? 2.4 : 3.6) * (p.k === 0 ? .6 + u * .7 : 1); kd[n] = p.k + ((p.seed || (p.seed = .05 + Math.random() * .85)) % .9); n++; }
    P.geometry.setDrawRange(0, n); if (!n && !P.userData.n) return; P.userData.n = n;   // 비었으면 다시 올리지 않음
    const A = P.geometry.attributes; for (const k of PKEYS) { const at = A[k]; at.updateRange.offset = 0; at.updateRange.count = Math.max(1, n) * at.itemSize; at.needsUpdate = true; } };
  fill(ptsN, false); fill(ptsA, true);
  endPool(glowP);
  for (const g of glows) { const s = take(glowP); if (!s) break; const u = g.t / g.dur; s.position.set(g.x, g.z, g.y); s.scale.setScalar(g.r * 2.4 * (1 + u * .6)); s.material.color.copy(glowC(g.col)); s.material.opacity = .9 * (1 - u); }
}

// ───────── 초기화 ─────────
// v0.6 맵 구조물: 수리 도크(부두 + 크레인) · 자원 거점(작은 플랫폼 + 깃발) · 맵 시장(차양 바지선) · 기지 상점 키오스크(분류 색 지붕)
const postFlags = [];
// v0.8 지시 #103-4 출발 지점: '생 바다' 대신 우리 기지 항구 — 바다 끝 너머(배가 못 가는 곳)에 부두·잔교·크레인·창고·등대 2개, 그 뒤로 섬 실루엣.
//   잔교만 출발 자리 사이로 짧게 들어온다(충돌 없음, 배는 잔교 끝보다 앞에서 출발). 팀 색은 보는 사람 기준(우리 = 파랑)이라 그릴 때마다 맞춘다. 빨강 기지는 180° 돌린 자리
const harbor = { teamM: [[], []], beams: [], lamps: [] };
function buildHarbor() {
  const conc = std("#c3c8cc", { roughness: .95 }), concD = std("#9aa1a7", { roughness: .95 }), wood = std("#7b5c3e", { roughness: .9 }), steel = std("#39424b", { roughness: .5, metalness: .3 }),
    white = std("#f1f3f4", { roughness: .7 }), redB = std("#d9433b", { roughness: .7 }), roofG = std("#5f6b75", { roughness: .8 }), hill = std("#3d6b4a", { roughness: 1 }), hill2 = std("#4f7d8a", { roughness: 1 }), rockM = std("#7d7466", { roughness: 1 });
  const W = D.AW, H = D.AH, hillG = new THREE.DodecahedronGeometry(1, 1);
  for (const t of [0, 1]) {
    const g = new THREE.Group(), tm = std(t ? "#e8524f" : "#3f8cf0", { roughness: .6 }), tmD = std(t ? "#93262a" : "#1d4f94", { roughness: .6 }); harbor.teamM[t].push(tm, tmD);
    const box = (w, h, d, m, x, y, z, ry) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); if (ry) o.rotation.y = ry; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    const cyl = (r1, r2, h, m, x, y, z, n) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n || 10), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    // 부두(바다 끝 바로 뒤) + 앞면 콘크리트 띠 + 계선주
    box(820, 7, 95, conc, 800, 3.5, H + 58); box(820, 2.2, 6, concD, 800, 7.2, H + 12);
    for (let x = 410; x <= 1190; x += 52) cyl(2, 2.4, 4.5, steel, x, 9, H + 16, 8);
    // 잔교 4개(출발 자리 사이) — 나무 판 + 기둥
    for (const x of [620, 740, 860, 980]) { box(15, 3, 62, wood, x, 5, H - 18); for (const dz of [-44, -14]) for (const dx of [-6, 6]) cyl(1.2, 1.2, 9, wood, x + dx, 1.5, H + dz, 6); }
    // 창고 3동(팀 색 지붕) · 컨테이너 · 크레인 2기(팀 색)
    for (const [x, w] of [[520, 90], [800, 120], [1080, 90]]) { box(w, 26, 46, white, x, 20, H + 78); box(w + 6, 4, 50, tmD, x, 35, H + 78); box(w * .3, 14, 1, concD, x, 14, H + 54.6); }
    for (const [x, c] of [[640, "#c9a26b"], [660, "#6aa0d8"], [945, "#d9433b"], [965, "#8fbf6a"], [955, "#c9a26b"]]) box(18, 9, 8, std(c, { roughness: .8 }), x, 11.5 + (x === 955 ? 9 : 0), H + 36);
    for (const x of [580, 1020]) { for (const dx of [-9, 9]) box(3, 52, 3, tm, x + dx, 33, H + 30); box(24, 4, 4, tm, x, 60, H + 30); box(4, 4, 70, tm, x, 60, H + 8); box(8, 6, 8, steel, x, 56, H - 18); }
    // 방파제 끝 등대 2개(흰·빨강 띠, 불빛 + 도는 빛줄기)
    for (const x of [395, 1205]) { box(60, 6, 34, rockM, x, 2, H + 30); const tw = new THREE.Group(); tw.position.set(x, 5, H + 26); g.add(tw);
      [[0, white], [1, redB], [2, white], [3, redB]].forEach(([j, mm]) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(7 - j * .9, 7.6 - j * .9, 13, 12), mm); o.position.y = 6.5 + j * 13; o.castShadow = true; tw.add(o); });
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 7, 10), new THREE.MeshStandardMaterial({ color: "#fff3c4", emissive: new THREE.Color("#ffd166"), emissiveIntensity: 1 })); cab.position.y = 58; tw.add(cab);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(6.5, 6, 10), redB); cap.position.y = 64.5; tw.add(cap); harbor.lamps.push(cab);
      const beam = new THREE.Mesh(new THREE.ConeGeometry(18, 150, 16, 1, true), new THREE.MeshBasicMaterial({ color: "#fff0b8", transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.geometry.translate(0, -75, 0); beam.geometry.rotateZ(Math.PI / 2); const piv = new THREE.Group(); piv.position.y = 58; piv.add(beam); tw.add(piv); harbor.beams.push(piv); }
    // 뒤쪽 섬 실루엣(안개에 묻혀 멀리 보이는 언덕 줄)
    for (const [x, dz, sx, sy, sz, m] of [[180, 230, 210, 70, 120, hill], [520, 300, 260, 95, 140, hill2], [880, 250, 230, 60, 120, hill], [1250, 320, 300, 110, 160, hill2], [1560, 240, 200, 65, 110, hill], [-120, 330, 260, 90, 150, hill2], [1850, 330, 240, 85, 140, hill2]]) {
      const o = new THREE.Mesh(hillG, m); o.position.set(x, -sy * .25, H + dz); o.scale.set(sx, sy, sz); o.rotation.y = x * .01; o.receiveShadow = true; g.add(o); }
    if (t) { g.rotation.y = Math.PI; g.position.set(W, 0, H); }   // 빨강 기지 = 가운데 축으로 180°
    scene.add(g);
  }
}
const shopMeshes = [];   // v2.9: noShop 시 숨길 3D 오브젝트
function buildMapBits() {
  const wood = std("#8a6a48", { roughness: .9 }), conc = std("#b9bfc4", { roughness: .9 }), steel = std("#3a434c", { roughness: .5, metalness: .3 });
  const put = (o, x, y, z) => { o.position.set(x, y, z); o.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); scene.add(o); return o; };
  const putShop = (o, x, y, z) => { shopMeshes.push(put(o, x, y, z)); return o; };
  for (const [x, y] of D.repair || []) { const g = new THREE.Group();
    for (const [dx, dz, l, w] of [[0, -34, 76, 9], [0, 34, 76, 9], [-34, 0, 9, 76]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(l, 4, w), conc); b.position.set(dx, 2, dz); g.add(b); }
    const pole = new THREE.Mesh(new THREE.BoxGeometry(3, 34, 3), std("#e8b43a")); pole.position.set(-34, 19, -34); g.add(pole); const arm = new THREE.Mesh(new THREE.BoxGeometry(40, 2.5, 2.5), std("#e8b43a")); arm.position.set(-16, 35, -34); g.add(arm);
    const cross = new THREE.Group(), cm = new THREE.MeshBasicMaterial({ color: "#7dff9a", transparent: true, opacity: .55, depthWrite: false }); cross.add(new THREE.Mesh(new THREE.BoxGeometry(26, .4, 8), cm), new THREE.Mesh(new THREE.BoxGeometry(8, .4, 26), cm)); cross.position.y = .6; g.add(cross);
    putShop(g, x, 0, y); }
  for (const [x, y] of D.posts || []) { const g = new THREE.Group(); const p = new THREE.Mesh(new THREE.CylinderGeometry(13, 15, 5, 8), conc); p.position.y = 2.5; g.add(p);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 24, 5), steel); pole.position.y = 16; g.add(pole);
    const fm = new THREE.MeshStandardMaterial({ color: "#e9eef2", side: THREE.DoubleSide }), f = new THREE.Mesh(new THREE.PlaneGeometry(11, 6), fm); f.position.set(5.5, 24, 0); g.add(f);
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1.2, 14), std("#ffcf4d", { metalness: .6, roughness: .3 })); coin.rotation.x = Math.PI / 2; coin.position.y = 10; g.add(coin);
    postFlags.push({ g, fm, f, coin }); put(g, x, 0, y); }
  for (const [x, y] of D.markets || []) { const g = new THREE.Group(); const hull = new THREE.Mesh(new THREE.BoxGeometry(48, 6, 26), wood); hull.position.y = 2; g.add(hull);
    for (let j = 0; j < 4; j++) { const a = new THREE.Mesh(new THREE.BoxGeometry(11, .8, 24), std(j % 2 ? "#f4f1e8" : "#e2574c")); a.position.set(-16.5 + j * 11, 15, 0); a.rotation.x = .18; g.add(a); }
    for (const [px, pz] of [[-22, -11], [22, -11], [-22, 11], [22, 11]]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12, 1.4), wood); pl.position.set(px, 10, pz); g.add(pl); }
    for (const [cx, cz, c] of [[-12, -4, "#c9a26b"], [0, 5, "#8fbf6a"], [12, -3, "#6aa0d8"]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(7, 6, 7), std(c)); b.position.set(cx, 8, cz); g.add(b); }
    putShop(g, x, 0, y); }
  for (const pd of D.pads || []) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 3, 8), conc); b.position.y = 1.5; g.add(b);
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(9, 8, 9), std("#e9edf0")); kiosk.position.y = 7; g.add(kiosk);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(9.5, 6, 4), std(pd.c, { roughness: .5 })); roof.position.y = 14; roof.rotation.y = Math.PI / 4; g.add(roof);
    putShop(g, pd.x, 0, pd.y); }
}
G3D.setShopVisible = function (v) { for (const o of shopMeshes) o.visible = !!v; };

const shipObj = [];   // 판의 배마다 { key, m(모델) }
const tmpl = {};      // "dd0" 등 → 만든 틀(glb 로 바꿀 수 있음)
let isles = [], boundary, whirls = [];
G3D.init = function (canvas, data) {
  D = data;
  // v0.9: WebGL 을 못 만드는 기기면 렌더러를 만들기 전에 바로 2D 대체 화면으로(three 가 콘솔에 오류를 남기지 않게).
  //   만든 컨텍스트를 그대로 three 에 넘긴다(컨텍스트를 두 번 만들지 않음 — 소프트웨어 GPU 에선 하나에 1초 넘게 걸림)
  let gl = null; const ca = { alpha: false, antialias: true, depth: true, stencil: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false };
  try { gl = canvas.getContext("webgl2", ca) || canvas.getContext("webgl", ca); } catch (e) { gl = null; }
  if (!gl) { G3D.err = "no webgl"; return false; }
  try { R = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true, powerPreference: "high-performance", alpha: false }); } catch (e) { G3D.err = String(e && e.message || e); return false; }
  if (!R.getContext()) { G3D.err = "no webgl"; return false; }
  // 색 (v0.4): ACES 대신 톤매핑 없음 + 밝은 하늘·청록 반구광·따뜻한 해 → 탁한 청회색 대신 맑은 원색
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NoToneMapping;
  scene = new THREE.Scene(); scene.fog = new THREE.Fog("#a4dcf6", 1700, 4200);
  cam = new THREE.PerspectiveCamera(40, 1, 20, 6000);
  scene.add(buildSkyDome());
  hemi = new THREE.HemisphereLight("#f2faff", "#2f9aa6", 1.05); scene.add(hemi);
  sun = new THREE.DirectionalLight("#fff1d8", 1.75); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -700; sc.right = 700; sc.top = 700; sc.bottom = -700; sc.near = 10; sc.far = 2400; sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.2; scene.add(sun); scene.add(sun.target);
  water = buildWater(); water.position.set(D.AW / 2, 0, D.AH / 2); scene.add(water);
  // 1.1 반사: 물과 같은 판의 Reflector(그리기는 안 함 — 색 쓰기 끔). 반사 렌더 때만 물을 숨기고, 결과 텍스처·투영 행렬을 물 셰이더가 읽는다. 가볍게 모드에선 끔
  refl = new Reflector(new THREE.PlaneGeometry(6400, 6400), { textureWidth: 512, textureHeight: 512, clipBias: .5 }); refl.rotation.x = -Math.PI / 2; refl.position.copy(water.position);
  refl.material.colorWrite = false; refl.material.depthWrite = false; refl.renderOrder = -10; scene.add(refl);
  { const ob = refl.onBeforeRender; let rf = 0; refl.onBeforeRender = function (r, sc, c) { if (c !== cam || (rf++ & 1)) return; water.visible = false;   // 반사는 두 프레임에 한 번(움직임은 충분, 비용 절반)
    const sm = R.shadowMap.enabled; ob.call(this, r, sc, c); water.visible = true; R.shadowMap.enabled = sm; }; }
  water_U.uRefl.value = refl.getRenderTarget().texture; water_U.uTexM.value = refl.material.uniforms.textureMatrix.value; water_U.uReflOn.value = 1; if (/[?&]norefl/.test(location.search)) { refl.visible = false; water_U.uReflOn.value = 0; }   // ?norefl: 반사만 끄고 비교
  // 바다 끝: (물 셰이더가 깊은 색 + 하얀 파도 띠로 그림) + 붉은 부표
  const W = D.AW, H = D.AH;
  const buoys = []; for (let x = 0; x <= W; x += 160) buoys.push([x, 0], [x, H]); for (let y = 160; y < H; y += 160) buoys.push([0, y], [W, y]);
  const bm = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.5, 3.5, 9, 8), std("#e0483f"), buoys.length), M = new THREE.Matrix4(); buoys.forEach((b, i) => { M.makeTranslation(b[0], 3, b[1]); bm.setMatrixAt(i, M); }); bm.castShadow = true; scene.add(bm); boundary = bm;
  isles = D.isles.map(I => { const g = buildIsle(I); scene.add(g); return g; });
  // 바위(낮음, 배·어뢰만 막음) · 소용돌이(천천히 도는 무늬)
  const rockG = new THREE.DodecahedronGeometry(1, 0), rockM = std("#7d7466", { roughness: 1 });
  for (const r of D.rocks || []) { const k = new THREE.Mesh(rockG, rockM); k.position.set(r[0], 1, r[1]); k.scale.set(r[2], r[2] * .55, r[2] * .9); k.rotation.y = r[0] * .37; k.castShadow = k.receiveShadow = true; scene.add(k);
    const fm = new THREE.Mesh(new THREE.RingGeometry(r[2] * 1.05, r[2] * 1.3, 24), new THREE.MeshBasicMaterial({ color: "#f2fbff", transparent: true, opacity: .45, depthWrite: false })); fm.rotation.x = -Math.PI / 2; fm.position.set(r[0], .3, r[1]); scene.add(fm); }
  whirls = (D.whirls || []).map(w => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.translate(64, 64);
    for (let k = 0; k < 3; k++) { x.rotate(Math.PI * 2 / 3); x.beginPath(); for (let a = 0; a < 6; a += .1) { const r = 4 + a * 9.5; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.strokeStyle = "rgba(240,252,255,.8)"; x.lineWidth = 5; x.lineCap = "round"; x.stroke(); }
    const geo = new THREE.CircleGeometry(w[2], 40); geo.rotateX(-Math.PI / 2); const me = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: .55, depthWrite: false, color: "#dff6ff" }));
    me.position.set(w[0], .4, w[1]); scene.add(me); return me; });
  // 내 배 표시 · 방벽 · 연사
  const mk = (geo, c, o) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, depthWrite: false }, o))); m.visible = false; scene.add(m); return m; };
  const rg = new THREE.RingGeometry(.86, 1, 48); rg.rotateX(-Math.PI / 2);
  // 내 배 표시: 바닥에 붙은 팀색 채운 원(부드러운 가장자리) + 얇은 흰 테
  const disc = new THREE.CircleGeometry(1, 40); disc.rotateX(-Math.PI / 2);
  G3D.meDisc = mk(disc, "#4fa6ff", { opacity: .38, map: glowTex }); G3D.meRing = mk(rg, "#ffffff", { opacity: .85 });
  G3D.shield = []; G3D.powR = []; G3D.bubble = [];
  for (let i = 0; i < 6; i++) { G3D.shield.push(mk(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#7fe3ff", { opacity: .22, blending: THREE.AdditiveBlending })); G3D.powR.push(mk(rg, "#ffcf4d", { opacity: .8, blending: THREE.AdditiveBlending }));
    G3D.bubble.push(mk(new THREE.SphereGeometry(1, 8, 6), "#ffe2a0", { opacity: .85, blending: THREE.AdditiveBlending })); }
  buildPools();
  ptsN = makePoints(false); ptsA = makePoints(true);
  for (const s of Object.keys(D.look)) for (const t of [0, 1]) tmpl[s + t] = () => clsShape(buildShip(s, t), s);
  for (const k of Object.keys(LEG_LOOK)) for (const t of [0, 1]) tmpl[k + t] = () => buildLegend(k, t);
  for (const k of Object.keys(VAR_LOOK)) for (const t of [0, 1]) tmpl[k + t] = () => varParts(tmpl[VAR_LOOK[k] + t](), VAR_LOOK[k]);   // v0.8 변형 배(바탕 모델을 부를 때 glb 로 바뀌었으면 그것)
  for (const k of Object.keys(data.shipImg || {})) for (const t of [0, 1]) tmpl[k + t] = () => buildImg(k, t);   // v2.0
  LEG_BASE = {}; for (const [k, c] of Object.entries(data.legBase || {})) if (!LEG_LOOK[k] && D.look[c]) { LEG_BASE[k] = c; for (const t of [0, 1]) tmpl[k + t] = () => tmpl[c + t](); }   // v1.6 R17
  buildMapBits(); buildHarbor();
  G3D.ok = true; return true;
};
G3D.resize = function (w, h, dpr) { if (!R) return; R.setPixelRatio(dpr); R.setSize(w, h, false); G3D.w = w; G3D.h = h; if (refl) refl.getRenderTarget().setSize(Math.max(64, Math.round(w * dpr * .4)), Math.max(64, Math.round(h * dpr * .4))); };   // 반사는 화면 40% 해상도
G3D.setLite = function (v) { if (!R) return; lite = !!v; if (refl) { refl.visible = !lite; water_U.uReflOn.value = lite ? 0 : 1; } R.shadowMap.enabled = !lite; sun.castShadow = !lite; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); isles.forEach(g => { if (g.userData.trees) g.userData.trees.visible = !lite; }); };
G3D.vis = () => { const f = T => { flowStep(T); return WFLOW.value.x; }, a = f(1.3), b = f(2.9); f(waterT.value);   // 1.1 자체 검사: 배 질감 · 반사 · 물결 흐름 · 입자 모양
  return { tex: Object.keys(SHIPTEX).length, refl: refl && refl.visible && water_U.uReflOn.value === 1 ? refl.getRenderTarget().width : 0, flow: a !== b && a >= 0 && a < .15 && b >= 0 && b < .15, kinds: !!(ptsN && ptsN.geometry.attributes.kind) }; };
G3D.harbor = () => ({ lamps: harbor.lamps.length, beams: harbor.beams.length });   // v0.8 자체 검사: 항구(등대 2 × 2팀)
G3D.imgTilt = () => { for (const x of shipObj) if (x && x.m.tilt && x.m.g.visible) { const q = new THREE.Quaternion(); x.m.tilt.sp.getWorldQuaternion(q); return Math.round(Math.acos(new THREE.Vector3(0, 0, 1).applyQuaternion(q).y) * 180 / Math.PI); } return null; };   // 회귀 R32: 그림 갑판 기울기(도)
G3D.hfShips = () => Object.keys(D.shipImg || {}).filter(k => glbScene[hfKey(D.shipImg[k])]).concat(Object.keys(HF_BASE).filter(k => glbScene[HF_BASE[k]]));   // 회귀 R32: GLB 3D 로 그려지는 그림 배
G3D.imgTurs = () => { for (const x of shipObj) if (x && x.m.pturs && x.m.pturs.length && x.m.g.visible) return { n: x.m.pturs.length, rz: +x.m.pturs[0].rotation.z.toFixed(2) }; return null; };   // 회귀 R35
G3D.liveShips = n => shipObj.filter((x, i) => x && x.m.g.visible && x.m.g.parent && (n == null || i >= n)).length;   // n 주면 n번 이후(이번 판에 없는 배)만   // 회귀 R28: 화면에 보이는 배 모델 수
G3D.info = () => R ? { calls: R.info.render.calls, tris: R.info.render.triangles, shadows: R.shadowMap.enabled, pr: R.getPixelRatio(), progs: R.info.programs ? R.info.programs.length : 0 } : null;
// Blender 로 만든 glb(models/make_models.py) 로 바꿔 끼우기. 하나라도 읽기에 실패하면 그 모델만 절차 모델 그대로 남는다
//   배 dd·cr·bb·ss: 메시 이름 hull* = 팀 색, tur* = 포탑(조준 회전) · 섬 isleA·B·C: 반지름 50·높이 30 기준 → 섬마다 늘임 · fort: 포대 탑
const glbScene = {};
G3D.glb = {};
G3D.useGlb = function (map) {
  const loader = new GLTFLoader(), jobs = [];
  for (const k in map) { let bin; try { bin = Uint8Array.from(atob(map[k]), ch => ch.charCodeAt(0)).buffer; } catch (e) { continue; }
    jobs.push(new Promise(ok => { try { loader.parse(bin, "", gl => { glbScene[k] = gl.scene; G3D.glb[k] = 1; ok(true); }, () => ok(false)); } catch (e) { ok(false); } })); }
  return Promise.all(jobs.concat(loadShipTex(window.G038_TEX))).then(() => {   // 1.1: 배 질감도 같이 읽고 나서 배 틀을 다시 만든다
    G3D.tex = Object.keys(SHIPTEX).length;
    for (const k of Object.keys(D.shipImg || {})) if (glbScene[hfKey(D.shipImg[k])]) for (const t of [0, 1]) tmpl[k + t] = () => buildHf(k, t, hfKey(D.shipImg[k]));   // v2.1 그림 배 → GLB 3D
    for (const s in HF_BASE) if (glbScene[HF_BASE[s]]) for (const t of [0, 1]) tmpl[s + t] = () => buildHf(s, t, HF_BASE[s]);
    for (const s of Object.keys(D.look)) if (glbScene[s] && !(HF_BASE[s] && glbScene[HF_BASE[s]])) for (const t of [0, 1]) tmpl[s + t] = () => { const g = new THREE.Group(), body = glbScene[s].clone(true), turs = [], mats = []; let hullM = null; g.add(body);
      body.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material = rimify(o.material.clone(), t, /^hull/i.test(o.name) ? { s, k: "hull" } : /^deck/i.test(o.name) ? { s, k: "deck" } : null); o.material.flatShading = true; if (/^hull/i.test(o.name)) { o.material.color.copy(TEAM[t]); hullM = o.material; } mats.push(o.material); } if (/^tur/i.test(o.name)) turs.push(o); });
      return clsShape({ g, body, turs, mats, hullM: hullM || mats[0], sail: addSail(g, s) }, s); };
    shipObj.forEach(x => x && scene.remove(x.m.g)); shipObj.length = 0;
    for (const k in spare) { spare[k].forEach(md => scene.remove(md.g)); delete spare[k]; } warmKey = "";
    for (const k in showObj) { scene.remove(showObj[k].g); delete showObj[k]; }
    isles.forEach((g, idx) => { const I = D.isles[idx], ud = g.userData, v = I.fort >= 0 || I.r >= 60 ? "isleA" : I.r < 40 ? "isleC" : "isleB";
      if (glbScene[v]) { const m = glbScene[v].clone(true); m.scale.set(I.r / 50, I.h / 30, I.r / 50); m.rotation.y = idx * 1.7; m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); g.add(m); ud.rock.visible = ud.beach.visible = false; if (v === "isleB" && ud.trees) { ud.trees.removeFromParent(); ud.trees = null; } }
      if (ud.fort && glbScene.fort) { const fm = glbScene.fort.clone(true); fm.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); ud.fort.f.add(fm); ud.fort.proc.forEach(o => o.visible = false); } });
    return Object.keys(G3D.glb).length;
  });
};

// 데우기(2026-12-01): 판에서 처음 나오는 것(배 모델·탄·기뢰·상자·고리·불빛·파티클)의 셰이더와 그림자 셰이더를
//   메뉴 화면에서 한 번 그려 미리 컴파일한다 → 첫 사격·첫 폭발·첫 기뢰 때 멈칫(셰이더 컴파일·링크 대기)이 없다. 모델 세트·화질이 바뀌면 다시 데운다
const spare = {};     // 데우기에 쓴 배 모델 → 판에서 그대로 재사용
let warmKey = "";
const newShip = key => { const a = spare[key]; return a && a.length ? a.pop() : tmpl[key](); };
// v0.9 기준 v2 성능(로딩 7~10초): 예전엔 첫 메뉴 프레임에서 모든 모델·탄·반투명 셰이더를 한 번에 그려 데웠다(소프트웨어 GPU 약 5초 빈 화면).
//   → 할 일을 작은 조각으로 나눠 프레임마다 시간 예산(budget ms) 안에서만 컴파일(renderer.compile, 그리지 않음)한다. 메뉴·출전 준비 동안 뒤에서 데우고,
//   판 소개(출항 연출·VS, 판 시간 멈춤)에서 마저 끝낸다. 판이 실제로 돌기 시작했는데 남아 있으면 그 자리에서 한 번에 끝낸다(판 중 멈칫 방지)
let warmQ = [], warmN = 0, warmAll = 1;
function warmJobs() {
  const J = [], cmp = o => { if (o) R.compile(o, cam, scene); };
  for (const P of [shellP, bigShellP, mslP, torpP, mineP, crateP, ringP, glowP, tracerP, zoneP, colP, jetP]) J.push(() => cmp(P[0]));
  J.push(() => { for (const m of [G3D.meRing, G3D.meDisc, G3D.shield[0], G3D.powR[0], G3D.bubble[0], ptsN, ptsA]) cmp(m); });
  for (const ch of scene.children.slice()) if (!ch.isLight) J.push(() => cmp(ch));
  for (const k in tmpl) J.push(() => {
    if (!spare[k] || !spare[k].length) { spare[k] = [tmpl[k]()]; spare[k][0].g.visible = false; scene.add(spare[k][0].g); }
    const md = spare[k][0]; cmp(md.g);
    // 배는 반투명(부활 무적·잠항·가라앉기) 셰이더가 따로라 그것도 만들어 둔다. 되돌릴 때는 이미 만든 셰이더를 다시 집기만 함
    md.mats.forEach(m => { m.transparent = true; m.opacity = .5; m.needsUpdate = true; }); cmp(md.g);
    md.mats.forEach(m => { m.transparent = false; m.opacity = 1; m.needsUpdate = true; }); });
  return J;
}
function warmUp(C, budget) {
  const key = Object.keys(G3D.glb).length + ":" + lite;
  if (warmKey !== key) { warmKey = key; warmQ = warmJobs(); warmN = 0; warmAll = warmQ.length; }
  if (!warmQ.length) return;
  const t0 = performance.now();
  do { const f = warmQ.shift(); warmN++; try { f(); } catch (e) {} } while (warmQ.length && performance.now() - t0 < (budget == null ? 1e9 : budget));
}
G3D.warm = () => warmQ.length ? Math.min(.99, warmN / (warmAll || 1)) : 1;   // 0~1 (메뉴 '준비 중' 표시)
G3D.warmStep = budget => { if (G3D.ok && warmKey) warmUp(null, budget); };

// 카메라: 게임 쪽 CAM(핀홀: 초점 f, 중심 cx·cy, 기울기, 거리)과 똑같이 맞춘다
function setCam(C) {
  const fullH = 2 * C.cy; cam.fov = 2 * Math.atan(fullH / 2 / C.f) * 180 / Math.PI; cam.aspect = C.vw / fullH; cam.setViewOffset(C.vw, fullH, 0, 0, C.vw, C.vh);
  const back = C.dist * C.cp, up = C.dist * C.sp, s = C.flip ? -1 : 1;
  cam.position.set(C.x, up, C.y + back * s); cam.up.set(0, 1, 0); cam.lookAt(C.x, 0, C.y); cam.updateProjectionMatrix();
  scene.fog.near = C.dist + 500; scene.fog.far = C.dist + 2600;
  sun.position.set(C.x - 380, 620, C.y - 520); sun.target.position.set(C.x, 0, C.y - 150 * s); sun.target.updateMatrixWorld();
  ptsN.material.uniforms.uScale.value = ptsA.material.uniforms.uScale.value = C.f * R.getPixelRatio();
  cam.updateMatrixWorld(); _sv.copy(sun.position).sub(sun.target.position).normalize().transformDirection(cam.matrixWorldInverse); sunV.value.copy(_sv);
}

// ───────── 한 장면 ─────────
// v: 보이는 판(배·탄·포대·상자) 또는 null(메뉴 배경) · o: { C, T, dt, me, myTeam, fx, part, seen(s) }
const NOFORT = { owner: -1 };
const jetPrev = new Map(), C_VOL = new THREE.Color("#2a2d31"), C_NUKE = new THREE.Color("#f2f4f6");
const C_PLASMA = new THREE.Color("#c9a0ff"), C_REPD = new THREE.Color("#8dffb0"), C_HARP = new THREE.Color("#e3e8ec"), C_HOWZ = new THREE.Color("#3a3f45"), C_CLUS = new THREE.Color("#6a6250"), C_BOMB = new THREE.Color("#ffe2a8"), C_ATORP_MY = new THREE.Color("#2e4a52"), C_ATORP_EN = new THREE.Color("#5a2a3a");
const SKIP7 = new Set(["laser", "flame", "smoke", "jam"]);   // v0.7: 메시 없이 덧그림·입자로만 그리는 것
const clampN = (v, a, b) => v < a ? a : v > b ? b : v;
const C_ARC = new THREE.Color("#4a5058"), C_TRACER = new THREE.Color("#ffb347"), C_FLAK = new THREE.Color("#ffe08a"), C_RAIL = new THREE.Color("#bfe6ff"), C_EMP = new THREE.Color("#8fd0ff"), C_DEPTH = new THREE.Color("#d8f1ff"), C_SH = new THREE.Color("#ffb36b"), C_GUN = new THREE.Color("#fff2c8"), C_CLAM = new THREE.Color("#c9a6ff"), RAINBOW = ["#ff6b6b", "#ffd166", "#7dff9a", "#6bc8ff", "#c38bff"];
G3D.render = function (v, o) {
  if (!G3D.ok) return;
  const C = o.C, T = o.T; waterT.value = T; flowStep(T); setCam(C); warmUp(C, o.warm);
  if (skyDome) skyDome.position.copy(cam.position);
  for (const w of whirls) w.rotation.y = -T * 1.3;
  // 섬 거품·포대
  for (let gi = 0; gi < isles.length; gi++) { const g = isles[gi], f = g.userData.foam; f.material.opacity = .28 + .12 * Math.sin(T * 1.6 + g.position.x); const ud = g.userData.fort; if (!ud) continue;
    const I = D.isles[gi], fv = v && v.forts ? v.forts[I.fort] : NOFORT;
    ud.flagM.color.copy(fv.owner >= 0 ? (fv.owner === o.myTeam ? TEAM[0] : TEAM[1]) : C_FLAG); ud.lamp.visible = fv.owner < 0 && Math.sin(T * 7) > 0;
    const pa = ud.flag.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const x = ud.base[i * 3]; pa.array[i * 3 + 2] = Math.sin(T * 6 + x * .5 + g.position.x) * (x + 7) * .12; } pa.needsUpdate = true;
    if (fv.owner >= 0 && v) { let best = null, bd = 400; for (const s of v.ships) if (!s.dead && s.team !== fv.owner) { const d = Math.hypot(s.x - g.position.x, s.y - g.position.z); if (d < bd) { bd = d; best = s; } } if (best) ud.f.rotation.y = -Math.atan2(best.y - g.position.z, best.x - g.position.x); } else ud.f.rotation.y += o.dt * .4; }
  // 배
  G3D.meRing.visible = G3D.meDisc.visible = false; G3D.shield.forEach(m => m.visible = false); G3D.powR.forEach(m => m.visible = false); G3D.bubble.forEach(m => m.visible = false);
  for (const k in showObj) showObj[k].g.visible = false;
  if (!v) { shipObj.forEach(x => x && (x.m.g.visible = false)); }
  else v.ships.forEach((s, i) => {
    const key = (s.L || (s.v ? s.s + "V" : s.s)) + (s.team === o.myTeam ? 0 : 1); let so = shipObj[i];
    if (!so || so.key !== key) { if (so) scene.remove(so.m.g); so = shipObj[i] = { key, m: newShip(key) }; scene.add(so.m.g); }
    if (so.id !== s.id) { so.id = s.id; so.d0 = 0; so.pa = null; so.bank = 0; }   // v2.1.6 Codex 검수: 같은 칸에 다른 배(id)가 오면 침몰 기준·회전 이력 초기화
    const md = so.m, L = D.look[s.s], en = s.team !== o.myTeam;
    if (!s.dead) so.d0 = 0; else if (!so.d0 || s.dead > so.d0) so.d0 = s.dead;   // 가라앉기 시작 = 격침된 순간(부활 대기가 4초보다 길어도 위로 떠오르지 않게)
    const sinkT = s.dead ? so.d0 - s.dead : -1;
    const show = s.dead ? sinkT < 2.4 : !(s.dive && en) && o.seen(s);
    md.g.visible = show; if (!show) return;
    const rec = (o.fx.recoil[i] || 0) * 5, ra = o.fx.aim[i] != null ? o.fx.aim[i] : s.a, bob = Math.sin(T * 2.2 + i) * .5;
    // 기울기: 도는 빠르기에 비례해 바깥으로 최대 12° · 가속하면 뱃머리가 살짝 들림
    if (so.pa == null) so.pa = s.a; let da = s.a - so.pa; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; so.pa = s.a;
    const wantB = o.dt > 0 ? clampN(-da / o.dt * .16, -.21, .21) : 0; so.bank = (so.bank || 0) + (wantB - (so.bank || 0)) * Math.min(1, o.dt * 6);
    md.g.position.set(s.x - Math.cos(ra) * rec, bob + (s.dive && !s.ph ? -L.hh - 1 : 0), s.y - Math.sin(ra) * rec);   // 1.2 반동은 쏜 방향(포탑 조준) 반대로(#124)
    if (md.glow) for (const sp of md.glow) sp.material.opacity = .6 + .4 * Math.sin(T * 7 + sp.position.x); md.g.rotation.set(0, -s.a, 0);
    md.body.rotation.set(Math.sin(T * 1.7 + i) * .03 + so.bank, 0, Math.sin(T * 1.3 + i * 2) * .025 + (s.dash || s.boost ? .06 : 0));
    if (md.tilt && !s.dead) tiltImg(md, s);
    let alpha = s.ph ? .32 + .1 * Math.sin(T * 9) : s.dive ? .4 : s.inv ? .55 + .3 * Math.sin(T * 20) : 1;
    if (s.dead) { const u = sinkT / 2.4; md.g.position.y = -u * (L.hh + 16); md.body.rotation.set(u * .5, 0, u * .9); alpha = Math.max(0, 1 - Math.max(0, u - .55) / .45); }
    for (const m of md.mats) { m.transparent = alpha < 1; m.opacity = alpha; }
    md.hullM.emissive && md.hullM.emissive.setRGB(s.flash > 0 ? .8 : s.dash || s.ram ? .35 : 0, s.flash > 0 ? .8 : s.ph ? .5 : s.dash ? .18 : s.ram ? .1 : 0, s.flash > 0 ? .8 : s.ph ? .3 : 0);
    const aim = o.fx.aim[i] != null ? o.fx.aim[i] : s.a; for (const t of md.turs) t.rotation.y = -(aim - s.a);
    if (md.pturs && md.pturs.length) { const ta = o.tAim ? o.tAim(s) : aim - s.a; for (const t of md.pturs) t.rotation.z = -ta; }   // v2.0.6 그림 배 포탑: 가까운 적 쪽
    if (md.sail) { const sl = s.sl | 0; if (sl >= 4) md.sail.material.color.setHSL((T * .3) % 1, .8, .62); else md.sail.material.color.copy(SAIL_C[sl]); md.sail.rotation.y = Math.sin(T * 4 + i) * .25; }
    if (s.dead) return;
    const r = D.ships[s.s].r * D.vs;
    if (i === o.me) { G3D.meRing.visible = G3D.meDisc.visible = true; G3D.meRing.position.set(s.x, .55, s.y); G3D.meRing.scale.setScalar(r * 1.9 + Math.sin(T * 4) * 1.2); G3D.meDisc.position.set(s.x, .45, s.y); G3D.meDisc.scale.setScalar(r * 2.3); }
    if (s.bub) { const m = G3D.bubble[i % 6]; m.visible = true; m.position.set(s.x - Math.cos(s.a) * r * .5, L.hh + 6, s.y - Math.sin(s.a) * r * .5); m.scale.setScalar(1.2 + Math.sin(T * 6 + i) * .3); }   // 채프 장전 표시: 뒤쪽 작은 빛
    if (s.wall || s.shb) { const m = G3D.shield[i % 6]; m.visible = true; m.position.set(s.x, 0, s.y); const k = s.wall ? 1.7 : 2; m.scale.set(r * k, r * 1.2 * k / 1.7, r * k); m.material.opacity = (s.wall ? .18 : .14) + .08 * Math.sin(T * (s.wall ? 10 : 16)); }   // v0.8 보호막 부스터도 같은 돔(조금 크게, 빠르게 일렁임)
    if (s.pow) { const m = G3D.powR[i % 6]; m.visible = true; m.position.set(s.x, .8, s.y); m.scale.setScalar(r * 1.6); m.material.opacity = .5 + .3 * Math.sin(T * 12); }
    // v2.6 항적: V자 거품(선미에서 비스듬히 퍼지는 흰 물결) + 뒤쪽 거품 · 가속 물보라
    const sp = Math.hypot(s.vx || 0, s.vy || 0) || (s.lx != null ? Math.hypot(s.x - s.lx, s.y - s.ly) / Math.max(.001, o.dt) : 0); s.lx = s.x; s.ly = s.y;
    if (sp > 15 && Math.random() < (lite ? .3 : .7)) o.part(s.x - Math.cos(s.a) * r * 1.2 + (Math.random() - .5) * 4, s.y - Math.sin(s.a) * r * 1.2 + (Math.random() - .5) * 4, .3, 5, { spd: 6, life: 1.3, r: r * .35, grow: 7, cols: ["#e8f6ff"] });
    // V자 항적: 선미 양쪽에서 비스듬히 퍼지는 거품 — 속도에 비례, 멈추면 서서히 사라짐
    if (sp > 20 && Math.random() < (lite ? .25 : .55)) { const ax = -Math.cos(s.a), ay = -Math.sin(s.a), nx = -ay, ny = ax, spK = Math.min(1, sp / 100);
      for (const side of [-1, 1]) { const sx = s.x + ax * r * 1.1 + nx * side * r * .4, sy = s.y + ay * r * 1.1 + ny * side * r * .4;
        o.part(sx, sy, .2, 5, { spd: 8 + sp * .06, life: 1.1 + spK * .6, r: r * .25, grow: 5, cols: ["#e0f2ff", "#ffffff"] }); } }
    if ((s.dash || s.boost) && Math.random() < .6) o.part(s.x + Math.cos(s.a) * r * 1.3, s.y + Math.sin(s.a) * r * 1.3, 2, 2, { spd: 30, up: 55, life: .45, r: 1.8, cols: ["#ffffff", "#d8f0ff"] });
  });
  if (v) { const n = v.ships.length; for (let j = n; j < shipObj.length; j++) { const so = shipObj[j]; if (so) { scene.remove(so.m.g); so.m.g.visible = false; (spare[so.key] || (spare[so.key] = [])).push(so.m); } } shipObj.length = n; }   // v2.0.2 회귀 R28: 지난 판(미니언·포탑·기함으로 배가 더 많던)의 배 모델이 새 판에 남지 않게
  // 상자
  endPool(crateP);
  if (v) for (const c of v.crates || []) { const g = take(crateP); if (!g) break; g.position.set(c.x, 5 + Math.sin(T * 3 + c.id) * 1.2, c.y); g.rotation.y = T * .6 + c.id; const k = c.k === "pow" ? 1 : c.k === "gold" ? 2 : c.k === "elite" ? 3 : 0; g.scale.setScalar(c.cen ? 1.5 : 1); if (g.userData.mt[2].map !== g.userData.topT[k]) { g.userData.mt[2].map = g.userData.topT[k]; g.userData.mt[2].needsUpdate = true; } }
  // 탄
  endPool(shellP); endPool(bigShellP); endPool(mslP); endPool(torpP); endPool(mineP); endPool(tracerP); endPool(zoneP); endPool(colP); endPool(jetP);
  for (const t of [0, 1]) { const mine = t === o.myTeam; harbor.teamM[t][0].color.copy(mine ? TEAM[0] : TEAM[1]); harbor.teamM[t][1].color.copy(mine ? TEAMD[0] : TEAMD[1]); }   // v0.8 항구 팀 색(보는 사람 기준)
  harbor.beams.forEach((b, j) => { b.rotation.y = T * .9 + j * 2.1; }); harbor.lamps.forEach((l, j) => { l.material.emissiveIntensity = .75 + .25 * Math.sin(T * 3 + j); });
  if (v && v.posts) postFlags.forEach((pf, j) => { const p = v.posts[j]; if (!p) return; pf.fm.color.copy(p.owner < 0 ? C_FLAG : p.owner === o.myTeam ? TEAM[0] : TEAM[1]); pf.f.rotation.y = Math.sin(T * 3 + j) * .3; pf.coin.rotation.z = T * 2 + j; });
  if (v) for (const p of v.proj) {
    if (p.lob) { const u = Math.min(1, Math.max(0, p.u)), z = 4 * p.H * u * (1 - u) + 3, big = p.k === "sh" || p.k === "arc" || p.k === "vol" || p.k === "howz" || p.k === "cluster", m = take(big ? bigShellP : shellP); if (!m) continue; m.position.set(p.x, z, p.y);
      if (big) { m.material.color.copy(p.k === "arc" ? C_ARC : p.k === "vol" ? C_VOL : p.k === "howz" ? C_HOWZ : p.k === "cluster" ? C_CLUS : C_SH); m.scale.setScalar(p.k === "howz" ? 2.1 : p.k === "arc" || p.k === "cluster" ? 1.6 : 1.5); } else { m.material.color.copy(p.k === "bomb" ? C_BOMB : C_GUN); m.scale.setScalar(p.k === "bomb" ? .8 : 1); }
      if (p.k === "howz" && Math.random() < (lite ? .3 : .7)) o.part(p.x, p.y, z, 1, { spd: 3, life: 1.1, r: 3, grow: 6, g: 0, cols: ["#d9dee3", "#c3cad0"] });
      // v2.6 탄 궤적: 밝은 탄두 + 짧은 따뜻한 꼬리
      if (!big && Math.random() < (lite ? .4 : .8)) o.part(p.x, p.y, z, 4, { spd: 2, life: .18, r: 1.2, g: 0, cols: ["#fff6c8", "#ffe2a8"] });   // 따뜻한 잔광 꼬리
      else if (big && Math.random() < (lite ? .25 : .6)) o.part(p.x, p.y, z, p.k === "arc" ? 1 : 0, { spd: 3, life: p.k === "arc" ? .7 : .25, r: p.k === "arc" ? 2.2 : 2.6, grow: p.k === "arc" ? 4 : 0, g: 0, cols: p.k === "arc" ? ["#cfd5da", "#b9c0c6"] : p.k === "sh" ? ["#ffb36b"] : ["#ffe2a8"] }); continue; }
    // 예광탄(v0.5): 기관포 = 짧은 주황 줄, 대공포 = 노란 점 줄, 레일건 = 길고 푸른 흰 빛
    if (p.k === "shot" || p.k === "mg" || p.k === "snipe") { const m = take(tracerP); if (!m) continue; const a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), k = p.k;
      m.position.set(p.x, k === "snipe" ? 10 : 7, p.y); m.rotation.set(0, -a, 0); m.scale.set(k === "snipe" ? 1.4 : k === "mg" ? .55 : .3, k === "snipe" ? 1.1 : .7, k === "snipe" ? 1.1 : .7);
      m.material.color.copy(k === "snipe" ? C_RAIL : k === "mg" ? C_TRACER : C_FLAK); continue; }
    if (SKIP7.has(p.k)) continue;   // 레이저 빔·화염·연막·전자전은 화면 덧그림 + 입자
    if (p.k === "harp") { const m = take(shellP); if (!m) continue; m.position.set(p.x, p.att >= 0 ? 6 : 8, p.y); m.material.color.copy(C_HARP); m.scale.set(1.3, .7, 1.3); continue; }
    if (p.k === "plasma") { const m = take(bigShellP); if (!m) continue; m.position.set(p.x, 9, p.y); m.material.color.copy(C_PLASMA); m.scale.setScalar(2.2 + .25 * Math.sin(T * 40 + p.id)); continue; }
    if (p.k === "repd") { const m = take(shellP); if (!m) continue; m.position.set(p.x, 22 + Math.sin(T * 6 + p.id) * 1.5, p.y); m.material.color.copy(C_REPD); m.scale.setScalar(1.7);
      if (Math.random() < (lite ? .3 : .7)) o.part(p.x, p.y, 20, 4, { spd: 5, up: -10, life: .4, r: 1.3, g: 0, cols: ["#7dff9a", "#c8ffd4"] }); continue; }
    if (p.k === "drone") { const a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), g = take(jetP); if (!g) continue; const wob = p.jam ? Math.sin(T * 25 + p.id) * .5 : 0;
      g.position.set(p.x, 24 + Math.sin(T * 5 + p.id) * 1.5, p.y); g.rotation.set(0, -a + wob, 0); g.scale.setScalar(.75); g.userData.body.rotation.x = wob; g.userData.wm.color.copy(p.team === o.myTeam ? TEAM[0] : TEAM[1]);
      if (Math.random() < (lite ? .2 : .5)) o.part(p.x - Math.cos(a) * 5, p.y - Math.sin(a) * 5, 24, 5, { spd: 1, life: .4, r: .9, grow: 2, g: 0, cols: ["#ffffff"] }); continue; }
    if (p.k === "atorp") { const a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), m = take(torpP); if (!m) continue; m.position.set(p.x, -.6, p.y); m.rotation.y = -a; m.material.color.copy(p.team !== o.myTeam ? C_ATORP_EN : C_ATORP_MY);
      if (Math.random() < (lite ? .35 : .8)) o.part(p.x - Math.cos(a) * 6, p.y - Math.sin(a) * 6, .3, 5, { spd: 5, life: .9, r: 2.4, grow: 4, cols: ["#ffffff"] });
      if (!lite && Math.random() < .5) o.part(p.x, p.y, .5, 2, { spd: 4, up: 10, life: .5, r: .9, g: 40, cols: ["#e6f7ff", "#bfe9ff"] }); continue; }
    if (p.k === "storm") { const m = take(bigShellP); if (!m) continue; m.position.set(p.x, 7, p.y); m.material.color.copy(C_VOL); m.scale.setScalar(1.3);
      if (Math.random() < (lite ? .3 : .7)) o.part(p.x, p.y, 7, 1, { spd: 3, life: .5, r: 2, grow: 5, g: -2, cols: ["#4a4f55", "#3a3f44"] }); continue; }
    if (p.k === "jet" || p.k === "air") {   // 전투기: 실제로 날아다님(기울며 돈다) · 폭격기: 예고 동안 줄을 따라 날아와 지나감
      let x = p.x, y = p.y, a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), z = 46, sc = 1.5, bank = 0;
      if (p.k === "air") { const u = 1 - clampN((p.warn || 0) / 1.2, 0, 1), al = -520 + 600 * u; a = Math.atan2(p.vy, p.vx); x = p.x + Math.cos(a) * al; y = p.y + Math.sin(a) * al; z = 70; sc = 2.4; }
      else { const pa = jetPrev.get(p.id); if (pa != null) { let d = a - pa; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; bank = clampN(-d / Math.max(.008, o.dt) * .18, -.9, .9); } jetPrev.set(p.id, a); }
      const g = take(jetP); if (!g) continue; g.position.set(x, z + Math.sin(T * 3 + p.id) * 2, y); g.rotation.set(0, -a, 0); g.scale.setScalar(sc); g.userData.body.rotation.x = bank; g.userData.wm.color.copy(p.team === o.myTeam ? TEAM[0] : TEAM[1]);
      if (Math.random() < (lite ? .3 : .8)) o.part(x - Math.cos(a) * 8 * sc, y - Math.sin(a) * 8 * sc, z, 5, { spd: 1, life: .7, r: 1.2 * sc, grow: 3, g: 0, cols: ["#ffffff", "#eef6ff"] }); continue; }
    if (p.k === "nuke") {   // 핵 미사일: 잠수함에서 솟아 하늘 높이 → 표적 원으로 내리꽂힘(예고 2초)
      const u = 1 - clampN((p.warn || 0) / 2, 0, 1), sx = p.sx != null ? p.sx : p.x, sy = p.sy != null ? p.sy : p.y, x = sx + (p.x - sx) * u, y = sy + (p.y - sy) * u, z = 8 + 4 * 520 * u * (1 - u) + (u > .92 ? 0 : 0);
      const g = take(mslP); if (!g) continue; const du = .02, z2 = 8 + 4 * 520 * (u + du) * (1 - u - du), hd = Math.hypot(p.x - sx, p.y - sy) * du, a = Math.atan2(p.y - sy, p.x - sx);
      g.position.set(x, z, y); g.rotation.set(0, -a, 0); g.userData.b.rotation.z = Math.atan2(z2 - z, Math.max(.01, hd)); g.scale.setScalar(2.6); g.userData.b.material.color.copy(C_NUKE);
      o.part(x, y, z - 4, 0, { spd: 6, life: .35, r: 4, g: 0, cols: ["#fff4c2", "#ffd166"] }); if (Math.random() < .9) o.part(x, y, z - 6, 1, { spd: 4, up: 0, life: 1.6, r: 5, grow: 10, g: 0, cols: ["#eef1f4", "#d9dee3"] }); continue; }
    if (p.k === "rkt") { const a = p.a != null ? p.a : Math.atan2(p.vy, p.vx), g = take(mslP); if (!g) continue; g.position.set(p.x, 9, p.y); g.rotation.set(0, -a, 0); g.userData.b.rotation.z = 0; g.scale.setScalar(.6); g.userData.b.material.color.copy(p.team !== o.myTeam ? C_MSL_EN : C_MSL_MY);
      if (Math.random() < (lite ? .4 : .9)) o.part(p.x - Math.cos(a) * 4, p.y - Math.sin(a) * 4, 9, 1, { spd: 2, life: .55, r: 1.5, grow: 5, g: -2, cols: ["#e8ecef", "#cfd6db"] }); continue; }
    if (p.k === "fish") { const m = take(zoneP); if (!m) continue; m.position.set(p.x, .9, p.y); m.scale.setScalar(16 + Math.sin(T * 18) * 3); m.rotation.y = -T * 6; m.material.opacity = .9; m.material.color.copy(C_EMP); continue; }
    if (p.k === "clam") { const fl = p.fly > 0, cx = fl && p.tx != null ? p.tx : p.x, cy = fl && p.ty != null ? p.ty : p.y, m = take(zoneP); if (!m) continue; m.position.set(cx, .8, cy); m.scale.setScalar(90); m.rotation.y = T * (fl ? 1 : 3); m.material.opacity = fl ? .25 + .15 * Math.sin(T * 20) : .55; m.material.color.copy(C_DEPTH);
      if (fl) { const b = take(bigShellP); if (b) { b.position.set(p.x, 18, p.y); b.material.color.copy(C_CLAM); b.scale.setScalar(1.4); } } continue; }
    if (p.k === "mine") { const g = take(mineP); if (!g) continue; const fl = p.fly > 0; g.position.set(p.x, fl ? 22 : 1.5 + Math.sin(T * 3 + p.id) * .6, p.y); g.rotation.y = T * .5 + p.id; g.userData.l.visible = !fl && !(p.arm > 0) && Math.sin(T * 8 + p.id) > 0; g.userData.l.material.color.copy(p.team !== o.myTeam ? C_MINE_EN : C_MINE_MY); continue; }
    const a = p.a != null ? p.a : Math.atan2(p.vy, p.vx);
    if (p.k === "torp") { const m = take(torpP); if (!m) continue; m.position.set(p.x, -.6, p.y); m.rotation.y = -a; m.material.color.copy(p.team !== o.myTeam ? C_TORP_EN : C_TORP_MY);
      if (Math.random() < (lite ? .35 : .8)) o.part(p.x - Math.cos(a) * 6, p.y - Math.sin(a) * 6, .3, 5, { spd: 5, life: .9, r: 3, grow: 5, cols: ["#ffffff"] });
      if (!lite && Math.random() < .6) o.part(p.x - Math.cos(a) * 9, p.y - Math.sin(a) * 9, .5, 2, { spd: 6, up: 14, life: .5, r: 1, g: 40, cols: ["#f4fbff", "#d8f0ff"] }); continue; }   // 어뢰 뒤 기포
    // 미사일(v0.5): 순항 고도 → 표적 가까이에서 내리꽂힘(종말 급강하), 부스터 불꽃 + 흰 연기 꼬리
    const tg = p.tg != null ? v.ships[p.tg] : null, cruise = p.k === "fm" ? 26 : p.k === "cruise" ? 24 : 15, dT = tg ? Math.hypot(tg.x - p.x, tg.y - p.y) : 999, z = dT < 70 ? 3 + (cruise - 3) * dT / 70 : cruise;
    const g = take(mslP); if (!g) continue; g.position.set(p.x, z, p.y); g.rotation.set(0, -a, 0); g.scale.setScalar(p.tm ? 2.4 : p.k === "cruise" ? 1.45 : 1); g.userData.b.rotation.z = dT < 70 ? -.5 * (1 - dT / 70) : 0; g.userData.b.material.color.copy(p.team !== o.myTeam ? C_MSL_EN : C_MSL_MY);
    if (Math.random() < (lite ? .45 : .95)) o.part(p.x - Math.cos(a) * 6, p.y - Math.sin(a) * 6, z, 1, { spd: 2, up: 2, life: lite ? .6 : 1.1, r: 2.2, grow: 7, g: -2, cols: ["#f4f6f8", "#e2e7eb"] });
  }
  // 물기둥(격침·큰 폭발): 솟았다 가라앉는 흰 원뿔
  if (v && o.fx.cols) for (const c of o.fx.cols) { const m = take(colP); if (!m) break; const u = c.t / c.dur, h = c.h * Math.sin(Math.min(1, u * 1.6) * Math.PI * .5) * (1 - Math.max(0, u - .55) / .45); m.position.set(c.x, 0, c.y); m.scale.set(c.r * (1 + u * .5), Math.max(.1, h), c.r * (1 + u * .5)); m.material.opacity = .75 * (1 - u * u); }
  // v2.0.4 그림 이펙트(포격 폭발·어뢰 물기둥): 카메라를 보는 그림, 커지며 사라짐
  endPool(cardP);
  for (const q of o.fx.cards || []) { const tx = imgTex(q.k); if (!tx) continue; const m = take(cardP); if (!m) break; const u = q.t / q.dur, S = 46 * q.sz * (.6 + .55 * u);
    if (m.material.map !== tx) { m.material.map = tx; m.material.needsUpdate = true; } m.material.opacity = 1 - u * u; m.position.set(q.x, 1, q.y); m.scale.set(S, S, 1); }
  // 고리(충격파)
  endPool(ringP);
  for (const rg of o.fx.rings) { const m = take(ringP); if (!m) break; const u = rg.t / rg.dur, [c, a] = colC(rg.col); m.material.color.copy(c); m.material.opacity = a * (1 - u); m.position.set(rg.x, .7, rg.y); m.scale.setScalar(rg.max * (.3 + .7 * u)); }
  if (jetPrev.size > 64) jetPrev.clear();
  fillPoints(o.fx.parts, o.fx.glows);
  R.render(scene, cam);
};

// ───────── 판 밖 화면: 3D 배 쇼케이스 · 배 그림(초상) ─────────
// 타이틀·출전 준비·결과·대기 화면 뒤에서 실제 배 모델이 맑은 바다 위에 둥실 떠 천천히 돈다(흐림 막 없음)
const showObj = {}, SHOW_AT = { x: 330, y: 2165 };
function showShip(key) { let md = showObj[key]; if (!md) { md = showObj[key] = tmpl[key](); md.g.visible = false; scene.add(md.g); } return md; }
G3D.showcase = function (o) {   // o: { key, T, dt, y(배가 놓일 화면 높이 0~1), zoom, fx, vw, vh }
  if (!G3D.ok || !tmpl[o.key]) return;
  waterT.value = o.T; flowStep(o.T);
  shipObj.forEach(x => x && (x.m.g.visible = false)); for (const P of [cardP, shellP, bigShellP, mslP, torpP, mineP, crateP, ringP, tracerP, zoneP, colP, jetP]) endPool(P);
  G3D.meRing.visible = G3D.meDisc.visible = false; G3D.shield.forEach(m => m.visible = false); G3D.powR.forEach(m => m.visible = false); G3D.bubble.forEach(m => m.visible = false);
  for (const k in showObj) showObj[k].g.visible = false;
  const md = showShip(o.key), s = baseOf(o.key), r = D.ships[s].r * D.vs * 1.45 * (o.zoom || 1) * (LEG_LOOK[o.key.slice(0, -1)] ? 1.25 : 1), L = D.look[s];
  md.g.visible = true; md.g.position.set(SHOW_AT.x, Math.sin(o.T * 1.8) * .7, SHOW_AT.y); md.g.rotation.set(0, o.T * .32 + 2.2, 0); md.body.rotation.set(Math.sin(o.T * 1.4) * .05, 0, Math.sin(o.T * 1.1) * .03);
  for (const m of md.mats) { m.transparent = false; m.opacity = 1; } if (md.hullM.emissive) md.hullM.emissive.setRGB(0, 0, 0);
  if (md.sail) { const sl = o.sl | 0; if (sl >= 4) md.sail.material.color.setHSL((o.T * .3) % 1, .8, .62); else md.sail.material.color.copy(SAIL_C[sl]); }
  const W = o.vw, H = o.vh, narrow = W < H;
  cam.fov = narrow ? 34 : 26; cam.aspect = W / H; cam.setViewOffset(W, H, W * (.5 - (o.x == null ? .5 : o.x)), H * (.5 - (o.y || .32)), W, H);   // v0.9 x: 가로 출전 준비는 배를 왼쪽에
  const dist = r * (narrow ? 10.5 : 9);
  cam.position.set(SHOW_AT.x + dist * .25, dist * .42 + L.hh, SHOW_AT.y + dist); cam.up.set(0, 1, 0); cam.lookAt(SHOW_AT.x, L.hh * .6, SHOW_AT.y); cam.updateProjectionMatrix();
  scene.fog.near = 600; scene.fog.far = 3200;
  sun.position.set(SHOW_AT.x - 260, 520, SHOW_AT.y - 300); sun.target.position.set(SHOW_AT.x, 0, SHOW_AT.y); sun.target.updateMatrixWorld();
  _sv.copy(sun.position).sub(sun.target.position).normalize().transformDirection(cam.matrixWorldInverse); sunV.value.copy(_sv);
  ptsN.material.uniforms.uScale.value = ptsA.material.uniforms.uScale.value = H * .5 / Math.tan(cam.fov * Math.PI / 360) * R.getPixelRatio();
  if (o.fx) fillPoints(o.fx.parts, o.fx.glows); else { ptsN.geometry.setDrawRange(0, 0); ptsA.geometry.setDrawRange(0, 0); endPool(glowP); }
  R.render(scene, cam);
  warmUp(null, o.warm == null ? 25 : o.warm);   // 쇼케이스를 먼저 그리고 남는 시간에 조금씩 데움
};
G3D.showAt = SHOW_AT;
// 배 그림(초상): 실제 모델을 3/4 각도로 투명 배경 캔버스에 한 번 그려 둔다(출전 준비 타일·파티·결과·판 소개 카드)
let prt = null, pscene = null, pcam = null;
const portraits = {};
G3D.portrait = function (key, px) {
  if (!G3D.ok || !tmpl[key]) return null;
  px = px || 192; const ck = key + ":" + px + ":" + Object.keys(G3D.glb).length; if (portraits[ck]) return portraits[ck];
  try {
    if (!pscene) { pscene = new THREE.Scene(); pscene.add(new THREE.HemisphereLight("#f4fbff", "#3a8c9c", 1.25)); const d = new THREE.DirectionalLight("#fff3dc", 1.7); d.position.set(-1.2, 2.4, 1.6); pscene.add(d); pcam = new THREE.PerspectiveCamera(28, 1, 1, 3000); }
    if (!prt || prt.width !== px) { if (prt) prt.dispose(); prt = new THREE.WebGLRenderTarget(px, px, { samples: 4 }); prt.texture.colorSpace = THREE.SRGBColorSpace; }
    const md = tmpl[key](), s = baseOf(key), r = D.ships[s].r * D.vs * 1.45 * (LEG_LOOK[key.slice(0, -1)] ? 1.3 : 1), L = D.look[s];
    md.g.rotation.set(0, .65, 0); md.body.rotation.set(-.05, 0, 0); pscene.add(md.g);
    pcam.position.set(r * 2.2, r * 2.6 + L.hh, r * 4.4); pcam.lookAt(0, L.hh * .55, 0); pcam.updateProjectionMatrix();
    const cc = new THREE.Color(); R.getClearColor(cc); const ca = R.getClearAlpha();
    R.setRenderTarget(prt); R.setClearColor(0x000000, 0); R.clear(); R.render(pscene, pcam);
    const buf = new Uint8Array(px * px * 4); R.readRenderTargetPixels(prt, 0, 0, px, px, buf); R.setRenderTarget(null); R.setClearColor(cc, ca);
    pscene.remove(md.g);
    const c = document.createElement("canvas"); c.width = c.height = px; const x = c.getContext("2d"), img = x.createImageData(px, px);
    for (let j = 0; j < px; j++) img.data.set(buf.subarray((px - 1 - j) * px * 4, (px - j) * px * 4), j * px * 4);
    x.putImageData(img, 0, 0); portraits[ck] = c; return c;
  } catch (e) { return null; }
};
window.G3D = G3D;
