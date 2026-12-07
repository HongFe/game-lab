#!/usr/bin/env python3
"""games.json (+ arcade/ratings.json, git 기록) → arcade/catalog.js (오락실에 꽂힐 게임 목록). 표준 라이브러리만.

사용: python3 tools/build_arcade.py   (build_board.py 뒤에 같이 돌린다)
- 단계가 프로토·플레이테스트·유지이고 G###_<slug>/game/index.html 이 있는 게임만 넣는다 (폐기·아이디어 제외)
- version 은 game/index.html 수정 시각(YYYY-MM-DD HH:MM). 피드백이 어느 빌드에 대한 것인지 구분하고, 오락실의 UP 표시에도 쓴다
- note 는 그 게임 폴더의 마지막 커밋 제목에서 '—' 뒤 한 줄(짧게). 게임을 커밋한 뒤 이 스크립트를 다시 돌리면 최신 내용이 들어간다
- (2026-12-07 사용자) updated = 게임 화면(game/)이 마지막으로 바뀐 커밋 날짜 · ver = 게임 안 버전(VER 상수, 없으면 커밋 제목의 1.2 같은 숫자)
  history = game/ 을 바꾼 커밋 최근 12개 [{d 날짜, v 버전, t 한 줄}] — 오락실 '업데이트 기록'에 나온다(문서·목록 커밋은 game/ 을 안 건드려서 빠짐)
- arcade/ratings.json (선택): 모든 테스터가 보는 평점·인기 표시. playtest-recorder/관리자가 관리자 화면 집계로 갱신한다
  {"G003": {"avg": 4.3, "n": 6, "users": 9, "back": 4, "hot": true, "src": "2026-11-26 관리자 집계"}}  — 숫자는 실제 집계만 넣는다
  users = 최근 14일 플레이한 테스터 수, back = 그중 이틀 이상 다시 온 수. 오락실 BEST 3 = users + 2×back (+hot 1) 상위 3개, 나머지는 새 게임 순
  (관리자 화면 '인기 숫자 복사' 버튼이 이 형식으로 만들어 준다)
"""
import datetime, json, pathlib, re, subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOW = {"프로토", "플레이테스트", "유지"}
COLORS = ["#ff5d5d", "#4d9dff", "#ffb020", "#3cc98a", "#b07bff", "#ff7ab6", "#2fc4c4", "#8fa3ff"]


