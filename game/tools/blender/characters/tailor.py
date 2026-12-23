"""Shunde M/F. Dimensions in metres. All garments use the same unscaled bind space."""
import bpy, math, random
import numpy as np
from math import sin,cos,pi,sqrt,exp,atan2
from mathutils import Vector
from couture import anatomy,finish,strip
import garments

def reference_sheets(g):
    pages=bpy.data.collections.new('Design sheets - toggle to compare')
    g['scene'].collection.children.link(pages)
    for n in ['A','B','Wardrobe','Movement']:
        img=bpy.data.images.load(str(g['ROOT']/'art/characters/references'/(n+'.png')));img.pack()
        ref=bpy.data.objects.new('Board '+n,None);pages.objects.link(ref)
        ref.empty_display_type='IMAGE';ref.data=img;ref.empty_display_size=3.16
        ref.rotation_euler=(pi/2,0,pi);ref.location=(-1.093,-.38,.849)
        ref.color[3]=.6;ref.hide_render=True;ref.hide_set(True)

def swept(m,path,radius,hue,bind,n=8):
    points=[Vector(p) for p in path];prev=None
    for j,p in enumerate(points):
        tangent=(points[min(j+1,len(points)-1)]-points[max(0,j-1)]).normalized()
        a=(tangent.orthogonal() if prev is None else prev-tangent*prev.dot(tangent)).normalized()
        b=tangent.cross(a);prev=a
        for i in range(n):
            angle=i*2*pi/n;r=radius if isinstance(radius,(float,int)) else radius[j]
            m.point(p+r*(a*cos(angle)+b*sin(angle)),hue,bind if not callable(bind) else bind(p))
            if j:
                l=len(m.v)-1;r=l+1 if i<n-1 else l+1-n
                m.tris.append((l-n,r-n,r,l))

