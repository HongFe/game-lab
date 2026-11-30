// G036 규칙 단위 테스트 — 브라우저 없이 node 로 돈다 (DOM 없는 <script id="core"> 만 떼어 실행)
// 실행: node G036_boss-golf-3d/tools/core-test.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const html = readFileSync(fileURLToPath(new URL("../game/index.html", import.meta.url)), "utf8");
const m = html.match(/<script id="core">([\s\S]*?)<\/script>/);
if (!m) { console.error("core 스크립트를 찾지 못함"); process.exit(1); }
const ctx = vm.createContext({ URLSearchParams });
vm.runInContext(m[1] + "\n;globalThis.__c = { LoseRules, judgeX, newRound, holeAt, simRound, step, STAGES, rollPath, markerAt, tri, BAR };", ctx);
const { LoseRules: L, judgeX, newRound, holeAt, simRound, STAGES } = ctx.__c;

let pass = 0, fail = 0;
const t = (name, ok, info = "") => { ok ? pass++ : fail++; console.log(`${ok ? "OK  " : "FAIL"} ${name}${info ? " — " + info : ""}`); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── LoseRules: 스포츠와 무관한 져주기 규칙 ──
t("band 경계(bw 1)", eq([-0.01, 0, 0.99, 1, 2.99, 3, 6.99, 7, 15, 15.01].map(x => L.band(x)), ["win", 10, 10, 5, 5, 2, 2, 1, 1, "tee"]));
t("band 경계(bw 2, 첫 홀 넓게)", eq([1.99, 2, 5.99, 6, 13.99, 14, 30, 30.01].map(x => L.band(x, 2)), [10, 5, 5, 2, 2, 1, 1, "tee"]));
t("band 연장 좁아짐(tl 5)", eq([4.99, 5, 5.01].map(x => L.band(x, 1, 5)), [2, 1, "tee"]));
t("총애 배수", eq([0, 1, 2, 3, 4, 9].map(L.favor), [1, 1, 1.5, 2, 3, 3]));
t("연장 기본점 ×1.5 (10 단위)", eq([300, 450, 680, 1020].map(L.extBase), [450, 680, 1020, 1530]));
t("별", eq([799, 800, 2799, 2800, 5759, 5760].map(s => L.stars({ target: 800, A: 3.5, B: 7.2 }, s)), [0, 1, 1, 2, 2, 3]));

const fresh = (o = {}) => Object.assign({ score: 0, nun: 0, streak: 0, luck: 0, refund: 0, halfUsed: 0, stake: 3, x10: 0, wins: 0, caught: 0, best: 0 }, o);
const cfg = { nun: 4, winN: 2, catchN: 2, half: 0 };
{ const st = fresh(), r = L.settle(st, cfg, { band: 5, caught: false, base: 100, evm: 1, bet: false });
  t("×5 한 번 = 100×5, 연속 1", r.pts === 500 && st.streak === 1 && st.score === 500 && r.dn === 0); }
{ const st = fresh(); [5, 5, 10].forEach(b => L.settle(st, cfg, { band: b, base: 100, evm: 1 }));
  t("총애 콤보: ×5,×5(×1.5),×10(×2)", st.score === 500 + 750 + 2000, `점수 ${st.score}`);
  t("×10 눈치 환급은 판마다 1번", st.nun === 0 && st.refund === 1 && st.x10 === 1); }
{ const st = fresh({ nun: 1 }); L.settle(st, cfg, { band: 10, base: 100, evm: 1 }); L.settle(st, cfg, { band: 10, base: 100, evm: 1 });
  t("두 번째 ×10 은 눈치 그대로", st.nun === 0 && st.x10 === 2); }
{ const st = fresh(), r = L.settle(st, cfg, { band: "win", base: 300, evm: 1 });
  t("이겨 버림 = 0점, 눈치 +winN, 콤보 끊김", r.pts === 0 && st.nun === 2 && st.wins === 1 && st.streak === 0); }
{ const st = fresh({ luck: 1 }), r = L.settle(st, cfg, { band: "win", base: 300, evm: 1 });
  t("'운이 좋았습니다' 1회는 눈치 안 오름", r.luck && st.nun === 0 && st.luck === 0); }
{ const st = fresh({ luck: 1 }), r = L.settle(st, cfg, { band: "win", base: 300, evm: 3, bet: true });
  t("내기 홀 이김은 눈치 +2(운 무시)", r.dn === 2 && st.luck === 1); }
{ const st = fresh(), r = L.settle(st, cfg, { band: 2, base: 200, evm: 3, bet: true });
  t("내기 홀 지면 판돈 +1, 배수 반영", r.pts === 1200 && st.stake === 4); }
{ const st = fresh(), r = L.settle(st, { ...cfg, half: 1 }, { band: 5, caught: true, base: 100, evm: 1 });
  t("사장 특기: 한 번은 걸려도 반", r.kind === "caught" && r.pts === 250 && st.halfUsed === 1 && st.nun === 2); }
{ const st = fresh({ nun: 3 }); L.settle(st, cfg, { band: "tee", base: 100, evm: 1 }); L.settle(st, cfg, { band: "tee", base: 100, evm: 1 });
  t("눈치는 칸 수를 넘지 않음", st.nun === 4); }

// ── 골프 판정(judgeX): 공 자리 → 띠 ──
{ const h = { P: 100, rb: 5, bw: 1, F0: 52, F1: 64, G0: 80, G1: 120, ob: false };
  t("핀 앞·뒤 같은 거리 = 같은 띠", [0, .5, 2, 5, 10].every(mg => judgeX(h, 95 - mg, 5) === judgeX(h, 105 + mg, 5)));
  t("숲(가로 OB) = 티 나게 짐", judgeX(h, 58, 5) === "tee");
  const ho = { ...h, ob: true, xe: 0 };
  t("상사 OB 홀: 숲 ×5, 끝 1m ×10, 그린 이김, 페어웨이 ×1", eq([53, 63.5, 100, 70].map(x => judgeX(ho, x, 5)), [5, 10, "win", 1])); }

// ── 한 판 흐름: 모든 단계가 끝까지 간다 · 같은 시드는 같은 판 ──
{ let ok = true, info = []; for (const c of STAGES) { let done = 0; for (let s = 1; s <= 20; s++) { const R = simRound(c.n, s, "human"); if (R.done) done++; } if (done !== 20) ok = false; info.push(`${c.n}:${done}/20`); }
  t("1~6단계 × 20판 모두 끝남", ok, info.join(" ")); }
{ const a = simRound(5, 77, "human"), b = simRound(5, 77, "human"); t("같은 시드 두 번 = 같은 기록", JSON.stringify(a.log) === JSON.stringify(b.log)); }
{ const R = simRound(7, 3, "human"); t("무한 라운드도 끝남(연장 판단 봇)", !!R.done && R.done.clear); }

console.log(`\n${pass}/${pass + fail} 통과`);
process.exit(fail ? 1 : 0);
