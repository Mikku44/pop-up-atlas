"""Pop-up Atlas — cardkit: build printed paper cards and pivot empties in Blender (bpy as a module) and export glTF.

Everything is authored in THREE.JS space (y up, the model faces +z) and converted once: Blender = C * three * C^-1
with C: (x, y, z) -> (x, -z, y). The glTF exporter (+Y up) converts back, so the nodes three.js sees have exactly the
transforms written here: a pivot with identity rotation stays identity (code can drive rotation.x about the hip axis).

A card: a closed outline (shape units, y up) extruded to `thickness` about its own z = 0 plane, front face +z.
UV0: the front print from the atlas, the back either its own print (mirrored outline) or the front's (a die-cut printed
both sides shows the same print mirrored), the cut sides a flat swatch of the card's core colour. Each card object
carries extras `card` = JSON {outline, thickness} so three.js can run the kit's cardClips() on it.
"""
import json, math
import bpy, bmesh
from mathutils import Matrix, Vector

C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
Ci = C.inverted()


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for a in list(bpy.data.actions): bpy.data.actions.remove(a)


def M3(pos=(0, 0, 0), ry=0.0, rx=0.0, rz=0.0):
    """A three.js-space local matrix: T(pos) * Ry * Rx * Rz (enough for cards and hinges)."""
    return Matrix.Translation(Vector(pos)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')


def to_b(m3):
    return C @ m3 @ Ci


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def empty(name, parent=None, m3=None):
    o = link(bpy.data.objects.new(name, None))
    o.empty_display_size = 0.2
    if parent is not None: o.parent = parent
    o.matrix_parent_inverse = Matrix.Identity(4)
    o.matrix_basis = to_b(m3 if m3 is not None else Matrix.Identity(4))
    return o


def area(pts):
    return 0.5 * sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))


def material(name, image_path, glow_path=None, glow_color=(1.0, 0.77, 0.42)):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    img = bpy.data.images.load(image_path, check_existing=True)
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.interpolation = 'Linear'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 1.0
    bsdf.inputs['Metallic'].default_value = 0.0
    for k in ('Specular IOR Level', 'Specular'):
        if k in bsdf.inputs: bsdf.inputs[k].default_value = 0.0
    if glow_path:
        g = bpy.data.images.load(glow_path, check_existing=True)
        gt = nt.nodes.new('ShaderNodeTexImage'); gt.image = g
        nt.links.new(gt.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.0
    return m


def card(name, outline, thickness, atlas, front, back=None, side=None, parent=None, m3=None, mat=None, extras=None):
    """Make one card object. front/back: atlas keys (back None = the front print mirrored through the card)."""
    pts = list(outline)
    if area(pts) < 0: pts = pts[::-1]
    h = thickness / 2
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    F = [bm.verts.new((C @ Vector((x, y, h))).to_3d()) for x, y in pts]
    B = [bm.verts.new((C @ Vector((x, y, -h))).to_3d()) for x, y in pts]
    ff = bm.faces.new(F)
    fb = bm.faces.new(B[::-1])
    sides = []
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        sides.append(bm.faces.new((F[i], B[i], B[j], F[j])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    uv = bm.loops.layers.uv.new('UVMap')
    inv = {v: k for k, v in enumerate(F)}; invb = {v: k for k, v in enumerate(B)}
    for l in ff.loops:
        x, y = pts[inv[l.vert]]; l[uv].uv = atlas.uv(front, x, y)
    for l in fb.loops:
        x, y = pts[invb[l.vert]]
        l[uv].uv = atlas.uv(back, -x, y) if back else atlas.uv(front, x, y)
    sw = atlas.swatches[side]
    for f in sides:
        for l in f.loops: l[uv].uv = sw
    bm.to_mesh(me); bm.free()
    if mat: me.materials.append(mat)
    o = link(bpy.data.objects.new(name, me))
    if parent is not None: o.parent = parent
    o.matrix_parent_inverse = Matrix.Identity(4)
    o.matrix_basis = to_b(m3 if m3 is not None else Matrix.Identity(4))
    info = {'outline': [[round(x, 5), round(y, 5)] for x, y in pts], 'thickness': thickness}
    if extras: info.update(extras)
    o['card'] = json.dumps(info)
    return o


def export(path, animations=False):
    kw = dict(filepath=path, export_format='GLB', export_extras=True, export_yup=True, export_apply=False,
              export_animations=animations, export_animation_mode='ACTIONS', export_merge_animation='ACTION', export_image_format='JPEG', export_jpeg_quality=90,
              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT')
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as e:
        print('export option fallback:', e)
        kw.pop('export_jpeg_quality', None)
        bpy.ops.export_scene.gltf(**kw)


def tris_in_scene():
    t = 0
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            for p in o.data.polygons: t += len(p.vertices) - 2
    return t
