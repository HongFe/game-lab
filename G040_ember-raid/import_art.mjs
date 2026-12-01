// G040 그림 가져오기 (옛 이름 유지용) — 실제 일은 art_import.py 가 한다(배경 지우기·크기 줄이기·발 맞추기·WebP)
//   node G040_ember-raid/import_art.mjs art/stage1_src   ==   python3 G040_ember-raid/art_import.py art/stage1_src
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const r = spawnSync("python3", [path.join(here, "art_import.py"), path.resolve(process.cwd(), process.argv[2] || path.join(here, "art/stage1_src"))], { stdio: "inherit" });
process.exit(r.status || 0);
