#!/usr/bin/env node
// G001 이중주차 탈출 — 레벨 51~100 생성기 (2026-12-01 레벨 확장, 6~10장). Node 표준 기능만, 설치 없음.
//
// 사용: node tools/gen_ch6.mjs [--seed 11] [--only 6,7] [--jobs 9]     (--only = 그 장만 다시)
//       장마다 일꾼들이 판을 계속 뽑아 풀(pool)에 모으고, 장별 목표 최소 이동 10개(WANT)가 다 채워지면 멈춘다.
//       풀은 os.tmpdir()/g001_gen_ch6.json 에 쌓여, 끊겨도 다시 돌리면 이어서 한다
//       → game/levels.json 의 1~50 은 그대로 두고 51~100 을 장마다 최소 이동 오름차순으로 채운다.
//         끝나면 python3 tools/gen_levels.py --inject-only 로 index.html 에 넣는다
//
// 챕터 (10레벨마다 새 요소 하나, 기본 규칙 N 밀기 1분 · P 전화 10분 · 06:00 제한은 그대로). 모두 7×7
//   6장 51~60  기둥: 안 움직이는 칸 2~3개 (기둥을 빼고 풀면 더 쉬워야 채택 = 기둥이 퍼즐에 쓰임)
//   7장 61~70  1칸 오토바이 (오토바이를 기둥으로 바꾸면 더 어렵거나 못 풀어야 채택 = 꼭 움직임)
//   8장 71~80  일방통행 차: 화살표 쪽으로만 밀린다 (최적해에서 움직이고, 화살표를 무시하면 더 쉬워야 채택)
//   9장 81~90  출구가 아래: 내 차가 세로, 아래 끝으로 나간다
//  10장 91~100 내 차 두 대: 가로 차는 오른쪽, 세로 차는 아래로. 두 대 모두 나가야 성공 (나간 차는 자리를 비운다)
//
// 레벨 데이터: { w, h, exit, walls?:[[r,c]], cars:[[r,c,len,dir,kind,ow?]] }
//   kind ME/N/P. ow = 1(오른쪽·아래로만) / -1(왼쪽·위로만), 없으면 양쪽. ME 는 가로면 오른쪽 끝, 세로면 아래 끝이 출구
//   exit = 0번 차의 줄(가로) 또는 열(세로)
// 방법: gen_more.mjs 와 같은 오르막 탐색. 일방통행 때문에 상태 그래프가 한 방향일 수 있어 '목표까지 거리'는 역방향 간선으로 BFS
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_MIN = 48, MAX_CARS = 18;   // 7진수 열쇠가 2^53 안에 들도록 차 18대까지

export const chOf = no => Math.floor((no - 1) / 10);   // 0부터: 5 = 6장
function spec(no) {
  const ch = chOf(no), base = { w: 7, h: 7, exits: [2, 3, 4], ncars: [11, 15], truck: .28, bus: 0, walls: [0, 0], moto: [0, 0], ow: [0, 0], meV: false, two: false };
  if (ch === 5) return { ...base, walls: [2, 3], bus: 1 };
  if (ch === 6) return { ...base, walls: [0, 2], moto: [2, 3], ncars: [13, 16] };
  if (ch === 7) return { ...base, walls: [0, 1], moto: [0, 1], ow: [2, 3], ncars: [12, 16] };
  if (ch === 8) return { ...base, walls: [0, 2], moto: [0, 1], ow: [0, 1], meV: true, ncars: [12, 16] };
  return { ...base, walls: [0, 1], moto: [0, 1], ow: [0, 1], two: true, ncars: [12, 15] };
}

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];
const between = (R, [a, b]) => a + Math.floor(R() * (b - a + 1));
const cellsOf = (r, c, ln, d) => Array.from({ length: ln }, (_, k) => d === "H" ? [r, c + k] : [r + k, c]);

