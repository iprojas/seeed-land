"""Extract painter stills with FFmpeg and update the local production catalogue."""
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'public/production'
MANIFEST = ROOT / 'GEN/Videos/manifest.json'


def extract(clip):
    source = ROOT / clip['sources'][0]['src'].lstrip('/')
    seed = str(clip['provenance']['seed'])
    if not seed.isdecimal() or ROOT not in source.resolve().parents:
        raise ValueError(clip['id'])
    target = source.with_name(f'final-{seed}.webp')
    if not target.exists() or target.stat().st_mtime_ns < source.stat().st_mtime_ns:
        # Reverse only the decoded tail so the first output is the last presented frame.
        temp = target.with_suffix('.tmp.webp')
        try:
            subprocess.run([
                'ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-threads', '2',
                '-sseof', '-1', '-i', str(source), '-map', '0:v:0', '-vf', 'reverse',
                '-frames:v', '1', '-c:v', 'libwebp', '-quality', '93', str(temp),
            ], check=True)
            if not temp.stat().st_size:
                raise ValueError(f'No frame for {seed}')
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)
    clip['finalFrame'] = '/' + target.relative_to(ROOT).as_posix()


if __name__ == '__main__':
    data = json.loads(MANIFEST.read_text())
    clips = [c for c in data['sequences'] if c['enabled'] and c['provenance']['collection'] == 'pintores-img']
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(extract, clips))
    result = json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n'
    if result != MANIFEST.read_text():
        temp = MANIFEST.with_suffix('.tmp')
        temp.write_text(result)
        temp.replace(MANIFEST)
    print(f'{len(clips)} painter frames indexed')
