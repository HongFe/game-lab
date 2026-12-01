#!/usr/bin/env node
// G021 꼬마 주차요원 — 레벨 61~100 생성기 (2026-12-01 확장). Node 표준 기능만, 설치 없음.
//
// 사용: node tools/gen_more.mjs [--seed 61] [--only 61-70,83] [--jobs 9]
//       중간 결과는 os.tmpdir()/g021_gen_more.json 에 쌓여, 끊겨도 다시 돌리면 이어서 한다
//       → game/levels.json 의 1~60 은 그대로 두고 61~100 을 채운다. 끝나면 python3 tools/gen_levels.py --inject-only
//
// 아이용이라 한 묶음에 새 것 하나, 모두 6×6(칸 52px), 실패·시간 제한 없음
//   61~70  꼬마 차: 1칸짜리 색 차(자기 1칸 주차칸). 61레벨부터 묶음마다 꼭 1대
//   71~80  긴 버스: 4칸 회색 버스 1대 (버스를 못 움직이게 하면 더 오래 걸려야 채택 = 버스가 퍼즐에 쓰임)
//   81~90  차단기: 색 차를 자기 칸에 넣으면 같은 색 차단기가 열린다. 차단기 위에 차가 있으면 그 색 차는 칸에서 못 나온다
//          (차단기를 고깔로 바꾸면 더 오래 걸리거나 못 풀어야 채택 = 차단기를 꼭 지나간다)
//   91~100 배운 것 모두 (꼬마 차·버스·차단기 1~2개)
// 레벨 데이터: { n, cars:[[r,c,len,dir,kind(C/G),col,tgt]], cones:[[r,c]], gates?:[[r,c,col]], opt_moves }
// 방법: gen_levels.py 의 오르막 탐색과 같다. '모두 칸에 든 상태'에서 차를 옮겨 가며 '가장 먼 배치'를 키우고,
//       목표 최소 수와 정확히 같은 거리의 상태를 시작 배치로 고른다. 밀기는 되돌릴 수 있어 상태 그래프는 양방향
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const N = 6, FIRST = 61, LAST = 100;
// [색 차, 회색 차, 고깔, 최소 이동] — 묶음 첫 판은 앞 묶음 끝보다 쉬움(쉬어 가기), 묶음 안에서는 한 판에 +1 이하
export const TABLE = {
  61: [5, 5, 1, 18], 62: [5, 5, 2, 19], 63: [5, 5, 1, 20], 64: [5, 6, 1, 21], 65: [5, 5, 2, 22], 66: [5, 6, 1, 22], 67: [5, 6, 2, 23], 68: [5, 6, 1, 23], 69: [5, 6, 2, 24], 70: [5, 6, 1, 25],
  71: [5, 5, 1, 19], 72: [5, 5, 2, 20], 73: [5, 5, 1, 21], 74: [5, 6, 1, 22], 75: [5, 5, 2, 23], 76: [5, 6, 1, 23], 77: [5, 6, 2, 24], 78: [5, 6, 1, 24], 79: [5, 6, 2, 25], 80: [5, 6, 1, 26],
  81: [5, 5, 1, 20], 82: [5, 5, 1, 21], 83: [5, 5, 2, 22], 84: [5, 6, 1, 23], 85: [5, 5, 1, 24], 86: [5, 6, 2, 24], 87: [5, 6, 1, 25], 88: [5, 6, 1, 25], 89: [5, 6, 2, 26], 90: [5, 6, 1, 27],
  91: [5, 5, 1, 21], 92: [5, 5, 2, 22], 93: [5, 6, 1, 23], 94: [5, 6, 1, 24], 95: [5, 5, 2, 25], 96: [5, 6, 1, 25], 97: [5, 6, 2, 26], 98: [5, 6, 1, 26], 99: [5, 6, 1, 27], 100: [5, 6, 2, 28],
};
function spec(no) {
  const [nC, nG, nCone, opt] = TABLE[no], b = Math.floor((no - 1) / 10);   // 6 = 61~70
  const sp = { nC, nG, nCone, opt, smallC: 0, smallG: 0, bus: 0, gates: 0, ctruck: 1 };
  if (b === 6) Object.assign(sp, { smallC: 1, smallG: no % 2 });
  if (b === 7) Object.assign(sp, { smallC: no % 3 === 0 ? 1 : 0, bus: 1 });
  if (b === 8) Object.assign(sp, { smallC: no % 3 === 1 ? 1 : 0, gates: 1 });
  if (b === 9) Object.assign(sp, { smallC: no % 2, bus: no % 3 === 0 ? 1 : 0, gates: no >= 96 && no % 2 === 0 ? 2 : 1 });
  return sp;
}
export const blockOf = no => Math.floor((no - 1) / 10);

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cellsOf = (r, c, ln, d) => Array.from({ length: ln }, (_, k) => d === "H" ? [r, c + k] : [r + k, c]);

