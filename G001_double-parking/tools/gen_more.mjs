#!/usr/bin/env node
// G001 이중주차 탈출 — 레벨 21~50 생성기 (2026-11-30 레벨 확장). Node 표준 기능만, 설치 없음.
//
// 사용: node tools/gen_more.mjs [--seed 7] [--only 23,41-45] [--jobs 8]
//       중간 결과는 임시 폴더(os.tmpdir()/g001_gen_more.json)에 쌓여, 끊겨도 다시 돌리면 이어서 한다
//       → game/levels.json 의 1~20 은 그대로 두고(진행 저장 유지) 21~50 을 채운다. 끝나면
//         python3 tools/gen_levels.py --inject-only 로 index.html 에 넣는다
//
// 챕터 (10레벨마다 새 요소 하나, 규칙은 그대로)
//   3장 21~30  6×6, 출구 줄이 바뀐다(1·3·4번째 줄 → 화면 2·4·5행)
//   4장 31~40  7×7 넓은 주차장
//   5장 41~50  7×7 + 4칸 버스 (최적해에서 버스가 꼭 움직임)
//
// 방법 (오르막 탐색)
//   1) 차를 무작위로 놓고, 전부 N 으로 볼 때 도달 가능한 상태 전체를 BFS → 목표(내 차가 오른쪽 끝)에서 거꾸로 BFS 해
//      '가장 먼 상태까지 거리'를 점수로 삼는다. 차 하나 빼기·더하기·옮기기로 점수가 줄지 않으면 받아들인다
//   2) 점수가 목표 근처가 되면 그 거리의 상태를 시작 배치로 고르고, 최적해에서 움직이는 차 일부를 P(전화)로,
//      안 움직이는 차 일부를 P(미끼)로 정한다
//   3) 실제 규칙(전화 최소가 먼저, 그다음 이동 최소)으로 다시 풀어 (전화, 이동) 이 목표와 맞으면 채택
//   6시 제한: 최적 시간(이동 1분 + 전화 10분) ≤ 48분
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_MIN = 48;

// 목표 (전화, 이동). 챕터 첫 판은 앞 챕터 끝보다 낮게(톱니), 챕터 안에서는 대체로 오른다
export const TARGET = {
  21: [1, 13], 22: [2, 12], 23: [1, 15], 24: [2, 14], 25: [1, 17],
  26: [2, 16], 27: [1, 18], 28: [2, 18], 29: [1, 20], 30: [2, 20],
  31: [1, 14], 32: [1, 16], 33: [2, 16], 34: [1, 19], 35: [2, 18],
  36: [1, 21], 37: [2, 20], 38: [1, 23], 39: [2, 22], 40: [2, 24],
  41: [1, 17], 42: [1, 19], 43: [2, 19], 44: [1, 22], 45: [2, 21],
  46: [1, 24], 47: [2, 23], 48: [1, 26], 49: [2, 25], 50: [2, 27],
};
function spec(no) {
  if (no <= 30) return { w: 6, h: 6, exits: [1, 3, 4], ncars: [9, 13], truck: .25, bus: 0 };
  if (no <= 40) return { w: 7, h: 7, exits: [3], ncars: [12, 17], truck: .3, bus: 0 };
  return { w: 7, h: 7, exits: [2, 3, 4], ncars: [11, 16], truck: .25, bus: 2 };
}

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const pick = (R, a) => a[Math.floor(R() * a.length)];
const cellsOf = (r, c, ln, d) => Array.from({ length: ln }, (_, k) => d === "H" ? [r, c + k] : [r + k, c]);

