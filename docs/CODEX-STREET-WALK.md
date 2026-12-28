# Codex guide for the Bahir Dar street walk

The implementation is already in this checkout. No patch installation is needed. Read [the street guide](STREET-WALK.md) for the tile format, controls, licensing and offline video workflow.

## Run and verify

Use Node 22.18+ or 24 and Python 3.10+. Run these commands from the repository root.

```bash
npm install --no-package-lock --no-audit --no-fund
npm run test:walk
npm run smoke
npm run lint
npm run build
npm run dev -- --host 127.0.0.1
```

Visit `/explore-3d?mode=walk` at the local address printed by Vite. The original orbit tour remains at `/explore-3d`. For the portable edition, open [Bahir-Dar-Offline.html](../preview/Bahir-Dar-Offline.html) after downloading it. Use `npm run preview:walk` to rebuild the single file from the source and map cells. It excludes optional models and private recordings.

## Suggested Codex task for the first video-backed block

> Inspect the current checkout and preserve unrelated changes. Read docs/STREET-WALK.md. Work locally on a 50–100 metre stretch of Giorgis Road near the default spawn. Use only the permitted local clip and measured controls I provide. Keep originals, extracted frames, permission records, pose marks and unreviewed meshes outside the repository. Distinguish manually matched camera poses from surveyed coordinates. Check coverage and reconstruction quality before replacing any details. Align one reviewed decorative GLB to the correct tile. Verify the independent checkpoint, model size, privacy review, collision boundaries and fallback. If input is missing, identify what is needed and leave the base geometry intact. Test both walk and tour modes, run the verification commands and report the result. Keep changes local until I authorize publication.

## Regression checks

- Check desktop and touch controls, simultaneous movement and turning, loss of focus, running, reset, day/night and all four starting positions.
- Cross the Giorgis Road tile seam. Verify that building walls, tree trunks and parked vehicles block movement. Simulate a missing tile and retry.
- Use a permitted test clip to mark and export a timestamp. Verify that the exported JSON contains virtual positions and no video bytes.
- Return to the tour, start a guided visit and open the street walk again. Open the portable HTML offline in a WebGL 2 browser.
- Check real Android and iPhone performance separately. Browser emulation cannot establish physical-device frame rates.
