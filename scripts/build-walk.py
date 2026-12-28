"""Build street tiles from a regional .osm.pbf. Only the offline builder needs osmium."""
import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

import osmium

LAT, LNG, SIZE = 11.5936, 37.3908, 256
EAST = 111320 * math.cos(math.radians(LAT))
WIDTH = dict(primary=12, secondary=10, tertiary=8, residential=6, unclassified=6,
             pedestrian=5, living_street=5, service=4, trunk=13, primary_link=6,
             secondary_link=6, tertiary_link=5, footway=2, path=2, track=3, cycleway=2)

def metric(value, default, limit):
    try:
        n = float(value.rstrip('m '))
        return n if 0 < n <= limit else default
    except (ValueError, AttributeError):
        return default

def build(source, dest, radius):
    cells = defaultdict(lambda: {'blocks': [], 'roads': []})
    counts = {'blocks': 0, 'roads': 0}

    def emit(kind, item, points, margin):
        xs, zs = zip(*points)
        def span(values):
            return range(max(-radius, math.floor((min(values)-margin)/SIZE)),
                         min(radius, math.floor((max(values)+margin)/SIZE)+1))
        included = False
        for x in span(xs):
            for z in span(zs):
                cells[f'{x}_{z}'][kind].append(item)
                included = True
        counts[kind] += int(included)

    reader = (osmium.FileProcessor(str(source)).with_locations()
              .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
              .with_filter(osmium.filter.KeyFilter('building', 'highway')))
    for w in reader:
        if len(w.nodes) < 2 or not w.nodes[0].location.valid():
            continue
        # Include a buffer for ways entering from outside the requested district.
        p = w.nodes[0]
        if max(abs((p.lat-LAT)*111320), abs((p.lon-LNG)*EAST)) > SIZE*radius + 20000:
            continue
        if any(not n.location.valid() for n in w.nodes):
            continue
        pts = [(round((n.lon-LNG)*EAST, 2), round((LAT-n.lat)*111320, 2)) for n in w.nodes]
        tags = w.tags
        if tags.get('building') not in (None, 'no', 'roof', 'construction'):
            if len(pts) < 4 or pts[0] != pts[-1]:
                continue
            ring = pts[:-1]
            levels = metric(tags.get('building:levels'), 1 + w.id % 3, 40)
            h = metric(tags.get('height'), round(3.25*levels, 2), 160)
            emit('blocks', [w.id, h, ring], ring, 1)
        elif (tags.get('highway') in WIDTH and tags.get('area') != 'yes'
              and tags.get('access') not in ('private', 'no') and tags.get('tunnel') != 'yes'):
            width = WIDTH[tags['highway']]
            if tags.get('oneway') == 'yes':
                width = min(width, 7)
            width = metric(tags.get('width'), width, 26)
            name = tags.get('name:en') or tags.get('name') or ''
            for i, (a, b) in enumerate(zip(pts, pts[1:])):
                if math.dist(a, b) >= .25:
                    emit('roads', [f'{w.id}.{i}', width, a, b, name], [a, b], width/2 + 12)

    if not cells:
        raise ValueError('No data near Bahir Dar')
    dest.mkdir(parents=True, exist_ok=True)
    def write(key, data):
        (dest / (key + '.json')).write_text(json.dumps(data, separators=(',', ':'), ensure_ascii=False)+'\n')
    for k, cell in cells.items():
        write(k, cell)
    write('index', dict(version=1, origin=[LAT, LNG], size=SIZE, keys=sorted(cells), models=[],
                        attribution='© OpenStreetMap contributors', license='https://opendatacommons.org/licenses/odbl/1-0/',
                        snapshot=reader.header.get('osmosis_replication_timestamp'), **counts))
    print(len(cells), 'tiles', counts)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('dest', type=Path)
    parser.add_argument('--radius', type=int, default=20, help='half span in tiles')
    args = parser.parse_args()
    build(args.source, args.dest, args.radius)
