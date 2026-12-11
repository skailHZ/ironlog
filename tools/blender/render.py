import bpy, sys, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
outp = argv[0]; view = argv[1] if len(argv) > 1 else 'front'
frame = int(argv[2]) if len(argv) > 2 else 1
focus = argv[3] if len(argv) > 3 else ''
sc0 = bpy.context.scene; sc0.frame_set(frame)
sc = bpy.context.scene
objs = [o for o in sc.objects if o.type == 'MESH' and o.visible_get() and (not focus or any(k in o.name for k in focus.split('|')))]
for o in sc0.objects:
    if o.type == 'MESH' and focus: o.hide_render = o not in objs
dg = bpy.context.evaluated_depsgraph_get()
pts = [o.matrix_world @ v.co for o in objs for v in list(o.evaluated_get(dg).to_mesh().vertices)[::50]]
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
ctr = (mn + mx) / 2; size = max(mx - mn)
cam = bpy.data.objects.get('PreviewCam')
if not cam:
    cam = bpy.data.objects.new('PreviewCam', bpy.data.cameras.new('PreviewCam')); sc.collection.objects.link(cam)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = size * 1.1
d = {'front': Vector((0, -1, 0)), 'side': Vector((-1, 0, 0)), 'back': Vector((0, 1, 0)), 'q': Vector((-0.7, -0.7, 0.15)), 'ql': Vector((-1, -0.5, 0.6)), 'top': Vector((-0.2, -0.3, 1))}[view]
cam.location = ctr + d.normalized() * size * 3
cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.clip_end = size * 10
sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.show_object_outline = False; sc.render.use_freestyle = False
sc.render.resolution_x = 900; sc.render.resolution_y = 1200; sc.render.film_transparent = False
for vl in sc.view_layers: vl.use_solid = True
sc.render.filepath = outp
bpy.ops.render.render(write_still=True)
