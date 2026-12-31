# Ink studies

## Reproduce the comparisons

Use a full clone with the first public commit available. The lab checks the digest of each source. It uses the [public-domain NASA astronaut portrait](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut) for the smile study and [Chelsea by Stefan van der Walt](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) for fur. Fetch the second development input once on the developer machine. No research files are requested by the studio.

```sh
npm ci
mkdir -p .local
curl -fsSL https://raw.githubusercontent.com/scikit-image/scikit-image/v0.24.0/skimage/data/astronaut.png -o .local/astronaut.png
npm run lab -- normal
QUALITY=high npm run lab -- high
```

Open the printed directory and inspect `index.html`. Each row shows the photo, assisted target, Universal and specialist. The JSON manifest includes provenance, crop and detail coordinates, paper transform, seed, curves, short marks, elapsed engine time, cumulative process peak RSS, SVG bytes and pressure loss. Separate images show absolute ink differences in red for excess and blue for missing ink. The local index is `reports/history.jsonl`.

## Directed studies

The assisted targets start with the drawing engine and renderer pinned to `049d6ff`. Each intervention in [cases.mjs](../lab/cases.mjs) is defined in source coordinates. Chelsea has individually traced eyelids, pupil highlights, nose, muzzle and whiskers with reduced background pressure. The astronaut study uses a tighter crop, local shading adjustments and curves for the brows, eyelids, highlights, nose and smile. These are supervised edits to an initial drawing. They share much of its geometry and favor the baseline in direct pixel comparisons. Neither target constitutes an independent or unseen test.

## Pressure trials · 2026-12-30

Keep full framing on each study crop and seed 928371. First adjust ink only. Measure the mean absolute ink difference to the assisted study on a 0–1 scale and the symmetric edge distance to the photo in aligned source pixels. Lower is closer for both. The lab also measures local structural similarity over 4, 8, 16 and 32 pixel windows. That diagnostic is distinct from canonical MS-SSIM.

| Study | Trial | Mean absolute ink difference | Photo edge distance |
| --- | --- | ---: | ---: |
| Chelsea | Universal | 0.00830 | 7.55 |
| Chelsea | Broad suppression | 0.00962 | 6.85 |
| Chelsea | Selective Animal | 0.00812 | 6.39 |
| Astronaut | Universal | 0.00185 | 0.697 |
| Astronaut | Broad suppression | 0.01428 | 0.622 |
| Astronaut | Selective Person | 0.00253 | 0.692 |

**Rejected** broad suppression. It faded too much of the face even though the contour metric improved. Restrict animal attenuation to neighborhoods with weak texture. On the portrait, restrict suppression to smooth midtones and apply a smaller gain on dark ridges. The cat background recedes, though the eye crop still differs slightly more from the directed target. The portrait retains gaze and smile in this example, but the lower lip and the shadow below the eyes still need work. Keep Universal as default. Treat all specialists as experiments.

At High, two passes reduced internal pressure loss from 0.00965 to 0.00439 for Animal and 0.00796 to 0.00302 for Person. The smile became lighter and the directed curves still read more clearly. Resolution also changed. Test refinement at fixed resolution before making a causal claim. The proxy ignores white marks, estimates optical coverage on a five-pixel grid and does not score perceived emotion.

## Next experiment

Test one change per run. Preserve framing, resolution, seed and candidate budget. Use a new public-domain control for a difficult expression. Inspect highlights, asymmetry, mouth corners and the lower lid at the same scale before looking at averages. Keep unsuccessful runs. Log the hypothesis, data split, source rights, settings, before and after, resource cost, worst affected detail, artistic decision and next falsifiable question.

## Reproduction and export checks

The browser test runs a full-resolution PNG export, counts SVG paths, reloads a saved recipe and compares the resulting vector text. It also exercises cancellation, layer selection, contour editing, brush undo, pen measurement and restoring settings. Run `MEDIA=1 npm run test:browser` to check GIF and WebM signatures in Chrome. Video recording depends on MediaRecorder support and system load. Timing is estimated from stroke length and pressure.

For penetration into paper, glare and absolute force, a single flat image is ambiguous. The sample tool estimates relative ink strength from paper-normalized luminance and measures cross sections at local maxima. It modifies stroke width and deposition only. Orientation is currently a horizontal versus vertical bias. A full artistic profile needs additional scans, held-out drawings and artist review.
