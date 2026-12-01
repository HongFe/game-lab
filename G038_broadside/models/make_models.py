# G038 저폴리 모델 생성 (Blender 4.2 헤드리스)
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P G038_broadside/models/make_models.py
# 결과: models/dd.glb cr.glb bb.glb ss.glb (배 4종) · isleA.glb isleB.glb isleC.glb (섬 3종) · fort.glb (포대 탑)
# 약속(src/view3d.js 의 G3D.useGlb):
#   배  : 앞 = +X, 위 = +Z(Blender). 게임 단위 그대로(부딪힘 반지름 × 1.4 = R). 메시 이름 hull* = 팀 색으로 칠함, tur* = 조준 회전(원점이 회전축)
#   섬  : 반지름 50 · 높이 30 기준. 게임이 섬마다 가로 r/50 · 세로 h/30 으로 늘인다. 나무는 게임이 따로 심는다
#   포대: 섬 꼭대기 위(원점 = 바닥 가운데), 높이 약 26
# 그림은 일반 함선 모양을 단순화한 것(실제 함선·원작 게임 모델을 본뜨지 않음). 무작위는 고정 시드
import bpy, bmesh, math, os, random
from mathutils import Matrix, Vector

OUT = os.path.dirname(os.path.abspath(__file__))
VS = 1.4
SHIP = {  # r(부딪힘 반지름), hh(갑판 높이) — index.html 의 SHIPS·LOOK 과 같은 값
    "dd": dict(r=11, hh=8), "cr": dict(r=13, hh=9), "bb": dict(r=16, hh=11), "ss": dict(r=11, hh=3),
}

def lin(c):  # sRGB hex → linear
    c = c.lstrip("#"); v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v]

MATS = {}
def mat(name, hexc, rough=.8, metal=0.):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(hexc), 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    MATS[name] = m; return m

def new_obj(name, bm, m):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); me = bpy.data.meshes.new(name); bm.normal_update(); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = False
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(m); return o

T = lambda x=0, y=0, z=0: Matrix.Translation((x, y, z))
S = lambda x, y, z: Matrix.Diagonal((x, y, z, 1))
RY = lambda a: Matrix.Rotation(a, 4, "Y")
RZ = lambda a: Matrix.Rotation(a, 4, "Z")
def box(bm, cx, cy, cz, sx, sy, sz, rot=None):  # 가운데·크기
    M = T(cx, cy, cz) @ (rot or Matrix.Identity(4)) @ S(sx, sy, sz)
    bmesh.ops.create_cube(bm, size=1, matrix=M)
def cyl(bm, cx, cy, cz, r1, r2, h, seg=8, rot=None):  # 아래 가운데 기준, 위로 h
    M = T(cx, cy, cz) @ (rot or Matrix.Identity(4)) @ T(0, 0, h / 2)
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h, matrix=M)

# ───────── 배 ─────────
def qbez(p0, p1, p2, n):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in [i / n for i in range(n)]]
def outline(s, r):  # 게임 hullShape 와 같은 둘레(반시계)
    if s == "dd": return qbez((r * 1.5, 0), (r * .5, -r * .62), (-r * 1.15, -r * .46), 9) + [(-r * 1.15, -r * .46)] + qbez((-r * 1.25, r * .46), (r * .5, r * .62), (r * 1.5, 0), 9)
    if s == "cr": return qbez((r * 1.35, 0), (r * .7, -r * .72), (-r * .95, -r * .6), 9) + [(-r * .95, -r * .6), (-r * 1.15, 0), (-r * .95, r * .6)] + qbez((-r * .95, r * .6), (r * .7, r * .72), (r * 1.35, 0), 9)[1:]
    if s == "bb": return qbez((r * 1.3, 0), (r * .9, -r * .78), (-r * .8, -r * .72), 9) + qbez((-r * .8, -r * .72), (-r * 1.2, -r * .5), (-r * 1.2, 0), 3) + qbez((-r * 1.2, 0), (-r * 1.2, r * .5), (-r * .8, r * .72), 3) + qbez((-r * .8, r * .72), (r * .9, r * .78), (r * 1.3, 0), 9)
    return [(math.cos(a) * r * 1.45, math.sin(a) * r * .5) for a in [i / 24 * 2 * math.pi for i in range(24)]]

def ring_faces(bm, rings, cap_bottom=True):
    vs = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom: bm.faces.new(list(reversed(vs[0])))
    return vs

