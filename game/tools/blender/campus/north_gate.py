"""Blender background entry: -- details | assemble | verify. Coordinates below are metres, Y up."""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'local/test-output/gate-blender'
ART = ROOT / 'art/campus/blender/Shunde-North-Gate-Checkpoint.blend'
if '--candidate' in sys.argv:
    ART = OUT / ART.name
RELIEF = ROOT / 'src/world/buildings/north-gate-detail.json'
PI = math.pi
PALETTE = {
    'Brick': 0xa23b30, 'Recess': 0x762820, 'Clay edge': 0xc25339,
    'Limestone': 0xeee9da, 'Lime shade': 0xbcb9ae, 'Granite': 0x96948f,
    'Mullion': 0x62504a, 'Glass': 0x67817f, 'Reflection': 0x91a39b,
    'Inlay': 0xeeb26b, 'Bronze': 0x54342a, 'Porcelain': 0xfff6e6,
}


def report(**data):
    print('GATE_RESULT '+json.dumps({'blender':bpy.app.version_string, **data}), flush=True)


def coord(x, y, z):
    return x, -z, y


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    v = PALETTE[name]
    mat.diffuse_color = tuple(((v >> shift & 255)/255)**2.2 for shift in (16,8,0)) + (1,)
    mat.roughness = .25 if name in ('Glass','Reflection','Inlay') else .78
    if not mat.use_nodes:
        mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Roughness'].default_value=mat.roughness
    if name in ('Inlay','Bronze'):
        shader.inputs['Metallic'].default_value=.48
    return mat


