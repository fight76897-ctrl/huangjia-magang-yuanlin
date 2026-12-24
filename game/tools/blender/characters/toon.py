"""Player-only sculpt, in metres, Y up and looking along -Z."""
import bpy, bmesh, random
import numpy as np
from math import sin,cos,pi,exp,sqrt,asin,atan2
from mathutils import Vector
from couture import finish,strip,anatomy
from tailor import backpack,accessories,swept
from headwear import headwear,shell
from cutting import tops,bottoms,shoes
from portrait import portrait
from coiffure import dress
from visage import EYE_LEVEL
from figure import refine

# Size of the head against the shared skeleton
HEAD={'M':.965,'F':1.02}

def clamp(x):return max(0,min(1,x))
def ease(x,a,b):
    t=clamp((x-a)/(b-a));return t*t*(3-2*t)
def mix(a,b,t):return tuple(x+(y-x)*t for x,y in zip(a,b))
def gauss(x,w):return exp(-(x/w)**2)

def spline(rows,s):
    v=clamp(s)*(len(rows)-1);i=min(len(rows)-2,int(v));t=v-i
    p,q,r,w=[rows[max(0,min(j,len(rows)-1))] for j in [i-1,i,i+1,i+2]]
    return tuple(b+.5*t*(d-a+t*(2*a-5*b+4*d-e+t*(-a+3*b-3*d+e))) for a,b,d,e in zip(p,q,r,w))

