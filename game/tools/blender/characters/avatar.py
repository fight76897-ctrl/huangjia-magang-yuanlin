"""blender --background --factory-startup --python-exit-code 1 --python tools/blender/characters/avatar.py"""
import json
import subprocess
import sys
from math import sin, cos, pi, sqrt, acos, atan2, exp
from pathlib import Path

import bpy
from mathutils import Vector, Quaternion

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0,str(Path(__file__).resolve().parent))
toon='--toon' in sys.argv
OUT = ROOT / ('art/characters/blender' if toon else '../local/exports/legacy-characters')
OUT.mkdir(exist_ok=True, parents=True)
parts = json.loads(subprocess.check_output(['node', str(ROOT / 'tools/blender/characters/avatar-parts.mjs')], cwd=ROOT))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.render.fps = 30
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'BLENDER_EEVEE'

# Work in the game's coordinates: Y up, -Z forward, metres. The export reverses this basis change.
def xyz(x, y, z):
    return Vector((x, -z, y))


def rot(x=0, y=0, z=0):
    return Quaternion((1, 0, 0), x) @ Quaternion((0, 0, 1), y) @ Quaternion((0, -1, 0), z)


def clamp(x, a=0, b=1):
    return max(a, min(b, x))


def ease(x, a, b):
    v = clamp((x-a)/(b-a))
    return v*v*(3-2*v)


def rgb(code):
    def linear(v):
        return v/12.92 if v < .04045 else ((v+.055)/1.055)**2.4
    return tuple(linear(((code >> i) & 255)/255) for i in (16, 8, 0))


armature = bpy.data.armatures.new('CampusSkeleton')
rig = bpy.data.objects.new('ShundeStudent', armature)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
armature.display_type = 'STICK'
bpy.ops.object.mode_set(mode='EDIT')


def bone(name, parent, a, b):
    item = armature.edit_bones.new(name)
    if toon:
        def shoulder(p):return (p[0]*.91 if abs(p[0])>.19 else p[0],p[1],p[2])
        a,b=shoulder(a),shoulder(b)
    item.head, item.tail = xyz(*a), xyz(*b)
    if parent:
        item.parent = armature.edit_bones[parent]


bone('Pelvis', None, (0,.903,0), (0,1.02,0))
bone('Spine', 'Pelvis', (0,1.02,0), (0,1.19,0))
bone('Chest', 'Spine', (0,1.19,0), (0,1.428,0))
bone('Neck', 'Chest', (0,1.428,0), (0,1.545,-.019))
bone('Skull', 'Neck', (0,1.545,-.019), (0,1.737,-.019))
bone('Hair', 'Skull', (0,1.662,.079), (0,1.49,.106))
if toon:
    bone('JawControl','Skull',(0,1.602,-.012),(0,1.526,-.09))
    for side,label in [(-1,'L'),(1,'R')]:
        bone('Eye'+label,'Skull',(side*.0317,1.6233,-.0752),(side*.0317,1.649,-.0752))
bone('Pack', 'Chest', (0,1.335,.142), (0,1.049,.166))
bone('Hem', 'Spine', (0,1.046,0), (0,.929,0))
SIDES = ((-1,'L'), (1,'R'))
for s, k in SIDES:
    bone(k+'Clavicle', 'Chest', (0,1.397,0), (s*.206,1.397,0))
    bone(k+'Arm', k+'Clavicle', (s*.206,1.397,0), (s*.206,1.09,0))
    bone(k+'Forearm', k+'Arm', (s*.206,1.09,0), (s*.206,.814,0))
    bone(k+'Palm', k+'Forearm', (s*.206,.814,0), (s*.206,.762,0))
    for j in range(5):
        z = (j-1.5)*.017 if j < 4 else -.04
        bone(k+'Digit'+str(j), k+'Palm', (s*.206,.768,z), (s*.206,.709,z))
    bone(k+'Thigh', 'Pelvis', (s*.099,.903,0), (s*.099,.487,0))
    bone(k+'Shin', k+'Thigh', (s*.099,.487,0), (s*.099,.102,0))
    bone(k+'Ankle', k+'Shin', (s*.099,.102,0), (s*.099,.04,-.108))
    bone(k+'Toe', k+'Ankle', (s*.099,.04,-.108), (s*.099,.03,-.194))
