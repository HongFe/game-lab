// G038 파이트쉽 — 3D 화면 (three.js r158, MIT). build.mjs 가 이 파일을 묶어 game/index.html 안에 넣는다(실행 때 CDN 없음)
// 판·규칙·카메라 수학은 index.html(로직 구간)이 맡고, 여기는 '보이는 것'만 그린다.
//   세계(x, y, 높이 z) → three (x, z높이→Y, y→Z). 배 진행각 a → rotation.y = −a
//   카메라: 게임 쪽 CAM(camP 와 같은 핀홀)을 그대로 따라 한다 → 2D 덧그림(체력 막대·경고 원)과 픽셀 단위로 맞는다
// 모델 바꿔 끼우기(Blender): G3D.useGlb({ dd, cr, bb, ss: base64 glb }) — 이름이 같은 배 틀을 glb 장면으로 바꾼다(없으면 아래 절차 모델 그대로)
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const G3D = { ok: false, err: "" };
let R = null, scene, cam, sun, hemi, water, waterT = { value: 0 }, D = null, lite = false;
const TEAM = [new THREE.Color("#3f8cf0"), new THREE.Color("#e8524f")], TEAMD = [new THREE.Color("#1d4f94"), new THREE.Color("#93262a")];
const tmpC = new THREE.Color();
function col(s) { // "rgba(r,g,b,a)" · "#hex" → [Color, alpha] (경고 로그 없이)
  const m = /rgba?\(([^)]+)\)/.exec(s); if (m) { const p = m[1].split(",").map(Number); return [tmpC.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, THREE.SRGBColorSpace).clone(), p.length > 3 ? p[3] : 1]; }
  return [new THREE.Color(s), 1];
}
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .8, metalness: .05, flatShading: true }, o));

// ───────── 배 틀(절차 모델) ─────────
function hullShape(s, r) {
  const c = new THREE.Shape();
  if (s === "dd") { c.moveTo(r * 1.5, 0); c.quadraticCurveTo(r * .5, -r * .62, -r * 1.15, -r * .46); c.lineTo(-r * 1.25, r * .46); c.quadraticCurveTo(r * .5, r * .62, r * 1.5, 0); }
  else if (s === "cr") { c.moveTo(r * 1.35, 0); c.quadraticCurveTo(r * .7, -r * .72, -r * .95, -r * .6); c.lineTo(-r * 1.15, 0); c.lineTo(-r * .95, r * .6); c.quadraticCurveTo(r * .7, r * .72, r * 1.35, 0); }
  else if (s === "bb") { c.moveTo(r * 1.3, 0); c.quadraticCurveTo(r * .9, -r * .78, -r * .8, -r * .72); c.quadraticCurveTo(-r * 1.2, -r * .5, -r * 1.2, 0); c.quadraticCurveTo(-r * 1.2, r * .5, -r * .8, r * .72); c.quadraticCurveTo(r * .9, r * .78, r * 1.3, 0); }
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
  body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { g, body, turs, mats: [hullM, keelM, deckM, supM, darkM], hullM };
}

