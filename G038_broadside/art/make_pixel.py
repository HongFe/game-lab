#!/usr/bin/env python3
"""G038 v2 함선 → 픽셀아트(PixelOE, 지시 #160) — 추가 스킨 후보 검토용

  ../tools/pixeloe-venv/bin/python G038_broadside/art/make_pixel.py [목표크기=96]

원본: assets/ships/v2/ship_*.png (1024², 투명 배경, 뱃머리 위)
- PixelOE(KohakuBlueleaf/PixelOE, Apache-2.0) legacy.pixelize: 색은 대비 기반 축소 + 외곽선 두께 + k-means 32색
- 투명도는 PixelOE 가 다루지 않아서, 색은 어두운 바다색 위에 깔아 변환하고 알파는 같은 칸 크기로 따로 줄여 0/255 로 자른다
- 출력: assets/ships/v2/pixel/ship_*.png (게임 크기, 칸 1px) + ship_*@4x.png (최근접 4배, 눈으로 보기용)
"""
import os, sys
import numpy as np, cv2
from PIL import Image
from pixeloe.legacy.pixelize import pixelize

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, OUT = os.path.join(HERE, "..", "assets", "ships", "v2"), os.path.join(HERE, "..", "assets", "ships", "v2", "pixel")
T = int(sys.argv[1]) if len(sys.argv) > 1 else 96
os.makedirs(OUT, exist_ok=True)
for f in sorted(os.listdir(SRC)):
    if not f.endswith(".png"): continue
    im = Image.open(os.path.join(SRC, f)).convert("RGBA"); im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox())
    s = max(im.size); sq = Image.new("RGBA", (s, s)); sq.alpha_composite(im, ((s - im.size[0]) // 2, (s - im.size[1]) // 2)); sq = sq.resize((768, 768), Image.LANCZOS)
    bg = Image.new("RGBA", sq.size, (18, 30, 44, 255)); bg.alpha_composite(sq)
    bgr = cv2.cvtColor(np.array(bg.convert("RGB")), cv2.COLOR_RGB2BGR)
    px = pixelize(bgr, mode="contrast", target_size=T, patch_size=8, thickness=2, colors=32, no_upscale=True)
    h, w = px.shape[:2]
    a = np.array(sq.getchannel("A").resize((w, h), Image.BOX)); a = np.where(a > 110, 255, 0).astype(np.uint8)
    out = Image.fromarray(cv2.cvtColor(px, cv2.COLOR_BGR2RGB)).convert("RGBA"); out.putalpha(Image.fromarray(a))
    out.save(os.path.join(OUT, f)); out.resize((w * 4, h * 4), Image.NEAREST).save(os.path.join(OUT, f.replace(".png", "@4x.png")))
    print(f, out.size)
