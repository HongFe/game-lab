#!/usr/bin/env python3
"""출시 빌드 만들기 — 게임 원본(G###_*/game/index.html)은 건드리지 않고 release/G###/index.html 사본을 만든다. 표준 라이브러리만.

사용:
  python3 tools/build_release.py G003                       # 공급자 mock(기본, 가짜 광고·가짜 결제)
  python3 tools/build_release.py G003 --provider crazygames # CrazyGames SDK v3 태그를 넣은 빌드(계정·제출은 사람 몫)
  python3 tools/build_release.py G003 G025 G001             # 여러 개
  python3 tools/build_release.py G003 --out DIR             # 다른 폴더로(시험용)

하는 일
  1. 오락실 전용 부분 끄기: 게임의 오락실 신호(postMessage "nhc-game")를 출시 어댑터(NHCRelease.signal)로 돌린다
     → 부모 창으로 아무것도 보내지 않는다. ?selftest·?autoplay·?diag·?stage·?seed 는 첫 줄에서 주소에서 지운다(화면 노출 없음)
  2. 수익화 어댑터(_shared/monetize/monetize.js)를 head 에, 게임별 꾸미기(games/G###.js)·연결부(release-glue.js)를 body 끝에 넣는다
  3. 판 끝 신호(fail·level_clear)에 전면 광고 한도 판정, 게임의 RewardedAd(_shared/rewarded-ad.js)는 공급자 광고로 연결
  4. 결과·메뉴 화면 아래 '꾸미기'·'만든 사람'(AI 공시, research/2026-11-30_AI슬롭_플랫폼대응_전략.md 4-5)
  5. 게임 쪽 연결점(훅)이 없으면 원본을 고치지 않고 'hook needed' 목록을 출력한다 → 게임 담당이 원본에 추가 후 다시 실행
  6. 작업 흔적 검사(anti-slop): TODO·console.log·debugger·'임시'·'테스터'·'오락실' 등이 남았는지 출력

원칙: 아이 게임(G021·G022)은 만들지 않는다. 오락실(arcade/)·게임 원본은 광고·결제 없음 그대로. 실제 결제·실제 광고 키 없음
"""
import argparse, datetime, hashlib, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MON = ROOT / "_shared" / "monetize"
KIDS = {"G021", "G022"}
STRIP_QS = ["selftest", "autoplay", "diag", "stage", "seed"]
CG_SDK = "https://sdk.crazygames.com/crazygames-sdk-v3.js"   # 확인 필요: 출시 직전 CrazyGames 문서로 다시 확인

# 게임별 설정. panel = 결과·메뉴 상자, resultSel = 결과 화면이 떠 있을 때 보이는 요소, offerSel = 보상형 제안 버튼
GAMES = {
    "G003": dict(audience="성인", interstitial=True, rewarded=True, store=True, panel="#box", resultSel="#ov.on",
                 offerSel=["#adCont"], rewardedSel=["#adCont"], need=["drawPlayer", "ctx", "fx", "JUICE"]),
    "G025": dict(audience="성인", interstitial=True, rewarded=True, store=True, panel="#box", resultSel="#ov.on",
                 offerSel=["#cont"], rewardedSel=["#cont"], need=["drawPerson", "ME", "ctx"]),
    "G001": dict(audience="전 연령(아이 반응)", interstitial=False, rewarded=True, store=False, panel="#ovbox", resultSel="#ov.on",
                 offerSel=[], rewardedSel=[], need=[],
                 decision="사용자 결정 필요(아동 대상 광고 정책): 보상형만, 전면 광고·구매 없음"),
}
DEFAULT = dict(audience="성인", interstitial=True, rewarded=True, store=False, panel="#box", resultSel="#ov.on", offerSel=[], rewardedSel=[], need=[])
SLOP = [r"\bTODO\b", r"\bFIXME\b", r"\bXXX\b", r"console\.(log|debug|warn)\(", r"\bdebugger\s*;", "임시", "테스터", "오락실", "테스트 버튼"]


def defined(src, name):
    n = re.escape(name)
    return re.search(r"function\s+%s\s*\(|\b(?:const|let|var)\s+(?:[^;\n]*?[,\s])?%s\s*=" % (n, n), src) is not None


def strip_html_comments(s):
    """script·style 바깥의 HTML 주석을 지운다(라이선스 주석은 남김)."""
    out, i = [], 0
    for m in re.finditer(r"<(script|style)\b[^>]*>.*?</\1>", s, flags=re.S | re.I):
        out.append(_strip(s[i:m.start()])); out.append(m.group(0)); i = m.end()
    out.append(_strip(s[i:]))
    return "".join(out)


def _strip(chunk):
    return re.sub(r"<!--(.*?)-->\n?", lambda m: m.group(0) if re.search(r"License|ISC|MIT", m.group(1)) else "", chunk, flags=re.S)


