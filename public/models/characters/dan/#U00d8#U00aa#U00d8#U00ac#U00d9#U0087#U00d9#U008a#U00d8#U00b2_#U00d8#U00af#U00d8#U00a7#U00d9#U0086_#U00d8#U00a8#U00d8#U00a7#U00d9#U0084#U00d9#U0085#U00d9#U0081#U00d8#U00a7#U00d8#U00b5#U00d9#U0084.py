# Blender 3.6+ / 4.x
# Imports Dan OBJ, creates a basic humanoid armature (major joints), binds with automatic weights, exports GLB.
import bpy, os
from mathutils import Vector

ROOT = os.path.dirname(os.path.abspath(__file__))
OBJ = os.path.join(ROOT, 'Model.obj')
OUT = os.path.join(ROOT, 'Dan_Rigged.glb')

# Clean scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

# Import original OBJ and preserve its material/texture files
if hasattr(bpy.ops.wm, 'obj_import'):
    bpy.ops.wm.obj_import(filepath=OBJ)
else:
    bpy.ops.import_scene.obj(filepath=OBJ, use_image_search=True)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if not meshes:
    raise RuntimeError('لم يتم العثور على مجسم OBJ')
# Join mesh parts into one skinned mesh while retaining material slots
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
mesh = bpy.context.view_layer.objects.active
mesh.name = 'Dan_Body'

# Model source coordinates: X width, Y height, Z depth; measured bounds approx X +/-35.6, Y 0..154.6
# Skeleton landmarks are approximate and intended as a starting rig; refine in Blender if joints do not align perfectly.
arm_data = bpy.data.armatures.new('Dan_Armature')
arm = bpy.data.objects.new('Dan_Armature', arm_data)
bpy.context.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
mesh.select_set(False)
bpy.ops.object.mode_set(mode='EDIT')
B = {}
def bone(name, head, tail, parent=None, connected=False):
    b = arm_data.edit_bones.new(name)
    b.head = Vector(head); b.tail = Vector(tail)
    if parent: b.parent = B[parent]
    b.use_connect = connected
    B[name] = b

# Torso / head
bone('Hips', (0,68,0), (0,82,0))
bone('Spine', (0,82,0), (0,101,0), 'Hips', True)
bone('Chest', (0,101,0), (0,119,0), 'Spine', True)
bone('Neck', (0,119,0), (0,132,0), 'Chest', True)
bone('Head', (0,132,0), (0,150,0), 'Neck', True)

# Arms, left/right. Left/right refer to model X sides.
for s, side in [(-1,'L'), (1,'R')]:
    bone('Shoulder.'+side, (0,116,0), (s*17,115,0), 'Chest')
    bone('UpperArm.'+side, (s*17,115,0), (s*27,98,0), 'Shoulder.'+side, True)
    bone('Forearm.'+side, (s*27,98,0), (s*32,81,0), 'UpperArm.'+side, True)
    bone('Hand.'+side, (s*32,81,0), (s*34,73,3), 'Forearm.'+side, True)

# Legs
for s, side in [(-1,'L'), (1,'R')]:
    bone('Thigh.'+side, (s*9,70,0), (s*10,39,0), 'Hips')
    bone('Shin.'+side, (s*10,39,0), (s*10,9,0), 'Thigh.'+side, True)
    bone('Foot.'+side, (s*10,9,0), (s*10,5,17), 'Shin.'+side, True)

bpy.ops.object.mode_set(mode='OBJECT')
# Bind using Blender automatic weights
bpy.ops.object.select_all(action='DESELECT')
mesh.select_set(True); arm.select_set(True)
bpy.context.view_layer.objects.active = arm
try:
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
except Exception as e:
    raise RuntimeError('فشل الربط التلقائي بالأوزان. افتح الملف في Blender وافحص الشبكة: '+str(e))

# Keep armature visible in viewport and export GLB with mesh, materials and skin
arm.show_in_front = True
bpy.ops.object.select_all(action='DESELECT')
mesh.select_set(True); arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_skins=True, export_animations=False)
print('تم إنشاء:', OUT)
