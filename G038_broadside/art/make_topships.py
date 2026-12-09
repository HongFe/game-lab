#!/usr/bin/env python3
"""G038 그림 배 스프라이트 → art/web/*.webp (build.mjs 가 base64 로 넣는다)

  python3 G038_broadside/art/make_topships.py      (Pillow 필요)

v1 (assets/ships/ship_*.png, 흰 배경, 2026-12-09) — 아직 v2 가 없는 호버크래프트·드론 모함만
  - 가장자리에서 이어진 '거의 흰색'만 투명 → 뱃머리 오른쪽 → ship_<이름>.webp (긴 변 320)
v2 (assets/ships/v2/ship_*.png, 투명 배경, 뱃머리 위, 지시 #156 황금여명·철의황혼 톤) — 10장
  - 게임 판: 그림만 잘라 뱃머리 오른쪽 → v2_<이름>.webp (긴 변 320)
  - 출전 준비 카드: 뱃머리 위 그대로 정사각 여백 → v2t_<이름>.webp (160×160)
마지막 줄에 그림 세로/가로 비율(view3d.js IMG_AR 에 옮김)을 찍는다
v2.0.2: 3D 선체 외곽선 → art/topship_hulls.json (view3d.js IMG_HULL 에 옮김). 게임 판 그림의 알파에서 노·돛대 같은
  가는 부분을 지우고(열기: 최소 → 최대 필터) 무게중심에서 72방향으로 가장 먼 불투명 점 → [-0.5, 0.5] 좌표(x 뱃머리 +, y 아래 +)
"""
import os, json, math
from collections import deque
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC1, SRC2, OUT = os.path.join(HERE, "..", "assets", "ships"), os.path.join(HERE, "..", "assets", "ships", "v2"), os.path.join(HERE, "web")
V1 = {"hover": 0, "drone": 0}
V2 = ["galleon", "drakkar", "trireme", "junk", "turtle", "blackpearl", "destroyer", "battleship", "stealth", "railgun"]
AR = {}


def cut_white(im):
    im = im.convert("RGBA"); w, h = im.size; px = im.load(); bg = bytearray(w * h)
    near = lambda p: (255 - p[0]) ** 2 + (255 - p[1]) ** 2 + (255 - p[2]) ** 2 < 28 ** 2
    q = deque((x, y) for x in range(w) for y in (0, h - 1)); q.extend((x, y) for y in range(h) for x in (0, w - 1))
    while q:
        x, y = q.popleft(); i = y * w + x
        if bg[i] or not near(px[x, y]): continue
        bg[i] = 1
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny * w + nx]: q.append((nx, ny))
    a = Image.frombytes("L", (w, h), bytes(0 if b else 255 for b in bg)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    im.putalpha(a); return im.crop(a.getbbox())


def fit(im, n): s = n / max(im.size); return im.resize((max(1, round(im.size[0] * s)), max(1, round(im.size[1] * s))), Image.LANCZOS)


def save(im, name): im.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=82, method=6)


for k, r in V1.items():
    im = fit(cut_white(Image.open(os.path.join(SRC1, f"ship_{k}.png"))).rotate(r, expand=True), 320)
    save(im, f"ship_{k}"); AR[f"ship_{k}"] = round(im.size[1] / im.size[0], 2)