def face(g,f):
    S,c,xyz=g['Surface'],g['rgb'],g['xyz'];skin=S();eyes=S();lashes=S();brows=S();lips=S()
    sex='F' if f else 'M';width=.96 if f else 1
    skinColor=c(0xffc9aa if f else 0xf4b58d);blush=c(0xfc8a7a if f else 0xe78b71)
    # Cross-sections follow the chin, mandible, zygoma, brow and occiput.
    rows=[(1.513,.002,-.068,.002),(1.516,.018,-.063,.018),(1.523,.034,-.053,.032),
          (1.537,.05,-.033,.056),(1.555,.064 if f else .068,-.018,.075),
          (1.581,.076,-.01,.087),(1.608,.081,-.008,.091),(1.632,.082,-.005,.097),
          (1.658,.083,-.004,.098),(1.69,.081,-.003,.095),(1.717,.065,.002,.082),
          (1.735,.041,.003,.057),(1.744,.002,.003,.002)]
    def depth(x,y,z):
        a=abs(x);nose=(.018 if f else .021)*gauss(x,.012)*gauss(y-1.588,.011)
        bridge=.010*gauss(x,.011)*gauss(y-1.607,.028)
        ala=.005*gauss(a-.011,.005)*gauss(y-1.584,.006)
        cheeks=.0045*gauss(a-.043,.023)*gauss(y-1.598,.024)
        socket=.0042*gauss(a-.035,.018)*gauss(y-1.62,.011)
        lips=.0032*gauss(a,.023)*gauss(y-1.555,.011)
        return z-nose-bridge-ala-cheeks+socket-lips
    def surface(x,y):
        lo,hi=0,1
        for i in range(12):
            v=(lo+hi)/2
            if spline(rows,v)[0]>y:hi=v
            else:lo=v
        _,r,z,d=spline(rows,(lo+hi)/2)
        return depth(x,y,z-d*max(0,1-(abs(x)/(r*width))**2.36)**(1/2.36))
    def skull(u,t):
        a=(u-.5)*pi*2;y,rx,z,rz=spline(rows,t);x=rx*width*sin(a)
        front=cos(a)>0
        z=z-rz*(max(0,1-abs(sin(a))**2.36)**(1/2.36) if front else cos(a))
        if front:z=depth(x,y,z)
        shade=(.86+.14*ease(y,1.508,1.576))*(1-.12*ease(y,1.648,1.7))
        col=tuple(shade*v for v in skinColor)
        if front:
            q=gauss(abs(x)-.051,.02)*gauss(y-1.593,.014)
            col=mix(col,blush,(.56 if f else .32)*q+.23*gauss(x,.014)*gauss(y-1.585,.009))
            col=mix(col,c(0xb0644e),.22*gauss(abs(x)-.035,.021)*gauss(y-1.628,.011)+.2*gauss(x,.014)*gauss(y-1.579,.0038))
        return (x,y,z),col,'Skull'
    strip(skin,132,86,skull,flip=True)
    def neck(u,t):
        a=u*pi*2;r=(.041 if f else .045)+.025*(1-ease(t,0,.43))+.006*ease(t,.7,1)
        return (r*cos(a),1.398+.172*t,r*sin(a)-.008),mix(skinColor,c(0xb76d53),.34*ease(t,.25,.8)),g['blend']('Chest','Neck',ease(t,.14,.67))
    strip(skin,42,16,neck,flip=True)
    eyeY=1.619 if f else 1.621;half=.0214 if f else .0204;cx=.035
    for side in [-1,1]:
        def ear(u,t):
            a=u*pi*2;ring=sin(pi*t)
            x=side*(.075+.019*cos(a)*ring+.003*sin(a))*width
            y=1.598+.027*ring*sin(a);z=-.016+.013*cos(pi*t)-.005*ring*cos(a)
            return (x,y,z),mix(skinColor,blush,.36*ring),'Skull'
        strip(skin,30,18,ear)
        path=[(side*(.076+.014*cos(a))*width,1.598+.021*sin(a),-.03-.004*cos(a)) for a in [i*.12-1.41 for i in range(33)]]
        swept(skin,path,.0035,skinColor,'Skull')
        swept(skin,[(side*.08*width,1.584,-.031),(side*.086*width,1.597,-.032),(side*.08*width,1.609,-.031)],.0026,c(0xd58670),'Skull')
        def orbit(u,v):
            x=cx+half*(2*u-1);arc=max(0,sin(pi*u))**.71
            y=eyeY+.0029*(u-.5)+arc*((.024 if f else .020)*v-(.010 if f else .0085))
            return side*x,y,surface(x,y)-.0014-.0045*arc*sin(pi*v)
        def pupil(u,v):
            x,y,z=orbit(u,v);dx=(abs(x)-cx+.001);dy=y-eyeY-.0014
            r=sqrt(dx*dx+dy*dy)/(.0115 if f else .0103)
            color=mix(c(0xfff6e9),c(0xc9b6b5),.73*ease(v,.59,1))
            if r<1:
                color=mix(c(0x2a1a21),c(0xa76233),ease(-dy,-.005,.009))
                color=mix(color,c(0x261823),ease(r,.76,.92));color=mix(c(0x170f1b),color,ease(r,.46,.57))
                if (side*dx-.0033)**2+(dy-.0041)**2<.00205**2:color=c(0xfffdfa)
                if (side*dx+.0038)**2+(dy+.0047)**2<.00092**2:color=c(0xffd89a)
            return (x,y,z),color,'Skull'
        strip(eyes,64,38,pupil,flip=side>0)
        for top in (True,False):
            def eyelid(u,t):
                x,y,z=orbit(u,1 if top else 0);line=(.00265 if f else .00215) if top else .00088
                return (x,y+(.5-t)*line*(.35+sin(pi*u)**.4),z-.0007),c(0x331c22 if top else 0x805041),'Skull'
            strip(lashes,38,3,eyelid)
        if f:
            for j in range(3):
                x,y,z=orbit(.82+.057*j,1)
                swept(lashes,[(x,y,z-.0008),(x+side*.003,y+.0012,z-.001),(x+side*.0047,y+.0035,z)],[.0011,.00073,.00016],c(0x342025),'Skull')
        def brow(u,t):
            x=.013+.044*u
            y=eyeY+.023+(sin(pi*u)*.0047)+(.001 if not f else -.0025)*u+(t-.5)*(.0047 if f else .0064)*(.2+sin(pi*u)**.5)*(1-.31*u)
            return (side*x,y,surface(x,y)-.0012-.00086*sin(pi*t)),c(0x3b2725 if not f else 0x513330),'Skull'
        strip(brows,40,4,brow)
        def nostril(u,t):
            x=.005+.006*u;y=1.581+.001*sin(pi*u)+.0011*(t-.5)*sin(pi*u)
            return (side*x,y,surface(x,y)-.00076),c(0x995447),'Skull'
        strip(skin,12,2,nostril)
    def lip(u,t):
        x=.047*(u-.5);v=abs(2*u-1);smile=.0041*v**2
        y=1.557+smile+(t-.52)*(.0103 if f else .008)*sin(pi*u)**.64
        y+=.0011*gauss(v-.27,.19)*ease(t,.6,1)
        hue=mix(c(0xea8c7b if f else 0xe19278),c(0xb95250 if f else 0xb96453),ease(t,.3,.97))
        if abs(t-.5)<.078:hue=c(0x803b39)
        return (x,y,surface(x,y)-.00075-.0015*sin(t*pi)),hue,'Skull'
    strip(lips,48,12,lip,flip=True)
    def morph(obj,names):
        obj.shape_key_add(name='Basis')
        for name in names:
            sk=obj.shape_key_add(name=name,from_mix=False)
            for p in sk.data:
                x,z,y=p.co;d=abs(x)
                if obj.name.startswith(('Gaze','Lids')):
                    v={'Blink':.98,'Down':.27,'Squint':.54,'Startle':-.13,'Yawn':.69}[name]
                    p.co.z-=(y-eyeY+.0025-.0029*(d-cx)/(.042))*v
                elif obj.name.startswith('Brow'):
                    p.co.z+=.005 if name=='Brow' else .004
                elif name=='Smile':
                    p.co.z+=.0042*(d/.024)**2;p.co.x*=1.08
                else:
                    v={'Open':.012,'Talk':.006,'Pant':.0045,'Yawn':.018,'Startle':.009}[name]
                    p.co.z-=v*gauss(d,.016)*ease(1.559+.003*(d/.024)**2-y,-.002,.003)
                    p.co.y+=.0016
    finish(skin,'Face'+sex,'Skin')
    for data,n,kind,keys in [(eyes,'Gaze','Cornea',['Blink','Down','Squint','Startle','Yawn']),(lashes,'Lids','Ink',['Blink','Down','Squint','Startle','Yawn']),
                            (brows,'Brow','Ink',['Brow','Startle']),(lips,'Lips','Lip',['Smile','Open','Talk','Pant','Yawn','Startle'])]:
        morph(finish(data,n+sex,kind),keys)