bpy.ops.object.mode_set(mode='OBJECT')
rest = {b.name:b.matrix_local.to_quaternion() for b in armature.bones}

material = bpy.data.materials.new('CampusFabric')
material.use_nodes = True
nodes = material.node_tree.nodes
shader = nodes.get('Principled BSDF')
shader.inputs['Roughness'].default_value = .72
paint = nodes.new('ShaderNodeVertexColor')
paint.layer_name = 'Color'
material.node_tree.links.new(paint.outputs['Color'], shader.inputs['Base Color'])
skin, cloth, trim, navy = map(rgb, (0xe6a980,0xfffbef,0x207570,0x28384e))


def blend(a,b,f):
    return {a:1-f,b:f}


class Surface:
    def __init__(self):
        self.v, self.tris, self.colors, self.weights, self.blink = [], [], [], [], []

    def point(self, p, c, w):
        self.v.append(xyz(*p))
        self.colors.append((*c,1))
        self.weights.append({w:1} if isinstance(w,str) else w)

    def detail(self, key, transform):
        src = parts[key]
        base = len(self.v)
        for i in range(0,len(src['vertices']),3):
            c = tuple(src['colors'][i:i+3])
            p, w = transform(*src['vertices'][i:i+3],c)
            if 'blink' in src:
                offset = xyz(*src['blink'][i:i+3])*.001
                if offset.length > 0:
                    self.blink.append((len(self.v),offset))
            self.point(p,c,w)
        indices = src['triangles']
        self.tris.extend(tuple(base+j for j in indices[i:i+3]) for i in range(0,len(indices),3))

    def rings(self, rows, color, n=18, fold=0):
        # Closed cross sections, bottom to top. The elbow and knee share rings across the bend.
        for j,(x,y,z,rx,rz,w) in enumerate(rows):
            start = len(self.v)
            for i in range(n):
                a = 2*pi*i/n
                d = 1+fold*(sin(5*a+14*y)+.43*cos(8*a-23*y))
                self.point((x+rx*cos(a)*d,y,z+rz*sin(a)*d),color,w)
                if j:
                    l,r = start+i,start+(i+1)%n
                    self.tris.extend(((l-n,l,r-n),(r-n,l,r)))
            if j in (0,len(rows)-1):
                for i in range(1,n-1):
                    f = (start,start+i,start+i+1)
                    self.tris.append(f if j==0 else f[::-1])

    def piping(self, a, b, radius, c, w):
        delta = Vector(b)-Vector(a)
        x = delta.orthogonal().normalized()*radius
        y = delta.normalized().cross(x)
        start = len(self.v)
        for j in range(8):
            d = x*cos(j*pi/4)+y*sin(j*pi/4)
            for p in (a,b):
                self.point(Vector(p)+d,c,w)
            l,r = start+2*j,start+2*((j+1)%8)
            self.tris.extend(((l,r,l+1),(l+1,r,r+1)))

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.tris)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
        attr = mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set('color',[v for c in self.colors for v in c])
        mesh.materials.append(material)
        obj = bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(obj)
        obj.parent = rig
        groups = {n:obj.vertex_groups.new(name=n) for n in rest}
        for i,d in enumerate(self.weights):
            for n,w in d.items():
                if w>.0001:
                    groups[n].add([i],w,'REPLACE')
        obj.modifiers.new('Skin','ARMATURE').object = rig
        if self.blink:
            obj.shape_key_add(name='Basis')
            blink = obj.shape_key_add(name='Blink')
            for i,d in self.blink:
                blink.data[i].co += d
        return obj