for k in V2:
    im = Image.open(os.path.join(SRC2, f"ship_{k}.png")).convert("RGBA"); im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
    g = fit(im.rotate(-90, expand=True), 320); save(g, f"v2_{k}"); AR[f"v2_{k}"] = round(g.size[1] / g.size[0], 2)
    t = fit(im, 148); sq = Image.new("RGBA", (160, 160)); sq.alpha_composite(t, ((160 - t.size[0]) // 2, (160 - t.size[1]) // 2)); save(sq, f"v2t_{k}")
# v2.0.4 지시 #162: 항공모함 + 착탄 이펙트 2장. 받은 파일 중 ship_carrier.png ↔ fx_torpedo_splash.png 내용이 서로 바뀌어 와서
#   이름이 아니라 그림(가운데가 어두우면 배)으로 고른다. 항공모함은 3/4 시점(뱃머리 오른쪽 위) → 갑판 축을 PCA로 재서 수평으로 돌림
FXD = os.path.join(HERE, "..", "assets", "effects")
cand = [os.path.join(SRC2, "ship_carrier.png"), os.path.join(FXD, "fx_torpedo_splash.png")]
def center_lum(f): im = Image.open(f).convert("L").resize((9, 9)); return sum(im.getpixel((x, y)) for x in range(3, 6) for y in range(3, 6)) / 9
carF, splF = sorted(cand, key=center_lum)
im = Image.open(carF).convert("RGBA"); im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
L = im.convert("L").load(); A = im.getchannel("A").load(); w, h = im.size
pts = [(x, y) for y in range(0, h, 2) for x in range(0, w, 2) if A[x, y] > 200 and L[x, y] < 110]   # 어두운 갑판(물보라 제외)
mx = sum(p[0] for p in pts) / len(pts); my = sum(p[1] for p in pts) / len(pts)
sxx = sum((p[0] - mx) ** 2 for p in pts); syy = sum((p[1] - my) ** 2 for p in pts); sxy = sum((p[0] - mx) * (p[1] - my) for p in pts)
ang = math.degrees(.5 * math.atan2(2 * sxy, sxx - syy))   # 화면 기준(y 아래) 축 각도
g = im.rotate(ang, expand=True, resample=Image.BICUBIC)   # 축을 수평으로(뱃머리 = 오른쪽 위였으니 오른쪽)
g = g.crop(g.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()).transpose(Image.FLIP_LEFT_RIGHT); g = fit(g, 320);   # 돌리면 뱃머리 왼쪽 → 좌우 뒤집어 오른쪽
save(g, "v2_carrier"); AR["v2_carrier"] = round(g.size[1] / g.size[0], 2)
t = fit(im, 148); sq = Image.new("RGBA", (160, 160)); sq.alpha_composite(t, ((160 - t.size[0]) // 2, (160 - t.size[1]) // 2)); save(sq, "v2t_carrier")
for f, n in ((os.path.join(FXD, "fx_explosion.png"), "fx_boom"), (splF, "fx_splash")): save(fit(Image.open(f).convert("RGBA"), 192), n)
print("carrier", os.path.basename(carF), "축", round(ang, 1), "splash", os.path.basename(splF))
print(AR)
HULL = {}
for f in sorted(os.listdir(OUT)):
    n = f[:-5]
    if not (n.startswith("v2_") or n in ("ship_hover", "ship_drone")): continue
    a = Image.open(os.path.join(OUT, f)).getchannel("A").point(lambda v: 255 if v > 128 else 0)
    w, h = a.size; k = max(5, round(min(w, h) * .09) | 1)
    a = a.filter(ImageFilter.MinFilter(k)).filter(ImageFilter.MaxFilter(k)); px = a.load()
    xs = [(x, y) for y in range(h) for x in range(w) if px[x, y]]; cx = sum(p[0] for p in xs) / len(xs); cy = sum(p[1] for p in xs) / len(xs)
    pts = []
    for i in range(72):
        t = i / 72 * 2 * math.pi; dx, dy = math.cos(t), math.sin(t); r = 0; best = 0
        while True:
            x, y = int(cx + dx * r), int(cy + dy * r)
            if not (0 <= x < w and 0 <= y < h): break
            if px[x, y]: best = r
            r += 1
        pts.append([round((cx + dx * best) / w - .5, 3), round((cy + dy * best) / h - .5, 3)])
    HULL[n] = pts
json.dump(HULL, open(os.path.join(HERE, "topship_hulls.json"), "w"), separators=(",", ":"))
print("hulls", {k: len(v) for k, v in HULL.items()})
