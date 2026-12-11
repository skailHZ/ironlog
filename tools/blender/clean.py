import bpy, sys
src = sys.argv[sys.argv.index('--') + 1]; dst = sys.argv[sys.argv.index('--') + 2]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
with bpy.data.libraries.load(src, link=False) as (df, dt):
    dt.objects = [n for n in df.objects]
sc = bpy.context.scene
cm = bpy.data.collections.new('Muscles'); cb = bpy.data.collections.new('Bones')
sc.collection.children.link(cb); sc.collection.children.link(cm)
for o in dt.objects:
    if o is None or o.type != 'MESH': continue
    (cm if o.get('kind') == 'muscle' else cb).objects.link(o)
    o.hide_render = False; o.hide_viewport = False
for _ in range(3): bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=dst, compress=True)
