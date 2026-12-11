import bpy, sys, math
from mathutils import Vector, Quaternion
dst = sys.argv[sys.argv.index('--') + 1]
ao = bpy.data.objects['Rig']; sc = bpy.context.scene
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
def q(bn, axis, deg):
    b = ao.data.bones[bn]; R = b.matrix_local.to_3x3()
    return Quaternion(R.inverted() @ axis, math.radians(deg))
def key(bn, quat, f):
    pb = ao.pose.bones[bn]; pb.rotation_mode = 'QUATERNION'; pb.rotation_quaternion = quat
    pb.keyframe_insert('rotation_quaternion', frame=f)
rad_axis = (ao.data.bones['radius'].tail_local - ao.data.bones['radius'].head_local).normalized()
act = bpy.data.actions.new('otv'); ao.animation_data_create(); ao.animation_data.action = act
FR = [(1, -22), (14, 22), (22, 22), (40, -22)]   # кадр, отклонение кисти (+ лучевое)
for f, dev in FR:
    key('upperarm', q('upperarm', X, -25) @ q('upperarm', Y, 0), f)            # плечо вперёд — предплечье лежит на скамье перед корпусом
    key('ulna', q('ulna', X, -85), f)                    # локоть ~90°
    key('radius', Quaternion(ao.data.bones['radius'].matrix_local.to_3x3().inverted() @ rad_axis, math.radians(-90)), f)  # нейтральный хват, большой палец вверх
    key('hand', q('hand', Y, dev), f)
    for i in range(2, 6):                                # кулак: ремень на основных фалангах
        key(f'f{i}_1', q(f'f{i}_1', X, -35), f); key(f'f{i}_2', q(f'f{i}_2', X, -95), f); key(f'f{i}_3', q(f'f{i}_3', X, -60), f)
    key('f1_1', q('f1_1', X, -25), f); key('f1_2', q('f1_2', X, -30), f)
for fc in act.fcurves if hasattr(act, 'fcurves') else []:
    for kp in fc.keyframe_points: kp.interpolation = 'BEZIER'
sc.frame_start, sc.frame_end = 1, 40; sc.render.fps = 24
# активные мышцы — для подсветки в приложении
ao['anim_otv'] = 'Brachioradialis muscle.r|Extensor carpi radialis longus.r|Extensor carpi radialis brevis.r|Abductor pollicis longus.r|Flexor carpi radialis.r|Extensor pollicis brevis.r'
bpy.ops.wm.save_as_mainfile(filepath=dst, compress=True)
