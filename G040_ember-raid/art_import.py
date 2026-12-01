#!/usr/bin/env python3
"""G040 그림 가져오기 — 원본 PNG(art/<단계>_src/, git 밖) → 게임용 WebP(art/<단계>/) + art/manifest.json

    python3 G040_ember-raid/art_import.py art/stage1_src        (또는 node G040_ember-raid/build.mjs --import art/stage1_src)

하는 일 (설정은 art/import.json — 사람이 고치는 곳, manifest.json 은 이 도구가 다시 씀)
  캐릭터 포즈 <캐릭터>_<포즈>.png
    1) 배경 지우기: 알파가 없거나 가장자리가 불투명하면, 가장자리에 닿은 흰색·옅은 회색(가짜 바둑판 포함) 영역을 지움.
       캐릭터 안에 갇힌 큰 흰 영역(팔과 몸 사이 틈)도 지움. 작은 흰 점(눈·이빨 반짝임)은 남김. 가장자리 1~2px 은 흰 번짐을 빼고 부드럽게
    2) 뒤집기: import.json 의 "flip": true 면 좌우 반전(게임 규칙: 모든 그림은 오른쪽을 봄)
    3) 크기: 캐릭터마다 idle 키를 "target"px 로 맞춘 같은 배율로 줄임. 포즈마다 "size" 로 그림 자체의 크기 차이를 보정
    4) 발: 다리 부분(아래 25%) 불투명 점들의 가로 무게중심 = 두 발 사이, 높이는 맨 아래 줄. "foot": [x, y] · "footY": y (원본 px)로 덮어쓰기
    5) 투명 아닌 상자로 잘라 WebP(알파, 품질 80) 저장
  배경 bg_<무대>_<겹>_<1|2>.png → 겹마다 한 장으로 이어 붙임(이음매는 겹쳐 섞음, 끝↔처음도 섞어 가로 반복이 이어짐)
    "crop"·"scale"·"baseY"(한 쪽 일부만 잘라 쓰기) · "opaque"(알파를 255로) · "fade": [위 0 → 1 이 되는 높이 비율 둘] · "seam"(겹쳐 섞는 폭 px)
필요: Python 3 + Pillow(WebP) + numpy + scipy
"""
import json, os, re, sys
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "art")
POSES = ["idle", "walk", "run", "attack", "attack2", "attack3", "cast", "hit", "down", "jump", "block"]
Q = 80


def load_cfg():
    p = os.path.join(ART, "import.json")
    return json.load(open(p, encoding="utf8")) if os.path.exists(p) else {}


def remove_bg(rgba, opt):
    """흰/옅은 회색 배경 → 투명. rgba: HxWx4 uint8 → 새 배열"""
    a = rgba.astype(np.float32)
    rgb, al = a[..., :3], a[..., 3]
    mn, mx = rgb.min(-1), rgb.max(-1)
    lo = opt.get("bgMin", 222)                   # 이보다 밝고
    sat = opt.get("bgSat", 22)                   # 채도(최대-최소)가 이보다 낮으면 배경 후보
    cand = (mn >= lo) & (mx - mn <= sat) & (al > 0)
    lab, n = ndimage.label(cand)
    if n == 0:
        return rgba
    H, W = cand.shape
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    sizes = ndimage.sum(cand, lab, index=np.arange(1, n + 1))
    hole = opt.get("holeMin", 1500)              # 갇힌 흰 영역이 이만큼 크고 아주 밝으면 배경 틈으로 봄
    bright = ndimage.mean(mn, lab, index=np.arange(1, n + 1))
    keep_ids = [i + 1 for i in range(n) if (i + 1) in edge or (sizes[i] >= hole and bright[i] >= 238)]
    bg = np.isin(lab, keep_ids)
    # 가장자리 띠(배경에서 2px 안): 흰 번짐을 빼고 알파 추정
    near = ndimage.binary_dilation(bg, iterations=2) & ~bg
    out = a.copy()
    out[bg, 3] = 0
    ink = opt.get("ink", 70)                     # 외곽선 밝기 기준(어두운 갈색)
    k = np.clip((255.0 - mn[near]) / (255.0 - ink), 0, 1)
    k = np.clip(k * 1.15, 0, 1)
    c = rgb[near]
    kk = np.maximum(k, 1e-3)[:, None]
    f = np.clip((c - (1 - kk) * 255.0) / kk, 0, 255)
    out[near, :3] = f
    out[near, 3] = np.minimum(al[near], k * 255.0)
    # 알파만 살짝 부드럽게(가장자리 띠에서만)
    soft = ndimage.gaussian_filter(out[..., 3], 0.6)
    band = ndimage.binary_dilation(bg, iterations=2) & ndimage.binary_dilation(~bg, iterations=1)
    out[..., 3] = np.where(band, soft, out[..., 3])
    out[..., 3] = np.where(out[..., 3] < 8, 0, out[..., 3])
    return np.clip(out, 0, 255).astype(np.uint8)