def build(female):
    m = Surface()
    width = .915 if female else 1
    def shirt(x,y,z,c):
        if z>.133 and y>.1:
            w = 'Pack'
        elif y>.485 and abs(x)<.082:
            w = blend('Chest','Neck',ease(y,.51,.6))
        elif y>.356 and abs(x)>.141:
            w = blend('Chest',('R' if x>0 else 'L')+'Clavicle',ease(abs(x),.14,.2))
        elif y<.02:
            w = 'Pelvis'
        elif y<.13:
            w = blend('Hem','Spine',ease(y,.05,.13))
        else:
            w = blend('Spine','Chest',ease(y,.13,.36))
        scale = width+.092*exp(-((y-.016)/.10)**2) if female else 1
        if y>.02 and y<.46 and abs(z)<.14:
            z *= 1+.024*sin(y*86+10*x)+.018*sin(33*x-14*y)
        return (x*scale,y+.896,z), w

    def face(x,y,z,c):
        lock = ease(z,95,156) if female else .16*ease(y,94,152)
        return (x*.001,y*.001+1.595,z*.001-.027),blend('Skull','Hair',lock)

    m.detail('shirt',shirt)
    m.detail('female' if female else 'male',face)
    # Back pocket zip, piping along the shoulder webbing, and the collar stitching.
    for j in range(-13,14):
        m.piping((j*.007,.1+1.051,.266),(j*.007,1.155,.266),.00135,rgb(0xc2cfca),'Pack')
    for s,k in SIDES:
        m.piping((s*.11*width,1.289,-.13),(s*.113*width,1.367,-.1),.0023,trim,'Chest')
        # Tapered trousers, articulated front knee and ankle cuff.
        rows=[]
        for y,r,d,z in [(.137,.047,.05,0),(.18,.049,.05,0),(.19,.055,.057,0),(.2,.052,.054,0),
                        (.22,.058,.059,0),(.242,.052,.052,0),(.34,.063,.072,.014),(.398,.061,.066,.008),
                        (.444,.061,.064,0),(.476,.065,.068,-.003),(.487,.066,.069,-.006),(.504,.066,.067,-.004),
                        (.536,.067,.07,-.005),(.59,.074,.077,0),(.728,.083,.089,.002),(.82,.091,.099,.005),
                        (.86,.093,.1,.003),(.89,.091,.097,.002),(.929,.08,.087,.003),(.944,.063,.073,0)]:
            w=blend(k+'Shin',k+'Thigh',ease(y,.426,.55)) if y<.74 else blend(k+'Thigh','Pelvis',ease(y,.848,.951))
            rows.append((s*(.099-.018*ease(y,.718,.914)),y,z,r*width,d,w))
        m.rings(rows,navy,20,.025)
        m.rings([(s*.099,y,0,r,r,k+'Shin') for y,r in [(.092,.04),(.123,.048),(.178,.046),(.198,.045)]],rgb(0xf5f7ef))
        m.detail('shoe',lambda x,y,z,c: ((s*.099+x,.102+y,z),blend(k+'Ankle',k+'Toe',ease(-z,.104,.165))))
        for j in range(5):
            z=-.166+j*.051
            m.piping((s*.099-.04,.001,z),(s*.099+.04,.001,z),.005,rgb(0x324148),k+('Toe' if j<2 else 'Ankle'))
        # The sleeve flows into the clavicle at the top. Skin continues through the elbow.
        x=s*(.197 if female else .212)
        def arm(y):
            return blend(k+'Forearm',k+'Arm',ease(y,1.043,1.14))
        m.rings([(x,y,z,r*width,d,arm(y)) for y,r,d,z in [(.806,.024,.031,0),(.84,.027,.032,0),
            (.92,.032,.037,0),(1.018,.041,.045,.003),(1.056,.038,.042,.002),(1.085,.038,.042,.002),
            (1.103,.04,.043,0),(1.151,.044,.048,-.003),(1.225,.05,.055,0),(1.292,.047,.051,0)]],skin)
        rows=[]
        for y,r,d in [(1.193,.06,.065),(1.21,.063,.066),(1.222,.062,.066),(1.236,.064,.067),
                      (1.301,.068,.079),(1.35,.072,.082),(1.383,.068,.074),(1.408,.055,.064),(1.42,.029,.037)]:
            w=blend(k+'Arm',k+'Clavicle',ease(y,1.33,1.427))
            rows.append((x-s*.053*ease(y,1.25,1.43),y,0,r*width,d,w))
        m.rings(rows,cloth,20,.022)
        m.rings([(x,y,0,r*width,r+.004,k+'Arm') for y,r in [(1.192,.061),(1.198,.064),(1.208,.064)]],trim)
        if s<0:
            m.rings([(x,y,0,.033,.037,k+'Forearm') for y in (.85,.877)],rgb(0x1d303d))
            m.piping((x-.033,.864,-.015),(x-.033,.864,.015),.013,rgb(0x6eafa9),k+'Forearm')
        m.rings([(x,y,0,r,d,blend(k+'Palm',k+'Forearm',ease(y,.795,.833))) for y,r,d in
                 [(.756,.013,.031),(.774,.02,.039),(.794,.022,.034),(.822,.023,.03),(.835,.023,.028)]],skin)
        for j,length in enumerate((.064,.071,.066,.052,.052)):
            thumb=j==4
            z=-.026 if thumb else (j-1.5)*.017
            y=.803 if thumb else .772
            finger=[]
            for u,r in [(1,.003),(.94,.006),(.72,.007),(.48,.008),(.39,.0085),(.08,.009),(0,.01)]:
                v=x-s*(.021*u if thumb else .018*u*u)
                finger.append((v,y-u*length,z-(.024*u if thumb else 0),r,r,blend(k+'Palm',k+'Digit'+str(j),ease(u,0,.55))))
            m.rings(finger,skin,9)
    return m.finish('StudentF' if female else 'StudentM')


