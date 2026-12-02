#!/usr/bin/env python3
"""G014 game/index.html 만들기: src/(template·logic·checks·main·selftest) → 단일 파일 + 공용 블록(UI 키트·손맛·공용 JS)
사용: python3 G014_mart-cart/tools/build.py"""
import pathlib, subprocess, sys

HERE = pathlib.Path(__file__).resolve().parent.parent
ROOT = HERE.parent
src = HERE / "src"
t = (src / "template.html").read_text(encoding="utf-8")
icon = lambda n: f'<svg class="ui-icon" aria-hidden="true"><use href="#i-{n}"/></svg>'
t = (t.replace("%%LOGIC%%", (src / "logic.js").read_text(encoding="utf-8") + "\n" + (src / "checks.js").read_text(encoding="utf-8"))
      .replace("%%MAIN%%", (src / "main.js").read_text(encoding="utf-8"))
      .replace("%%SELFTEST%%", (src / "selftest.js").read_text(encoding="utf-8"))
      .replace("%%CLOCK%%", icon("clock")).replace("%%PAUSE%%", icon("pause")))
out = HERE / "game" / "index.html"
out.write_text(t, encoding="utf-8")
for tool in ("ui_kit.py", "game_feel.py", "shared_js.py"):
    subprocess.run([sys.executable, str(ROOT / "tools" / tool), "G014"], check=True, cwd=ROOT)
print("만듦:", out.relative_to(ROOT), f"{out.stat().st_size // 1024}KB")
