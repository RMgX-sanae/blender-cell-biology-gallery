"""Run inside Blender with the original Foundry_A6.blend open. Outputs a gallery motion take."""
import bpy
import json
import math
import sys
from pathlib import Path
from mathutils import Matrix, Vector

out = Path(sys.argv[sys.argv.index('--') + 1])
scene = bpy.data.scenes['01 | FOUNDRY A6 - assembly']
bpy.context.window.scene = scene
rig = scene.objects['A6 | Joint controls']
bones = {b.name.split(' ·')[0]: b for b in rig.pose.bones}
shoulder, elbow, wrist = [bones[k].head.copy() for k in ('A2', 'A3', 'A5')]
pads = sorted((o for o in scene.objects if 'hardened serrated contact insert' in o.name), key=lambda o: o.name)
assert len(pads) == 2

def vertices(obj):
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    return [evaluated.matrix_world @ v.co for v in evaluated.data.vertices]

def center(points):
    return (Vector(map(min, zip(*points))) + Vector(map(max, zip(*points)))) / 2

rest = [center(vertices(p)) for p in pads]
tool = (rest[0] + rest[1]) / 2
tool_axis = (bones['A6'].tail - bones['A6'].head).normalized()
vertical_pitch = math.atan2(tool_axis.x, -tool_axis.z)
offset = Matrix.Rotation(vertical_pitch, 3, 'Y') @ (tool - wrist)
upper, fore = elbow - shoulder, wrist - elbow
first, second = math.atan2(upper.z, upper.x), math.atan2(fore.z, fore.x)
N = 104
fps = 24
closed, opened = .27, .98

def ease(t):
    return t*t*(3-2*t)

def mix(a, b, t):
    return tuple(x + (y-x)*t for x,y in zip(a,b))

def pose(x, height, yaw, roll, jaw):
    x -= shoulder.x + offset.x
    z = height - shoulder.z - offset.z
    bend = -math.acos((x*x+z*z-upper.length_squared-fore.length_squared)/(2*upper.length*fore.length))
    arm = math.atan2(z,x) - math.atan2(fore.length*math.sin(bend),upper.length+fore.length*math.cos(bend))
    q2, q3 = first-arm, second-first-bend
    angles = (math.radians(yaw), q2, q3, 0, vertical_pitch-q2-q3, math.radians(roll))
    for i, angle in enumerate(angles, 1):
        b = bones['A'+str(i)]
        b.rotation_euler.y = angle
    rig['Jaw opening'] = jaw
    return [math.degrees(a) for a in angles]

# At both docks the jaws stay vertical. Rail motion takes place only in the folded pose.
home = (2.04, 1.54)
docks = {'case': (2.10, .87, 1.54, 90), 'stand': (2.39, 1.27, 1.59, -90)}
turn_frames, closed_turn, open_turn = 76, 224, 308
scene.render.fps = fps
scene.frame_start, scene.frame_end = 1, 1+open_turn+turn_frames
joint_min, joint_max = [999]*6, [-999]*6
def key_pose(tick, values):
    angles=pose(*values)
    for idx,val in enumerate(angles):
        joint_min[idx]=min(joint_min[idx],val);joint_max[idx]=max(joint_max[idx],val)
        bone=bones['A'+str(idx+1)]
        bone.keyframe_insert(data_path='rotation_euler',frame=1+tick,group=bone.name)
    rig.keyframe_insert(data_path='["Jaw opening"]',frame=1+tick)

# Pick takes at the rear and the front. Both meet the turn take at the same folded pose.
for i,(name,(reach,bottom,top,heading)) in enumerate(docks.items()):
    start=i*(N+8)
    near=82 if heading>0 else -82
    folded=(*home,near,near-heading)
    keys=[(0,(*folded,opened)), (19,(reach,top,heading,0,opened)),
          (45,(reach,bottom,heading,0,opened)), (59,(reach,bottom,heading,0,closed)),
          (85,(reach,top,heading,0,closed)), (N,(*folded,closed))]
    for (f,a),(g,b) in zip(keys,keys[1:]):
        for tick in range(f,g+1):key_pose(start+tick,mix(a,b,ease((tick-f)/(g-f))))
for start,jaw in [(closed_turn,closed),(open_turn,opened)]:
    for tick in range(turn_frames+1):
        t=tick/turn_frames
        key_pose(start+tick,(*home,82-164*t,-8+16*t,jaw))

# Build an attachment reference from the actual opposed steel inserts at full contact.
scene.frame_set(1+59)
bpy.context.view_layer.update()
points = [vertices(p) for p in pads]
c = [center(p) for p in points]
axis = (c[1]-c[0]).normalized()
left, right = max(v.dot(axis) for v in points[0]), min(v.dot(axis) for v in points[1])
tcp = (c[0]+c[1])/2
tcp += axis*((left+right)/2-tcp.dot(axis))
radius=(right-left)/2
assert abs(tcp.y-2.10)<.009 and abs(tcp.z-.87)<.009 and .06<radius<.23,(tcp,radius)
def marker(name,bone,point):
    obj=bpy.data.objects.new(name,None);scene.collection.objects.link(obj)
    obj.parent=rig;obj.parent_type='BONE';obj.parent_bone=bone.name
    bpy.context.view_layer.update();obj.matrix_world=Matrix.Translation(point)
    return obj