def hair(g,index):
    m=g['Surface']();uv=[];c=g['rgb'];w=g['blend'];ease=g['ease'];rng=random.Random(3037+index)
    female=index>=10;cut=index-10 if female else index
    tied=female and cut in (0,1,2,7,8,11);side=0 if female else [.18,0,-.48,0,.32,.13,.51,-.33,.23,.46][cut]
    height=([.016,.009,.009,-.003,.005,.021,.009,.014,.027,.013][cut] if not female else .009)
    length=([0,0,0,.132,.052,.262,.214,.166,0,.165,.18,0][cut] if female else .078 if cut==7 else .007)
    rough=(not female and cut in (0,5,8,7)) or female and cut==6
    def scalp(a,t,lift=0):
        front=ease(cos(a),.17,.94);back=ease(-cos(a),-.09,.76)
        edge=1.388+.985*back-front*(.488 if female else .55)+.024*sin(6*a)
        b=edge*t
        return ((.081+lift)*sin(a)*sin(b),1.61+(.128+height+lift)*cos(b),-.008-(.112+lift)*cos(a)*sin(b))
    strip(m,48,16,lambda u,t:(scalp(u*2*pi,t,.001),c(0x1a1819),'Skull'),uv)
    def ribbon(fn,width,shade,normal=(0,0,-1),div=10,lock=False):
        axis=Vector(normal)
        def surface(u,t):
            p=Vector(fn(t));v=Vector(fn(min(1,t+.01)))-Vector(fn(max(0,t-.01)))
            a=axis.cross(v).normalized();taper=(1-.97*ease(t,.58,1))*(.57+.43*ease(t,0,.22))
            p+=width*taper*((u-.5)*a+.108*sin(pi*u)*axis)
            b=w('Skull','Hair',ease(t,.03,.78)*.88) if lock else 'Skull'
            return p,shade,b
        strip(m,2,div,surface,uv)
    tones=[c(h) for h in [0x191719,0x272528,0x1f1c1e,0x302c2c,0x211f22]]
    for i in range(105):
        a=i*2*pi/105;tilt=rng.uniform(-.12,.16);s=1 if sin(a)>0 else -1
        shade=rng.choice(tones);lift=rng.uniform(.001,.0065);front=ease(cos(a),.14,.92)
        def flow(t):
            b=a+(side+s*.23)*(1-t)+.08*sin(5*t+a*3)+(sin(t*12+a*4)*.08 if rough else 0)
            x,y,z=scalp(b,min(t*1.34,1.03+tilt),lift+.002*sin(t*pi))
            drop=ease(t,.7,1)*(1-front)
            if tied and cut!=7:
                blend=ease(t,.69,1)*(1-front)
                x*=1-.84*blend;y+=(1.656-y)*blend;z+=(.109-z)*blend
            elif length>.02:
                x*=1+drop*.19;y-=length*drop*(1+tilt*.42);z+=drop*.062
                if rough:x+=.013*sin(t*22+a*4)*drop
            return (x,y,z)
        ribbon(flow,rng.uniform(.009,.02),shade,(sin(a),.42,-cos(a)),12,length>.09 and front<.2)
    # Short overlapping locks grow out of the part, then sweep across the temples.
    if not female and cut!=3 or female:
        for i in range(136 if not female else 57):
            s=1 if i%2 else -1;q=rng.random();wave=rng.uniform(-1,1)
            start=.018*side+rng.uniform(-.008,.008);reach=.084*q+.012
            top=1.733+height-.029*q+rng.uniform(-.007,.007)
            fringe=.025 if not female and cut in (4,9) else -.006 if rough else .005
            end=1.65+fringe+.019*wave-.016*q
            if female and cut!=9:end=1.604+.041*wave-.014*q;reach=.067+q*.023
            if female and cut==9:end=1.636+.009*wave
            def curl(t):
                x=(start*(1-t)+s*reach*(sin(t*1.87)+.054*sin(t*6+wave)))
                y=top+(end-top)*t*t+.01*sin(pi*t)+(.005*sin(11*t+wave*3) if rough else 0)
                z=-.034-.099*sin(t*1.68)+.059*(abs(x)/.096)**2+.006*wave
                if female and cut!=9:z+=.019*t
                return (x,y,z)
            ribbon(curl,rng.uniform(.003,.017) if not female else rng.uniform(.001,.006),rng.choice(tones),div=11)
    if tied:
        high=cut in (0,2,7,8);start=1.663 if high else 1.549
        for s in ([-1,1] if cut==8 else [0]):
            x0=s*.065 if cut!=11 else -.071
            for i in range(40):
                a=i*2*pi/40;f=rng.uniform(.91,1.09)
                def tail(t):
                    b=a+t*1.06;r=.012+.018*sin(pi*t)**.6
                    if cut==2:
                        return (r*1.64*sin(a+t*3),start+.048*sin(t*pi)+r*cos(a),.089+.05*t+.024*sin(pi*t))
                    if cut==11:
                        return (-.083+.013*sin(25*t+a)+r*.58*sin(b),start-.277*t*f,.071-.214*t+r*.58*cos(b))
                    return (x0+.017*sin(5*t)+r*sin(b)+s*.03*t,start-.19*t*f+.041*sin(4.1*t)+r*.56*cos(b),.081+.123*t+.038*sin(pi*t)+r*cos(b))
                ribbon(tail,.014,rng.choice(tones),(sin(a),.1,cos(a)),14,cut!=2)
    finish(m,'Hair%02d'%index,'HairFiber',uv)

_fits={}
def base_top(sex):
    if sex not in _fits:_fits[sex]=garments.Top(sex,'polo' if sex=='F' else 'tee')
    return _fits[sex]

def settle(sex,p,lift):
    """Lay webbing on the shirt that it is worn over."""
    top=base_top(sex);q=np.array([p],float)
    for _ in range(8):q=q-top.gradient(q)*(top.field(q)-lift)[:,None]
    return q[0]

def drape(sex):
    top=base_top(sex)
    def at(x,y,back,lift):
        q=np.array([[x,y,.12 if back else -.12]],float)
        for _ in range(9):q=q-top.gradient(q)*(top.field(q)-lift)[:,None]
        return q[0]
    return at

def strap_guide(sex):
    path=[(.078,1.345,.165),(.098,1.413,.098),(.104,1.445,.040),(.106,1.447,-.020),(.108,1.410,-.080),(.111,1.345,-.118),(.115,1.262,-.130),(.128,1.176,-.118),(.150,1.112,-.092),(.178,1.062,-.030),(.176,1.042,.070),(.135,1.023,.177)]
    return [path[0]]+[tuple(settle(sex,p,.0062)) for p in path[1:-1]]+[path[-1]]

def strap_path(sex,side):
    q=np.array(strap_guide(sex));t=np.linspace(0,len(q)-2,50)
    return np.stack([np.interp(t,range(len(q)),q[:,j])*(side if j==0 else 1) for j in range(3)],1)

