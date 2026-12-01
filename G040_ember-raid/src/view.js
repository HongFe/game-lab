// G040 잿불 원정대 — 3D 화면 (three.js r158, MIT). build.mjs 가 묶어서 game/index.html 안에 넣는다(실행 때 CDN 없음)
// 판·규칙은 logic 구간(순수 JS)이 맡고 여기는 '보이는 것'만. 좌표: three X = x, Y = y(높이), Z = −z(깊이: 앞 0 → 안쪽 −120)
// 성능 예산(brief): 픽셀 비율 ≤1.5(가볍게 1.0) · 그리기 호출 ≤120 · 그림자 맵 없음(발밑 원 그림자) · 광원 = 반구 1 + 방향 1 + 국소 PointLight 4(항상 4개, 세기만 바꿈 → 셰이더 다시 안 만듦)
// 입자: GPU 입자 풀 THREE.Points 1개(1024칸, 위치는 정점 셰이더가 시간으로 계산). 동시 600(가볍게 250) — brief 의 문서화된 GPU 풀 예외
import * as THREE from "three";

const G3D = { ok: false, err: "" };
let R, scene, cam, hemi, sun, lite = false, W = 1, H = 1, PR = 1;
const PL = [];               // 국소 광원 풀 4
const V3 = new THREE.Vector3(), V3b = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), CO = new THREE.Color(), E0 = new THREE.Euler();
let VIEW_W = 660, LOOK_UP = 0; const LOOK_Z = -62; const CAM_D = 600, CAM_PITCH = 23 * Math.PI / 180, LOOK_Y = 26;
let camX = 0, camShake = 0, camShakeAmp = 0, now = 0, simT = 0;
const lin = h => new THREE.Color(h);

// ───────── 색판 (스테이지마다 조명·안개·하늘이 바뀐다) ─────────
const PAL = {
  menu: { sky: ["#1b1430", "#4a2a4a", "#c8643a"], fog: "#3a2436", fogN: 500, fogF: 1500, hemiS: "#ffb27a", hemiG: "#2a1f2e", hemiI: 1.2, sun: "#ffc890", sunI: 1.5, rim: "#ff9a5a", ground: "#20161a" },
  forest: { sky: ["#3a2450", "#a04a50", "#ffa050"], fog: "#7a4a48", fogN: 700, fogF: 1800, hemiS: "#ffe0b8", hemiG: "#3a6a40", hemiI: 1.7, sun: "#ffc890", sunI: 2.4, rim: "#ffb070", ground: "#2a2018" },
  mine: { sky: ["#071420", "#123444", "#24687a"], fog: "#123040", fogN: 600, fogF: 1500, hemiS: "#bff0ff", hemiG: "#2a2440", hemiI: 1.6, sun: "#dff8ff", sunI: 2.0, rim: "#7fe3ff", ground: "#101a24" },
};
const ELEM = { fire: ["#ff6a1f", "#ffd23f"], ice: ["#7fe3ff", "#ffffff"], bolt: ["#b48cff", "#ffffff"], earth: ["#c08a4a", "#6b4a2b"], wind: ["#9cf2c0", "#e8fff3"], light: ["#fff3a8", "#ffc94d"], shadow: ["#5b3a8c", "#1a1026"] };

