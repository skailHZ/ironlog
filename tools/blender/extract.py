import bpy, json, sys, re
out = {}
colls = bpy.data.collections
SK = set(colls['1: Skeletal system'].all_objects)
MU = set(colls['4: Muscular system'].all_objects)
RUL = set(colls['Right upper limb'].all_objects)
TRUNK_M = ['pectoralis major', 'pectoralis minor', 'latissimus dorsi', 'trapezius', 'serratus anterior', 'rhomboid', 'rectus abdominis', 'external abdominal oblique', 'teres major', 'infraspinatus', 'supraspinatus', 'subscapularis']
THORAX_B = ['rib', 'sternum', 'manubrium', 'xiphoid', 'thoracic vertebra', 'clavicle', 'scapula', 'costal cartilage', 'lumbar vertebra', 'cervical vertebra', 'body of sternum', 'atlas', 'axis', 'sacrum', 'hip bone', 'vertebra c', 'vertebra t', 'vertebra l', 'intervertebral disc']
def ok_side(n):
    sfx = n.rsplit('.', 1)[-1] if '.' in n else ''
    return sfx in ('r', '') or (sfx == 'l' and False)
keep = []
for o in bpy.data.objects:
    if o.type != 'MESH' or len(o.data.polygons) == 0: continue
    n = o.name; ln = n.lower()
    sfx = n.rsplit('.', 1)[-1] if '.' in n else ''
    if o in SK:
        if (o in RUL and sfx == 'r') or (any(k in ln for k in THORAX_B) and sfx in ('r', 'l', '')):
            keep.append((o, 'bone'))
    elif o in MU and sfx == 'r' and not any(k in ln for k in ['fascia', 'bursa', 'sheath', 'septum', 'aponeurosis', 'ligament', 'retinaculum']):
        if o in RUL or any(k in ln for k in TRUNK_M):
            keep.append((o, 'muscle'))
kset = {o for o, _ in keep}
# мировые матрицы до удаления родителей
mw = {o: o.matrix_world.copy() for o in kset}
rm = [o for o in bpy.data.objects if o not in kset]
bpy.data.batch_remove(rm)
for o in kset:
    o.parent = None
    o.matrix_world = mw[o]
for c in list(bpy.data.collections): bpy.data.collections.remove(c)
scol = bpy.context.scene.collection
for o, kind in keep:
    for c in list(o.users_collection): c.objects.unlink(o)
    scol.objects.link(o)
    o['kind'] = kind
for _ in range(3): bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
mus = [o for o, k in keep if k == 'muscle']; bon = [o for o, k in keep if k == 'bone']
tri = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
out['muscles'] = len(mus); out['bones'] = len(bon)
out['tris_before'] = [sum(map(tri, mus)), sum(map(tri, bon))]
out['muscle_names'] = sorted(o.name for o in mus)
out['bone_names'] = sorted(o.name for o in bon)
# ---- упрощение сетки ----
BUDGET = {'muscle': 130000, 'bone': 60000}
dg = bpy.context.evaluated_depsgraph_get()
for kind, objs in (('muscle', mus), ('bone', bon)):
    total = sum(map(tri, objs)); r = min(1.0, BUDGET[kind] / total)
    for o in objs:
        t = tri(o)
        rr = min(1.0, max(r, 300 / max(t, 1)))  # мелкие объекты не убиваем
        if rr >= 0.98: continue
        m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = rr; m.use_collapse_triangulate = True
    dg.update()
    for o in objs:
        if o.modifiers:
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); old = o.data
            o.modifiers.clear(); o.data = me; me.name = o.name
            if old.users == 0: bpy.data.meshes.remove(old)
# ---- материалы ----
def mat(name, col, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = m.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
        outn = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
        m.node_tree.links.new(b.outputs[0], outn.inputs['Surface'])
    b.inputs['Base Color'].default_value = col; b.inputs['Roughness'].default_value = rough
    m.diffuse_color = col
    return m
MB = mat('IL_Bone', (0.86, 0.82, 0.72, 1), 0.6); MM = mat('IL_Muscle', (0.55, 0.12, 0.10, 1), 0.45)
for o in mus + bon:
    o.data.materials.clear(); o.data.materials.append(MM if o['kind'] == 'muscle' else MB)
    for p in o.data.polygons: p.use_smooth = True
for _ in range(3): bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
out['tris_after'] = [sum(map(tri, mus)), sum(map(tri, bon))]
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1].replace('.json', '.blend'), compress=True)
out.pop('muscle_names'); out.pop('bone_names')
json.dump(out, open(sys.argv[-1], 'w', encoding='utf8'), ensure_ascii=False, indent=0)