def sling_path(sex):
    """Loop from the left hip across the chest, over the right shoulder and down the back."""
    fit=drape(sex);ring=[]
    for i in range(45):
        t=i/44;q=1-abs(2*t-1);u=min(1,max(0,q/1.02));u=u*u*(3-2*u)
        ring.append(fit(-.176+.283*u,.985+.470*q**.93,t>.5,.0058))
    # Pulling each point to the shirt parts the front from the back. Carry the
    # webbing over the yoke instead of straight through the shoulder.
    ring=np.array(ring);j=int(np.linalg.norm(np.diff(ring,axis=0),axis=1).argmax())
    a,b=ring[j],ring[j+1];over=[]
    for s in np.linspace(0,1,14)[1:-1]:
        over.append(settle(sex,a+(b-a)*s+np.array([0,.055*math.sin(math.pi*s),0]),.0058))
    return np.concatenate([ring[:j+1],over,ring[j+1:]])

def flat(m,path,half,thick,hue,bind):
    """Closed strap with a flat section, facing away from the body axis."""
    q=np.array(path);n=len(q);start=len(m.v)
    t=np.gradient(q,axis=0);t/=np.linalg.norm(t,axis=1)[:,None]
    out=np.stack([q[:,0]*.7,np.maximum(0,q[:,1]-1.36)*1.6,q[:,2]],1)
    out-=t*(out*t).sum(1)[:,None];out/=np.linalg.norm(out,axis=1)[:,None]
    side=np.cross(t,out)
    for i in range(n):
        for a,b in ((-1,-1),(-1,1),(-.5,1.5),(.5,1.5),(1,1),(1,-1)):
            m.point(tuple(q[i]+side[i]*a*half+out[i]*b*thick),hue,bind(q[i]))
        if i:
            for j in range(6):
                a,b=start+(i-1)*6+j,start+(i-1)*6+(j+1)%6
                m.tris.append((a,b,b+6,a+6))

