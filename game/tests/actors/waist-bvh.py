'''Read posed meshes from waist-motion.mjs. No disk buffers or changes to game scenes.'''
from pathlib import Path
import base64
import json
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'local/test-output/phase2/waist'
PICTURES = ROOT/'local/renders/phase2/waist'
# The sculpted clothes rest on each other: a hem touches the trousers and a
# swinging hand may brush the seam. Triangle pairs keep both to small patches.
LIMITS = dict(waist=210,armsTop=110,armsJeans=280)


def unpack(raw, dtype='<f4'):
    a = np.frombuffer(base64.b64decode(raw),dtype).reshape(-1,3)
    assert np.isfinite(a).all()
    return a


def tree(p,ix):
    return BVHTree.FromPolygons(p.tolist(),ix.tolist(),all_triangles=True)


def collisions(p,ix,forearm):
    shirt = tree(p[0],ix[0])
    jeans = tree(p[1],ix[1])
    pairs=[shirt.overlap(jeans),shirt.overlap(forearm),jeans.overlap(forearm)]
    counts=dict(zip(('waist','armsTop','armsJeans'),map(len,pairs)))
    # Approximate the location from intersecting triangle centroids, for camera framing only.
    centers={}
    for key,hits,k in zip(counts,pairs,[0,0,1]):
        if hits:
            indices=np.unique(np.asarray(hits)[:,0])
            centers[key]=p[k][ix[k][indices]].mean(axis=(0,1)).tolist()
    return counts,centers


def surface(p,ix):
    a,b,c=p[ix].transpose(1,0,2)
    normal=np.cross(b-a,c-a)
    return normal,np.linalg.norm(normal,axis=1)


def deformation(before,after,ix):
    displacement=np.linalg.norm(after-before,axis=1)
    active=(displacement[ix]>1e-6).any(axis=1)
    if not active.any():
        return dict(moveMm=0,normalTurnsOver90=0,areaPct=0)
    pre,a=surface(before,ix[active])
    post,b=surface(after,ix[active])
    return dict(moveMm=float(displacement.max()*1000),normalTurnsOver90=int(((pre*post).sum(axis=1)<0).sum()),
                areaPct=float(100*(b.sum()/a.sum()-1)))


def render(sex,previous,current,ix,clip='capture',center=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=12
    scene.cycles.max_bounces=2
    scene.cycles.use_denoising=True
    scene.render.resolution_x=680
    scene.render.resolution_y=450
    scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.34,.39,.43)
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    cam.data.type='ORTHO'
    cam.data.ortho_scale=.49 if sex=='M' else .46
    focus=Vector((-.01,.05,.92 if sex=='M' else .86))
    side=-1
    if center:
        x,y,z=center
        focus=Vector((x,-z,y))
        cam.data.ortho_scale=.40
        side=-1 if x<0 else 1
    cam.location=focus+Vector((side*1.5,2 if not center or center[2]<0 else -2,.20))
    if clip=='walk-rear':
        focus=Vector((0,-float(current[0][:,2].mean()),.80 if sex=='M' else .73))
        cam.location=focus+Vector((0,-5.4,1.2))
        cam.data.ortho_scale=.47
    cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler()
    for xyz,power in [((-2,2,3),125),((2,1,2),60),((0,-1,2),45)]:
        bpy.ops.object.light_add(type='AREA',location=xyz)
        lamp=bpy.context.object
        lamp.data.energy=power
        lamp.data.size=1.6
        lamp.rotation_euler=(focus-lamp.location).to_track_quat('-Z','Y').to_euler()
    for group,points in [('before',previous),('after',current)]:
        if not points:continue
        for o in scene.objects:
            if o.type=='MESH':o.hide_render=True
        for p,f,col in zip(points,ix,[(.88,.86,.81,1),(.038,.065,.125,1),(.74,.41,.25,1)]):
            me=bpy.data.meshes.new(group)
            me.from_pydata((p[:,[0,2,1]]*np.array([1,-1,1])).tolist(),[],f.tolist())
            obj=bpy.data.objects.new(group,me)
            scene.collection.objects.link(obj)
            mat=bpy.data.materials.new(group)
            if not mat.node_tree:mat.use_nodes=True
            mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=col
            me.materials.append(mat)
            for poly in me.polygons:poly.use_smooth=True
        suffix=group if clip=='capture' else f'{clip}-{group}' if clip=='walk-rear' else clip
        scene.render.filepath=str(PICTURES/f'{sex}-{suffix}.png')
        bpy.ops.render.render(write_still=True)


