# G038 배 텍스처(2026-12-04 지시 #117): 함종마다 PNG 1장(256×256, 이어 붙여도 이음매 없음)
#   위 절반 = 갑판(나무 널빤지 · 잠수함은 고무 흡음 타일) — 그대로 색으로 씀
#   아래 절반 = 선체 철판(밝은 회색 무늬: 판 이음·리벳·용접·녹물) — 팀색에 곱해 씀(평균 밝기 ≈ 0.9)
#   python3 G038_broadside/art/make_ship_tex.py → G038_broadside/game/assets/ship_{dd,cr,bb,ss}.png  (빌드가 base64 로 HTML 에 넣음)
import os, numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "game", "assets")
N = 256; H = 128
def blur(a, k=2):
    for _ in range(k): a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    return a
def noise(rng, sh, k): return blur(rng.random(sh), k)
def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float) / 255
def deck_wood(rng, base, plank, dark):
    img = np.zeros((H, N, 3)); c = hexc(base); y = np.arange(H)[:, None]; x = np.arange(N)[None, :]
    rows = H // plank; pe = H / rows; edges = [round(r * pe) for r in range(rows + 1)]
    for r in range(rows):
        tint = 1 + (rng.random() - .5) * .16; off = rng.integers(0, N); seg = [int(v) for v in sorted(rng.choice(N, 2, replace=False))]
        band = slice(edges[r], edges[r + 1]); plank = edges[r + 1] - edges[r]
        grain = np.sin((x + off) * (.05 + rng.random() * .05) + np.sin((x + off) * .013) * 3 + (y[band] - edges[r]) * .9) * .5 + .5
        img[band] = c * tint * (.88 + .14 * grain[..., None])
        for s in seg: img[band, s % N] *= .55   # 널빤지 끝 이음
        for s in seg:   # 못 2개
            for yy in (edges[r] + plank // 3, edges[r] + plank * 2 // 3): img[yy % H, (s + 3) % N] *= .5
    for r in range(rows): img[edges[r] % H] *= dark; img[(edges[r] + 1) % H] *= (1 + dark) / 2   # 널빤지 사이 홈
    img *= (.94 + .12 * noise(rng, (H, N), 3))[..., None]
    return img
def deck_tiles(rng):
    img = np.zeros((H, N, 3)); c = hexc("#3d454c")
    for ty in range(0, H, 16):
        for tx in range(0, N, 16): img[ty:ty + 16, tx:tx + 16] = c * (1 + (rng.random() - .5) * .14)
    img[::16] *= .55; img[:, ::16] *= .55
    img *= (.9 + .2 * noise(rng, (H, N), 2))[..., None]
    return img
def hull_plates(rng, pw, ph, rust):
    img = np.ones((H, N)) * .93; y = np.arange(H); x = np.arange(N)
    for r in range(H // ph):
        sh = rng.integers(0, pw); band = slice(r * ph, (r + 1) * ph)
        for k in range(N // pw + 1):
            x0 = (sh + k * pw) % N; img[band, x0] *= .62; img[band, (x0 + 1) % N] *= .85
            for yy in range(r * ph + 3, (r + 1) * ph - 2, 5): img[yy % H, (x0 + 3) % N] *= .7; img[yy % H, (x0 - 3) % N] *= .7   # 리벳
            img[band, (sh + k * pw + pw // 2) % N] *= 1 + (rng.random() - .5) * .04
        img[band] *= 1 + (rng.random() - .5) * .06   # 판마다 조금 다른 밝기
        img[(r * ph) % H] *= .6; img[(r * ph + 1) % H] *= .85
    img *= .95 + .1 * noise(rng, (H, N), 3)
    out = np.stack([img] * 3, -1)
    for _ in range(rust):   # 녹물 줄(아래로 번짐, 아주 옅게)
        x0 = rng.integers(0, N); y0 = rng.integers(0, H); L = rng.integers(10, 40)
        for d in range(L):
            a = .16 * (1 - d / L); yy = (y0 + d) % H
            for dx in (-1, 0, 1): out[yy, (x0 + dx) % N] *= (1 - a * np.array([.1, .35, .55]))
    return out
SPEC = { "dd": dict(base="#c9a46a", plank=8, dark=.6, pw=40, ph=16, rust=10),
         "cr": dict(base="#b88c56", plank=10, dark=.58, pw=48, ph=21, rust=12),
         "bb": dict(base="#8f673f", plank=14, dark=.52, pw=64, ph=32, rust=16),
         "ss": dict(base=None, plank=0, dark=0, pw=56, ph=32, rust=6) }
os.makedirs(OUT, exist_ok=True)
for k, s in SPEC.items():
    rng = np.random.default_rng({"dd": 1, "cr": 2, "bb": 3, "ss": 4}[k])
    top = deck_tiles(rng) if k == "ss" else deck_wood(rng, s["base"], s["plank"], s["dark"])
    bot = hull_plates(rng, s["pw"], s["ph"], s["rust"])
    img = np.clip(np.concatenate([top, bot], 0), 0, 1)
    p = os.path.join(OUT, f"ship_{k}.png"); Image.fromarray((img * 255).astype(np.uint8)).save(p, optimize=True)
    print(k, os.path.getsize(p), "bytes, hull mean", round(float(bot.mean()), 3))
