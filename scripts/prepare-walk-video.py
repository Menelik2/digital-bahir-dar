"""Sample a permitted local clip into a new, private reconstruction workspace."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('clip', type=Path)
parser.add_argument('work', type=Path)
parser.add_argument('--permission-record', required=True, help='Private rights ledger reference')
parser.add_argument('--fps', type=int, choices=range(1, 11), default=3)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
src, dest = args.clip.resolve(strict=True), args.work.resolve()
if not src.is_file() or not args.permission_record.strip():
    parser.error('Provide a local file and a permission record')
if src.is_relative_to(root) or dest.is_relative_to(root):
    parser.error('Keep recordings and private workspaces outside the web repository')
dest.mkdir(parents=True, exist_ok=False, mode=0o700)
frames = dest / 'images'
frames.mkdir()
digest = hashlib.sha256()
with src.open('rb') as f:
    for chunk in iter(lambda: f.read(1048576), b''):
        digest.update(chunk)
subprocess.run(['ffmpeg','-nostdin','-v','error','-n','-protocol_whitelist','file',
                '-i',str(src),'-map','0:v:0','-an','-sn','-dn','-map_metadata','-1',
                '-vf',f'fps={args.fps}','-q:v','2',str(frames/'%07d.jpg')], check=True)
count = len(list(frames.glob('*.jpg')))
if not count:
    raise SystemExit('No frames. Check clip length.')
(dest/'private.json').write_text(json.dumps(dict(source=src.name,sha256=digest.hexdigest(),
    permission=args.permission_record, sampled_fps=args.fps, frames=count,
    stage='private-unreviewed'), indent=2))
print(count, 'private frames. Review quality and redact before reconstruction.')
