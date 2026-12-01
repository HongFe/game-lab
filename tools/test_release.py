#!/usr/bin/env python3
"""출시 빌드 자동 점검 (Playwright, 375px 세로). 먼저 python3 tools/build_release.py G003 G025 G001

사용: python3 tools/test_release.py [G003 G025 G001]   → 마지막 줄 "RELEASE TEST n/n", 스크린샷 release/_shots/

점검: 뜸·오류 없음 / ?selftest 화면 노출 없음 / 부모 창 신호 0 / 판 끝 → 전면 광고 한도(3판·90초·보상형 제안 화면 제외)
      / 보상형은 끝까지 볼 때만 보상 / 시험 상점 구매 → 꾸미기 적용 + 새로고침 뒤 유지 / 광고 막힘(SDK 차단·어댑터 차단)에도 판이 돈다
"""
import json, pathlib, subprocess, sys, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
REL = ROOT / "release"
SHOTS = REL / "_shots"
VIEW = {"width": 375, "height": 740}
results = []


def check(name, cond, info=""):
    results.append((name, bool(cond)))
    print(("ok   " if cond else "FAIL ") + name + (f"  [{info}]" if info and not cond else ""))


def url(gid, d=None):
    return (pathlib.Path(d) if d else REL / gid).joinpath("index.html").as_uri()


def st(pg):
    return pg.evaluate("window.NHCMonetize ? NHCMonetize.state() : null")


def wait(pg, js, sec):
    t = time.time()
    while time.time() - t < sec:
        if pg.evaluate(js): return True
        time.sleep(.15)
    return False


def ad_open(pg, kind):
    return pg.evaluate(f"!!document.querySelector('.nm-ad[data-kind=\"{kind}\"]')")


def set_caps(pg, gid, **kw):
    pg.evaluate(f"(o => {{ const k='nm_caps_{gid}'; const s=JSON.parse(sessionStorage.getItem(k)||'{{\"rounds\":0,\"lastInter\":0,\"lastRew\":0}}'); Object.assign(s,o); sessionStorage.setItem(k, JSON.stringify(s)); }})({json.dumps(kw)})")


# ── 게임별 '한 판 끝내기' ──
def round_g003(pg):
    pg.evaluate("startRun(1)")
    return wait(pg, "mode === 'over' && document.querySelector('#ov.on') !== null", 25)


def round_g025(pg):
    pg.evaluate("startRun(1)"); time.sleep(1.2)
    pg.evaluate("document.getElementById('stampBtn').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));document.getElementById('stampBtn').click()")
    return wait(pg, "mode === 'over' && document.querySelector('#ov.on') !== null", 15)


def round_g025_snap(pg):   # 계속 당겨 줄을 끊는다 → '이어 하기' 제안이 뜨는 결과
    pg.evaluate("startRun(1)"); time.sleep(1)
    t = time.time()
    while time.time() - t < 30 and pg.evaluate("mode") != "over":
        pg.evaluate("held = true"); time.sleep(.2)
    pg.evaluate("held = false")
    return wait(pg, "mode === 'over' && document.querySelector('#ov.on') !== null", 5)


def round_g001(pg, n):
    pg.evaluate(f"(() => {{ load({n}); for (const a of (solve({n}) || [])) apply(a); check(); }})()")
    return wait(pg, "document.querySelector('#ov.on') !== null && /탈출/.test(document.getElementById('ovbox').innerText)", 8)


ROUND = {"G003": round_g003, "G025": round_g025}


def after_round(pg):   # 결과 화면이 뜬 뒤 어댑터가 판정할 시간
    time.sleep(1.2)