// ── 판 모델: cars = [[r,c,len,dir,kind]] ──
export function model(w, h, ex, cars) {
  const n = cars.length, fixed = cars.map(([r, c, ln, d]) => d === "H" ? r : c), len = cars.map(x => x[2]), hz = cars.map(x => x[3] === "H");
  const start = cars.map(([r, c, ln, d]) => d === "H" ? c : r), B = 7;
  const enc = p => { let k = 0; for (let i = 0; i < n; i++) k = k * B + p[i]; return k; };
  const dec = k => { const p = new Array(n); for (let i = n - 1; i >= 0; i--) { p[i] = k % B; k = Math.floor(k / B); } return p; };
  const grid = new Int8Array(w * h);
  function fill(p) {
    grid.fill(-1);
    for (let i = 0; i < n; i++) for (let j = 0; j < len[i]; j++) grid[hz[i] ? fixed[i] * w + p[i] + j : (p[i] + j) * w + fixed[i]] = i;
  }
  // 이웃 상태 (movable 비트가 선 차만)
  function each(p, movable, fn) {
    fill(p);
    for (let i = 0; i < n; i++) {
      if (movable !== undefined && !(movable[i])) continue;
      const lim = hz[i] ? w : h, f = fixed[i], ln = len[i];
      for (const st of [-1, 1]) for (let v = p[i] + st; ; v += st) {
        const head = st < 0 ? v : v + ln - 1; if (head < 0 || head >= lim) break;
        if (grid[hz[i] ? f * w + head : head * w + f] !== -1) break;
        fn(i, v);
      }
    }
  }
  const goalV = w - len[0];
  return { w, h, ex, cars, n, start, enc, dec, each, goalV, len };
}

// 도달 가능한 전체 + 목표까지 거리
export function distMap(m, cap = 500_000) {
  const idx = new Map(), keys = [];
  const k0 = m.enc(m.start); idx.set(k0, 0); keys.push(k0);
  const adj = [];
  for (let s = 0; s < keys.length; s++) {
    const p = m.dec(keys[s]), nb = [];
    m.each(p, undefined, (i, v) => { const o = p[i]; p[i] = v; const k = m.enc(p); p[i] = o; let t = idx.get(k); if (t === undefined) { t = keys.length; idx.set(k, t); keys.push(k); } nb.push(t); });
    adj.push(nb);
    if (keys.length > cap) return null;
  }
  const dist = new Int32Array(keys.length).fill(-1), q = [];
  for (let s = 0; s < keys.length; s++) if (m.dec(keys[s])[0] === m.goalV) { dist[s] = 0; q.push(s); }
  if (!q.length) return null;
  for (let hd = 0; hd < q.length; hd++) { const s = q[hd]; for (const t of adj[s]) if (dist[t] < 0) { dist[t] = dist[s] + 1; q.push(t); } }
  let mx = 0; for (const d of dist) if (d > mx) mx = d;
  return { keys, dist, mx, size: keys.length };
}

