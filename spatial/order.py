"""Order SEED's painter noise previews in a cyclic path. Requires Pillow."""
import json
from math import dist, sqrt
from pathlib import Path
from statistics import mean, pstdev

from PIL import Image, ImageChops, ImageDraw, ImageStat

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
PREVIEWS = ROOT / 'src/gallery/previews'


def descriptors(image):
    gray = image.convert('L')
    hist = image.histogram()
    colors = [sqrt(sum(hist[i:i+16]) / (image.width * image.height))
              for i in range(0, len(hist), 16)]
    pattern = list(image.resize((5, 5), Image.Resampling.BOX).tobytes())
    stats = ImageStat.Stat(gray)
    # Difference energy between successive resolutions isolates frequency bands.
    texture = []
    for edge in (128, 64, 32, 16, 8):
        low = gray.resize((edge, edge), Image.Resampling.BOX)
        texture.extend(ImageStat.Stat(ImageChops.difference(gray, low.resize(gray.size))).rms)
        gray = low
    return colors, pattern, stats.mean + stats.stddev, texture


def normalize(rows):
    columns = []
    for group, weight in zip(zip(*rows), (0.38, 0.34, 0.12, 0.16)):
        for values in zip(*group):
            center, scale = mean(values), pstdev(values)
            if scale:
                columns.append([(x-center) / scale * sqrt(weight / len(group[0])) for x in values])
    return list(zip(*columns))


def cycle(d):
    n = len(d)
    def cost(path):
        return sum(d[path[i-1]][j] for i, j in enumerate(path)) / n

    def greedy(first):
        left = set(range(n)) - {first}
        path = [first]
        while left:
            j = min(left, key=lambda k: (d[path[-1]][k], k))
            left.remove(j)
            path.append(j)
        return path

    path = min(map(greedy, range(n)), key=cost)
    # Two-opt includes the last-to-first edge because the rooms loop.
    while True:
        delta, i, j = min(
            (d[a][c]+d[b][e]-d[a][b]-d[c][e], i, j)
            for i in range(1, n-1) for j in range(i+1, n)
            for a, b, c, e in [(path[i-1], path[i], path[j], path[(j+1) % n])]
        )
        if delta >= -1e-10:
            break
        path[i:j+1] = reversed(path[i:j+1])
    print(f'Mean distance: manifest {cost(range(n)):.3f}, ordered {cost(path):.3f}')
    return path


def main():
    data = json.loads((ROOT / 'public/production/GEN/Videos/manifest.json').read_text())
    names = [c['id'] for c in data['sequences']
             if c['enabled'] and c['provenance']['collection'] == 'pintores-img']
    images = [Image.open(PREVIEWS / (name + '.jpg')).convert('RGB') for name in names]
    features = normalize(list(map(descriptors, images)))
    path = cycle([[dist(a, b) for a in features] for b in features])
    sheet = Image.new('RGB', (10*112, ((len(path)+9)//10)*128), '#f5f4ef')
    draw = ImageDraw.Draw(sheet)
    for i, idx in enumerate(path):
        x, y = i % 10 * 112 + 4, i // 10 * 128 + 4
        sheet.paste(images[idx].resize((104, 104)), (x, y))
        draw.text((x, y+105), f'{i+1:03}  {names[idx].removeprefix("pintores-img-")}', fill='#222222')
    sheet.save(HERE / 'noise-order.jpg', quality=95)
    (HERE / 'noise-order.json').write_text(json.dumps([names[i] for i in path], indent=2)+'\n')


if __name__ == '__main__':
    main()
