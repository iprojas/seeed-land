# Maintaining SEED

Reply in the user's language. Write code, documentation and commit messages in English.

## Scope

- The public project is the spatial gallery in `spatial/`. GitHub displays `.github/README.md`. See `spatial/README.md` for behavior and tuning.
- The artist's working directory can also contain the original SEED project, other demos, private production files and a separate Worker. Preserve them. Stage explicit paths and review the staged diff before publishing. Never commit credentials, local configuration, raw media or generated deployment directories.
- Fresh clone only: run `python3 scripts/restore_spatial.py` for static assets. Add `--videos` for local playback. Existing production workspaces have a broader manifest. Never replace it with the public subset.
- Keep the native module workflow. Edit sources, never the generated .spatial-assets copy. Preserve Codrops and font notices.

## Code and invariants

- `settings.js` controls timing and proportions. `hang.js` computes the square grid. `gallery.js` owns lighting, material bindings and eight recycled room slots. Match capacity to the maximum column setting.
- `main.js` owns input, arrival and reversible camera travel. Keep the one-room, nine-second silent retreat, reduced-motion skip and exact return pose. Keep the static floor title exclusive to the entrance after arrival.
- `viewer.js` reuses one video. `frames.js` keys progress and compressed snapshots by seed. Never persist room slots. Keep previews, clips, final frames and the similarity order aligned by ID. Only run the offline order or FFmpeg tools when the requested work requires regenerating assets.
- `seed/audio.js` shares a single context between the gallery and artwork. Tune levels in `seed/controller.js`. Keep audio silent until selection. `intro.js` controls scroll-driven reading and gaps. Selection is blocked only while text is visible.

## Verification and releases

1. Run `python3 spatial/serve.py` from the root. Check /spatial/ and /spatial/?webgl on desktop and narrow screens. Verify arrival, both scroll directions, room recycling, selection, pause, reload, resume, completion, mute and interaction between texts. Report emulation separately from physical testing.
2. Run `python3 scripts/package_spatial.py`. Check the staged homepage, painter count, previews and final frames. The package rewrites local media paths for the Worker. R2 must already have the MP4 keys. A changed catalogue requires updating the asset lock from the reviewed package using SHA-256 for each file under GEN, src and DepthScrollEffects-main.
3. Deploy only when requested. Use `npx wrangler deploy --config wrangler.spatial.jsonc` for seeed.land. Never run an unqualified deploy here. The original seed Worker is separate and shares the R2 bucket. Do not purge it or replace its media.
4. Check the production root against spatial/index.html, a real video byte range (206), a final WebP and playback. Verify DNS and HTTPS independently. Record the Worker version and distinguish a direct edge check from public resolver propagation.