// ── 판 모델 (게임 solve 와 같은 규칙) ──
export function model(lv, opt = {}) {
  const w = lv.w || 6, h = lv.h || 6, cars = lv.cars, n = cars.length, B = 7;
  const fixed = cars.map(([r, c, ln, d]) => d === "H" ? r : c), len = cars.map(x => x[2]), hz = cars.map(x => x[3] === "H");
  const ow = cars.map(x => opt.noOneway ? 0 : (x[5] || 0)), me = cars.map((x, i) => x[4] === "ME" ? i : -1).filter(i => i >= 0);
  const isMe = cars.map(x => x[4] === "ME"), goal = cars.map((x, i) => (hz[i] ? w : h) - len[i]);
  const walls = opt.noWalls ? [] : (lv.walls || []);
  const start = cars.map(([r, c, ln, d]) => d === "H" ? c : r);
  const enc = p => { let k = 0; for (let i = 0; i < n; i++) k = k * B + p[i]; return k; };
  const dec = k => { const p = new Array(n); for (let i = n - 1; i >= 0; i--) { p[i] = k % B; k = Math.floor(k / B); } return p; };
  const grid = new Int8Array(w * h);
  const out = (p, i) => isMe[i] && p[i] === goal[i];   // 나간 내 차: 자리를 비우고 더 못 움직인다
  function fill(p) {
    grid.fill(-1);
    for (const [r, c] of walls) grid[r * w + c] = -2;
    for (let i = 0; i < n; i++) if (!out(p, i)) for (let j = 0; j < len[i]; j++) grid[hz[i] ? fixed[i] * w + p[i] + j : (p[i] + j) * w + fixed[i]] = i;
  }
  function each(p, movable, fn) {
    fill(p);
    for (let i = 0; i < n; i++) {
      if (movable && !movable[i]) continue;
      if (out(p, i)) continue;
      const lim = hz[i] ? w : h, f = fixed[i], ln = len[i];
      for (const st of [-1, 1]) {
        if (ow[i] && st !== ow[i]) continue;
        for (let v = p[i] + st; ; v += st) {
          const head = st < 0 ? v : v + ln - 1; if (head < 0 || head >= lim) break;
          if (grid[hz[i] ? f * w + head : head * w + f] !== -1) break;
          fn(i, v);
        }
      }
    }
  }
  const isGoal = p => me.every(i => p[i] === goal[i]);
  return { w, h, cars, n, start, enc, dec, each, isGoal, me, goal, len };
}

// 도달 가능한 전체(전부 N) + 목표까지 거리(역방향 간선 BFS)
export function distMap(m, cap = 200_000) {   // 너무 넓은 판(상태 20만 넘음)은 버린다: 느리고 대개 쉽다
  const idx = new Map(), keys = [];
  const k0 = m.enc(m.start); idx.set(k0, 0); keys.push(k0);
  const radj = [[]];
  for (let s = 0; s < keys.length; s++) {
    const p = m.dec(keys[s]);
    if (m.isGoal(p)) continue;
    m.each(p, null, (i, v) => { const o = p[i]; p[i] = v; const k = m.enc(p); p[i] = o; let t = idx.get(k); if (t === undefined) { t = keys.length; idx.set(k, t); keys.push(k); radj.push([]); } radj[t].push(s); });
    if (keys.length > cap) return null;
  }
  const dist = new Int32Array(keys.length).fill(-1), q = [];
  for (let s = 0; s < keys.length; s++) if (m.isGoal(m.dec(keys[s]))) { dist[s] = 0; q.push(s); }
  if (!q.length) return null;
  for (let hd = 0; hd < q.length; hd++) { const s = q[hd]; for (const t of radj[s]) if (dist[t] < 0) { dist[t] = dist[s] + 1; q.push(t); } }
  let mx = 0; for (const d of dist) if (d > mx) mx = d;
  return { keys, dist, mx, size: keys.length };
}

// 실제 규칙 최적해: 전화 최소 → 이동 최소
export function solveCalls(m, maxCalls = 3) {
  const P = m.cars.map((c, i) => c[4] === "P" ? i : -1).filter(i => i >= 0);
  const subsets = c => { const o = []; const rec = (s, a) => { if (a.length === c) { o.push(a.slice()); return; } for (let j = s; j < P.length; j++) { a.push(P[j]); rec(j + 1, a); a.pop(); } }; rec(0, []); return o; };
  for (let c = 0; c <= Math.min(maxCalls, P.length); c++) {
    let best = null;
    for (const sub of subsets(c)) {
      const mov = m.cars.map((x, i) => x[4] !== "P" || sub.includes(i));
      const r = bfs(m, mov, best ? best.moves : Infinity);
      if (r && (!best || r.moves < best.moves)) best = { calls: c, moves: r.moves, acts: r.acts, sub };
    }
    if (best) return best;
  }
  return null;
}
function bfs(m, mov, limit) {
  const k0 = m.enc(m.start), prev = new Map([[k0, -1]]), act = new Map();
  if (m.isGoal(m.start)) return { moves: 0, acts: [] };
  let fr = [k0], d = 0;
  while (fr.length && d < limit) {
    d++; const nf = [];
    for (const k of fr) {
      const p = m.dec(k);
      let found = null;
      m.each(p, mov, (i, v) => {
        if (found !== null) return;
        const o = p[i]; p[i] = v; const nk = m.enc(p), g = m.isGoal(p); p[i] = o;
        if (prev.has(nk)) return;
        prev.set(nk, k); act.set(nk, [i, v]);
        if (g) found = nk; else nf.push(nk);
      });
      if (found !== null) {
        const acts = []; let x = found;
        while (prev.get(x) !== -1) { acts.push(act.get(x)); x = prev.get(x); }
        return { moves: d, acts: acts.reverse() };
      }
    }
    fr = nf;
  }
  return null;
}
const better = (a, b) => !b || a.calls < b.calls || (a.calls === b.calls && a.moves < b.moves);

