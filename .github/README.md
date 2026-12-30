# SEED — Spatial Gallery

[Enter the gallery](https://seeed.land/)

Walk through nested rooms of noise. Select a square to watch an image emerge. Leave at any point and the wall retains that moment. Return to the same work to continue.

The gallery runs in the browser with native JavaScript modules, Three.js, GSAP, Lenis and Web Audio. The architecture adapts [Codrops Depth Scroll Effects](https://github.com/codrops/DepthScrollEffects), Variation 09.

## Local preview

From a fresh clone, use Python 3.10 or later. No npm install or frontend build is required.

```sh
python3 scripts/restore_spatial.py
python3 spatial/serve.py
```

Open [the local gallery](http://127.0.0.1:8439/spatial/). The initial download restores the published libraries, notices, typography, sound, previews, stills and manifest. For audiovisual playback, run the following command once in the repository root. It downloads about 2.19 GB of video.

```sh
python3 scripts/restore_spatial.py --videos
```

Scroll to travel, click or tap to enter and leave, and press E for settings. Add `?webgl` to test the WebGL fallback. Progress lives in this browser on this origin.

See the [implementation and deployment notes](../spatial/README.md) and [maintenance instructions](../AGENTS.md). Third-party components retain their own terms, including the Codrops MIT notice and Alpha Lyrae font license. Public access does not grant additional rights to the artwork, recordings or dependencies.