def backpack(g,sex):
    S,c,w,ease=g['Surface'],g['rgb'],g['blend'],g['ease'];pack=S();trim=S();bottle=S();sat=S();watch=S()
    f=sex=='F';base=c(0xd6c3a7 if f else 0x29334a);edge=c(0xa58c72 if f else 0x171e30);metal=c(0xb7b8b6)
    def shell(u,t):
        a=pi*2*u;rounding=.78+.22*ease(t,0,.12)-.65*ease(t,.69,1)**2
        x=.147*math.copysign(abs(cos(a))**.61,cos(a))*rounding
        z=.209+.081*rounding*math.copysign(abs(sin(a))**.62,sin(a))+.002*sin(7*a+29*t)
        return (x,.954+.427*t,z),base if t>.06 else edge,'Pack'
    strip(pack,48,29,shell,flip=True)
    pack.rings([(0,h,.21,r,d,'Pack') for h,r,d in [(1.363,.093,.049),(1.387,.045,.025),(1.388,.02,.014)]],base,24)
    pack.rings([(0,h,.289,r,d,'Pack') for h,r,d in [(.974,.071,.007),(.985,.11,.03),(1.108,.115,.034),(1.135,.102,.021),(1.141,.068,.015)]],base,32,.02)
    for s,k in g['SIDES']:
        path=strap_guide(sex)
        for row in [0,1]:
            def belt(u,t):
                v=t*(len(path)-1);j=min(len(path)-2,int(v));r=v-j
                p=[a+(b-a)*r for a,b in zip(path[j],path[j+1])]
                a=math.atan2(p[1]-1.326,p[2]);d=(row*.007+.003*sin(pi*u))
                shoulder=.57*ease(p[1],1.345,1.43)
                anchored=max(1-ease(t,0,.16),ease(t,.82,1))
                weights=w('Spine','Chest',ease(p[1],1.08,1.27))
                weights={name:value*(1-anchored)*(1-shoulder) for name,value in weights.items()}
                weights[k+'Clavicle']=shoulder*(1-anchored);weights['Pack']=anchored
                return (s*(p[0]+(u-.5)*(.047-.022*ease(t,.58,.87))),p[1]+(d+.004)*sin(a),p[2]+(d+.004)*cos(a)),edge if u==0 or u==1 or t>.69 else base,weights
            strip(pack,8,33,belt,flip=(s>0)==row)
        for u in (0,1):
            def edge_seam(v,t):
                p,_,b=belt(u,t);d=.007*(1-v);a=atan2(p[1]-1.326,p[2])
                return (p[0],p[1]-d*sin(a),p[2]-d*cos(a)),edge,b
            strip(pack,2,33,edge_seam)
        swept(trim,[(s*.113,1.207,-.134),(s*.158,1.207,-.134),(s*.157,1.184,-.128),(s*.113,1.184,-.128),(s*.113,1.207,-.134)],.003,edge,'Chest')
        pack.rings([(s*.137,h,.21,r,d,'Pack') for h,r,d in [(.979,.026,.03),(.999,.04,.044),(1.137,.04,.043),(1.143,.042,.044)]],base,20,.025)
        swept(trim,[(s*.129,.995,.255),(s*.142,1.23,.246),(s*.119,1.312,.242),(s*.066,1.367,.233),(0,1.381,.233)],.003,edge,'Pack')
    # Crossbody bag on the hip. Its strap is laid over the shoulder and wraps both sides.
    flat(sat,sling_path(sex),.0125,.0022,edge,lambda p:w('Spine','Chest',ease(p[1],1.08,1.26)) if p[1]>1.02 else w('Hem','Spine',ease(p[1],.95,1.06)))
    sat.rings([(-.196,h,-.004,.034*q,.098*q**.4,'Hem') for h,q in [(.790,.55),(.797,.86),(.815,1),(.900,1.03),(.962,1),(.978,.86),(.983,.5)]],base,28)
    sat.rings([(-.199,h,-.004,.037*q,.101*q**.4,'Hem') for h,q in [(.893,.55),(.895,1.0),(.930,1.05),(.966,1.01),(.985,.86),(.991,.5)]],edge,28)
    swept(pack,[(-.044,1.351,.148),(-.037,1.408,.14),(0,1.417,.142),(.037,1.408,.14),(.044,1.351,.148)],.009,base,'Pack')
    swept(trim,[(-.109,1.104,.303),(0,1.114,.325),(.109,1.104,.303)],.0028,edge,'Pack')
    swept(trim,[(.079,1.108,.32),(.082,1.062,.325)],.004,c(0xc57437),'Pack')
    bottle.rings([(-.14,y,.213,r,r,'Pack') for y,r in [(1.126,.031),(1.224,.031),(1.248,.024),(1.251,.019),(1.278,.019)]],c(0x81896e) if f else metal,22)
    bottle.rings([(-.14,y,.213,.021,.021,'Pack') for y in (1.25,1.277)],metal,22)
    watch.rings([(-.206,y,0,.033,.041,'LForearm') for y in (.836,.856)],c(0x2c2b2a),24)
    swept(watch,[(-.233,.846,0),(-.246,.846,0)],.024,c(0x4d4944),'LForearm',24)
    swept(watch,[(-.246,.846,0),(-.248,.846,0)],.02,c(0xf5eed9 if f else 0x13161c),'LForearm',24)
    for ob,name,kind in [(pack,'Satchel','Canvas'),(trim,'Zip','Metal'),(bottle,'Bottle','Metal'),(watch,'Watch','Metal'),(sat,'Sling','Canvas')]:finish(ob,name+sex,kind)