// ───────── 섬·포대 ─────────
const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function buildIsle(I) {
  const g = new THREE.Group(); g.position.set(I.x, 0, I.y);
  const shp = sc => { const s = new THREE.Shape(); I.v.forEach((v, j) => j ? s.lineTo(v[0] * sc, v[1] * sc) : s.moveTo(v[0] * sc, v[1] * sc)); s.closePath(); return s; };
  const halo = new THREE.Mesh(new THREE.CircleGeometry(I.r + 55, 40), new THREE.MeshBasicMaterial({ map: glowTex, color: "#7fe0e6", transparent: true, opacity: .45, depthWrite: false }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = .25; g.add(halo);
  const beach = new THREE.Mesh(flatExtrude(shp(1.12), -2, 1.2), std("#d9c48f", { roughness: 1 })); beach.receiveShadow = true; g.add(beach);
  const foam = new THREE.Mesh(new THREE.RingGeometry(I.r * 1.12, I.r * 1.2, 40), new THREE.MeshBasicMaterial({ color: "#eaf7ff", transparent: true, opacity: .35, depthWrite: false })); foam.rotation.x = -Math.PI / 2; foam.position.y = .35; g.add(foam); g.userData.foam = foam;
  const rock = new THREE.Mesh(flatExtrude(shp(.92), 0, I.h, 3), [std("#5e8f48", { roughness: .95 }), std("#8a7c66", { roughness: .95 })]);
  rock.castShadow = rock.receiveShadow = true; g.add(rock); g.userData.rock = rock; g.userData.beach = beach;
  const trees = I.trees.filter(t => !(I.fort >= 0 && Math.hypot(t[0], t[1]) < 24));
  if (trees.length) { const tg = new THREE.ConeGeometry(4.5, 11, 6), tm = new THREE.InstancedMesh(tg, std("#2f6a33"), trees.length), M = new THREE.Matrix4();
    trees.forEach((t, j) => { const s = t[3] ? .7 : 1 + (t[2] - 5) * .1; M.compose(new THREE.Vector3(t[0], I.h + 5 * s + 2, t[1]), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); tm.setMatrixAt(j, M); });
    tm.castShadow = true; g.add(tm); g.userData.trees = tm; }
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

// ───────── 물 ─────────
function waterNormals() {
  const N = 256, h = new Float32Array(N * N), c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"), img = x.createImageData(N, N);
  for (let k = 0; k < 6; k++) { const fx = (1 + (k * 7) % 5) * 2 * Math.PI / N, fy = (1 + (k * 3) % 4) * 2 * Math.PI / N, ph = k * 1.7, a = 1 / (1 + k * .6);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] += Math.sin(i * fx * (k + 1) + j * fy * (k % 3 + 1) + ph) * a; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = h[j * N + (i + 1) % N] - h[j * N + (i + N - 1) % N], dy = h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i], l = Math.hypot(dx, dy, .5), o = (j * N + i) * 4;
    img.data[o] = (-dx / l * .5 + .5) * 255; img.data[o + 1] = (-dy / l * .5 + .5) * 255; img.data[o + 2] = (.5 / l * .5 + .5) * 255; img.data[o + 3] = 255; }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function buildWater() {
  const n = waterNormals(); n.repeat.set(30, 30);
  const m = new THREE.MeshStandardMaterial({ color: "#1a5a84", roughness: .5, metalness: .08, normalMap: n, normalScale: new THREE.Vector2(.13, .13) });
  m.onBeforeCompile = sh => { sh.uniforms.uT = waterT; sh.fragmentShader = "uniform float uT;\n" + sh.fragmentShader.replace("vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",
    "vec3 mapN = normalize( ( texture2D( normalMap, vNormalMapUv + vec2( uT * 0.006, uT * 0.0035 ) ).xyz * 2.0 - 1.0 ) + ( texture2D( normalMap, vNormalMapUv * 0.61 + vec2( -uT * 0.0045, uT * 0.0055 ) ).xyz * 2.0 - 1.0 ) );"); };
  const w = new THREE.Mesh(new THREE.PlaneGeometry(6400, 6400), m); w.rotation.x = -Math.PI / 2; w.receiveShadow = true; return w;
}

// ───────── 탄·상자 풀 ─────────
function pool(make, n) { const a = []; for (let i = 0; i < n; i++) { const o = make(); o.visible = false; scene.add(o); a.push(o); } a.n = 0; return a; }
const take = P => { if (P.n >= P.length) return null; const o = P[P.n++]; o.visible = true; return o; };
const endPool = P => { for (let i = P.n; i < P.length; i++) P[i].visible = false; P.n = 0; };
let shellP, bigShellP, mslP, torpP, mineP, crateP, ringP, glowP;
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
  const topT = [icon(0), icon(1)], side = std("#9a6a34");
  crateP = pool(() => { const g = new THREE.Group(), mt = [side, side, new THREE.MeshStandardMaterial({ map: topT[0] }), side, side, side], b = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 14), mt); b.castShadow = true; g.add(b);
    const halo = new THREE.Mesh(new THREE.CircleGeometry(20, 24), new THREE.MeshBasicMaterial({ map: glowTex, color: "#ffcf4d", transparent: true, opacity: .5, depthWrite: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = -4.5; g.add(halo);
    g.userData = { b, mt, topT }; return g; }, 8);
  const ringG = new THREE.RingGeometry(.86, 1, 48); ringG.rotateX(-Math.PI / 2);
  ringP = pool(() => new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 24);
  glowP = pool(() => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })), 14);
}