from tailor import assemble,reference_sheets
if toon:
    from toon import assemble
    if '--sculpt' in sys.argv:
        from portrait import portrait
        for sex in ('M','F'):portrait(globals(),sex)
        for keys in bpy.data.shape_keys:
            for block in keys.key_blocks[1:]:block.value=0
        preview=ROOT/'local/test-output/sculpt-head.glb'
        preview.parent.mkdir(parents=True,exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(preview),export_format='GLB',export_animations=False,
            export_morph_normal=False,export_vertex_color='ACTIVE',export_try_sparse_sk=True)
        sys.exit(0)
male,female = [assemble(globals(),sex) for sex in ('M','F')]

# Blender can initialize programmatically added keys at 1. Keep the neutral
# mesh as the bind pose. Wardrobe, expressions and IK opt into each target.
if toon:
    for keys in bpy.data.shape_keys:
        for block in keys.key_blocks[1:]:
            block.value = 0.0
    bpy.context.view_layer.update()

# Each loop starts at right heel contact. Rotations are authored relative to
# standing world axes, then changed into the rest basis of each edit bone.
lengths = {'Idle':180,'Walk':30,'Jog':24,'Run':21,'Sprint':19,'Walk Start':15,'Walk Stop':17,
           'Turn':23,'Backward':34,'Strafe Left':30,'Strafe Right':30,'Jump':23,'Land':12,
           'Stairs Up':32,'Stairs Down':34,'Fall':26,'Get Up':38,'Ride':27,'Drive':90,'Swim':43,'Sit':48}
if toon:
    # Recorded takes replace the drawn poses of the same name below.
    sys.path.insert(0,str(ROOT/'tools/animation'))
    import motion_library
    motion=motion_library.load()
else:motion={}
lengths.update({'Slow Walk':39,'Fast Walk':28,'Hard Stop':18,'Turn Left':17,'Turn Right':17,'Turn Around L':26,'Turn Around R':26,
                'Crouch':32,'Lie':58,'Tread':44,'Run Stop':15,'Mount':32,'Dismount':32})


