# Image optimization with Sharp

Run these commands from `light-curtain` after installing the pinned development dependency with `npm ci`:

```powershell
npm run assets:audit
npm run assets:optimize
npm run assets:restore
```

For a targeted rebuild after adjusting a profile, use `npm run assets:optimize -- --only=art/silk.webp`. Multiple configured paths can be separated by commas.

`assets.config.json` selects the active invitation images, including the transparent namaste frame sheets used by the iPhone fallback. Earlier experiments and superseded artwork are excluded. The website remains static and does not need Node or Sharp at runtime.

The optimizer writes smaller images to their existing paths. URLs, CSS coordinates and the site's animation code stay the same. Original bytes are backed up in `.asset-backups`, with SHA-256 hashes recorded in `asset-optimization.json`. That manifest reports source size, output size, selected quality and visual-comparison results for every image. `asset-audit.json` contains the most recent dimension/format audit.

The pipeline preserves width, height, sprite grids, decoded alpha values, animation frame count, per-frame delays and loop count. Motion cutout atlases, fine lettering, petals and similar detail assets use lossless candidates. Faces and the opening composite have stricter visual thresholds than general backgrounds. Each lossy candidate must pass local luminance SSIM and RGB mean-error checks against its original. Files remain unchanged when a candidate fails these checks or saves less than 3% / 256 bytes.

All current images already have dimensions suited to their largest displayed size or registered motion coordinates, so this pass keeps their resolution. Transparent video, SVG artwork and fonts are outside this image encoder's scope.

Repeated optimization reads the original backup rather than recompressing a previous optimized generation. If artwork has been regenerated since the last run, its new bytes become that file's new original. A fresh checkout without local backups keeps already-optimized files instead of recompressing them. Restoration checks that a target has not been edited since optimization before writing its original back.

Local browser comparisons and screenshots are stored in the ignored `asset-checks` directory. Check both viewport layouts, the curtain/namaste transition, the frame-sheet fallback, courtyard motion and flame loops after updating quality rules or replacing artwork.