// ───────── 파티클(게임 쪽 풀을 GPU 점으로) ─────────
const PCAP = 420;
function makePoints(additive) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PCAP * 3), 3)); geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(PCAP * 4), 4)); geo.setAttribute("size", new THREE.BufferAttribute(new Float32Array(PCAP), 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: "attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "varying vec4 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.15, r); gl_FragColor = vec4(vC.rgb, vC.a * a); }" });
  const p = new THREE.Points(geo, mat); p.frustumCulled = false; p.renderOrder = 5; scene.add(p); return p;
}
let ptsN, ptsA;
const cCache = new Map(); const pc = s => { let v = cCache.get(s); if (!v) { const [c] = col(s); v = [c.r, c.g, c.b]; cCache.set(s, v); } return v; };
function fillPoints(parts, glows) {
  const fill = (P, add) => { const pos = P.geometry.attributes.position.array, cl = P.geometry.attributes.color.array, sz = P.geometry.attributes.size.array; let n = 0;
    for (const p of parts) { if (n >= PCAP) break; const isAdd = p.k === 0 || p.k === 4; if (isAdd !== add) continue; const u = p.life / p.max, c = pc(p.c);
      pos[n * 3] = p.x; pos[n * 3 + 1] = Math.max(.2, p.z); pos[n * 3 + 2] = p.y; cl[n * 4] = c[0]; cl[n * 4 + 1] = c[1]; cl[n * 4 + 2] = c[2];
      cl[n * 4 + 3] = p.k === 1 ? .6 * u : p.k === 2 ? .9 * Math.min(1, u * 2) : p.k === 5 ? .5 * u : u; sz[n] = p.r * (p.k === 5 ? 2.4 : 3.6) * (p.k === 0 ? .6 + u * .7 : 1); n++; }
    P.geometry.setDrawRange(0, n); for (const k of ["position", "color", "size"]) P.geometry.attributes[k].needsUpdate = true; };
  fill(ptsN, false); fill(ptsA, true);
  endPool(glowP);
  for (const g of glows) { const s = take(glowP); if (!s) break; const u = g.t / g.dur; s.position.set(g.x, g.z, g.y); s.scale.setScalar(g.r * 2.4 * (1 + u * .6)); const p = g.col.split(",").map(Number); s.material.color.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, THREE.SRGBColorSpace); s.material.opacity = .9 * (1 - u); }
}

