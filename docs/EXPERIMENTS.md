# Ink studies

## Reproduce the comparisons

Use a full clone with the first public commit available. The lab checks the digest of each source. It uses the [public-domain NASA astronaut portrait](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut) for the smile study and [Chelsea by Stefan van der Walt](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) for fur. Use [Camera by Lav Varshney](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.camera) and [Coffee by Rachel Michetti](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.coffee) as CC0 validation photos. Two more public domain NASA portraits show [Mae Jemison](https://commons.wikimedia.org/wiki/File:Mae_Carol_Jemison.jpg) and [Anna Fisher](https://commons.wikimedia.org/wiki/File:Anna_L._Fisher_Portrait.jpg). Fetch the six additional inputs once on the developer machine. No research files are requested by the studio.

```sh
npm ci
mkdir -p .local
for name in astronaut camera coffee
do
  curl -fsSL "https://raw.githubusercontent.com/scikit-image/scikit-image/v0.24.0/skimage/data/$name.png" -o ".local/$name.png"
done
curl -fsSL https://raw.githubusercontent.com/scikit-image/scikit-image/v0.24.0/skimage/data/rocket.jpg -o .local/rocket.jpg
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/5/55/Mae_Carol_Jemison.jpg -o .local/Mae_Carol_Jemison.jpg
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/d/d8/Anna_L._Fisher_Portrait.jpg -o .local/Anna_L._Fisher_Portrait.jpg
npm run lab -- normal
QUALITY=high npm run lab -- high
```

Open the printed directory and inspect `index.html`. Each row shows the photo, assisted target, Universal and specialist. The JSON manifest includes provenance, crop and detail coordinates, paper transform, seed, curves, short marks, elapsed engine time, cumulative process peak RSS, SVG bytes and pressure loss. Separate images show absolute ink differences in red for excess and blue for missing ink. The local index is `reports/history.jsonl`.

## Directed studies

The assisted targets start with the drawing engine and renderer pinned to `049d6ff`. Each intervention in [cases.mjs](../lab/cases.mjs) is defined in source coordinates. Chelsea has individually traced eyelids, pupil highlights, nose, muzzle and whiskers with reduced background pressure. The astronaut study uses a tighter crop, local shading adjustments and curves for the brows, eyelids, highlights, nose and smile. These are supervised edits to an initial drawing. They share much of its geometry and favor the baseline in direct pixel comparisons. Neither target constitutes an independent or unseen test.

## Pressure trials · 2026-12-30

Keep full framing on each study crop and seed 928371. First adjust ink only. Measure the mean absolute ink difference to the assisted study on a 0–1 scale and the symmetric edge distance to the photo in aligned source pixels. Lower is closer for both. The lab also measures local structural similarity over 4, 8, 16 and 32 pixel windows. These diagnostics complement the five-scale measure described below.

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

## Occlusion and reflection controls

The side portrait uses individual contours along the ear, brow, nose, lips and camera plus reduced pressure on the lit cheek and in the background. An early bridge line cut across the nose. I realigned that guide with the edge of the profile. The coffee study separates the porcelain rim, liquid, handle, saucer and spoon with arcs and negative marks. Reducing the weight of the first rim guide removed a doubled edge. These cases are validation controls for the earlier specialist parameters. A later parameter change informed by these results must move the affected control into development.

| Detail | Universal MS-SSIM | Specialist MS-SSIM | Decision |
| --- | ---: | ---: | --- |
| Profile and camera | 0.99189 | 0.99235 | Preserve the narrow visible eye. No clear overall preference. |
| Cup rim and coffee | 0.97792 | 0.83324 | Prefer Universal. The Food texture disrupts the rim and reflection. |
| Cat eyes | 0.99712 | 0.99686 | The Animal background reads better at a distance. Eyes are a near tie. |
| Smile and gaze | 0.97431 | 0.97452 | The small change does not establish a perceptual improvement. |

The lab implements [multi-scale structural similarity](https://live.ece.utexas.edu/publications/2003/zw_asil2003_msssim.pdf) with normalized luminance, 11-sample Gaussian windows, reflected boundaries, 2×2 box reductions, five scale weights and nonnegative pooled contrast terms. Edge recall and precision use a one-pixel tolerance. The centroid shift follows gradient mass rather than identifying anatomy. Memory is cumulative process high-water RSS. Individual timings exclude SVG serialization.

## Calibration trial

Run `npm run calibrate -- reports/<run-directory>` after the comparison. The command writes `calibration.json` in that directory. It does not modify a production profile. The development split supplies the objective and the validation split evaluates only the final candidate per method. The implementation rejects overlapping groups and ignores blind cases.

With seed 928371, each method evaluates the origin plus 64 candidates. The two bounded parameters adjust apparent ink in light and dark areas on a 128-bin raster proxy. Zero preserves the existing stroke geometry and deposition. The scalar score weights full-image absolute error by 0.6 and detail error by 0.4. Compare grid, uniform random, simulated annealing, genetic selection, particle swarm, a two-dimensional [CMA-ES](https://arxiv.org/abs/1604.00772) implementation and Pareto selection. The trace retains every candidate and the non-dominated set.

All seven selected the unchanged origin. The development score was 0.005009. Validation errors were 0.028271 overall and 0.018598 on details. Reject a global adjustment. Shared baseline geometry, quantization and few images can strongly favor the origin. This trial compares a cheap surrogate with fixed path counts. It cannot rank methods on changes to geometry or complexity.

## Rendering research

[Hertzmann's layered rendering](https://mrl.cs.nyu.edu/publications/painterly98/hertzmann-siggraph98.pdf) motivates revisiting regions with visible residuals at progressively finer scales. The current engine uses an ordered texture pass, volume hatching, structure and finishing. Its coverage optimizer can change pressure without moving a stroke. A geometry trial must score displaced curves against a separate contour and orientation residual, preserve highlights, and keep a rollback point. Avoid randomized depth order because it changes the result of highlights and animated playback.

## Adaptive surfaces · 2026-12-30

The calibration table above describes the split at commit `99ee8a5`. Coffee is now a development case. The [SpaceX rocket photograph](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.rocket) replaces it for evaluation of the new material response. This assisted target adds launch lights, two body edges, a nose fairing, a base line and a softer sky. It was inspected before the candidate was implemented. Because this scene informed the hypothesis, it is not a blind test.

Run `ADAPTIVE=1 npm run lab -- surface`. Use `CASES=rocket,coffee` to limit a visual trial. Calibration needs examples from both splits.

The candidate starts with Universal geometry. On a 16-pixel grid it samples overlapping 9×9 neighborhoods at three-pixel intervals. It measures local binary transitions, entropy, gray-level co-occurrence, standard deviation, chromatic warmth and spectral energy with four oriented quadrature Gabor filters. Directional energy helps distinguish repeated grain from a quiet wash. The strongest local response supplies a heuristic confidence. This is not a probability of a particular material. Pressure is interpolated between measurements and tapers back to neutral around strong edges. A low-confidence patch receives little intervention.

| Subject | Universal ink error | Adaptive ink error | Universal detail MS-SSIM | Adaptive detail MS-SSIM |
| --- | ---: | ---: | ---: | ---: |
| Rocket | 0.06266 | 0.03308 | 0.91592 | 0.96369 |
| Coffee | 0.02660 | 0.02594 | 0.97792 | 0.97762 |
| Cat | 0.00830 | 0.00835 | 0.99712 | 0.99670 |
| Profile | 0.00354 | 0.00367 | 0.99189 | 0.99235 |
| Smile | 0.00185 | 0.00283 | 0.97431 | 0.97454 |

The sky is easier to separate from the truss. The cup rim stays continuous and much closer to the directed example than the original Food result (0.83324). No clear expression benefit. Keep the control optional. The adaptive calculation cannot add a second contour since it scales existing opacity. Local brushes can change geometry. Inspect those at high zoom. Restore removes local adjustments within a brush footprint. Skin, metal, glass, wood, fabric, water, fur, leaves and stone are user choices, not automatic semantic labels.

## CPU baseline and export size

Run `npm run bench`. One sequential pass on an Apple M3 Max using Node 26.13.1, the native lab canvas and the full Chelsea reference gave the measurements below. Each row ran on CPU. Engine time excludes the separate draft shown during longer browser jobs. The preview column measures replay at 1,850 px. Export time covers serialization, excluding file I/O. The run writes the exact stage times and error histories under `reports/`. Timings depend on the device and load.

| Level | Paths | Passes | Engine ms | Preview ms | Compact ms | Full ms | Compact MiB | Full MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Draft | 69,997 | 0 | 331 | 143 | 75 | 92 | 8 | 21 |
| Normal | 169,815 | 0 | 1,071 | 461 | 156 | 190 | 20 | 50 |
| High | 191,158 | 2 | 1,481 | 591 | 174 | 234 | 22 | 57 |
| Artist | 217,554 | 4 | 1,866 | 627 | 208 | 255 | 26 | 65 |
| Master | 244,663 | 8 | 2,200 | 650 | 275 | 278 | 29 | 73 |
| Experimental | 244,663 | 32 | 4,561 | 674 | 232 | 301 | 29 | 73 |

Normal spent about 600 ms on light and direction analysis. Refinement dominated Experimental. The process reached 1,424 MiB peak RSS across the entire sequence including both SVG serializations. Do not interpret this as a per-photo browser memory requirement. The time ranges in the backlog are exploratory ceilings. The current pass limits are intentionally finite and add no delay to reach a time target.

Compact SVG reduced the serialized byte count by 60–63%. Rounding displaces each control coordinate by at most 0.025 paper units and opacity by 0.0005. Cubic Bernstein weights are nonnegative and sum to one, so the coordinate bound holds along each path as well. The maximum positional displacement is 0.03536 paper units. Overlapping marks can compound opacity error. Full precision is available for archival export.

Stroke JSON records visible calculation order, local control points, margin, width, effective opacity, palette, start time and duration in seconds. The same estimated clock drives playback. It preserves overlaps without a separate presentation sort. Reordering is intentionally absent. Timing and pressure describe simulated gestures and do not reconstruct physical pen measurements.

## Geometry trial · rejected

Reproduce with `ADAPTIVE=1 GEOMETRY=1 npm run lab -- candidates`. The lab rasterizes cubic samples into a 5-unit optical-depth grid with a double-angle direction field. Rank candidate sites using squared tone error, neighboring first-difference error and a directional penalty. Evaluate each change over all affected cells and neighbors. Keep strict improvements in stable input order. Keep an untouched input for rollback. Two passes test at most 2,600 existing strokes and 650 additions per pass. Manual guides never participate in optimization.

Person and Animal permit only bounded pressure changes. Strong edges, mask boundaries and highlight strokes are guarded in every scene. On the rocket the trial accepted 651 removals, 226 translations, nine shortenings, 99 pressure adjustments and 49 additions. Its internal objective fell from 0.01513 to 0.01491. Yet detail MS-SSIM fell from 0.96369 to 0.96076. The cup lost 2,679 marks, with higher whole-frame ink error (0.02702 vs 0.02594). All five directed comparisons had slightly higher absolute error. Visual review found no convincing improvement on the rim, truss or lips. Keep these candidate operations confined to the lab. The studio continues to use the pressure-only optimizer for the higher budgets.

## Pen and style proofs

Run `npm run swatches` to compare all ten styles on one composition and seed. Inspect `reports/swatches.png` plus `reports/pen-1.png` and `reports/pen-10.png` at native size. The first sheet shows more concentrated dots in Stipple, short high-contrast outlines in Minimal, a lighter Sketch, regular direction in Engraving, and greater edge disturbance in Scribble. Realistic and Hyperreal differ only slightly at thumbnail scale. The first Continuous trial had gaps because each segment tapered to zero. Round caps and shared endpoints retain the serpentine centerline on the second proof. It is one trajectory represented by many variable-weight segments. Edits can interrupt it. Continuous uses the analysis resolution but bypasses hatching and iterative pressure passes.

Dry ballpoint uses a sinusoidal velocity envelope and its acceleration, tilt from stroke direction, spatial tooth, a pressure-dependent width, bounded exponential ink deposition and correlated seeded hand drift. A small fraction of long low-pressure marks split into exact cubic subintervals with a short gap. At 10× the blue marks taper into darker intersections and the dry gap is visible. The approach is a visual approximation. A physical comparison with multiple real pens remains outstanding. Normal ballpoint retains the reference rendering.

## Portrait pressure · 2026-12-30

Run `npm run filters` and `npm run locate`. Then compare `CASES=jemison,fisher,astronaut,camera npm run lab -- portraits` with `EXPRESSION=1 CASES=jemison,fisher,astronaut,camera npm run lab -- preserve`. The new studies trace eyelids, catchlights, brows, lips and smile asymmetry independently. Pressure falls below the eyes. All seven images have now been inspected during development. Prior validation results describe earlier revisions only.

The filter experiment compares local fine-detail recall against the original crop. For Jemison and Fisher respectively, bilateral smoothing retained 0.956 and 0.910, anisotropic diffusion 0.950 and 0.897, frequency separation 0.944 and 0.910, illumination adjustment 1.000 and 1.000, and curvature-sensitive smoothing 0.988 and 0.983. Diffusion softened fine folds. None is enabled in the renderer. Prefer selective pressure control along observed lines.

Two horizontal dark bands and a mouth-sized contrast patch are weak evidence. The first search accepted the spoon and camera. A bilateral mismatch check now rejects these and the cat and rocket. Scores on the frontal studies were 0.69, 0.62 and 1.00. These are heuristic scores, not probabilities. No estimated point can add a stroke. The eight regional priorities in the backlog are continuous protective weights. They do not identify anatomical boundaries.

| Detail | Person error | Broad correction | Local correction | Local MS-SSIM |
| --- | ---: | ---: | ---: | ---: |
| Jemison | 0.00546 | 0.00905 | 0.00439 | 0.99250 |
| Fisher | 0.00520 | 0.00621 | 0.00472 | 0.98915 |
| Astronaut | — | 0.00927 | 0.00709 | 0.97453 |
| Camera | 0.00538 | 0.00538 | 0.00538 | 0.99235 |

The narrow version retains the original pressure in the central face and slightly lightens smooth shadows below each eye. A close review shows preserved pupil highlights, tilted lips and smiling folds. Differences at thumbnail size are subtle. The assisted smile on the low-resolution astronaut retains clearer tooth boundaries. Universal still wins on whole-image ink error. Keep this behind an explicit Person checkbox. Test glasses, occlusion, profile views and closed eyes separately before considering broader use.
