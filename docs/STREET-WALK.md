# Bahir Dar street walk

Start at `/explore-3d?mode=walk` or press **Street walk** on the 3D tour. The tour button or Escape returns to orbit. The page retains the tour selection, guided stop and day/night state. Re-entering a canvas resets its free camera. The direct walk URL skips the tour's elevation and Overpass requests.

## Controls and scope

| Action | Desktop | Mobile |
| --- | --- | --- |
| Move | WASD or up/down | Drag the lower-left stick |
| Look | Drag, or left/right arrows for yaw | Swipe outside the controls |
| Run | Hold Shift while moving | Hold Run with a second finger |
| Relocate | Select a start or press Reset | Same controls in the header |

Giorgis Road is the default. The other starts are Old Route 3, Beg Tera and a western district. Street names come from the nearest segment. Coordinates identify the virtual player. This view does not access device GPS.

The prototype uses a flat local ground plane. It includes mapped roads, paths and simple building ways. Coverage varies. Building relations, reliable building entrances, topography, interiors, traffic and complete water boundaries remain outside this version. Some mapped paths may be inaccessible in reality. Do not use this simulation for real directions. Trees, paving, windows, awnings, road paint and missing heights or widths are illustrative. There is no video-derived content in this release.

## Architecture and cost

- The orbit camera keeps its existing 80 metres per scene unit, terrain, lake, markers, live 700-building fallback budget and fly-to behavior. Walk uses one metre per unit, +X east, +Y up and +Z south. It uses the same 11.5936° N, 37.3908° E origin. The meter-scale near plane avoids clipping nearby walls. One mode is mounted at a time.
- The new data path uses 953 nonempty 256 m cells in a 10.24 km square, 4,593 unique building ways and 16,723 street segments. This square is the extraction extent. It contains unmapped areas and disconnected streets. The map database is about 2.2 MB before transfer compression. The initial nine Giorgis Road files total 34,470 bytes plus the roughly 8 KB index, excluding app code.
- `src/components/explore3d/walk/useTiles.ts` loads the centre and up to eight neighbours, with three concurrent tile fetches, a 15-second window timeout, explicit retry, cancellation and an 18-entry in-memory cache. The app service worker skips these assets. Normal browser HTTP caching still applies. A missing tile blocks entry. Missing or invalid optional detail leaves base geometry intact.
- `world.ts` deduplicates border features by ID. Movement uses a 0.36 m disc, a 1.68 m eye height, bounded time steps, substeps of at most 0.18 m and independent X/Z resolution against polygon edges, interiors and tree trunks. Movement is limited to a road's half-width plus 10 m. A stopped player can back up, turn or reset. Arbitrary mesh collisions are unsupported.
- `Streets.tsx` batches surfaces, instances trees and refreshes the nearby draw list on a 48 m grid. Fog hides the far edge. The shadow map follows the player in 4 m steps. The walk chunk loads on demand. No database migration, paid tile provider, server function, runtime Python or new npm dependency is required.
- Serve the existing Vite app with its current Vercel settings. Keep video processing offline. Publish only reviewed static output. If detail grows, move versioned assets to an object store with appropriate CORS, update BASE, and monitor bandwidth. A 3 MB model requested on 1,000 cold visits can transfer about 3 GB. Make large models opt-in before expanding. Hosting limits vary.
- Map attribution and license are in `public/walk/NOTICE.txt`. Keep both the attribution link and downloadable database with distributions.

## Rebuild the map