// ── 배치 ──
function laneBlocked(lv, d, r, c) {   // 내 차 줄에 같은 방향 차가 서면 영영 못 나간다 → 금지
  return lv.lanes.some(([ld, lr, lc]) => ld === d && (d === "H" ? r === lr : c === lc));
}
function occOf(L) { const s = new Set(); L.cars.forEach(([r, c, ln, d]) => cellsOf(r, c, ln, d).forEach(([a, b]) => s.add(a * 10 + b))); (L.walls || []).forEach(([a, b]) => s.add(a * 10 + b)); return s; }
function randomCar(R, sp, L, ln) {
  const occ = occOf(L);
  for (let t = 0; t < 60; t++) {
    const d = R() < .5 ? "H" : "V";
    const r = d === "H" ? Math.floor(R() * sp.h) : Math.floor(R() * (sp.h - ln + 1));
    const c = d === "H" ? Math.floor(R() * (sp.w - ln + 1)) : Math.floor(R() * sp.w);
    if (laneBlocked(L, d, r, c)) continue;
    if (cellsOf(r, c, ln, d).some(([a, b]) => occ.has(a * 10 + b))) continue;
    return [r, c, ln, d, "N"];
  }
  return null;
}
function randomWall(R, sp, L) {
  const occ = occOf(L);
  for (let t = 0; t < 60; t++) {
    const r = Math.floor(R() * sp.h), c = Math.floor(R() * sp.w);
    if (occ.has(r * 10 + c)) continue;
    if (L.lanes.some(([d, lr, lc]) => d === "H" ? r === lr : c === lc)) continue;   // 내 차 길 위에는 기둥 없음
    return [r, c];
  }
  return null;
}
function lenPick(R, sp, L) {
  const nb = L.cars.filter(c => c[2] === 4).length, nm = L.cars.filter(c => c[2] === 1).length;
  if (sp.bus && nb < sp.bus && R() < .3) return 4;
  if (nm < sp.moto[1] && R() < (nm < sp.moto[0] ? .5 : .15)) return 1;
  return R() < sp.truck ? 3 : 2;
}
function initial(R, sp) {
  const L = { cars: [], walls: [], lanes: [] };
  if (sp.two) {
    const er = pick(R, sp.exits), ec = pick(R, sp.exits);
    L.cars.push([er, Math.floor(R() * 2), 2, "H", "ME"]);
    const vr = Math.floor(R() * 2);
    if (cellsOf(vr, ec, 2, "V").some(([a, b]) => occOf(L).has(a * 10 + b))) return null;
    L.cars.push([vr, ec, 2, "V", "ME"]);
    L.lanes.push(["H", er, -1], ["V", -1, ec]);
  } else if (sp.meV) {
    const ec = pick(R, sp.exits); L.cars.push([Math.floor(R() * 2), ec, 2, "V", "ME"]); L.lanes.push(["V", -1, ec]);
  } else {
    const er = pick(R, sp.exits); L.cars.push([er, Math.floor(R() * 2), 2, "H", "ME"]); L.lanes.push(["H", er, -1]);
  }
  for (let k = between(R, sp.walls); k > 0; k--) { const wl = randomWall(R, sp, L); if (wl) L.walls.push(wl); }
  const want = between(R, sp.ncars) + L.cars.length;
  for (let t = 0; t < 400 && L.cars.length < Math.min(want, MAX_CARS); t++) { const c = randomCar(R, sp, L, lenPick(R, sp, L)); if (c) L.cars.push(c); }
  setOneway(R, sp, L);
  return L;
}
function setOneway(R, sp, L) {
  const cur = L.cars.filter(c => c[5]).length, want = between(R, sp.ow);
  if (cur >= want) return;
  const cand = L.cars.map((c, i) => i).filter(i => L.cars[i][4] === "N" && !L.cars[i][5]);
  for (let k = cur; k < want && cand.length; k++) { const j = cand.splice(Math.floor(R() * cand.length), 1)[0]; L.cars[j][5] = R() < .5 ? 1 : -1; }
}
const nMe = L => L.cars.filter(c => c[4] === "ME").length;
function mutate(R, sp, L0) {
  const L = { cars: L0.cars.map(c => c.slice()), walls: L0.walls.map(x => x.slice()), lanes: L0.lanes }, r = R(), k0 = nMe(L), n = L.cars.length - k0;
  if (sp.walls[1] && r < .12) {   // 기둥 옮기기
    if (!L.walls.length) return null;
    const j = Math.floor(R() * L.walls.length); L.walls.splice(j, 1);
    const wl = randomWall(R, sp, L); if (!wl) return null; L.walls.push(wl);
  } else if (sp.ow[1] && r < .2) {   // 화살표 방향 바꾸기
    const ows = L.cars.filter(c => c[5]); if (!ows.length) return null; const c = pick(R, ows); c[5] = -c[5];
  } else if (r < .45 && n > sp.ncars[0]) {
    const i = k0 + Math.floor(R() * n);
    if (sp.bus && L.cars[i][2] === 4 && L.cars.filter(c => c[2] === 4).length <= 1) return null;
    if (L.cars[i][2] === 1 && L.cars.filter(c => c[2] === 1).length <= sp.moto[0]) return null;
    if (L.cars[i][5] && L.cars.filter(c => c[5]).length <= sp.ow[0]) return null;
    L.cars.splice(i, 1);
  } else if (r < .7 && n < sp.ncars[1] && L.cars.length < MAX_CARS) {
    const c = randomCar(R, sp, L, lenPick(R, sp, L)); if (!c) return null; L.cars.push(c);
  } else {
    const i = k0 + Math.floor(R() * n), old = L.cars[i]; L.cars.splice(i, 1);
    const c = randomCar(R, sp, L, old[2]); if (!c) return null; if (old[5]) c[5] = R() < .5 ? 1 : -1; L.cars.splice(i, 0, c);
  }
  return L;
}
const asLv = (sp, L) => ({ w: sp.w, h: sp.h, walls: L.walls, cars: L.cars });