// ── 규칙 (게임 mkModel·gridOf·movesOf 와 같다) ──
export function model(lv, opt = {}) {
  const n = lv.n, cars = lv.cars, m = { n, len: [], h: [], fix: [], kind: [], tgt: [], col: [], cone: new Int8Array(n * n), colorIdx: [], gates: [] };
  cars.forEach(([r, c, ln, d, k, col, t], i) => { m.len.push(ln); m.h.push(d === "H"); m.fix.push(d === "H" ? r : c); m.kind.push(k); m.tgt.push(t); m.col.push(col); if (k === "C") m.colorIdx.push(i); });
  lv.cones.forEach(([r, c]) => m.cone[r * n + c] = 1);
  (opt.freeze || []).forEach(i => { const [r, c, ln, d] = cars[i]; cellsOf(r, c, ln, d).forEach(([a, b]) => m.cone[a * n + b] = 1); });
  (lv.gates || []).forEach(([r, c, col]) => { if (opt.gateAsCone) m.cone[r * n + c] = 1; else m.gates.push({ cell: r * n + c, key: cars.findIndex(x => x[4] === "C" && x[5] === col) }); });
  m.frozen = new Set(opt.freeze || []);
  m.start = cars.map(([r, c, ln, d]) => d === "H" ? c : r);
  return m;
}
const grid = new Int8Array(64);
function fill(m, p) {
  const n = m.n; grid.fill(-1, 0, n * n);
  for (let j = 0; j < n * n; j++) if (m.cone[j]) grid[j] = -2;
  for (const g of m.gates) if (p[g.key] !== m.tgt[g.key]) grid[g.cell] = -2;   // 닫힌 차단기
  for (let i = 0; i < p.length; i++) { if (m.frozen.has(i)) continue; for (let j = 0; j < m.len[i]; j++) grid[m.h[i] ? m.fix[i] * n + p[i] + j : (p[i] + j) * n + m.fix[i]] = i; }
}
function each(m, p, fn) {
  fill(m, p); const n = m.n;
  for (let i = 0; i < p.length; i++) {
    if (m.frozen.has(i)) continue;
    if (m.gates.some(g => g.key === i && p[i] === m.tgt[i] && grid[g.cell] >= 0)) continue;   // 차단기 위에 차가 있으면 그 색 차는 칸에 그대로
    const f = m.fix[i], ln = m.len[i], h = m.h[i];
    for (const st of [-1, 1]) for (let v = p[i] + st; ; v += st) {
      const head = st < 0 ? v : v + ln - 1; if (head < 0 || head >= n) break;
      if ((h ? grid[f * n + head] : grid[head * n + f]) !== -1) break;
      fn(i, v);
    }
  }
}
export const isGoal = (m, p) => m.colorIdx.every(i => p[i] === m.tgt[i]);
const enc = p => { let k = 0; for (let i = 0; i < p.length; i++) k = k * N + p[i]; return k; };
const dec = (k, len) => { const p = new Array(len); for (let i = len - 1; i >= 0; i--) { p[i] = k % N; k = Math.floor(k / N); } return p; };