def common(b, gid):
    ctx = b.new_context(viewport=VIEW, device_scale_factor=2, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e) + " @ " + ((e.stack or "").split("\n") + ["", ""])[1].strip()))
    pg.goto(url(gid) + "?selftest&autoplay=1&diag"); time.sleep(1)
    check(f"{gid} 뜸(오류 없음)", not errs, "; ".join(errs)[:200])
    check(f"{gid} ?selftest·?autoplay 화면 노출 없음", not pg.evaluate("!!document.getElementById('selftest')") and "selftest" not in pg.url)
    check(f"{gid} 만든 사람(AI 공시) 버튼", pg.evaluate("!!document.querySelector('.nm-dock [data-nm=info]')"))
    pg.click(".nm-dock [data-nm=info]"); time.sleep(.4)
    check(f"{gid} 만든 사람 시트 문구", "AI(Claude) 보조" in pg.inner_text(".nm-sheet"))
    pg.screenshot(path=str(SHOTS / f"{gid}_info.png"))
    pg.click(".nm-sheet [data-nm=x]")
    ctx.close()
    # 부모 창 신호 0: iframe 으로 띄워 판을 하나 돌린다
    ctx = b.new_context(viewport=VIEW); pg = ctx.new_page()
    host = SHOTS / f"_host_{gid}.html"
    host.write_text(f"<!doctype html><body style=margin:0><script>window.msgs=0;addEventListener('message',e=>{{if(e.data&&e.data.type==='nhc-game')msgs++}})</script><iframe id=f src='{url(gid)}' style='width:375px;height:740px;border:0'></iframe>", encoding="utf-8")
    pg.goto(host.as_uri()); time.sleep(1.2)
    fr = pg.frame_locator("#f"); f = [x for x in pg.frames if x != pg.main_frame][0]
    if gid == "G001": f.evaluate("(() => { load(0); for (const a of (solve(0) || [])) apply(a); check(); })()"); time.sleep(1)
    elif gid == "G003": f.evaluate("startRun(1)"); time.sleep(3)
    else: f.evaluate("startRun(1)"); time.sleep(1.5)
    check(f"{gid} 부모 창(오락실) 신호 0건", pg.evaluate("msgs") == 0, str(pg.evaluate("msgs")))
    host.unlink(); ctx.close()


def test_g003(b):
    gid = "G003"
    ctx = b.new_context(viewport=VIEW, device_scale_factor=2, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e) + " @ " + ((e.stack or "").split("\n") + ["", ""])[1].strip()))
    pg.goto(url(gid)); time.sleep(1)
    # 1판: 실패 + '이어 하기' 제안이 보임 → 전면 광고 없어야 함(3판째로 맞춰 둠)
    set_caps(pg, gid, rounds=2)
    check("G003 한 판 진행(실패 결과)", round_g003(pg)); after_round(pg)
    check("G003 보상형 제안 화면에서는 전면 광고 없음", not ad_open(pg, "inter") and st(pg)["lastSkip"] == "rewarded_offer", st(pg)["lastSkip"])
    coins0 = pg.evaluate("CoinSystem.getCoins()")
    pg.click("#adCont"); time.sleep(.6)
    check("G003 보상형 시험 광고 뜸", ad_open(pg, "rewarded"))
    pg.screenshot(path=str(SHOTS / "G003_rewarded.png"))
    pg.click(".nm-ad button"); time.sleep(.6)
    check("G003 중간에 닫으면 보상 없음", pg.evaluate("CoinSystem.getCoins()") == coins0 and pg.evaluate("mode") == "over")
    pg.click("#adCont"); time.sleep(.5)
    check("G003 닫기 전 '보상 받기' 없음", "그만 보기" in pg.inner_text(".nm-ad button"))
    wait(pg, "/보상 받기/.test(document.querySelector('.nm-ad button').textContent)", 12)
    pg.screenshot(path=str(SHOTS / "G003_rewarded_done.png"))
    pg.click(".nm-ad button"); time.sleep(.8)
    check("G003 끝까지 보면 보상(+5코인·이어 달리기)", pg.evaluate("CoinSystem.getCoins()") == coins0 + 5 and pg.evaluate("mode") in ("run", "dying", "over") and pg.evaluate("run.cont") == 1,
          f"coins {pg.evaluate('CoinSystem.getCoins()')} mode {pg.evaluate('mode')}")
    check("G003 보상형 직후 전면 광고 없음", not ad_open(pg, "inter"))
    # 쿨다운으로 '이어 하기'가 꺼진 판(제안 아님) + 3판째 + 간격 충분 → 전면 광고
    wait(pg, "mode === 'over'", 25); time.sleep(1)
    set_caps(pg, gid, rounds=2, lastInter=0, lastRew=0)
    round_g003(pg); after_round(pg)
    shown = wait(pg, "!!document.querySelector('.nm-ad[data-kind=inter]')", 3)
    check("G003 3판째 전면 시험 광고", shown, json.dumps(st(pg)))
    if shown:
        pg.screenshot(path=str(SHOTS / "G003_interstitial.png"))
        check("G003 전면 광고 5초 전엔 못 닫음", pg.evaluate("document.querySelector('.nm-ad button').disabled"))
        wait(pg, "!document.querySelector('.nm-ad button').disabled", 7); pg.click(".nm-ad button"); time.sleep(.3)
    round_g003(pg); after_round(pg)
    check("G003 광고 바로 다음 판은 전면 없음", not ad_open(pg, "inter"))
    # 상점
    pg.evaluate("menu()"); time.sleep(.5)
    store_flow(pg, gid, "hat-gold", "황금 안전모")
    check("G003 오류 없음(전체)", not errs, "; ".join(errs)[:200])
    ctx.close()


