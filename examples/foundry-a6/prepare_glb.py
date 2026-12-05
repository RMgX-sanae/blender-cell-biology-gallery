"""Batch rigid parts in joint-local coordinates. Keep the original skin on the flexible looms."""
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path
import numpy as np

def transform(node):
    if 'matrix' in node:
        return np.array(node['matrix']).reshape(4,4).T
    x,y,z,w = node.get('rotation',(0,0,0,1))
    r = np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
                  [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
                  [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
    m=np.eye(4);m[:3,:3]=r*np.array(node.get('scale',(1,1,1)));m[:3,3]=node.get('translation',(0,0,0))
    return m

def prepare(source, dest):
    data=Path(source).read_bytes()
    length=struct.unpack_from('<I',data,12)[0]
    meta=json.loads(data[20:20+length]);binary=bytearray(data[28+length:])
    nodes,meshes,views,accessors,mats=[meta[k] for k in ('nodes','meshes','bufferViews','accessors','materials')]
    types={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'}
    dims={'SCALAR':1,'VEC3':3,'VEC4':4}
    def read(i):
        a=accessors[i];v=views[a['bufferView']]
        dtype=np.dtype(types[a['componentType']]);width=dims[a['type']]
        offset=a.get('byteOffset',0)+v.get('byteOffset',0)
        return np.ndarray((a['count'],width),dtype,buffer=binary,offset=offset,
                          strides=(v.get('byteStride',width*dtype.itemsize),dtype.itemsize))
    def put(values, kind, component):
        flat=np.ascontiguousarray(values,dtype=types[component]);offset=len(binary)
        binary.extend(flat.tobytes());binary.extend(b'\0'*(-len(binary)%4))
        views.append({'buffer':0,'byteOffset':offset,'byteLength':flat.nbytes})
        a={'bufferView':len(views)-1,'componentType':component,'count':len(flat),'type':kind}
        if kind=='VEC3':a.update(min=flat.min(axis=0).tolist(),max=flat.max(axis=0).tolist())
        if component==5121:a['normalized']=True
        accessors.append(a);return len(accessors)-1
    moving={c['target']['node'] for a in meta.get('animations',[]) for c in a['channels']}
    anchors=moving | {i for s in meta['skins'] for i in s['joints']} | set(meta['scenes'][0]['nodes'])
    buckets=defaultdict(list)
    palettes={}
    for i,mat in enumerate(mats[:]):
        p=mat.get('pbrMetallicRoughness',{})
        metal=p.get('metallicFactor',1);rough=p.get('roughnessFactor',1)
        enamel='blue enamel' in mat['name']
        key=(.27,.32) if enamel else (.86,.26) if metal>=.5 and rough<.35 else (.7,.43) if metal>=.5 else (.12,.53)
        if key not in palettes:
            palettes[key]=len(mats)
            mats.append({'name':'A6 finish %s'%len(palettes),'pbrMetallicRoughness':{'metallicFactor':key[0],'roughnessFactor':key[1]}})
        mat['_batch']=(palettes[key],p.get('baseColorFactor',[1,1,1,1])[:3])
    def walk(i,anchor,m):
        n=nodes[i];m=m@transform(n)
        if i in anchors:anchor=i;m=np.eye(4)
        if 'mesh' in n and 'skin' not in n:
            entry=meshes[n.pop('mesh')]
            for p in entry['primitives']:
                att=p['attributes'];a=read(att['POSITION']);normal=read(att['NORMAL'])
                pos=(a@m[:3,:3].T+m[:3,3]).astype('f4')
                normal=(normal@np.linalg.inv(m[:3,:3])).astype('f4')
                normal/=np.maximum(1e-10,np.linalg.norm(normal,axis=1,keepdims=True))
                idx=read(p['indices']).reshape(-1,3).astype('u4')
                if np.linalg.det(m[:3,:3])<0:idx=idx[:,::-1]
                mat,color=mats[p['material']]['_batch']
                rgba=np.full((len(pos),4),255,dtype='u1');rgba[:,:3]=np.rint(np.array(color)*255)
                buckets[anchor,mat].append((pos,normal,rgba,idx))
        for child in n.get('children',[]):walk(child,anchor,m)
    for root in meta['scenes'][0]['nodes']:walk(root,root,np.eye(4))
    for (anchor,mat),chunks in buckets.items():
        offset=0;indices=[]
        for p,n,c,idx in chunks:indices.append(idx+offset);offset+=len(p)
        pos,norm,colors=[np.concatenate([chunk[k] for chunk in chunks]) for k in range(3)]
        attrs={'POSITION':put(pos,'VEC3',5126),'NORMAL':put(norm,'VEC3',5126),'COLOR_0':put(colors,'VEC4',5121)}
        prim={'attributes':attrs,'indices':put(np.concatenate(indices).ravel(),'SCALAR',5125),'material':mat}
        meshes.append({'primitives':[prim]});nodes[anchor].setdefault('children',[]).append(len(nodes))
        nodes.append({'mesh':len(meshes)-1})
    for i,node in enumerate(nodes):
        if i not in moving and node.get('name') not in {'HallSocket','HallPadL','HallPadR'}:node.pop('name',None)
        node.pop('extras',None)
    for mesh in meshes:mesh.pop('name',None);mesh.pop('extras',None)
    for mat in mats:mat.pop('_batch',None)
    meta['buffers'][0]['byteLength']=len(binary)
    chunk=json.dumps(meta,separators=(',',':')).encode();chunk+=b' '*(-len(chunk)%4)
    Path(dest).write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(chunk)+len(binary),len(chunk),b'JSON')+
                           chunk+struct.pack('<I4s',len(binary),b'BIN\0')+binary)

if __name__=='__main__':prepare(*sys.argv[1:3])