def pose(name, u):
    phi = 2*pi*u
    gait = {'Walk':0,'Jog':.5,'Run':.82,'Sprint':1}.get(name,0)
    moving = name in ('Slow Walk','Fast Walk','Walk','Jog','Run','Sprint','Backward','Strafe Left','Strafe Right','Stairs Up','Stairs Down')
    lateral = (name=='Strafe Right')-(name=='Strafe Left')
    backward = -1 if name=='Backward' else 1
    power={'Slow Walk':.68,'Fast Walk':1.14}.get(name,1)
    stride = cos(phi-.08)*backward*power if moving else 0
    shift = sin(phi)*(1-.6*gait) if moving else 0
    breath = sin(2*phi) if name=='Idle' else 0
    turn = sin(pi*u)**2*(-1 if name in ('Turn Right','Turn Around R') else 1)*(1.16 if 'Around' in name else .78) if name.startswith('Turn') else 0
    start = sin(pi*u) if name=='Walk Start' else 0
    stop = sin(pi*u) if name=='Walk Stop' else (1.35 if name=='Run Stop' else 1.65)*sin(pi*u)**2 if name in ('Hard Stop','Run Stop') else 0
    air = sin(pi*u) if name=='Jump' else 0
    land = sin(pi*u)**2 if name=='Land' else 0
    fall = ease(u,0,.72) if name=='Fall' else 1-ease(u,.16,1) if name=='Get Up' else 0
    push = sin(pi*u) if name=='Get Up' else 0
    sit = ease(u,0,.42)*(1-ease(u,.66,1)) if name=='Sit' else float(name=='Drive')
    ride, swim = float(name=='Ride'), float(name=='Swim')
    look = .31*sin(phi)*ease(cos(2*phi+.4),-.6,.6) if name=='Idle' else 0
    crouch=sin(pi*u)**2 if name=='Crouch' else 0
    lie=ease(u,0,.85) if name=='Lie' else 0
    mount=ease(u if name=='Mount' else 1-u,.1,.88) if name in ('Mount','Dismount') else 0
    tread=float(name=='Tread')
    sway = .022*shift+.007*sin(phi)*(name=='Idle')-.021*turn
    h = .905+.002*breath-.034*start-.055*stop-.108*land-.336*sit-.68*fall-.118*push+.13*ride-.43*crouch-.73*lie+.13*mount-.115*tread
    if moving:
        h = .875-.022*cos(2*phi-.17)+gait*(-.008+.018*cos(2*phi)-.033*sin(2*phi))
    if swim:
        h = .79+.032*sin(2*phi)
    pitch = -.035*moving-.292*gait-.158*start+.078*stop-.22*land-.12*air-.40*(ride+mount)-.16*sit-.19*push-.48*crouch
    pelvis = .079*stride+.15*turn
    shoulder = -.087*stride+.37*turn+.019*breath+.46*swim*cos(phi)
    q = {'Pelvis':rot(-1.39*fall-1.39*swim+1.54*lie,pelvis,.021*shift-.21*fall),
         'Spine':rot(.46*pitch,.4*(shoulder-pelvis),-.018*shift),
         'Chest':rot(.54*pitch+.008*breath,.6*(shoulder-pelvis),-.012*shift-.035*lateral),
         'Neck':rot(-.42*pitch+.48*swim,-.45*shoulder),
         'Skull':rot(-.42*pitch+.5*swim+.12*air+.009*breath,-.39*shoulder+look+.38*turn,.006*sin(phi)),
         'Pack':rot((.021+.04*gait)*sin(2*phi-.72)*moving+.009*breath,.044*shift,-.025*stride),
         'Hair':rot(.025*breath+(.054+.087*gait)*sin(2*phi-1)*moving,.1*shift,-.025*stride),
         'Hem':rot(.023*stride,.052*stride,.021*shift)}
    for s,k in SIDES:
        cycle=(u+(.5 if s<0 else 0))%1
        swing=s*stride
        reach = s*(cos(phi-.21)+.064*sin(2*phi-.3)*s)*backward*moving*power
        q[k+'Clavicle']=rot(.01*shift,-.024*stride,s*(.008*reach-.006*breath))
        arm = -.084-.22*gait-(.313+.485*gait)*reach-.36*air*s+.69*(ride+mount)+.55*sit+.39*push+.85*fall+.18*stop+.52*crouch
        bend = .171+.116*moving+1.01*gait-.177*reach+.098*sin(phi-.55)*s*moving+.18*air+.74*sit+.39*ride+.87*push+.28*crouch
        flare = s*(.082+.033*gait+.08*air+.69*fall+.17*land+.07*abs(lateral)+tread*(.91+.21*sin(phi)))
        if swim:
            arm,bend,flare = 2*pi*cycle,.66+.36*sin(phi)*s,s*.38
        q[k+'Arm']=rot(arm,-s*(.045+.09*gait),flare)
        q[k+'Forearm']=rot(bend,-s*.12,0)
        q[k+'Palm']=rot(-.06+.068*reach,0,-s*.035)
        for j in range(5):
            q[k+'Digit'+str(j)]=rot(.02,0,-s*(.19+.71*gait+.55*ride+.24*sit+.025*reach))
        # Reference leg arcs for offline playback. Live terrain IK corrects the endpoints.
        stance=.532-.303*gait
        r=clamp((cycle-stance)/(1-stance))
        arc=sin(pi*r)**2
        heel=.14*max(0,1-cycle/.095)*(1-gait)
        toe=-.54*ease(cycle,stance*.65,stance)*(1-ease(r,.28,.92))
        foot=(heel+toe)*moving
        travel=1-2*cycle/stance if cycle<stance else 2*ease(r,0,1)-1
        distance=(.373+.022*gait)*travel*backward*moving
        clearance=(.089+.235*gait)*arc*moving
        if name.startswith('Stairs'):
            distance*=.55
            clearance+=.127*arc
        if lateral:
            distance*=.1
        down=h-.108-clearance-.16*abs(sin(foot))-.136*air-.046*s*air-.144*push
        distance+=.45*sit+.145*air*s
        if ride or mount:
            down,distance=.557-.17*s*cos(phi),.08+.17*s*sin(phi)
            if mount and s>0:down-=.26*sin(pi*mount)
        if tread:down,distance=.61+.11*s*sin(phi),.23*s*cos(phi)
        if turn:down-=.061*abs(turn)*ease(s*turn,-.3,.3)
        d=clamp(sqrt(down**2+distance**2),.032,.8009)
        hip=atan2(distance,down)+acos(clamp((d*d+.416**2-.385**2)/(.832*d),-1,1))
        knee=-acos(clamp((d*d-.416**2-.385**2)/(2*.416*.385),-1,1))
        if swim or fall:
            hip,knee,foot=(.1+.24*s*sin(2*phi)*swim+.44*push,-.29-.28*push,-.4)
        q[k+'Thigh']=rot(hip,-pelvis,.36*swing*lateral)
        q[k+'Shin']=rot(knee)
        q[k+'Ankle']=rot(foot-hip-knee)
        q[k+'Toe']=rot(max(0,-foot)*.47)
    return xyz(sway,h-.903,.095*sit+.12*ride+.29*fall),q


