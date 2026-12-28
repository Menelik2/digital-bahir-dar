"""Align one upright, reviewed facade GLB to the walk grid. Uses the standard library."""
import argparse
import json
import math
from pathlib import Path
import struct

def fit(points):
    # Horizontal similarity for a levelled Y-up mesh. GPS targets use geo3d's projection.
    if len(points) < 3:
        raise ValueError('Use at least three measured control points')
    pairs = []
    for x, z, lat, lon in points:
        source = complex(x, z)
        target = complex((lon-37.3908)*111320*math.cos(math.radians(11.5936)), (11.5936-lat)*111320)
        if not (math.isfinite(abs(source)) and math.isfinite(abs(target))):
            raise ValueError('Non-finite coordinates')
        pairs.append((source, target))
    cx, cy = (sum(col)/len(pairs) for col in zip(*pairs))
    spread = sum(abs(x-cx)**2 for x, _ in pairs)
    if spread < 1e-8:
        raise ValueError('Control points coincide')
    r = sum((x-cx).conjugate()*(y-cy) for x, y in pairs)/spread
    offset = cy-r*cx
    errors = [abs(x*r+offset-y) for x, y in pairs]
    if not 0.001 < abs(r) < 1000 or max(errors) > 1:
        raise ValueError('Check orientation, units and controls. Maximum error must be <= 1 m.')
    return r, offset, max(errors)

def align(raw, controls, cell):
    i,j = map(int, cell.split('_'))
    if cell != f'{i}_{j}':
        raise ValueError('Invalid cell key')
    magic, version, size, length, kind = struct.unpack_from('<4sIII4s',raw)
    if (magic,version,size,kind) != (b'glTF',2,len(raw),b'JSON') or size > 3000000:
        raise ValueError('Expected GLB 2.0 under 3 MB')
    doc = json.loads(raw[20:20+length])
    if any('uri' in item for k in ['buffers','images'] for item in doc.get(k,[])):
        raise ValueError('Use embedded textures and buffers')
    if doc.get('animations') or doc.get('extensionsRequired') or len(doc['scenes']) != 1:
        raise ValueError('Export one static scene without required extensions')
    r, t, error = fit(controls)
    t -= complex(i*256,j*256)
    a,b = r.real,r.imag
    root = doc['scenes'][0]
    # glTF matrices are column-major. Model ground must already be Y=0.
    matrix = [a,0,b,0, 0,abs(r),0,0, -b,0,a,0, t.real,0,t.imag,1]
    doc['nodes'].append(dict(children=root['nodes'],matrix=matrix))
    root['nodes'] = [len(doc['nodes'])-1]
    meta = json.dumps(doc,separators=(',',':'),allow_nan=False).encode()
    meta += b' '*(-len(meta)%4)
    tail = raw[20+length:]
    total = 20+len(meta)+len(tail)
    if total > 3000000:
        raise ValueError('Reduce model size')
    print(f'Scale {abs(r):.5f}, max control residual {error:.3f} m')
    return struct.pack('<4sIII4s',magic,2,total,len(meta),kind)+meta+tail

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('mesh',type=Path)
    p.add_argument('controls',type=Path,help='JSON rows [modelX,modelZ,latitude,longitude]')
    p.add_argument('--cell',required=True)
    p.add_argument('--out',required=True,type=Path)
    args=p.parse_args()
    index=json.loads((Path(__file__).resolve().parents[1]/'public/walk/v1/index.json').read_text())
    if args.cell not in index['keys']:
        p.error('Cell is outside this walk dataset')
    data=align(args.mesh.read_bytes(),json.loads(args.controls.read_text()),args.cell)
    args.out.mkdir(parents=True,exist_ok=True)
    with (args.out/(args.cell+'.glb')).open('xb') as f:
        f.write(data)
