import bpy, sys, json, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
args = sys.argv[sys.argv.index('--') + 1:]
dst = args[0]
O = bpy.data.objects
def V(o):
    n = len(o.data.vertices); a = np.empty(n * 3); o.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
    M = np.array(o.matrix_world); return a @ M[:3, :3].T + M[:3, 3]
def ends(o):
    p = V(o); c = p.mean(0); u, s, vt = np.linalg.svd(p - c, full_matrices=False); d = vt[0]
    t = (p - c) @ d; a, b = c + d * t.min(), c + d * t.max()
    return a, b
def cap(o, top, frac=0.12):
    p = V(o); z = p[:, 2]; lo, hi = z.min(), z.max(); h = hi - lo
    sel = p[z > hi - h * frac] if top else p[z < lo + h * frac]
    return sel.mean(0)
hum, rad, uln = O['Humerus.r'], O['Radius.r'], O['Ulna.r']
J = {}
J['shoulder'] = cap(hum, True, 0.06)
J['elbow'] = cap(hum, False, 0.05)
J['radhead'] = cap(rad, True, 0.05)
J['radwrist'] = cap(rad, False, 0.05)
J['ulnhead'] = cap(uln, False, 0.04)
J['ulntop'] = cap(uln, True, 0.05)
carp = np.vstack([V(O[n + ' bone.r']) for n in ['Lunate', 'Capitate', 'Scaphoid', 'Hamate']])
J['wrist'] = carp.mean(0)
# туловище: C7 → L3
J['neck'] = np.array(O['Vertebra C7'].matrix_world.translation) if False else V(O['Vertebra C7']).mean(0)
J['waist'] = V(O['Vertebra L3']).mean(0)
FING = ['first', 'second', 'third', 'fourth', 'fifth']
seg = {}  # имя кости -> (head, tail, parent)
seg['torso'] = (J['waist'], J['neck'], None)
seg['upperarm'] = (J['shoulder'], J['elbow'], 'torso')
seg['ulna'] = (J['elbow'], J['ulnhead'], 'upperarm')
seg['radius'] = (J['radhead'], J['ulnhead'] + (J['radwrist'] - J['ulnhead']) * 0.0, 'ulna')   # ось пронации: головка лучевой → головка локтевой
seg['hand'] = (J['wrist'], None, 'radius')
for i, f in enumerate(FING):
    mc = O[f.capitalize() + ' metacarpal bone.r']
    a, b = ends(mc)
    if np.linalg.norm(a - J['wrist']) > np.linalg.norm(b - J['wrist']): a, b = b, a
    prev = 'hand'
    if i == 0:
        seg['thumb0'] = (a, b, 'hand'); prev = 'thumb0'; start = b
    else:
        start = b
        if i == 2: seg['hand'] = (J['wrist'], b, 'radius')
    names = ['Proximal', 'Distal'] if i == 0 else ['Proximal', 'Middle', 'Distal']
    for k, nm in enumerate(names):
        ph = O[f'{nm} phalanx of {f} finger of hand.r']
        a2, b2 = ends(ph)
        if np.linalg.norm(a2 - start) > np.linalg.norm(b2 - start): a2, b2 = b2, a2
        bn = f'f{i+1}_{k+1}'; seg[bn] = (start, b2, prev); prev = bn; start = b2
# арматура
ad = bpy.data.armatures.new('Rig'); ao = bpy.data.objects.new('Rig', ad); bpy.context.scene.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
eb = {}
for n, (h, t, p) in seg.items():
    b = ad.edit_bones.new(n); b.head = Vector(h); b.tail = Vector(t)
    eb[n] = b
for n, (h, t, p) in seg.items():
    if p: eb[n].parent = eb[p]; eb[n].use_connect = False
