#!/usr/bin/env python3
"""손맛 모듈(_shared/game-feel.js)을 게임 index.html 안에 넣거나 최신으로 바꾼다. 표준 라이브러리만.

사용:
  python3 tools/game_feel.py G003 G012   # 넣기/갱신
  python3 tools/game_feel.py --all       # 이미 들어 있는 게임 전부 갱신

- 오프라인 단일 파일 규칙 → <!-- nhc-feel:start --> ~ <!-- nhc-feel:end --> 사이에 통째로 넣는다(그 사이는 손으로 고치지 않음)
- 처음엔 </head> 바로 앞에 넣는다(게임 스크립트보다 먼저 GameFeel 이 정의되게)
- 광고·코인이 아니라 연출이라 아이 게임(G021·G022)에도 넣는다
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "_shared" / "game-feel.js"
START, END = "<!-- nhc-feel:start -->", "<!-- nhc-feel:end -->"


def block():
    return f'{START}\n<script data-shared="game-feel.js">\n{SRC.read_text(encoding="utf-8")}</script>\n{END}'


def apply(path):
    s = path.read_text(encoding="utf-8")
    b = block()
    if START in s:
        s2 = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda m: b, s, flags=re.S)
    else:
        i = s.find("</head>")
        if i < 0:
            raise SystemExit(f"{path}: </head> 없음")
        s2 = s[:i] + b + "\n" + s[i:]
    if s2 != s:
        path.write_text(s2, encoding="utf-8")
    return s2 != s


def main():
    a = sys.argv[1:]
    if not a:
        print(__doc__); return
    if a[0] == "--all":
        files = [f for f in sorted(ROOT.glob("G*_*/game/index.html")) if START in f.read_text(encoding="utf-8")]
    else:
        files = []
        for gid in a:
            hits = list(ROOT.glob(f"{gid}_*/game/index.html"))
            if not hits:
                raise SystemExit(f"{gid}: game/index.html 없음")
            files.append(hits[0])
    for f in files:
        print(("갱신" if apply(f) else "변화 없음") + f": {f.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
