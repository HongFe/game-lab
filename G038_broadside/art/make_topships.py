#!/usr/bin/env python3
"""G038 v2.0 역사·미래 배 8종 스프라이트 → art/web/ship_*.webp (build.mjs 가 base64 로 넣는다)

  python3 G038_broadside/art/make_topships.py      (Pillow 필요)

원본: assets/ships/ship_*.png (1024², 흰 배경) — Higgsfield 생성 이미지(사용자가 웹에서 생성, 2026-12-09)
- 흰 배경: 가장자리에서 이어진 '거의 흰색'만 투명(돛 같은 안쪽 흰색은 남김) → 테두리 1px 부드럽게
- 그림 부분만 잘라 뱃머리를 오른쪽(+x)으로 돌린다 → 긴 변 320px, webp(알파) 품질 82
"""
import os
from collections import deque
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(HERE, "..", "assets", "ships"), os.path.join(HERE, "web")
ROT = {"galleon": -90, "drakkar": -90, "stealth": -90, "trireme": 0, "junk": 0, "railgun": 0, "hover": 0, "drone": 0}   # 뱃머리 위 → 오른쪽


def cut(im):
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


for k, r in ROT.items():
    im = cut(Image.open(os.path.join(SRC, f"ship_{k}.png")))
    if r: im = im.rotate(r, expand=True)
    s = 320 / max(im.size); im = im.resize((round(im.size[0] * s), round(im.size[1] * s)), Image.LANCZOS)
    im.save(os.path.join(OUT, f"ship_{k}.webp"), "WEBP", quality=82, method=6)
    print(k, im.size, os.path.getsize(os.path.join(OUT, f"ship_{k}.webp")) // 1024, "KB")
