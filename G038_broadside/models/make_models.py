# G038 저폴리 모델 생성 (Blender 4.2 헤드리스)
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P G038_broadside/models/make_models.py
# 결과: models/dd.glb cr.glb bb.glb ss.glb (배 4종) · isleA.glb isleB.glb isleC.glb (섬 3종) · fort.glb (포대 탑)
# 약속(src/view3d.js 의 G3D.useGlb):
#   배  : 앞 = +X, 위 = +Z(Blender). 게임 단위 그대로(부딪힘 반지름 × 1.4 = R). 메시 이름 hull* = 팀 색으로 칠함, tur* = 조준 회전(원점이 회전축)
#   섬  : 반지름 50 · 높이 30 기준. 게임이 섬마다 가로 r/50 · 세로 h/30 으로 늘인다. 나무는 게임이 따로 심는다
#   포대: 섬 꼭대기 위(원점 = 바닥 가운데), 높이 약 26
# 그림은 일반 함선 모양을 단순화한 것(실제 함선·원작 게임 모델을 본뜨지 않음). 무작위는 고정 시드
# v0.5: 현대 함정 모양(플레어·각진 상부·레이더 마스트·VLS·포신·근접 방어 돔, 잠수정 세일·십자 꼬리) — hull*/tur* 약속 그대로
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

def frustum(bm, cx, cy, cz, sx, sy, h, tx=.8, ty=.75, lean=0.):  # 아래 가운데 기준, 위로 갈수록 좁아지는 각진 블록(스텔스형 상부 구조)
    r = bmesh.ops.create_cube(bm, size=1, matrix=T(cx, cy, cz + h / 2) @ S(sx, sy, h))
    for v in r["verts"]:
        if v.co.z > cz + h / 2: v.co.x = cx + (v.co.x - cx) * tx + lean; v.co.y = cy + (v.co.y - cy) * ty