def store_flow(pg, gid, item, name):
    pg.click(".nm-dock [data-nm=store]"); time.sleep(.5)
    check(f"{gid} 꾸미기 시트(가격 표시)", "₩" in pg.inner_text(".nm-sheet") and "실제 결제 없음" in pg.inner_text(".nm-sheet"))
    pg.screenshot(path=str(SHOTS / f"{gid}_store.png"))
    pg.click(f".nm-item[data-id='{item}']"); time.sleep(.5)
    sheets = pg.locator(".nm-sheet")
    check(f"{gid} 구매 확인 시트 '시험(실제 결제 없음)'", "시험(실제 결제 없음)" in sheets.last.inner_text())
    pg.screenshot(path=str(SHOTS / f"{gid}_purchase.png"))
    pg.click(".nm-sheet [data-nm=no]"); time.sleep(.3)
    check(f"{gid} 구매 취소 → 안 삼", item not in pg.evaluate("NHCMonetize.store.owned()"))
    pg.click(f".nm-item[data-id='{item}']"); time.sleep(.4)
    pg.click(".nm-sheet [data-nm=yes]"); time.sleep(.5)
    check(f"{gid} 시험 구매 → 보유·착용", pg.evaluate("NHCMonetize.store.equipped()") == item and item in pg.evaluate("NHCMonetize.store.owned()"))
    pg.click(".nm-sheet [data-nm=x]"); time.sleep(.3)
    pg.reload(); time.sleep(1.2)
    check(f"{gid} 새로고침 뒤에도 착용 유지", pg.evaluate("NHCMonetize.store.equipped()") == item)
    # 실제 그림에 적용됐는지: 꾸미기 끈 화면과 켠 화면의 캔버스가 달라야 함
    if gid == "G003":
        pg.evaluate("startRun(1)"); time.sleep(.25)
        shot = lambda: pg.evaluate("(() => { const c = document.getElementById('cv'); const x = c.getContext('2d'); drawPlayer(80, 120, 2, 0); return c.toDataURL().length; })()")
    else:
        pg.evaluate("startRun(1)"); time.sleep(.6)
        shot = lambda: pg.evaluate("(() => { const c = document.getElementById('cv'); drawPerson(120, 200, 1.2, 1, ME[cfg.rank], {face:'smile'}); return c.toDataURL().slice(-4000); })()")
    pg.screenshot(path=str(SHOTS / f"{gid}_cosmetic_ingame.png"))
    on = pg.evaluate("NHCMonetize.store.equipped()")
    a = shot(); pg.evaluate("NHCMonetize.store.equip(null)"); b2 = shot(); pg.evaluate(f"NHCMonetize.store.equip('{item}')")
    check(f"{gid} 꾸미기가 게임 그림에 반영", on == item and a != b2)