def tops(g,sex):
    c,S,w,ease=g['rgb'],g['Surface'],g['blend'],g['ease'];female=sex=='F'
    for style in range(11):
        shirt=S();kind=style or (6 if female else 1);polo=kind==6;long=kind not in [1,4,6];coat=kind in [5,10];outer=kind in [5,7,8,9,10]
        ivory=c(0xfffbef);accent=c(0x374c45);seam=c(0xe2dfd5)
        if style in (1,6) and style==(6 if female else 1):continue
        low=.655 if kind==5 else .421 if kind==10 else .885 if long else .904
        width=(.932 if female else 1)*(1.045 if outer else 1)
        def section(a,t):
            h=low+(1.465-low)*t
            r=float(np.interp(h,[.42,.785,.9,.994,1.105,1.243,1.337,1.394,1.42,1.438,1.465],[.251,.223,.199,.185,.171,.179,.195,.208,.196,.14,.052]))*width
            d=float(np.interp(h,[.42,.79,.9,1.1,1.28,1.35,1.407,1.44,1.465],[.202,.161,.133,.112,.132,.122,.099,.078,.054]))
            front=max(0,-sin(a));top=ease(h,1.389,1.465)
            if female:d+=.009*front*exp(-((h-1.267)/.092)**2)
            if outer:d+=.009
            fold=(.0038*sin(9*a+5*t)+.0024*sin(17*a-7*t)+.0026*cos(57*t+6*sin(3*a)+1.3*cos(5*a)))*(.8+.42*sin(t*7))*(1-top)
            if kind in (3,4,7):fold+=.004*sin(14*a)*exp(-((t-.09)/.07)**2)
            x=(r+fold)*cos(a);y=h-.036*front**2*top+.004*sin(5*a+1)*(1-t);z=(d+fold)*sin(a)-.009*top
            s='R' if x>0 else 'L'
            b=w('Pelvis','Hem',ease(h,.75,.96)) if h<.96 else w('Hem','Spine',ease(h,.96,1.09)) if h<1.12 else w('Spine','Chest',ease(h,1.12,1.28))
            if h>1.3:b=w('Chest',s+'Clavicle',ease(abs(x),.097,.203)*ease(h,1.3,1.42)*.85)
            if h<.91:b=w(s+'Thigh','Pelvis',ease(h,.729,.922))
            return (x,y,z),b
        def body(u,t):
            a=pi*2*u-pi/2;p,b=section(a,t)
            col=ivory
            if kind in (4,7) and .72<t<.82 and abs(p[0])>.07:col=seam
            if kind==10 and t>.7 and abs(p[0])<.114 and p[2]<0:col=c(0x24576a)
            if kind==8 and abs(p[0])<.006:col=c(0x525964)
            return p,col,b
        strip(shirt,56 if not style else 36,42 if not style else 28,body,flip=True)
        def rim(u,t):
            (x,y,z),b=section(2*pi*u-pi/2,t*.019)
            return (x*1.013,y-.001,z*1.013),ivory if t<.9 else seam,b
        strip(shirt,56,3,rim,flip=True)
        for s,k in g['SIDES']:
            # The sleeve cap follows the clavicle at its medial edge and blends to the humerus laterally.
            def sleeve(u,t):
                a=u*pi*2;h=(.853 if long else 1.166)*(1-t)+1.427*t
                r=float(np.interp(h,[.853,.887,1.089,1.166,1.31,1.37,1.397,1.427],[.041,.054,.066,.074,.073,.074,.063,.022]))
                r*=.945 if female else 1
                r+=.0024*cos(7*a+t*6)+(.003*sin(t*61+5*cos(a))*exp(-((h-1.08)/.092)**2) if long else 0)
                cap=ease(h,1.33,1.427);x=.206-.039*cap+cos(a)*r
                y=h-.014*cos(a)*(1-t)**3+.003*sin(a*3)*(1-cap)
                if h<1.19:b=w(k+'Forearm',k+'Arm',ease(h,1.026,1.155))
                else:b=w(k+'Arm',k+'Clavicle',ease(h+.026*max(0,-cos(a)),1.313,1.425))
                col=ivory if not (polo and t<.043 or kind in [4,7] and cos(a)>.45 or t==0) else seam
                return (s*x,y,(r+.004)*sin(a)),col,b
            strip(shirt,24,26 if long else 20,sleeve,flip=s==1)
            def cuff(u,t):
                (x,y,z),col,b=sleeve(u,0)
                return (x-s*.005*t*cos(2*pi*u),y+.007*t,z*(1-.09*t)),seam,b
            strip(shirt,24,2,cuff)
        def neck(u,t):
            a=2*pi*u;v=max(0,-sin(a))**2;rad=(.073-.019*t) if polo or long else (.073-.018*t)
            return (rad*cos(a),1.453-.036*v+(.026 if polo or long else .013)*t,-.013+rad*sin(a)),seam if polo and t>.85 else ivory,'Chest'
        strip(shirt,44,6,neck,flip=True)
        if polo or kind in [2,5,8,10]:
            for s in (-1,1):
                def lapel(u,t):
                    if polo:
                        x=.012+.054*u+.042*t-.021*t*u
                        y=1.439+.034*u-(.042+.025*u)*t-.015*t*(1-u)
                        z=-.077+.059*u-.045*t-.008*sin(pi*t)+.006*sin(pi*u)
                        return (s*x,y,z),c(0xfffcde) if .82<t<.98 else ivory,'Chest'
                    a=t if kind!=5 else 1-t
                    x=.006+.046*u+.05*a-.032*a*u
                    y=1.459-.026*u-(.082 if kind!=5 else .202)*a
                    if kind==5:y+=.037*u
                    z=-.081-.045*ease(1.457-y,0,.114)+.016*u-.009*sin(pi*a)
                    if kind==5:z-=.021
                    return (s*x,y,z),seam if polo and u>.82 else ivory,'Chest'
                strip(shirt,12,16,lapel)
        if kind==1:
            def pocket(u,t):
                x=-.085+(u-.5)*.079;y=1.224+.094*t-.014*(1-abs(2*u-1))*(1-t)
                a=math.asin(x/(.189*width))-pi/2
                (_,_,z),b=section(a,(y-low)/(1.465-low))
                return (x,y,min(z,-.136+.13*abs(x))-.005),accent,b
            strip(shirt,12,10,pocket)
        if polo or long:
            for i in range(3 if polo else 6):
                y=1.391-i*(.036 if polo else .072)
                (_,_,z),b=section(-pi/2,(y-low)/(1.465-low))
                swept(shirt,[(0,y,z+.002),(0,y,z-.005)],.0048,c(0xd6cec1 if kind!=7 else 0x384c5a),b,10)
        if outer:
            for s in [-1,1]:
                swept(shirt,[(s*.005,y,section(-pi/2,(y-low)/(1.465-low))[0][2]-.002) for y in np.linspace(low,1.384,19)],.0027,c(0xbfc3c9 if coat else 0x4b545a),lambda p:w('Spine','Chest',ease(p.y,1.08,1.26)))
            if coat:
                for s in [-1,1]:
                    def pocket(u,t):
                        a=(u*.71+.24)*s-pi/2
                        (x,y,z),b=section(a,(.773+.117*t-low)/(1.465-low))
                        return (x,y,z-.005),seam if t==1 else ivory,b
                    strip(shirt,12,8,pocket)
        if kind==3:
            shirt.rings([(0,h,z,r,d,'Chest') for h,z,r,d in [(1.28,.139,.045,.021),(1.381,.118,.134,.053),(1.45,.069,.122,.094),(1.482,.042,.095,.09),(1.44,.04,.079,.067)]],ivory,36,.08)
            for s in [-1,1]:swept(shirt,[(.038*s,1.414,-.099),(.044*s,1.337,-.138),(.055*s,1.205,-.151)],.003,seam,'Chest')
        obj=finish(shirt,('Layer'+str(style) if style else 'Student')+sex,'Denim' if kind==8 else 'Pique')
        obj.shape_key_add(name='Basis')
        for key in ['HipFlex','ReachL','ReachR','Harness']:
            sk=obj.shape_key_add(name=key,from_mix=False)
            for v in sk.data:
                x,z,y=v.co;z=-z
                if key=='HipFlex':
                    a=1-ease(y,.848,1.042);v.co.z+=a*(.063 if not coat else .115)*ease(-z,.017,.11);v.co.y+=a*.039*ease(-z,0,.12)
                    v.co.x+=math.copysign(.024*a*ease(abs(x),.064,.171),x)
                    v.co.z-=.013*a*ease(abs(x),.11,.17)
                elif key=='Harness':
                    v.co.y-=.012*exp(-((abs(x)-.129)/.039)**2)*ease(-z,.022,.11)*ease(y,1.085,1.18)
                elif (key=='ReachL')==(x<0):
                    a=ease(abs(x),.094,.226)*ease(y,1.19,1.38)
                    v.co.z+=a*.021;v.co.x+=math.copysign(a*.009,x)

