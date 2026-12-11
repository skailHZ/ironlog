# Экспорт в public/anatomy/arm.glb: кости скелета склеиваются в один объект, мышцы остаются отдельными (для подсветки)
import bpy, sys, json, os
dst = sys.argv[sys.argv.index('--') + 1]
sc = bpy.context.scene
for o in list(sc.objects):
    if o.type in ('CAMERA', 'LIGHT'): bpy.data.objects.remove(o)
bones = [o for o in sc.objects if o.type == 'MESH' and o.get('kind') == 'bone']
with bpy.context.temp_override(active_object=bones[0], selected_editable_objects=bones, selected_objects=bones):
    bpy.ops.object.join()
bones[0].name = 'Skeleton'
for o in sc.objects:
    if o.type == 'MESH':
        for k in list(o.keys()): del o[k]
ao = bpy.data.objects['Rig']
for k in list(ao.keys()): del ao[k]
ao.data.pose_position = 'POSE'
os.makedirs(os.path.dirname(dst), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=False, export_cameras=False, export_lights=False,
    export_texcoords=False, export_normals=True, export_skins=True, export_animations=True, export_animation_mode='ACTIONS',
    export_morph=False, export_extras=False, export_yup=True, export_apply=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=13, export_draco_normal_quantization=8)
json.dump({'size': os.path.getsize(dst), 'meshes': len([o for o in sc.objects if o.type == 'MESH'])}, open(dst + '.json', 'w'))