def last_note(folder):
    try:
        s = subprocess.run(["git", "log", "-1", "--format=%s", "--", str(folder)], cwd=ROOT,
                           capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return ""
    if "—" in s:
        s = s.split("—", 1)[1]
    elif ":" in s:
        s = s.split(":", 1)[1]
    s = s.strip()
    return s if len(s) <= 40 else s[:39].rstrip(" ,·") + "…"


VER_RE = re.compile(r"(?<![\d.])v?(\d+\.\d+(?:\.\d+)?)(?![\d.])")


def short(t, n):
    t = t.strip()
    return t if len(t) <= n else t[:n - 1].rstrip(" ,·") + "…"


def history(folder, title, n=12):
    # 이 게임 기록만: 제목에 게임 이름(첫 낱말)·ID가 있거나, 건드린 게임 폴더가 이 게임 하나뿐인 커밋(공용 키트 일괄 반영 등 남의 커밋 제외)
    try:
        out = subprocess.run(["git", "log", "-60", "--format=@@%cs%x09%s", "--name-only", "--", str(folder / "game")], cwd=ROOT,
                             capture_output=True, text=True, timeout=10).stdout
    except Exception:
        return []
    gid, key = folder.name.split("_", 1)[0], title.split()[0]
    commits = []
    for blk in out.split("@@")[1:]:
        lines = [x for x in blk.splitlines() if x.strip()]
        if not lines or "\t" not in lines[0]:
            continue
        dirs = {f.split("/", 1)[0] for f in lines[1:] if re.match(r"G\d{3}_", f)}
        commits.append((lines[0], dirs))
    rows = []
    for line, dirs in commits:
        d, s = line.split("\t", 1)
        if not (key in s or gid in s or dirs <= {folder.name}):
            continue
        if len(rows) >= n:
            break
        head, body = (s.split("—", 1) + [""])[:2] if "—" in s else (s, "")
        subj = head.split(":", 1)[-1]
        m = re.search("(?:" + re.escape(key) + "|" + gid + r")[^\d,·(]{0,8}?v?(\d+\.\d+(?:\.\d+)?)(?![\d.])", s)   # 이 게임 이름 바로 뒤 버전
        if not m and dirs <= {folder.name} and key in subj or not m and dirs <= {folder.name} and not any(k in subj for k in OTHER - {key}):
            m = VER_RE.search(subj)
        t = body if len(body.strip()) >= 8 else subj
        rows.append({"d": d, "v": m.group(1) if m else "", "t": short(t, 70)})
    return rows


def game_ver(f):
    try:
        m = re.search(r'const\s+\w*VER\w*\s*=\s*"v?(\d+\.\d+(?:\.\d+)?)"', f.read_text(encoding="utf-8", errors="ignore"))
        return m.group(1) if m else ""
    except Exception:
        return ""


def tracked(f):
    try:
        return subprocess.run(["git", "ls-files", "--error-unmatch", str(f)], cwd=ROOT, capture_output=True, timeout=10).returncode == 0
    except Exception:
        return True


OTHER = set()   # 모든 게임 이름 첫 낱말(남의 게임 버전 숫자를 잘못 집지 않게)


def main():
    d = json.loads((ROOT / "games.json").read_text(encoding="utf-8"))
    OTHER.update(g["title"].split()[0] for g in d.get("games", []) if g.get("title"))
    rf = ROOT / "arcade" / "ratings.json"
    ratings = json.loads(rf.read_text(encoding="utf-8")) if rf.exists() else {}
    cat = []
    for i, g in enumerate(d.get("games", [])):
        if g.get("stage") not in SHOW:
            continue
        folder = ROOT / f"{g['id']}_{g['slug']}"
        f = folder / "game" / "index.html"
        if not f.exists() or not tracked(f):   # 커밋 안 된 작업 중 파일은 공개 오락실에 넣지 않는다(푸시하면 404)
            continue
        ver = datetime.datetime.fromtimestamp(f.stat().st_mtime).strftime("%Y-%m-%d %H:%M")
        r = ratings.get(g["id"], {})
        cat.append({
            "id": g["id"], "title": g["title"], "one_liner": g.get("one_liner", ""),
            "type": g.get("type", ""), "stage": g["stage"], "deadline": g.get("deadline", ""),
            "created": g.get("started") or g.get("created", ""),
            "path": f"../{g['id']}_{g['slug']}/game/index.html",
            "color": g.get("color") or COLORS[i % len(COLORS)], "icon": g.get("icon", "🎮"), "version": ver,
            "note": last_note(folder),
            **(lambda h: {"updated": h[0]["d"] if h else ver[:10], "ver": game_ver(f) or next((x["v"] for x in h if x["v"]), ""), "history": h})(history(folder, g["title"])),
            "rating": {k: r[k] for k in ("avg", "n") if k in r} or None, "hot": bool(r.get("hot")),
            "pop": {k: r[k] for k in ("users", "back") if k in r} or None,
            "coin_cost": int(g.get("coin_cost") or 0),   # 0 = 무료, 10 = 코인 필요(오락실에서 시작할 때 차감)
        })
    out = ROOT / "arcade" / "catalog.js"
    out.parent.mkdir(exist_ok=True)
    out.write_text("// 생성물: python3 tools/build_arcade.py (games.json·ratings.json·git에서 만든다. 직접 고치지 않는다)\n"
                   "window.CATALOG = " + json.dumps(cat, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print(f"arcade/catalog.js 생성: 게임 {len(cat)}개 ({', '.join(c['id'] for c in cat) or '없음'})")


if __name__ == "__main__":
    main()