// 오르막 탐색 한 줄기: 배치를 키워 가다 깊이가 충분해지면 그 장에 아직 모자란 이동 수(want 목록)를 노려 판을 뽑는다.
// 찾으면 emit(lv) 하고 새 배치로 다시 시작(비슷한 판이 겹치지 않게)
export function climb(ch, seed, wantList, emit, steps = 500) {
  const no = 51 + ch * 10 - 50, R = rng(seed), sp = spec(no);
  let cur = null; for (let t = 0; t < 20 && !cur; t++) cur = initial(R, sp);
  if (!cur) return;
  let dm = distMap(model(asLv(sp, cur))), score = dm ? dm.mx : -1;
  const lo = Math.min(...wantList()), hi = Math.max(...wantList());
  for (let step = 0; step < steps; step++) {
    if (step === 80 && score < lo - 8) return;   // 오르막이 시작도 못 하면 새 배치로
    if (dm && score >= lo - 2) {
      const ws = wantList().filter(w => w - 1 <= score + 2);
      if (ws.length) { const lv = finish(R, ch, sp, cur, dm, pick(R, ws), new Set(wantList())); if (lv) { emit(lv); return; } }
    }
    const nx = mutate(R, sp, cur); if (!nx) continue;
    const d2 = distMap(model(asLv(sp, nx)));
    if (!d2) continue;
    const s2 = d2.mx > hi + 4 ? hi + 4 - (d2.mx - hi - 4) : d2.mx;   // 너무 깊어지면 되돌림
    if (s2 >= score || R() < .03) { cur = nx; dm = d2; score = s2; }
  }
}
function finish(R, ch, sp, cur, dm, mt, okSet) {   // mt 를 노리되, 그 장에 모자란 다른 이동 수(okSet)가 나와도 받는다
  const m = model(asLv(sp, cur)), cands = [];
  for (let s = 0; s < dm.keys.length; s++) {
    const d = dm.dist[s]; if (d < mt - 4 || d > mt) continue;
    const p = m.dec(dm.keys[s]); if (m.me.some(i => p[i] === m.goal[i])) continue;
    cands.push(s);
  }
  for (let t = 0; t < 4 && cands.length; t++) {
    const p = m.dec(dm.keys[pick(R, cands)]);
    const cs = cur.cars.map((c, i) => { const x = c.slice(); if (x[3] === "H") x[1] = p[i]; else x[0] = p[i]; return x; });
    const base = solveCalls(model(asLv(sp, { cars: cs, walls: cur.walls })), 0);
    if (!base) continue;
    const moved = [...new Set(base.acts.map(a => a[0]))].filter(i => cs[i][4] !== "ME" && !cs[i][5]);
    const still = cs.map((_, i) => i).filter(i => cs[i][4] !== "ME" && !cs[i][5] && !moved.includes(i));
    for (let k = 0; k < 3 && moved.length; k++) {
      const kinds = cs.map(c => c[4] === "ME" ? "ME" : "N");
      moved.slice().sort(() => R() - .5).slice(0, 1 + (R() < .35 ? 1 : 0)).forEach(i => kinds[i] = "P");   // 전화로 풀어야 하는 차 1~2대
      still.slice().sort(() => R() - .5).slice(0, 1 + Math.floor(R() * 2)).forEach(i => kinds[i] = "P");   // 안 움직여도 되는 P(미끼)
      const cs2 = cs.map((c, i) => { const x = [c[0], c[1], c[2], c[3], kinds[i]]; if (c[5]) x.push(c[5]); return x; });
      const lv = { w: sp.w, h: sp.h, exit: cs2[0][3] === "H" ? cs2[0][0] : cs2[0][1], cars: cs2 };
      if (cur.walls.length) lv.walls = cur.walls.map(x => x.slice());
      const r = solveCalls(model(lv), 2);
      if (!r || r.calls < 1 || !(r.moves === mt || okSet.has(r.moves)) || r.moves + 10 * r.calls > MAX_MIN) continue;
      if (!chapterOk(ch, lv, r)) continue;
      Object.assign(lv, { opt_calls: r.calls, opt_moves: r.moves, diff: r.moves + 4 * r.calls });
      return lv;
    }
  }
  return null;
}
// 장마다 새 요소가 퍼즐에 실제로 쓰이는지
export function chapterOk(ch, lv, r) {
  const used = len => r.acts.some(([i]) => lv.cars[i][2] === len);
  if (ch === 5) { if (!lv.walls || lv.walls.length < 2) return false; const o = solveCalls(model(lv, { noWalls: true }), 3); return !!o && better(o, r); }
  if (ch === 6) {   // 오토바이를 기둥으로 바꾸면 더 어렵거나 못 푼다 = 오토바이를 꼭 움직인다
    if (!used(1)) return false;
    const mo = lv.cars.map((c, i) => c[2] === 1 ? i : -1).filter(i => i > 0);
    const lv2 = { ...lv, cars: lv.cars.filter((_, i) => !mo.includes(i)), walls: (lv.walls || []).concat(mo.map(i => [lv.cars[i][0], lv.cars[i][1]])) };
    const o = solveCalls(model(lv2), 3); return !o || better(r, o);
  }
  if (ch === 7) { if (!r.acts.some(([i]) => lv.cars[i][5])) return false; const o = solveCalls(model(lv, { noOneway: true }), 3); return !!o && better(o, r); }
  if (ch === 8) return lv.cars[0][3] === "V";
  return lv.cars.filter(c => c[4] === "ME").length === 2;
}