// ───────── 부품 인형: 기본 도형 + 외곽선(뒤집힌 껍질)을 한 지오메트리로 합친다 → 부품 1개 = 그리기 1번 ─────────
function prim(p) {
  const s = p.s || [10, 10, 10]; let g;
  switch (p.g) {
    case "box": g = new THREE.BoxGeometry(s[0], s[1], s[2]); break;
    case "sph": g = new THREE.IcosahedronGeometry(s[0], p.d ?? 1); if (s[1] != null) g.scale(1, s[1] / s[0], (s[2] ?? s[0]) / s[0]); break;
    case "cone": g = new THREE.ConeGeometry(s[0], s[1], p.n || 6); break;
    case "cyl": g = new THREE.CylinderGeometry(s[0], s[2] ?? s[0], s[1], p.n || 8); break;
    case "cap": g = new THREE.CapsuleGeometry(s[0], s[1], 2, p.n || 6); break;
    case "oct": g = new THREE.OctahedronGeometry(s[0], 0); if (s[1] != null) g.scale(1, s[1] / s[0], (s[2] ?? s[0]) / s[0]); break;
    case "tor": g = new THREE.TorusGeometry(s[0], s[1], 4, p.n || 10, p.arc || Math.PI * 2); break;
    case "dod": g = new THREE.DodecahedronGeometry(s[0], 0); if (s[1] != null) g.scale(1, s[1] / s[0], (s[2] ?? s[0]) / s[0]); break;
    default: g = new THREE.BoxGeometry(s[0], s[1], s[2]);
  }
  return g.index ? g.toNonIndexed() : g;
}
function colArr(c) { if (Array.isArray(c)) return c; const k = lin(c); return [k.r, k.g, k.b]; }
const OUTL = [.045, .03, .05];
function part(list, t) {
  t = t ?? 1.1; const geos = [];
  for (const p of list) {
    const base = prim(p); base.deleteAttribute("uv");
    const m = new THREE.Matrix4().compose(V3.set(...(p.p || [0, 0, 0])), Q.setFromEuler(E0.set(...(p.r || [0, 0, 0]))), V3b.set(1, 1, 1));
    const c = colArr(p.c || "#888"), n = base.attributes.position.count;
    const ca = new Float32Array(n * 3); for (let i = 0; i < n; i++) ca.set(c, i * 3);
    base.setAttribute("color", new THREE.BufferAttribute(ca, 3));
    if (p.o !== false && t > 0) {
      const sh = base.clone(); sh.computeBoundingBox(); const bb = sh.boundingBox, ctr = bb.getCenter(new THREE.Vector3()), dim = bb.getSize(new THREE.Vector3());
      const sx = (dim.x + 2 * t) / Math.max(dim.x, .01), sy = (dim.y + 2 * t) / Math.max(dim.y, .01), sz = (dim.z + 2 * t) / Math.max(dim.z, .01);
      sh.translate(-ctr.x, -ctr.y, -ctr.z); sh.scale(sx, sy, sz); sh.translate(ctr.x, ctr.y, ctr.z);
      const pa = sh.attributes.position.array; for (let i = 0; i < pa.length; i += 9) for (let k = 0; k < 3; k++) { const a = pa[i + 3 + k]; pa[i + 3 + k] = pa[i + 6 + k]; pa[i + 6 + k] = a; }   // 감김 뒤집기 → 껍질 안쪽만 보임 = 외곽선
      const sc = sh.attributes.color.array; for (let i = 0; i < sc.length; i += 3) sc.set(OUTL, i);
      sh.applyMatrix4(m); geos.push(sh);
    }
    base.applyMatrix4(m); geos.push(base);
  }
  return merge(geos);
}
function merge(geos) {
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); return g;
}
const rimU = { value: new THREE.Color("#ff9a50") };
function dollMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .78, metalness: 0 });
  m.onBeforeCompile = sh => { sh.uniforms.uRim = rimU; sh.fragmentShader = "uniform vec3 uRim;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += uRim * pow( 1.0 - clamp( abs( dot( normal, normalize( vViewPosition ) ) ), 0.0, 1.0 ), 3.0 ) * 0.95;"); };
  m.customProgramCacheKey = () => "g040doll";
  return m;
}
const geoCache = new Map();
function gpart(key, list, t) { let g = geoCache.get(key); if (!g) { g = part(list, t); geoCache.set(key, g); } return g; }
function J(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
function M(parent, geo, mat) { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; parent.add(m); return m; }

// 사람형 인형 (영웅·도깨비·버섯 술사·녹슨 갑옷·마녀)
function humanoid(key, o) {
  const mat = dollMat(), root = new THREE.Group(), body = J(root, 0, 0, 0), s = o.sc || 1;
  body.scale.setScalar(s);
  const hip = J(body, 0, o.legH || 20, 0);
  const torso = J(hip, 0, 0, 0); M(torso, gpart(key + "t", o.torso), mat);
  const head = J(torso, o.headX || 0, o.neck || 20, 0); M(head, gpart(key + "h", o.head), mat);
  const armR = J(torso, 0, o.sh || 17, o.shW || 10), armL = J(torso, 0, o.sh || 17, -(o.shW || 10));
  M(armR, gpart(key + "ar", o.arm), mat); M(armL, gpart(key + "al", o.armL || o.arm), mat);
  const handR = J(armR, 0, -(o.armLen || 14), 0), handL = J(armL, 0, -(o.armLen || 14), 0);
  const wpn = J(handR, 0, 0, 0); if (o.wpn) M(wpn, gpart(key + "w", o.wpn, o.wpnT), mat);
  const off = J(handL, 0, 0, 0); if (o.off) M(off, gpart(key + "o", o.off), mat);
  const legR = J(hip, 0, 0, o.legW || 5), legL = J(hip, 0, 0, -(o.legW || 5));
  M(legR, gpart(key + "l", o.leg), mat); M(legL, gpart(key + "l", o.leg), mat);
  return { root, body, hip, torso, head, armR, armL, wpn, off, legR, legL, mat, h: (o.h || 56) * s, kind: "hum", o };
}
const LEG = (c, boot, h = 20, w = 6) => [{ g: "box", s: [w, h, w], p: [0, -h / 2, 0], c }, { g: "box", s: [w + 3, 4, w + 1], p: [1.5, -h + 1, 0], c: boot }];
const ARM = (c, hand, l = 14, w = 5) => [{ g: "box", s: [w, l, w], p: [0, -l / 2 + 1, 0], c }, { g: "sph", s: [w * .62], p: [0, -l, 0], c: hand, d: 0 }];
const SKIN = "#e8b08a", GLOW = (h, k) => { const c = lin(h); return [c.r * k, c.g * k, c.b * k]; };
const HERO_LOOK = {
  iron: { sc: 1.08, legH: 19, h: 56, shW: 11,
    torso: [{ g: "box", s: [15, 20, 20], p: [0, 10, 0], c: "#7e93a8" }, { g: "box", s: [16, 6, 21], p: [0, 2, 0], c: "#3b4652" }, { g: "box", s: [4, 14, 14], p: [7.5, 11, 0], c: "#b8c8d8" }, { g: "box", s: [9, 4, 26], p: [0, 19.5, 0], c: "#566676" }, { g: "box", s: [12, 8, 4], p: [3, 4, 0], c: "#c8423a" }],
    head: [{ g: "box", s: [12, 12, 12], p: [0, 6, 0], c: "#8fa3b8" }, { g: "box", s: [2, 3, 9], p: [6, 6, 0], c: "#1c232b", o: false }, { g: "box", s: [3, 10, 3], p: [-1, 15, 0], c: "#d8463c" }, { g: "box", s: [8, 3, 3], p: [-5, 17, 0], c: "#d8463c" }, { g: "box", s: [7, 5, 9], p: [5, 0, 0], c: "#9a6a42" }],
    arm: ARM("#6f8396", "#3b4652", 14, 6), leg: LEG("#4a5664", "#2a3038", 19, 7),
    wpn: [{ g: "cyl", s: [1.6, 30], p: [0, 0, 0], r: [0, 0, 1.4], c: "#7a5232" }, { g: "box", s: [12, 16, 12], p: [-14, 3, 0], r: [0, 0, 1.4], c: "#9aa8b6" }, { g: "box", s: [13, 3, 13], p: [-14, 3, 0], r: [0, 0, 1.4], c: "#e0b040" }],
    off: [{ g: "cyl", s: [12, 3, 12], p: [3, 0, -3], r: [Math.PI / 2, 0, 0], c: "#c8423a", n: 10 }, { g: "cyl", s: [6, 3.6, 6], p: [3, 0, -3.4], r: [Math.PI / 2, 0, 0], c: "#e0b040", n: 8 }, { g: "tor", s: [11.5, 1.2], p: [3, 0, -4.6], c: "#9aa8b6", n: 12 }] },
  gale: { sc: 1, legH: 21, h: 54, shW: 8,
    torso: [{ g: "box", s: [10, 18, 14], p: [0, 9, 0], c: "#3f9a6a" }, { g: "box", s: [11, 4, 15], p: [0, 1, 0], c: "#6b4a2b" }, { g: "box", s: [3, 26, 16], p: [-6, 8, 0], r: [0, 0, -.12], c: "#2c6e4c" }, { g: "tor", s: [9, 1.2], p: [-7, 11, 0], r: [0, Math.PI / 2, .3], arc: Math.PI, c: "#8a5a32" }],
    head: [{ g: "sph", s: [6.5], p: [0, 6, 0], c: SKIN }, { g: "cone", s: [8.5, 14], p: [-1.5, 9, 0], r: [0, 0, .5], c: "#3f9a6a", n: 6 }, { g: "box", s: [2, 2, 7], p: [5.6, 6.6, 0], c: "#1c232b", o: false }, { g: "cone", s: [1.6, 12], p: [-6, 14, 3], r: [.3, 0, 1.1], c: "#e8fff3", n: 4 }],
    arm: ARM("#3f9a6a", SKIN, 14, 4.4), leg: LEG("#6b4a2b", "#3a2a1a", 21, 5),
    wpn: [{ g: "box", s: [2, 4, 3], p: [1, 0, 0], c: "#3a2a1a" }, { g: "cone", s: [2.2, 13], p: [8, 0, 0], r: [0, 0, -Math.PI / 2], c: "#e8f4f8", n: 4 }],
    off: [{ g: "box", s: [2, 4, 3], p: [1, 0, 0], c: "#3a2a1a" }, { g: "cone", s: [2.2, 11], p: [7, 0, 0], r: [0, 0, -Math.PI / 2], c: "#e8f4f8", n: 4 }] },
  star: { sc: 1, legH: 15, h: 60, shW: 8,
    torso: [{ g: "cone", s: [12, 26], p: [0, 6, 0], c: "#4b4fb8", n: 8 }, { g: "box", s: [9, 12, 12], p: [0, 15, 0], c: "#5a5fd0" }, { g: "tor", s: [11.5, 1.3], p: [0, -6, 0], r: [Math.PI / 2, 0, 0], c: "#ffc94d", n: 12 }, { g: "box", s: [10, 3, 13], p: [0, 9, 0], c: "#ffc94d" }],
    head: [{ g: "sph", s: [6.5], p: [0, 5, 0], c: SKIN }, { g: "cyl", s: [12, 2, 12], p: [0, 9.5, 0], c: "#3a3e9a", n: 10 }, { g: "cone", s: [7, 18], p: [-2, 19, 0], r: [0, 0, .25], c: "#4b4fb8", n: 8 }, { g: "oct", s: [2.6], p: [-4.5, 28, 0], c: GLOW("#ffd23f", 2.4) }, { g: "box", s: [2, 2, 6], p: [5.8, 5.6, 0], c: "#1c232b", o: false }, { g: "box", s: [4, 3, 8], p: [3, 1, 0], c: "#f0f0f6" }],
    arm: ARM("#4b4fb8", SKIN, 13, 4.6), leg: LEG("#2c2f70", "#22244a", 15, 5),
    wpn: [{ g: "cyl", s: [1.3, 44], p: [0, 6, 0], c: "#8a5a32" }, { g: "oct", s: [5, 7, 5], p: [0, 30, 0], c: GLOW("#fff3a8", 2.6) }, { g: "tor", s: [5.5, .9], p: [0, 30, 0], r: [0, 0, .5], c: "#ffc94d", n: 8 }] },
};
const EN_LOOK = {
  goblin: { sc: .82, legH: 15, h: 46, shW: 9,
    torso: [{ g: "sph", s: [10, 12, 10], p: [0, 8, 0], c: "#3a2f2f" }, { g: "box", s: [3, 7, 8], p: [8, 9, 0], c: GLOW("#ff8a3d", 2.2), o: false }, { g: "box", s: [12, 4, 14], p: [0, -1, 0], c: "#6b3a22" }],
    head: [{ g: "sph", s: [8, 7.5, 8], p: [1, 4, 0], c: "#4a3a36" }, { g: "cone", s: [2.6, 9], p: [-1, 13, 0], r: [0, 0, .35], c: "#e8d8c0", n: 5 }, { g: "box", s: [2, 2, 3], p: [7.6, 5, 2.4], c: GLOW("#ffb03a", 3), o: false }, { g: "box", s: [2, 2, 3], p: [7.6, 5, -2.4], c: GLOW("#ffb03a", 3), o: false }, { g: "box", s: [3, 2, 6], p: [8, 1, 0], c: "#e8d8c0", o: false }],
    arm: ARM("#3a2f2f", "#4a3a36", 12, 4), leg: LEG("#3a2f2f", "#241a18", 15, 5),
    wpn: [{ g: "cyl", s: [1.6, 6], p: [0, 0, 0], c: "#5a3a22" }, { g: "cyl", s: [3.8, 18, 2.2], p: [0, 11, 0], c: "#6b4a2b", n: 6 }, { g: "box", s: [4, 4, 4], p: [0, 18, 0], c: GLOW("#ff6a1f", 2), o: false }] },
  shroom: { sc: .95, legH: 12, h: 50, shW: 7, neck: 14,
    torso: [{ g: "cyl", s: [6, 16, 8], p: [0, 6, 0], c: "#efe4cf" }, { g: "box", s: [10, 3, 12], p: [0, 0, 0], c: "#5a7a3a" }],
    head: [{ g: "sph", s: [15, 8, 15], p: [0, 3, 0], c: "#d8462a", d: 1 }, { g: "sph", s: [2.4], p: [6, 8, 8], c: "#fff6e0", d: 0, o: false }, { g: "sph", s: [2], p: [-4, 9.5, -6], c: "#fff6e0", d: 0, o: false }, { g: "sph", s: [2.6], p: [-2, 10, 6], c: "#fff6e0", d: 0, o: false }, { g: "box", s: [2, 2, 2], p: [6.4, -2, 2.4], c: "#1a1010", o: false }, { g: "box", s: [2, 2, 2], p: [6.4, -2, -2.4], c: "#1a1010", o: false }],
    arm: ARM("#efe4cf", "#d8c8b0", 10, 3.6), leg: LEG("#efe4cf", "#8a6a4a", 12, 4.4),
    wpn: [{ g: "cyl", s: [1.1, 34], p: [0, 8, 0], c: "#6b4a2b" }, { g: "sph", s: [4.4], p: [0, 26, 0], c: GLOW("#9cf27a", 2.2), d: 1 }] },
  armor: { sc: 1.1, legH: 20, h: 58, shW: 11,
    torso: [{ g: "box", s: [14, 20, 20], p: [0, 10, 0], c: "#8a5a3a" }, { g: "box", s: [15, 5, 21], p: [0, 1, 0], c: "#5a3a26" }, { g: "box", s: [10, 4, 26], p: [0, 19, 0], c: "#a06a42" }, { g: "box", s: [3, 8, 8], p: [7.4, 12, 0], c: "#6a4a32" }],
    head: [{ g: "box", s: [12, 13, 12], p: [0, 6, 0], c: "#9a6a42" }, { g: "box", s: [2, 2, 9], p: [6.2, 7, 0], c: GLOW("#7fe3ff", 3), o: false }, { g: "cone", s: [3, 7], p: [0, 15, 0], c: "#6a4a32", n: 4 }],
    arm: ARM("#7a4a2e", "#5a3a26", 14, 6), leg: LEG("#6a4026", "#3a2618", 20, 7),
    wpn: [{ g: "cyl", s: [1.3, 62], p: [6, 0, 0], r: [0, 0, Math.PI / 2], c: "#5a3a22" }, { g: "cone", s: [3.2, 12], p: [41, 0, 0], r: [0, 0, -Math.PI / 2], c: "#b8c8d0", n: 4 }],
    off: [{ g: "box", s: [4, 30, 18], p: [6, 4, -4], c: "#7a4a2e" }, { g: "box", s: [4.4, 4, 19], p: [6, 10, -4], c: "#a06a42" }, { g: "box", s: [4.4, 4, 19], p: [6, -4, -4], c: "#a06a42" }] },
  witch: { sc: 1.15, legH: 0, h: 70, shW: 8, neck: 22,
    torso: [{ g: "cone", s: [16, 34], p: [0, 2, 0], c: "#8ad8e8", n: 6 }, { g: "box", s: [9, 14, 12], p: [0, 15, 0], c: "#bff0fa" }, { g: "oct", s: [3.4, 6, 3.4], p: [5, 14, 0], c: GLOW("#7fe3ff", 2.4), o: false }, { g: "oct", s: [5, 10, 5], p: [-6, -8, 9], c: "#d8f8ff" }, { g: "oct", s: [5, 9, 5], p: [-6, -8, -9], c: "#d8f8ff" }],
    head: [{ g: "sph", s: [6.4], p: [0, 4, 0], c: "#dfe8f4" }, { g: "box", s: [2, 1.5, 6], p: [5.8, 4.4, 0], c: "#1a2a4a", o: false }, { g: "oct", s: [2.4, 9, 2.4], p: [-1, 13, 0], c: GLOW("#bff4ff", 1.8) }, { g: "oct", s: [2, 7, 2], p: [-2, 11, 4.6], r: [.4, 0, 0], c: GLOW("#bff4ff", 1.8) }, { g: "oct", s: [2, 7, 2], p: [-2, 11, -4.6], r: [-.4, 0, 0], c: GLOW("#bff4ff", 1.8) }, { g: "box", s: [4, 16, 12], p: [-5, 0, 0], c: "#e8f4ff" }],
    arm: ARM("#8ad8e8", "#dfe8f4", 14, 4), leg: [{ g: "box", s: [1, 1, 1], p: [0, 0, 0], c: "#8ad8e8", o: false }],
    wpn: [{ g: "cyl", s: [1.1, 46], p: [0, 8, 0], c: "#5a7a9a" }, { g: "oct", s: [5, 9, 5], p: [0, 33, 0], c: GLOW("#7fe3ff", 2.6) }] },
};
// 네 발·날개·땅속 친구들
function hound() {
  const mat = dollMat(), root = new THREE.Group(), body = J(root, 0, 0, 0); body.scale.setScalar(.95);
  const hip = J(body, 0, 15, 0), torso = J(hip, 0, 0, 0);
  M(torso, gpart("hdt", [{ g: "box", s: [30, 13, 14], p: [0, 2, 0], c: "#6a625e" }, { g: "cone", s: [4, 8], p: [-2, 11, 0], r: [0, 0, -.3], c: "#3a3432", n: 4 }, { g: "cone", s: [4, 8], p: [6, 11, 0], r: [0, 0, -.3], c: "#3a3432", n: 4 }, { g: "cone", s: [3, 14], p: [-18, 5, 0], r: [0, 0, 1.9], c: "#4a4442", n: 4 }]), mat);
  const head = J(torso, 16, 6, 0); M(head, gpart("hdh", [{ g: "box", s: [12, 10, 11], p: [3, 0, 0], c: "#7a726e" }, { g: "box", s: [8, 6, 7], p: [10, -2, 0], c: "#5a524e" }, { g: "box", s: [2, 2, 3], p: [8, 2.4, 3.6], c: GLOW("#ff6a1f", 3), o: false }, { g: "box", s: [2, 2, 3], p: [8, 2.4, -3.6], c: GLOW("#ff6a1f", 3), o: false }, { g: "cone", s: [2.4, 6], p: [0, 7, 3], c: "#4a4442", n: 4 }, { g: "cone", s: [2.4, 6], p: [0, 7, -3], c: "#4a4442", n: 4 }]), mat);
  const lg = gpart("hdl", [{ g: "box", s: [4.5, 14, 4.5], p: [0, -7, 0], c: "#5a524e" }, { g: "box", s: [6, 3, 5], p: [1, -14, 0], c: "#2a2422" }]);
  const legs = [[11, 5], [11, -5], [-11, 5], [-11, -5]].map(([x, z]) => { const j = J(hip, x, -2, z); M(j, lg, mat); return j; });
  return { root, body, hip, torso, head, legs, mat, h: 28, kind: "dog" };
}
function bat() {
  const mat = dollMat(), root = new THREE.Group(), body = J(root, 0, 0, 0);
  const hip = J(body, 0, 0, 0), torso = J(hip, 0, 0, 0);
  M(torso, gpart("btt", [{ g: "sph", s: [7, 8, 7], p: [0, 0, 0], c: "#9adbe8" }, { g: "cone", s: [2.4, 6], p: [1, 8, 3], c: "#6ab8c8", n: 4 }, { g: "cone", s: [2.4, 6], p: [1, 8, -3], c: "#6ab8c8", n: 4 }, { g: "box", s: [2, 2, 2], p: [6, 2, 2.4], c: GLOW("#ffffff", 2.5), o: false }, { g: "box", s: [2, 2, 2], p: [6, 2, -2.4], c: GLOW("#ffffff", 2.5), o: false }, { g: "oct", s: [3, 5, 3], p: [0, -8, 0], c: "#d8f8ff" }]), mat);
  const wg = [{ g: "box", s: [14, 1.2, 20], p: [-2, 0, 10], c: "#5aa8c0" }, { g: "box", s: [2, 2, 20], p: [5, .5, 10], c: "#3a7890" }, { g: "cone", s: [3, 8], p: [-6, 0, 21], r: [Math.PI / 2, 0, 0], c: "#d8f8ff", n: 4 }];
  const wR = J(torso, 0, 2, 3), wL = J(torso, 0, 2, -3); M(wR, gpart("btw", wg), mat); const ml = M(wL, gpart("btw", wg), mat); ml.scale.z = -1;
  return { root, body, hip, torso, wR, wL, mat, h: 18, kind: "bat" };
}
function mole() {
  const mat = dollMat(), root = new THREE.Group(), body = J(root, 0, 0, 0);
  const hip = J(body, 0, 0, 0), torso = J(hip, 0, 0, 0);
  M(torso, gpart("mlt", [{ g: "sph", s: [14, 13, 13], p: [0, 13, 0], c: "#e8f0f8" }, { g: "sph", s: [7, 6, 7], p: [11, 15, 0], c: "#d8e4f0" }, { g: "sph", s: [2.6], p: [17, 15, 0], c: "#ff8aa0", d: 0 }, { g: "box", s: [2, 3, 2], p: [14, 19, 3], c: "#1a1a2a", o: false }, { g: "box", s: [2, 3, 2], p: [14, 19, -3], c: "#1a1a2a", o: false }, { g: "box", s: [8, 3, 22], p: [0, 25, 0], c: "#7fe3ff" }]), mat);
  const cl = [{ g: "box", s: [6, 9, 5], p: [0, -4, 0], c: "#d8e4f0" }, { g: "cone", s: [1.6, 6], p: [4, -9, 1.6], r: [0, 0, -2.4], c: "#c0d8f0", n: 4 }, { g: "cone", s: [1.6, 6], p: [4, -9, -1.6], r: [0, 0, -2.4], c: "#c0d8f0", n: 4 }];
  const armR = J(torso, 6, 12, 10), armL = J(torso, 6, 12, -10); M(armR, gpart("mlc", cl), mat); M(armL, gpart("mlc", cl), mat);
  return { root, body, hip, torso, armR, armL, mat, h: 30, kind: "mole" };
}
function kilnBoss() {
  const mat = dollMat(), root = new THREE.Group(), body = J(root, 0, 0, 0); body.scale.setScalar(1.9);
  const hip = J(body, 0, 18, 0), torso = J(hip, 0, 0, 0);
  M(torso, gpart("kbt", [{ g: "sph", s: [17, 19, 17], p: [0, 13, 0], c: "#2e2626", d: 1 }, { g: "sph", s: [10, 11, 3], p: [11, 10, 0], r: [0, Math.PI / 2, 0], c: GLOW("#ff6a1f", 2.2), d: 1, o: false }, { g: "box", s: [26, 6, 30], p: [0, 0, 0], c: "#5a3a22" }, { g: "box", s: [8, 6, 6], p: [0, 0, 16], c: "#e0b040" },
    { g: "box", s: [2, 12, 2], p: [4, 16, 16.5], r: [0, 0, .5], c: GLOW("#ff7a2a", 2.4), o: false }, { g: "box", s: [2, 9, 2], p: [-5, 11, 16.8], r: [0, 0, -.6], c: GLOW("#ffb03a", 2.4), o: false }, { g: "box", s: [2, 10, 2], p: [2, 20, -16.5], r: [0, 0, -.4], c: GLOW("#ff7a2a", 2.4), o: false }, { g: "box", s: [9, 2, 2], p: [-2, 6, 17], c: GLOW("#ff5a1a", 2.2), o: false }], 1.0), mat);
  // 등의 풀무 주머니(약점) — 따로 메시라서 빛나게 할 수 있음
  const bel = J(torso, -16, 14, 0); const belM = M(bel, gpart("kbb", [{ g: "sph", s: [9, 11, 12], p: [-2, 0, 0], c: "#8a5a32", d: 1 }, { g: "cone", s: [3, 10], p: [-12, -6, 0], r: [0, 0, 2.2], c: "#5a3a22", n: 5 }, { g: "box", s: [3, 14, 16], p: [3, 0, 0], c: "#5a3a22" }], 1.0), mat);
  const head = J(torso, 4, 28, 0); M(head, gpart("kbh", [{ g: "sph", s: [10, 9, 10], p: [2, 3, 0], c: "#3a302e" }, { g: "cone", s: [3.4, 14], p: [-1, 15, 4], r: [.3, 0, .2], c: "#e8d8c0", n: 5 }, { g: "cone", s: [3.4, 14], p: [-1, 15, -4], r: [-.3, 0, .2], c: "#e8d8c0", n: 5 }, { g: "box", s: [2, 3, 3], p: [11, 5, 3.4], c: GLOW("#ffd23f", 3), o: false }, { g: "box", s: [2, 3, 3], p: [11, 5, -3.4], c: GLOW("#ffd23f", 3), o: false }, { g: "box", s: [4, 3, 10], p: [11, -1, 0], c: "#e8d8c0", o: false }], 1.0), mat);
  const arm = ARM("#2e2626", "#3a302e", 17, 7.5);
  const armR = J(torso, 0, 22, 17), armL = J(torso, 0, 22, -17); M(armR, gpart("kba", arm, 1), mat); M(armL, gpart("kba", arm, 1), mat);
  const wpn = J(armR, 0, -17, 0); M(wpn, gpart("kbw", [{ g: "cyl", s: [2.4, 10], p: [0, 0, 0], c: "#5a3a22" }, { g: "cyl", s: [6.5, 34, 4], p: [0, 21, 0], c: "#4a3020", n: 7 }, { g: "box", s: [5, 5, 5], p: [0, 32, 4], c: GLOW("#ff6a1f", 2), o: false }, { g: "box", s: [5, 5, 5], p: [3, 24, -4], c: GLOW("#ff6a1f", 2), o: false }], 1), mat);
  const lg = LEG("#2e2626", "#1a1414", 18, 9);
  const legR = J(hip, 0, 0, 8), legL = J(hip, 0, 0, -8); M(legR, gpart("kbl", lg, 1), mat); M(legL, gpart("kbl", lg, 1), mat);
  return { root, body, hip, torso, head, armR, armL, wpn, legR, legL, bel, belM, mat, h: 116, kind: "hum", big: 1 };
}
function hawkModel() {
  const mat = dollMat(), root = new THREE.Group(), body = J(root, 0, 0, 0);
  M(body, gpart("hkb", [{ g: "sph", s: [6, 5, 5], p: [0, 0, 0], c: "#8a5a32" }, { g: "sph", s: [4], p: [6, 2, 0], c: "#e8e0d0", d: 0 }, { g: "cone", s: [1.6, 4], p: [10, 1.4, 0], r: [0, 0, -1.9], c: "#ffd23f", n: 4 }, { g: "box", s: [8, 1.4, 7], p: [-9, 0, 0], c: "#6b4a2b" }]), mat);
  const w = [{ g: "box", s: [8, 1.2, 18], p: [0, 0, 9], c: "#9a6a42" }, { g: "box", s: [5, 1.4, 6], p: [-3, 0, 19], c: "#e8fff3" }];
  const wR = J(body, 0, 1, 2), wL = J(body, 0, 1, -2); M(wR, gpart("hkw", w), mat); const l = M(wL, gpart("hkw", w), mat); l.scale.z = -1;
  return { root, body, wR, wL, mat };
}

// ───────── 인형 풀 (종류별로 다시 씀) ─────────
const pools = {}, live = new Map();
function makeDoll(type) {
  let d;
  if (HERO_LOOK[type]) d = humanoid("H" + type, HERO_LOOK[type]);
  else if (type === "hound") d = hound(); else if (type === "bat") d = bat(); else if (type === "mole") d = mole(); else if (type === "kiln") d = kilnBoss();
  else if (type === "witch" || type === "wfake") d = humanoid("Ewitch", EN_LOOK.witch);
  else d = humanoid("E" + type, EN_LOOK[type] || EN_LOOK.goblin);
  d.type = type; scene.add(d.root); return d;
}
function getDoll(type) { const p = pools[type] || (pools[type] = []); const d = p.pop() || makeDoll(type); d.root.visible = true; d.t0 = now; return d; }
function freeDoll(d) { d.root.visible = false; (pools[d.type] || (pools[d.type] = [])).push(d); }

// ───────── 인형 움직임 (코드 키프레임) ─────────
const lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), sat = k => k < 0 ? 0 : k > 1 ? 1 : k;
function faceRot(f) { return f > 0 ? -.42 : Math.PI + .42; }
function pose(d, st, t, a) {
  // a = { face, combo, hero, wind, dur, y, moving, run, flash, boss... }
  const D = d, T = now;
  if (D.kind === "dog") return poseDog(D, st, t, a);
  if (D.kind === "bat") return poseBat(D, st, t, a);
  if (D.kind === "mole") return poseMole(D, st, t, a);
  const sw = Math.sin(T * (a.run ? 15 : 10)), mv = a.moving ? 1 : 0;
  let hipY = 0, tz = 0, tx = 0, aR = 0, aL = 0, lR = 0, lL = 0, hd = 0, bodyRz = 0, bodyRx = 0, bodyY = 0, wz = 0;
  aR = sw * .7 * mv; aL = -sw * .7 * mv; lR = -sw * .8 * mv; lL = sw * .8 * mv; hipY = Math.abs(sw) * 1.2 * mv + Math.sin(T * 2.4) * .4; tz = a.run ? -.18 : -.05 * mv;
  if (st === "atk") {
    const c = a.combo | 0, k = sat(t / (a.dur || .3)), h = .45, up = sat(k / h), dn = sat((k - h) / (1 - h));
    if (a.hero === "iron") { const last = c === 2; const raise = last ? 3.0 : c ? -.6 : 2.2, hit = last ? .5 : c ? 1.9 : .2; aR = k < h ? lerp(0, raise, ease(up)) : lerp(raise, hit, sat(dn * 4)); tz = k < h ? -.15 : .25 * (1 - dn); tx = c === 1 ? (k < h ? .5 : -.4) : 0; bodyY = last ? Math.sin(k * Math.PI) * 6 : 0; aL = .6; }
    else if (a.hero === "gale") { const s = c % 2 ? -1 : 1; aR = k < h ? lerp(0, 2.2 * s > 0 ? 2.2 : -.8, up) : lerp(s > 0 ? 2.2 : -.8, s > 0 ? .1 : 1.8, sat(dn * 5)); aL = c === 3 ? aR : -aR * .4; tz = .2; tx = (k < h ? .3 : -.3) * s; if (c === 3) bodyY = Math.sin(k * Math.PI) * 5; }
    else if (a.hero === "star") { aR = k < h ? lerp(0, 2.6, up) : lerp(2.6, c ? 1.2 : .6, sat(dn * 4)); aL = c ? 1.4 : .3; tz = .15; }
    else { aR = k < h ? lerp(0, 2.6, up) : lerp(2.6, .4, sat(dn * 5)); tz = .2; }
    lR = .35; lL = -.3; hipY = -1;
  } else if (st === "wind") { const k = sat(t / (a.wind || .4)); aR = lerp(0, a.type === "armor" ? -.9 : 2.8, ease(k)); tz = -.25 * k; lR = .3; lL = -.3; hd = -.2 * k;
    if (a.type === "armor") { wz = 0; tx = 0; } }
  else if (st === "rec" || st === "slamR") { aR = a.type === "armor" ? 1.4 : .5; tz = .3; lR = .4; lL = -.4; }
  else if (st === "jump") { lR = .9; lL = -.4; aR = a.jatk ? 1.6 : -.6; aL = .8; tz = a.jatk ? .3 : 0; if (a.jatk) { lR = -1.2; lL = .9; } }
  else if (st === "dash") { tz = .4; aR = 1.6; aL = -.8; lR = -1; lL = 1; }
  else if (st === "cast") { aR = 2.8; aL = 2.8; tz = -.2; hd = -.3; hipY = 1.5; }
  else if (st === "hurt") { tz = -.4; aR = -.6; aL = -.6; hd = .3; }
  else if (st === "block") { aL = 1.5; aR = .3; tz = .15; lR = .5; lL = -.5; hipY = -2; }
  else if (st === "roll") { bodyRz = -t / .38 * Math.PI * 2 * (a.face || 1); hipY = -6; lR = 1.6; lL = 1.6; aR = 1.4; aL = 1.4; }
  else if (st === "down" || st === "dead" || st === "air" || st === "getup" || st === "sit") {
    const k = st === "getup" ? 1 - sat(t / .4) : st === "sit" ? .5 : 1;
    bodyRz = (a.big ? .55 : 1.45) * k; bodyY = -2 * k; aR = 2.2 * k; aL = 2.4 * k; lR = .4 * k; lL = -.2 * k;
    if (st === "air") bodyRz = .9 + Math.sin(t * 9) * .2;
    if (st === "sit") { bodyRz = .12; lR = 1.5; lL = 1.5; hipY = -12; aR = .2; aL = .2; tz = .35; hd = .4; }
  } else if (st === "intro" || st === "roar" || st === "summon" || st === "pump" || st === "split") { aR = 2.6 + Math.sin(T * 20) * .2; aL = 2.6 - Math.sin(T * 20) * .2; tz = -.35; hd = -.5; hipY = 1; }
  else if (st === "slamW") { const k = sat(t / .85); aR = lerp(.2, 3.2, ease(k)); aL = lerp(.2, 3.0, ease(k)); tz = -.3 * k; hipY = 2 * k; }
  else if (st === "throwW") { const k = sat(t / .75); aR = lerp(0, -2.2, k); tz = -.2; }
  else if (st === "throwF") { aR = 1.2; tz = .2; }
  else if (st === "breathe") { tz = .3 + Math.sin(T * 6) * .05; aR = .3; aL = .3; hipY = -2 + Math.sin(T * 6); hd = .3; }
  else if (st === "stagger") { tz = -.35 + Math.sin(T * 25) * .08; aR = -.8; aL = -.8; hd = .4; }
  else if (st === "beamW" || st === "iceW" || st === "floorW") { aR = 2.2; aL = 1.0 + Math.sin(T * 8) * .3; tz = -.15; }
  else if (st === "beamF") { aR = 1.7; aL = .4; tz = .1; }
  else if (st === "float" || st === "vanish") { aR = .5 + Math.sin(T * 2) * .1; aL = .3; }
  const sm = 1 - Math.pow(.0005, a.dt || .016);
  D.hip.position.y = lerp(D.hip.position.y, (D.o ? D.o.legH || 20 : 18) + hipY, sm);
  D.torso.rotation.z = lerp(D.torso.rotation.z, tz, sm); D.torso.rotation.y = lerp(D.torso.rotation.y, tx, sm);
  D.armR.rotation.z = lerp(D.armR.rotation.z, aR, Math.min(1, sm * 1.6)); D.armL.rotation.z = lerp(D.armL.rotation.z, aL, sm);
  if (D.legR) { D.legR.rotation.z = lerp(D.legR.rotation.z, lR, sm); D.legL.rotation.z = lerp(D.legL.rotation.z, lL, sm); }
  if (D.head) D.head.rotation.z = lerp(D.head.rotation.z, hd, sm);
  D.body.rotation.z = lerp(D.body.rotation.z, bodyRz, st === "roll" ? 1 : sm); D.body.position.y = lerp(D.body.position.y, bodyY, sm);
  if (D.bel) { const glow = a.weak ? 1 : 0; D.bel.scale.setScalar(1 + Math.sin(T * (st === "pump" ? 30 : 4)) * (st === "pump" ? .15 : .04) + glow * .08); }
}
function poseDog(D, st, t, a) {
  const T = now, mv = a.moving ? 1 : 0, sw = Math.sin(T * 16);
  let tz = 0, hy = 15, hd = 0;
  D.legs.forEach((l, i) => { l.rotation.z = (i % 2 ? sw : -sw) * (i < 2 ? .8 : -.8) * mv; });
  if (st === "wind") { tz = .25; hy = 11; hd = -.3; D.legs.forEach(l => l.rotation.z = .5); }
  if (st === "dash") { tz = -.05; D.legs.forEach((l, i) => l.rotation.z = (i < 2 ? -1 : 1) * 1.1); }
  if (st === "down" || st === "air" || st === "dead") { D.body.rotation.z = 1.5; hy = 8; } else D.body.rotation.z *= .8;
  if (st === "hurt") tz = -.3;
  D.hip.position.y = hy + Math.abs(sw) * 1.5 * mv; D.torso.rotation.z = tz; D.head.rotation.z = hd + Math.sin(T * 3) * .05;
}
function poseBat(D, st, t, a) {
  const T = now, fl = Math.sin(T * (st === "dive" ? 10 : 22));
  D.wR.rotation.x = -fl * .9; D.wL.rotation.x = fl * .9;
  D.torso.rotation.z = st === "dive" ? -.8 : st === "wind" ? .5 : Math.sin(T * 3) * .1;
  if (st === "down" || st === "dead") { D.body.rotation.z = 2.6; D.wR.rotation.x = .3; D.wL.rotation.x = -.3; } else D.body.rotation.z *= .8;
}
function poseMole(D, st, t, a) {
  const T = now;
  let y = 0, s = 1;
  if (st === "under") { y = -40; s = .6; } else if (st === "rumble") { y = -30 + Math.sin(T * 50) * 2; } else if (st === "pop") { const k = sat(t / .18); y = lerp(-30, 0, ease(k)) + (t < .3 ? Math.sin(t / .3 * Math.PI) * 10 : 0); }
  else if (st === "dig") { y = lerp(0, -40, sat(t / .5)); }
  D.body.position.y = y; D.body.scale.setScalar(s);
  D.armR.rotation.z = st === "pop" ? 2.4 : Math.sin(T * 8) * .4; D.armL.rotation.z = st === "pop" ? 2.4 : -Math.sin(T * 8) * .4;
  D.torso.rotation.z = st === "pop" && t > .5 ? Math.sin(T * 6) * .2 : 0;   // 나온 뒤 어지러움
  if (st === "down" || st === "dead") { D.body.rotation.z = 1.4; } else D.body.rotation.z *= .8;
}