def needs_bg(rgba):
    al = rgba[..., 3]
    corners = [al[0, 0], al[0, -1], al[-1, 0], al[-1, -1]]
    return min(corners) > 200 or al.min() > 200


def measure(rgba, down=False):
    al = rgba[..., 3]
    ys, xs = np.where(al > 24)
    if not len(ys):
        return None
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    rows = (al > 128).sum(1)
    foot = y1
    for y in range(y1, y0, -1):
        if rows[y] >= 3:
            foot = y
            break
    if down:
        fx = (x0 + x1) / 2
    else:   # 다리 부분(아래 25%)의 가로 무게중심 = 두 발 사이, 몸 아래
        yb = int(foot - (foot - y0) * .25)
        w = (al[yb:foot + 1] > 128).sum(0).astype(np.float64)
        fx = (w * np.arange(len(w))).sum() / w.sum() if w.sum() else (x0 + x1) / 2
    return dict(bbox=[int(x0), int(y0), int(x1 - x0 + 1), int(y1 - y0 + 1)], foot=[float(fx), float(foot)], height=int(foot - y0 + 1))


def save_webp(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "WEBP", quality=Q, method=6, alpha_quality=90, exact=False)
    return os.path.getsize(path)


def import_chars(files, src, outdir, cfg, man, log):
    by = {}
    for f in files:
        m = re.match(r"^((?:hero|enemy|boss)_[a-z0-9]+)_([a-z0-9]+)$", f[:-4].lower())
        if not m or m.group(2) not in POSES:
            if not f.startswith("bg_"):
                log.append(f"건너뜀 {f} (이름 규칙 밖)")
            continue
        by.setdefault(m.group(1), {})[m.group(2)] = f
    rel = os.path.relpath(outdir, ART).replace(os.sep, "/")
    for char, poses in sorted(by.items()):
        C = cfg.get("chars", {}).get(char, {})
        target = C.get("target", 400)
        raw = {}
        for pose, f in poses.items():
            P = C.get("poses", {}).get(pose, {})
            a = np.array(Image.open(os.path.join(src, f)).convert("RGBA"))
            did_bg = False
            if P.get("bg", "auto") != "keep" and (P.get("bg") == "remove" or needs_bg(a)):
                a = remove_bg(a, {**C.get("bgopt", {}), **P.get("bgopt", {})}); did_bg = True
            if P.get("flip"):
                a = a[:, ::-1].copy()
            me = measure(a, down=(pose == "down"))
            if not me:
                log.append(f"건너뜀 {f} (모두 투명)"); continue
            if P.get("foot"):
                fx, fy = P["foot"]
                me["foot"] = [float(a.shape[1] - 1 - fx if P.get("flip") else fx), float(fy)]
            if P.get("footY"):   # 발밑에 마법진·먼지처럼 발보다 아래로 내려온 그림이 있을 때 발바닥 높이만 (원본 px)
                me["height"] += int(P["footY"] - me["foot"][1]); me["foot"][1] = float(P["footY"])
            raw[pose] = (a, me, P, did_bg, f)
            if os.environ.get("ART_DEBUG") and did_bg:
                Image.fromarray(a).save(os.path.join(os.environ["ART_DEBUG"], f"cut_{char}_{pose}.png"))
        if not raw:
            continue
        ref = raw.get("idle") or next(iter(raw.values()))
        k0 = target / ref[1]["height"]
        CM = man["chars"].setdefault(char, {})
        CM["poses"] = {}
        for pose, (a, me, P, did_bg, f) in sorted(raw.items()):
            k = k0 * P.get("size", 1.0)
            x, y, w, h = me["bbox"]
            pad = 3
            x0, y0 = max(0, x - pad), max(0, y - pad)
            x1, y1 = min(a.shape[1], x + w + pad), min(a.shape[0], y + h + pad)
            crop = Image.fromarray(a[y0:y1, x0:x1])
            W2, H2 = max(1, round((x1 - x0) * k)), max(1, round((y1 - y0) * k))
            img = crop.resize((W2, H2), Image.LANCZOS)
            out = os.path.join(outdir, f"{char}_{pose}.webp")
            size = save_webp(img, out)
            fx, fy = (me["foot"][0] - x0) * k, (me["foot"][1] - y0) * k
            CM["poses"][pose] = {"file": f"{rel}/{char}_{pose}.webp", "bbox": [0, 0, W2, H2], "foot": [round(fx, 1), round(fy, 1)],
                                 "height": round(me["height"] * k), "feather": 0}
            log.append(f"{char}.{pose:7s} {W2}x{H2} 발 {round(fx)},{round(fy)} 키 {round(me['height'] * k)}"
                       f"{' 배경지움' if did_bg else ''}{' 뒤집음' if P.get('flip') else ''}{' 크기x' + str(P['size']) if P.get('size') else ''}  {size // 1024}KB")