// ───────── 초기화 ─────────
const shipObj = [];   // 판의 배마다 { key, m(모델) }
const tmpl = {};      // "dd0" 등 → 만든 틀(glb 로 바꿀 수 있음)
let isles = [], boundary;
G3D.init = function (canvas, data) {
  D = data;
  try { R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", alpha: false }); } catch (e) { G3D.err = String(e && e.message || e); return false; }
  if (!R.getContext()) { G3D.err = "no webgl"; return false; }
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  scene = new THREE.Scene(); scene.background = new THREE.Color("#6f9bbb"); scene.fog = new THREE.Fog("#6f9bbb", 1500, 3600);
  cam = new THREE.PerspectiveCamera(40, 1, 50, 6000);
  hemi = new THREE.HemisphereLight("#d8ecff", "#1b3d55", 1.15); scene.add(hemi);
  sun = new THREE.DirectionalLight("#fff0d4", 2.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -700; sc.right = 700; sc.top = 700; sc.bottom = -700; sc.near = 10; sc.far = 2400; sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.2; scene.add(sun); scene.add(sun.target);
  water = buildWater(); water.position.set(D.AW / 2, 0, D.AH / 2); scene.add(water);
  // 바다 끝: 어두운 띠 + 부표
  const darkM = new THREE.MeshBasicMaterial({ color: "#020a14", transparent: true, opacity: .5, depthWrite: false }), W = D.AW, H = D.AH, E = 2600;
  for (const [x, z, w, h] of [[W / 2, -E / 2, W + 2 * E, E], [W / 2, H + E / 2, W + 2 * E, E], [-E / 2, H / 2, E, H], [W + E / 2, H / 2, E, H]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), darkM); p.rotation.x = -Math.PI / 2; p.position.set(x, .6, z); scene.add(p); }
  const buoys = []; for (let x = 0; x <= W; x += 160) buoys.push([x, 0], [x, H]); for (let y = 160; y < H; y += 160) buoys.push([0, y], [W, y]);
  const bm = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.5, 3.5, 9, 8), std("#e0483f"), buoys.length), M = new THREE.Matrix4(); buoys.forEach((b, i) => { M.makeTranslation(b[0], 3, b[1]); bm.setMatrixAt(i, M); }); bm.castShadow = true; scene.add(bm); boundary = bm;
  isles = D.isles.map(I => { const g = buildIsle(I); scene.add(g); return g; });
  // 내 배 표시 · 방벽 · 연사
  const mk = (geo, c, o) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, depthWrite: false }, o))); m.visible = false; scene.add(m); return m; };
  const rg = new THREE.RingGeometry(.86, 1, 48); rg.rotateX(-Math.PI / 2);
  G3D.meRing = mk(rg, "#ffffff", { opacity: .7 }); G3D.shield = []; G3D.powR = [];
  for (let i = 0; i < 6; i++) { G3D.shield.push(mk(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), "#7fe3ff", { opacity: .22, blending: THREE.AdditiveBlending })); G3D.powR.push(mk(rg, "#ffcf4d", { opacity: .8, blending: THREE.AdditiveBlending })); }
  buildPools();
  ptsN = makePoints(false); ptsA = makePoints(true);
  for (const s of Object.keys(D.look)) for (const t of [0, 1]) tmpl[s + t] = () => buildShip(s, t);
  G3D.ok = true; return true;
};
G3D.resize = function (w, h, dpr) { if (!R) return; R.setPixelRatio(dpr); R.setSize(w, h, false); G3D.w = w; G3D.h = h; };
G3D.setLite = function (v) { if (!R) return; lite = !!v; R.shadowMap.enabled = !lite; sun.castShadow = !lite; scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); }); isles.forEach(g => { if (g.userData.trees) g.userData.trees.visible = !lite; }); };
G3D.info = () => R ? { calls: R.info.render.calls, tris: R.info.render.triangles, shadows: R.shadowMap.enabled, pr: R.getPixelRatio() } : null;
// Blender 로 만든 glb(models/make_models.py) 로 바꿔 끼우기. 하나라도 읽기에 실패하면 그 모델만 절차 모델 그대로 남는다
//   배 dd·cr·bb·ss: 메시 이름 hull* = 팀 색, tur* = 포탑(조준 회전) · 섬 isleA·B·C: 반지름 50·높이 30 기준 → 섬마다 늘임 · fort: 포대 탑
const glbScene = {};
G3D.glb = {};
G3D.useGlb = function (map) {
  const loader = new GLTFLoader(), jobs = [];
  for (const k in map) { let bin; try { bin = Uint8Array.from(atob(map[k]), ch => ch.charCodeAt(0)).buffer; } catch (e) { continue; }
    jobs.push(new Promise(ok => { try { loader.parse(bin, "", gl => { glbScene[k] = gl.scene; G3D.glb[k] = 1; ok(true); }, () => ok(false)); } catch (e) { ok(false); } })); }
  return Promise.all(jobs).then(() => {
    for (const s of Object.keys(D.look)) if (glbScene[s]) for (const t of [0, 1]) tmpl[s + t] = () => { const g = new THREE.Group(), body = glbScene[s].clone(true), turs = [], mats = []; let hullM = null; g.add(body);
      body.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material = o.material.clone(); o.material.flatShading = true; if (/^hull/i.test(o.name)) { o.material.color.copy(TEAM[t]); hullM = o.material; } mats.push(o.material); } if (/^tur/i.test(o.name)) turs.push(o); });
      return { g, body, turs, mats, hullM: hullM || mats[0] }; };
    shipObj.forEach(x => x && scene.remove(x.m.g)); shipObj.length = 0;
    isles.forEach((g, idx) => { const I = D.isles[idx], ud = g.userData, v = I.fort >= 0 || I.r >= 60 ? "isleA" : I.r < 40 ? "isleC" : "isleB";
      if (glbScene[v]) { const m = glbScene[v].clone(true); m.scale.set(I.r / 50, I.h / 30, I.r / 50); m.rotation.y = idx * 1.7; m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); g.add(m); ud.rock.visible = ud.beach.visible = false; if (v === "isleB" && ud.trees) { ud.trees.removeFromParent(); ud.trees = null; } }
      if (ud.fort && glbScene.fort) { const fm = glbScene.fort.clone(true); fm.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); ud.fort.f.add(fm); ud.fort.proc.forEach(o => o.visible = false); } });
    return Object.keys(G3D.glb).length;
  });
};