def pier_master():
    group = bpy.data.collections.new('Pier | carved stone, brick and fanlight')
    bpy.context.scene.collection.children.link(group)

    def put(label, data, shade):
        obj = bpy.data.objects.new(label, data)
        data.materials.append(material(shade))
        group.objects.link(obj)
        return obj

    def profile(label, shade, loop, z, depth):
        mesh = bpy.data.meshes.new(label)
        verts = [coord(x,y,d) for d in (z-depth,z) for x,y in loop]
        n = len(loop)
        faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
        faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        return put(label,mesh,shade)

    def panel(label, shade, x, y, z, w, h, d):
        profile(label,shade,[(x-w/2,y-h/2),(x+w/2,y-h/2),(x+w/2,y+h/2),(x-w/2,y+h/2)],z,d)

    def fillet(label, shade, points, z, radius, bezier=False):
        data = bpy.data.curves.new(label,'CURVE')
        data.dimensions='3D'; data.resolution_u=4; data.bevel_depth=radius; data.bevel_resolution=0
        data.use_fill_caps=True
        spline=data.splines.new('BEZIER' if bezier else 'POLY')
        handles=spline.bezier_points if bezier else spline.points
        handles.add(len(points)-1)
        for i,(pt,(x,y)) in enumerate(zip(handles,points)):
            if bezier:
                pt.co=coord(x,y,z);pt.handle_left_type='AUTO';pt.handle_right_type='AUTO'
                pt.radius=min(1,.26+min(i,len(points)-1-i)*.42)
            else:
                pt.co=(*coord(x,y,z),1)
        put(label,data,shade)

    # Paired fluted brick pilasters, the pale ashlar base and the gold lozenge in each neck.
    for x in (8.92,14.48):
        panel('Brick pilaster','Brick',x,6.54,4.08,1.92,9.94,.51)
        for dx in (-.875,.875):
            panel('Brick arris','Clay edge',x+dx,6.57,4.115,.046,9.72,.05)
        for y,h in ((3.65,3.53),(9.12,3.98)):
            for dx in (-.36,.36):
                panel('Brick flute','Recess',x+dx,y,4.096,.35,h,.035)
                panel('Recess face','Brick',x+dx+.022,y-.033,4.11,.285,h-.105,.032)
                panel('Return','Clay edge',x+dx+.164,y,4.117,.027,h,.046)
        panel('Diamond recess','Recess',x,6.27,4.098,1.32,1.39,.025)
        panel('Diamond field','Brick',x,6.24,4.116,1.22,1.31,.028)
        for r,depth,shade,diam in ((.45,4.15,'Bronze',.073),(.435,4.217,'Inlay',.033)):
            fillet('Diamond',shade,[(x,6.27+r),(x-r,6.27),(x,6.27-r),(x+r,6.27),(x,6.27+r)],depth,diam)
            for side in (-1,1):
                fillet('Diamond arm',shade,[(x+r*side,6.27),(x+.615*side,6.27)],depth,diam)
                fillet('Diamond arm',shade,[(x,6.27+r*side),(x,6.27+.682*side)],depth,diam)
        for y,w,h,d,shade in ((.18,2.42,.36,4.38,'Granite'),(.75,2.24,.78,4.28,'Lime shade'),
                              (1.19,2.41,.12,4.4,'Limestone'),(1.35,2.23,.2,4.3,'Granite'),
                              (1.525,2.09,.15,4.23,'Limestone'),(1.67,2.02,.14,4.17,'Lime shade')):
            panel('Stone plinth',shade,x,y,d,w,h,d-3.59)
        for y in (.5,.68,.86,1.04):
            panel('Plinth joint','Granite',x,y,4.288,2.23,.017,.02)

    # Small round-headed window with a recessed bronze transom, fanlight and keystone.
    x,y,r=11.7,4.14,1.02
    def arch(rad):
        return [(x-rad,1.34),(x+rad,1.34)]+[(x+rad*math.cos(i*PI/24),y+rad*math.sin(i*PI/24)) for i in range(25)]
    for rad,z,shade in ((1.28,3.79,'Lime shade'),(1.235,3.85,'Limestone'),(1.08,3.87,'Mullion'),(r,3.89,'Glass')):
        profile('Fanlight',shade,arch(rad),z,z-3.57)
    for i in (-1,1):
        for j in range(3):
            panel('Window pane','Reflection' if (j+i)%3 else 'Glass',x+.5*i,1.87+.9*j,3.904,.93,.805,.025)
        panel('Spring block','Limestone',x+1.155*i,y,3.966,.38,.171,.27)
        panel('Jamb','Porcelain',x+1.16*i,2.73,3.9,.075,2.72,.14)
    for j in range(4):
        panel('Window transom','Mullion',x,1.44+.9*j,3.94,2.09,.068,.075)
    panel('Mullion','Mullion',x,2.78,3.94,.073,2.77,.072)
    for j in (1,2,3):
        fillet('Fan rib','Mullion',[(x,y),(x+r*math.cos(j*PI/4),y+r*math.sin(j*PI/4))],3.938,.026)
    panel('Window sill','Limestone',x,1.36,4,2.68,.16,.42)
    panel('Keystone','Porcelain',x,5.31,3.94,.23,.29,.18)
    panel('Stepped ceramic inset','Limestone',x,9,3.692,1.82,3.26,.1)
    panel('Stepped ceramic inset','Limestone',x,9,3.695,2.21,2.82,.1)
    for i in range(15):
        panel('Ceramic courses','Lime shade',x,7.6+i*.2,3.702,2.18,.014,.012)

    # The two white scrolls follow the triangular spandrel, not the arch opening.
    rim=[(4.09,10.54),(7.63,10.54),(7.63,6.95),(7.31,6.95),(4.09,10.16),(4.09,10.54)]
    fillet('Spandrel border','Limestone',rim,3.7,.063)
    strokes=[[(4.38,10.28),(5.33,10.04),(6.34,9.7),(7.02,9.03),(7.29,7.29)],
             [(5.17,10.11),(5.85,10.19),(6.48,9.97),(6.81,10.12),(7.10,10.09),(7.23,9.69),(7.04,9.48),(6.8,9.57),(6.89,9.78)],
             [(7.26,8.04),(7.38,8.84),(7.17,9.23),(6.91,9.16),(6.89,8.94),(7.02,8.91)],
             [(5.1,9.97),(5.78,9.59),(6.27,9.28),(6.61,9.27),(6.52,9.48),(6.35,9.44)],
             [(6.23,9.83),(5.93,9.84),(5.98,9.68),(6.16,9.68)],
             [(6.97,8.44),(6.71,8.76),(6.73,9.02),(6.85,9.03)],
             [(7.14,8.09),(7.06,8.63),(6.65,9.13),(5.63,9.77)]]
    for i,points in enumerate(strokes):
        fillet('Scroll shadow','Lime shade',points,3.69,.106 if i<3 else .084,True)
        fillet('Scroll crest','Porcelain',points,3.771,.081 if i<3 else .061,True)
    return group