def ship(s):
    r = SHIP[s]["r"] * VS; hh = SHIP[s]["hh"]; ol = outline(s, r)
    xmax = max(p[0] for p in ol)
    lift = lambda x: max(0., (x / xmax - .45) / .55) ** 1.6 * (4.5 if s != "ss" else 0)   # 뱃머리가 들린다
    def ring(z, sx, sy, top=False): return [(x * sx, y * sy, z + (lift(x) if top else 0)) for x, y in ol]
    objs = []
    # 아래(어두운 물속 부분) · 선체(팀 색) · 갑판
    bm = bmesh.new(); ring_faces(bm, [ring(-3, .86, .5), ring(1.2, .97, .97)]); objs.append(new_obj("keel", bm, mat("keel", "#141a21", .7)))
    bm = bmesh.new()
    if s == "ss":
        vs = ring_faces(bm, [ring(1.2, .97, .97), ring(hh * .7, 1, 1), ring(hh, .82, .7)], cap_bottom=False); bm.faces.new(vs[-1])
        objs.append(new_obj("hull", bm, mat("hull_ss", "#ffffff", .5)))
    else:
        top = ring(hh, 1, 1, True); rim = ring(hh + 1, 1.0, 1.0, True); rin = ring(hh + 1, .93, .9, True); dk = ring(hh + .2, .93, .9, True)
        vs = ring_faces(bm, [ring(1.2, .97, .97), top, rim, rin, dk], cap_bottom=False); bm.faces.new(vs[-1])
        objs.append(new_obj("hull", bm, mat("hull_" + s, "#ffffff", .5)))
        # 갑판(나무색 띠를 따로)
        bm = bmesh.new(); vs2 = [bm.verts.new((x * .9, y * .86, z + .05)) for x, y, z in dk]; bm.faces.new(vs2); objs.append(new_obj("deck", bm, mat("deck", "#b49e7c", .95)))
    sup = mat("sup", "#dfe4e8", .6); dark = mat("dark", "#39424b", .45, .3); win = mat("win", "#1b2c42", .2, .2); boat = mat("boat", "#f0efe8", .7); cap = mat("cap", "#15191d", .6)
    Z = hh + .2
    def turret(name, x, tr, nb, bl):
        bm = bmesh.new(); cyl(bm, 0, 0, 0, tr * 1.1, tr * .95, 2.4, 8); box(bm, tr * .15, 0, 3.0, tr * 1.5, tr * 1.4, 1.6)   # 받침 + 포방패
        for k in range(nb):
            y = (k - (nb - 1) / 2) * tr * .55
            cyl(bm, tr * .7, y, 2.9, .55, .45, tr * 2.1 + bl, 6, rot=RY(math.pi / 2))
        o = new_obj(name, bm, dark); o.location = (x, 0, Z + lift(x)); objs.append(o)
    bm = bmesh.new(); bw = bmesh.new(); bb_ = bmesh.new(); bc = bmesh.new(); bd = bmesh.new()
    if s == "dd":
        box(bm, -.1 * r, 0, Z + 3.5, .7 * r, .44 * r, 7); box(bm, .12 * r, 0, Z + 8.5, .3 * r, .36 * r, 3.5)
        box(bw, .27 * r, 0, Z + 9, .02 * r + .2, .34 * r, 1.4)
        cyl(bd, -.45 * r, 0, Z + 6, .12 * r, .14 * r, 9, 10); cyl(bc, -.45 * r, 0, Z + 15, .125 * r, .125 * r, 1.2, 10)
        cyl(bd, .02 * r, 0, Z + 10, .35, .35, 12, 5); box(bd, .02 * r, 0, Z + 19, .5, .3 * r, .4)
        box(bb_, -.15 * r, .3 * r, Z + 4.2, .32 * r, 2.2, 2); box(bb_, -.15 * r, -.3 * r, Z + 4.2, .32 * r, 2.2, 2)
        turret("tur_0", .72 * r, .2 * r, 1, 2); turret("tur_1", -.85 * r, .17 * r, 1, 1.5)
        cyl(bd, -.72 * r, .18 * r, Z, 1.2, 1.2, 2.2, 6); cyl(bd, -.72 * r, -.18 * r, Z, 1.2, 1.2, 2.2, 6)
    elif s == "cr":
        box(bm, -.15 * r, 0, Z + 4.5, .9 * r, .52 * r, 9); box(bm, .1 * r, 0, Z + 10.5, .38 * r, .42 * r, 4)
        box(bw, .29 * r, 0, Z + 11, .02 * r + .2, .4 * r, 1.6)
        cyl(bd, -.38 * r, 0, Z + 8, .13 * r, .15 * r, 10, 10); cyl(bc, -.38 * r, 0, Z + 18, .135 * r, .135 * r, 1.2, 10)
        cyl(bd, -.62 * r, 0, Z + 8, .11 * r, .13 * r, 8, 10); cyl(bc, -.62 * r, 0, Z + 16, .115 * r, .115 * r, 1.2, 10)
        cyl(bd, .02 * r, 0, Z + 12, .4, .4, 13, 5); box(bd, .02 * r, 0, Z + 21, .5, .36 * r, .4); box(bd, .02 * r, 0, Z + 24.5, 2.2, 1.2, 1)
        for sy in (1, -1): box(bb_, -.3 * r, sy * .32 * r, Z + 5.5, .3 * r, 2.4, 2.2)
        turret("tur_0", .78 * r, .22 * r, 2, 2); turret("tur_1", -.86 * r, .21 * r, 2, 2)
    elif s == "bb":
        box(bm, -.05 * r, 0, Z + 5, .9 * r, .6 * r, 10); box(bm, .02 * r, 0, Z + 12, .5 * r, .44 * r, 6); box(bm, .08 * r, 0, Z + 17.5, .3 * r, .3 * r, 5)
        box(bw, .23 * r, 0, Z + 18.5, .02 * r + .2, .28 * r, 1.6); box(bw, .27 * r, 0, Z + 13, .02 * r + .2, .4 * r, 1.4)
        cyl(bd, -.32 * r, 0, Z + 10, .15 * r, .17 * r, 11, 10); cyl(bc, -.32 * r, 0, Z + 21, .155 * r, .155 * r, 1.4, 10)
        cyl(bd, .1 * r, 0, Z + 20, .45, .45, 12, 5); box(bd, .1 * r, 0, Z + 28, .5, .3 * r, .4); box(bd, .1 * r, 0, Z + 31, 2.6, 1.4, 1.2)
        for sy in (1, -1):
            for x in (-.25, .1): cyl(bd, x * r, sy * .38 * r, Z, 1.4, 1.2, 2.4, 6); box(bd, x * r + 1.8, sy * .38 * r, Z + 1.8, 3, .5, .5)
            box(bb_, -.5 * r, sy * .3 * r, Z + 6, .26 * r, 2.4, 2.2)
        turret("tur_0", .84 * r, .27 * r, 3, 3); turret("tur_1", .44 * r, .25 * r, 3, 2.5); turret("tur_2", -.84 * r, .26 * r, 3, 3)
    else:  # 잠수정: 전망탑·잠망경·가로 날개
        cyl(bd, .12 * r, 0, hh - .5, .2 * r, .16 * r, 9, 12, rot=Matrix.Diagonal((1.8, 1, 1, 1)))
        box(bd, .12 * r, 0, hh + 6, .3 * r, .9 * r, .6)
        cyl(bd, .2 * r, 0, hh + 8, .3, .3, 7, 5); cyl(bd, .06 * r, 0, hh + 8, .25, .25, 5, 5)
        box(bw, .3 * r, 0, hh + 7.6, .5, .2 * r, 1)
        box(bd, -1.35 * r, 0, hh * .5, 2, .05 * r + 1, 6); box(bd, -1.3 * r, 0, hh * .5, 3, .5 * r, .6)
    for b_, nm, m_ in ((bm, "sup", sup), (bw, "win", win), (bb_, "boat", boat), (bc, "cap", cap), (bd, "mast", dark)):
        if len(b_.verts): objs.append(new_obj(nm, b_, m_))
        else: b_.free()
    return objs