def main():
    stream=sys.stdin.buffer
    meta=json.loads(stream.readline())
    records=[]
    pictures={}
    walk={}
    worst={}
    for line in stream:
        sample=json.loads(line)
        if 'indices' in sample:
            sex=sample['sex']
            ix=[unpack(a,'<u4') for a in sample['indices']]
            rest=[unpack(a) for a in sample['rest']]
            for p,f in zip(rest,ix):assert len(f)>0 and f.max()<len(p)
            # Exclude the intentional sewn-in sleeve overlap at the shoulder and upper arm.
            distal=ix[2][rest[2][ix[2],1].max(axis=1)<1.065]
            assert len(distal)>100
            continue
        p=[unpack(a) for a in sample['points']]
        assert all(a.shape==b.shape for a,b in zip(p,rest))
        arm=tree(p[2],distal)
        hits,centers=collisions(p,ix,arm)
        r=dict(sex=sex,clip=sample['clip'],frame=sample['i'],hip=sample['hip'],current=hits,centers=centers)
        if meta.get('transitions'):
            r['pelvisY']=sample['pelvisY']
        previous=None
        if sample.get('previous'):
            previous=[unpack(a) for a in sample['previous']]
            r['previous']=collisions(previous,ix,arm)[0]
            r['deformation']=[deformation(a,b,f) for a,b,f in zip(previous,p,ix)]
        if sample['clip']=='capture' and sample['i']==37:
            pictures[sex]=(previous,p,ix)
        if sample['clip']=='walk' and sample['i']==(0 if sex=='M' else 30):
            walk[sex]=(previous,p[:2],ix)
        if sample['clip']!='capture' and centers:
            pair=max(hits,key=hits.get)
            key=(sex,sample['clip'])
            if key not in worst or hits[pair]>worst[key][0]:
                worst[key]=(hits[pair],r['frame'],pair,p,ix,centers[pair])
        records.append(r)
    if meta.get('transitions'):
        spec=meta['transitions']
        expected={(s,f'{a}-{b}/{fps}/{phase}'):round(fps*seconds)
                  for s in 'MF' for a,b,seconds in spec['cases'] for fps in spec['rates'] for phase in spec['phases']}
        observed={}
        for r in records:
            key=r['sex'],r['clip']
            assert r['frame']==observed.get(key,0)
            observed[key]=r['frame']+1
        assert expected==observed
        hits=[r for r in records if any(n>LIMITS[k] for k,n in r['current'].items())]
        totals={k:sum(r['current'][k]>0 for r in records) for k in LIMITS}
        min_height=min(r['pelvisY'] for r in records if r['clip'].startswith('Idle-Walk/'))
        print('Transition frames',len(records),totals,'minimum start height',min_height,flush=True)
        (OUT/'transitions.json').write_text(json.dumps(dict(**meta,frames=len(records),cases=len(expected),
            minStartHeight=min_height,totals=totals,hits=hits),indent=2,allow_nan=False)+'\n',encoding='utf8')
        assert min_height>.70, 'Hip collapse on the first step'
        assert not hits, hits[:2]
        return
    assert set(pictures)=={'M','F'}
    summary={}
    for sex in 'MF':
        for clip in ['capture','idle','walk','run','sprint']:
            frames=[r for r in records if r['sex']==sex and r['clip']==clip]
            assert len(frames)>=3
            sums={stage:{key:sum(f[stage][key] for f in frames) for key in frames[0][stage]}
                  for stage in ['previous','current'] if stage in frames[0]}
            summary[sex+'-'+clip]=dict(frames=len(frames),**sums)
            print(sex,clip,len(frames),sums,flush=True)
    name='comparison' if meta.get('before') else 'current'
    if meta.get('fullIdle'):
        name+='-full-idle'
        assert meta['idleFrames']>=360 and all(summary[s+'-idle']['frames']==meta['idleFrames'] for s in 'MF')
    peaks={sex+'-'+clip:dict(frame=v[1],pair=v[2],count=v[0]) for (sex,clip),v in worst.items()}
    (OUT/(name+'.json')).write_text(json.dumps(dict(**meta,summary=summary,peaks=peaks,records=records),indent=2,allow_nan=False)+'\n',encoding='utf8')
    if meta['render']:
        PICTURES.mkdir(parents=True,exist_ok=True)
        for sex,inputs in pictures.items():render(sex,*inputs)
        for sex,inputs in walk.items():render(sex,*inputs,clip='walk-rear')
        for (sex,clip),(_,_,_,p,ix,center) in worst.items():render(sex,None,p,ix,clip,center)
    # The reference bind pose has straight arms. Every animated frame must keep to the limits.
    for r in records:
        if r['clip']=='capture' and r['frame']==0:
            continue
        assert all(n<=LIMITS[k] for k,n in r['current'].items()), (
            'Clothes cut into each other',r['sex'],r['clip'],r['frame'],r['current'])
    if meta.get('before'):
        assert all(summary[s+'-run']['previous']['waist']>0 for s in 'MF'), 'Missing baseline overlap'


main()