def bottoms(g,sex):
    c,S,w,ease=g['rgb'],g['Surface'],g['blend'],g['ease'];f=sex=='F'
    for name in ['Jeans','Casual','Shorts','Sport','Pleats']:
        m=S();bare=name in ('Shorts','Pleats');col=c(0x42444b if f else 0x252c3d)
        for s,k in g['SIDES']:
            def leg(u,t):
                a=u*2*pi;y=.102+.854*t
                r=float(np.interp(y,[.102,.124,.165,.235,.37,.443,.49,.555,.738,.867,.956],[.06,.067,.071,.063,.068,.071,.075,.074,.089,.096,.081]))
                if name=='Sport':r-=.019*(1-ease(y,.125,.252))
                if name=='Casual':r+=.005
                if bare:r=float(np.interp(y,[.102,.23,.35,.47,.6,.9],[.036,.047,.059,.055,.067,.08]))
                flex=exp(-((y-.477)/.068)**2)+exp(-((y-.161)/.061)**2)+.7*exp(-((y-.82)/.073)**2)
                r+=0 if bare else .002*sin(5*a+8*t)+.004*flex*sin(85*y+3*sin(a*2))
                x=s*(.099-.019*ease(y,.68,.927))+r*cos(a)
                z=r*1.105*sin(a)+.012*exp(-((y-.32)/.088)**2)-.005*exp(-((y-.49)/.08)**2)
                b=w(k+'Shin',k+'Thigh',ease(y,.416,.555)) if y<.75 else w(k+'Thigh','Pelvis',ease(y,.812,.95))
                tint=c(0xefbd9f if f else 0xe5af92) if bare else c(0xe9ede6) if name=='Sport' and s*cos(a)>.99 else col
                return (x,y,z),tint,b
            strip(m,30,39,leg,flip=True)
            if bare:
                m.rings([(s*x,y,0,r,r*1.08,w(k+'Thigh','Pelvis',ease(y,.81,.94))) for x,y,r in [(.099,.573,.088),(.099,.588,.093),(.099,.69,.096),(.088,.822,.104),(.078,.938,.093)]],col,24,.028)
            if name=='Jeans':
                def pocket(u,t):
                    (x,y,z),_,b=leg((.31-.131*u) if s>0 else (.19+.131*u),.748+.143*t-.015*(1-t)*sin(pi*u))
                    return (x,y,z+.003),c(0x706755) if u==0 or u==1 or t==0 else col,b
                strip(m,13,8,pocket)
        m.rings([(0,y,0,r,d,'Pelvis') for y,r,d in [(.816,.151,.081),(.859,.171,.105),(.919,.173,.117),(.946,.146,.103)]],col,36)
        if name=='Pleats':
            def pleats(u,t):
                a=u*2*pi;r=.174+(.124+.009*cos(24*a))*(1-t)
                return (r*cos(a),.33+.603*t,(r-.047)*sin(a)),col,w(('R' if cos(a)>0 else 'L')+'Thigh','Pelvis',.51+.49*t)
            strip(m,94,18,pleats,flip=True)
        finish(m,name+sex,'Denim' if name=='Jeans' else 'Pique')

