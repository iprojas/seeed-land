"""Stage the spatial gallery at the Worker root using the existing R2 video keys."""
import json
from pathlib import Path
from shutil import copyfile, rmtree
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / '.spatial-assets'
MEDIA = ROOT / 'public/production'
GALLERY = ROOT / 'spatial'


def package(out):
    def copy(source, name):
        dest = out / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        copyfile(source, dest)

    for name in ('index.html', 'style.css', 'noise-order.json'):
        copy(GALLERY / name, name)
    for source in [*GALLERY.glob('*.js'), *GALLERY.glob('seed/*.js')]:
        dest = out / source.relative_to(GALLERY)
        dest.parent.mkdir(exist_ok=True)
        # Locally the media tree is nested under public/production. The live
        # Worker serves the same /GEN/Videos keys directly at the origin.
        dest.write_text(source.read_text().replace('../public/production', ''))

    for name in ('LICENSE', 'css/panel.css', 'js/gsap.min.js', 'js/lenis.min.js',
                 'js/three.core.min.js', 'js/three.webgpu.min.js', 'js/panel.js',
                 'js/scene.js', 'js/spring.js', 'js/utils.js', 'js/view.js'):
        path = Path('DepthScrollEffects-main') / name
        copy(ROOT / path, path)
    for name in ('LICENSE.md', 'AlphaLyrae-Medium.woff2', 'metal.wav', 'dust.wav'):
        path = Path('src/gallery/material') / name
        copy(ROOT / path, path)

    manifest = Path('GEN/Videos/manifest.json')
    data = json.loads((MEDIA / manifest).read_text())
    rows = [c for c in data['sequences'] if c['enabled'] and c['provenance']['collection'] == 'pintores-img']
    if {c['id'] for c in rows} != set(json.loads((GALLERY / 'noise-order.json').read_text())):
        raise ValueError('Painter catalogue and noise order disagree')
    for clip in rows:
        image = Path('src/gallery/previews') / (clip['id'] + '.jpg')
        copy(ROOT / image, image)
        frame = Path(clip['finalFrame'].lstrip('/'))
        copy(MEDIA / frame, frame)
    data['sequences'] = rows
    (out / manifest).write_text(json.dumps(data, separators=(',', ':')))
    print(f'Staged {len(rows)} works with static previews and stills.')


if __name__ == '__main__':
    with TemporaryDirectory(dir=ROOT) as tmp:
        staged = Path(tmp) / 'site'
        package(staged)
        if TARGET.exists():
            rmtree(TARGET)
        staged.rename(TARGET)