# ───────── 섬 ─────────
def isle(variant, seed):
    random.seed(seed); n = 28
    noise = [1 + random.uniform(-.08, .1) for _ in range(n)]
    for _ in range(2): noise = [(noise[i - 1] + noise[i] * 2 + noise[(i + 1) % n]) / 4 for i in range(n)]
    R, H = 50, 30
    def ring(rr, z, jit=0): return [(math.cos(2 * math.pi * i / n) * R * rr * noise[i] * (1 + random.uniform(-jit, jit)), math.sin(2 * math.pi * i / n) * R * rr * noise[i] * (1 + random.uniform(-jit, jit)), z) for i in range(n)]
    objs = []
    sand, rock, grass = mat("sand", "#dcc896", 1), mat("rock_" + variant, {"A": "#8a7a64", "B": "#7d7f80", "C": "#a08c6c"}[variant], .95), mat("grass_" + variant, {"A": "#5f9447", "B": "#6c8a4a", "C": "#78a84e"}[variant], .95)
    bm = bmesh.new(); vs = ring_faces(bm, [ring(1.18, -5), ring(1.13, 1), ring(1.02, 2.4)], cap_bottom=False); bm.faces.new(vs[-1]); objs.append(new_obj("sand", bm, sand))
    if variant == "A":   # 절벽 고원
        bm = bmesh.new(); vs = ring_faces(bm, [ring(.96, 2), ring(.92, H * .55, .03), ring(.88, H * .92, .03), ring(.8, H, .02)], cap_bottom=False); objs.append(new_obj("rock", bm, rock))
        bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in ring(.8, H + .05)]); objs.append(new_obj("grass", bm, grass))
    elif variant == "B":   # 두 단 바위섬
        bm = bmesh.new(); vs = ring_faces(bm, [ring(.95, 2), ring(.86, H * .5, .05), ring(.72, H * .55, .04), ring(.62, H * .95, .05), ring(.5, H, .03)], cap_bottom=False); objs.append(new_obj("rock", bm, rock))
        bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in ring(.5, H + .05)])
        g2 = ring(.79, H * .52); vs2 = [bm.verts.new(p) for p in g2]; bm.faces.new(vs2); objs.append(new_obj("grass", bm, grass))
        bm = bmesh.new()
        for k in range(6):
            a = random.uniform(0, 2 * math.pi); d = random.uniform(.85, 1.05) * R; s = random.uniform(3, 6)
            bmesh.ops.create_icosphere(bm, subdivisions=1, radius=s, matrix=T(math.cos(a) * d, math.sin(a) * d, 1.5) @ S(1, 1, .7))
        objs.append(new_obj("boulders", bm, rock))
    else:   # 낮은 모래섬 + 둔덕
        bm = bmesh.new(); vs = ring_faces(bm, [ring(.97, 2), ring(.85, H * .6, .04), ring(.7, H, .03)], cap_bottom=False); objs.append(new_obj("rock", bm, grass))
        bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in ring(.7, H + .05)]); objs.append(new_obj("grass", bm, grass))
    return objs