def shoes(g,sex):
    c,S,w,ease=g['rgb'],g['Surface'],g['blend'],g['ease'];sole=S();sock=S()
    for j,name in enumerate(['Sneakers','CanvasShoe','Court','Runner']):
        m=S()
        for s,k in g['SIDES']:
            x=s*.099;bone=k+'Ankle';white=c(0xfffdf6);accent=c([0x9caa9f if sex=='F' else 0xc5c1bb,0x5b6676,0x847468,0x4a7d79][j])
            if not j:
                sock.rings([(x,h,0,r,r+.006,k+'Shin') for h,r in [(.076,.041),(.108,.045),(.179,.044),(.187,.045)]],white,22)
            def shell(u,t):
                a=2*pi*u;h=.031+.101*t
                length=.141-.076*ease(t,.25,1);center=-.055+.053*ease(t,.25,1)
                z=center+length*math.copysign(abs(sin(a))**.77,sin(a))
                r=.054+.008*ease(-z,.022,.126)-.008*t
                b=w(bone,k+'Toe',ease(-z,.117,.172))
                stripe=(.062+.035*j)*t
                col=accent if z>.052 and t>.48 or -.081<z+stripe<-.055 and t<.65 or j==3 and t<.12 else white
                return (x+r*math.copysign(abs(cos(a))**.74,cos(a)),h,z),col,b
            strip(m,36,14,shell,flip=True)
            if not j:
                sole.rings([(x,h,-.055,r,d,bone) for h,r,d in [(-.006,.051,.14),(-.002,.058,.143),(.004,.06,.143),(.027,.062,.143),(.032,.062,.143),(.038,.059,.141)]],c(0xe4e1d8),32)
            for n in range(5):
                z=-.108+.014*n;y=.095+.008*n
                for a in [-1,1]:swept(m,[(x-.026*a,y-.004,z),(x,y+.003,z+.006),(x+.026*a,y+.003,z+.011)],.0021,white,bone,6)
        finish(m,name+sex,'SportMesh')
    finish(sole,'Soles'+sex,'Rubber');finish(sock,'Cuff'+sex,'Pique')