def fit_hair(g,ob,scale=1.):
    ob.shape_key_add(name='Basis')
    cap=ob.shape_key_add(name='UnderCap',from_mix=False)
    at=np.zeros(len(cap.data)*3);cap.data.foreach_get('co',at)
    # Blender (x, front, y) to the head space of the sculpt, before any scaling.
    origin=np.array([0,.019,1.545]);at=(at.reshape(-1,3)-origin)/scale+origin
    q=shell(g).press(np.stack([at[:,0],at[:,2]-EYE_LEVEL,at[:,1]],1))
    out=np.stack([q[:,0],q[:,2],q[:,1]+EYE_LEVEL],1)
    cap.data.foreach_set('co',((out-origin)*scale+origin).ravel())
    if ob.name.endswith(('F01','F02','F04','F05','F06')):
        # Loose hair slips between the shoulders and the backpack.
        avoid=ob.shape_key_add(name='ClearPack',from_mix=False)
        for p in avoid.data:
            x,z,y=p.co;depth=-z
            a=ease(y,1.475,1.405)
            limit=.128+.010*ease(1.40-y,0,.10)
            if depth>limit:p.co.y+=a*(depth-limit)*.94

def hairstyle(g,code,style):
    """Locks from coiffure.py. Loose ends hang from the Hair bone."""
    head=g['head'];d=dress(head,code);m=g['Surface']()
    for (x,y,z),c,w in zip(d['p'],d['c'],d['swing']):
        m.point((x,EYE_LEVEL+y,-z),tuple(c),g['blend']('Skull','Hair',float(w)) if w>.002 else 'Skull')
    m.tris=[tuple(int(i) for i in t) for t in d['tris']]
    ob=finish(m,'Hair'+code,'HairFiber',[(float(u),float(v)) for u,v in d['uv']])
    n=d['n'];ob.data.normals_split_custom_set_from_vertices([(a,c,b) for a,b,c in n.tolist()])
    fit_hair(g,ob)

def lod_mesh(g,source,name,ratio):
    src=bpy.data.objects[source];obj=src.copy();obj.data=src.data.copy();obj.name=obj.data.name=name
    g['scene'].collection.objects.link(obj);bpy.context.view_layer.objects.active=obj
    if obj.data.shape_keys:obj.shape_key_clear()
    mod=obj.modifiers.new('Silhouette','DECIMATE');mod.ratio=ratio
    obj.modifiers.move(len(obj.modifiers)-1,0);bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj

def crowd_meshes(g,sex):
    for detail in [0,1]:
        copies=[];bpy.ops.object.select_all(action='DESELECT')
        for base,ratio in [('Student',.42),('Arms',.34),('Jeans',.36),('Sneakers',.49),('Soles',.64),('Cuff',.47),('Neckline',.43)]:
            o=lod_mesh(g,base+sex,'Part'+base+sex,ratio*(1 if not detail else .37))
            if base=='Neckline':    # drawn without the portrait atlas from a distance
                tone=(*g['rgb'](0xf1bfa4 if sex=='F' else 0xe6ae8d),1)
                o.data.color_attributes['Color'].data.foreach_set('color',tone*len(o.data.vertices))
            o.data.materials.clear();o.data.materials.append(bpy.data.materials['Pique']);copies.append(o)
        for o in copies:o.select_set(True)
        bpy.context.view_layer.objects.active=copies[0];bpy.ops.object.join()
        copies[0].name=copies[0].data.name='CampusLOD'+str(detail)+sex
    lod_mesh(g,'Face'+sex,'Profile'+sex,.34)
    for code,_,style in g['parts']['hairStyles'][sex]:
        fit_hair(g,lod_mesh(g,'Hair'+code,'Cut'+code,.174),HEAD[sex])