rig.animation_data_create()
lengths.update({name:clip['frames'] for name,clip in motion.items()})
def turned(q):return Quaternion((q[3],q[0],-q[2],q[1]))
for name,length in lengths.items():
    action=bpy.data.actions.new(name)
    action.use_fake_user=True
    rig.animation_data.action=action
    prev={}
    clip=motion.get(name)
    for frame in range(length+1) if clip else sorted(set(range(0,length,3 if length>60 else 2))|{length}):
        if clip:
            translation=xyz(*clip['hip'][frame])
            angles={n:turned(q[frame]) for n,q in clip['q'].items()}
            for n in ('Pack','Hair','Hem'):angles[n]=Quaternion()
        else:translation,angles=pose(name,frame/length)
        root=rig.pose.bones['Pelvis']
        root.location=rest['Pelvis'].inverted() @ translation
        root.keyframe_insert('location',frame=frame)
        for n,rotation in angles.items():
            b=rig.pose.bones[n]
            q=rest[n].inverted() @ rotation @ rest[n]
            if n in prev and q.dot(prev[n])<0:
                q.negate()
            prev[n]=q
            b.rotation_quaternion=q
            b.keyframe_insert('rotation_quaternion',frame=frame,group=n)

if toon:
    import runpy
    from waist_fix import PARTS, apply_blender
    for part in PARTS:
        apply_blender(bpy.data.objects[part])
    runpy.run_path(str(ROOT/'tools/animation/student-actions.py'))['key_arms'](rig,skip=motion)

