# SEED — Spatial Gallery

Serve the seed-travel root. The prototype uses sibling directories for modules and media.

```sh
python3 spatial/serve.py
```

Open [the spatial gallery](http://127.0.0.1:8439/spatial/) or [force WebGL](http://127.0.0.1:8439/spatial/?webgl). No install or build is needed. Use an HTTP server that supports byte ranges for reliable MP4 seeking. The included local server does so. Keep the same hostname and port to access existing browser storage.

Scroll or use the arrow and page keys. Tap a picture or press Enter to approach a visible work. Playback starts automatically once the camera locks and the clip is ready. Click or tap anywhere, scroll, swipe vertically or press Escape to return. The sound icon toggles audio and also returns to the gallery. After the first return, scroll in either direction. Fullscreen texts occupy intervals 0–1, 2–3 and 5–6 rooms from that return. Only visible texts block selection. Visiting another artwork in a gap preserves the reading origin. The introduction runs once per tab session. Artwork progress persists across browser sessions.

## Spatial settings

Press **E** to open or close the original demo panel. The URL fragment saves edits. Reset restores the defaults.

- S sets the square edge to 13% of the reference span by default. The span is the viewport width capped at 1.8 times the viewport height. Every length scales with that single reference.
- G and M are multiples of S. The initial gap is 0.15 S and the perimeter margin is 0.25 S.
- N sets the side wall column count from 10 to 36, initially 36. The horizontal camera field of view starts at 72 degrees.
- Max darkness starts at 92%. The camera leaves the surrounding room lit during the approach. A black layer behind the opaque artwork follows the ratio of media time to duration. The original 40-second MP4s retain their encoded timing. Each selection uses a fixed playback rate, calculated from the number of other distinct seeds encountered. The first discovery takes 40 seconds. Smoothstep shortens the full duration to 20 seconds by the twentieth. Edit settings.pace in settings.js to tune both durations, the threshold (19 other seeds) or the curve.

Only the entrance room carries the static SEED inscription. A single Alpha Lyrae ss01 mask spans 93% of the floor width and 49% of its depth. The floor mixes neutral gray (#737373) at 30% before lighting. The mask stays allocated when the room slot is recycled.

The default depth is 42.45 S, twice the previous 21.225 S. Each side wall has 36 columns and equal end margins of 0.6 S. The width, height, doorway, artwork size and gaps are unchanged.

The five-column back wall and both side walls share two row centres. The bottom centre position is an opening one square wide extending from the floor to the top of the lower row. The camera walks at 70% of the opening height, with lens shift keeping the back wall centred at rest.

## Arrival and sound

After preloading and shader compilation, a fresh GSAP tick starts the nine-second retreat from room +1 to room 0 with the Variation 09 expo.inOut curve. During the retreat only, the traversed floor shares the entrance mask. It recedes through the doorway before the normal entrance floor comes into view. Edit settings.arrival in settings.js. Reduced motion skips this silent opening.

The first selection enables the existing Web Audio context. Two filtered layers share a single crossfaded loop derived from metal.wav. Their level and cutoff follow the walk spring velocity and eased approach or return. The original artwork bus takes over during playback. Both paths share the reverb, compressor, mute and master. Tune rates, loop overlap, gains, cutoff frequencies, movement response and fades in seed/controller.js under gallery.

## Returning to the wall

The viewer blends noise into the video linearly over the first 3.5 seconds of media time (blendSeconds). Leaving pauses the single player, composites the noise and video at the paused timestamp, and updates every matching wall picture. On the next visit the viewer seeks before playback. Title and artist are visible throughout. At completion the technical metadata appears together for seven seconds (finalHoldMs) before the automatic return. Selecting a completed work shows the final still and full label again.

Each localStorage key `spatial.work.<seed>` records the seed, playback position in seconds, completion flag, cached image reference and last update in milliseconds. These keys form the discovery set. The first playing event counts a discovery. Room locations and camera positions are never stored. Intermediate WebP blobs live in the seed-spatial IndexedDB database, one entry per seed. Checkpoints run every two seconds of media time, on hiding the page, and on exit. If a saved blob is missing or stale, the gallery seeks to the saved time when the picture is in view. It processes one repair at a time, yielding the player to any visitor selection.

Completed works use finalFrame from the catalogue. The viewer preloads that WebP during the last two media seconds and releases the video on completion. Clearing browser site data resets progress. When storage is disabled the current page can still retain frames in memory.

Run `python3 spatial/extract-frames.py` from the project root with FFmpeg and libwebp installed to refresh the stills. The batch skips existing up-to-date outputs, decodes the final second in reverse presentation order and writes the last displayed frame at native dimensions beside each painter MP4. It updates finalFrame in public/production/GEN/Videos/manifest.json after all jobs succeed.

## Noise sequence

Run `/usr/bin/python3 spatial/order.py` from the project root with Pillow available to regenerate [noise-order.json](noise-order.json) and the [contact sheet](noise-order.jpg). Read the sheet left to right, top to bottom. The script only reads the painter entries in the production manifest and their static noise previews. It standardises colour histograms, 5 × 5 colour samples, luminance and contrast, and multiscale texture energy. It compares nearest-neighbour paths from every start and applies cyclic two-opt. The JSON lists clip IDs, so the original manifest remains authoritative for seed, metadata and video. The browser uses the precomputed JSON directly.

## Implementation

- gallery.js adapts Codrops Depth Scroll Effects, Variation 09, under its [MIT license](../DepthScrollEffects-main/LICENSE). It keeps the shared scene, view, springs, lighting and eight recycled slots. hang.js computes the entire room from the square module. Each room has nine back-wall works plus four times N side-wall works, giving 153 at the defaults. The 106-work sequence wraps within each room, with repeated works sharing their saved seed state.
- The picture index follows the absolute room number times the current picture count, plus the position along the walls, wrapped across the catalogue. Room slots rebind textures when recycled. If the viewport changes during focus, the active work anchors the sequence to the closest position in the same section.
- main.js handles Lenis, hit testing against pictures and walls, and reversible camera travel. The walk and pointer springs stop at the displayed pose. The lens is fitted to the measured artwork button before the HTML layer fades in. The room renderer rests during focus except on resize.
- viewer.js connects one muted MP4 element to SEED's independent Web Audio engine. The native modules in seed/ are JavaScript adaptations of the TypeScript in src/gallery. They share the original previews, font and WAVs by path. Keep these adapters in sync manually if the original changes.
- The manifest filter uses enabled pintores-img clips. The current set includes 28 Dalí, 26 Klimt, 26 Magritte and 26 Picasso works. All 106 small noise previews load before the first draw. Video is requested for selection or missing-frame recovery. Only selection activates audio. A much larger catalogue would benefit from streaming previews by room.
- settings.js controls architecture, columns, gaps, camera movement, gesture tolerance and rooms per text. alignAt reserves the final part of the approach for the crossfade. style.css sets the responsive artwork size and typography. seed/controller.js holds the original sound parameters.
- Append [title, paragraph, optionalImage] entries to intro.js, with optionalImage shaped as {src, alt}. Each successive gap grows by one room. Reduced motion skips camera travel, pointer following and spring interpolation.

The gallery uses a gentler pointer turn. The original gallery's collection selector and sharing controls are outside this prototype.

## Cloudflare homepage

The independent `seeed-land` Worker serves this directory's index at the origin root. The original `seed` Worker and its deployment config remain separate. Both Workers use the existing `seed-gallery-media` R2 bucket for MP4 range requests. The spatial package includes only the painter manifest, previews, final WebPs, application files and required dependencies. It never uploads videos.

From the repository root, stage and deploy with the spatial config.

```sh
python3 scripts/package_spatial.py
npx wrangler deploy --config wrangler.spatial.jsonc
```

Test the homepage at https://seeed-land.rojas-ip.workers.dev/. Browser storage is origin-specific, so progress on the temporary hostname or localhost is separate from seeed.land.