def close_grip(ob):
    # In the wrist bind frame the handle axis runs along Z. Curl each finger
    # around the grip, preserving the cross section and opposing the thumb.
    ob.shape_key_add(name='Basis')
    key=ob.shape_key_add(name='Handle',from_mix=False)
    for p in key.data:
        x,z,y=p.co
        if y>=.799:continue
        s=1 if x>0 else -1
        v=ease(.799-y,0,.049);u=max(0,.759-y)
        thumb=ease(abs(z),.026,.047)*ease(.742-y,0,-.031)
        theta=min(3.76,u/.031)*(1-.5*thumb)
        radius=.031+max(-.009,min(.009,(abs(x)-.179)*.74))
        px=.18746-.023+radius*cos(theta)
        py=.754-radius*sin(theta)
        p.co.x=x+(s*px-x)*v
        p.co.z=y+(py-y)*v

def assemble(g,sex):
    f=sex=='F';portrait(g,sex);anatomy(g,sex,arms_only=True)
    for code,_,style in g['parts']['hairStyles'][sex]:hairstyle(g,code,style)
    backpack(g,sex);tops(g,sex);bottoms(g,sex);shoes(g,sex);accessories(g,sex);headwear(g,sex)
    arms=bpy.data.objects['Arms'+sex]
    hand=arms.copy();hand.data=arms.data.copy();hand.name=hand.data.name='Hands'+sex
    g['scene'].collection.objects.link(hand)
    bm=bmesh.new();bm.from_mesh(hand.data)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>.885],context='VERTS')
    bm.to_mesh(hand.data);bm.free()
    for ob in g['scene'].objects:
        if ob.type!='MESH' or not ob.name.endswith(sex):continue
        name=ob.name[:-1];mesh=ob.data
        if name in ['Arms','Hands','Watch','Book']:
            for p in mesh.vertices:
                x,z,y=p.co;s=1 if x>0 else -1
                # Keep the upper arm clear of the sleeve that covers it.
                hide=1-.24*ease(y,1.205,1.275) if name=='Arms' else 1
                p.co.x=s*(.18746+(abs(x)-.206)*.945*hide-.011*ease(.755-y,0,.094))
                p.co.y*=hide
                if y<.767:p.co.y*=1-.22*ease(.767-y,0,.096)
        elif (name.startswith('Layer') or name=='Student') and 'student_waist_fit' not in ob:
            for p in mesh.vertices:
                x,z,y=p.co;s=1 if x>0 else -1
                arm=sum(j.weight for j in p.groups if ob.vertex_groups[j.group].name.endswith(('Arm','Forearm','Clavicle')))
                inset=.01854*arm+.009*(1-arm)*ease(abs(x),.095,.189)*ease(y,1.11,1.34)
                dx=-s*inset-.093*arm*(x-s*.206);dy=-.016*arm*ease(y,1.297,1.421)
                delta=Vector((dx,-.096*z*arm,dy))
                for key in mesh.shape_keys.key_blocks:key.data[p.index].co+=delta
                p.co+=delta
        elif name in ['Satchel','Zip','Bottle']:
            for p in mesh.vertices:
                x,z,y=p.co
                if z<-.131:p.co.y+=.018
                elif y>1.05:
                    p.co.x*=.94;p.co.z+=.005*ease(y,1.401,1.435)
                    p.co.y-=.013*ease(z,.04,.128)
        mesh.update()
    refine(g,sex)
    for ob in [arms,hand]:close_grip(ob)
    # Seven heads tall, measured over the hair
    for ob in list(g['scene'].objects):
        if ob.type!='MESH':continue
        if not (ob.name in [n+sex for n in ('Face','Neckline','Glasses','Buds','Cap','Mask','Brow','Gaze','Lids','Lips')] or ob.name.startswith('Hair'+sex)):continue
        origin=Vector((0,.019,1.545))
        for v in ob.data.vertices:
            delta=(v.co-origin)*(HEAD[sex]-1)
            if ob.name[:-1] in ('Face','Neckline'):delta*=ease(v.co.z,1.43,1.505)
            if ob.data.shape_keys:
                for key in ob.data.shape_keys.key_blocks:key.data[v.index].co+=delta
            v.co+=delta
        ob.data.update()
    crowd_meshes(g,sex)
    return bpy.data.objects['Student'+sex]