def test_g025(b):
    gid = "G025"
    ctx = b.new_context(viewport=VIEW, device_scale_factor=2, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e) + " @ " + ((e.stack or "").split("\n") + ["", ""])[1].strip()))
    pg.goto(url(gid)); time.sleep(1)
    seen = []
    for i in range(1, 8):
        if i == 7: set_caps(pg, gid, lastInter=int(time.time() * 1000) - 100000)   # 90초 지난 것으로
        ok = round_g025(pg); after_round(pg)
        on = wait(pg, "!!document.querySelector('.nm-ad[data-kind=inter]')", 2.5)
        seen.append((i, ok, on, st(pg)["lastSkip"]))
        if on:
            if i == 3: pg.screenshot(path=str(SHOTS / "G025_interstitial.png"))
            wait(pg, "!document.querySelector('.nm-ad button').disabled", 7); pg.click(".nm-ad button"); time.sleep(.3)
    check("G025 7판 진행", all(x[1] for x in seen), str(seen))
    pattern = [x[2] for x in seen]
    check("G025 전면 광고: 3판째만, 4~6판은 90초 간격으로 없음, 7판(간격 지남) 다시", pattern == [False, False, True, False, False, False, True], str(seen))
    check("G025 4~6판 막은 이유 = 간격/판 수", {x[3] for x in seen[3:6]} <= {"rounds", "gap"}, str(seen))
    # 줄이 끊긴 판 → '이어 하기'(G025Hooks.offerContinue) 제안 화면 = 전면 광고 없음, 보상형은 끝까지 볼 때만 이어 감
    set_caps(pg, gid, rounds=2, lastInter=0, lastRew=0)
    round_g025_snap(pg); after_round(pg)
    check("G025 줄 끊김 → '이어 하기' 보임", pg.evaluate("(() => { const e = document.getElementById('cont'); return !!e && getComputedStyle(e).display !== 'none'; })()"))
    check("G025 '이어 하기' 화면에서는 전면 광고 없음", not ad_open(pg, "inter") and st(pg)["lastSkip"] == "rewarded_offer", st(pg)["lastSkip"])
    pg.click("#cont"); time.sleep(.6)
    check("G025 보상형 시험 광고 뜸", ad_open(pg, "rewarded"))
    pg.screenshot(path=str(SHOTS / "G025_rewarded.png"))
    pg.click(".nm-ad button"); time.sleep(.6)
    check("G025 중간에 닫으면 이어 가지 않음", pg.evaluate("mode") == "over")
    pg.click("#cont"); time.sleep(.4)
    wait(pg, "/보상 받기/.test(document.querySelector('.nm-ad button').textContent)", 12)
    pg.click(".nm-ad button"); time.sleep(.8)
    check("G025 끝까지 보면 이어 하기", pg.evaluate("mode") in ("run", "ending", "over") and pg.evaluate("__g025.st && __g025.st.continued") , f"mode {pg.evaluate('mode')}")
    pg.evaluate("held = false"); time.sleep(1.5)
    pg.evaluate("document.getElementById('stampBtn').click()")
    wait(pg, "mode === 'over'", 15)
    pg.evaluate("menu()"); time.sleep(.5)
    store_flow(pg, gid, "suit-gold", "금색 넥타이 정장")
    check("G025 오류 없음(전체)", not errs, "; ".join(errs)[:200])
    ctx.close()


def test_g001(b):
    gid = "G001"
    ctx = b.new_context(viewport=VIEW, device_scale_factor=2, has_touch=True)
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e) + " @ " + ((e.stack or "").split("\n") + ["", ""])[1].strip()))
    pg.goto(url(gid)); time.sleep(1)
    s = st(pg)
    check("G001 아동 정책: 전면 광고·상점 꺼짐", s and not s["store"] and not pg.evaluate("NHC_RELEASE.interstitial"))
    check("G001 꾸미기 버튼 없음", not pg.evaluate("!!document.querySelector('.nm-dock [data-nm=store]')"))
    oks = []
    for n in range(4):
        oks.append(round_g001(pg, n)); after_round(pg)
        oks.append(not ad_open(pg, "inter"))
    check("G001 4판 진행·전면 광고 0회", all(oks) and st(pg)["interShown"] == 0, str(oks) + json.dumps(st(pg)))
    check("G001 오류 없음", not errs, "; ".join(errs)[:200])
    ctx.close()