// 실제 규칙 최적해: 전화 최소 → 이동 최소. P 차 중 어떤 차를 부를지(부분집합)를 작은 것부터, 그 안에서 BFS
export function solveCalls(m, maxCalls = 3) {
  const P = m.cars.map((c, i) => c[4] === "P" ? i : -1).filter(i => i >= 0);
  const subsets = c => { const out = []; const rec = (s, a) => { if (a.length === c) { out.push(a.slice()); return; } for (let j = s; j < P.length; j++) { a.push(P[j]); rec(j + 1, a); a.pop(); } }; rec(0, []); return out; };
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
  let fr = [k0], d = 0;
  if (m.start[0] === m.goalV) return { moves: 0, acts: [] };
  while (fr.length && d < limit) {
    d++; const nf = [];
    for (const k of fr) {
      const p = m.dec(k);
      let found = null;
      m.each(p, mov, (i, v) => {
        if (found !== null) return;
        const o = p[i]; p[i] = v; const nk = m.enc(p); p[i] = o;
        if (prev.has(nk)) return;
        prev.set(nk, k); act.set(nk, [i, v]);
        if (i === 0 && v === m.goalV) found = nk; else nf.push(nk);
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

// ── 오르막 탐색 ──
function randomCar(R, sp, ex, occ, ln) {
  for (let t = 0; t < 60; t++) {
    const d = R() < .5 ? "H" : "V";
    const r = d === "H" ? Math.floor(R() * sp.h) : Math.floor(R() * (sp.h - ln + 1));
    const c = d === "H" ? Math.floor(R() * (sp.w - ln + 1)) : Math.floor(R() * sp.w);
    if (d === "H" && r === ex) continue;   // 출구 줄 가로 차는 영원히 못 빠짐
    const cs = cellsOf(r, c, ln, d);
    if (cs.some(([a, b]) => occ.has(a * 10 + b))) continue;
    return [r, c, ln, d, "N"];
  }
  return null;
}
const occOf = cars => { const s = new Set(); cars.forEach(([r, c, ln, d]) => cellsOf(r, c, ln, d).forEach(([a, b]) => s.add(a * 10 + b))); return s; };
function lenPick(R, sp, cars) {
  const nb = cars.filter(c => c[2] === 4).length;
  if (sp.bus && nb < sp.bus && R() < .5) return 4;
  return R() < sp.truck ? 3 : 2;
}
function initial(R, sp) {
  const ex = pick(R, sp.exits), cars = [[ex, Math.floor(R() * 2), 2, "H", "ME"]];
  const want = sp.ncars[0] + Math.floor(R() * (sp.ncars[1] - sp.ncars[0] + 1));
  if (sp.bus) { const b = randomCar(R, sp, ex, occOf(cars), 4); if (b) cars.push(b); }
  for (let t = 0; t < 400 && cars.length < want + 1; t++) { const c = randomCar(R, sp, ex, occOf(cars), lenPick(R, sp, cars)); if (c) cars.push(c); }
  return { ex, cars };
}
function mutate(R, sp, L) {
  const cars = L.cars.map(c => c.slice()), r = R();
  const n = cars.length - 1;
  if (r < .3 && n > sp.ncars[0]) {
    const i = 1 + Math.floor(R() * n);
    if (sp.bus && cars[i][2] === 4 && cars.filter(c => c[2] === 4).length <= 1) return null;
    cars.splice(i, 1);
  } else if (r < .6 && n < sp.ncars[1]) {
    const c = randomCar(R, sp, L.ex, occOf(cars), lenPick(R, sp, cars)); if (!c) return null; cars.push(c);
  } else {
    const i = 1 + Math.floor(R() * n), ln = cars[i][2]; cars.splice(i, 1);
    const c = randomCar(R, sp, L.ex, occOf(cars), ln); if (!c) return null; cars.splice(i, 0, c);
  }
  return { ex: L.ex, cars };
}

function tryLevel(no, seed) {
  const R = rng(seed), sp = spec(no), [ct, mt] = TARGET[no];
  let cur = initial(R, sp), m = model(sp.w, sp.h, cur.ex, cur.cars), dm = distMap(m);
  let score = dm ? dm.mx : -1;
  const want = mt - ct + 1;   // 전부 N 일 때 이 정도 깊이면 전화로 몇 수 늘어 목표에 닿는다
  for (let step = 0; step < 500; step++) {
    if (score >= want - 2) {
      const lv = finish(R, no, sp, cur, dm);
      if (lv) return lv;
    }
    const nx = mutate(R, sp, cur); if (!nx) continue;
    const m2 = model(sp.w, sp.h, nx.ex, nx.cars), d2 = distMap(m2);
    if (!d2) continue;
    const s2 = d2.mx > want + 6 ? want + 6 - (d2.mx - want - 6) : d2.mx;   // 너무 깊어지면 되돌림
    if (s2 >= score || R() < .03) { cur = nx; dm = d2; score = s2; }
  }
  return null;
}
function finish(R, no, sp, cur, dm) {
  const [ct, mt] = TARGET[no], m = model(sp.w, sp.h, cur.ex, cur.cars);
  const cands = [];
  for (let s = 0; s < dm.keys.length; s++) { const d = dm.dist[s]; if (d >= mt - 4 - ct && d <= mt) cands.push(s); }
  for (let t = 0; t < 8 && cands.length; t++) {
    const p = m.dec(dm.keys[pick(R, cands)]);
    const cs = cur.cars.map((c, i) => { const x = c.slice(); if (x[3] === "H") x[1] = p[i]; else x[0] = p[i]; return x; });
    const m0 = model(sp.w, sp.h, cur.ex, cs), base = solveCalls(m0, 0);
    if (!base) continue;
    const moved = [...new Set(base.acts.map(a => a[0]))].filter(i => i !== 0), still = cs.map((_, i) => i).filter(i => i && !moved.includes(i));
    for (let k = 0; k < 6 && moved.length >= ct; k++) {
      const kinds = cs.map((c, i) => i ? "N" : "ME");
      const sh = moved.slice().sort(() => R() - .5).slice(0, ct + (R() < .5 ? 1 : 0));
      sh.forEach(i => kinds[i] = "P");
      still.slice().sort(() => R() - .5).slice(0, 1 + Math.floor(R() * 3)).forEach(i => kinds[i] = "P");
      const cs2 = cs.map((c, i) => [c[0], c[1], c[2], c[3], kinds[i]]), m2 = model(sp.w, sp.h, cur.ex, cs2), r = solveCalls(m2, 3);
      if (!r || r.calls !== ct || Math.abs(r.moves - mt) > 1 || r.moves + 10 * r.calls > MAX_MIN) continue;
      if (sp.bus && !r.acts.some(([i]) => cs2[i][2] === 4)) continue;
      const lv = { cars: cs2, opt_calls: r.calls, opt_moves: r.moves, diff: r.moves + 4 * r.calls };
      if (sp.w !== 6 || sp.h !== 6 || cur.ex !== 2) Object.assign(lv, { w: sp.w, h: sp.h, exit: cur.ex });
      return { lv, err: Math.abs(r.moves - mt) };
    }
  }
  return null;
}

// ── 일꾼 / 대장 ──
if (!isMainThread) {
  const { no, seed } = workerData;
  let best = null;
  for (let k = 0; ; k++) {
    const r = tryLevel(no, seed + k * 7919);
    if (r && (!best || r.err < best.err)) best = r;
    if (best && (best.err === 0 || k > 30)) break;
  }
  parentPort.postMessage(best.lv);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), arg = (k, d) => a.includes(k) ? a[a.indexOf(k) + 1] : d;
  const seed = Number(arg("--seed", 7)), jobs = Number(arg("--jobs", Math.max(1, os.cpus().length - 1)));
  let only = null;
  if (a.includes("--only")) { only = new Set(); for (const part of arg("--only").split(",")) { const [x, y] = part.split("-").map(Number); for (let i = x; i <= (y || x); i++) only.add(i); } }
  const file = path.join(HERE, "game", "levels.json"), old = JSON.parse(fs.readFileSync(file, "utf8"));
  const prog = path.join(os.tmpdir(), "g001_gen_more.json"), saved = fs.existsSync(prog) ? JSON.parse(fs.readFileSync(prog, "utf8")) : {};
  const out = old.slice(0, 50); while (out.length < 50) out.push(null);
  for (const [no, lv] of Object.entries(saved)) if (!only || !only.has(Number(no))) out[no - 1] = lv;
  const todo = []; for (let no = 21; no <= 50; no++) if ((only && only.has(no)) || !out[no - 1]) todo.push(no);
  let running = 0, done = 0;
  await new Promise(res => {
    const next = () => {
      if (!todo.length && !running) return res();
      while (running < jobs && todo.length) {
        const no = todo.shift(); running++;
        const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { no, seed: seed * 100003 + no * 101 } });
        wk.on("message", lv => {
          lv.n = no; out[no - 1] = lv; done++;
          saved[no] = lv; fs.writeFileSync(prog, JSON.stringify(saved));
          console.log(`L${no} ${lv.w || 6}×${lv.h || 6} 출구${(lv.exit ?? 2) + 1}행 차${lv.cars.length} 전화${lv.opt_calls} 이동${lv.opt_moves} (목표 ${TARGET[no]})`);
        });
        wk.on("exit", () => { running--; next(); });
        wk.on("error", e => console.error(no, e));
      }
    };
    next();
  });
  if (out.some(x => !x)) { console.error("빈 레벨이 있어 저장하지 않음"); process.exit(1); }
  fs.writeFileSync(file, JSON.stringify(out, null, 1));
  fs.rmSync(prog, { force: true });
  console.log(`레벨 ${out.filter(Boolean).length}개 → python3 tools/gen_levels.py --inject-only`);
}