def fort():
    objs = []; stone = mat("stone", "#a9b0b6", .9); dark = mat("dark", "#39424b", .45, .3); trim = mat("trim", "#6e767d", .8)
    bm = bmesh.new(); cyl(bm, 0, 0, 0, 17, 14.5, 20, 8); objs.append(new_obj("tower", bm, stone))
    bm = bmesh.new(); cyl(bm, 0, 0, 20, 16.5, 16.5, 2.4, 8)
    for k in range(8):
        a = (k + .5) / 8 * 2 * math.pi; box(bm, math.cos(a) * 15.2, math.sin(a) * 15.2, 23.6, 4.5, 4.5, 2.6, rot=RZ(a))
    box(bm, 16.4, 0, 6, 1.2, 5, 9); objs.append(new_obj("crown", bm, trim))
    bm = bmesh.new(); cyl(bm, 0, 0, 22.4, 5, 4, 3, 8); box(bm, 3, 0, 25, 6, 5, 3.4)
    for y in (-1.2, 1.2): cyl(bm, 5, y, 25.4, .8, .7, 9, 6, rot=RY(math.pi / 2))
    objs.append(new_obj("gun", bm, dark))
    return objs

def export(name, objs):
    for o in bpy.context.scene.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_draco_mesh_compression_enable=False, export_materials="EXPORT", export_normals=True, export_texcoords=False, export_animations=False, export_cameras=False, export_lights=False)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
    print(f"G038MODEL {name} tris={tris} bytes={os.path.getsize(path)}")
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
for s in ("dd", "cr", "bb", "ss"): export(s, ship(s))
for v, seed in (("A", 11), ("B", 23), ("C", 37)): export("isle" + v, isle(v, seed))
export("fort", fort())