def test_blocked(b, gid):
    # (가) CrazyGames 빌드 + SDK 주소 차단(광고 차단기·오프라인과 같음)
    out = SHOTS / f"_cg_{gid}"
    subprocess.run([sys.executable, str(ROOT / "tools" / "build_release.py"), gid, "--provider", "crazygames", "--out", str(out)], check=True, capture_output=True)
    ctx = b.new_context(viewport=VIEW); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e) + " @ " + ((e.stack or "").split("\n") + ["", ""])[1].strip()))
    blocked = []
    pg.route("**/*crazygames*", lambda r: (blocked.append(r.request.url), r.abort()))
    pg.goto(url(gid, out)); time.sleep(1.5)
    ok = ROUND[gid](pg); after_round(pg)
    s = st(pg)
    check(f"{gid} SDK 차단: 판 진행·오류 없음", ok and not errs and blocked, "; ".join(errs)[:200])
    check(f"{gid} SDK 차단: 광고 없음 상태·광고 화면 없음", s and not s["ads"] and not pg.evaluate("!!document.querySelector('.nm-ad')"), json.dumps(s))
    if gid == "G003":
        check("G003 SDK 차단: '광고 보고 계속하기' 버튼 숨김", pg.evaluate("(() => { const e = document.getElementById('adCont'); return !e || getComputedStyle(e).display === 'none'; })()"))
    if gid == "G025":
        round_g025_snap(pg); after_round(pg)
        check("G025 SDK 차단: 보상형 '이어 하기' 자리 꺼짐", pg.evaluate("(() => { const e = document.getElementById('cont'); return !e || getComputedStyle(e).display === 'none'; })()"))
    check(f"{gid} SDK 차단: 꾸미기(결제) 꺼짐", not pg.evaluate("!!document.querySelector('.nm-dock [data-nm=store]')"))
    ctx.close()
    # (나) 어댑터 스크립트 자체가 막힌 경우
    ctx = b.new_context(viewport=VIEW); pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e) + " @ " + ((e.stack or "").split("\n") + ["", ""])[1].strip()))
    pg.add_init_script("Object.defineProperty(window, 'NHCMonetize', { value: undefined, writable: false, configurable: false })")
    pg.goto(url(gid)); time.sleep(1.2)
    ok = ROUND[gid](pg); after_round(pg)
    other = [e for e in errs if "NHCMonetize" not in e and "read only" not in e and "read-only" not in e]
    check(f"{gid} 어댑터 막힘: 판 진행·게임 오류 없음", ok and not other, "; ".join(other)[:200])
    if gid == "G003":
        check("G003 어댑터 막힘: 광고 버튼 숨김", pg.evaluate("(() => { const e = document.getElementById('adCont'); return !e || getComputedStyle(e).display === 'none'; })()"))
    ctx.close()


def main():
    games = [g.upper() for g in sys.argv[1:]] or ["G003", "G025", "G001"]
    SHOTS.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        b = p.chromium.launch()
        for g in games:
            if not (REL / g / "index.html").exists():
                check(f"{g} 빌드 있음", False, "build_release.py 먼저"); continue
            common(b, g)
            {"G003": test_g003, "G025": test_g025, "G001": test_g001}.get(g, lambda b: None)(b)
            if g in ROUND: test_blocked(b, g)
        b.close()
    n = sum(1 for _, ok in results if ok)
    print(f"RELEASE TEST {n}/{len(results)}")
    sys.exit(0 if n == len(results) else 1)


if __name__ == "__main__":
    main()