// ───────── 텍스처 (코드로 그림) ─────────
function canvasTex(w, h, draw, rep) { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); draw(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.anisotropy = 4; return t; }
const glowTex = () => canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(.35, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const shadowTex = () => canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 4, 32, 32, 31); g.addColorStop(0, "rgba(0,0,0,.62)"); g.addColorStop(.6, "rgba(0,0,0,.35)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
function seeded(s) { let a = s >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
function groundTex(kind) {
  return canvasTex(512, 256, (x, w, h) => {
    const r = seeded(kind === "forest" ? 7 : 11);
    if (kind === "forest") {
      x.fillStyle = "#3d6a3e"; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { x.fillStyle = ["#355f37", "#47784a", "#2f5534", "#52834f"][i % 4]; const px = r() * w, py = r() * h; x.fillRect(px, py, 2 + r() * 5, 2 + r() * 3); }
      // 흙길(가운데 띠)
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(120,84,52,0)"); g.addColorStop(.22, "rgba(120,84,52,.85)"); g.addColorStop(.78, "rgba(120,84,52,.85)"); g.addColorStop(1, "rgba(120,84,52,0)"); x.fillStyle = g; x.fillRect(0, h * .12, w, h * .76);
      for (let i = 0; i < 260; i++) { x.fillStyle = ["#8a6040", "#6e4a30", "#9a7050"][i % 3]; x.beginPath(); x.ellipse(r() * w, h * .2 + r() * h * .6, 2 + r() * 6, 1.5 + r() * 3, 0, 0, 7); x.fill(); }
      for (let i = 0; i < 40; i++) { x.fillStyle = "rgba(255,138,61,.5)"; x.fillRect(r() * w, h * .25 + r() * h * .5, 2, 2); }
      for (let i = 0; i < 26; i++) { x.fillStyle = "#7a7468"; x.beginPath(); x.ellipse(r() * w, h * .2 + r() * h * .6, 4 + r() * 7, 3 + r() * 4, 0, 0, 7); x.fill(); x.fillStyle = "#9a9488"; x.beginPath(); x.ellipse(0, 0, 0, 0, 0, 0, 7); x.fill(); }
    } else {
      x.fillStyle = "#2a3440"; x.fillRect(0, 0, w, h);
      for (let yy = 0; yy < h; yy += 32) for (let xx = (yy / 32 % 2) * 32; xx < w; xx += 64) { x.fillStyle = ["#324050", "#2c3846", "#36475a"][(xx * 7 + yy) % 3]; x.fillRect(xx + 2, yy + 2, 60, 28); }
      for (let i = 0; i < 300; i++) { x.fillStyle = "rgba(160,220,255," + (r() * .12).toFixed(2) + ")"; x.fillRect(r() * w, r() * h, 3 + r() * 8, 1 + r() * 2); }
      for (let i = 0; i < 30; i++) { x.fillStyle = "rgba(138,92,255,.55)"; x.beginPath(); const px = r() * w, py = r() * h; x.moveTo(px, py - 4); x.lineTo(px + 3, py); x.lineTo(px, py + 4); x.lineTo(px - 3, py); x.fill(); }
    }
  }, true);
}
function skyTex(cols) { return canvasTex(4, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, cols[0]); g.addColorStop(.55, cols[1]); g.addColorStop(1, cols[2]); x.fillStyle = g; x.fillRect(0, 0, w, h); }); }
function ridgeTex(kind) {
  return canvasTex(1024, 256, (x, w, h) => {
    const r = seeded(kind === "forest" ? 3 : 5);
    if (kind === "forest") {
      for (const [col, base, amp, step] of [["#5a2e48", 120, 70, 90], ["#3a2238", 160, 50, 46]]) { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); let y = base; for (let px = 0; px <= w; px += step / 6) { y = base - amp * (.5 + .5 * Math.sin(px / step * 1.3 + r() * .4)) - r() * 14; x.lineTo(px, y); } x.lineTo(w, h); x.fill(); }
      for (let i = 0; i < 50; i++) { const px = r() * w, py = 150 + r() * 80; x.fillStyle = "#24182a"; x.beginPath(); x.moveTo(px, py - 26 - r() * 30); x.lineTo(px + 10, py); x.lineTo(px - 10, py); x.fill(); }
    } else {
      x.fillStyle = "#0f2a36"; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { const px = r() * w, py = r() * h, s = 10 + r() * 40; x.fillStyle = ["#143642", "#0c222c", "#1a4250"][i % 3]; x.beginPath(); x.moveTo(px, py - s); x.lineTo(px + s * .8, py); x.lineTo(px, py + s); x.lineTo(px - s * .8, py); x.fill(); }
      for (let i = 0; i < 40; i++) { const px = r() * w, py = r() * h; x.fillStyle = i % 2 ? "rgba(127,227,255,.6)" : "rgba(138,92,255,.6)"; x.beginPath(); x.moveTo(px, py - 8); x.lineTo(px + 3, py); x.lineTo(px, py + 8); x.lineTo(px - 3, py); x.fill(); }
    }
  }, true);
}

// ───────── GPU 입자 풀: Points 1개, 1024칸 ─────────
const PN = 1024; let PCAP = 600, pts, pAttr = {}, pHead = 0, pExp = new Float32Array(PN), pDirty = [PN, -1];
function initParticles() {
  const g = new THREE.BufferGeometry();
  const mk = (name, n) => { const a = new THREE.BufferAttribute(new Float32Array(PN * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); pAttr[name] = a; };
  mk("position", 3); mk("aVel", 3); mk("aTime", 3); mk("aCol", 4); mk("aSize", 3);
  pExp.fill(-1);
  const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uScale: { value: 300 } }, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    vertexShader: `uniform float uT; uniform float uScale; attribute vec3 aVel; attribute vec3 aTime; attribute vec4 aCol; attribute vec3 aSize; varying vec4 vC; varying float vK;
      void main(){ float age = uT - aTime.x; float k = age / aTime.y; vK = k; vec3 p = position + aVel * age + vec3(0.0, -0.5 * aSize.z * age * age, 0.0);
        p.y = max(p.y, 0.5); float drag = aTime.z; p.xz -= aVel.xz * age * age * drag;
        vC = aCol; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float s = mix(aSize.x, aSize.y, k); gl_PointSize = (k < 0.0 || k > 1.0) ? 0.0 : s * uScale / -mv.z; }`,
    fragmentShader: `varying vec4 vC; varying float vK; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float a = (1.0 - r * r) * (1.0 - vK * vK);
        vec3 c = vC.rgb * a; gl_FragColor = vec4(c, a * (1.0 - vC.a)); }` });
  pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
}
// 입자 하나. add = 1 이면 빛(더하기), 0 이면 연기·흙(덮기)
function spawnP(x, y, z, vx, vy, vz, life, c, s0, s1, grav, add, drag) {
  if (!pts) return;
  const T = performance.now() / 1000;   // 입자는 판 시간과 따로 흐르는 시계(판을 다시 시작해도 옛 입자가 되살아나지 않음)
  let alive = 0; if ((pHead & 31) === 0) { for (let i = 0; i < PN; i++) if (pExp[i] > T) alive++; G3D.pAlive = alive; if (alive >= PCAP) return; } else if (G3D.pAlive >= PCAP) return;
  const i = pHead; pHead = (pHead + 1) % PN; if (pExp[i] > T) return;   // 아직 살아 있는 칸은 덮지 않음
  pExp[i] = T + life; G3D.pAlive++;
  pAttr.position.array.set([x, y, -z], i * 3); pAttr.aVel.array.set([vx, vy, -vz], i * 3); pAttr.aTime.array.set([T, life, drag || 0], i * 3);
  const cc = typeof c === "string" ? colOf(c) : c; pAttr.aCol.array.set([cc.r, cc.g, cc.b, add == null ? 1 : add], i * 4); pAttr.aSize.array.set([s0, s1, grav || 0], i * 3);
  if (i < pDirty[0]) pDirty[0] = i; if (i > pDirty[1]) pDirty[1] = i;
}
const colMemo = new Map(); function colOf(h) { let c = colMemo.get(h); if (!c) { c = new THREE.Color(h); colMemo.set(h, c); } return c; }
function flushParticles() {
  if (!pts || pDirty[1] < 0) return;
  const a = pDirty[0], b = pDirty[1];
  for (const k in pAttr) { const at = pAttr[k], n = at.itemSize; at.updateRange.offset = a * n; at.updateRange.count = (b - a + 1) * n; at.needsUpdate = true; }
  pDirty[0] = PN; pDirty[1] = -1;
}
function burst(x, y, z, n, o) {
  const c1 = o.c1, c2 = o.c2 || o.c1, sp = o.sp || 120, up = o.up ?? 80;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = sp * (.3 + Math.random() * .7), e = Math.random() * (o.flat ? .25 : 1);
    spawnP(x + (Math.random() - .5) * (o.jit || 6), y + (Math.random() - .5) * (o.jit || 6), z + (Math.random() - .5) * (o.jit || 6), Math.cos(a) * s, up * (.3 + Math.random()) + e * 40, Math.sin(a) * s * (o.zs ?? .6),
      (o.life || .5) * (.6 + Math.random() * .6), Math.random() < .5 ? c1 : c2, o.s0 || 6, o.s1 ?? 1, o.g ?? 300, o.add ?? 1, o.drag ?? .6);
  }
}

