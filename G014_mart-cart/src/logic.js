/* G014 명절 마트 카트 — 규칙·물리·봇 (DOM 없음: 브라우저·Worker·node 공용)
   고정 시간 간격 1/120초, 시드 고정 난수 → 같은 레벨·같은 입력 = 같은 결과 */
var MART = (function () {
  "use strict";
  const DT = 1 / 120;
  const P = {
    VMAX: 230, LOAD_SLOW: 0.03, LOAD_SLOW_MAX: 0.24, ACC: 460, COAST: 220, BRAKE: 900, REV_MAX: 100,
    TURN: 4.2, TURN_LOAD: 0.25, LAT_LOW: 12, LAT_HIGH: 3, LAT_WET: 1, LOW_R: 0.6, HIGH_R: 0.7,
    REST: 0.35, HIT_KEEP: 0.6, SPILL1: 160, SPILL2: 205, BOOST: 1.25, BOOST_T: 3, BOOST_MAX: 2, BOOST_CD: 8,
    CART_R: 14, CART_OFF: 6, PICK_R: 40, FLOOR_PICK_R: 30, CUST_R: 12, CUST_V: 50, SPIN_T: 0.8,
    MAX_LOAD_DRAW: 8, CART_M: 20, MARKS: 120, PARTS: 300, STAR3_DMG: 3000, SLIDE_SPILL: 130, SLIDE_GAP: 0.6,
  };
  // ── 마트 한 곳 (통로 6줄 + 가운데 가로 통로 + 계산대 3곳)
  const W = 1200, H = 2960, WALL = 32, IW = 46, AWD = 151;
  const IX = [0, 1, 2, 3, 4].map(c => WALL + AWD + c * (IW + AWD));            // 섬 진열대 왼쪽 x
  const AX = [0, 1, 2, 3, 4, 5].map(a => WALL + AWD / 2 + a * (IW + AWD));     // 통로 가운데 x
  const UP = [180, 1360], DN = [1520, 2500];                                      // 위 블록·아래 블록 y
  const CY = [106, 1440, 2580];                                                  // 가로 통로 가운데 y (위·가운데·앞)
  const CK = { y: 2660, h: 110, bar: 2710, trig: 2725, ty: 2740, rail: 560 };   // 계산대 줄
  const START = { x: 300, y: 2850, a: -Math.PI / 2 };

  const CAT = { fresh: 0, drink: 1, meat: 2, snack: 3, can: 4, grain: 5, home: 6, sauce: 7, wall: 8, counter: 9 };
  function R(x, y, w, h, cat) { return { x, y, w, h, cat }; }
  const SOLIDS = [
    R(0, 0, W, WALL, "fresh"), R(0, WALL, WALL, CK.y - WALL, "drink"), R(W - WALL, WALL, WALL, CK.y - WALL, "meat"),
    R(0, CK.y, 16, H - CK.y, "wall"), R(W - 16, CK.y, 16, H - CK.y, "wall"), R(0, H - 20, W, 20, "wall"),
    R(CK.rail, CK.y, 14, H - CK.y, "wall"),                                       // 입구 난간 (계산대를 안 거치고 못 나가게)
    R(574, CK.y, 40, CK.h, "counter"), R(744, CK.y, 40, CK.h, "counter"), R(914, CK.y, 40, CK.h, "counter"), R(1084, CK.y, 100, CK.h, "counter"),
  ];
  const ISL_CAT = [["snack", "can", "grain", "home", "sauce"], ["can", "sauce", "snack", "grain", "home"]];
  for (let c = 0; c < 5; c++) { SOLIDS.push(R(IX[c], UP[0], IW, UP[1] - UP[0], ISL_CAT[0][c])); SOLIDS.push(R(IX[c], DN[0], IW, DN[1] - DN[0], ISL_CAT[1][c])); }
  const LANES = [R(614, CK.y, 130, CK.h), R(784, CK.y, 130, CK.h), R(954, CK.y, 130, CK.h)];
  const BARS = LANES.map(l => R(l.x, CK.bar, l.w, 8, "bar"));
  const LANE_TRIG = LANES.map(l => ({ x: l.x + 12, y: CK.trig, w: l.w - 24, h: 30 }));

  const ITEMS = {
    apple: { e: "🍎", n: "사과", p: 9900 }, pear: { e: "🍐", n: "배", p: 12900 }, meat: { e: "🥩", n: "갈비", p: 39800 },
    soy: { e: "🍶", n: "간장", p: 6500 }, fish: { e: "🐟", n: "조기", p: 15900 }, chestnut: { e: "🌰", n: "밤", p: 7900 },
    rice: { e: "🍚", n: "쌀", p: 29900 }, egg: { e: "🥚", n: "계란", p: 7480 }, cabbage: { e: "🥬", n: "배추", p: 4980 },
    sweet: { e: "🍠", n: "고구마", p: 5980 }, mush: { e: "🍄", n: "버섯", p: 3980 }, juice: { e: "🧃", n: "식혜", p: 4500 },
  };
  const TOWER = {
    can: { e: "🥫", n: "참치캔", price: 1000, r: 5.5, m: 1, fric: 2, slow: 0.93 },
    orange: { e: "🍊", n: "귤", price: 500, r: 4.5, m: 0.6, fric: 0.8, slow: 0.96 },
    gift: { e: "🎁", n: "선물세트", price: 5000, r: 7, m: 7, fric: 4, slow: 0.6 },
  };

  // 진열대 자리: 면 + 위치 → {x,y,nx,ny} (n = 통로 쪽)
  function spot(face, v) {
    if (face === "T") return { x: v, y: WALL, nx: 0, ny: 1 };
    if (face === "W") return { x: WALL, y: v, nx: 1, ny: 0 };
    if (face === "E") return { x: W - WALL, y: v, nx: -1, ny: 0 };
    const c = +face[0], side = face[1];
    return side === "L" ? { x: IX[c], y: v, nx: -1, ny: 0 } : { x: IX[c] + IW, y: v, nx: 1, ny: 0 };
  }
  const wallSpot = s => (s.ny === 1 || s.x <= WALL || s.x >= W - WALL);

  /* 레벨 — 새 규칙 하나씩. items: [종류, 면, 위치] · towers: [종류, x, y] · new: 처음 나오는 것 */
  const LEVELS = [
    { n: 1, limit: 38, s2: 31.9, s3: 25.7, chaos: 15, route: 24, human: 0.98, expert3: 0.70, cust: 0, seed: 101, nw: "drive",
      items: [["apple","1R",850],["meat","4L",1150],["soy","2R",2190]], towers: [["can",404,2602],["can",898,1115]] },
    { n: 2, limit: 50.5, s2: 42.1, s3: 33.6, chaos: 20, route: 32, human: 0.95, expert3: 0.65, cust: 2, seed: 202, nw: "cust",
      items: [["meat","1L",1590],["mush","2R",1150],["pear","0L",700],["sweet","4L",250]], towers: [["can",802,88],["orange",198,78]] },
    { n: 3, limit: 61.4, s2: 51.7, s3: 41.9, chaos: 25, route: 40, human: 0.90, expert3: 0.60, cust: 3, seed: 303, nw: "spill",
      items: [["soy","E",850],["fish","2R",1740],["apple","0R",850],["pear","2L",250],["sweet","W",650]], towers: [["can",556,87],["orange",1137,208]] },
    { n: 4, limit: 58.5, s2: 51.8, s3: 45, chaos: 30, route: 44, human: 0.85, expert3: 0.55, cust: 4, seed: 404, nw: "wet",
      items: [["soy","0R",400],["apple","1R",850],["cabbage","0L",850],["pear","4R",700],["fish","W",2250]], towers: [["can",181,93],["orange",119,2112]], wet: [[440, 488, 120, 460], [620, 2520, 260, 120]] },
    { n: 5, limit: 74, s2: 63.1, s3: 52.2, chaos: 35, route: 50, human: 0.80, expert3: 0.50, cust: 5, seed: 505, nw: "taste",
      items: [["cabbage","4R",250],["soy","E",2250],["fish","1R",1000],["pear","0L",850],["juice","3L",550],["meat","2R",1740]], towers: [["can",187,1455],["orange",508,111]], wet: [[836, 334, 120, 436]], taste: [600, 1440] },
    { n: 6, limit: 70.8, s2: 63.8, s3: 56.8, chaos: 40, route: 54, human: 0.72, expert3: 0.45, cust: 6, seed: 606, nw: "egg",
      items: [["egg","E",450],["fish","W",2250],["apple","0L",700],["soy","4R",2440],["mush","1L",400],["rice","2R",1000]], towers: [["can",227,1449],["orange",590,1475],["can",198,82]], wet: [[250, 1574, 110, 435]], taste: [107, 1440] },
    { n: 7, limit: 76.2, s2: 63.6, s3: 51, chaos: 50, route: 62, human: 0.65, expert3: 0.40, cust: 7, seed: 707, nw: "shutter",
      items: [["chestnut","W",1450],["soy","3R",2190],["pear","1L",400],["mush","3L",2190],["egg","E",1900],["sweet","0R",1740],["fish","E",1000]], towers: [["orange",409,76]], wet: [[640, 334, 120, 436]], taste: [1092, 1440], shut: [[501.5, 60], [698.5, 70]] },
    { n: 8, limit: 87, s2: 78.1, s3: 69.1, chaos: 60, route: 72, human: 0.55, expert3: 0.35, cust: 8, seed: 808, nw: "gift",
      items: [["chestnut","3L",850],["soy","W",1450],["cabbage","2L",1000],["fish","0R",850],["sweet","W",2250],["egg","E",750],["rice","2L",1740],["mush","W",600]], towers: [["gift",600,1440],["can",502,1200],["can",586,83],["orange",239,2601],["can",470,1659]],
      wet: [[440, 1574, 120, 460], [836, 488, 120, 436]], taste: [305, 1440], shut: [[501.5, 60], [895.5, 70]] },
  ];
  const NEW_OF = { drive: 1, cust: 2, spill: 3, wet: 4, taste: 5, egg: 6, shutter: 7, gift: 8 };

  // ── 난수 (mulberry32)
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const angN = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const toward = (v, t, d) => v < t ? Math.min(t, v + d) : Math.max(t, v - d);

  // ── 원-사각형 충돌: 겹치면 {nx,ny,pen}
  const HIT = { nx: 0, ny: 0, pen: 0 };
  function circRect(cx, cy, r, q) {
    const px = cx < q.x ? q.x : cx > q.x + q.w ? q.x + q.w : cx, py = cy < q.y ? q.y : cy > q.y + q.h ? q.y + q.h : cy;
    const dx = cx - px, dy = cy - py, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return null;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); HIT.nx = dx / d; HIT.ny = dy / d; HIT.pen = r - d; return HIT; }
    const l = cx - q.x, rr = q.x + q.w - cx, t = cy - q.y, b = q.y + q.h - cy, m = Math.min(l, rr, t, b);
    if (m === l) { HIT.nx = -1; HIT.ny = 0; HIT.pen = l + r; } else if (m === rr) { HIT.nx = 1; HIT.ny = 0; HIT.pen = rr + r; }
    else if (m === t) { HIT.nx = 0; HIT.ny = -1; HIT.pen = t + r; } else { HIT.nx = 0; HIT.ny = 1; HIT.pen = b + r; }
    return HIT;
  }
  const inRect = (x, y, q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h;

  // ── 정적 충돌 격자 (64u 칸)
  const CS = 64, CW = Math.ceil(W / CS), CH = Math.ceil(H / CS);
  function bucket(rects) {
    const g = Array.from({ length: CW * CH }, () => []);
    rects.forEach((q, i) => { for (let cy = Math.max(0, Math.floor((q.y - 20) / CS)); cy <= Math.min(CH - 1, Math.floor((q.y + q.h + 20) / CS)); cy++) for (let cx = Math.max(0, Math.floor((q.x - 20) / CS)); cx <= Math.min(CW - 1, Math.floor((q.x + q.w + 20) / CS)); cx++) g[cy * CW + cx].push(i); });
    return g;
  }
  const STATIC_B = bucket(SOLIDS);

  // ── 레벨 세계 만들기
  function towerBodies(kind, cx, cy, id) {
    const T = TOWER[kind], out = [];
    if (kind === "can") { // 6·5·4·3·2·1 (앞에서 본 피라미드, 위층은 높이 z)
      for (let L = 0; L < 6; L++) for (let i = 0; i < 6 - L; i++) out.push({ x: cx + (i - (5 - L) / 2) * 11, y: cy - L * 0.5, z: L * 9, L });
    } else if (kind === "orange") { // 4×4·3×3·2×2·1
      for (let L = 0; L < 4; L++) { const n = 4 - L; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) out.push({ x: cx + (i - (n - 1) / 2) * 9, y: cy + (j - (n - 1) / 2) * 9, z: L * 7, L }); }
    } else { // 선물세트 4×5·3×4·2×3·1×2 = 40
      for (let L = 0; L < 4; L++) { const nx = 4 - L, ny = 5 - L; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push({ x: cx + (i - (nx - 1) / 2) * 14, y: cy + (j - (ny - 1) / 2) * 14, z: L * 12, L }); }
    }
    return out.map(o => ({ kind, x: o.x, y: o.y, z: o.z, L: o.L, vx: 0, vy: 0, vz: 0, r: T.r, m: T.m, fric: T.fric, awake: false, stand: true, tower: id, fell: false, spin: 0, va: 0, ang: 0 }));
  }
  function custPaths(L, rnd) {
    const out = [], n = L.cust;
    for (let i = 0; i < n; i++) {
      if (L.taste && i >= n - 3) { // 시식 코너에 몰린 손님 3명
        const k = i - (n - 3), cx = L.taste[0], cy = L.taste[1], a0 = k * 2.1, path = [];
        for (let j = 0; j < 6; j++) { const a = a0 + j * Math.PI / 3; path.push([cx + Math.cos(a) * 44, cy + Math.sin(a) * 30]); }
        out.push({ path, slow: 0.35 }); continue;
      }
      const a = Math.floor(rnd() * 6); let b = Math.floor(rnd() * 5); if (b >= a) b++;
      let y1 = CY[Math.floor(rnd() * 3)], y2 = CY[Math.floor(rnd() * 3)]; if (y1 === y2) y2 = CY[(CY.indexOf(y1) + 1) % 3];
      const off = (rnd() < 0.5 ? -1 : 1) * (28 + rnd() * 14), dir = rnd() < 0.5;
      let path = [[AX[a] + off, y1], [AX[a] + off, y2], [AX[b] - off, y2], [AX[b] - off, y1]];
      if (dir) path.reverse();
      out.push({ path, slow: 1 });
    }
    return out;
  }

  function newRun(lv, seed) {
    const L = LEVELS[lv - 1], rnd = rng(L.seed * 7919 + (seed | 0) * 104729 + 13), crnd = rng(L.seed);
    const S = {
      lv, L, seed: seed | 0, rnd, t: 0, steps: 0, ev: [], quiet: false,
      cart: { x: START.x, y: START.y, a: START.a, vx: 0, vy: 0, load: [], boostT: 0, drift: 0, lastHit: -9, lastSlide: -9, wet: false, spd: 0, tilt: 0 },
      list: L.items.map(([k, f, v]) => { const s = spot(f, v); return { k, got: false, sx: s.x, sy: s.y, nx: s.nx, ny: s.ny, ax: s.x + s.nx * 30, ay: s.y + s.ny * 30, wall: wallSpot(s) }; }),
      objs: [], towers: [], custs: [], floor: [], splats: [],
      chaos: 0, damage: 0, fallen: { can: 0, orange: 0, gift: 0 }, spills: 0, spins: 0, eggs: 0, boosts: 0, lastBoost: -99,
      firstPick: -1, done: false, res: null, shut: (L.shut || []).map(([x, t]) => ({ x, t, warned: false, closed: false, q: { x: x - AWD / 2, y: DN[1] - 4, w: AWD, h: 12 } })),
      wet: (L.wet || []).map(([x, y, w, h]) => ({ x, y, w, h })), taste: L.taste ? { x: L.taste[0], y: L.taste[1], q: { x: L.taste[0] - 16, y: L.taste[1] - 9, w: 32, h: 18 } } : null,
      closing: false, open: false, maxV: 0, wallHits: 0, hard: 0, gateTouch: 0,
    };
    L.towers.forEach(([k, x, y], i) => {
      const b = towerBodies(k, x, y, i), xs = b.map(o => o.x), ys = b.map(o => o.y), r = TOWER[k].r;
      S.towers.push({ kind: k, x, y, n: b.length, left: b.length, first: false, q: { x: Math.min(...xs) - r, y: Math.min(...ys) - r, w: Math.max(...xs) - Math.min(...xs) + 2 * r, h: Math.max(...ys) - Math.min(...ys) + 2 * r }, wob: 0, bodies: [] });
      b.forEach(o => { S.objs.push(o); S.towers[i].bodies.push(o); });
    });
    custPaths(L, crnd).forEach((c, i) => {
      const seg = Math.floor(crnd() * c.path.length), f = crnd(), p0 = c.path[seg], p1 = c.path[(seg + 1) % c.path.length];
      S.custs.push({ path: c.path, seg: (seg + 1) % c.path.length, x: p0[0] + (p1[0] - p0[0]) * f, y: p0[1] + (p1[1] - p0[1]) * f, v: P.CUST_V * c.slow, spin: 0, calm: 0, spilled: false, bub: 0, face: 0, id: i, hue: Math.floor(crnd() * 6) });
    });
    return S;
  }

  function solidsNow(S) { // 레벨마다 움직이는 벽: 계산대 차단봉(목록 미완성), 내려간 셔터, 시식 탁자
    const key = (S.open ? 1 : 0) + S.shut.filter(s => s.closed).length * 2;
    if (S._dynK === key) return S._dyn;
    const a = []; S._dynK = key; S._dyn = a;
    if (!S.open) for (const b of BARS) a.push(b);
    for (const s of S.shut) if (s.closed) a.push(s.q);
    if (S.taste) a.push(S.taste.q);
    return a;
  }
  function emit(S, e) { if (!S.quiet) S.ev.push(e); }

  // ── 한 걸음 (입력 inp = {x,y,mag,brake}, x·y 끈 방향 단위벡터, mag 0~1)
  function step(S, inp) {
    if (S.done) return;
    const c = S.cart, dt = DT;
    S.t += dt; S.steps++;
    const load = c.load.length;
    const vbase = P.VMAX * (1 - Math.min(P.LOAD_SLOW_MAX, load * P.LOAD_SLOW));
    const vmax = vbase * (c.boostT > 0 ? P.BOOST : 1);
    const turn = P.TURN * (1 - P.TURN_LOAD * Math.min(1, load / 8));
    if (c.boostT > 0) c.boostT -= dt;
    // 방향 돌리기
    let hx = Math.cos(c.a), hy = Math.sin(c.a);
    let vf0 = c.vx * hx + c.vy * hy, mode = 0; // 0 놓음, 1 가속, 2 브레이크, 3 돌며 후진
    const mag = inp ? inp.mag : 0;
    if (inp && inp.brake) { mode = 2; if (inp.x || inp.y) { const da = angN(Math.atan2(inp.y, inp.x) - c.a); c.a = angN(c.a + clamp(da, -turn * dt, turn * dt)); } }
    else if (mag > 0.12) {
      const ta = Math.atan2(inp.y, inp.x), da = angN(ta - c.a);
      if (Math.abs(da) > 2.1) mode = vf0 > 25 ? 2 : 3; else mode = 1;
      if (mode !== 2) c.a = angN(c.a + clamp(da, -turn * dt, turn * dt));
    }
    hx = Math.cos(c.a); hy = Math.sin(c.a);
    let vf = c.vx * hx + c.vy * hy, vl = -c.vx * hy + c.vy * hx;
    if (mode === 2) vf = toward(vf, 0, P.BRAKE * dt);
    else if (mode === 3) vf = toward(vf, -P.REV_MAX * 0.6 * mag, P.ACC * dt);
    else if (mode === 1) { const tg = vmax * Math.min(1, mag); vf = vf < tg ? toward(vf, tg, P.ACC * dt) : toward(vf, tg, P.COAST * dt); }
    else vf = toward(vf, 0, P.COAST * dt);
    if (vf < -P.REV_MAX) vf = -P.REV_MAX;
    // 드리프트: 옆 방향 속도 감쇠
    let wet = false;
    for (const q of S.wet) if (inRect(c.x, c.y, q)) { wet = true; break; }
    c.wet = wet;
    const sp = Math.hypot(vf, vl), s = sp / vbase;
    const k = wet ? P.LAT_WET : s < P.LOW_R ? P.LAT_LOW : s >= P.HIGH_R ? P.LAT_HIGH : P.LAT_LOW + (P.LAT_HIGH - P.LAT_LOW) * (s - P.LOW_R) / (P.HIGH_R - P.LOW_R);
    vl *= Math.exp(-k * dt);
    c.drift = Math.abs(vl);
    c.vx = vf * hx - vl * hy; c.vy = vf * hy + vl * hx;
    c.x += c.vx * dt; c.y += c.vy * dt;
    c.tilt += (clamp(-vl / 120, -1, 1) - c.tilt) * Math.min(1, dt * 10);
    // 벽·진열대
    collideCart(S, c, hx, hy);
    // 옆으로 크게 미끄러지면(전속력 코너) 짐이 튀어나간다 — 3단계부터
    if (S.lv >= 3 && c.load.length && S.t - c.lastSlide > P.SLIDE_GAP && Math.abs(-c.vx * hy + c.vy * hx) >= P.SLIDE_SPILL) { c.lastSlide = S.t; spill(S, c, 1); }
    c.spd = Math.hypot(c.vx, c.vy); if (c.spd > S.maxV) S.maxV = c.spd;
    // 손님
    stepCusts(S, c, hx, hy);
    // 탑
    for (const T of S.towers) if (T.left > 0) towerContact(S, T, c, hx, hy);
    // 물체
    stepObjs(S, c);
    // 담기
    for (let i = 0; i < S.list.length; i++) {
      const it = S.list[i];
      if (it.got) continue;
      const dx = c.x - it.sx, dy = c.y - it.sy;
      if (dx * dx + dy * dy < P.PICK_R * P.PICK_R) pick(S, it, i, it.sx, it.sy);
    }
    for (let i = S.floor.length - 1; i >= 0; i--) {
      const o = S.floor[i]; if (o.z > 0 || o.dead) continue;
      const it = S.list.find(q => q.k === o.k && !q.got);
      if (!it) continue;
      const dx = c.x - o.x, dy = c.y - o.y;
      if (dx * dx + dy * dy < P.FLOOR_PICK_R * P.FLOOR_PICK_R) { o.dead = true; S.floor.splice(i, 1); pick(S, it, S.list.indexOf(it), o.x, o.y); }
    }
    // 시식 부스트 (판마다 2번, 다시 먹으려면 8초)
    if (S.taste) {
      const dx = c.x - S.taste.x, dy = c.y - S.taste.y;
      if (dx * dx + dy * dy < 50 * 50 && S.boosts < P.BOOST_MAX && S.t - S.lastBoost >= P.BOOST_CD) { S.boosts++; S.lastBoost = S.t; c.boostT = P.BOOST_T; emit(S, { t: "boost", x: c.x, y: c.y, n: S.boosts }); }
    }
    // 셔터
    for (const sh of S.shut) {
      if (!sh.warned && S.t >= sh.t - 3) { sh.warned = true; emit(S, { t: "warn", x: sh.x, y: DN[1] + 2 }); }
      if (!sh.closed && S.t >= sh.t) { sh.closed = true; emit(S, { t: "shutter", x: sh.x, y: DN[1] + 2 }); }
    }
    if (!S.closing && S.t >= S.L.limit - 15) { S.closing = true; emit(S, { t: "closing" }); }
    // 계산
    let all = true; for (const q of S.list) if (!q.got) { all = false; break; }
    if (all && !S.open) { S.open = true; emit(S, { t: "open" }); }
    if (S.open) { for (const q of LANE_TRIG) if (inRect(c.x, c.y, q)) { finish(S, true, "paid"); return; } }
    else for (const b of BARS) if (circRect(c.x + hx * P.CART_OFF, c.y + hy * P.CART_OFF, P.CART_R + 4, b)) { S.gateTouch++; if (S.gateTouch % 60 === 1) emit(S, { t: "gate", x: b.x + b.w / 2, y: b.y }); break; }
    if (S.t >= S.L.limit) finish(S, false, "closed");
  }

  function pick(S, it, i, x, y) {
    it.got = true; S.cart.load.push(it.k);
    if (S.firstPick < 0) S.firstPick = S.t;
    emit(S, { t: "pick", k: it.k, i, n: S.list.filter(q => q.got).length, x, y });
  }

  function collideCart(S, c, hx, hy) {
    const dyn = solidsNow(S);
    for (let side = -1; side <= 1; side += 2) {
      const px = c.x + hx * P.CART_OFF * side, py = c.y + hy * P.CART_OFF * side;
      const cx0 = clamp(Math.floor(px / CS), 0, CW - 1), cy0 = clamp(Math.floor(py / CS), 0, CH - 1);
      const lst = STATIC_B[cy0 * CW + cx0];
      for (let j = 0; j < lst.length + dyn.length; j++) {
        const q = j < lst.length ? SOLIDS[lst[j]] : dyn[j - lst.length];
        const h = circRect(c.x + hx * P.CART_OFF * side, c.y + hy * P.CART_OFF * side, P.CART_R, q);
        if (!h) continue;
        c.x += h.nx * h.pen; c.y += h.ny * h.pen;
        const vn = c.vx * h.nx + c.vy * h.ny;
        if (vn < 0) {
          const imp = -vn;
          c.vx -= (1 + P.REST) * vn * h.nx; c.vy -= (1 + P.REST) * vn * h.ny;
          const keep = 1 - (1 - P.HIT_KEEP) * Math.min(1, imp / 120);
          c.vx *= keep; c.vy *= keep;
          if (imp > 40) {
            S.wallHits++;
            if (imp >= 120) S.hard++;
            if (S.t - c.lastHit > 0.15) emit(S, { t: "bump", v: imp, x: c.x - h.nx * P.CART_R, y: c.y - h.ny * P.CART_R, nx: h.nx, ny: h.ny });
            if (S.lv >= 3 && imp >= P.SPILL1 && S.t - c.lastHit > 0.4) spill(S, c, imp >= P.SPILL2 ? 2 : 1);
            c.lastHit = S.t;
          }
        }
      }
    }
    // 세상 밖으로 못 나가게
    c.x = clamp(c.x, 20, W - 20); c.y = clamp(c.y, 20, H - 20);
  }

  function spill(S, c, n) {
    for (let k = 0; k < n && c.load.length; k++) {
      const key = c.load.pop(), it = S.list.find(q => q.k === key && q.got);
      if (it) it.got = false;
      S.spills++;
      const hx = Math.cos(c.a), hy = Math.sin(c.a), d = 40 + S.rnd() * 50, sa = (S.rnd() - 0.5) * 1.2;
      const ca = Math.cos(sa), sa2 = Math.sin(sa), dx = hx * ca - hy * sa2, dy = hx * sa2 + hy * ca;
      const o = { kind: "item", k: key, x: c.x, y: c.y, z: 14, vx: dx * d / 0.6, vy: dy * d / 0.6, vz: 180, r: 7, m: 1, fric: 6, awake: true, stand: false, fell: true, ang: 0, va: (S.rnd() - 0.5) * 12, spin: 0 };
      S.objs.push(o); S.floor.push(o);
      emit(S, { t: "spill", k: key, x: c.x, y: c.y });
    }
    if (S.open && !S.list.every(q => q.got)) S.open = false;
  }

  function towerContact(S, T, c, hx, hy) {
    const q = T.q;
    if (c.x < q.x - 60 || c.x > q.x + q.w + 60 || c.y < q.y - 60 || c.y > q.y + q.h + 60) { T.wob = 0; return; }
    // 가까이 오면 살짝 흔들 (예고)
    const dx = c.x - (q.x + q.w / 2), dy = c.y - (q.y + q.h / 2), near = Math.hypot(dx, dy) - Math.max(q.w, q.h) / 2;
    T.wob = near < 40 && c.spd > 60 ? Math.min(1, (40 - near) / 40) : 0;
    let hit = null, hp = 0;
    for (let side = -1; side <= 1; side += 2) {
      const px = c.x + hx * P.CART_OFF * side, py = c.y + hy * P.CART_OFF * side;
      if (circRect(px, py, P.CART_R, q)) { hit = side; hp = side; break; }
    }
    if (hit === null) return;
    const spd = c.spd, cxp = c.x + hx * P.CART_OFF * hp, cyp = c.y + hy * P.CART_OFF * hp;
    const stand = T.bodies.filter(o => o.stand);
    let fall;
    if (spd >= 40) fall = stand;
    else { const n = 1 + Math.floor(spd / 14); fall = stand.slice().sort((a, b) => b.z - a.z || ((a.x - cxp) ** 2 + (a.y - cyp) ** 2) - ((b.x - cxp) ** 2 + (b.y - cyp) ** 2)).slice(0, n); }
    const TT = TOWER[T.kind];
    for (const o of fall) {
      o.stand = false; o.awake = true; o.fell = true;
      const rx = o.x - cxp, ry = o.y - cyp, rl = Math.hypot(rx, ry) || 1, f = 0.5 + S.rnd() * 0.6;
      const push = (spd * 0.35 + 25) * (T.kind === "gift" ? 0.4 : 1);
      o.vx = c.vx * f + rx / rl * push + (S.rnd() - 0.5) * 40;
      o.vy = c.vy * f + ry / rl * push + (S.rnd() - 0.5) * 40;
      o.vz = 20 + S.rnd() * 70; o.va = (S.rnd() - 0.5) * 20;
      S.chaos++; S.damage += TT.price; S.fallen[T.kind]++;
    }
    T.left -= fall.length;
    c.vx *= TT.slow; c.vy *= TT.slow;
    const first = !T.first; T.first = true;
    emit(S, { t: "tower", kind: T.kind, n: fall.length, first, x: cxp, y: cyp, v: spd, all: T.left === 0, total: T.n - T.left });
  }

  function custSpin(S, u, by) {
    if (u.spin > 0 || u.calm > 0) return false; // 한 번 돈 손님은 잠깐 비켜 걷는다(같은 손님 연달아 돌리기 막음)
    u.spin = P.SPIN_T; u.calm = P.SPIN_T + 1.5; u.bub = 1.2; S.chaos++; S.spins++;
    if (by === "cart" && !u.spilled) { // 바구니 귤 3개
      u.spilled = true;
      for (let i = 0; i < 3; i++) {
        const a = S.rnd() * Math.PI * 2, v = 60 + S.rnd() * 80;
        S.objs.push({ kind: "basket", x: u.x, y: u.y, z: 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 60 + S.rnd() * 60, r: 4.5, m: 0.6, fric: 0.8, awake: true, stand: false, fell: true, ang: 0, va: 0, spin: 0 });
      }
    }
    emit(S, { t: "cust", x: u.x, y: u.y, by, id: u.id });
    return true;
  }
  function stepCusts(S, c, hx, hy) {
    for (const u of S.custs) {
      if (u.bub > 0) u.bub -= DT;
      if (u.calm > 0) u.calm -= DT;
      if (u.spin > 0) { u.spin -= DT; }
      else {
        const p = u.path[u.seg], dx = p[0] - u.x, dy = p[1] - u.y, d = Math.hypot(dx, dy), st = u.v * DT;
        if (d <= st) { u.x = p[0]; u.y = p[1]; u.seg = (u.seg + 1) % u.path.length; }
        else { u.x += dx / d * st; u.y += dy / d * st; u.face = Math.atan2(dy, dx); }
      }
      for (let side = -1; side <= 1; side += 2) {
        const px = c.x + hx * P.CART_OFF * side, py = c.y + hy * P.CART_OFF * side;
        const dx = px - u.x, dy = py - u.y, rr = P.CART_R + P.CUST_R, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = rr - d;
        c.x += nx * pen; c.y += ny * pen;
        const vn = c.vx * nx + c.vy * ny;
        if (vn < 0) { c.vx -= 1.5 * vn * nx; c.vy -= 1.5 * vn * ny; c.vx *= 0.75; c.vy *= 0.75; }
        if (-vn > 25 || c.spd > 40) custSpin(S, u, "cart");
      }
    }
  }

  // 물체(캔·귤·선물·쏟아진 짐): 깨어 있는 것만 움직인다
  const OGRID = new Map();
  function stepObjs(S, c) {
    const objs = S.objs; let anyAwake = false;
    const dyn = solidsNow(S);
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i]; if (o.stand) continue;
      // 카트에 밀림
      const ddx = o.x - c.x, ddy = o.y - c.y;
      if (ddx * ddx + ddy * ddy < 900 && o.z < 18) {
        const hx = Math.cos(S.cart.a), hy = Math.sin(S.cart.a);
        for (let side = -1; side <= 1; side += 2) {
          const px = c.x + hx * P.CART_OFF * side, py = c.y + hy * P.CART_OFF * side, dx = o.x - px, dy = o.y - py, rr = o.r + P.CART_R, d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          o.x += nx * (rr - d); o.y += ny * (rr - d);
          const rv = (c.vx - o.vx) * nx + (c.vy - o.vy) * ny;
          if (rv > 0) {
            const j = (1.3) * rv / (1 / o.m + 1 / P.CART_M);
            o.vx += j / o.m * nx; o.vy += j / o.m * ny; c.vx -= j / P.CART_M * nx; c.vy -= j / P.CART_M * ny;
            if (o.kind === "item" && o.z === 0) {} // 짐은 밀리기만
            if (rv > 60) emit(S, { t: "clink", kind: o.kind, v: rv, x: o.x, y: o.y });
            if (o.kind === "gift" && rv > P.SPILL1 && S.lv >= 3 && S.t - c.lastHit > 0.4) { spill(S, c, rv >= P.SPILL2 ? 2 : 1); c.lastHit = S.t; }
          }
          o.awake = true;
        }
      }
      if (!o.awake) continue;
      anyAwake = true;
      if (o.z > 0 || o.vz !== 0) {
        o.vz -= 600 * DT; o.z += o.vz * DT;
        if (o.z <= 0) {
          o.z = 0;
          if (o.kind === "item" && o.k === "egg") { breakEgg(S, o); continue; }
          if (o.vz < -70) { o.vz = -o.vz * 0.3; emit(S, { t: "clink", kind: o.kind, v: -o.vz * 2, x: o.x, y: o.y }); } else o.vz = 0;
        }
      }
      const f = Math.exp(-o.fric * DT); o.vx *= f; o.vy *= f;
      const sp = Math.hypot(o.vx, o.vy);
      if (o.z === 0 && sp > 0) { const nsp = Math.max(0, sp - 6 * DT); o.vx *= nsp / sp; o.vy *= nsp / sp; }
      o.x += o.vx * DT; o.y += o.vy * DT; o.ang += o.va * DT; o.va *= Math.exp(-2 * DT);
      // 벽·진열대
      const cx0 = clamp(Math.floor(o.x / CS), 0, CW - 1), cy0 = clamp(Math.floor(o.y / CS), 0, CH - 1), lst = STATIC_B[cy0 * CW + cx0];
      for (let j = 0; j < lst.length + dyn.length; j++) {
        const q = j < lst.length ? SOLIDS[lst[j]] : dyn[j - lst.length];
        const h = circRect(o.x, o.y, o.r, q); if (!h) continue;
        o.x += h.nx * h.pen; o.y += h.ny * h.pen;
        const vn = o.vx * h.nx + o.vy * h.ny;
        if (vn < 0) { o.vx -= 1.5 * vn * h.nx; o.vy -= 1.5 * vn * h.ny; if (-vn > 50) emit(S, { t: "clink", kind: o.kind, v: -vn, x: o.x, y: o.y }); }
      }
      o.x = clamp(o.x, 8, W - 8); o.y = clamp(o.y, 8, H - 8);
      // 손님 발에 걸림
      if (sp > 45 && o.z < 6) for (const u of S.custs) {
        const dx = o.x - u.x, dy = o.y - u.y, rr = o.r + P.CUST_R;
        if (dx * dx + dy * dy < rr * rr) { const d = Math.hypot(dx, dy) || 1; o.vx = dx / d * sp * 0.5; o.vy = dy / d * sp * 0.5; if (o.kind !== "item") custSpin(S, u, "slip"); }
      }
      if (o.z === 0 && o.vz === 0 && Math.hypot(o.vx, o.vy) < 2) { o.vx = 0; o.vy = 0; o.awake = false; }
    }
    if (!anyAwake) return;
    // 물체끼리 (깨어 있는 것 기준, 32u 칸 해시)
    OGRID.clear();
    for (let i = 0; i < objs.length; i++) { const o = objs[i]; if (o.stand) continue; const key = ((o.x >> 5) * 64 + (o.y >> 5)); let a = OGRID.get(key); if (!a) OGRID.set(key, a = []); a.push(i); }
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i]; if (!o.awake || o.stand) continue;
      const gx = o.x >> 5, gy = o.y >> 5;
      for (let ax = gx - 1; ax <= gx + 1; ax++) for (let ay = gy - 1; ay <= gy + 1; ay++) {
        const a = OGRID.get(ax * 64 + ay); if (!a) continue;
        for (const j of a) {
          if (j === i) continue; const p = objs[j]; if (p.awake && j < i) continue;
          const dx = p.x - o.x, dy = p.y - o.y, rr = o.r + p.r, d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 < 1e-6) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = rr - d, tm = o.m + p.m;
          o.x -= nx * pen * p.m / tm; o.y -= ny * pen * p.m / tm; p.x += nx * pen * o.m / tm; p.y += ny * pen * o.m / tm;
          const rv = (o.vx - p.vx) * nx + (o.vy - p.vy) * ny;
          if (rv > 0) { const jj = 1.4 * rv / (1 / o.m + 1 / p.m); o.vx -= jj / o.m * nx; o.vy -= jj / o.m * ny; p.vx += jj / p.m * nx; p.vy += jj / p.m * ny; p.awake = true; if (rv > 70) emit(S, { t: "clink", kind: p.kind, v: rv, x: p.x, y: p.y }); }
        }
      }
    }
  }
  function breakEgg(S, o) {
    o.dead = true;
    const i = S.objs.indexOf(o); if (i >= 0) S.objs.splice(i, 1);
    const f = S.floor.indexOf(o); if (f >= 0) S.floor.splice(f, 1);
    S.eggs++; S.splats.push({ x: o.x, y: o.y });
    emit(S, { t: "egg", x: o.x, y: o.y });
  }

  function starsOf(L, sec, dmg) { return 1 + (sec <= L.s2 ? 1 : 0) + (sec <= L.s3 && dmg <= P.STAR3_DMG ? 1 : 0); }
  function finish(S, win, why) {
    S.done = true;
    const sec = Math.round(S.t * 10) / 10, got = S.list.filter(q => q.got).length;
    const stars = win ? starsOf(S.L, sec, S.damage) : 0; // 영수증에 찍히는 시간(0.1초)으로 별을 매긴다
    S.res = { win, why, level: S.lv, sec, stars, chaos: S.chaos, damages: S.damage, spills: S.spills, medal: win && S.chaos >= S.L.chaos, got, need: S.list.length, boosts: S.boosts, eggs: S.eggs, fallen: Object.assign({}, S.fallen), spins: S.spins, first: S.firstPick };
    emit(S, { t: win ? "paid" : "closed", x: S.cart.x, y: S.cart.y, last2: win && S.L.limit - S.t <= 2 });
  }
  // 영수증: 물건 줄 + 변상 줄 + 합계
  function receipt(S) {
    const lines = S.list.map(q => ({ e: ITEMS[q.k].e, n: ITEMS[q.k].n, q: 1, p: ITEMS[q.k].p, got: q.got }));
    const dmg = [];
    for (const k of ["can", "orange", "gift"]) if (S.fallen[k]) dmg.push({ e: TOWER[k].e, n: TOWER[k].n, q: S.fallen[k], unit: TOWER[k].price, p: S.fallen[k] * TOWER[k].price });
    const goods = lines.filter(l => l.got).reduce((a, l) => a + l.p, 0), dsum = dmg.reduce((a, l) => a + l.p, 0);
    return { lines, dmg, goods, dsum, total: goods + dsum };
  }

  /* ───────── 길찾기 (10u 격자, 목표마다 거리장) ───────── */
  const G = 10, GW = W / G, GH = H / G;
  const PLAN = new Map(); // lv|mask → {occ, los, cost, fields}
  function planFor(S, mask) {
    const key = S.lv + "|" + mask;
    let pl = PLAN.get(key); if (pl) return pl;
    const rects = SOLIDS.slice();
    S.shut.forEach((s, i) => { if (mask & (1 << i)) rects.push(s.q); });
    if (S.taste) rects.push(S.taste.q);
    const tw = S.L.towers.map(([k, x, y]) => { const b = towerBodies(k, x, y, 0), r = TOWER[k].r, xs = b.map(o => o.x), ys = b.map(o => o.y); return { x: Math.min(...xs) - r, y: Math.min(...ys) - r, w: Math.max(...xs) - Math.min(...xs) + 2 * r, h: Math.max(...ys) - Math.min(...ys) + 2 * r }; });
    const occ = new Uint8Array(GW * GH), los = new Uint8Array(GW * GH), cost = new Float32Array(GW * GH);
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      const x = gx * G + G / 2, y = gy * G + G / 2; let dmin = 1e9;
      for (const q of rects) { const px = clamp(x, q.x, q.x + q.w), py = clamp(y, q.y, q.y + q.h); dmin = Math.min(dmin, Math.hypot(x - px, y - py)); }
      for (const q of tw) { const px = clamp(x, q.x, q.x + q.w), py = clamp(y, q.y, q.y + q.h); dmin = Math.min(dmin, Math.hypot(x - px, y - py) - 14); }
      const i = gy * GW + gx;
      occ[i] = dmin < 19 ? 1 : 0; los[i] = dmin < 30 ? 1 : 0;
      cost[i] = dmin < 36 ? 1.5 : 1;
    }
    pl = { occ, los, cost, fields: new Map() };
    PLAN.set(key, pl); return pl;
  }
  function nearFree(pl, x, y) {
    let gx = clamp(Math.floor(x / G), 0, GW - 1), gy = clamp(Math.floor(y / G), 0, GH - 1);
    if (!pl.occ[gy * GW + gx]) return gy * GW + gx;
    for (let r = 1; r < 12; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const nx = gx + dx, ny = gy + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      if (!pl.occ[ny * GW + nx]) return ny * GW + nx;
    }
    return gy * GW + gx;
  }
  const HK = new Float32Array(GW * GH * 8), HV = new Int32Array(GW * GH * 8);
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  function field(pl, x, y) {
    const t = nearFree(pl, x, y);
    let f = pl.fields.get(t); if (f) return f;
    f = new Float32Array(GW * GH).fill(1e9);
    // 이진 힙 다익스트라 (버퍼 재사용)
    const hk = HK, hv = HV; let hn = 0;
    const push = (k, v) => { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; };
    const pop = () => { const v = hv[0], k = hk[--hn], vv = hv[hn]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = vv; return v; };
    f[t] = 0; push(0, t);
    while (hn > 0) {
      const k0 = hk[0], v = pop(); if (k0 > f[v]) continue;
      const vx = v % GW, vy = (v / GW) | 0;
      for (const [dx, dy, w] of NB) {
        const nx = vx + dx, ny = vy + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const ni = ny * GW + nx; if (pl.occ[ni]) continue;
        if (dx && dy && (pl.occ[vy * GW + nx] || pl.occ[ny * GW + vx])) continue;
        const nd = f[v] + w * G * pl.cost[ni]; if (nd < f[ni]) { f[ni] = nd; push(nd, ni); }
      }
    }
    pl.fields.set(t, f); return f;
  }
  const dist = (pl, f, x, y) => f[nearFree(pl, x, y)];
  function losOK(pl, x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 5);
    for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (pl.los[clamp(Math.floor(y / G), 0, GH - 1) * GW + clamp(Math.floor(x / G), 0, GW - 1)]) return false; }
    return true;
  }
  function pathTo(pl, f, x, y, tx, ty) {
    let cur = nearFree(pl, x, y); const cells = [cur];
    for (let k = 0; k < 600 && f[cur] > 0; k++) {
      const vx = cur % GW, vy = (cur / GW) | 0; let best = cur, bv = f[cur];
      for (const [dx, dy] of NB) { const nx = vx + dx, ny = vy + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const ni = ny * GW + nx; if (f[ni] < bv) { bv = f[ni]; best = ni; } }
      if (best === cur) break; cur = best; cells.push(cur);
    }
    const pts = cells.map(i => [(i % GW) * G + G / 2, ((i / GW) | 0) * G + G / 2]);
    pts.push([tx, ty]);
    const out = [[x, y]]; let a = 0;
    while (a < pts.length - 1) {
      let b = pts.length - 1;
      const ax = a === 0 ? x : pts[a][0], ay = a === 0 ? y : pts[a][1];
      while (b > a + 1 && !losOK(pl, ax, ay, pts[b][0], pts[b][1])) b--;
      out.push(pts[b]); a = b;
    }
    return out;
  }

  /* ───────── 봇 ─────────
     route  경로 봇(최단 경로, 코너 앞 감속, 물건 안 건드림)
     human  사람 근사 = route + 반응 0.25초 + 조준 ±12° + 최고 속도 85%
     expert 전문가 = route + 시식 부스트 + 코너를 더 빠르게(드리프트), 반응 0.1초 · 조준 ±5°
     꼼수: idle·line·random·wall·rush·skip·chaos·boost */
  const BOT = { vcA: 170, vcB: 55, pickV: 120, exCorner: 1.25, exSigma: 6, exDelay: 12 }; // 경로 봇 코너·담기 속도
  function bot(kind, S, seed) {
    const r = rng(seed * 2654435761 + 7);
    const B = { kind, r, S, wp: null, wi: 1, tgt: null, delay: 0, buf: [], noise: 0, sigma: 0, spdMul: 1, cornerMul: 1, stuck: 0, rev: 0, lastPlan: -1, mask: 0, extra: [], dirA: 0, nextR: 0, wallSide: 1, phase: 0, visited: new Set() };
    if (kind === "human") { B.delay = 30; B.sigma = 12; B.spdMul = 0.85; B.greedy = true; }
    if (kind === "expert") { B.delay = BOT.exDelay; B.sigma = BOT.exSigma; B.spdMul = 1; B.cornerMul = BOT.exCorner; }
    if (kind === "route" || kind === "rush" || kind === "skip" || kind === "chaos" || kind === "boost") { B.lag = 0; }
    if (kind === "line") B.dirA = r() * Math.PI * 2;
    if (kind === "chaos") B.extra = S.towers.map((T, i) => i);
    if (kind === "expert" && S.taste) B.wantTaste = true;
    return B;
  }
  function maskNow(S, B) { let m = 0; S.shut.forEach((s, i) => { if (s.closed || s.warned || (B.kind !== "route" && S.t > s.t - 6)) m |= 1 << i; }); return m; }
  // 다음 목표 고르기: 남은 물건 순서(Held-Karp) → 계산대
  function plan(S, B) {
    const c = S.cart; B.mask = maskNow(S, B); const pl = planFor(S, B.mask);
    const need = [];
    for (const q of S.list) if (!q.got) {
      const fl = q.k !== "egg" && S.floor.find(o => o.k === q.k && !o.dead);
      need.push(fl ? { x: fl.x, y: fl.y, floor: true, k: q.k } : { x: q.ax, y: q.ay, k: q.k });
    }
    if (B.kind === "skip") need.length = 0;
    let tgts = need;
    if (B.kind === "chaos" && B.extra.length) { const T = S.towers[B.extra[0]]; tgts = [{ x: T.x, y: T.y + (T.kind === "can" ? 0 : 0), tower: B.extra[0] }]; }
    else if (B.kind === "boost" && S.taste && S.t < S.L.limit - 25) tgts = [{ x: S.taste.x + (B.phase % 2 ? 90 : -90), y: S.taste.y, taste: true }];
    else if (B.wantTaste && S.boosts < 1) { const sp = { x: S.taste.x, y: S.taste.y - 48, taste: true }; tgts = need.slice(); tgts.unshift(sp); }
    let first;
    if (tgts.length === 0) first = bestLane(S, pl, c.x, c.y);
    else if (B.greedy && !tgts[0].taste && tgts[0].tower === undefined) { let bv = 1e18; for (const t of tgts) { const v = dist(pl, field(pl, t.x, t.y), c.x, c.y); if (v < bv) { bv = v; first = t; } } } // 화면 화살표(가장 가까운 물건)를 따라감
    else if (tgts.length === 1 || tgts[0].tower !== undefined || tgts[0].taste) first = tgts[0];
    else {
      const n = tgts.length, F = tgts.map(t => field(pl, t.x, t.y));
      const lane = LANES.map(l => field(pl, l.x + l.w / 2, CK.ty));
      const d0 = F.map(f => dist(pl, f, c.x, c.y));
      const dij = tgts.map(a => F.map(f => dist(pl, f, a.x, a.y)));
      const dl = tgts.map(a => Math.min(...lane.map(f => dist(pl, f, a.x, a.y))));
      const N = 1 << n, dp = new Float64Array(N * n).fill(1e18);
      for (let i = 0; i < n; i++) dp[(1 << i) * n + i] = d0[i];
      for (let m = 1; m < N; m++) for (let i = 0; i < n; i++) {
        const v = dp[m * n + i]; if (v >= 1e18 || !(m & (1 << i))) continue;
        for (let j = 0; j < n; j++) if (!(m & (1 << j))) { const nm = m | (1 << j), nv = v + dij[i][j]; if (nv < dp[nm * n + j]) dp[nm * n + j] = nv; }
      }
      let bi = 0, bv = 1e18;
      // 첫 목표 = 전체 최소가 되는 순서의 첫 칸: 끝에서 거꾸로
      let bestEnd = 0; for (let i = 0; i < n; i++) { const v = dp[(N - 1) * n + i] + dl[i]; if (v < bv) { bv = v; bestEnd = i; } }
      let m = N - 1, j = bestEnd;
      while (m !== (1 << j)) { const pm = m & ~(1 << j); let pi = -1, pv = 1e18; for (let i = 0; i < n; i++) if (pm & (1 << i)) { const v = dp[pm * n + i] + dij[i][j]; if (Math.abs(v - dp[m * n + j]) < 1e-3 && v < pv) { pv = v; pi = i; } } if (pi < 0) break; m = pm; j = pi; }
      bi = j; first = tgts[bi];
    }
    B.tgt = first;
    const f = field(pl, first.x, first.y);
    B.wp = pathTo(pl, f, c.x, c.y, first.x, first.y); B.wi = 1;
    B.lastPlan = S.t; B.sig = sigOf(S);
  }
  function bestLane(S, pl, x, y) {
    let best = null, bv = 1e18;
    for (const l of LANES) { const f = field(pl, l.x + l.w / 2, CK.ty), v = dist(pl, f, x, y); if (v < bv) { bv = v; best = { x: l.x + l.w / 2, y: CK.ty, lane: true }; } }
    return best;
  }
  function sigOf(S) { let v = 0; for (let i = 0; i < S.list.length; i++) if (S.list[i].got) v |= 1 << i; v += S.floor.length * 512 + S.boosts * 65536; for (let i = 0; i < S.shut.length; i++) if (S.shut[i].warned) v += 1 << (20 + i); return v; }

  function botInput(S, B) {
    const c = S.cart;
    const k = B.kind;
    if (k === "idle") return null;
    if (k === "line") return { x: Math.cos(B.dirA), y: Math.sin(B.dirA), mag: 1 };
    if (k === "random") {
      if (S.t >= B.nextR) { B.nextR = S.t + 0.5 + B.r() * 1.0; B.dirA = B.r() * Math.PI * 2; B.mag = 0.3 + B.r() * 0.7; }
      return { x: Math.cos(B.dirA), y: Math.sin(B.dirA), mag: B.mag };
    }
    if (k === "wall") return wallInput(S, B);
    // 목표 따라가기
    if (k === "chaos" && B.extra.length && S.towers[B.extra[0]].left === 0) { B.extra.shift(); B.wp = null; }
    if (k === "boost" && B.tgt && B.tgt.taste && Math.hypot(c.x - B.tgt.x, c.y - B.tgt.y) < 30) { B.phase++; B.wp = null; }
    if (!B.wp || sigOf(S) !== B.sig || maskNow(S, B) !== B.mask || (B.wi >= B.wp.length) || S.t - B.lastPlan > 4) plan(S, B);
    // 막힘 → 잠깐 후진
    if (B.rev > 0) { B.rev -= DT; const a = c.a + Math.PI; return { x: Math.cos(a), y: Math.sin(a), mag: 0.8 }; }
    if (c.spd < 8) { B.stuck += DT; if (B.stuck > 0.8) { B.stuck = 0; B.rev = 0.5; B.wp = null; const a = c.a + Math.PI; return { x: Math.cos(a), y: Math.sin(a), mag: 0.8 }; } } else B.stuck = 0;
    const wp = B.wp;
    // 지난 꼭짓점 넘기기
    while (B.wi < wp.length - 1) {
      const p = wp[B.wi], dx = p[0] - c.x, dy = p[1] - c.y;
      if (dx * dx + dy * dy < 26 * 26) { B.wi++; continue; }
      // 다음 구간 위로 이미 지나쳤으면
      const q = wp[B.wi + 1], sx = q[0] - p[0], sy = q[1] - p[1], tt = ((c.x - p[0]) * sx + (c.y - p[1]) * sy) / (sx * sx + sy * sy || 1);
      if (tt > 0.05 && losOK(planFor(S, B.mask), c.x, c.y, q[0], q[1])) { B.wi++; continue; }
      break;
    }
    // 앞을 보는 점
    const look = 26 + c.spd * 0.12;
    let tx = wp[B.wi][0], ty = wp[B.wi][1];
    if (k !== "rush") { const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy); if (d < look && B.wi < wp.length - 1) { const q = wp[B.wi + 1], ex = q[0] - tx, ey = q[1] - ty, el = Math.hypot(ex, ey) || 1, u = Math.min(el, look - d); tx += ex / el * u; ty += ey / el * u; } }
    // 속도 계획: 앞 꼭짓점들의 꺾임
    const vb = P.VMAX * (1 - Math.min(P.LOAD_SLOW_MAX, c.load.length * P.LOAD_SLOW)) * (c.boostT > 0 ? P.BOOST : 1);
    let vreq = vb, acc = Math.hypot(wp[B.wi][0] - c.x, wp[B.wi][1] - c.y);
    if (k !== "rush") for (let i = B.wi; i < wp.length - 1 && acc < 320; i++) {
      const a0 = Math.atan2(wp[i][1] - (i === B.wi ? c.y : wp[i - 1][1]), wp[i][0] - (i === B.wi ? c.x : wp[i - 1][0])), a1 = Math.atan2(wp[i + 1][1] - wp[i][1], wp[i + 1][0] - wp[i][0]);
      const ph = Math.abs(angN(a1 - a0)), vc = ph < 0.2 ? 300 : clamp((BOT.vcA - BOT.vcB * ph) * B.cornerMul, 55, 300);
      vreq = Math.min(vreq, Math.sqrt(vc * vc + 2 * 600 * Math.max(0, acc - 24)));
      acc += Math.hypot(wp[i + 1][0] - wp[i][0], wp[i + 1][1] - wp[i][1]);
    }
    // 경로 끝(물건 자리)에서는 다음 길로 꺾어야 하니 코너 속도로
    if (k !== "rush" && B.tgt && !B.tgt.lane && B.tgt.tower === undefined) { const dEnd = Math.hypot(wp[wp.length - 1][0] - c.x, wp[wp.length - 1][1] - c.y); let rest = dEnd; if (B.wi < wp.length - 1) { rest = Math.hypot(wp[B.wi][0] - c.x, wp[B.wi][1] - c.y); for (let i = B.wi; i < wp.length - 1; i++) rest += Math.hypot(wp[i + 1][0] - wp[i][0], wp[i + 1][1] - wp[i][1]); } const ve = BOT.pickV * B.cornerMul; vreq = Math.min(vreq, Math.sqrt(ve * ve + 2 * 600 * Math.max(0, rest - 24))); }
    if (c.wet && k !== "rush") vreq = Math.min(vreq, 150);
    // 담을 물건 자리 가까이면 조금 늦춤
    let ang = Math.atan2(ty - c.y, tx - c.x);
    B.noise += (-B.noise / 0.4) * DT + B.sigma * Math.sqrt(DT) * 1.6 * (B.r() * 2 - 1) * 1.7;
    B.noise = clamp(B.noise, -B.sigma, B.sigma);
    ang += B.noise * Math.PI / 180;
    if (B.tgt && B.tgt.tower !== undefined && Math.hypot(B.tgt.x - c.x, B.tgt.y - c.y) < 220 && losOK(planFor(S, 0), c.x, c.y, B.tgt.x + (c.x - B.tgt.x) * 0.35, B.tgt.y + (c.y - B.tgt.y) * 0.35)) { ang = Math.atan2(B.tgt.y - c.y, B.tgt.x - c.x); return { x: Math.cos(ang), y: Math.sin(ang), mag: 1 }; } // 난장판 봇: 탑은 정면으로 들이받기
    const vt = Math.min(vreq, vb * B.spdMul);
    let out;
    if (c.spd > vt + 15 && k !== "rush") out = { x: Math.cos(ang), y: Math.sin(ang), mag: 0, brake: true };
    else if (c.spd > vt + 8 && k !== "rush") out = { x: Math.cos(ang), y: Math.sin(ang), mag: 0 };
    else out = { x: Math.cos(ang), y: Math.sin(ang), mag: k === "rush" ? 1 : clamp(vt / vb, 0.2, 1) };
    // 미끄러지는 방향(속도)과 갈 방향이 많이 틀어졌으면 브레이크 걸며 돌기
    if (k !== "rush" && c.spd > 60) {
      const dv = Math.abs(angN(ang - Math.atan2(c.vy, c.vx))), lim = clamp((170 - 55 * dv) * B.cornerMul, 60, 400);
      if (dv > 0.35 && c.spd > lim) out = { x: Math.cos(ang), y: Math.sin(ang), mag: 0, brake: true };
      else if (dv > 0.35) out.mag = Math.min(out.mag, lim / vb);
    }
    if (k !== "rush" && out.mag > 0 && Math.abs(angN(ang - c.a)) > 0.6) out.mag = 0.14; // 머리가 덜 돌았으면 밀지 않고 돌기만
    return out;
  }
  function wallInput(S, B) { // 오른손 법칙: 오른쪽 벽을 따라 돈다
    const c = S.cart, pl = planFor(S, 0);
    const free = (a, d) => { const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d; if (x < 0 || y < 0 || x >= W || y >= H) return false; return !pl.occ[Math.floor(y / G) * GW + Math.floor(x / G)]; };
    const a = c.a;
    if (B.rev > 0) { B.rev -= DT; return { x: Math.cos(a + Math.PI), y: Math.sin(a + Math.PI), mag: 0.8 }; }
    if (c.spd < 8) { B.stuck += DT; if (B.stuck > 0.8) { B.stuck = 0; B.rev = 0.4; } } else B.stuck = 0;
    let want = a;
    if (free(a + 1.2, 40) && !free(a + 1.2, 18) === false && free(a + 0.6, 50)) want = a + 0.7;  // 오른쪽이 열리면 오른쪽
    else if (!free(a, 46)) want = a - 1.3;                                                        // 앞이 막히면 왼쪽
    else if (!free(a + 1.4, 34)) want = a - 0.15;                                                 // 벽에 너무 붙으면 살짝 왼쪽
    return { x: Math.cos(want), y: Math.sin(want), mag: 0.7 };
  }

  // 봇 한 판
  function runBot(lv, kind, seed, o) {
    o = o || {};
    const S = newRun(lv, o.runSeed != null ? o.runSeed : 0); S.quiet = !o.events;
    const B = bot(kind, S, seed);
    const max = Math.ceil((S.L.limit + 1) / DT);
    const q = [];
    for (let i = 0; i < max && !S.done; i++) {
      let inp = botInput(S, B);
      if (B.delay) { q.push(inp); inp = q.length > B.delay ? q.shift() : null; }
      if (B.kind === "human" && inp && inp.mag) inp = { x: inp.x, y: inp.y, mag: Math.min(inp.mag, 1) * 1, brake: inp.brake };
      step(S, inp);
      if (o.onStep) o.onStep(S, inp);
      if (S.ev.length > 200) S.ev.length = 0;
    }
    return Object.assign({ checkout: S.res && S.res.win ? 1 : 0, boostsMax: S.boosts }, S.res);
  }

  // 드리프트 감쇠값(검사용)
  function latK(s, wet) { return wet ? P.LAT_WET : s < P.LOW_R ? P.LAT_LOW : s >= P.HIGH_R ? P.LAT_HIGH : P.LAT_LOW + (P.LAT_HIGH - P.LAT_LOW) * (s - P.LOW_R) / (P.HIGH_R - P.LOW_R); }

  const resetPlans = () => PLAN.clear();
  return { resetPlans, BOT, DT, P, W, H, WALL, IW, AWD, CK, AX, IX, CY, UP, DN, START, SOLIDS, LANES, BARS, LANE_TRIG, ITEMS, TOWER, LEVELS, NEW_OF, CAT, rng, newRun, step, starsOf, receipt, runBot, bot, botInput, latK, solidsNow, circRect, spot, planFor, field, pathTo, clamp, angN };
})();
if (typeof module !== "undefined") module.exports = MART;