// 카메라: 게임 쪽 CAM(핀홀: 초점 f, 중심 cx·cy, 기울기, 거리)과 똑같이 맞춘다
function setCam(C) {
  const fullH = 2 * C.cy; cam.fov = 2 * Math.atan(fullH / 2 / C.f) * 180 / Math.PI; cam.aspect = C.vw / fullH; cam.setViewOffset(C.vw, fullH, 0, 0, C.vw, C.vh);
  const back = C.dist * C.cp, up = C.dist * C.sp, s = C.flip ? -1 : 1;
  cam.position.set(C.x, up, C.y + back * s); cam.up.set(0, 1, 0); cam.lookAt(C.x, 0, C.y); cam.updateProjectionMatrix();
  scene.fog.near = C.dist + 500; scene.fog.far = C.dist + 2600;
  sun.position.set(C.x - 380, 620, C.y - 520); sun.target.position.set(C.x, 0, C.y - 150 * s); sun.target.updateMatrixWorld();
  ptsN.material.uniforms.uScale.value = ptsA.material.uniforms.uScale.value = C.f * R.getPixelRatio();
}

// ───────── 한 장면 ─────────
// v: 보이는 판(배·탄·포대·상자) 또는 null(메뉴 배경) · o: { C, T, dt, me, myTeam, fx, part, seen(s) }
G3D.render = function (v, o) {
  if (!G3D.ok) return;
  const C = o.C, T = o.T; waterT.value = T; setCam(C);
  // 섬 거품·포대
  for (const g of isles) { const f = g.userData.foam; f.material.opacity = .28 + .12 * Math.sin(T * 1.6 + g.position.x); const ud = g.userData.fort; if (!ud) continue;
    const I = D.isles[isles.indexOf(g)], fv = v && v.forts ? v.forts[I.fort] : { owner: -1 };
    ud.flagM.color.copy(fv.owner >= 0 ? (fv.owner === o.myTeam ? TEAM[0] : TEAM[1]) : tmpC.set("#e9eef2")); ud.lamp.visible = fv.owner < 0 && Math.sin(T * 7) > 0;
    const pa = ud.flag.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { const x = ud.base[i * 3]; pa.array[i * 3 + 2] = Math.sin(T * 6 + x * .5 + g.position.x) * (x + 7) * .12; } pa.needsUpdate = true;
    if (fv.owner >= 0 && v) { let best = null, bd = 400; for (const s of v.ships) if (!s.dead && s.team !== fv.owner) { const d = Math.hypot(s.x - g.position.x, s.y - g.position.z); if (d < bd) { bd = d; best = s; } } if (best) ud.f.rotation.y = -Math.atan2(best.y - g.position.z, best.x - g.position.x); } else ud.f.rotation.y += o.dt * .4; }
  // 배
  G3D.meRing.visible = false; G3D.shield.forEach(m => m.visible = false); G3D.powR.forEach(m => m.visible = false);
  if (!v) { shipObj.forEach(x => x && (x.m.g.visible = false)); }
  else v.ships.forEach((s, i) => {
    const key = s.s + (s.team === o.myTeam ? 0 : 1); let so = shipObj[i];
    if (!so || so.key !== key) { if (so) scene.remove(so.m.g); so = shipObj[i] = { key, m: tmpl[key]() }; scene.add(so.m.g); }
    const md = so.m, L = D.look[s.s], en = s.team !== o.myTeam;
    const sinkT = s.dead ? D.RESPAWN - s.dead : -1;
    const show = s.dead ? sinkT < 2.4 : !(s.dive && en) && o.seen(s);
    md.g.visible = show; if (!show) return;
    const rec = (o.fx.recoil[i] || 0) * 2.5, bob = Math.sin(T * 2.2 + i) * .5;
    md.g.position.set(s.x - Math.cos(s.a) * rec, bob + (s.dive ? -L.hh - 1 : 0), s.y - Math.sin(s.a) * rec); md.g.rotation.set(0, -s.a, 0);
    md.body.rotation.set(Math.sin(T * 1.7 + i) * .03, 0, Math.sin(T * 1.3 + i * 2) * .025);
    let alpha = s.dive ? .4 : s.inv ? .55 + .3 * Math.sin(T * 20) : 1;
    if (s.dead) { const u = sinkT / 2.4; md.g.position.y = -u * (L.hh + 16); md.body.rotation.set(u * .5, 0, u * .9); alpha = Math.max(0, 1 - Math.max(0, u - .55) / .45); }
    for (const m of md.mats) { m.transparent = alpha < 1; m.opacity = alpha; }
    md.hullM.emissive && md.hullM.emissive.setRGB(s.flash > 0 ? .8 : s.dash ? .25 : 0, s.flash > 0 ? .8 : s.dash ? .18 : 0, s.flash > 0 ? .8 : 0);
    const aim = o.fx.aim[i] != null ? o.fx.aim[i] : s.a; for (const t of md.turs) t.rotation.y = -(aim - s.a);
    if (s.dead) return;
    const r = D.ships[s.s].r * D.vs;
    if (i === o.me) { G3D.meRing.visible = true; G3D.meRing.position.set(s.x, .5, s.y); G3D.meRing.scale.setScalar(r * 1.9 + Math.sin(T * 4) * 1.5); }
    if (s.wall) { const m = G3D.shield[i % 6]; m.visible = true; m.position.set(s.x, 0, s.y); m.scale.set(r * 1.7, r * 1.2, r * 1.7); m.material.opacity = .18 + .08 * Math.sin(T * 10); }
    if (s.pow) { const m = G3D.powR[i % 6]; m.visible = true; m.position.set(s.x, .8, s.y); m.scale.setScalar(r * 1.6); m.material.opacity = .5 + .3 * Math.sin(T * 12); }
    // 물결 거품(뒤쪽) · 가속 물보라
    const sp = Math.hypot(s.vx || 0, s.vy || 0) || (s.lx != null ? Math.hypot(s.x - s.lx, s.y - s.ly) / Math.max(.001, o.dt) : 0); s.lx = s.x; s.ly = s.y;
    if (sp > 15 && Math.random() < (lite ? .3 : .7)) o.part(s.x - Math.cos(s.a) * r * 1.2 + (Math.random() - .5) * 4, s.y - Math.sin(s.a) * r * 1.2 + (Math.random() - .5) * 4, .3, 5, { spd: 6, life: 1.3, r: r * .35, grow: 7, cols: ["#e8f6ff"] });
    if ((s.dash || s.boost) && Math.random() < .6) o.part(s.x + Math.cos(s.a) * r * 1.3, s.y + Math.sin(s.a) * r * 1.3, 2, 2, { spd: 30, up: 55, life: .45, r: 1.8, cols: ["#ffffff", "#d8f0ff"] });
  });
  // 상자
  endPool(crateP);
  if (v) for (const c of v.crates || []) { const g = take(crateP); if (!g) break; g.position.set(c.x, 5 + Math.sin(T * 3 + c.id) * 1.2, c.y); g.rotation.y = T * .6 + c.id; const k = c.k === "pow" ? 1 : 0; if (g.userData.mt[2].map !== g.userData.topT[k]) { g.userData.mt[2].map = g.userData.topT[k]; g.userData.mt[2].needsUpdate = true; } }
  // 탄
  endPool(shellP); endPool(bigShellP); endPool(mslP); endPool(torpP); endPool(mineP);
  if (v) for (const p of v.proj) {
    if (p.lob) { const u = Math.min(1, Math.max(0, p.u)), z = 4 * p.H * u * (1 - u) + 3, m = take(p.k === "sh" ? bigShellP : shellP); if (!m) continue; m.position.set(p.x, z, p.y);
      if (Math.random() < (lite ? .25 : .6)) o.part(p.x, p.y, z, p.k === "sh" ? 0 : 4, { spd: 3, life: .25, r: p.k === "sh" ? 2.6 : 1.6, g: 0, cols: p.k === "sh" ? ["#ffb36b"] : ["#ffe2a8"] }); continue; }
    if (p.k === "mine") { const g = take(mineP); if (!g) continue; const fl = p.fly > 0; g.position.set(p.x, fl ? 22 : 1.5 + Math.sin(T * 3 + p.id) * .6, p.y); g.rotation.y = T * .5 + p.id; g.userData.l.visible = !fl && !(p.arm > 0) && Math.sin(T * 8 + p.id) > 0; g.userData.l.material.color.set(p.team !== o.myTeam ? "#ff3b3b" : "#7fb8ff"); continue; }
    const a = p.a != null ? p.a : Math.atan2(p.vy, p.vx);
    if (p.k === "torp") { const m = take(torpP); if (!m) continue; m.position.set(p.x, -.6, p.y); m.rotation.y = -a; m.material.color.set(p.team !== o.myTeam ? "#5a2a2a" : "#2a3540");
      if (Math.random() < (lite ? .35 : .8)) o.part(p.x - Math.cos(a) * 6, p.y - Math.sin(a) * 6, .3, 5, { spd: 5, life: .9, r: 3, grow: 5, cols: ["#ffffff"] }); continue; }
    const g = take(mslP); if (!g) continue; const z = p.k === "fm" ? 26 : 15; g.position.set(p.x, z, p.y); g.rotation.set(0, -a, 0); g.userData.b.material.color.set(p.team !== o.myTeam ? "#ff8a80" : "#eef4ff");
    if (Math.random() < (lite ? .4 : .9)) o.part(p.x - Math.cos(a) * 6, p.y - Math.sin(a) * 6, z, 1, { spd: 3, up: 4, life: .55, r: 2.4, grow: 6, g: 0, cols: ["#d4dbe1", "#bfc8cf"] });
  }
  // 고리(충격파)
  endPool(ringP);
  for (const rg of o.fx.rings) { const m = take(ringP); if (!m) break; const u = rg.t / rg.dur, [c, a] = col(rg.col); m.material.color.copy(c); m.material.opacity = a * (1 - u); m.position.set(rg.x, .7, rg.y); m.scale.setScalar(rg.max * (.3 + .7 * u)); }
  fillPoints(o.fx.parts, o.fx.glows);
  R.render(scene, cam);
};
window.G3D = G3D;
