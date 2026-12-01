#!/usr/bin/env python3
"""G038 그림 → 화면 크기 webp (build.mjs 가 art/web/*.webp 를 base64 로 HTML 에 넣는다)

  python3 G038_broadside/art/make_web.py      (Pillow 필요)

원본: art/src/*.png (256px, 남색 배경) · art/thumb.png — Higgsfield 생성 이미지(사용자가 웹에서 생성, 2026-12-01)
- 무기·모듈: 그림 부분만 정사각으로 잘라(여백 10%) 128px — 화면에선 36~48px, 레티나 2배 이상
- 배: 옆모습이라 가로로 길게 잘라 200×88 — 배 고르기 타일·조선소 줄에서 배가 크게 보이게
- 키아트: 고해상도 원본(1376×768)을 가로 1280 으로 줄여 webp 품질 75(메뉴 위 그림, 어둡게 덮어 씀)
- ship_frigate: 맞는 배 종류가 없어(호위함 없음) 원본만 보관, 게임엔 넣지 않음
"""
import os
from PIL import Image, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(HERE, "src"), os.path.join(HERE, "web")
SKIP = {"ship_frigate"}


def bbox(im):
    bg = Image.new("RGB", im.size, im.getpixel((2, 2)))
    diff = ImageChops.difference(im, bg).convert("L").point(lambda v: 255 if v > 28 else 0)
    return diff.getbbox() or (0, 0, im.width, im.height)


def crop_box(im, cx, cy, w, h):
    w, h = min(w, im.width), min(h, im.height)
    x0 = max(0, min(im.width - w, cx - w / 2))
    y0 = max(0, min(im.height - h, cy - h / 2))
    return im.crop((round(x0), round(y0), round(x0 + w), round(y0 + h)))


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in sorted(os.listdir(SRC)):
        if not f.endswith(".png"):
            continue
        if f[:-4] in SKIP:
            continue
        name, im = f[:-4], Image.open(os.path.join(SRC, f)).convert("RGB")
        if name == "keyart":   # 고해상도 원본(1376×768, raw/keyart.png) → 메뉴 화면 크기 가로 1280
            out, q = im.resize((1280, round(im.height * 1280 / im.width)), Image.LANCZOS), 75
        elif name.startswith("ship_"):
            x0, y0, x1, y1 = bbox(im)
            w = (x1 - x0) * 1.08
            out, q = crop_box(im, (x0 + x1) / 2, (y0 + y1) / 2, w, w * 88 / 200).resize((200, 88), Image.LANCZOS), 82
        else:
            x0, y0, x1, y1 = bbox(im)
            s = max(x1 - x0, y1 - y0) * 1.2
            out, q = crop_box(im, (x0 + x1) / 2, (y0 + y1) / 2, s, s).resize((128, 128), Image.LANCZOS), 80
        p = os.path.join(OUT, name + ".webp")
        out.save(p, "WEBP", quality=q, method=6)
        print(f"{name:24s} {out.size[0]}x{out.size[1]} {os.path.getsize(p) / 1024:.1f}KB")


if __name__ == "__main__":
    main()
