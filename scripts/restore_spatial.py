"""Restore published dependencies and media into a clean checkout without overwriting originals."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryFile
from urllib.request import Request, urlopen
from shutil import copyfileobj

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://seeed-land.rojas-ip.workers.dev/'
LOCK = ROOT / 'scripts/spatial-assets.json'


def local(key):
    path = ROOT / ('public/production' if key.startswith('GEN/') else '') / key
    if not path.resolve().is_relative_to(ROOT):
        raise ValueError(key)
    return path


def restore(pair):
    key, digest = pair
    dest = local(key)
    if dest.exists():
        if sha256(dest.read_bytes()).hexdigest() != digest:
            raise ValueError(f'Local file differs. Use a clean clone to restore {key}')
        return
    req = Request(ORIGIN + key, headers={'User-Agent': 'SEED-Gallery-Deployment/1.0'})
    with TemporaryFile() as tmp, urlopen(req, timeout=90) as response:
        checksum = sha256()
        while chunk := response.read(262144):
            checksum.update(chunk)
            tmp.write(chunk)
        if checksum.hexdigest() != digest:
            raise ValueError(f'Unexpected published content for {key}')
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp.seek(0)
        with dest.open('xb') as out:
            copyfileobj(tmp, out)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--videos', action='store_true', help='Also download the 106 MP4s (2.19 GB)')
    args = parser.parse_args()
    files = json.loads(LOCK.read_text())
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(restore, files.items()))
        if args.videos:
            rows = json.loads(local('GEN/Videos/manifest.json').read_text())['sequences']
            list(pool.map(restore, ((c['sources'][0]['src'].lstrip('/'), c['sha256']) for c in rows)))
    print('Verified published assets.')


if __name__ == '__main__':
    main()