def ship(s):
    # v0.5 현대 함정 모양(일반 함종을 단순화, 실제 함선·제품을 본뜨지 않음): 뱃머리 벌어짐(플레어)·칼날 선수·각진 상부 구조·레이더 마스트·수직 발사기(VLS) 칸·포신 달린 포탑·근접 방어 돔 / 잠수정 = 전망탑(세일)·수평타·십자 꼬리
    r = SHIP[s]["r"] * VS; hh = SHIP[s]["hh"]; ol = outline(s, r)
    xmax = max(p[0] for p in ol)
    lift = lambda x: max(0., (x / xmax - .4) / .6) ** 1.5 * (5.5 if s != "ss" else 0)   # 뱃머리가 들린다(현측 시어)
    flare = lambda x: 1 + .14 * max(0., (x / xmax - .3) / .7)                              # 뱃머리 쪽 갑판이 벌어진다(플레어)
    def ring(z, sx, sy, top=False): return [(x * sx, y * sy * (flare(x) if top else 1), z + (lift(x) if top else 0)) for x, y in ol]
    objs = []
    bm = bmesh.new(); ring_faces(bm, [ring(-3, .8, .45), ring(1.2, .97, .9)]); objs.append(new_obj("keel", bm, mat("keel", "#141a21", .7)))
    bm = bmesh.new()
    if s == "ss":
        vs = ring_faces(bm, [ring(1.2, .97, .97), ring(hh * .75, 1, 1), ring(hh, .8, .62)], cap_bottom=False); bm.faces.new(vs[-1])
        objs.append(new_obj("hull", bm, mat("hull_ss", "#ffffff", .5)))
    else:
        top = ring(hh, 1, 1, True); rim = ring(hh + .9, 1.0, 1.0, True); rin = ring(hh + .9, .94, .9, True); dk = ring(hh + .2, .94, .9, True)
        vs = ring_faces(bm, [ring(1.2, .97, .93), ring(hh * .55, 1, .99), top, rim, rin, dk], cap_bottom=False); bm.faces.new(vs[-1])
        objs.append(new_obj("hull", bm, mat("hull_" + s, "#ffffff", .5)))
        bm = bmesh.new(); vs2 = [bm.verts.new((x * .9, y * .86, z + .05)) for x, y, z in dk]; bm.faces.new(vs2); objs.append(new_obj("deck", bm, mat("deck", "#7c868e", .9)))
    sup = mat("sup", "#d3d9de", .6); dark = mat("dark", "#3a434b", .45, .3); win = mat("win", "#16263a", .2, .2); boat = mat("boat", "#ef7d22", .7); cap = mat("cap", "#15191d", .6); vls = mat("vls", "#262d33", .6, .2); radar = mat("radar", "#5b6670", .5, .3)
    Z = hh + .2
    def turret(name, x, tr, nb, bl, modern=True):   # 원점 = 회전축. 앞 = +X
        bm = bmesh.new()
        if modern:   # 각진 단일 포탑 + 긴 포신
            frustum(bm, 0, 0, 0, tr * 2.2, tr * 1.7, 2.6, .7, .7, .25 * tr)
            for k in range(nb): cyl(bm, tr * .9, (k - (nb - 1) / 2) * tr * .6, 1.6, .45, .38, tr * 2.4 + bl, 6, rot=RY(math.pi / 2))
        else:        # 전함: 큰 삼연장 포탑
            cyl(bm, 0, 0, 0, tr * 1.1, tr * .95, 2.4, 8); frustum(bm, tr * .1, 0, 2.2, tr * 1.7, tr * 1.5, 1.8, .85, .85)
            for k in range(nb): cyl(bm, tr * .8, (k - (nb - 1) / 2) * tr * .5, 3.1, .55, .45, tr * 2.1 + bl, 6, rot=RY(math.pi / 2))
        o = new_obj(name, bm, dark); o.location = (x, 0, Z + lift(x)); objs.append(o)
    def vls_block(bmv, bmc, x0, x1, w, n):   # 수직 발사기: 낮은 판 + 칸 뚜껑 격자
        box(bmv, (x0 + x1) / 2, 0, Z + lift((x0 + x1) / 2) + .35, x1 - x0, w, .7)
        for i in range(n):
            for j in (-1, 1): box(bmc, x0 + (i + .5) * (x1 - x0) / n, j * w * .22, Z + lift(x0) + .75, (x1 - x0) / n * .7, w * .32, .15)
    def mast(bmd, bmr, x, h, w):   # 마스트 + 회전 레이더 막대 + 위 안테나
        cyl(bmd, x, 0, Z + h * .55, .45, .3, h * .5, 5); box(bmd, x, 0, Z + h * .78, .6, w, .35)
        box(bmr, x, 0, Z + h * 1.03, 1.0, w * .8, .7); cyl(bmd, x, 0, Z + h * 1.05, .2, .1, 3.5, 4)
    def ciws(bmd, x, y, z):   # 근접 방어 돔(흰 원통 + 둥근 지붕) + 짧은 총열
        cyl(bmd, x, y, z, 1.1, 1.0, 1.6, 8); cyl(bmd, x, y, z + 1.6, 1.0, .3, 1.3, 8); cyl(bmd, x + .4, y, z + 1.0, .25, .25, 2.4, 5, rot=RY(math.pi / 2))
    bm = bmesh.new(); bw = bmesh.new(); bb_ = bmesh.new(); bc = bmesh.new(); bd = bmesh.new(); bv = bmesh.new(); bvc = bmesh.new(); br = bmesh.new(); bci = bmesh.new()
    if s == "dd":   # 구축함: 낮고 날렵, 각진 함교 + 굴뚝 1 + 레이더 마스트, 앞 VLS
        frustum(bm, -.12 * r, 0, Z, .78 * r, .46 * r, 6.5, .82, .78); frustum(bm, .12 * r, 0, Z + 6.5, .32 * r, .38 * r, 3.2, .8, .78)
        box(bw, .27 * r, 0, Z + 8.3, .03 * r + .2, .3 * r, 1.2)
        frustum(bd, -.5 * r, 0, Z + 5, .22 * r, .2 * r, 6, .7, .8, -.06 * r); box(bc, -.53 * r, 0, Z + 11.1, .14 * r, .14 * r, .4)
        mast(bd, br, .0 * r, 15, .3 * r)
        vls_block(bv, bvc, .35 * r, .58 * r, .3 * r, 3)
        box(bb_, -.2 * r, .28 * r, Z + 3.6, .26 * r, 2, 1.8); box(bb_, -.2 * r, -.28 * r, Z + 3.6, .26 * r, 2, 1.8)
        ciws(bci, -.72 * r, 0, Z + 3.2)
        turret("tur_0", .8 * r, .2 * r, 1, 3); turret("tur_1", -.9 * r, .15 * r, 1, 1.5)
    elif s == "cr":   # 순양함: 높은 각진 상부(위상 배열 판) + 굴뚝 2 + 앞뒤 VLS
        frustum(bm, -.15 * r, 0, Z, .95 * r, .54 * r, 8.5, .85, .8); frustum(bm, .1 * r, 0, Z + 8.5, .42 * r, .44 * r, 4, .82, .8)
        box(bw, .3 * r, 0, Z + 10.7, .03 * r + .2, .36 * r, 1.5)
        for sy in (1, -1): box(br, .18 * r, sy * .24 * r, Z + 7.5, .26 * r, .2, 3.6, rot=RZ(sy * .5))   # 위상 배열 판
        frustum(bd, -.42 * r, 0, Z + 7, .2 * r, .22 * r, 6, .75, .8, -.05 * r); frustum(bd, -.66 * r, 0, Z + 6, .18 * r, .2 * r, 5, .75, .8, -.05 * r)
        mast(bd, br, -.05 * r, 19, .38 * r)
        vls_block(bv, bvc, .42 * r, .68 * r, .34 * r, 4); vls_block(bv, bvc, -.98 * r, -.78 * r, .34 * r, 3)
        for sy in (1, -1): box(bb_, -.32 * r, sy * .32 * r, Z + 5, .26 * r, 2.2, 2)
        ciws(bci, .3 * r, 0, Z + 12.6); ciws(bci, -.62 * r, 0, Z + 11.2)
        turret("tur_0", .86 * r, .22 * r, 1, 3); turret("tur_1", -.62 * r, .2 * r, 1, 2.5)
    elif s == "bb":   # 전함: 큰 삼연장 포탑 3 + 층층 함교 탑 + 레이더 마스트 + 측면 부포
        frustum(bm, -.05 * r, 0, Z, .92 * r, .62 * r, 9, .9, .82); frustum(bm, .02 * r, 0, Z + 9, .52 * r, .46 * r, 6, .85, .8); frustum(bm, .08 * r, 0, Z + 15, .3 * r, .3 * r, 5, .8, .8)
        box(bw, .23 * r, 0, Z + 18.4, .03 * r + .2, .26 * r, 1.5); box(bw, .28 * r, 0, Z + 12.8, .03 * r + .2, .38 * r, 1.3)
        frustum(bd, -.33 * r, 0, Z + 9, .3 * r, .3 * r, 9, .7, .75, -.06 * r); box(bc, -.37 * r, 0, Z + 18.2, .2 * r, .2 * r, .5)
        mast(bd, br, .1 * r, 26, .3 * r)
        for sy in (1, -1):
            for x in (-.25, .12): cyl(bd, x * r, sy * .4 * r, Z, 1.4, 1.2, 2.2, 6); cyl(bd, x * r + 1.4, sy * .4 * r, Z + 1.6, .35, .3, 3.5, 5, rot=RY(math.pi / 2))
            box(bb_, -.52 * r, sy * .32 * r, Z + 6, .24 * r, 2.4, 2)
        ciws(bci, -.55 * r, .2 * r, Z + 9.2); ciws(bci, -.55 * r, -.2 * r, Z + 9.2)
        turret("tur_0", .84 * r, .27 * r, 3, 3, False); turret("tur_1", .46 * r, .25 * r, 3, 2.5, False); turret("tur_2", -.84 * r, .26 * r, 3, 3, False)
    else:   # 잠수정: 길쭉한 전망탑(세일) + 수평타 + 잠망경·안테나 + 십자 꼬리
        frustum(bd, .18 * r, 0, hh - .6, .5 * r, .16 * r, 8.5, .82, .9, -.04 * r)
        box(bd, .2 * r, 0, hh + 5.6, .14 * r, .95 * r, .5)
        cyl(bd, .26 * r, 0, hh + 7.6, .28, .28, 6, 5); cyl(bd, .14 * r, 0, hh + 7.6, .22, .22, 4.5, 5); cyl(bd, .06 * r, 0, hh + 7.6, .3, .2, 3, 5)
        box(bw, .38 * r, 0, hh + 7.3, .4, .12 * r, .8)
        box(bd, -1.33 * r, 0, hh * .4, 2.6, .5 * r, .5); box(bd, -1.33 * r, 0, hh * .4, 2.6, .5, .55 * r)
        cyl(bd, -1.47 * r, 0, hh * .4, .9, .5, 1.6, 6, rot=RY(math.pi / 2))
    for b_, nm, m_ in ((bm, "sup", sup), (bw, "win", win), (bb_, "boat", boat), (bc, "cap", cap), (bd, "mast", dark), (bv, "vls", vls), (bvc, "vlscell", cap), (br, "radar", radar), (bci, "ciws", sup)):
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