export function minMoves(m, start) {   // BFS 최소 수 (없으면 -1)
  if (isGoal(m, start)) return 0;
  const seen = new Set([enc(start)]); let fr = [start], d = 0;
  while (fr.length) {
    d++; const nf = []; let found = false;
    for (const p of fr) {
      each(m, p, (i, v) => { if (found) return; const q = p.slice(); q[i] = v; const k = enc(q); if (seen.has(k)) return; seen.add(k); if (isGoal(m, q)) found = true; else nf.push(q); });
      if (found) return d;
    }
    fr = nf;
  }
  return -1;
}
// 연결된 상태 전체 + 목표까지 거리
function distMap(m, start, cap = 150_000) {
  const idx = new Map(), keys = [enc(start)], adj = [];
  idx.set(keys[0], 0);
  for (let s = 0; s < keys.length; s++) {
    const p = dec(keys[s], start.length), nb = [];
    each(m, p, (i, v) => { const o = p[i]; p[i] = v; const k = enc(p); p[i] = o; let t = idx.get(k); if (t === undefined) { t = keys.length; idx.set(k, t); keys.push(k); } nb.push(t); });
    adj.push(nb);
    if (keys.length > cap) return null;
  }
  const dist = new Int32Array(keys.length).fill(-1), q = [];
  for (let s = 0; s < keys.length; s++) if (isGoal(m, dec(keys[s], start.length))) { dist[s] = 0; q.push(s); }
  for (let h = 0; h < q.length; h++) for (const t of adj[q[h]]) if (dist[t] < 0) { dist[t] = dist[q[h]] + 1; q.push(t); }
  let mx = 0; for (const d of dist) if (d > mx) mx = d;
  return { keys, dist, mx };
}

