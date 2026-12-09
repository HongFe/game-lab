# v2.1 GLB 3D 통합: Higgsfield multi_image_to_3d 배 11척(assets/ships/glb/ship_*.glb, 3만 면·4K 텍스처, 척당 5MB)
#   → 게임에 넣을 크기로 줄여 models/hf_<이름>.glb 로 쓴다(build.mjs 가 models/*.glb 를 HTML 안에 넣음 = 오프라인·한 파일 규칙 유지)
#   - 면 수 약 4000 으로 줄임(Decimate), 텍스처 512px JPEG
#   - 긴 축 = X, 뱃머리 = +X(양 끝 15% 구간 폭이 좁은 쪽), 길이 1 로 정규화, 가운데 원점, 바닥이 물 아래 살짝(-0.04)
# 실행: /Applications/Blender.app/Contents/MacOS/Blender -b --python models/make_hfships.py
import bpy, os, glob, math
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "assets", "ships", "glb")
FACES, TEX = 4000, 512
# 끝 폭 판정 뒤에 원본 그림(art/web/v2_*.webp)과 눈으로 대조해 뒤집을 배 (Codex 검수 v2.1: 명시 표). 거북선 = 용머리·깃발이 반대쪽
FLIP = {"turtle"}

for f in sorted(glob.glob(os.path.join(SRC, "ship_*.glb"))):
    name = os.path.basename(f)[5:-4]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    ms = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    for o in list(bpy.context.scene.objects):
        if o is not ob: bpy.data.objects.remove(o, do_unlink=True)
    ob.parent = None
    ob.data.transform(ob.matrix_world); ob.matrix_world = Matrix.Identity(4)
    vs = ob.data.vertices
    # 긴 축이 Y면 Z축으로 90° 돌려 X로
    xs = [v.co.x for v in vs]; ys = [v.co.y for v in vs]
    if max(ys) - min(ys) > (max(xs) - min(xs)) * 1.05: ob.data.transform(Matrix.Rotation(math.pi / 2, 4, "Z"))
    xs = [v.co.x for v in vs]; ys = [v.co.y for v in vs]; zs = [v.co.z for v in vs]
    cx, cy, L = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, max(xs) - min(xs)
    ob.data.transform(Matrix.Translation(Vector((-cx, -cy, -min(zs)))))
    # 뱃머리 = 끝 15% 구간의 폭(y 범위)이 좁은 쪽 → +X
    def width(sel):
        w = [v.co.y for v in vs if sel(v.co.x)]
        return (max(w) - min(w)) if w else 0
    if width(lambda x: x < -L * .35) < width(lambda x: x > L * .35): ob.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
    if name in FLIP: ob.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
    ob.data.transform(Matrix.Scale(1 / L, 4))
    ob.data.transform(Matrix.Translation(Vector((0, 0, -.04))))
    n = len(ob.data.polygons)
    if n > FACES:
        md = ob.modifiers.new("dec", "DECIMATE"); md.ratio = FACES / n
        bpy.ops.object.modifier_apply(modifier=md.name)
    for img in bpy.data.images:
        if img.size[0] > TEX: img.scale(TEX, TEX)
    ob.name = ob.data.name = "hf_" + name
    out = os.path.join(HERE, "hf_" + name + ".glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=False, export_image_format="JPEG", export_jpeg_quality=78,
                              export_apply=True, export_animations=False, export_cameras=False, export_lights=False)
    print("HF", name, n, "->", len(ob.data.polygons), "faces", os.path.getsize(out) // 1024, "KB")