def fort():   # v0.5 거점(기지·전초·중계소): 콘크리트 포대 + 벙커 + 레이더 돔 + 통신 마스트 + 연장포(원점 = 바닥 가운데, 높이 약 26)
    objs = []; conc = mat("concrete", "#b7bcc0", .9); dark = mat("dark", "#3a434b", .45, .3); trim = mat("trim", "#6e767d", .8); dome = mat("dome", "#eef1f3", .5)
    bm = bmesh.new(); cyl(bm, 0, 0, 0, 17, 15.5, 9, 8); cyl(bm, 0, 0, 9, 15.5, 15.5, 1.2, 8); objs.append(new_obj("tower", bm, conc))
    bm = bmesh.new(); frustum(bm, -5, 0, 10.2, 13, 11, 6, .85, .85); box(bm, 1.4, 0, 13.6, .4, 9, 1.2)
    for k in range(8):
        a = (k + .5) / 8 * 2 * math.pi; box(bm, math.cos(a) * 15, math.sin(a) * 15, 11.2, 3.5, 2.2, 1.2, rot=RZ(a))
    objs.append(new_obj("crown", bm, trim))
    bm = bmesh.new(); cyl(bm, -7, 4, 16.2, 3.6, 3.6, 2, 10); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=3.6, matrix=T(-7, 4, 18.2) @ S(1, 1, .8)); objs.append(new_obj("dome", bm, dome))
    bm = bmesh.new(); cyl(bm, -8, -4, 16.2, .5, .3, 14, 5); box(bm, -8, -4, 26, .5, 6, .3); box(bm, -8, -4, 29, 1.2, 4.5, 1.3); objs.append(new_obj("mast", bm, dark))
    bm = bmesh.new(); cyl(bm, 5, 0, 10.2, 5, 4.2, 2.2, 8); frustum(bm, 5.5, 0, 12.2, 7, 5.5, 2.6, .75, .8, 1)
    for y in (-1.1, 1.1): cyl(bm, 8, y, 13.6, .55, .45, 10, 6, rot=RY(math.pi / 2))
    objs.append(new_obj("gun", bm, dark))
    return objs

def stretch(objs, sx=1.3, sy=.8):   # v0.5: 실제 함정처럼 길고 날씬하게(그림만, 부딪힘 크기는 게임이 정함). 원점(포탑 회전축)은 그대로 옮긴다
    for o in objs:
        o.location = (o.location.x * sx, o.location.y * sy, o.location.z)
        o.data.transform(Matrix.Diagonal((sx, sy, 1, 1)))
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
for s in ("dd", "cr", "bb", "ss"): export(s, stretch(ship(s), 1.3 if s != "ss" else 1.15, .8 if s != "ss" else .9))
for v, seed in (("A", 11), ("B", 23), ("C", 37)): export("isle" + v, isle(v, seed))
export("fort", fort())