// ── 배치: 모두 칸에 든 상태 ──
function place(R, occ, ln, banned) {
  for (let t = 0; t < 120; t++) {
    const d = R() < .5 ? "H" : "V";
    const r = d === "H" ? Math.floor(R() * N) : Math.floor(R() * (N - ln + 1)), c = d === "H" ? Math.floor(R() * (N - ln + 1)) : Math.floor(R() * N);
    const cs = cellsOf(r, c, ln, d);
    if (cs.some(([a, b]) => occ.has(a * N + b))) continue;
    if (banned && banned(r, c, ln, d)) continue;
    cs.forEach(([a, b]) => occ.add(a * N + b));
    return [r, c, ln, d];
  }
  return null;
}
function carSpecs(sp) {
  const cs = [];
  // 색 차 순서: 2칸 → 꼬마 차(1칸) → 색 트럭. 새 차 그림(5판마다)은 앞쪽 2칸 색 차에 입힌다
  for (let j = 0; j < sp.nC; j++) cs.push(["C", j, j >= sp.nC - sp.ctruck ? 3 : j >= sp.nC - sp.ctruck - sp.smallC ? 1 : 2]);
  for (let j = 0; j < sp.nG; j++) cs.push(["G", -1, j < sp.bus ? 4 : j < sp.bus + sp.smallG ? 1 : 0]);
  return cs;
}
function layout(R, sp) {
  const occ = new Set(), cones = [], cars = [], gates = [];
  for (let k = 0; k < sp.nCone; k++) { const c = place(R, occ, 1); if (!c) return null; cones.push([c[0], c[1]]); }
  for (const [kind, col, ln0] of carSpecs(sp)) {
    const ln = ln0 || (R() < .25 ? 3 : 2), c = place(R, occ, ln);
    if (!c) return null;
    cars.push([...c, kind, col, kind === "C" ? (c[3] === "H" ? c[1] : c[0]) : -1]);
  }
  for (let k = 0; k < sp.gates; k++) { const g = gateCell(R, cars, cones, gates, k); if (!g) return null; gates.push(g); }
  return { cars, cones, gates };
}
// 차단기: 열쇠 색 차의 줄 밖, 빈 칸(목표 상태에서), 고깔·다른 차단기와 안 겹침
function gateCell(R, cars, cones, gates, k) {
  const occ = new Set(); cars.forEach(([r, c, ln, d]) => cellsOf(r, c, ln, d).forEach(([a, b]) => occ.add(a * N + b))); cones.forEach(([a, b]) => occ.add(a * N + b)); gates.forEach(([a, b]) => occ.add(a * N + b));
  const keys = cars.map((c, i) => i).filter(i => cars[i][4] === "C" && cars[i][2] !== 1 && !gates.some(g => g[2] === cars[i][5]));
  for (let t = 0; t < 80 && keys.length; t++) {
    const key = cars[keys[Math.floor(R() * keys.length)]], r = Math.floor(R() * N), c = Math.floor(R() * N);
    if (occ.has(r * N + c)) continue;
    if (key[3] === "H" ? r === key[0] : c === key[1]) continue;
    return [r, c, key[5]];
  }
  return null;
}
const toLv = L => { const lv = { n: N, cars: L.cars, cones: L.cones }; if (L.gates.length) lv.gates = L.gates; return lv; };
function mutate(R, sp, L) {
  const cars = L.cars.map(c => c.slice()), cones = L.cones.map(c => c.slice()), gates = L.gates.map(g => g.slice()), r = R();
  if (gates.length && r < .15) { const j = Math.floor(R() * gates.length); gates.splice(j, 1); const g = gateCell(R, cars, cones, gates, j); if (!g) return null; gates.splice(j, 0, g); return { cars, cones, gates }; }
  if (cones.length && r < .25) {
    const j = Math.floor(R() * cones.length); cones.splice(j, 1);
    const occ = new Set(); cars.forEach(([a, b, ln, d]) => cellsOf(a, b, ln, d).forEach(([x, y]) => occ.add(x * N + y))); cones.forEach(([a, b]) => occ.add(a * N + b)); gates.forEach(([a, b]) => occ.add(a * N + b));
    const c = place(R, occ, 1); if (!c) return null; cones.splice(j, 0, [c[0], c[1]]); return { cars, cones, gates };
  }
  const i = Math.floor(R() * cars.length), [, , ln, , kind, col] = cars[i];
  const occ = new Set(); cars.forEach(([a, b, l, d], j) => { if (j !== i) cellsOf(a, b, l, d).forEach(([x, y]) => occ.add(x * N + y)); }); cones.forEach(([a, b]) => occ.add(a * N + b)); gates.forEach(([a, b]) => occ.add(a * N + b));
  const gOf = gates.find(g => g[2] === col && kind === "C");
  const c = place(R, occ, ln, gOf ? (rr, cc, l, d) => d === "H" ? rr === gOf[0] : cc === gOf[1] : null);
  if (!c) return null;
  cars[i] = [...c, kind, col, kind === "C" ? (c[3] === "H" ? c[1] : c[0]) : -1];
  return { cars, cones, gates };
}