The committed tiles are sufficient to run locally. For a refresh, download an [Ethiopia extract](https://download.geofabrik.de/africa/ethiopia.html) and keep it outside the repository. Use Python 3.10 or newer. The optional rebuild uses osmium 4.4.0.

```bash
python3 -m venv ../walk-env
../walk-env/bin/python -m pip install osmium==4.4.0
../walk-env/bin/python scripts/build-walk.py ../ethiopia-latest.osm.pbf ../walk-next --radius 20
```

The builder scans a regional extract and needs enough local memory for its location index. Radius is half the span in tiles. Use a fresh output directory. Review the counts, start positions, edges and missing features before replacing a dataset. Each JSON file stores `blocks` as [way ID, height, ring] and `roads` as [segment ID, width, start, end, name]. Points are absolute [east, south] metres relative to the city origin. Features repeat in the cells they affect. The index lists keys and optional models. Rebuilding resets the model list. Recheck alignment and restore reviewed details deliberately. Update provenance, cache paths and tests together if changing the data version.

## Authorized video reconstruction

Start with one short stretch of Giorgis Road near 11.59311 N, 37.38794 E. Aim for a single 50–100 m facade block. Success means matching a few fixed landmarks from multiple viewpoints, with no private content visible.

1. **Document permission.** Record the owner, clip ID, allowed uses, publication scope, retention date and evidence for processing, creating derivatives and showing assets on the web. Use your own original recording or an authorized local copy. A public link alone does not establish these permissions. Keep source media and the rights ledger outside Git and public hosting.
2. **Capture overlap.** Walk a steady pass along the frontage and return with an offset viewpoint where appropriate. Keep a fixed lens, smooth motion and similar light. Include corners and stationary features. Take separate stills of occluded detail. Keep timestamps, approximate positions and measurements of fixed reference points privately. Avoid identifiable people, screens, plates and private interiors. A single forward-facing video may leave entire surfaces unobserved.
3. **Sample locally.** Install FFmpeg and run the command below from the repo. The script requires a reference to your private permission record. It cannot verify rights for you. It creates a fresh private directory, writes sampled JPEG frames and a source hash, and omits audio. Review frames for blur and gaps. Redact or discard sensitive frames, mask moving subjects and strip location and identity metadata before sharing any derivatives.

```bash
python3 scripts/prepare-walk-video.py ../captures/giorgis.mp4 ../work/giorgis-01 \
  --permission-record BD-001 --fps 3
```

4. **Reconstruct offline.** Use the [COLMAP tutorial](https://colmap.github.io/tutorial.html) with the reviewed images. Extract features, use sequential matching for video frames and reconstruct sparse camera poses. Inspect registration, reprojection errors and drift at both ends. If the solution splits, capture more cross views or use stills as modeling references. Only after the sparse model is consistent, run dense reconstruction and meshing on suitable hardware. No GPU server is required to host the result.
5. **Make the asset usable.** In Blender or equivalent, level the mesh, align the street plane to Y=0 in the exported glTF, clean floating geometry, remove people and plates from textures, simplify surfaces and bake a small texture atlas. Export only decorative facades, signs you may reproduce and trim. Leave the existing footprints as blockers. Remove overlapping wall surfaces or place visible detail just in front of the base facade to avoid flicker. Do not add solid obstacles outside those footprints without extending collisions. Target 30,000 triangles and one 1024 px atlas per pilot cell. Use one static GLB 2.0 scene, embedded buffers and images, no required extensions and at most 3,000,000 bytes.
6. **Register in metres.** Collect at least three well-spaced matching points from the levelled exported scene and surveyed or otherwise authorized coordinates. Keep a separate checkpoint out of the fit. Save JSON rows in the order `[modelX, modelZ, latitude, longitude]`. Use root-transformed glTF coordinates. The helper fits horizontal rotation, uniform scale and translation. It rejects coincident or poor controls with a maximum fit residual over 1 m. This residual does not establish absolute accuracy. Inspect the independent checkpoint and reject misalignment before publication.

```bash
python3 scripts/align-walk.py ../work/giorgis.glb ../work/controls.json \
  --cell=-2_0 --out ../review/giorgis
```

The key is `floor(east / 256)_floor(south / 256)`. Local GLB coordinates begin at the cell's northwest corner. The default spawn is in cell `-2_0`. Split models at cell boundaries. Check the aligned bounds before using the output. Keep alignment controls private.

7. **Preview and review.** In a private local checkout, copy just the reviewed `-2_0.glb` into `public/walk/v1/` and append the string `"-2_0"` to the index's `models` array. Never place raw captures in that directory. The loader requests one detail file for the current cell and releases it on departure. This first implementation switches at the tile boundary, so detail can visibly appear or disappear there. Verify geometry, lighting, redaction, rights, independent positional error, mobile performance and collisions. Remove the key and file to roll back. Obtain separate authorization before pushing or publishing.

## Verification

Use Node 22.18+ or 24 and Python 3.10+. Run `npm run test:walk`, `npm run smoke`, `npm run lint` and `npm run build`. The build runs the actual TypeScript project and generates the existing PWA icons.

In a browser check the four starts, north-up map, turn while walking, run, release after switching tabs, scrubbing against a wall and a tile crossing. Simulate one failed tile, restore the connection and press Retry. Confirm simple geometry remains when an optional GLB is unavailable. Toggle night, return to orbit, select a place, visit the falls, start a guided tour and re-enter Street walk. Check a physical Android device and an iPhone before calling this production-ready.

## Offline edition and video comparison

Run `npm run preview:walk` after installing dependencies. Open `preview/Bahir-Dar-Offline.html` in a WebGL 2 browser. This file embeds the walk engine, credits and every JSON tile as text. The lookup still parses only nearby tiles. The bundle excludes the rest of the website, optional GLB files and private recordings. The question-mark button opens the offline guide. The regular website uses the Tour button in its place. The parked three-wheelers are illustrative, with fixed collision hulls. Their positions do not represent actual stops or vehicles.

The film button works in both builds. Choose an authorized local video in a format supported by the browser. Play or scrub to an identifiable landmark, pause, move the virtual camera to match the view, then select **Mark**. The tool pauses the clip when marking. Use Undo to remove the last mark. Minimize to keep the session while walking. Export JSON before leaving the walk or removing the clip. There is no autosave. In the standalone file this process needs no network requests. The website continues to load normal map tiles but does not upload the clip.

Each mark records the clip time in seconds and the simulated position, heading, pitch, nearest street and cell. The exported JSON omits the clip, its name, frames and device location. Keep the matching clip ID in your private project ledger. Treat the marks as manual pose estimates for shot selection. They are unsuitable as surveyed control coordinates for the alignment script. Use independently measured points for that step.