def build(gid, provider, out_dir, lang):
    if gid in KIDS:
        raise SystemExit(f"{gid}: 아이 대상 게임은 출시 빌드(광고·구매)를 만들지 않는다")
    if lang != "ko":
        raise SystemExit("영어판은 아직 없음(화면 글 영어화는 사용자 승인 뒤)")
    hits = sorted(ROOT.glob(f"{gid}_*/game/index.html"))
    if not hits:
        raise SystemExit(f"{gid}: game/index.html 없음")
    srcp = hits[0]; src = srcp.read_text(encoding="utf-8")
    cfg = dict(DEFAULT, **GAMES.get(gid, {}))
    sha = hashlib.sha256(src.encode()).hexdigest()[:10]
    today = datetime.date.today().isoformat()
    hooks, warns, wired = [], [], []

    # 1. 오락실 신호 → 어댑터
    lines, sig = src.split("\n"), 0
    for k, ln in enumerate(lines):
        if '"nhc-game"' in ln and "postMessage" in ln:
            ln2 = re.sub(r"(?:window\.)?parent\s*!==\s*window", "true", ln)
            ln2 = re.sub(r"(?:window\.)?parent\.postMessage\(", "window.NHCRelease&&NHCRelease.signal(", ln2)
            if ln2 != ln: sig += 1; lines[k] = ln2
    s = "\n".join(lines)
    left = [n + 1 for n, ln in enumerate(s.split("\n")) if re.search(r"parent\.postMessage\(|top\.postMessage\(", ln)]
    if sig == 0:
        hooks.append("판 신호: postMessage({type:\"nhc-game\"}) 줄을 못 찾음 → 전면 광고·CrazyGames gameplayStart/Stop 연결 불가")
    else:
        wired.append(f"판 신호 {sig}곳 → NHCRelease.signal (부모 창 전송 없음)")
    if left:
        warns.append(f"부모 창 postMessage 가 아직 남음: {left[:5]}행")

    # 2. 게임별 꾸미기 연결점
    gjs = MON / "games" / f"{gid}.js"
    missing = [n for n in cfg["need"] if not defined(s, n)]
    if cfg["store"]:
        if not gjs.exists():
            hooks.append(f"꾸미기: _shared/monetize/games/{gid}.js 없음 → 상점 꺼짐"); cfg["store"] = False
        elif missing:
            hooks.append(f"꾸미기: 게임 안 이름 {missing} 를 못 찾음 → games/{gid}.js 를 원본에 맞게 고쳐야 함")
        else:
            wired.append(f"꾸미기: games/{gid}.js ({', '.join(cfg['need'])} 감싸기)")

    # 3. 보상형 연결점
    has_rw = "window.RewardedAd" in s or "RewardedAd.show(" in s
    has_ng = "NHCGame" in s
    hm = re.search(r"window\.([A-Z]\w*Hooks)\s*\|\|", s)
    cfg["hooksObj"] = hm.group(1) if hm and "offerContinue" in s else None
    if not cfg["rewarded"]:
        pass
    elif cfg["hooksObj"]:
        wired.append(f"보상형: window.{cfg['hooksObj']}.offerContinue → 공급자 보상형 '이어 하기'")
        if "roundCoins" not in s: hooks.append(f"보상형 '코인 ×2': {cfg['hooksObj']} 에 판 보상(코인) 자리 없음 — 게임에 코인이 없으면 해당 없음")
    elif has_ng:
        wired.append("보상형: window.NHCGame 규약(이어 하기·코인 ×2)")
    elif has_rw:
        wired.append("보상형: 게임의 RewardedAd → 어댑터 'nhc' (이어 하기 +코인)")
        hooks.append("보상형 '코인 ×2': 결과 화면 자리 없음 → window.NHCGame.roundCoins()/addCoins(n) 필요")
    elif re.search(r"onRetry|onRoundEnd", s):
        hooks.append("보상형: onRetry/onRoundEnd 이름은 있지만 window.NHCGame 규약(README)과 다름 → 규약에 맞춰 열어 주면 자동 연결")
    else:
        hooks.append("보상형: 연결점 없음 → window.NHCGame = {canContinue, continueRun, roundCoins, addCoins} 중 필요한 것 (README)")

    # 4. 넣기
    rel = dict(game=gid, provider=provider, version=f"{gid} · {provider} · {today} · {sha}",
               interstitial=cfg["interstitial"], rewarded=cfg["rewarded"], store=cfg["store"],
               panel=cfg["panel"], resultSel=cfg["resultSel"], offerSel=cfg["offerSel"], hooksObj=cfg.get("hooksObj"),
               caps=dict(roundsBetween=3, minGapMs=90000, afterRewardedMs=30000), mock=dict(interSec=5, rewardSec=10))
    hide = ",".join(f"html:not(.nm-ads) {x}" for x in cfg["rewardedSel"] + [".nm-offer"])
    qs = ("(function(){try{var u=new URL(location.href),c=0;" + json.dumps(STRIP_QS) +
          ".forEach(function(n){if(u.searchParams.has(n)){u.searchParams.delete(n);c++}});"
          "if(c)history.replaceState(null,\"\",u.pathname+u.search+u.hash)}catch(e){}})();")
    head = ("\n<!-- release:start -->\n"
            f"<style id=\"nm-base\">{hide}{{display:none!important}}</style>\n"
            f"<script>{qs}window.NHC_AD_ADAPTER=\"nhc\";window.NHC_RELEASE={json.dumps(rel, ensure_ascii=False)};</script>\n"
            + (f"<script src=\"{CG_SDK}\"></script>\n" if provider == "crazygames" else "")
            + f"<script data-nm=\"monetize\">\n{(MON / 'monetize.js').read_text(encoding='utf-8')}</script>\n<!-- release:end -->\n")
    tail = ("<!-- release:start -->\n"
            + (f"<script data-nm=\"game\">\n{gjs.read_text(encoding='utf-8')}</script>\n" if gjs.exists() else "")
            + f"<script data-nm=\"glue\">\n{(MON / 'release-glue.js').read_text(encoding='utf-8')}</script>\n<!-- release:end -->\n")
    s = strip_html_comments(s)
    m = re.search(r"<meta\s+charset=[^>]*>", s, flags=re.I) or re.search(r"<head[^>]*>", s, flags=re.I)
    if not m:
        raise SystemExit(f"{gid}: <head> 없음")
    s = s[:m.end()] + head + s[m.end():]
    j = s.lower().rfind("</body>")
    s = (s[:j] + tail + s[j:]) if j >= 0 else s + tail
    s = s.replace("<!-- release:start -->\n", "").replace("<!-- release:end -->\n", "")

    # 5. 작업 흔적 검사 (어댑터 자체 코드는 제외하고 게임 부분만)
    body = s
    for blk in re.findall(r"<script data-nm=\"(?:monetize|game|glue)\">.*?</script>", s, flags=re.S):
        body = body.replace(blk, "\n" * blk.count("\n"))   # 줄 번호 유지
    slop, slop_c = {}, {}   # slop = 코드·화면 글, slop_c = 주석 안(화면에 안 보임)
    for pat in SLOP:
        blk = False
        for i, ln in enumerate(body.split("\n")):
            was = blk
            o, c = ln.rfind("/*"), ln.rfind("*/")
            if o > c: blk = True
            elif c > o: blk = False
            mm = re.search(pat, ln)
            if not mm: continue
            st = ln.strip(); cpos = ln.find("//")
            in_comment = was or st.startswith(("//", "/*", "*", "-")) or (0 <= cpos < mm.start())
            d = slop_c if in_comment else slop
            d.setdefault(pat, []).append(i + 1)
    slop = {k: v[:6] for k, v in slop.items()}; slop_c = {k: v[:6] for k, v in slop_c.items()}

    od = pathlib.Path(out_dir) if out_dir else ROOT / "release" / gid
    od.mkdir(parents=True, exist_ok=True)
    (od / "index.html").write_text(s, encoding="utf-8")
    meta = dict(game=gid, source=str(srcp.relative_to(ROOT)), source_sha=sha, built=today, provider=provider, audience=cfg["audience"],
                interstitial=cfg["interstitial"], rewarded=cfg["rewarded"], store=cfg["store"], wired=wired, hooks_needed=hooks,
                warnings=warns, slop=slop, slop_in_comments=slop_c, decision=cfg.get("decision"))
    (od / "build.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"== {gid} → {od.relative_to(ROOT) if od.is_relative_to(ROOT) else od}/index.html  ({provider}, 원본 {sha}, {len(s)//1024}KB)")
    print(f"   대상 {cfg['audience']} · 전면 {'O' if cfg['interstitial'] else 'X'} · 보상형 {'O' if cfg['rewarded'] else 'X'} · 상점 {'O' if cfg['store'] else 'X'}")
    for w in wired: print("   연결:", w)
    for h in hooks: print("   hook needed:", h)
    for w in warns: print("   경고:", w)
    for p, n in slop.items(): print(f"   작업 흔적(코드·화면)! {p}: {n}행")
    for p, n in slop_c.items(): print(f"   참고(주석 안, 화면 안 보임) {p}: {n}행")
    if cfg.get("decision"): print("   ", cfg["decision"])
    return meta


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("games", nargs="+")
    ap.add_argument("--provider", default="mock", choices=["mock", "crazygames", "none"])
    ap.add_argument("--lang", default="ko")
    ap.add_argument("--out")
    a = ap.parse_args()
    if a.out and len(a.games) > 1:
        raise SystemExit("--out 은 게임 하나일 때만")
    for g in a.games:
        build(g.upper(), a.provider, a.out, a.lang)


if __name__ == "__main__":
    main()