export function tryLevel(no, seed) {
  const R = rng(seed), sp = spec(no);
  let L = null; for (let t = 0; t < 50 && !L; t++) L = layout(R, sp);
  if (!L) return null;
  let m = model(toLv(L)), dm = distMap(m, m.start);
  for (let t = 0; t < 30 && !dm; t++) { L = layout(R, sp) || L; m = model(toLv(L)); dm = distMap(m, m.start); }
  if (!dm) return null;
  for (let step = 0; step < 900; step++) {
    if (dm.mx >= sp.opt) { const lv = pick(R, no, sp, L, m, dm); if (lv) return lv; }
    if (step === 120 && dm.mx < sp.opt - 8) return null;
    const nx = mutate(R, sp, L); if (!nx) continue;
    const m2 = model(toLv(nx)), d2 = distMap(m2, m2.start);
    if (!d2) continue;
    if (d2.mx >= dm.mx || R() < .05) { L = nx; m = m2; dm = d2; }
  }
  return null;
}
function pick(R, no, sp, L, m, dm) {
  const cands = [];
  for (let s = 0; s < dm.keys.length; s++) if (dm.dist[s] === sp.opt) { const p = dec(dm.keys[s], L.cars.length); if (m.colorIdx.every(i => p[i] !== m.tgt[i])) cands.push(p); }
  for (let t = 0; t < 12 && cands.length; t++) {
    const p = cands.splice(Math.floor(R() * cands.length), 1)[0];
    const cars = L.cars.map((c, i) => { const x = c.slice(); if (x[3] === "H") x[1] = p[i]; else x[0] = p[i]; return x; });
    const lv = { ...toLv({ ...L, cars }), opt_moves: sp.opt };
    if (!elementOk(no, lv)) continue;
    return lv;
  }
  return null;
}
// 새 요소가 퍼즐에 쓰이는가 (게임 자체 검사 [D] 와 같은 기준)
export function elementOk(no, lv) {
  const m = model(lv), opt = lv.opt_moves, b = blockOf(no);
  const harder = mm => { const k = minMoves(mm, mm.start); return k < 0 || k > opt; };
  if (lv.gates) for (const g of lv.gates) { const mm = model({ ...lv, gates: lv.gates.filter(x => x !== g), cones: lv.cones.concat([[g[0], g[1]]]) }); if (!harder(mm)) return false; }
  const bus = lv.cars.findIndex(c => c[2] === 4);
  if (b === 7 && !(bus >= 0 && harder(model(lv, { freeze: [bus] })))) return false;
  if (b === 6 && !lv.cars.some(c => c[4] === "C" && c[2] === 1)) return false;
  if (b === 8 && !(lv.gates && lv.gates.length)) return false;
  return minMoves(m, m.start) === opt;
}

// ── 일꾼 / 대장 ──
if (!isMainThread) {
  const { no, seed } = workerData;
  let lv = null;
  for (let k = 0; !lv; k++) lv = tryLevel(no, seed + k * 7919);
  parentPort.postMessage(lv);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), arg = (k, d) => a.includes(k) ? a[a.indexOf(k) + 1] : d;
  const seed = Number(arg("--seed", 61)), jobs = Number(arg("--jobs", Math.max(1, os.cpus().length - 1)));
  let only = null;
  if (a.includes("--only")) { only = new Set(); for (const part of arg("--only").split(",")) { const [x, y] = part.split("-").map(Number); for (let i = x; i <= (y || x); i++) only.add(i); } }
  const file = path.join(HERE, "game", "levels.json"), old = JSON.parse(fs.readFileSync(file, "utf8"));
  const prog = path.join(os.tmpdir(), "g021_gen_more.json"), saved = fs.existsSync(prog) ? JSON.parse(fs.readFileSync(prog, "utf8")) : {};
  const slot = {}; for (let no = FIRST; no <= LAST; no++) if (old[no - 1] && !(only && only.has(no))) slot[no] = old[no - 1];
  for (const [no, lv] of Object.entries(saved)) if (!only || !only.has(Number(no))) slot[no] = lv;
  const todo = []; for (let no = FIRST; no <= LAST; no++) if (!slot[no]) todo.push(no);
  let running = 0;
  await new Promise(res => {
    const next = () => {
      if (!todo.length && !running) return res();
      while (running < jobs && todo.length) {
        const no = todo.shift(); running++;
        const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { no, seed: seed * 100003 + no * 101 } });
        wk.on("message", lv => {
          lv.no = no; slot[no] = lv; saved[no] = lv; fs.writeFileSync(prog, JSON.stringify(saved));
          console.log(`L${no} 색${lv.cars.filter(c => c[4] === "C").length} 회${lv.cars.filter(c => c[4] === "G").length} 고깔${lv.cones.length} 차단기${(lv.gates || []).length} 최소${lv.opt_moves}`);
        });
        wk.on("exit", () => { running--; next(); });
        wk.on("error", e => console.error(no, e));
      }
    };
    next();
  });
  const out = old.slice(0, FIRST - 1);
  for (let no = FIRST; no <= LAST; no++) { if (!slot[no]) { console.error("빈 레벨", no); process.exit(1); } out.push(slot[no]); }
  fs.writeFileSync(file, JSON.stringify(out, null, 0));
  fs.rmSync(prog, { force: true });
  console.log(`레벨 ${out.length}개 → python3 tools/gen_levels.py --inject-only`);
}