// 장마다 고를 최소 이동 10개 (오름차순으로 놓인다. 평균이 장마다 오르고, 첫 판은 앞 장 끝보다 쉽다)
export const WANT = {
  5: [19, 21, 21, 22, 23, 24, 24, 25, 25, 26],
  6: [20, 21, 22, 23, 23, 24, 24, 25, 25, 26],
  7: [20, 21, 22, 23, 24, 24, 25, 25, 26, 27],
  8: [21, 22, 23, 24, 24, 25, 25, 26, 27, 28],
  9: [22, 23, 24, 25, 25, 26, 27, 27, 28, 29],
};
// 풀(pool)에서 WANT 를 채울 수 있는 만큼 고른다 → [고른 판들, 아직 모자란 이동 수]
function choose(pool, want) {
  const used = new Set(), got = [], miss = [];
  for (const w of want) { const j = pool.findIndex((lv, k) => !used.has(k) && lv.opt_moves === w); if (j < 0) miss.push(w); else { used.add(j); got.push(pool[j]); } }
  return [got, miss];
}
const sig = lv => JSON.stringify([lv.cars.map(c => c.slice(0, 4)), lv.walls || []]);

// ── 일꾼 / 대장 ──
if (!isMainThread) {
  const { ch, seed, miss } = workerData;
  let need = miss.slice();
  parentPort.on("message", m => { need = m; });
  for (let k = 0; ; k++) {
    climb(ch, seed + k * 7919, () => need, lv => parentPort.postMessage(lv));
    await new Promise(r => setImmediate(r));   // 대장이 보낸 '모자란 이동 수'를 받는다
    if (!need.length) break;
  }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), arg = (k, d) => a.includes(k) ? a[a.indexOf(k) + 1] : d;
  const seed = Number(arg("--seed", 11)), jobs = Number(arg("--jobs", Math.max(1, os.cpus().length - 1)));
  const chs = a.includes("--only") ? arg("--only").split(",").map(x => Number(x) - 1) : [5, 6, 7, 8, 9];   // --only 6,7 = 6장·7장만 다시
  const file = path.join(HERE, "game", "levels.json"), old = JSON.parse(fs.readFileSync(file, "utf8"));
  const prog = path.join(os.tmpdir(), "g001_gen_ch6.json"), saved = fs.existsSync(prog) ? JSON.parse(fs.readFileSync(prog, "utf8")) : {};
  const pool = {}; for (const c of [5, 6, 7, 8, 9]) pool[c] = (saved[c] || []).slice();
  for (const c of [5, 6, 7, 8, 9]) if (!chs.includes(c) && !pool[c].length && old.length >= 51 + c * 10 - 50 + 9) pool[c] = old.slice(c * 10, c * 10 + 10);
  const workers = [], missOf = c => choose(pool[c], WANT[c])[1], t0 = Date.now();
  let k = 0;
  await new Promise(res => {
    // 일꾼은 '모자란 판이 가장 많은 장'에 붙는다. 장이 다 차면 그 장 일꾼을 거두고 다른 장으로 보낸다
    const spawn = () => {
      const left = chs.filter(c => missOf(c).length);
      if (!left.length) return false;
      const c = left.sort((x, y) => (missOf(y).length / (1 + workers.filter(w => w.__ch === y).length)) - (missOf(x).length / (1 + workers.filter(w => w.__ch === x).length)))[0];
      const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { ch: c, seed: seed * 100003 + c * 1009 + (k++) * 31337, miss: missOf(c) } });
      wk.__ch = c; workers.push(wk);
      wk.on("message", lv => {
        if (pool[c].some(x => sig(x) === sig(lv))) return;
        pool[c].push(lv); saved[c] = pool[c]; fs.writeFileSync(prog, JSON.stringify(saved));
        const miss = missOf(c);
        console.log(`${((Date.now() - t0) / 60e3).toFixed(1)}분 ${c + 1}장 +이동${lv.opt_moves}·전화${lv.opt_calls} (풀 ${pool[c].length}) 모자람 [${miss}]`);
        workers.filter(w => w.__ch === c).forEach(w => w.postMessage(miss));
        if (!miss.length) {
          for (const w of workers.filter(w => w.__ch === c)) { w.terminate(); workers.splice(workers.indexOf(w), 1); if (!spawn() && !workers.length) res(); }
          if (!chs.some(x => missOf(x).length)) { workers.forEach(w => w.terminate()); res(); }
        }
      });
      wk.on("error", e => console.error(c, e));
      return true;
    };
    for (let j = 0; j < jobs; j++) if (!spawn()) break;
    if (!workers.length) res();
  });
  const out = old.slice(0, 50);
  for (const c of [5, 6, 7, 8, 9]) {
    const [got, miss] = choose(pool[c], WANT[c]);
    if (miss.length) { console.error(`${c + 1}장 모자람 ${miss}`); process.exit(1); }
    got.forEach(lv => { const { n, ...rest } = lv; out.push(rest); });
  }
  out.forEach((lv, i) => { lv.n = i + 1; });
  fs.writeFileSync(file, JSON.stringify(out, null, 1));
  fs.rmSync(prog, { force: true });
  console.log(`레벨 ${out.length}개 → python3 tools/gen_levels.py --inject-only`);
}