def crossfade_join(parts, seam, wrap):
    H = parts[0].shape[0]
    cur = parts[0].astype(np.float32)
    for p in parts[1:]:
        p = p.astype(np.float32)
        if seam > 0:
            t = np.linspace(0, 1, seam)[None, :, None]
            mix = cur[:, -seam:] * (1 - t) + p[:, :seam] * t
            cur = np.concatenate([cur[:, :-seam], mix, p[:, seam:]], 1)
        else:
            cur = np.concatenate([cur, p], 1)
    if wrap and seam > 0:
        t = np.linspace(0, 1, seam)[None, :, None]
        mix = cur[:, -seam:] * (1 - t) + cur[:, :seam] * t
        cur = np.concatenate([mix, cur[:, seam:-seam]], 1)
    return np.clip(np.rint(cur), 0, 255).astype(np.uint8)


def import_bg(files, src, outdir, cfg, man, log):
    rel = os.path.relpath(outdir, ART).replace(os.sep, "/")
    groups = {}
    for f in files:
        m = re.match(r"^bg_([a-z0-9]+)_(far|mid|near|sky|fore|ground)_([12])$", f[:-4].lower())
        if m:
            groups.setdefault((m.group(1), m.group(2)), {})[int(m.group(3))] = f
    for (stage, layer), halves in sorted(groups.items()):
        L = cfg.get("bg", {}).get(stage, {}).get(layer, {})
        order = L.get("order", sorted(halves))
        parts, H = [], L.get("height", 752)
        for i in order:
            if i not in halves:
                continue
            im = Image.open(os.path.join(src, halves[i])).convert("RGBA")
            po = L.get("parts", {}).get(str(i), {})
            if po.get("crop"):
                piece = im.crop(tuple(po["crop"]))
                s = po.get("scale", 1.0)
                piece = piece.resize((round(piece.width * s), round(piece.height * s)), Image.LANCZOS)
                canvas = Image.new("RGBA", (piece.width, im.height), (0, 0, 0, 0))
                canvas.alpha_composite(piece, (0, round(po.get("baseY", im.height) - piece.height)))
                im = canvas
            if im.height != H:
                im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS)
            a = np.array(im)
            if po.get("fadeLeft"):
                n = po["fadeLeft"]; a[:, :n, 3] = (a[:, :n, 3] * np.linspace(0, 1, n)[None, :]).astype(np.uint8)
            parts.append(a)
        if not parts:
            continue
        seam = L.get("seam", 0)
        a = crossfade_join(parts, seam, wrap=len(parts) > 1 or seam > 0)
        if L.get("opaque"):
            a[..., 3] = 255
        if L.get("fade"):
            y0, y1 = L["fade"]
            ys = np.arange(a.shape[0]) / a.shape[0]
            f = np.clip((ys - y0) / max(1e-6, y1 - y0), 0, 1)
            f = f * f * (3 - 2 * f)
            a[..., 3] = (a[..., 3] * f[:, None]).astype(np.uint8)
        img = Image.fromarray(a)
        opaque = a[..., 3].min() == 255
        if opaque:
            img = img.convert("RGB")
        out = os.path.join(outdir, f"bg_{stage}_{layer}.webp")
        size = save_webp(img, out)
        B = man["bg"].setdefault(stage, {})
        B[layer] = f"{rel}/bg_{stage}_{layer}.webp"
        B["feather"] = 0
        log.append(f"배경 {stage}.{layer:4s} {img.width}x{img.height} {'불투명' if opaque else '투명'} 이음매 {seam}px  {size // 1024}KB")


def main():
    src = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ART, "stage1_src"))
    if not os.path.isdir(src):
        sys.exit("폴더 없음: " + src)
    name = os.path.basename(src.rstrip("/"))
    outdir = os.path.join(ART, name[:-4] if name.endswith("_src") else name + "_web")
    cfg = load_cfg()
    mp = os.path.join(ART, "manifest.json")
    man = json.load(open(mp, encoding="utf8")) if os.path.exists(mp) else {"version": 1}
    man.setdefault("chars", {}); man.setdefault("bg", {})
    files = sorted(f for f in os.listdir(src) if f.lower().endswith(".png"))
    log = []
    import_chars(files, src, outdir, cfg, man, log)
    import_bg(files, src, outdir, cfg, man, log)
    json.dump(man, open(mp, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    open(mp, "a").write("\n")
    total = sum(os.path.getsize(os.path.join(outdir, f)) for f in os.listdir(outdir) if f.endswith(".webp"))
    log.append(f"합계 {total // 1024}KB → {os.path.relpath(outdir, HERE)}")
    print("\n".join(log))


if __name__ == "__main__":
    main()