rig.animation_data.action=bpy.data.actions['Walk']
scene.frame_start,scene.frame_end=0,30
scene.frame_set(0)
bpy.ops.export_scene.gltf(filepath=str(ROOT/('src/actors/assets/hero-toon.glb' if toon else '../local/exports/legacy-characters/character.glb')),export_format='GLB',
    export_animation_mode='ACTIONS',export_frame_range=False,export_frame_step=1,
    export_optimize_animation_size=True,export_optimize_animation_keep_anim_armature=False,
    export_morph_normal=False,export_morph_animation=False,export_vertex_color='ACTIVE',
    export_skins=True,export_extras=True,export_yup=True,export_texcoords=True,export_try_sparse_sk=True)
if toon:
    from trim_glb import trim
    trim(ROOT/'src/actors/assets/hero-toon.glb')
# Attach the same textile maps to the editable project. The runtime shares the WebPs separately.
for name,kind in [('Skin','skin'),('HairFiber','hair'),('Denim','denim'),('Pique','fabric'),('SportMesh','fabric'),('Canvas','fabric')]:
    mat=bpy.data.materials[name]
    tree=mat.node_tree;nodes=tree.nodes;shader=nodes['Principled BSDF']
    shader.location=(480,0);nodes['Material Output'].location=(820,0)
    vertex=next(n for n in nodes if n.type=='VERTEX_COLOR');vertex.location=(-420,410)
    def tex(channel,y):
        n=nodes.new('ShaderNodeTexImage');n.location=(-560,y)
        n.image=bpy.data.images.load(str(ROOT/'src/actors/assets/textiles'/(kind+'-'+channel+'.webp')),check_existing=True)
        if channel!='base':n.image.colorspace_settings.name='Non-Color'
        if not n.image.packed_file:n.image.pack()
        return n.outputs[0]
    mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1;mix.location=(-90,330)
    tree.links.new(vertex.outputs[0],mix.inputs[1]);tree.links.new(tex('base',140),mix.inputs[2])
    split=nodes.new('ShaderNodeSeparateColor');split.location=(-155,-164)
    tree.links.new(tex('orm',-180),split.inputs[0]);tree.links.new(split.outputs[1],shader.inputs['Roughness'])
    ao=nodes.new('ShaderNodeMixRGB');ao.blend_type='MULTIPLY';ao.inputs[0].default_value=1;ao.location=(190,230)
    tree.links.new(mix.outputs[0],ao.inputs[1]);tree.links.new(split.outputs[0],ao.inputs[2]);tree.links.new(ao.outputs[0],shader.inputs['Base Color'])
    bump=nodes.new('ShaderNodeNormalMap');bump.location=(-100,-443);bump.inputs['Strength'].default_value=.11 if name=='Skin' else .45
    tree.links.new(tex('normal',-512),bump.inputs['Color']);tree.links.new(bump.outputs[0],shader.inputs['Normal'])
# Both body variants are bound to this one armature. Toggle their visibility for editing.
if not toon:reference_sheets(globals())
else:
    sheet=bpy.data.images.load(str(ROOT/'art/characters/references/TOON.png'));sheet.pack()
    board=bpy.data.objects.new('SHUNDE EXPLORER 03 TOON',None);scene.collection.objects.link(board)
    board.empty_display_type='IMAGE';board.data=sheet;board.empty_display_size=1.194
    board.rotation_euler=(pi/2,0,pi);board.location=(-.226,-.31,1.404);board.hide_render=True;board.hide_set(True)
rig.animation_data.action=bpy.data.actions['Idle'];scene.frame_set(0)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.region_3d.view_location=(0,0,.9)
            area.spaces.active.region_3d.view_distance=3
            area.spaces.active.shading.color_type='VERTEX'
for sex in ['M','F']:
    for o in scene.objects:
        if o.type!='MESH':continue
        names=['Face','Neckline','Brow','Gaze','Lids','Lips','Arms','Student','Jeans','Sneakers','Soles','Satchel','Zip','Watch','Cuff','Bottle']
        hide=o.name not in [n+sex for n in names]+['Hair'+sex+'01' if toon else ('Hair00' if sex=='M' else 'Hair10')]
        o.hide_set(hide);o.hide_render=hide
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/('Student'+sex+'.blend')),compress=True)