def accessories(g,sex):
    c,S=g['rgb'],g['Surface'];black=c(0x1b232c);pale=c(0xe2edeb);teal=c(0x1a5861)
    for name in ['Glasses','Buds','Cap','Mask','Card','Badge','Scope','Book']:
        if 'head' in g and name in ('Glasses','Buds','Cap','Mask'):continue  # headwear.py
        m=S();head='Skull';b='Chest'
        if name=='Glasses':
            for s in [-1,1]:
                swept(m,[(s*.032+.026*cos(i*pi/16),1.614+.018*sin(i*pi/16),-.119) for i in range(33)],.0016,black,head)
                swept(m,[(s*.058,1.618,-.119),(s*.077,1.626,-.058),(s*.077,1.612,.011)],.0017,black,head)
            swept(m,[(-.007,1.617,-.12),(0,1.619,-.122),(.007,1.617,-.12)],.0018,black,head)
        if name=='Buds':
            for s in [-1,1]:swept(m,[(s*.081,1.606,-.017),(s*.088,1.6,-.019),(s*.089,1.573,-.014)],[.011,.008,.004],pale,head)
        if name=='Cap':
            m.rings([(0,y,-.009,r,r*1.29,head) for y,r in [(1.642,.097),(1.703,.095),(1.754,.055),(1.768,.008)]],teal,32)
            strip(m,30,6,lambda u,t:(((u-.5)*.171,1.657-.022*t-.012*(2*u-1)**2,-.083-.098*t+.048*(2*u-1)**2),teal,head))
        if name=='Mask':
            strip(m,26,15,lambda u,t:(((u-.5)*.143,1.512+.078*t+.014*sin(u*pi),-.113-.027*t+.084*(2*u-1)**2+.003*sin(t*14)),pale,head))
            for s in [-1,1]:swept(m,[(s*.065,1.582,-.062),(s*.084,1.609,-.005),(s*.079,1.567,-.009),(s*.066,1.525,-.048)],.0016,pale,head)
        if name in ('Badge','Card'):
            x=-.073 if name=='Badge' else 0;y=1.267 if x else 1.151
            if not x:
                for s in [-1,1]:swept(m,[(s*.071,1.452,-.047),(s*.049,1.359,-.138),(0,1.187,-.169)],.005,teal,b)
            strip(m,6,12,lambda u,t:((x+.066*(u-.5),y+.091*(t-.5),-.172),teal if min(u,t,1-u,1-t)<.07 or t>.68 else pale,b))
        if name=='Scope':
            for s in [-1,1]:swept(m,[(s*.068,1.44,.029),(s*.087,1.418,-.075),(s*.082,1.33,-.17),(s*.039,1.21,-.17),(s*.042,1.166,-.17)],.005,black,b)
            swept(m,[(.042,1.166,-.168),(.042,1.166,-.184)],.021,c(0xb8c7ce),b,22)
        if name=='Book':
            m.rings([(-.206,h,-.021,.025,.098,'LPalm') for h in (.655,.906)],teal,12)
        finish(m,name+sex,'Polymer')

def assemble(g,sex):
    anatomy(g,sex);S=g['Surface'];c=g['rgb']
    for i in (range(10,22) if sex=='F' else range(10)):hair(g,i)
    backpack(g,sex);tops(g,sex);bottoms(g,sex);shoes(g,sex);accessories(g,sex)
    arms=bpy.data.objects['Arms'+sex]
    # Wrist-only counterpart avoids keeping forearm skin behind a long sleeve.
    import bmesh
    hand=arms.copy();hand.data=arms.data.copy();hand.name=hand.data.name='Hands'+sex
    g['scene'].collection.objects.link(hand)
    bm=bmesh.new();bm.from_mesh(hand.data)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.co.z>.885],context='VERTS')
    bm.to_mesh(hand.data);bm.free()
    for level in (0,1):
        copies=[];bpy.ops.object.select_all(action='DESELECT')
        for base in ['Student','Arms','Jeans','Sneakers','Soles','Cuff','Gaze']+(['Face','Brow'] if level else []):
            src=bpy.data.objects[base+sex]
            o=src.copy();o.data=src.data.copy();g['scene'].collection.objects.link(o)
            if o.data.shape_keys:o.shape_key_clear()
            o.data.materials.clear();o.data.materials.append(bpy.data.materials['Pique'])
            bpy.context.view_layer.objects.active=o
            mod=o.modifiers.new('Retain silhouettes','DECIMATE')
            mod.ratio=({'Gaze':.08,'Face':.174,'Arms':.164,'Jeans':.22,'Student':.195}.get(base,.25) if level else {'Gaze':.24,'Arms':.37,'Jeans':.57,'Student':.56}.get(base,.59))
            o.modifiers.move(len(o.modifiers)-1,0);bpy.ops.object.modifier_apply(modifier=mod.name);copies.append(o)
        for o in copies:o.select_set(True)
        bpy.context.view_layer.objects.active=copies[0];bpy.ops.object.join()
        obj=copies[0];obj.name=obj.data.name='CampusLOD'+str(level)+sex
    return bpy.data.objects['Student'+sex]
