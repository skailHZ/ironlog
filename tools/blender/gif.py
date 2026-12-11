import bpy, sys, math, os
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]; outdir = argv[0]; anim = argv[1]
sc = bpy.context.scene; ao = bpy.data.objects['Rig']
active = ao[f'anim_{anim}'].split('|')
base = bpy.data.materials['IL_Muscle']
hot = bpy.data.materials.new('IL_Hot'); hot.diffuse_color = (1, 0.2, 0.1, 1)
dim = bpy.data.materials.new('IL_Dim'); dim.diffuse_color = (0.42, 0.2, 0.18, 1)
act_objs = [bpy.data.objects[n] for n in active if n in bpy.data.objects]
for o in sc.objects:
    if o.type == 'MESH' and o.get('kind') == 'muscle':
        o.data.materials[0] = hot if o in act_objs else dim
# камера по предплечью и кисти
sc.frame_set(1); dg = bpy.context.evaluated_depsgraph_get()
pts = []
for o in sc.objects:
    if o.type == 'MESH' and any(k in o.name for k in ['Radius', 'Ulna', 'Humerus', 'metacarpal']):
        me = o.evaluated_get(dg).to_mesh(); pts += [o.matrix_world @ v.co for v in list(me.vertices)[::40]]
mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
ctr = (mn + mx) / 2; size = max(mx - mn)
cam = bpy.data.objects.new('C', bpy.data.cameras.new('C')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = size * 1.25
d = Vector((-1, -0.35, 0.45)).normalized(); cam.location = ctr + d * size * 4
cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.clip_end = 50
sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True
for vl in sc.view_layers: vl.use_solid = True
sc.render.resolution_x = 560; sc.render.resolution_y = 480
hb = ao.pose.bones['hand']
for f in range(1, 41, 2):
    sc.frame_set(f)
    # активность = насколько кисть поднята к лучу (0..1)
    ang = math.degrees(hb.rotation_quaternion.angle) * (1 if hb.rotation_quaternion.axis.dot(ao.data.bones['hand'].matrix_local.to_3x3().inverted() @ Vector((0, 1, 0))) > 0 else -1)
    a = max(0.0, min(1.0, (ang + 22) / 44))
    hot.diffuse_color = (0.45 + 0.55 * a, 0.18 + 0.12 * a, 0.12, 1)
    sc.render.filepath = os.path.join(outdir, f'{anim}_{f:03d}.png'); bpy.ops.render.render(write_still=True)