marker('HallSocket',bones['A6'],tcp)
for i,key in enumerate(('Jaw L','Jaw R')):
    marker('HallPad'+key[-1],bones[key],tcp+axis*radius*(-1 if i==0 else 1))
bpy.context.view_layer.update()
rail_floor=min(v.z for o in scene.objects if o.type=='MESH' and o.parent==rig and not o.parent_bone and not o.modifiers for v in (o.matrix_world@Vector(p) for p in o.bound_box))
metadata={'fps':fps,'frames':N,'grip':59,'closedStart':45,'standStart':N+8,
          'case':[2.10,.87],'stand':[2.39,1.27],'turnFrames':turn_frames,'closedTurn':closed_turn,'openTurn':open_turn,
          'pinRadius':round(radius,5),'floor':round(rail_floor,5),
          'jointsDeg':[[round(a,3),round(b,3)] for a,b in zip(joint_min,joint_max)]}
# A coaxial power transfer bridges the fixed and rotating halves. Each short lead
# belongs entirely to its half; the source's single bridging lead cannot make this half turn.
scene.frame_set(1+open_turn+turn_frames//2)
bpy.context.view_layer.update()
old_feed=scene.objects['Base | flexible motor supply']
old_feed.hide_set(True)
old_feed.hide_render=True
static_mat=bpy.data.materials['06 | Manganese phosphate · dark steel']
rotor_mat=bpy.data.materials['07 | Satin turned steel']
jacket=bpy.data.materials['10 | Graphite conduit jacket']
def mount(obj,rotating):
    world=obj.matrix_world.copy();obj.parent=rig
    if rotating:obj.parent_type='BONE';obj.parent_bone=bones['A1'].name
    bpy.context.view_layer.update();obj.matrix_world=world
def ring(label,z0,z1,mat,rotating):
    n=88;verts=[];faces=[]
    for rad,h in [(.790,z0),(.858,z0),(.858,z1),(.790,z1)]:
        for j in range(n):
            a=2*math.pi*j/n;verts.append((rad*math.cos(a),rad*math.sin(a),h))
    for i in range(4):
        for j in range(n):faces.append((i*n+j,i*n+(j+1)%n,((i+1)%4)*n+(j+1)%n,((i+1)%4)*n+j))
    mesh=bpy.data.meshes.new(label);mesh.from_pydata(verts,[],faces);mesh.materials.append(mat)
    obj=bpy.data.objects.new(label,mesh);scene.collection.objects.link(obj);mount(obj,rotating)
def lead(label,coords,rotating):
    curve=bpy.data.curves.new(label,'CURVE');curve.dimensions='3D';curve.resolution_u=10
    curve.bevel_depth=.038;curve.bevel_resolution=3;curve.use_fill_caps=True
    spl=curve.splines.new('BEZIER');spl.bezier_points.add(len(coords)-1)
    for point,co in zip(spl.bezier_points,coords):
        point.co=co;point.handle_left_type=point.handle_right_type='AUTO'
    curve.materials.append(jacket);obj=bpy.data.objects.new(label,curve);scene.collection.objects.link(obj);mount(obj,rotating)
ring('Gallery collector housing',.550,.606,static_mat,False)
ring('Gallery collector rotor',.614,.659,rotor_mat,True)
lead('Fixed feed to collector',[(-.49,.617,.316),(-.62,.67,.29),(-.72,.68,.36),(-.74,.63,.49),(-.62,.56,.578)],False)
lead('Rotating feed to shoulder',[(-.30,.737,1.341),(-.49,.80,1.19),(-.59,.83,.96),(-.59,.78,.75),(-.49,.683,.636)],True)
# Give the web derivative flat PBR paints; keep the original alloys and functional cable colours.
paint={'01':(.014,.063,.57),'02':(.008,.033,.30),'03':(.035,.16,.83)}
for mat in bpy.data.materials:
    if not mat.use_nodes: continue
    bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if not bs: continue
    code=mat.name[:2]
    color=paint.get(code,tuple(bs.inputs['Base Color'].default_value[:3]))
    metal=bs.inputs['Metallic'].default_value
    rough=bs.inputs['Roughness'].default_value
    for n in list(mat.node_tree.nodes):
        if n.type not in {'BSDF_PRINCIPLED','OUTPUT_MATERIAL'}:mat.node_tree.nodes.remove(n)
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Roughness'].default_value=.32 if code in paint else max(.24,min(.75,rough))
    bs.inputs['Metallic'].default_value=.27 if code in paint else metal
    if code in paint: mat.name='A6 blue enamel '+code
scene.frame_set(1)
bpy.ops.object.select_all(action='DESELECT')
for o in scene.objects:
    if o==old_feed or o.type in {'CAMERA','LIGHT'} or any('STUDIO' in col.name for col in o.users_collection):continue
    o.hide_set(False)
    o.select_set(True)
bpy.context.view_layer.objects.active=rig
out.mkdir(parents=True,exist_ok=True)
(out/'arm.json').write_text(json.dumps(metadata,indent=2))
print('HALL calibration',metadata,flush=True)
bpy.ops.export_scene.gltf(filepath=str(out/'arm-raw.glb'),export_format='GLB',use_selection=True,use_active_scene=True,
    export_animations=True,export_animation_mode='SCENE',export_anim_scene_split_object=False,
    export_frame_range=True,export_force_sampling=True,export_extras=True,export_apply=True,
    export_cameras=False,export_lights=False,export_texcoords=False,export_tangents=False)
