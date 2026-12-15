// FightShip v3 — 데이터 검증 (node에서 직접 실행)
// node src/v3/data/validate.js
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));

const ships = JSON.parse(fs.readFileSync(path.join(here, "ships.json"), "utf8"));
const weapons = JSON.parse(fs.readFileSync(path.join(here, "weapons.json"), "utf8"));
const items = JSON.parse(fs.readFileSync(path.join(here, "items.json"), "utf8"));

let ok = 0, fail = 0;
function check(cond, msg) { if (cond) { ok++; } else { fail++; console.error("[FAIL]", msg); } }

// 배 검증
check(Object.keys(ships).length >= 20, `배 20종 이상: ${Object.keys(ships).length}`);
for (const [k, s] of Object.entries(ships)) {
  check(s.n && s.cls, `${k}: 이름(${s.n}) + 분류(${s.cls})`);
  check(s.hp > 0 && s.spd > 0, `${k}: hp=${s.hp} spd=${s.spd}`);
  check(s.r > 0, `${k}: 반경=${s.r}`);
  check(s.sk && s.cd > 0, `${k}: 스킬=${s.sk} cd=${s.cd}`);
}

// 무기 검증
check(Object.keys(weapons).length >= 6, `무기 6종 이상: ${Object.keys(weapons).length}`);
for (const [k, w] of Object.entries(weapons)) {
  check(w.n && w.rng > 0, `${k}: 이름=${w.n} 사거리=${w.rng}`);
  check(w.dmg > 0, `${k}: 데미지=${w.dmg}`);
}

// 아이템 검증
check(Object.keys(items.HULL).length >= 3, `HULL 3단계+: ${Object.keys(items.HULL).length}`);
check(Object.keys(items.MODS).length >= 10, `MODS 10종+: ${Object.keys(items.MODS).length}`);

console.log(`\n데이터 검증: OK ${ok} / FAIL ${fail}`);
process.exit(fail ? 1 : 0);