def bake_details():
    master=pier_master()
    deps=bpy.context.evaluated_depsgraph_get()
    layers={}
    for obj in master.objects:
        evaluated=obj.evaluated_get(deps)
        mesh=evaluated.to_mesh();mesh.calc_loop_triangles()
        vertices,faces=layers.setdefault(PALETTE[obj.data.materials[0].name],([],[]))
        start=len(vertices)//3
        for v in mesh.vertices:
            vertices.extend(round(i*1000) for i in (v.co.x,v.co.z,-v.co.y))
        for tri in mesh.loop_triangles:
            faces.extend(start+n for n in tri.vertices)
        evaluated.to_mesh_clear()
    data={'unit':.001,'layers':[[k,*v] for k,v in layers.items()]}
    RELIEF.write_text(json.dumps(data,separators=(',',':'))+'\n',encoding='ascii')
    report(pieces=len(master.objects),materials=len(layers),bytes=RELIEF.stat().st_size,
           triangles=sum(len(f)//3 for v,f in layers.values()))


def collection(name):
    c=bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


def move(obj, destination):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    destination.objects.link(obj)


def camera(group,name,eye,target,lens):
    data=bpy.data.cameras.new(name)
    data.lens=lens;data.clip_end=600
    obj=bpy.data.objects.new(name,data);group.objects.link(obj)
    obj.location=coord(*eye)
    obj.rotation_euler=(Vector(coord(*target))-obj.location).to_track_quat('-Z','Y').to_euler()
    return obj


def assemble():
    if ART.exists():
        raise FileExistsError('Preserve the existing editable gate: choose a fresh output file.')
    src=OUT/'NorthGate.glb'
    bpy.ops.import_scene.gltf(filepath=str(src),import_pack_images=True)
    scene=bpy.context.scene
    scene.name='Shunde | North gate and forecourt'
    scene.unit_settings.system='METRIC'
    scene['axes']='X west, Y south, Z up. Metres, same origin as Shunde-Campus.'
    scene['reference']='North gate: frontal and oblique photos, DJI axial views and panorama. Estimated proportions.'
    scene['source']='NorthGate.glb plus editable quarter-pier master. Original campus file unchanged.'
    groups={key:collection(label) for key,label in [
        ('gate','01 | Arch and wings'),('tile','02 | Glazed roofs'),('carving','03 | Portal stonework'),
        ('court','04 | Granite plaza and palms'),('post','05 | Duty booth'),('parking','06 | Short stay'),
        ('screen','07 | Inscription wall'),('context','08 | Context only'),('views','09 | Cameras and daylight'),
        ('checkpoint','10 | Center booth and vehicle barriers')]}
    bpy.context.view_layer.update()
    exported=bpy.data.objects['NorthGate_CarvedPiers']
    placement=exported.matrix_world.copy()
    assert abs(placement.translation.x-1.885)<.01 and abs(placement.translation.y+3.75)<.01
    bpy.data.objects.remove(exported,do_unlink=True)
    for obj in list(scene.objects):
        zone=obj.get('zone','')
        key={'Zhaobi':'screen','GuardPost':'post','NorthGate_Plaza':'court',
             'NorthGate_Parking':'parking','NorthGate_Cars':'parking','NorthGate_Checkpoint':'checkpoint'}.get(zone,'gate')
        if obj.name.startswith('Gate_stepped') and key=='gate':key='tile'
        move(obj,groups[key])
    master=pier_master()
    scene.collection.children.unlink(master)
    for side in (-1,1):
        for face in (-1,1):
            label=('Front' if face==1 else 'Inner')+(' west pier' if side==1 else ' east pier')
            obj=bpy.data.objects.new(label,None);groups['carving'].objects.link(obj)
            obj.instance_type='COLLECTION';obj.instance_collection=master
            obj.matrix_world=placement @ Matrix.Diagonal((side,face,1,1))
            obj.empty_display_size=.35

    # Shallow context is kept in a separate collection, not baked into the playable model.
    def pad(label,x,z,w,d,height,color):
        bpy.ops.mesh.primitive_cube_add(size=1,location=coord(x,height-.1,z))
        obj=bpy.context.object;obj.name=label;obj.dimensions=(w,d,.2)
        PALETTE[label]=color;obj.data.materials.append(material(label));move(obj,groups['context'])

    pad('Lawn',1.885,-6,205,157,-.09,0x709148)
    pad('Arcade paving',1.885,-5.3,57,18.1,-.012,0xbebcb0)
    pad('Inner walkway',1.885,-33,37,47,-.019,0xcac6ba)
    pad('Inner lane',1.28,-18.5,6,37,-.005,0x787a7c)
    pad('Zhujiang Avenue',1.02,-37.02,180,12,-.003,0x777a78)
    for s in (-1,1):
        pad('Raised bed',1.885+s*28,28,2.04,15,.55,0xababa0)
        pad('Trimmed hedge',1.885+s*28,28,1.77,14.75,.92,0x476a34)
    # A removable strip of planting behind the arch gives the screen wall its real-world setting.
    PALETTE.update({'Bark':0x6e5540,'Canopy':0x426c35,'Leaf':0x61823d,'Highlight':0x759447})
    for side in (-1,1):
        for i,z in enumerate((-14,-24,-48,-59,-72)):
            x=1.885+side*(11.9+1.7*math.cos(i*4))
            h=8.2+math.sin(i*2+side)
            bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=.24,depth=h,location=coord(x,h*.5,z))
            trunk=bpy.context.object;trunk.name='Context | Trunk';trunk.data.materials.append(material('Bark'))
            move(trunk,groups['context'])
            for j in range(7):
                angle=j*2.399+i
                centre=coord(x+math.sin(angle)*1.8,h+.6*math.cos(j*2)+j*.27,z+math.cos(angle)*1.5)
                bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=centre)
                tree=bpy.context.object;tree.name='Context | Foliage';tree.scale=(2.68,2.56,2.14)
                tree.data.materials.append(material(('Canopy','Leaf','Highlight')[j//3]))
                move(tree,groups['context'])
    for img in bpy.data.images:
        if img.source=='FILE' and not img.packed_file:img.pack()
    views=groups['views']
    scene.camera=camera(views,'01 Front elevation',(1.885,4.2,48.75),(1.885,9.1,3.75),24)
    camera(views,'02 West pilaster and eave',(25,5.2,24),(11.4,9.5,6.7),25)
    camera(views,'03 Through the portal',(1.885,2.15,-5.6),(1.885,3.4,29),21)
    camera(views,'04 Plaza plan',(13,60,70),(1.885,0,22),25)
    camera(views,'05 Center checkpoint',(7.88,2.02,-2.95),(1.885,1.62,4.9),27)
    camera(views,'06 Barrier lanes',(1.885,1.72,17.8),(1.885,1.8,4.9),30)
    sun=bpy.data.lights.new('Warm morning sun','SUN');sun.energy=3.15;sun.angle=.09
    key=bpy.data.objects.new(sun.name,sun);views.objects.link(key)
    key.location=(26,-55,52);key.rotation_euler=Vector((-25,48,-52)).to_track_quat('-Z','Y').to_euler()
    scene.world=bpy.data.worlds.new('Shunde daylight')
    if not scene.world.use_nodes:scene.world.use_nodes=True
    nodes=scene.world.node_tree.nodes;links=scene.world.node_tree.links
    bg=nodes.get('Background');bg.inputs['Strength'].default_value=.88
    mix=nodes.new('ShaderNodeMixRGB');light=nodes.new('ShaderNodeLightPath')
    mix.inputs[1].default_value=(.595,.704,.845,1);mix.inputs[2].default_value=(.25,.675,1.34,1)
    links.new(light.outputs['Is Camera Ray'],mix.inputs[0]);links.new(mix.outputs[0],bg.inputs['Color'])
    scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.max_bounces=4
    scene.cycles.use_denoising=True;scene.render.resolution_percentage=100
    scene.render.resolution_x=1600;scene.render.resolution_y=900
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
    scene.view_settings.view_transform='AgX';scene.view_settings.exposure=.3
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active;space.region_3d.view_perspective='CAMERA'
                space.clip_end=600;space.overlay.show_overlays=False
                space.shading.type='MATERIAL';space.shading.use_scene_world=True;space.shading.use_scene_lights=True
    ART.parent.mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(ART),compress=True)
    report(file=ART.name,bytes=ART.stat().st_size,groups={k:len(c.objects) for k,c in groups.items()},
           editablePieces=len(master.objects),editableCurves=sum(ob.type=='CURVE' for ob in master.objects))


def verify():
    bpy.ops.wm.open_mainfile(filepath=str(ART),load_ui=False,use_scripts=False)
    scene=bpy.context.scene
    missing=[im.name for im in bpy.data.images if im.source=='FILE' and not im.packed_file]
    instances=[ob for ob in scene.objects if ob.instance_collection]
    cams=[ob.name for ob in scene.objects if ob.type=='CAMERA']
    assert not missing and len(cams)==6 and len(instances)==4
    assert len(instances[0].instance_collection.objects)==130
    assert all(name in scene.objects for name in ('NorthGate_Square','NorthGate_Calligraphy','NorthGate_Arch'))
    checkpoint=bpy.data.collections['10 | Center booth and vehicle barriers']
    booth=checkpoint.objects['NorthGate_CenterBooth']
    assert (booth.matrix_world.translation-Vector(coord(1.885,1.77,4.9))).length<.01
    for side,label in ((-1,'East'),(1,'West')):
        arm=checkpoint.objects['NorthGate_Barrier_'+label]
        assert 4.3<arm.dimensions.x<4.4 and abs(arm.matrix_world.translation.x-1.885-.899*side)<.01
    renders={}
    for name,view in [('north-gate-render',scene.camera),('checkpoint',scene.objects['05 Center checkpoint']),
                      ('barriers',scene.objects['06 Barrier lanes'])]:
        path=OUT/(name+'.png')
        scene.camera=view
        scene.render.filepath=str(path)
        bpy.ops.render.render(write_still=True)
        renders[path.name]=path.stat().st_size
    report(file=ART.name,packed=sum(bool(im.packed_file) for im in bpy.data.images),missing=missing,
           cameras=cams,piers=len(instances),checkpoint=len(checkpoint.objects),renders=renders)


if __name__=='__main__':
    if not bpy.app.background:
        raise RuntimeError('Run in a separate background Blender, not in a live editing session.')
    action=sys.argv[sys.argv.index('--')+1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    OUT.mkdir(parents=True,exist_ok=True)
    if action=='details':
        bake_details()
    elif action=='assemble':
        assemble()
    elif action=='verify':
        verify()
    else:
        raise ValueError(action)