// ───────── 장면 만들기 ─────────
let env = null, envKind = "";
const decor = [];   // 스테이지 판 메시들(바꿀 때 지움)
function clearEnv() {
  for (const m of decor) { scene.remove(m); if (m.geometry && !m.userData.keepGeo) m.geometry.dispose(); const mt = m.material; if (mt && !m.userData.keepGeo && mt.map && mt.map !== G3D.glowT && mt.map.userData.own) mt.map.dispose(); }   // 재질은 지우지 않는다: 셰이더 프로그램이 살아 있어야 구역이 바뀔 때 다시 컴파일(멈칫)하지 않음
  decor.length = 0;
  for (const l of PL) { l.userData = { t0: -9, life: .1, I: 0 }; l.intensity = 0; }
}
function add(m) { decor.push(m); scene.add(m); return m; }
function stdM(c, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: .9, metalness: 0, flatShading: true }, o || {})); }
let bgTex = {}, groundT = {}, ridgeT = {};
function buildEnv(kind, len) {
  clearEnv(); envKind = kind; const P = PAL[kind === "menu" ? "menu" : kind];
  scene.background = bgTex[kind] || (bgTex[kind] = skyTex(P.sky));
  scene.fog = new THREE.Fog(P.fog, P.fogN, P.fogF);
  hemi.color.set(P.hemiS); hemi.groundColor.set(P.hemiG); hemi.intensity = P.hemiI; sun.color.set(P.sun); sun.intensity = P.sunI; rimU.value.set(P.rim);
  const gk = kind === "mine" ? "mine" : "forest";
  const gt = groundT[gk] || (groundT[gk] = groundTex(gk));
  const L = (len || 2600) + 1600, x0 = -800;
  const gtt = gt.clone(); gtt.userData.own = 1; gtt.needsUpdate = true; gtt.repeat.set(L / 256, 1); gtt.wrapS = gtt.wrapT = THREE.RepeatWrapping;
  const ground = add(new THREE.Mesh(new THREE.PlaneGeometry(L, 240), new THREE.MeshStandardMaterial({ map: gtt, roughness: 1, color: kind === "mine" ? "#b8c8d8" : "#ffffff" })));
  ground.rotation.x = -Math.PI / 2; ground.position.set(x0 + L / 2, 0, -60);
  // 앞 가장자리 흙 단면 + 뒤 바닥
  const lip = add(new THREE.Mesh(new THREE.PlaneGeometry(L, 600), stdM(P.ground, { flatShading: false })));   // 앞쪽 바닥(놀이 띠 밖): 화면 아래를 어둡게 받친다
  lip.rotation.x = -Math.PI / 2; lip.position.set(x0 + L / 2, -.6, 360);
  const back = add(new THREE.Mesh(new THREE.PlaneGeometry(L, 700), stdM(kind === "mine" ? "#1c2834" : "#2f4a30", { flatShading: false })));
  back.rotation.x = -Math.PI / 2; back.position.set(x0 + L / 2, -.4, -520);
  // 먼 능선(시차 스크롤)
  const rt = ridgeT[gk] || (ridgeT[gk] = ridgeTex(gk));
  const rtt = rt.clone(); rtt.userData.own = 1; rtt.needsUpdate = true; rtt.repeat.set(3, 1); rtt.wrapS = THREE.RepeatWrapping;
  const ridge = add(new THREE.Mesh(new THREE.PlaneGeometry(4200, kind === "mine" ? 900 : 620), new THREE.MeshBasicMaterial({ map: rtt, transparent: kind !== "mine", fog: false, depthWrite: false })));
  ridge.position.set(0, kind === "mine" ? 200 : 160, -1300); ridge.userData.par = .55; ridge.renderOrder = -2;
  const r = seeded(kind.length * 97 + (len | 0));
  if (kind === "forest" || kind === "menu") {
    // 나무: 줄기·잎 InstancedMesh (그리기 2~3번)
    const N = kind === "menu" ? 26 : Math.round(L / 34), trunk = new THREE.CylinderGeometry(4, 6, 60, 6), leaf = new THREE.ConeGeometry(30, 70, 7), leaf2 = new THREE.ConeGeometry(22, 52, 7);
    const ti = add(new THREE.InstancedMesh(trunk, stdM("#4a3020"), N)), li = add(new THREE.InstancedMesh(leaf, stdM("#2f6a3a"), N)), l2 = add(new THREE.InstancedMesh(leaf2, stdM("#3f8248"), N));
    const leafC = ["#2f6a3a", "#2a5a34", "#3a7a40", "#7a4a2a", "#3a6a36"];
    for (let i = 0; i < N; i++) {
      let x, z;
      if (kind === "menu") { const a = i / N * Math.PI * 2 + r() * .2, d = 170 + r() * 160; x = Math.cos(a) * d; z = Math.sin(a) * d * .7 - 140; if (z > -20 && Math.abs(x) < 380) z -= 220; }
      else { x = x0 + (i + r() * .7) * (L / N); z = -150 - r() * 260; }
      const s = .8 + r() * .7, burnt = kind !== "menu" && r() < .2;
      M4.compose(V3.set(x, 30 * s, z), Q.setFromEuler(E0.set(0, r() * 6, (r() - .5) * .08)), V3b.set(s, s, s)); ti.setMatrixAt(i, M4);
      M4.compose(V3.set(x, (60 + 26) * s, z), Q.setFromEuler(E0.set(0, r() * 6, 0)), V3b.set(s, s, s)); li.setMatrixAt(i, M4);
      M4.compose(V3.set(x, (60 + 62) * s, z), Q.setFromEuler(E0.set(0, r() * 6, 0)), V3b.set(s, s, s)); l2.setMatrixAt(i, M4);
      li.setColorAt(i, colOf(burnt ? "#5a3426" : leafC[i % leafC.length])); l2.setColorAt(i, colOf(burnt ? "#8a3a1a" : "#4a8a50"));
    }
    // 바위·풀포기
    const NR = kind === "menu" ? 14 : Math.round(L / 60), rk = add(new THREE.InstancedMesh(new THREE.DodecahedronGeometry(10, 0), stdM("#6a6458"), NR));
    for (let i = 0; i < NR; i++) { const front = kind !== "menu" && r() < .45, x = kind === "menu" ? (r() - .5) * 700 : x0 + r() * L, z = kind === "menu" ? -110 - r() * 160 : (front ? 40 + r() * 60 : -130 - r() * 30); const s = (front ? 1.2 : .6) + r() * 1.4; M4.compose(V3.set(x, 3 * s, z), Q.setFromEuler(E0.set(r() * 3, r() * 3, r() * 3)), V3b.set(s * 1.3, s * .7, s)); rk.setMatrixAt(i, M4); }
    // 떠다니는 잿불 빛(배경 점)
    const NE = kind === "menu" ? 40 : 140, eg = new THREE.BufferGeometry(), ep = new Float32Array(NE * 3);
    for (let i = 0; i < NE; i++) { ep[i * 3] = kind === "menu" ? (r() - .5) * 800 : x0 + r() * L; ep[i * 3 + 1] = 20 + r() * 160; ep[i * 3 + 2] = -140 - r() * 300; }
    eg.setAttribute("position", new THREE.BufferAttribute(ep, 3));
    const em = add(new THREE.Points(eg, new THREE.PointsMaterial({ color: "#ff9a40", size: 5, map: G3D.glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    em.userData.drift = 1;
  }
  if (kind === "mine") {
    // 갱도 벽: 큰 바위 + 수정(빛나는 도형) + 나무 버팀목
    const NR = Math.round(L / 26), rk = add(new THREE.InstancedMesh(new THREE.DodecahedronGeometry(30, 0), stdM("#ffffff"), NR));
    for (let i = 0; i < NR; i++) { const x = x0 + (i + r()) * (L / NR), z = -150 - r() * 80; const s = .8 + r() * 1.4; M4.compose(V3.set(x, 10 + r() * 60, z), Q.setFromEuler(E0.set(r() * 3, r() * 3, r() * 3)), V3b.set(s * 1.4, s * 1.6, s)); rk.setMatrixAt(i, M4); rk.setColorAt(i, colOf(["#3a5468", "#46627a", "#304656"][i % 3])); }
    const NC = Math.round(L / 34), cr = add(new THREE.InstancedMesh(new THREE.OctahedronGeometry(7, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), NC));
    for (let i = 0; i < NC; i++) { const x = x0 + r() * L, z = -126 - r() * 40, s = .6 + r() * 1.6; M4.compose(V3.set(x, 4 + r() * 40, z), Q.setFromEuler(E0.set((r() - .5) * .8, r() * 3, (r() - .5) * .8)), V3b.set(s, s * 2.2, s)); cr.setMatrixAt(i, M4); cr.setColorAt(i, colOf(r() < .5 ? "#5fd0f0" : "#9a70ff")); }
    const NB = Math.round(L / 300), bm = stdM("#6b4a2b"), post = add(new THREE.InstancedMesh(new THREE.BoxGeometry(10, 170, 10), bm, NB)), beam = add(new THREE.InstancedMesh(new THREE.BoxGeometry(12, 12, 70), bm, NB));
    for (let i = 0; i < NB; i++) { const x = x0 + i * 300 + 100; M4.compose(V3.set(x, 85, -140), Q.identity(), V3b.set(1, 1, 1)); post.setMatrixAt(i, M4); M4.compose(V3.set(x, 165, -110), Q.identity(), V3b.set(1, 1, 1)); beam.setMatrixAt(i, M4); }
    // 매달린 등불(빛 점)
    const NL = NB, lg = new THREE.BufferGeometry(), lp = new Float32Array(NL * 3); for (let i = 0; i < NL; i++) { lp[i * 3] = x0 + i * 300 + 100; lp[i * 3 + 1] = 128; lp[i * 3 + 2] = -130; }
    lg.setAttribute("position", new THREE.BufferAttribute(lp, 3)); add(new THREE.Points(lg, new THREE.PointsMaterial({ color: "#ffb050", size: 16, map: G3D.glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    // 떠다니는 눈가루
    const NE = 160, eg = new THREE.BufferGeometry(), ep = new Float32Array(NE * 3);
    for (let i = 0; i < NE; i++) { ep[i * 3] = x0 + r() * L; ep[i * 3 + 1] = r() * 180; ep[i * 3 + 2] = -r() * 220 + 40; }
    eg.setAttribute("position", new THREE.BufferAttribute(ep, 3));
    const em = add(new THREE.Points(eg, new THREE.PointsMaterial({ color: "#dff8ff", size: 3.4, map: G3D.glowT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))); em.userData.drift = 2;
  }
  if (kind === "menu") {
    // 모닥불: 통나무 + 돌 고리 + 불 빛(국소 광원 1)
    const fire = add(new THREE.Mesh(gpart("campfire", [{ g: "cyl", s: [3, 40], p: [0, 4, 0], r: [0, .5, Math.PI / 2], c: "#5a3a22" }, { g: "cyl", s: [3, 40], p: [0, 4, 0], r: [0, -.7, Math.PI / 2], c: "#4a3020" }, { g: "cyl", s: [3, 36], p: [0, 6, 0], r: [0, 1.6, Math.PI / 2], c: "#5a3a22" },
      ...Array.from({ length: 9 }, (_, i) => ({ g: "dod", s: [5, 4, 5], p: [Math.cos(i / 9 * 6.28) * 24, 2, Math.sin(i / 9 * 6.28) * 24], c: i % 2 ? "#6a6458" : "#7a7468" }))]), dollMat()));
    fire.userData.keepGeo = 1; fire.position.set(FIRE[0], 0, FIRE[2]);
  }
}

// 그때그때 쓰는 메시 풀(예고 바닥·자국·고리·조각)
function poolOf(make, n) { const a = []; for (let i = 0; i < n; i++) { const m = make(i); m.visible = false; m.frustumCulled = false; scene.add(m); a.push(m); } a.i = 0; return a; }
function takeP(pool) { for (let k = 0; k < pool.length; k++) { const m = pool[(pool.i + k) % pool.length]; if (!m.visible) { pool.i = (pool.i + k + 1) % pool.length; m.visible = true; return m; } } const m = pool[pool.i]; pool.i = (pool.i + 1) % pool.length; m.visible = true; return m; }
const teleVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
function teleMat() {
  return new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color("#ff3b1f") }, uK: { value: 0 }, uA: { value: 1 }, uMode: { value: 0 }, uT: { value: 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: teleVS,
    fragmentShader: `uniform vec3 uC; uniform float uK; uniform float uA; uniform float uMode; uniform float uT; varying vec2 vUv;
      void main(){ float edge, fill;
        if (uMode < 0.5) { vec2 d = vUv - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; edge = smoothstep(0.86, 0.93, r) * (1.0 - smoothstep(0.97, 1.0, r)); fill = step(r, uK) * 0.42 + 0.14; }
        else if (uMode < 1.5) { vec2 d = min(vUv, 1.0 - vUv); float e = min(d.x * 8.0, d.y * 3.0); edge = 1.0 - smoothstep(0.0, 0.18, e); fill = 0.14 + 0.4 * step(abs(vUv.x - 0.5) * 2.0, uK); }
        else { float c = 1.0 - smoothstep(0.0, 0.5, abs(vUv.y - 0.5)); float flow = 0.6 + 0.4 * sin(vUv.x * 40.0 - uT * 30.0); edge = pow(c, 3.0) * flow; fill = c * 0.25 + 0.35 * step(vUv.x, uK) * c; }
        float pulse = 0.75 + 0.25 * sin(uT * 18.0);
        gl_FragColor = vec4(uC * (1.0 + edge * 0.6), (edge * pulse + fill) * uA);\n#include <colorspace_fragment>\n}` });
}
let telePool, fanGeo, scorch, rings, slabs, arcs, lightP, iceDecals, bigFire;
const TELE_C = { fire: "#ff4a1f", ice: "#7fe3ff", earth: "#c08a4a", bolt: "#b48cff", def: "#ff3b3b" };
function initPools() {
  const disc = new THREE.CircleGeometry(1, 40); disc.rotateX(-Math.PI / 2);
  const quad = new THREE.PlaneGeometry(1, 1); quad.rotateX(-Math.PI / 2);
  fanGeo = new THREE.CircleGeometry(1, 24, -.6, 1.2); fanGeo.rotateX(-Math.PI / 2);
  // 원·사각 예고 각각 따로 재질(값이 다르니까). 같은 셰이더 → 프로그램 1개
  telePool = { disc: poolOf(() => new THREE.Mesh(disc, teleMat()), 14), quad: poolOf(() => new THREE.Mesh(quad, teleMat()), 14), fan: poolOf(() => new THREE.Mesh(fanGeo, teleMat()), 2) };
  scorch = poolOf(() => new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: "#120806", transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })), 14);
  iceDecals = poolOf(() => new THREE.Mesh(quad, new THREE.MeshStandardMaterial({ color: "#cff4ff", roughness: .15, metalness: .1, transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, emissive: "#3a7a90", emissiveIntensity: .35 })), 6);
  const ringG = new THREE.RingGeometry(.86, 1, 48); ringG.rotateX(-Math.PI / 2);
  rings = poolOf(() => { const m = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.userData = { t0: -9, life: .4, r0: 0, r1: 1 }; return m; }, 10);
  slabs = poolOf(() => new THREE.Mesh(gpart("slab", [{ g: "box", s: [26, 14, 30], p: [0, 0, 0], c: "#a0703a" }, { g: "box", s: [24, 3, 28], p: [0, 7.5, 0], c: "#6b8a3a" }]), dollMat()), 12);
  // 휘두르기 궤적(초승달)
  const arcG = new THREE.RingGeometry(26, 44, 20, 1, -1.2, 2.4);
  arcs = poolOf(() => { const m = new THREE.Mesh(arcG, new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color("#fff") }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 vP; void main(){ float r = length(vP); float a = atan(vP.y, vP.x); float k = smoothstep(26.0, 40.0, r) * (1.0 - smoothstep(40.0, 44.0, r)); float tail = smoothstep(-1.2, 1.0, a); gl_FragColor = vec4(uC * k * tail * uA * 1.6, 1.0);\n#include <colorspace_fragment>\n}` })); m.userData = { t0: -9 }; return m; }, 4);
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight("#ffffff", 0, 260, 2); l.userData = { t0: -9, life: .1, I: 0 }; scene.add(l); PL.push(l); }
}
function light(x, y, z, c, I, life) { let best = PL[0]; for (const l of PL) if (l.intensity < best.intensity) best = l; best.position.set(x, y, -z); best.color.set(c); best.userData = { t0: simT, life, I }; best.intensity = I; }
function ring(x, y, z, c, r0, r1, life, op) { const m = takeP(rings); m.position.set(x, y, -z); m.material.color.set(c); m.material.opacity = op ?? 1; m.userData = { t0: simT, life, r0, r1, op: op ?? 1 }; m.scale.setScalar(r0); }

// 마법 전용 메시
let shard = null, shardM, dome, featherI, ribbons, meteorBalls, boltMesh, novaRing, vineI, hawk, beamMesh, clubMesh, hpGlow;
function initSpellMeshes() {
  // ② 성채 방벽: 육각 격자 반구 + 프레넬 테두리, 탄이 닿은 칸만 밝게
  const dg = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  dome = new THREE.Mesh(dg, new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 }, uHit: { value: [new THREE.Vector4(0, 0, 0, -9), new THREE.Vector4(0, 0, 0, -9), new THREE.Vector4(0, 0, 0, -9), new THREE.Vector4(0, 0, 0, -9)] }, uC: { value: new THREE.Color("#fff3a8") } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW; varying vec3 vN; varying vec3 vV; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform vec4 uHit[4]; uniform vec3 uC; varying vec3 vW; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      vec2 hexD(vec2 p){ vec2 s = vec2(1.0, 1.732); vec2 a = mod(p, s) - s * 0.5; vec2 b = mod(p - s * 0.5, s) - s * 0.5; vec2 g = dot(a, a) < dot(b, b) ? a : b; vec2 id = p - g; return vec2(max(abs(g.x) * 0.866 + abs(g.y) * 0.5, abs(g.y)), id.x * 3.1 + id.y * 7.7); }
      void main(){ vec2 h = hexD(vec2(vUv.x * 28.0, vUv.y * 9.0)); float line = smoothstep(0.40, 0.48, h.x);
        float fres = pow(1.0 - abs(dot(normalize(vN), vV)), 2.5);
        float hit = 0.0; for (int i = 0; i < 4; i++) { float age = uT - uHit[i].w; float d = distance(vW, uHit[i].xyz); hit += step(age, 0.5) * (1.0 - age * 2.0) * (1.0 - smoothstep(10.0, 34.0, d)); }
        float shimmer = 0.5 + 0.5 * sin(uT * 4.0 + h.y);
        float a = (line * (0.16 + 0.12 * shimmer) + fres * 0.55 + hit * 1.4 + 0.02) * uA;
        gl_FragColor = vec4(uC * a, 1.0);\n#include <colorspace_fragment>\n}` }));
  dome.visible = false; dome.frustumCulled = false; dome.renderOrder = 4; scene.add(dome);
  // ③ 깃털 폭풍: 깃털 판 24장(InstancedMesh 1번) + 바람 리본 3줄
  const fT = canvasTex(32, 64, (x) => { x.fillStyle = "#e8fff3"; x.beginPath(); x.ellipse(16, 32, 9, 28, 0, 0, 7); x.fill(); x.strokeStyle = "#7ac8a0"; x.lineWidth = 2; x.beginPath(); x.moveTo(16, 4); x.lineTo(16, 62); x.stroke(); });
  featherI = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 13), new THREE.MeshBasicMaterial({ map: fT, transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: .3 }), 48);
  featherI.count = 0; featherI.frustumCulled = false; scene.add(featherI);
  const ribG = new THREE.PlaneGeometry(400, 10, 40, 1);
  const ribM = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Color("#9cf2c0") } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform vec3 uC; varying vec2 vUv; void main(){ float s = smoothstep(0.3, 1.0, fract(vUv.x * 6.0 - uT * 5.0)) * (1.0 - abs(vUv.y - 0.5) * 2.0); float tip = smoothstep(1.0, 0.85, vUv.x) * smoothstep(0.0, 0.05, vUv.x); gl_FragColor = vec4(uC * s * tip * uA * 0.8, 1.0);\n#include <colorspace_fragment>\n}` });
  ribbons = [0, 1, 2].map(() => { const m = new THREE.Mesh(ribG, ribM); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
  // ⑤ 별똥비: 불덩이 6
  meteorBalls = poolOf(() => { const g = new THREE.Group(); const core = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 1), new THREE.MeshBasicMaterial({ color: "#ffd23f" })); g.add(core); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: G3D.glowT, color: "#ff6a1f", blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(60, 60, 1); g.add(halo); return g; }, 6);
  // ⑥ 사슬 번개: 지그재그 리본 (번개선 4개 × 꺾임점 12, 매 프레임 다시 뽑음)
  const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(4 * 12 * 2 * 3 * 3 * 2), 3)); bg.setDrawRange(0, 0);
  boltMesh = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: "#e8dcff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); boltMesh.frustumCulled = false; boltMesh.renderOrder = 6; scene.add(boltMesh);
  // ⑦ 화염 두루마리: 불고리 (그러데이션 링)
  const ng = new THREE.RingGeometry(.7, 1, 64, 1); ng.rotateX(-Math.PI / 2);
  novaRing = new THREE.Mesh(ng, new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uA; uniform float uT; varying vec3 vP; void main(){ float r = length(vP.xz); float k = smoothstep(0.7, 0.92, r) * (1.0 - smoothstep(0.94, 1.0, r)); float fl = 0.7 + 0.3 * sin(atan(vP.z, vP.x) * 18.0 + uT * 30.0); vec3 c = mix(vec3(1.0, 0.25, 0.05), vec3(1.0, 0.85, 0.3), k); gl_FragColor = vec4(c * k * fl * uA * 2.0, 1.0);\n#include <colorspace_fragment>\n}` }));
  novaRing.visible = false; novaRing.frustumCulled = false; scene.add(novaRing);
  // ⑧ 그림자 덩굴: 나선 관(InstancedMesh 1번, 최대 24)
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos(i * 1.3) * (9 - i * .6), i * 6, Math.sin(i * 1.3) * (9 - i * .6))));
  vineI = new THREE.InstancedMesh(new THREE.TubeGeometry(curve, 24, 1.8, 5, false), new THREE.MeshStandardMaterial({ color: "#3a2060", emissive: "#5b3a8c", emissiveIntensity: .6, flatShading: true, roughness: .6 }), 30);
  vineI.count = 0; vineI.frustumCulled = false; scene.add(vineI);
  // ④ 새매
  hawk = hawkModel(); hawk.root.visible = false; scene.add(hawk.root);
  shardM = new THREE.Group(); { const core = new THREE.Mesh(new THREE.OctahedronGeometry(8, 0), new THREE.MeshBasicMaterial({ color: "#ffe9a0" })); core.scale.y = 1.6; shardM.add(core); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: G3D.glowT, color: "#ff9a3d", blending: THREE.AdditiveBlending, depthWrite: false })); halo.scale.set(70, 70, 1); shardM.add(halo); } shardM.visible = false; scene.add(shardM);
  // 마녀 빔: 빛 리본(구간 4개)
  beamMesh = poolOf(() => new THREE.Mesh(new THREE.BoxGeometry(1, 10, 14), new THREE.MeshBasicMaterial({ color: "#bff4ff", transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 4);
  bigFire = poolOf(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; uniform float uA; varying vec3 vP; void main(){ float h = vP.y + 0.5; float n = sin(vP.x * 40.0 + uT * 14.0) * 0.5 + sin(vP.x * 17.0 - uT * 9.0 + vP.z * 6.0) * 0.5; float tongue = smoothstep(0.15, 0.0, h - (0.55 + 0.35 * n)); float k = (1.0 - h) * (0.55 + 0.45 * n) * tongue * smoothstep(0.0, 0.08, h); vec3 c = mix(vec3(0.9, 0.22, 0.04), vec3(1.0, 0.75, 0.3), 1.0 - h); gl_FragColor = vec4(c * max(k, 0.0) * uA * 0.5, 1.0);\n#include <colorspace_fragment>\n}` })); return m; }, 3);
}

// 소품(항아리·상자·가마·거울·레일·수레·줍기·투사체) — 종류별 지오메트리 1개 + 풀
const PROP_GEO = {
  jar: () => gpart("jar", [{ g: "sph", s: [10, 12, 10], p: [0, 11, 0], c: "#b8743a" }, { g: "cyl", s: [5, 6, 6], p: [0, 23, 0], c: "#a0642e" }, { g: "tor", s: [5.2, 1.2], p: [0, 26, 0], r: [Math.PI / 2, 0, 0], c: "#7a4a22", n: 8 }, { g: "box", s: [10.4, 2, 10.4], p: [0, 11, 0], c: "#e8c890", o: false }]),
  chest: () => gpart("chest", [{ g: "box", s: [30, 16, 20], p: [0, 8, 0], c: "#8a5a32" }, { g: "box", s: [31, 8, 21], p: [0, 20, 0], c: "#a06a3a" }, { g: "box", s: [4, 25, 21.6], p: [-9, 12, 0], c: "#e0b040" }, { g: "box", s: [4, 25, 21.6], p: [9, 12, 0], c: "#e0b040" }, { g: "box", s: [5, 6, 2], p: [0, 15, 11], c: "#ffd860" }]),
  kiln: () => gpart("kiln", [{ g: "cyl", s: [24, 56, 34], p: [0, 28, 0], c: "#8a5a44", n: 9 }, { g: "tor", s: [30, 3.4], p: [0, 6, 0], r: [Math.PI / 2, 0, 0], c: "#4a3028", n: 12 }, { g: "tor", s: [26, 2.6], p: [0, 32, 0], r: [Math.PI / 2, 0, 0], c: "#5a3a30", n: 12 }, { g: "tor", s: [22, 2.4], p: [0, 52, 0], r: [Math.PI / 2, 0, 0], c: "#5a3a30", n: 12 },
    { g: "cyl", s: [9, 34, 12], p: [0, 72, 0], c: "#6a4a3a", n: 8 }, { g: "cyl", s: [11, 4, 11], p: [0, 90, 0], c: "#3a2a22", n: 8 }, { g: "sph", s: [15, 13, 4], p: [0, 18, 31], c: "#1a0a06", d: 1, o: false }, { g: "sph", s: [12, 10, 4], p: [0, 18, 32], c: GLOW("#ff7a2a", 2.6), d: 1, o: false },
    { g: "box", s: [26, 2, 3], p: [0, 13, 35], c: "#2a1a14", o: false }, { g: "box", s: [26, 2, 3], p: [0, 21, 35], c: "#2a1a14", o: false }, { g: "box", s: [8, 8, 8], p: [-26, 4, 20], r: [0, .4, 0], c: "#3a2a26" }, { g: "dod", s: [6], p: [24, 4, 22], c: "#2a2220" }], 1.4),
  mirror: () => gpart("mirror", [{ g: "box", s: [8, 78, 48], p: [0, 39, 0], c: "#4a6a8a" }, { g: "box", s: [9, 68, 38], p: [1, 39, 0], c: GLOW("#9fdcf5", 1.05), o: false }, { g: "box", s: [9.4, 5, 30], p: [1, 52, 3], r: [.7, 0, 0], c: GLOW("#ffffff", 1.4), o: false }, { g: "box", s: [9.4, 2.4, 20], p: [1, 36, -4], r: [.7, 0, 0], c: GLOW("#e8fbff", 1.2), o: false },
    { g: "oct", s: [7, 14, 7], p: [0, 84, 0], c: GLOW("#7fe3ff", 2) }, { g: "oct", s: [4, 10, 4], p: [0, 78, 20], r: [.5, 0, 0], c: GLOW("#a0ecff", 1.6) }, { g: "oct", s: [4, 10, 4], p: [0, 78, -20], r: [-.5, 0, 0], c: GLOW("#a0ecff", 1.6) }, { g: "box", s: [26, 6, 54], p: [0, 2, 0], c: "#2e3e4e" }, { g: "oct", s: [6, 12, 6], p: [6, 6, 22], r: [.3, 0, .4], c: "#9adcf0" }], 1.2),
  mirrorB: () => gpart("mirrorB", [{ g: "box", s: [8, 20, 46], p: [0, 10, 0], c: "#5a7a9a" }, { g: "oct", s: [6, 9, 6], p: [3, 24, 10], r: [.5, 0, .4], c: "#bff4ff" }, { g: "oct", s: [5, 8, 5], p: [-3, 22, -12], r: [-.4, 0, -.3], c: "#bff4ff" }, { g: "box", s: [24, 6, 52], p: [0, 2, 0], c: "#3a4a5a" }]),
  cart: () => gpart("cart", [{ g: "box", s: [34, 20, 40], p: [0, 18, 0], c: "#6b4a2b" }, { g: "dod", s: [14], p: [0, 30, 6], c: "#8a5cff" }, { g: "dod", s: [12], p: [4, 28, -10], c: "#7fe3ff" }, { g: "cyl", s: [7, 4], p: [-12, 7, 14], r: [0, 0, Math.PI / 2], c: "#2a2a30" }, { g: "cyl", s: [7, 4], p: [12, 7, 14], r: [0, 0, Math.PI / 2], c: "#2a2a30" }, { g: "cyl", s: [7, 4], p: [-12, 7, -14], r: [0, 0, Math.PI / 2], c: "#2a2a30" }, { g: "cyl", s: [7, 4], p: [12, 7, -14], r: [0, 0, Math.PI / 2], c: "#2a2a30" }]),
  rail: () => gpart("rail", [{ g: "box", s: [3, 3, 200], p: [-10, 1.5, 0], c: "#8a9aa8" }, { g: "box", s: [3, 3, 200], p: [10, 1.5, 0], c: "#8a9aa8" }, ...Array.from({ length: 9 }, (_, i) => ({ g: "box", s: [30, 2, 6], p: [0, .5, -96 + i * 24], c: "#5a3a22", o: false }))], 0),
  tree: () => gpart("tree", [{ g: "cyl", s: [6, 90, 8], p: [0, 45, 0], c: "#4a3020", n: 6 }, { g: "cone", s: [28, 60], p: [0, 100, 0], c: "#5a3426", n: 7 }, { g: "box", s: [5, 20, 5], p: [6, 60, 7], c: GLOW("#ff6a1f", 2), o: false }, { g: "box", s: [5, 14, 5], p: [-5, 80, -6], c: GLOW("#ffd23f", 2), o: false }]),
  // 줍는 것
  coin: () => gpart("pkcoin", [{ g: "cyl", s: [5, 1.6], p: [0, 0, 0], r: [Math.PI / 2, 0, 0], c: GLOW("#ffd23f", 1.3), n: 10 }], .7),
  silver: () => gpart("pksilver", [{ g: "box", s: [10, 4, 6], p: [0, 0, 0], c: "#d8e0e8" }], .7),
  gem: () => gpart("pkgem", [{ g: "oct", s: [5, 8, 5], p: [0, 0, 0], c: GLOW("#ff5ab4", 1.6) }], .7),
  red: () => gpart("pkred", [{ g: "sph", s: [6], p: [0, 0, 0], c: GLOW("#ff3b4a", 1.4) }, { g: "cyl", s: [2.2, 5], p: [0, 7, 0], c: "#e8e0d0" }, { g: "box", s: [3, 2, 3], p: [0, 10, 0], c: "#8a5a32" }], .8),
  blue: () => gpart("pkblue", [{ g: "sph", s: [6], p: [0, 0, 0], c: GLOW("#3b8cff", 1.5) }, { g: "cyl", s: [2.2, 5], p: [0, 7, 0], c: "#e8e0d0" }, { g: "box", s: [3, 2, 3], p: [0, 10, 0], c: "#8a5a32" }], .8),
  meat: () => gpart("pkmeat", [{ g: "sph", s: [8, 6, 6], p: [0, 0, 0], c: "#b8502a" }, { g: "cyl", s: [1.6, 8], p: [-9, 0, 0], r: [0, 0, Math.PI / 2], c: "#f0e8d8" }, { g: "sph", s: [2.4], p: [-13, 0, 0], c: "#f0e8d8", d: 0 }], .8),
  dagger: () => gpart("pkdagger", [{ g: "cone", s: [2, 12], p: [0, 4, -3], c: "#e8f4f8", n: 4 }, { g: "cone", s: [2, 12], p: [0, 4, 0], c: "#e8f4f8", n: 4 }, { g: "cone", s: [2, 12], p: [0, 4, 3], c: "#e8f4f8", n: 4 }, { g: "box", s: [4, 2, 10], p: [0, -2, 0], c: "#8a5a32" }], .7),
  hatchet: () => gpart("pkhatchet", [{ g: "cyl", s: [1.3, 16], p: [0, 0, 0], c: "#7a5232" }, { g: "box", s: [8, 7, 2], p: [3, 6, 0], c: "#c8d0d8" }], .7),
  oil: () => gpart("pkoil", [{ g: "sph", s: [5.5, 7, 5.5], p: [0, 0, 0], c: "#5a3a22" }, { g: "cyl", s: [2, 6], p: [0, 7, 0], c: "#8a6a4a" }, { g: "box", s: [3, 6, 2], p: [0, 11, 0], c: GLOW("#ff6a1f", 2), o: false }], .7),
  fire: () => gpart("pkfire", [{ g: "cyl", s: [3.4, 16], p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: "#f0e0c0" }, { g: "box", s: [4, 7.2, 7.2], p: [0, 0, 0], c: GLOW("#ff6a1f", 1.8), o: false }], .7),
  shadow: () => gpart("pkshadow", [{ g: "cyl", s: [3.4, 16], p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: "#d8d0e8" }, { g: "box", s: [4, 7.2, 7.2], p: [0, 0, 0], c: GLOW("#8a5cc8", 1.8), o: false }], .7),
  // 날아가는 것
  arrow: () => gpart("prarrow", [{ g: "cyl", s: [.8, 24], p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: "#8a5a32" }, { g: "cone", s: [2, 5], p: [13, 0, 0], r: [0, 0, -Math.PI / 2], c: "#e8f4f8", n: 4 }, { g: "box", s: [5, 4, .6], p: [-11, 0, 0], c: "#e8fff3", o: false }], .6),
  bolt: () => gpart("prbolt", [{ g: "oct", s: [5, 5, 5], p: [0, 0, 0], c: GLOW("#fff3a8", 3), o: false }], 0),
  dagger1: () => gpart("prdagger", [{ g: "cone", s: [2, 13], p: [2, 0, 0], r: [0, 0, -Math.PI / 2], c: "#e8f4f8", n: 4 }, { g: "box", s: [5, 2, 2], p: [-6, 0, 0], c: "#8a5a32" }], .6),
  spore: () => gpart("prspore", [{ g: "sph", s: [7], p: [0, 0, 0], c: GLOW("#9cf27a", 1.6), d: 1 }, { g: "sph", s: [3], p: [4, 4, 3], c: GLOW("#d8ff9a", 1.8), d: 0, o: false }], .8),
  club: () => gpart("prclub", [{ g: "cyl", s: [7, 40, 4], p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: "#4a3020", n: 7 }, { g: "box", s: [6, 6, 6], p: [10, 0, 5], c: GLOW("#ff6a1f", 2), o: false }], 1.2),
};
const PROP_MAT = {}; let propMat, mirrorGeo = null;
// 수정 거울 유리: 프레넬 테두리 + 비스듬한 반사 띠 + 반짝임 + 맞은 만큼 금(0·1·2단계)
function mirrorMat() {
  return new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uCrack: { value: 0 }, uHit: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; uniform float uCrack; uniform float uHit; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec2 uv = vUv; float fres = pow(1.0 - abs(dot(vN, vV)), 2.0);
        vec3 base = mix(vec3(0.35, 0.72, 0.9), vec3(0.75, 0.95, 1.0), uv.y);
        float sheen = smoothstep(0.08, 0.0, abs(uv.x + uv.y * 0.6 - fract(uT * 0.25) * 2.2 + 0.3));
        vec2 cell = floor(uv * vec2(10.0, 18.0)); vec2 cf = fract(uv * vec2(10.0, 18.0)) - 0.5; cf.x *= 0.56; float star = smoothstep(0.09, 0.0, abs(cf.x) * abs(cf.y) * 30.0 + length(cf) * 0.4); float tw = step(0.9, h21(cell)) * star * pow(0.5 + 0.5 * sin(uT * 6.0 + h21(cell + 3.0) * 30.0), 6.0);
        vec2 c = uv - vec2(0.42, 0.58); c.x *= 0.56; float r = length(c), a = atan(c.y, c.x);
        float spokes = smoothstep(0.035, 0.0, abs(fract(a * 7.0 / 6.2832 + h21(floor(vec2(a * 7.0 / 6.2832, 0.0))) * 0.2) - 0.5) * r * 1.4 - 0.0) ;
        float crack1 = uCrack > 0.5 ? smoothstep(0.012, 0.0, abs(fract(a * 1.1137) - 0.5) * r) * step(r, 0.35) : 0.0;
        float crack = max(crack1, uCrack > 1.5 ? (spokes * step(r, 0.6) + smoothstep(0.01, 0.0, abs(r - 0.22)) * 0.8) : 0.0);
        vec3 col = base * 0.55 + vec3(1.0) * (sheen * 0.6 + tw * 1.4 + fres * 0.5) + vec3(1.0) * crack * 1.2 + vec3(0.8, 0.95, 1.0) * uHit;
        float alpha = 0.55 + sheen * 0.3 + fres * 0.3 + crack * 0.4 + uHit * 0.4;
        gl_FragColor = vec4(col, min(alpha, 1.0));
#include <colorspace_fragment>
} ` });
}
const propPools = {};
function getProp(k) { const p = propPools[k] || (propPools[k] = []); let m = p.pop(); if (!m) { const gk = k === "dagger1" ? "dagger1" : k; m = new THREE.Mesh(PROP_GEO[gk](), propMat); m.frustumCulled = false; scene.add(m); m.userData.k = k; } m.visible = true; return m; }
function freeProp(m) { m.visible = false; (propPools[m.userData.k] || (propPools[m.userData.k] = [])).push(m); }

// 발밑 그림자(InstancedMesh 1번)
let shadI, shadN = 0;
function initShadows() { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); shadI = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: G3D.shT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 48); shadI.frustumCulled = false; shadI.renderOrder = 1; scene.add(shadI); }
function shadow(x, z, r, a) { if (shadN >= 48) return; M4.compose(V3.set(x, .4, -z), Q.identity(), V3b.set(r * 2 * a, 1, r * 1.3 * a)); shadI.setMatrixAt(shadN++, M4); }

// ───────── 초기화 ─────────
G3D.init = (canvas, o) => {
  try {
    lite = !!(o && o.lite);
    R = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: "high-performance", alpha: false, stencil: false });
    R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.22;
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(30, 2, 20, 4200);
    hemi = new THREE.HemisphereLight("#ffd0a0", "#2f5d3a", 1.2); scene.add(hemi);
    sun = new THREE.DirectionalLight("#ffb070", 1.8); sun.position.set(-300, 600, 400); scene.add(sun); scene.add(sun.target);
    G3D.glowT = glowTex(); G3D.shT = shadowTex();
    propMat = dollMat();
    initParticles(); initPools(); initSpellMeshes(); initShadows();
    buildEnv("menu");
    G3D.resize(); G3D.ok = true; return true;
  } catch (e) { G3D.err = String(e && e.message || e); G3D.ok = false; return false; }
};
G3D.resize = () => {
  if (!R) return;
  const c = R.domElement; W = Math.max(1, c.clientWidth); H = Math.max(1, c.clientHeight);
  PR = Math.min(window.devicePixelRatio || 1, lite ? 1 : 1.5); R.setPixelRatio(PR); R.setSize(W, H, false);
  cam.aspect = W / H;
  // 휴대폰 가로(약 2.16:1) 기준. 더 네모난 화면(PC 16:9·태블릿)은 조금 당겨 찍고 놀이 띠를 아래로 → 빈 바닥이 덜 보임
  const ar = Math.min(2.16, cam.aspect); VIEW_W = 660 * Math.sqrt(ar / 2.16); LOOK_UP = (2.16 - ar) * 140;
  // 가로 폭 VIEW_W 가 늘 다 보이게 세로 시야각을 맞춘다(가로가 좁은 화면에서도 진행 방향이 잘리지 않음)
  cam.fov = 2 * Math.atan(VIEW_W / 2 / CAM_D / cam.aspect) * 180 / Math.PI; cam.fov = Math.min(cam.fov, 48);
  cam.updateProjectionMatrix();
  if (pts) pts.material.uniforms.uScale.value = H * PR / (2 * Math.tan(cam.fov * Math.PI / 360));
};
G3D.setLite = v => { lite = !!v; PCAP = lite ? 250 : 600; G3D.resize(); };
G3D.info = () => R ? { calls: R.info.render.calls, tris: R.info.render.triangles, pr: R.getPixelRatio(), parts: G3D.pAlive || 0, cap: PCAP } : null;

// 세계 → 화면 픽셀 (덧그림용)
G3D.project = (x, y, z, out) => { V3.set(x, y, -z).project(cam); out = out || {}; out.x = (V3.x + 1) / 2 * W; out.y = (1 - V3.y) / 2 * H; out.v = V3.z < 1; return out; };
function setCam(x, shakeK) {
  const sx = shakeK > 0 ? (Math.sin(now * 91) * 5 + Math.sin(now * 53) * 3) * shakeK : 0, sy = shakeK > 0 ? Math.sin(now * 77) * 4 * shakeK : 0;
  cam.position.set(x + sx, LOOK_Y + CAM_D * Math.sin(CAM_PITCH) + sy, LOOK_Z + CAM_D * Math.cos(CAM_PITCH));
  cam.lookAt(x + sx * .5, LOOK_Y + LOOK_UP + sy * .5, LOOK_Z);
  sun.position.set(x - 300, 600, 400); sun.target.position.set(x, 0, -60);
  for (const m of decor) if (m.userData.par) m.position.x = x * m.userData.par;
}

// ───────── 판 화면 ─────────
let stageKey = "", envLen = 0, propObjs = new Map(), fallTrees = new Map(), lastBossKind = null;
G3D.setStage = (S) => {
  const kind = S.stage === 0 ? "forest" : "mine", len = S.phase === "boss" ? 760 : 2500, key = kind + ":" + S.phase + ":" + S.area;
  if (key === stageKey) return;
  stageKey = key; buildEnv(kind, len); envLen = len;
  if (S.phase === "boss" && S.stage === 0) {   // 숯가마 무대: 깊이 3줄 경계를 바닥에 늘 그어 둔다(불길이 '줄'로 온다는 걸 읽게)
    for (const zb of [43, 78]) { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(760, 2.2), new THREE.MeshBasicMaterial({ color: "#ffb070", transparent: true, opacity: .35, depthWrite: false }))); m.rotation.x = -Math.PI / 2; m.position.set(380, .5, -zb); }
  }
  for (const [, d] of live) freeDoll(d.d); live.clear();
  for (const [, m] of propObjs) freeProp(m); propObjs.clear();
  for (const [, m] of fallTrees) freeProp(m); fallTrees.clear();
  for (const m of scorch) m.visible = false;
};
G3D.menu = (heroes, sel) => {
  if (stageKey !== "menu") { stageKey = "menu"; buildEnv("menu"); for (const [, d] of live) freeDoll(d.d); live.clear(); for (const [, m] of propObjs) freeProp(m); propObjs.clear(); }
  G3D.menuSel = sel; G3D.menuHeroes = heroes;
};
function syncDoll(id, type, x, y, z, face, st, stT, a, dt) {
  let L = live.get(id);
  if (!L || L.d.type !== type) { if (L) freeDoll(L.d); L = { d: getDoll(type), rot: faceRot(face), seen: 0 }; live.set(id, L); L.d.root.rotation.y = L.rot; }
  L.seen = frameNo;
  const d = L.d; d.root.position.set(x, y, -z);
  const tr = faceRot(face); let diff = tr - L.rot; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
  L.rot += diff * Math.min(1, dt * 14); d.root.rotation.y = L.rot;
  a.dt = dt; pose(d, st, stT, a);
  const fl = a.flash > 0 ? 1 : 0; d.mat.emissive.setRGB(fl * .75, fl * .7, fl * .6);
  if (a.tint) d.mat.emissive.set(a.tint);
  return d;
}
let frameNo = 0, lastNow = 0;
let NJ = false;
const IX = (o, k, a) => o["o" + k] + (o[k] - o["o" + k]) * a;
const ui = { pops: [], marks: [], bars: [] };   // 덧그림에 넘길 것
G3D.frame = (S, alpha, realDt, opts) => {
  if (!R) return;
  frameNo++; now = performance.now() / 1000; const dt = Math.min(.05, realDt || .016);
  simT = S ? S.t : now;
  pts.material.uniforms.uT.value = performance.now() / 1000;
  shadN = 0;
  if (!S) { renderMenu(dt); return; }
  G3D.setStage(S); NJ = !!(opts && opts.nojuice);
  const p = S.p, px = IX(p, "x", alpha), pz = IX(p, "z", alpha), py = IX(p, "y", alpha);
  // 카메라: 진행 방향만 부드럽게
  const want = S.lock ? (S.phase === "boss" ? S.lock.x0 + 380 : (S.lock.x0 + S.lock.x1) / 2) : Math.max(S.camX, px);
  camX += (want - camX) * Math.min(1, dt * (S.lock ? 3 : 6));
  if (Math.abs(camX - want) > 900 || (opts && opts.snap)) camX = want;
  const sk = Math.min(.5, Math.max(S.shake || 0, camShake));
  setCam(camX, sk > 0 ? Math.min(1, sk / .25) * (opts && opts.nojuice ? 0 : 1) : 0);
  if (camShake > 0) camShake -= dt;
  // 영웅
  const hd = syncDoll("p", S.hero, px, py, pz, p.face, p.st === "walk" || p.st === "idle" ? p.st : p.st, p.stT, { face: p.face, combo: p.combo, hero: S.hero, dur: S.H.dur[p.combo] || .3, moving: p.st === "walk", run: p.runT > .1, flash: p.st === "hurt" && p.stT < .08 ? 1 : 0, jatk: !!p.jhit && p.jhit.t < .3 }, dt);
  hd.root.visible = !(p.inv > 0 && p.st !== "roll" && p.st !== "down" && p.st !== "getup" && (frameNo >> 2) % 2 === 0 && p.st !== "dead" && p.inv < 1.2) || p.st === "block";
  shadow(px, pz, 15, 1 - Math.min(.6, py / 120));
  // 적
  for (const e of S.en) {
    const ex = IX(e, "x", alpha), ez = IX(e, "z", alpha), ey = IX(e, "y", alpha);
    if (e.dead && simT - e.deadT > (e.boss ? 2.2 : .9)) continue;
    const dd = syncDoll(e.id, e.type, ex, ey, ez, e.face, e.dead ? "dead" : e.st, e.stT, { face: e.face, type: e.type, wind: e.type === "goblin" ? (e.tut ? .6 : .4) : .5, moving: e.st === "move" || e.st === "enter" || e.st === "walk" || e.st === "float", flash: e.flash > 0 ? 1 : 0, big: !!e.boss, weak: e.boss && e.type === "kiln" && e.back > 0, tint: e.root > 0 ? "#2a1040" : e.stun > 0 && !e.dead ? "#3a2a80" : null }, dt);
    const fade = e.dead ? 1 - Math.min(1, (simT - e.deadT) / (e.boss ? 2.2 : .9)) : 1;
    dd.root.scale.setScalar(e.dead ? .4 + fade * .6 : 1);
    if (e.flash > 0 && !e.dead && !NJ) { const q = e.flash / .07; dd.root.scale.set(1 + .06 * q, 1 - .08 * q, 1 + .06 * q); }   // 맞으면 찌그러졌다 펴짐
    if (e.st === "air") dd.body.rotation.x = Math.sin(now * 14) * .25;
    if (e.boss || e.type === "wfake") bossFx(dd, e, ex, ey, ez, dt);
    if (e.type === "wfake" || (e.type === "witch")) dd.root.position.y = ey + Math.sin(now * 2 + e.id) * 3;
    const r = e.boss ? (e.type === "kiln" ? 44 : 20) : e.type === "hound" ? 18 : 13;
    if (e.type !== "wfake" && e.st !== "under") shadow(ex, ez, r, (1 - Math.min(.7, ey / 100)) * fade);
    if (e.st === "under" || e.st === "rumble") { if ((frameNo & 3) === 0) spawnP(ex + (Math.random() - .5) * 14, 2, ez + (Math.random() - .5) * 8, (Math.random() - .5) * 30, 50, 0, .5, e.st === "rumble" ? "#e8f8ff" : "#8aa0b0", 6, 2, 200, 0, 0); }
    if (e.boss && e.type === "kiln" && e.back > 0 && (frameNo & 7) === 0 && !e.dead) spawnP(ex - e.face * 40, 60, ez, -e.face * 20, 40, 0, .5, "#ffd23f", 7, 1, -20, 1);
  }
  for (const [id, L] of live) if (L.seen !== frameNo && id !== "p") { freeDoll(L.d); live.delete(id); }
  // 소품
  S_ph2 = !!(S.boss && S.boss.ph === 2);
  syncProps(S, alpha);
  syncSpells(S, alpha, px, py, pz);
  syncTele(S);
  // 국소 광원 감쇠
  for (const l of PL) { const u = l.userData; const k = 1 - (simT - u.t0) / u.life; l.intensity = k > 0 ? u.I * k : 0; }
  // 잿불 조각: 보스에게서 영웅 손으로 날아옴(보스 쓰러짐 연출)
  if (shard) { const k = (simT - shard.t0) / 1.3; if (k >= 1.05) { shard = null; shardM.visible = false; } else { const u = Math.min(1, Math.max(0, k)), e2 = u * u * (3 - 2 * u); shardM.visible = true; shardM.position.set(lerp(shard.x, px, e2), 40 + Math.sin(u * Math.PI) * 90 + 20 * u, -lerp(shard.z, pz, e2)); shardM.rotation.y = now * 6; shardM.scale.setScalar(1 + Math.sin(now * 20) * .1);
    spawnP(shardM.position.x, shardM.position.y, -shardM.position.z, (Math.random() - .5) * 40, (Math.random() - .5) * 40, 0, .5, Math.random() < .5 ? "#ffd23f" : "#ff8a3d", 9, 1, 0, 1); if (k >= 1 && k < 1.02) { ring(px, 50, pz, "#ffd23f", 6, 60, .4, 1); burst(px, 60, pz, 30, { c1: "#fff3a8", c2: "#ff8a3d", sp: 160, up: 80, life: .7, s0: 8, s1: 1, g: 100 }); } } }
  // 고리
  for (const m of rings) if (m.visible) { const u = m.userData, k = (simT - u.t0) / u.life; if (k >= 1 || k < 0) { m.visible = false; continue; } m.scale.setScalar(lerp(u.r0, u.r1, 1 - Math.pow(1 - k, 2))); m.material.opacity = u.op * (1 - k); }
  for (const m of arcs) if (m.visible) { const k = (now - m.userData.t0) / .14; if (k >= 1) { m.visible = false; continue; } m.material.uniforms.uA.value = 1 - k; }
  for (const m of slabs) if (m.visible) { const u = m.userData, k = (simT - u.t0) / .55; if (k < 0) { m.position.y = -20; continue; } if (k >= 1) { m.visible = false; continue; } m.position.y = -8 + Math.sin(Math.min(1, k * 1.6) * Math.PI) * 16; }
  for (const m of scorch) if (m.visible) { const u = m.userData, k = (simT - u.t0) / u.life; if (k >= 1) m.visible = false; else m.material.opacity = .55 * (1 - k * k); }
  // 배경 떠다님
  for (const m of decor) if (m.userData.drift) { m.position.y = Math.sin(now * .5) * 6; m.position.x = (m.userData.drift === 2 ? Math.sin(now * .3) * 10 : 0); }
  shadI.count = shadN; shadI.instanceMatrix.needsUpdate = true;
  flushParticles();
  R.render(scene, cam);
};
// 보스 꾸밈: 빛나는 부위(더하기 빛 스프라이트) + 2단계 변신 + 떠다니는 수정 조각
function glowSpr(c, sz) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: G3D.glowT, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); m.scale.set(sz, sz, 1); return m; }
function bossFx(d, e, x, y, z, dt) {
  const ph2 = e.ph === 2 || e.type === "wfake" && S_ph2;
  if (!d.fx) {
    d.fx = {};
    if (e.type === "kiln") {
      d.fx.belly = glowSpr("#ff6a1f", 46); d.torso.add(d.fx.belly); d.fx.belly.position.set(12, 10, 0);
      d.fx.eye = glowSpr("#ffd23f", 16); d.head.add(d.fx.eye); d.fx.eye.position.set(11, 5, 0);
      d.fx.back = glowSpr("#ffb03a", 40); d.bel.add(d.fx.back); d.fx.back.position.set(-6, 0, 0);
      d.fx.club = glowSpr("#ff6a1f", 22); d.wpn.add(d.fx.club); d.fx.club.position.set(0, 30, 0);
    } else {
      d.fx.crown = glowSpr("#9ff0ff", 26); d.head.add(d.fx.crown); d.fx.crown.position.set(-1, 14, 0);
      d.fx.staff = glowSpr("#7fe3ff", 28); d.wpn.add(d.fx.staff); d.fx.staff.position.set(0, 33, 0);
      d.fx.shards = []; const g = new THREE.OctahedronGeometry(4, 0); const mt = new THREE.MeshBasicMaterial({ color: "#cff6ff" });
      for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(g, mt); m.scale.y = 2; d.root.add(m); d.fx.shards.push(m); }
    }
  }
  const T = now, F = d.fx;
  if (e.type === "kiln") {
    const pulse = .75 + .25 * Math.sin(T * (ph2 ? 9 : 4));
    F.belly.material.opacity = pulse * (ph2 ? 1 : .7); F.belly.scale.setScalar(46 * (ph2 ? 1.35 : 1) * (.9 + .1 * pulse));
    F.eye.material.opacity = .8 + .2 * Math.sin(T * 13); F.eye.material.color.set(ph2 ? "#ff3a1a" : "#ffd23f");
    F.back.material.opacity = e.back > 0 ? .5 + .5 * Math.sin(T * 16) : .25; F.back.scale.setScalar(e.back > 0 ? 40 + e.back * 6 : 30);
    F.club.material.opacity = e.st === "slamW" || e.st === "throwW" ? 1 : .5;
    d.body.scale.setScalar(1.9 * (ph2 ? 1.08 : 1));
    d.mat.emissive.lerp(CO.set(ph2 ? "#5a1606" : "#000000"), .1);   // 2단계: 몸 전체가 달아오름
    if (ph2 && (frameNo & 1) === 0 && !e.dead) { const sx = (Math.random() - .5) * 50; spawnP(x + sx, y + 90 + Math.random() * 30, z + (Math.random() - .5) * 20, sx * .4, 80 + Math.random() * 60, 0, .7, Math.random() < .5 ? "#ff5a1a" : "#ffb03a", 12, 2, -40, 1); }
    if (e.st === "roar" && (frameNo & 1) === 0) burst(x, y + 60, z, 4, { c1: "#ff6a1f", c2: "#ffd23f", sp: 220, up: 120, life: .5, s0: 10, s1: 2, g: 100 });
  } else {
    const fast = ph2 ? 3.2 : 1.6;
    F.shards.forEach((m, i) => { const a = T * fast + i * 2.094; m.position.set(Math.cos(a) * 30, 46 + Math.sin(T * 2 + i) * 10, Math.sin(a) * 30); m.rotation.y = T * 3; m.material.color.set(ph2 ? "#d8b8ff" : "#cff6ff"); });
    F.crown.material.color.set(ph2 ? "#c8a8ff" : "#9ff0ff"); F.crown.material.opacity = .7 + .3 * Math.sin(T * 5);
    F.staff.material.opacity = e.st === "beamW" ? .6 + .4 * Math.sin(T * 30) : .55; F.staff.scale.setScalar(e.st === "beamW" ? 44 : 28);
    if ((frameNo & 3) === 0 && !e.dead) spawnP(x + (Math.random() - .5) * 40, y + Math.random() * 60, z + (Math.random() - .5) * 20, 0, 20, 0, .9, ph2 ? "#c8a8ff" : "#bff4ff", 5, 1, -10, 1);
    if (e.st === "vanish") d.root.scale.setScalar(Math.max(.05, 1 - e.stT / .45));
  }
}
let S_ph2 = false, keepGlass = null;
function syncProps(S, alpha) {
  const seen = new Set();
  for (const r of S.props) {
    if (r.kind === "rail") {
      let m = propObjs.get(r.id); if (!m) { m = getProp("rail"); propObjs.set(r.id, m); m.position.set(r.x, .3, -60); }
      seen.add(r.id);
      const ck = "c" + r.id; let c = propObjs.get(ck);
      if (r.cart && simT >= r.cart.at) { if (!c) { c = getProp("cart"); propObjs.set(ck, c); } c.position.set(r.x, 0, -r.cart.z); c.rotation.y = Math.PI / 2; seen.add(ck); if ((frameNo & 1) === 0) spawnP(r.x + (Math.random() - .5) * 20, 3, r.cart.z + 20, (Math.random() - .5) * 60, 60, 40, .3, "#ffd860", 4, 1, 300, 1); }
      continue;
    }
    if ((r.kind === "jar" || r.kind === "chest") && r.hp <= 0) continue;
    let m = propObjs.get(r.id);
    const k = r.kind === "mirror" && r.hp <= 0 ? "mirrorB" : r.kind;
    if (m && m.userData.k !== k) { freeProp(m); m = null; }
    if (!m) { m = getProp(k); propObjs.set(r.id, m); }
    seen.add(r.id);
    m.position.set(r.x, 0, -r.z);
    if (r.kind === "kiln") { m.scale.setScalar(1.15); const hot = r.fire && simT > r.fire - 1 && simT < r.fire + .8; m.position.y = hot ? Math.sin(now * 40) * 1.2 : 0; if (hot && (frameNo & 1) === 0) spawnP(r.x + (Math.random() - .5) * 20, 90, r.z, (Math.random() - .5) * 20, 80, 0, .7, "#ff8a3d", 10, 2, -40, 1); }
    if (r.kind === "mirror") { m.rotation.y = Math.PI / 2 + (r.i === 0 ? .55 : r.i === 1 ? -.55 : r.i === 2 ? .2 : -.2); const hitT = r.hitT || -9; if (simT - hitT < .25) m.position.x += Math.sin(now * 60) * 1.5;
      const gk = "g" + r.id; let g = propObjs.get(gk); seen.add(gk);
      if (!g) { g = (propPools.mglass || []).pop(); if (!g) { g = new THREE.Mesh(mirrorGeo || (mirrorGeo = new THREE.PlaneGeometry(38, 68)), mirrorMat()); g.userData.k = "mglass"; g.frustumCulled = false; scene.add(g); } propObjs.set(gk, g); }
      g.visible = r.hp > 0; g.position.set(m.position.x, 39, m.position.z); g.rotation.y = m.rotation.y - Math.PI / 2; g.translateZ(5.2);
      const u = g.material.uniforms; u.uT.value = now; u.uCrack.value = 3 - r.hp; u.uHit.value = Math.max(0, 1 - (simT - hitT) / .3); }
    if (r.kind === "chest") m.rotation.y = -.25;
    if (r.kind === "jar" || r.kind === "chest") shadow(r.x, r.z, r.kind === "chest" ? 20 : 12, 1);
  }
  // 줍기
  for (const q of S.pk) { const id = "k" + q.id; let m = propObjs.get(id); if (!m) { m = getProp(q.kind); propObjs.set(id, m); } seen.add(id); const bob = q.y > 0 ? q.y : 6 + Math.sin(now * 4 + q.id) * 2.5; m.position.set(q.x, bob + 4, -q.z); m.rotation.y = now * 2.4 + q.id; shadow(q.x, q.z, 7, 1); if (q.kind === "gem" && (frameNo & 7) === 0) spawnP(q.x, bob + 10, q.z, 0, 30, 0, .5, "#ffb0e0", 5, 0, 0, 1); }
  // 투사체
  for (const q of S.pr) { const id = "r" + q.id, k = q.kind === "dagger" ? "dagger1" : q.kind === "oil" ? "oil" : q.kind; let m = propObjs.get(id); if (!m) { m = getProp(k); propObjs.set(id, m); } seen.add(id);
    const x = IX(q, "x", alpha), y = IX(q, "y", alpha), z = IX(q, "z", alpha); m.position.set(x, y, -z);
    const f = q.vx >= 0 ? 1 : -1; m.rotation.set(0, f > 0 ? 0 : Math.PI, 0);
    if (q.kind === "hatchet" || q.kind === "oil") m.rotation.z = -now * 18 * f; if (q.kind === "club") { m.rotation.y = now * 20; }
    if (q.kind === "bolt" && (frameNo & 1) === 0) spawnP(x, y, z, 0, 0, 0, .25, "#fff3a8", 8, 0, 0, 1);
    if (q.kind === "spore" && (frameNo & 3) === 0) spawnP(x, y, z, 0, 10, 0, .5, "#9cf27a", 6, 0, 0, .6);
    if (q.refl && (frameNo & 1) === 0) spawnP(x, y, z, 0, 0, 0, .3, "#fff3a8", 9, 0, 0, 1);
    if (q.kind === "club" && (frameNo & 1) === 0) spawnP(x, y, z, 0, 20, 0, .35, "#ff6a1f", 9, 0, 0, 1); }
  // 바닥 효과: 불 장판·빙판
  let ii = 0;
  for (const h of S.hz) {
    if (h.kind === "fire") { if ((frameNo & 1) === 0) spawnP(h.x + (Math.random() - .5) * h.r * 1.4, 2, h.z + (Math.random() - .5) * h.r, (Math.random() - .5) * 10, 50 + Math.random() * 40, 0, .5, Math.random() < .5 ? "#ff6a1f" : "#ffd23f", 9, 2, -30, 1); }
    if ((h.kind === "ice" || h.kind === "icepatch") && ii < iceDecals.length) { const m = iceDecals[ii++]; m.visible = true;
      if (h.kind === "ice") { m.position.set((h.x0 + h.x1) / 2, .25, -(h.z0 + h.z1) / 2); m.scale.set(h.x1 - h.x0, 1, h.z1 - h.z0); m.material.opacity = .5; }
      else { const k = Math.min(1, h.t / .6), f = h.life - h.t < 1 ? (h.life - h.t) : 1; m.position.set(h.x, .25, -h.z); m.scale.set(h.r * 2 * k, 1, h.r * 1.6 * k); m.material.opacity = .6 * f; } }
  }
  for (; ii < iceDecals.length; ii++) iceDecals[ii].visible = false;
  // 쓰러지는 나무
  for (const f of S.fl) if (f.k === "tree") { let m = fallTrees.get(f.id); if (!m) { m = getProp("tree"); fallTrees.set(f.id, m); m.position.set(f.x + f.dir * 0, 0, 160); m.rotation.set(0, 0, 0); }
    const k = (simT - (f.at - 1)) / 1; m.position.set(f.x, 0, -150);
    if (k < 1) { m.rotation.x = Math.sin(now * 30) * .02 + k * .1; } else { const u = Math.min(1, (simT - f.at) / .25); m.rotation.x = .1 + (Math.PI / 2 - .1) * u * u; if (simT - f.at > 2) m.position.y = -(simT - f.at - 2) * 60; } }
  for (const [id, m] of fallTrees) if (!S.fl.some(f => f.id === id)) { freeProp(m); fallTrees.delete(id); }
  for (const [id, m] of propObjs) if (!seen.has(id)) { freeProp(m); propObjs.delete(id); }
}
function syncTele(S) {
  for (const k in telePool) for (const m of telePool[k]) m.visible = false;
  for (const tl of S.tele) {
    if (tl.minor && tl.shape === "rect") continue;   // 졸개 휘두르기는 몸짓(들어 올림) + 머리 위 '!' 로만
    if (tl.done && tl.icicle) continue;
    const k = Math.max(0, Math.min(1, (simT - tl.t0) / Math.max(.01, tl.hitAt - tl.t0))), act = simT >= tl.hitAt;
    const col = TELE_C[tl.col] || TELE_C.def, a = act ? .5 : 1;
    if (tl.shape === "circle") { const m = takeP(telePool.disc); m.position.set(tl.x, .7, -tl.z); m.scale.set(tl.r, 1, tl.r); setTM(m, col, k, a, 0); if (tl.own === "p") m.material.uniforms.uC.value.set("#ff8a3d"); }
    else if (tl.shape === "rect") { const m = takeP(telePool.quad); m.position.set((tl.x0 + tl.x1) / 2, .7, -(tl.z0 + tl.z1) / 2); m.scale.set(tl.x1 - tl.x0, 1, tl.z1 - tl.z0); setTM(m, col, k, a, tl.dotted ? 2 : 1); if (tl.dotted) { m.scale.z = 18; setTM(m, col, k, a, 2); } }
    else if (tl.shape === "lane") { for (const l of tl.lanes) { const m = takeP(telePool.quad); const z0 = [8, 43, 78][l], z1 = [43, 78, 112][l]; m.position.set((tl.x0 + tl.x1) / 2, .7, -(z0 + z1) / 2); m.scale.set(tl.x1 - tl.x0, 1, z1 - z0 - 2); setTM(m, "#ff7a1f", Math.min(1, k * 1.15), act ? .9 : 1.25, 1); } }
    else if (tl.shape === "fan") { const m = takeP(telePool.fan); m.position.set(tl.x, .7, -tl.z); m.scale.set(tl.r, 1, tl.r); m.rotation.y = tl.f > 0 ? 0 : Math.PI; setTM(m, col, k, a, 0); }
    else if (tl.shape === "line") { for (let i = 0; i + 1 < tl.pts.length; i++) { const m = takeP(telePool.quad), A = tl.pts[i], B = tl.pts[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz); m.position.set((A[0] + B[0]) / 2, .7, -(A[1] + B[1]) / 2); m.scale.set(L, 1, tl.w * 2); setTM(m, "#9ff0ff", k, act ? .4 : 1, 2); m.rotation.y = Math.atan2(dz, dx); m.scale.z = tl.w * 2.4; } }
  }
  // 거울 마녀 빔 (쏘는 동안)
  for (const m of beamMesh) m.visible = false;
  const b = S.boss; if (b && b.type === "witch" && b.st === "beamF" && b.tl) { const pts = b.tl.pts; for (let i = 0; i + 1 < pts.length && i < 4; i++) { const m = beamMesh[i]; m.visible = true; const A = pts[i], B = pts[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz); m.position.set((A[0] + B[0]) / 2, 36, -(A[1] + B[1]) / 2); m.rotation.y = Math.atan2(dz, dx); m.scale.set(L, 1 + Math.sin(now * 60) * .3, 1); m.material.opacity = .9; if ((frameNo & 1) === 0) spawnP(A[0] + dx * Math.random(), 36, A[1] + dz * Math.random(), 0, 20, 0, .4, "#ffffff", 7, 1, 0, 1); } }
  // 가마 불길(줄 전체)
  for (const m of bigFire) m.visible = false;
  if (b && b.type === "kiln") { let fi = 0; for (const tl of S.tele) if (tl.shape === "lane" && simT >= tl.hitAt) for (const l of tl.lanes) { if (fi >= bigFire.length) break; const m = bigFire[fi++]; m.visible = true; const z0 = [8, 43, 78][l], z1 = [43, 78, 112][l]; const k = Math.min(1, (simT - tl.hitAt) / .12), f = Math.min(1, (tl.until - simT) / .2); m.position.set((tl.x0 + tl.x1) / 2, 30 * k, -(z0 + z1) / 2); m.scale.set(tl.x1 - tl.x0, 60 * k, z1 - z0 - 4); m.material.uniforms.uT.value = now; m.material.uniforms.uA.value = f;
      if ((frameNo & 1) === 0) for (let j = 0; j < 3; j++) spawnP(tl.x0 + Math.random() * (tl.x1 - tl.x0), 5, z0 + Math.random() * (z1 - z0), (Math.random() - .5) * 30, 120 + Math.random() * 80, 0, .6, Math.random() < .5 ? "#ff6a1f" : "#ffd23f", 12, 2, -40, 1); } }
}
function setTM(m, col, k, a, mode, keepRot) { const u = m.material.uniforms; u.uC.value.set(col); u.uK.value = k; u.uA.value = a; u.uMode.value = mode; u.uT.value = now; if (!keepRot && m.geometry !== fanGeo) m.rotation.y = 0; }
function syncSpells(S, alpha, px, py, pz) {
  const p = S.p;
  // ② 방벽
  const dm = S.sp.find(s => s.k === "dome");
  if (dm) { dome.visible = true; dome.position.set(px, 0, -pz); const inK = Math.min(1, dm.t / .15), outK = Math.min(1, (dm.life - dm.t) / .3); dome.scale.set(90 * (.6 + .4 * inK), 70 * (.6 + .4 * inK), 90 * .7 * (.6 + .4 * inK)); const u = dome.material.uniforms; u.uT.value = simT; u.uA.value = Math.min(inK, outK);
    dm.hits.slice(-4).forEach((h, i) => u.uHit.value[i].set(h.x, h.y, -h.z, h.t)); if ((frameNo & 3) === 0) spawnP(px + (Math.random() - .5) * 150, 70 + Math.random() * 20, pz + (Math.random() - .5) * 90, 0, -20, 0, 1.2, "#fff3a8", 5, 2, 0, 1, 0); }
  else dome.visible = false;
  // ③ 깃털 폭풍
  let fi = 0; for (const r of ribbons) r.visible = false;
  for (const s of S.sp) if (s.k === "feather") {
    const k = s.t / s.life, reach = Math.min(1, s.t / .2) * 400;
    for (let i = 0; i < 24; i++) { const u = (i / 24 + s.t * 1.6) % 1, d = u * reach, a = u * 18 + i; M4.compose(V3.set(s.x0 + s.f * d, 30 + Math.sin(a) * 18, -(s.z + Math.cos(a) * 18)), Q.setFromEuler(E0.set(a, a * .7, a * 1.3)), V3b.setScalar(1.2 - k * .5)); featherI.setMatrixAt(fi++, M4); }
    ribbons.forEach((r, i) => { r.visible = true; r.position.set(s.x0 + s.f * 200, 22 + i * 14, -s.z + (i - 1) * 10); r.rotation.set(i * .9 + s.t * 6, s.f > 0 ? 0 : Math.PI, 0); r.material.uniforms.uT.value = s.t; r.material.uniforms.uA.value = Math.min(1, (s.life - s.t) / .15) * Math.min(1, s.t / .08); });
  }
  featherI.count = fi; featherI.instanceMatrix.needsUpdate = fi > 0;
  // ④ 새매
  const hk = S.sp.find(s => s.k === "hawk");
  if (hk) { hawk.root.visible = true; hawk.root.position.set(hk.x, hk.y, -hk.z); const f = Math.sin(now * 18); hawk.wR.rotation.x = -f * .8; hawk.wL.rotation.x = f * .8; hawk.root.rotation.y = hk.dive > 0 ? (hk.tgt && hk.tgt.x < hk.x ? Math.PI : 0) : (p.face > 0 ? -.3 : Math.PI + .3); hawk.root.rotation.z = hk.dive > 0 ? -.7 : Math.sin(now * 2) * .1; if (hk.life - hk.t < .3) hawk.root.scale.setScalar(Math.max(.01, (hk.life - hk.t) / .3)); else hawk.root.scale.setScalar(1.4); }
  else hawk.root.visible = false;
  // ⑤ 별똥비 불덩이
  for (const m of meteorBalls) m.visible = false; let mi = 0;
  for (const s of S.sp) if (s.k === "meteor") for (const d of s.drops) { const k = 1 - (d.at - simT) / .5; if (k < 0 || d.done || mi >= meteorBalls.length) continue; const m = meteorBalls[mi++]; m.visible = true; const sx = d.x - 160, sy = 320; m.position.set(lerp(sx, d.x, k), lerp(sy, 6, k), -d.z); spawnP(m.position.x, m.position.y, d.z, 0, 0, 0, .3, Math.random() < .5 ? "#ff6a1f" : "#ffd23f", 18, 4, -20, 1); }
  // ⑥ 사슬 번개 (꺾임점을 매 프레임 다시 뽑는다)
  const ch = S.sp.find(s => s.k === "chain");
  if (ch && ch.pts.length > 1) { const arr = boltMesh.geometry.attributes.position.array; let n = 0; const fwd = new THREE.Vector3(); cam.getWorldDirection(fwd);
    for (let i = 0; i + 1 < ch.pts.length; i++) { const A = ch.pts[i], B = ch.pts[i + 1]; let prev = null;
      for (let j = 0; j <= 11; j++) { const u = j / 11, jit = j === 0 || j === 11 ? 0 : 10; const x = lerp(A[0], B[0], u) + (Math.random() - .5) * jit, y = lerp(A[1], B[1], u) + (Math.random() - .5) * jit * 1.4, z = -(lerp(A[2], B[2], u) + (Math.random() - .5) * jit);
        if (prev) { const w = 2.4 * (1 - ch.t / ch.life) + .6; V3.set(x - prev[0], y - prev[1], z - prev[2]).cross(fwd).normalize().multiplyScalar(w);
          const q = [prev[0] - V3.x, prev[1] - V3.y, prev[2] - V3.z, prev[0] + V3.x, prev[1] + V3.y, prev[2] + V3.z, x + V3.x, y + V3.y, z + V3.z, x - V3.x, y - V3.y, z - V3.z];
          arr.set([q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], q[0], q[1], q[2], q[6], q[7], q[8], q[9], q[10], q[11]], n); n += 18; }
        prev = [x, y, z]; } }
    boltMesh.geometry.setDrawRange(0, n / 3); boltMesh.geometry.attributes.position.updateRange.offset = 0; boltMesh.geometry.attributes.position.updateRange.count = n; boltMesh.geometry.attributes.position.needsUpdate = true; boltMesh.visible = true;
    boltMesh.material.color.set(frameNo & 1 ? "#ffffff" : "#c8a8ff"); }
  else boltMesh.visible = false;
  // ⑦ 불고리
  const nv = S.sp.find(s => s.k === "nova");
  if (nv) { novaRing.visible = true; const k = Math.min(1, nv.t / .4); novaRing.position.set(nv.x, 2, -nv.z); novaRing.scale.set(160 * (1 - Math.pow(1 - k, 3)), 1, 160 * (1 - Math.pow(1 - k, 3)) * .85); novaRing.material.uniforms.uA.value = 1 - Math.max(0, (nv.t - .35) / .35); novaRing.material.uniforms.uT.value = simT; }
  else novaRing.visible = false;
  // ⑧ 덩굴
  let vi = 0; const rt = S.sp.find(s => s.k === "roots");
  if (rt) for (const e of S.en) { if (e.dead || !(e.root > 0) || vi + 3 > 30) continue; const g = Math.min(1, (3 - e.root + .01) / .35) * Math.min(1, e.root / .3); for (let j = 0; j < 3; j++) { const a = j * 2.1 + e.id; M4.compose(V3.set(e.x + Math.cos(a) * 6, 0, -(e.z + Math.sin(a) * 6)), Q.setFromEuler(E0.set(Math.sin(now * 3 + j) * .1, a + now * .6, 0)), V3b.set(g * (e.boss ? 2.2 : 1), g * (e.boss ? 2.6 : 1.1) * (1 + Math.sin(now * 5 + j) * .06), g * (e.boss ? 2.2 : 1))); vineI.setMatrixAt(vi++, M4); }
    if ((frameNo & 7) === 0) spawnP(e.x, 4, e.z, 0, 20, 0, .8, "#5b3a8c", 12, 4, 0, .3); }
  vineI.count = vi; vineI.instanceMatrix.needsUpdate = vi > 0;
}

// ───────── 판 사건 → 효과 ─────────
G3D.fx = (S, list, nojuice) => {
  if (!R || !S) return;
  for (const e of list) {
    const t = e.t;
    if (t === "hit") {
      const c = e.elem ? ELEM[e.elem] : null, big = e.crit || e.boss;
      if (!nojuice) burst(e.x, e.y, e.z, big ? 14 : 7, { c1: c ? c[0] : "#fff6d0", c2: c ? c[1] : "#ffb03a", sp: big ? 200 : 140, up: 60, life: .35, s0: big ? 9 : 7, s1: 0, g: 200 });
      if (e.crit && !nojuice) { ring(e.x, 4, e.z, "#ffd23f", 8, 46, .28, .9); light(e.x, e.y, e.z, "#ffc070", 9000, .1); }
    }
    else if (t === "swing") { const p = S.p; if (nojuice) continue; const m = takeP(arcs), f = p.face; m.position.set(p.x + f * 14, (e.j ? p.y : 0) + 30, -p.z + 4); const c = e.c | 0; m.rotation.set(0, f > 0 ? 0 : Math.PI, (c % 2 ? .9 : -.6) + (e.last ? -1.2 : 0)); m.scale.set(e.last ? 1.5 : 1.15, e.last ? 1.5 : 1.15, 1); m.material.uniforms.uC.value.set(S.hero === "iron" ? "#ffd8a0" : S.hero === "gale" ? "#c8ffe0" : "#d8c8ff"); m.userData.t0 = now; }
    else if (t === "die") { burst(e.x, (e.y || 0) + 20, e.z, e.boss ? 80 : 16, { c1: "#2a2020", c2: "#ff8a3d", sp: e.boss ? 260 : 120, up: 120, life: .7, s0: e.boss ? 16 : 9, s1: 2, g: 200, add: .3 }); if (e.boss) { ring(e.x, 3, e.z, "#ffd23f", 20, 260, .8, 1); light(e.x, 60, e.z, "#ffd080", 30000, .5); } }
    else if (t === "boom") { const c = ELEM[e.elem] || ELEM.fire; ring(e.x, 2, e.z, c[1], 8, e.r * 1.4, .35, 1); burst(e.x, 6, e.z, e.meteor ? 15 : 12, { c1: c[0], c2: c[1], sp: 180, up: 160, life: .55, s0: 12, s1: 2, g: 260 }); burst(e.x, 10, e.z, 4, { c1: "#3a2a22", sp: 40, up: 60, life: .6, s0: 16, s1: 26, g: -30, add: 0, drag: .8 }); light(e.x, 30, e.z, c[0], 14000, .12);
      const sc = takeP(scorch); sc.position.set(e.x, .3, -e.z); sc.scale.set(e.r * .9, 1, e.r * .7); sc.userData = { t0: simT, life: 3 }; }
    else if (t === "spell") {
      const p = S.p;
      if (e.sp === "quake") { for (let i = 0; i < 12; i++) { const m = takeP(slabs); const d = 30 + (i >> 1) * 46 + (i & 1) * 20; m.position.set(e.x + e.f * d, -20, -(e.z + (i & 1 ? 22 : -22) * (.4 + Math.random() * .4))); m.rotation.set((Math.random() - .5) * .5, Math.random() * 3, (Math.random() - .5) * .5); m.userData = { t0: simT + d / 700 }; }
        for (let i = 0; i < 40; i++) { const d = Math.random() * 280; spawnP(e.x + e.f * d, 2, e.z + (Math.random() - .5) * 70, e.f * 40, 120 + Math.random() * 140, (Math.random() - .5) * 40, .7, Math.random() < .5 ? "#c08a4a" : "#6b4a2b", 8, 3, 500, 0, 0); } }
      if (e.sp === "nova") { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283; spawnP(e.x + Math.cos(a) * 20, 6, e.z + Math.sin(a) * 16, Math.cos(a) * 400, 60 + Math.random() * 80, Math.sin(a) * 320, .45, Math.random() < .5 ? "#ff6a1f" : "#ffd23f", 13, 2, 100, 1, .9); } light(e.x, 30, e.z, "#ff8a3d", 26000, .35); }
      if (e.sp === "rampart") { burst(p.x, 50, p.z, 30, { c1: "#fff3a8", c2: "#ffc94d", sp: 110, up: 40, life: 1.1, s0: 6, s1: 1, g: 20 }); light(p.x, 60, p.z, "#fff0b0", 12000, .3); }
      if (e.sp === "feather") { for (let i = 0; i < 10; i++) spawnP(e.x, 30, e.z, e.f * (300 + Math.random() * 300), (Math.random() - .5) * 60, (Math.random() - .5) * 60, .5, "#e8fff3", 5, 1, 0, 1, .5); }
      if (e.sp === "hawk") { ring(p.x, 60, p.z, "#9cf2c0", 6, 40, .4, .9); burst(p.x, 90, p.z, 12, { c1: "#e8fff3", c2: "#9a6a42", sp: 80, up: 40, life: .7, s0: 6, s1: 3, g: 120, add: .2 }); }
      if (e.sp === "chain") { const ch = S.sp.find(s => s.k === "chain"); if (ch) for (const q of ch.pts.slice(1)) { light(q[0], q[1], q[2], "#c8a8ff", 12000, .1); burst(q[0], q[1], q[2], 6, { c1: "#ffffff", c2: "#b48cff", sp: 160, up: 40, life: .3, s0: 5, s1: 0, g: 0 }); } }
      if (e.sp === "roots") { for (const s of S.en) if (!s.dead && s.root > 0) burst(s.x, 4, s.z, 6, { c1: "#5b3a8c", c2: "#1a1026", sp: 40, up: 40, life: .8, s0: 14, s1: 4, g: 0, add: .2 }); }
    }
    else if (t === "cast") { const p = S.p, c = ELEM[e.elem] || ELEM.light; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; spawnP(p.x + Math.cos(a) * 26, 2, p.z + Math.sin(a) * 18, -Math.cos(a) * 40, 90, -Math.sin(a) * 30, .45, c[i % 2], 7, 1, 0, 1); } light(p.x, 50, p.z, c[0], 8000, .25); }
    else if (t === "hurt") { if (!nojuice) camShake = Math.max(camShake, .16); burst(e.x, e.y, e.z, 8, { c1: "#ff4a4a", c2: "#ffffff", sp: 120, up: 40, life: .3, s0: 6, s1: 0, g: 100 }); }
    else if (t === "blow") { const e2 = S.en.find(q => q.id === e.id); if (e2 && !nojuice) { ring(e2.x, 30, e2.z, "#fff0c0", 6, 54, .22, .9); burst(e2.x, 4, e2.z, 10, { c1: "#9a8a7a", sp: 90, up: 40, life: .45, s0: 12, s1: 18, g: 0, add: 0, drag: .8 }); camShake = Math.max(camShake, .1); } }
    else if (t === "juggle") { const e2 = S.en.find(q => q.id === e.id); if (e2 && !nojuice) burst(e2.x, e2.y + 20, e2.z, 6, { c1: "#ffffff", c2: "#ffd23f", sp: 160, up: 60, life: .25, s0: 6, s1: 0, g: 0 }); }
    else if (t === "guardbreak") { burst(e.x, e.y, e.z, 20, { c1: "#ffd23f", c2: "#ffffff", sp: 240, up: 80, life: .4, s0: 7, s1: 0, g: 200 }); ring(e.x, e.y, e.z, "#ffd23f", 6, 50, .3, 1); }
    else if (t === "ting" || t === "perfect" || t === "blocked") { burst(e.x, e.y || 34, e.z, t === "perfect" ? 18 : 8, { c1: "#ffffff", c2: "#ffe080", sp: 220, up: 30, life: .22, s0: 5, s1: 0, g: 0 }); if (t === "perfect") { ring(e.x, e.y || 34, e.z, "#ffffff", 4, 40, .25, 1); light(e.x, 40, e.z, "#ffffff", 9000, .1); } }
    else if (t === "prop") { const c = e.kind === "chest" ? ["#e0b040", "#8a5a32"] : ["#b8743a", "#7a4a22"]; burst(e.x, 14, e.z, e.broke ? 14 : 5, { c1: c[0], c2: c[1], sp: 140, up: 160, life: .6, s0: 7, s1: 4, g: 600, add: 0 }); }
    else if (t === "mirror") { burst(e.x, 40, e.z, e.broke ? 30 : 10, { c1: "#bff4ff", c2: "#ffffff", sp: 220, up: 120, life: .6, s0: 7, s1: 2, g: 400 }); light(e.x, 40, e.z, "#9ff0ff", 12000, .12); }
    else if (t === "treefall") { burst(e.x, 4, 60, 40, { c1: "#ff8a3d", c2: "#3a2a22", sp: 60, up: 140, life: .7, s0: 14, s1: 4, g: 200, add: .5, zs: 2.4, jit: 40 }); camShake = Math.max(camShake, .18); for (let z = 10; z < 120; z += 18) spawnP(e.x, 4, z, (Math.random() - .5) * 80, 60, 0, .6, "#ffd23f", 10, 2, 200, 1); }
    else if (t === "slam") { ring(e.x, 3, e.z, "#ff6a1f", 10, 120, .4, 1); burst(e.x, 4, e.z, 24, { c1: "#c08a4a", c2: "#ff8a3d", sp: 200, up: 200, life: .6, s0: 10, s1: 3, g: 600, add: .3 }); light(e.x, 20, e.z, "#ff8a3d", 15000, .15); }
    else if (t === "icicle") { burst(e.x, 6, e.z, 14, { c1: "#bff4ff", c2: "#ffffff", sp: 160, up: 140, life: .5, s0: 6, s1: 2, g: 500 }); ring(e.x, 2, e.z, "#bff4ff", 6, 40, .3, .8); }
    else if (t === "shatter") { burst(e.x, 40, e.z, 26, { c1: "#bff4ff", c2: "#7fe3ff", sp: 240, up: 100, life: .6, s0: 8, s1: 2, g: 300 }); }
    else if (t === "vanish" || t === "appear" || t === "split") { const b = S.boss; const x = e.x ?? (b && b.x), z = e.z ?? (b && b.z); if (x != null) burst(x, 40, z, 24, { c1: "#bff4ff", c2: "#8a5cff", sp: 120, up: 60, life: .6, s0: 9, s1: 0, g: 0 }); }
    else if (t === "pop") { burst(e.x, 4, e.z, 18, { c1: "#e8f8ff", c2: "#8aa0b0", sp: 150, up: 200, life: .5, s0: 8, s1: 3, g: 600, add: .2 }); }
    else if (t === "blink") { for (let i = 0; i < 16; i++) { const u = i / 16; spawnP(lerp(e.x0, e.x1, u), 20 + Math.random() * 30, e.z, 0, 20, 0, .5, i % 2 ? "#fff3a8" : "#b48cff", 9, 0, 0, 1); } ring(e.x1, 30, e.z, "#fff3a8", 4, 30, .2, 1); }
    else if (t === "roll") { const p = S.p; burst(p.x, 4, p.z, 8, { c1: "#9cf2c0", c2: "#e8fff3", sp: 80, up: 30, life: .4, s0: 6, s1: 2, g: 0 }); }
    else if (t === "lvl") { const p = S.p; for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283; spawnP(p.x + Math.cos(a) * 20, 4 + i * 2, p.z + Math.sin(a) * 14, 0, 60, 0, 1, i % 2 ? "#ffd23f" : "#ffffff", 7, 2, 0, 1); } light(p.x, 40, p.z, "#ffe080", 12000, .5); }
    else if (t === "potion") { const p = S.p, c = e.kind === "blue" ? "#5aa8ff" : "#ff5a6a"; for (let i = 0; i < 14; i++) spawnP(p.x + (Math.random() - .5) * 30, 5, p.z + (Math.random() - .5) * 16, 0, 70 + Math.random() * 40, 0, .7, c, 7, 1, 0, 1); }
    else if (t === "reflect") { burst(e.x, e.y, e.z, 8, { c1: "#fff3a8", c2: "#ffffff", sp: 120, up: 20, life: .25, s0: 6, s1: 0, g: 0 }); }
    else if (t === "hawkhit") { ring(e.x, e.y, e.z, "#9cf2c0", 6, 34, .25, 1); burst(e.x, e.y, e.z, 6, { c1: "#e8fff3", c2: "#9a6a42", sp: 100, up: 30, life: .5, s0: 5, s1: 2, g: 150, add: .3 }); }
    else if (t === "land" && e.e) { burst(e.x, 2, e.z, 6, { c1: "#8a7a6a", sp: 60, up: 30, life: .4, s0: 10, s1: 16, g: 0, add: 0, drag: .8 }); }
    else if (t === "bossdie") { shard = { t0: simT, x: e.x, z: e.z }; light(e.x, 60, e.z, "#ffd080", 30000, .6); }
    else if (t === "pump") { }
  }
};

// ───────── 메뉴(모닥불) 장면 ─────────
let MENU_POS = [[-130, 0, 30], [0, 0, 30], [130, 0, 30]];
const FIRE = [0, 0, -150];
function renderMenu(dt) {
  simT = now;
  const hs = G3D.menuHeroes || [], sel = G3D.menuSel;
  setCam(0, 0); setMenuCam();
  hs.forEach((h, i) => { const P = MENU_POS[i], on = sel === h; const z = P[2] + (on ? 14 : 0);
    const d = syncDoll("m" + h, h, P[0], 0, z, 1, on ? "atk" : "idle", on ? (now * .8) % 1.6 : 0, { face: 1, hero: h, combo: on ? Math.floor(now * .8 / 1.6) % HERO_N[h] : 0, dur: .7, moving: false }, dt);
    d.root.rotation.y = -Math.PI / 2 + .55 - P[0] * .0022; d.root.scale.setScalar(on ? 1.12 : 1);
    shadow(P[0], z, 17, 1); });
  for (const [id, L] of live) if (L.seen !== frameNo) { freeDoll(L.d); live.delete(id); }
  // 모닥불 입자 + 불빛
  for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, rr = Math.random() * 12; spawnP(FIRE[0] + Math.cos(a) * rr, 4, -FIRE[2] + Math.sin(a) * rr * .6, -Math.cos(a) * 8, 50 + Math.random() * 50, 0, .55 + Math.random() * .4, Math.random() < .55 ? "#ff5a1a" : Math.random() < .5 ? "#ff9a2a" : "#ffd060", 11, 1, -40, 1); }
  if ((frameNo & 3) === 0) spawnP(FIRE[0] + (Math.random() - .5) * 8, 20, -FIRE[2], (Math.random() - .5) * 30, 90 + Math.random() * 60, 0, 1.4, "#ffc060", 3, 1, 10, 1);
  if ((frameNo & 15) === 0) spawnP(FIRE[0], 50, -FIRE[2], (Math.random() - .5) * 16, 40, 0, 2.4, "#2a2026", 14, 40, -4, 0, .2);
  const L0 = PL[0]; L0.position.set(FIRE[0], 26, FIRE[2]); L0.color.set("#ff9a50"); L0.intensity = 16000 + Math.sin(now * 13) * 2000 + Math.sin(now * 7) * 2000; L0.userData = { t0: now, life: 1e9, I: L0.intensity };
  shadI.count = shadN; shadI.instanceMatrix.needsUpdate = true;
  flushParticles();
  R.render(scene, cam);
}
const HERO_N = { iron: 3, gale: 4, star: 2 };
// 카드 가운데(화면 x)에 맞춰 영웅 셋을 세운다 — 발이 화면 높이 fy 쯤
G3D.menuLayout = (xs, fy) => { setMenuCam(); xs.forEach((sx, i) => { V3.set(sx / W * 2 - 1, -(fy * 2 - 1), .5).unproject(cam); V3.sub(cam.position).normalize(); const t = -cam.position.y / V3.y; MENU_POS[i] = [cam.position.x + V3.x * t, 0, -(cam.position.z + V3.z * t)]; }); };
function setMenuCam() { cam.position.set(0, 120, 330); cam.lookAt(0, 46, -40); cam.updateMatrixWorld(); }
G3D.menuPos = i => { const P = MENU_POS[i]; cam.updateMatrixWorld(); V3.set(P[0], 30, -P[2]).project(cam); return { x: (V3.x + 1) / 2 * W, y: (1 - V3.y) / 2 * H }; };

// ───────── 셰이더 미리 만들기 (G038 교훈: 판 중 첫 컴파일 끊김 방지) ─────────
G3D.warmUp = () => {
  if (!R) return 0;
  const t0 = performance.now(), keep = [];
  const types = ["iron", "gale", "star", "goblin", "hound", "shroom", "armor", "bat", "mole", "kiln", "witch"];
  for (const ty of types) { const d = getDoll(ty); d.root.position.set(0, 0, -60); keep.push(d); if (ty === "kiln" || ty === "witch") bossFx(d, { type: ty, ph: 1, back: 0, st: "float", stT: 0, dead: true }, 0, 0, 60, .016); }
  { const g = new THREE.Mesh(mirrorGeo || (mirrorGeo = new THREE.PlaneGeometry(38, 68)), mirrorMat()); g.userData.k = "mglass"; g.frustumCulled = false; scene.add(g); g.position.set(0, 40, -60); g.visible = true; (propPools.mglass || (propPools.mglass = [])).push(g); keepGlass = g; }
  const props = Object.keys(PROP_GEO).map(k => { const m = getProp(k); m.position.set(0, 0, -60); return m; });
  for (const k in telePool) for (const m of telePool[k]) m.visible = true;
  for (const pool of [scorch, iceDecals, rings, slabs, arcs, beamMesh, bigFire, meteorBalls]) for (const m of pool) m.visible = true;
  dome.visible = true; novaRing.visible = true; boltMesh.visible = true; shardM.visible = true; boltMesh.geometry.setDrawRange(0, 6); featherI.count = 1; vineI.count = 1; hawk.root.visible = true; ribbons.forEach(r => r.visible = true);
  const kinds = ["forest", "mine"], cur = envKind;
  for (const k of kinds) { buildEnv(k, 600); R.compile(scene, cam); }
  buildEnv(cur === "forest" || cur === "mine" ? cur : "menu", envLen || 2600); stageKey = cur === "menu" ? "menu" : "";
  R.compile(scene, cam); R.render(scene, cam);
  for (const k in telePool) for (const m of telePool[k]) m.visible = false;
  for (const pool of [scorch, iceDecals, rings, slabs, arcs, beamMesh, bigFire, meteorBalls]) for (const m of pool) m.visible = false;
  dome.visible = false; novaRing.visible = false; boltMesh.visible = false; shardM.visible = false; featherI.count = 0; vineI.count = 0; hawk.root.visible = false; ribbons.forEach(r => r.visible = false);
  for (const d of keep) freeDoll(d); for (const m of props) freeProp(m); if (keepGlass) keepGlass.visible = false;
  return performance.now() - t0;
};

// ───────── 초상(영웅 카드·보스 실루엣) — 같은 렌더러로 한 번 그려 2D 캔버스로 옮긴다 ─────────
G3D.portrait = (type, w, h, sil) => {
  if (!R) return null;
  const sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, w / h, 10, 2000);
  sc.add(new THREE.HemisphereLight("#fff0e0", "#405060", 1.5)); const dl = new THREE.DirectionalLight("#ffffff", 2.4); dl.position.set(-100, 200, 300); sc.add(dl);
  const d = makeDoll(type); scene.remove(d.root); sc.add(d.root); d.root.position.set(0, 0, 0); d.root.rotation.y = -.55;
  pose(d, type === "kiln" ? "slamW" : type === "witch" ? "beamW" : "idle", .5, { face: 1, hero: type, dt: 1 });
  if (sil) { const bm = new THREE.MeshBasicMaterial({ color: "#000000" }); d.root.traverse(o => { if (o.isMesh) o.material = bm; }); }
  d.root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(d.root), ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const fit = Math.max(sz.y, sz.x * h / w) * .56 / Math.tan(13 * Math.PI / 180);
  c.position.set(ctr.x + fit * .12, ctr.y + sz.y * .06, ctr.z + fit); c.lookAt(ctr.x, ctr.y, ctr.z);
  const old = R.getSize(new THREE.Vector2()), oldPR = R.getPixelRatio(), oc = R.getClearColor(new THREE.Color());
  R.setPixelRatio(1); R.setSize(w, h, false); R.setClearColor(sil ? 0xffffff : 0x000000, 1);
  R.render(sc, c);
  const out = document.createElement("canvas"); out.width = w; out.height = h; const x = out.getContext("2d"); x.drawImage(R.domElement, 0, 0, w, h);
  // 배경을 투명으로: 그림자 그림은 밝기 → 투명도, 컬러 그림은 검은 배경 → 투명
  const im = x.getImageData(0, 0, w, h), D = im.data;
  for (let i = 0; i < D.length; i += 4) { const r = D[i], g = D[i + 1], b = D[i + 2];
    if (sil) { const a = 255 - (r + g + b) / 3; D[i] = 18; D[i + 1] = 10; D[i + 2] = 24; D[i + 3] = a; }
    else if (r + g + b < 6) D[i + 3] = 0; }
  x.putImageData(im, 0, 0);
  R.setPixelRatio(oldPR); R.setSize(old.x, old.y, false); R.setClearColor(oc, 1);
  d.root.traverse(o => { if (o.isMesh && o.material && o.material.dispose && sil) o.material.dispose(); });
  return out.toDataURL();
};
G3D.shake = s => { camShake = Math.max(camShake, Math.min(.5, s)); };
window.G3D = G3D;