# крен: ось X костей руки — медиально-латеральная (сгибание вокруг X)
for n in eb: eb[n].align_roll(Vector((0, -1, 0)))
bpy.ops.object.mode_set(mode='OBJECT')
# ---- веса ----
names = list(seg.keys())
H = np.array([seg[n][0] for n in names]); T = np.array([seg[n][1] for n in names])
RIGID = {'Humerus.r': 'upperarm', 'Ulna.r': 'ulna', 'Radius.r': 'radius'}
for f, i in zip(FING, range(5)):
    RIGID[f.capitalize() + ' metacarpal bone.r'] = 'thumb0' if i == 0 else 'hand'
    for k, nm in enumerate(['Proximal', 'Distal'] if i == 0 else ['Proximal', 'Middle', 'Distal']):
        RIGID[f'{nm} phalanx of {f} finger of hand.r'] = f'f{i+1}_{k+1}'
for n in ['Lunate', 'Capitate', 'Scaphoid', 'Hamate', 'Triquetrum', 'Pisiform', 'Trapezium', 'Trapezoid']: RIGID[n + ' bone.r'] = 'hand'
def segdist(P):
    d = T - H; L2 = (d * d).sum(1)
    t = np.clip(((P[:, None, :] - H[None]) * d[None]).sum(2) / L2[None], 0, 1)
    C = H[None] + t[..., None] * d[None]
    return np.linalg.norm(P[:, None, :] - C, axis=2)
stat = {}
for o in [x for x in bpy.data.objects if x.type == 'MESH']:
    for g in list(o.vertex_groups): o.vertex_groups.remove(g)
    gs = {n: o.vertex_groups.new(name=n) for n in names}
    m = o.modifiers.new('Rig', 'ARMATURE'); m.object = ao
    nv = len(o.data.vertices)
    if o.get('kind') == 'bone':
        gs[RIGID.get(o.name, 'torso')].add(range(nv), 1.0, 'REPLACE'); continue
    P = V(o); D = segdist(P)
    W = 1.0 / (D + 0.004) ** 6
    ln = o.name.lower()
    FINGERS = [n for n in names if n.startswith('f') or n == 'thumb0']
    if any(k in ln for k in ['trapezius', 'rhomboid', 'serratus', 'rectus abdominis', 'abdominal oblique', 'pectoralis minor']): allow = ['torso']
    elif any(k in ln for k in ['pectoralis major', 'latissimus', 'deltoid', 'teres', 'spinatus', 'subscapularis', 'coracobrachialis']): allow = ['torso', 'upperarm']
    elif any(k in ln for k in ['biceps', 'triceps']): allow = ['torso', 'upperarm', 'ulna', 'radius']
    elif any(k in ln for k in ['lumbrical', 'interossei', 'opponens', 'abductor pollicis brevis', 'flexor pollicis brevis', 'adductor pollicis', 'abductor digiti minimi', 'flexor digiti minimi', 'transverse metacarpal']): allow = ['hand'] + FINGERS
    else: allow = ['upperarm', 'ulna', 'radius', 'hand'] + FINGERS
    W[:, [i for i, n in enumerate(names) if n not in allow]] = 0
    idx = np.argsort(-W, axis=1)[:, :3]
    top = np.take_along_axis(W, idx, 1); top /= top.sum(1, keepdims=True)
    for vi in range(nv):
        for j in range(3):
            if top[vi, j] > 0.01: gs[names[idx[vi, j]]].add([vi], float(top[vi, j]), 'REPLACE')
    stat[o.name] = nv
ao['joints'] = json.dumps({k: list(map(float, v)) for k, v in J.items()})
bpy.ops.wm.save_as_mainfile(filepath=dst, compress=True)
json.dump({'bones': {n: [list(map(lambda x: round(float(x), 3), seg[n][0])), list(map(lambda x: round(float(x), 3), seg[n][1]))] for n in ['torso', 'upperarm', 'ulna', 'radius', 'hand', 'f3_1']}, 'nb': len(names)}, open(dst.replace('.blend', '.json'), 'w'))
