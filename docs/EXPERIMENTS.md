# Ink studies

## Reproduce the comparisons

Use a full clone with the first public commit available. The lab checks the digest of each source. It uses the [public-domain NASA astronaut portrait](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut) for the smile study and [Chelsea by Stefan van der Walt](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) for fur. Use [Camera by Lav Varshney](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.camera) and [Coffee by Rachel Michetti](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.coffee) as CC0 validation photos. Two more public domain NASA portraits show [Mae Jemison](https://commons.wikimedia.org/wiki/File:Mae_Carol_Jemison.jpg) and [Anna Fisher](https://commons.wikimedia.org/wiki/File:Anna_L._Fisher_Portrait.jpg). Fetch the additional inputs once on the developer machine. No research files are requested by the studio.

```sh
npm ci
npm run references
PROOF=1 CASES=spitz,curls npm run lab -- proof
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

Run `npm run swatches` to compare all eleven styles on one composition and seed. Inspect `reports/swatches.png` plus `reports/pen-1.png` and `reports/pen-10.png` at native size. The first sheet shows more concentrated dots in Stipple, short high-contrast outlines in Minimal, a lighter Sketch, regular direction in Engraving, and greater edge disturbance in Scribble. Realistic and Hyperreal differ only slightly at thumbnail scale. The first Continuous trial had gaps because each segment tapered to zero. Round caps and shared endpoints retain the serpentine centerline on the second proof. It is one trajectory represented by many variable-weight segments. Edits can interrupt it. Continuous uses the analysis resolution but bypasses hatching and iterative pressure passes.

Dry ballpoint uses a sinusoidal velocity envelope and its acceleration, tilt from stroke direction, spatial tooth, a pressure-dependent width, bounded exponential ink deposition and correlated seeded hand drift. A small fraction of long low-pressure marks split into exact cubic subintervals with a short gap. At 10× the blue marks taper into darker intersections and the dry gap is visible. The approach is a visual approximation. The later contact study adds physical comparisons. Normal ballpoint retains the reference rendering.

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

## Reference catalogue and controls · 2026-12-30

Use `npm run references` to fetch missing research inputs into the ignored directory and verify every digest. The command checks existing files first and never overwrites them. Only the bundled Chelsea sample is part of the site. Every group is exclusive to one split. An explicit `BLIND=1 CASES=watch npm run lab -- holdout` includes the watch, which was reserved before any automatic comparison. Keep it out of calibration and tuning. A blind split refers to the rendering algorithm. The artist has to see the photograph to make the assisted study.

The additional CC0 sources are [a Pomeranian by X posid](https://commons.wikimedia.org/wiki/File:1Cute-doggy.jpg), [a curly dog by JasonAstros123](https://commons.wikimedia.org/wiki/File:Dog_IMG_1057.jpg), [a kitten by mar2194](https://commons.wikimedia.org/wiki/File:Black_Cat_Nala.jpg), [a watch by Simon Speed](https://commons.wikimedia.org/wiki/File:PocketWatchAndRing.JPG), [a vintage car by Veera.sj](https://commons.wikimedia.org/wiki/File:Vintage_Car_at_Indiranagar_in_Bengaluru.JPG), [a lighthouse by Cmarsch](https://commons.wikimedia.org/wiki/File:Fond_Du_Lac_Lighthouse.jpg), [waves by Aleks Dahlberg](https://commons.wikimedia.org/wiki/File:Ocean_waves_on_overcast_day_%28Unsplash%29.jpg), [a sunflower by Don McCulley](https://commons.wikimedia.org/wiki/File:Sunflower_Public_Domain.jpg) and [strawberries by Nutrition, Food Safety & Health](https://commons.wikimedia.org/wiki/File:Fresh_strawberries.jpg). The wave photograph predates the Unsplash license change. See the source record for its CC0 release.

Use `PROOF=1` for an assisted-only pass. Inspect at small scale and zoom before running the automatic methods. For the light dog, decrease pressure outside the head and break uniform fans into overlapping groups with varied roots and tips. For the dark dog, lift the shadows and trace observed locks without drawing the hidden eyes. On the kitten retain the unequal lid openings. Reject the stronger local contrast setting of 1.3 because the face breaks into dark patches. Use 0.55 in the study. None of these masks, guide paths or values is available to automatic profiles.

| Study | Whole ink error, Universal / specialist | Detail MS-SSIM, Universal / specialist | Visual review |
| --- | --- | --- | --- |
| Watch | .0241 / .0271 | .919 / .886 | The hands stay readable. The ring and crown fade. |
| Car | .0974 / .1182 | .981 / .837 | The whitewalls stay round. The façade competes with the roof. |
| Beacon | .1045 / .1090 | .845 / .646 | Prefer the quiet sky of the assisted study. Keep tower edges thin. |
| Surf | .0255 / .0491 | .951 / .754 | The specialist lightens the foam but simplifies small waves. |
| Flower | .0819 / .0720 | .955 / .846 | The silhouette reads well at thumbnail size. Prefer Universal for seed texture. |
| Berries | .0371 / .0561 | .986 / .811 | Seed highlights turn heavy at the edges in Food. |

The surf edge distance to the photograph improved from 2.61 to 2.04 pixels even as the directed-detail score fell. For the watch the same measure changed from 7.22 to 6.96. The supervised studies share baseline geometry. Avoid selecting a profile from raster similarity alone. All eight specialists have registered comparisons. No specialist replaces Universal.

## Direction and fur · 2026-12-30

Compare the multiscale tensor with double-angle smoothing, an edge-weighted tangent field inspired by [Kang, Lee and Chui](https://cg.postech.ac.kr/papers/kang_npar07_hi.pdf), a short luminance convolution along the field inspired by [Cabral and Leedom](https://cgl.ethz.ch/teaching/scivis_common/Literature/CabralLeedom93.pdf) and midpoint integration. The last two variants orient each step consistently across the angle wrap and stop at sharp bends or changes of value. The original hatching provides an undercoat. Add sparse groups of two to four fine marks, occasional loose tips and light strokes on brighter ridges. A test covers a weak patch, a reversal and a hard boundary.

```sh
for method in exposure tensor smooth tangent lic midpoint
do
  FIBERS=$method CASES=curls,chelsea,fisher npm run lab -- "$method"
done
FIBERS=lic CASES=kitten,spitz npm run lab -- checkfur
```

| Method | Dark curls | Striped fur | Wavy human hair study |
| --- | ---: | ---: | ---: |
| Specialist | .09091 | .00812 | .00268 |
| Shadow lift only | .04502 | .00812 | .00268 |
| Tensor | .04571 | .00992 | .00334 |
| Smooth | .04540 | .00952 | .00320 |
| Tangent | .04557 | .00962 | .00324 |
| Convolution | .04540 | .00952 | .00324 |
| Midpoint | .04554 | .00956 | .00327 |

These are full-frame ink errors. Animal trials include the shadow lift. The human trial never adjusts exposure. On the validation kitten the convolution improved local similarity from .397 to .446 but increased absolute detail error from .141 to .157. The muzzle became too pale. On the light dog ink error rose from .07191 to .07258. Keep both adjustments in the lab. A future candidate should preserve local shadow contrast near dark noses and suppress irrelevant background edges.

### Print review

Run `npm run proof -- reports/<folder> flower car jemison` after a Normal run. The upper row is a 144-pixel thumbnail. The lower row is a native pixel crop of a 2,100-pixel drawing, equivalent to a seven-inch image at 300 ppi. This is a digital print proof. Check the overview and enlarged detail panels as well.

At small size the flower reads best against the lighter assisted background. At print resolution the short bright seed arcs break up a heavy patch of ink. The portrait preserves the smile at thumbnail size, but the lower eyelids and skin around the nose look cleaner in the assisted target. The first assisted car proof revealed an excessively uniform fender curve. Reduce its weight from 0.83 to 0.27 and narrow the adjacent reflection before reusing that target.

### Calibration replay with 16 studies

Version 2 stores category settings, seed, split groups, all 65 evaluations per method and a digest of the search traces. The validation cost adds 0.0001 for each nonzero parameter. Geometry and stroke count stay constant for this raster proxy. Eight development cases feed the search. Seven validation cases score finalists. The watch stays outside both. If any blind result informs tuning, move its entire group to development and register a fresh unseen control before the next evaluation.

All seven methods retained [0, 0] with validation tone error 0.076917 and detail error 0.062307 after the fender revision. Rerunning produced byte-identical calibration JSON on the same machine. The search trace digest was `e7cce33b0300c2f08dd2f2d7b2e778b4800c4fe10192f8e3a9a9bcddb92cd620`. Visually inspecting the seven `-finalist.png` panels confirmed the identical two right columns. Uniform pressure correction leaves the background problem in the spitz, the car and the beacon unsolved. The left column shows each assisted study.

## Interactive cost and compute backends · 2026-12-30

Run `npm run interactive` for the local edit benchmark. The worker checks source dimensions, pixel bytes and framing options before reusing the normalized light, warmth and segmentation planes. This one-entry cache is capped at 36 MiB. The studio keeps at most four unedited sketches within 32 MiB of point buffers, in addition to the active result. Opening a photo discards both caches. No scan or photo is written to browser storage. A 32 by 32 midpoint index bounds brush candidates. The preview compares old and new curve bounds and repaints overlapping strokes in original order. Large changes and interrupted playback use the complete renderer.

On Chelsea, framing took 54.34 ms cold and 1.36 ms with reuse. Forty interventions took 140.23 ms scanning all strokes or 22.35 ms including index creation. A subsequent 39-mark replay took 13.55 ms. The local paint selection took 9.01 ms for 3,451 of 169,815 strokes. These times exclude drawing on the canvas. Indexed records and exhaustive records matched exactly. Chrome compared full RGBA digests after adding and removing a contour, seeking, applying a lighting brush, undoing it and restoring a recipe.

Run `npm run backends` with Chrome and a Clang C++ compiler targeting wasm32. The isolated page uses a generated numeric test plane. No photo, compiled WebAssembly or GPU shader enters the site. Process a 1536 by 1024 integer gradient stencil. Compare every interior value with JavaScript. Merge four independent worker bands with one row of overlap in fixed order. Include data movement and readback in timings. The command verifies SIMD instructions and reports unavailable adapters separately.

| Method | First execution, ms | Median of next eight, ms |
| --- | ---: | ---: |
| JavaScript | 3.60 | 3.70 |
| C++ WebAssembly | 4.30 | 1.50 |
| C++ WebAssembly SIMD | 2.00 | 0.80 |
| Four workers | 6.60 | 2.05 |
| WebGPU | 4.50 | 2.25 |

All five produced identical interior results in Chrome 159 on this machine. Startup excludes compilation and pipeline creation. A single integer stencil leaves full floating-point image analysis, memory pressure and stroke ordering untested. Retain the TypeScript worker in production.

## Local pen measurements · 2026-12-30

Choose one to twelve drawings made with a single instrument on plain paper. Crop out the desk and margins first. Use the same scale, camera angle and lighting across samples. The browser decodes one scan at a time at up to 1,400 pixels on the longest side. A separate worker divides apparent ink by an estimate of local paper brightness and measures transverse width at 46 percent of the local peak. Two alternating thinning passes preserve connectivity. Trace paths between branches and ignore very short fragments.

The panel reports P10, P50 and P90 separately for each feature, averaged with equal weight per drawing. Length is the sum of eight-connected steps. Curvature is one minus chord over path length. Angles are unsigned modulo 180 degrees. Crossings per hundred centerline pixels include opposite branches that thin into nearby forks. Hatch regularity compares distances to adjacent lines along opposite normals. Wobble measures short local departures from a chord. Image resolution, compression, textured paper and crowded regions can all bias these values. A static sample cannot recover the actual drawing sequence, hand motion or pen pressure.

Only bounded statistical summaries reach the recipe. Four-value recipes still work. The new statistics modulate width and ink, leaving every control point unchanged. A local synthetic test checks parallel lines, crossing lines and uneven lighting. The browser test combines two samples and restores a recipe. The two inputs in that test are duplicates, so it tests the interface only. Hold out independent drawings and obtain an artist review before claiming a personal match. Never commit private profiles or comparisons.

## Expression under occlusion · 2026-12-31

Inspect the directed proofs before comparing the two automatic drawings. The additional portraits come from eight separate sources. Each entry in [the portrait catalogue](../lab/portraits.mjs) records the license, source crop, checksum, subject, split, detail box and hand-directed curves. The frozen drawing engine supplies the underdrawing. No catalogue or guide reaches the browser bundle.

| Condition | Source | Directed intervention |
| --- | --- | --- |
| Closed lids and profile | [Elijah Hiett, CC0](https://commons.wikimedia.org/wiki/File:Breathe_it_in_%28Unsplash%29.jpg) | Respect the single closed lash line, thin the shadow above the lip and leave the cheek pale. |
| Hand over one eye | [shoelessRVA_photography, CC0](https://commons.wikimedia.org/wiki/File:Face_palm.jpg) | Separate fingers and retain the folds on the visible side. |
| Eyeglasses at low resolution | [New Hampshire House portrait](https://commons.wikimedia.org/wiki/File:Rep_Robert_Greene_State_of_NH_Pic.jpg) | Separate frames from the eyes and mark each corner of the smile. |
| Several small faces | [NASA, STS-107](https://commons.wikimedia.org/wiki/File:STS-107_Crew_in_front_of_T-38_-_GPN-2003-00086.jpg) | Separate features where visible, restrain the background and keep the group intact. |
| Beard and stray hair | [Seth Doyle, CC0](https://commons.wikimedia.org/wiki/File:Monochrome_bearded_man_%28Unsplash%29.jpg) | Preserve reflected light in the eye and separate short beard highlights from the longer hair. |
| Opposite profiles in blue and amber light | [Mostafameraji, CC0](https://commons.wikimedia.org/wiki/File:Alien_Theater,_by_Albert_Camus-City_Theater_of_Tehran-Canon_Photography-2016-Photo_By_Mostafa_Meraji_25.jpg) | Control the weight of the dark curtains and follow the silhouettes of the stage gestures. |
| Eyes closed during a kiss | [US Navy, Kelvin Edwards](https://commons.wikimedia.org/wiki/File:US_Navy_070530-N-8655E-002_Machinist%27s_Mate_2nd_Class_Ryan_Martin_greets_by_his_wife_with_the_traditional_first_kiss_as_he_arrives_home_to_Naval_Station_Norfolk_from_a_seven-month_deployment_aboard_fast-attack_submarine_U.jpg) | Trace the touching lips once, preserve the closed lids and keep sunlit hair distinct from the cheek. |
| Hair and fingers over pursed lips | [Timothy Paul Smith, CC0](https://commons.wikimedia.org/wiki/File:Blowing_A_Kiss_%28Unsplash%29.jpg) | Keep the hand in front of the lips. Reduce the weight of two hairs after the first proof made a strand as dark as the eyelid. |

```sh
npm run references
PROOF=1 CASES=reunion,gesture,stage,covered,rest,spectacles,crew,beard npm run lab -- portraitproof
# Inspect the proofs first.
EXPRESSION=1 CASES=jemison,fisher,astronaut,reunion,gesture,stage,covered,rest,spectacles,crew,beard npm run lab -- safelids
npm run portraits -- "$(ls -td reports/*-safelids-* | head -1)"
```

The first detector placed a mouth inside a beard. That study moved to development. Reject a candidate if ink density immediately below the proposed lip does not fall by more than 0.035. Do not search for a substitute. If no estimate survives, Preserve expression uses the Universal response with the same independent material and instrument choices. This is limited to explicit Person mode. Waves and flower heads can produce very strong false matches when assigned the wrong subject.

For a confident estimate, retain the chosen instrument response and glints near the features. Ease only smooth, low-priority cheek and forehead shadows. Lock the pre-refinement pressure at importance 0.82 or greater. The detector does not add teeth, mirror lids or trace its own landmark estimates. The Brow and Beard brushes shorten and align existing hatching along a gesture. Dense outlines, white marks and previously protected regions stay fixed.

| Study | Universal detail MAE | Protected detail MAE | Largest local ink centroid shift (px) |
| --- | ---: | ---: | ---: |
| Jemison | .004657 | .004364 | .0266 |
| Fisher | .004710 | .004673 | .0214 |
| Astronaut | .007284 | .007057 | .0216 |

The check measures squared green-channel darkness in three independently marked boxes. The largest movement must stay below half a registered pixel and the mass change below five percent in each box. Visual inspection remains necessary. The asymmetric smile, reflections and lid angles remain readable. The overall ink error still favors Universal on all three. On each of the eight ambiguous portraits the entire 2,100-pixel PNG was identical to Universal. Contact between the lips stayed visible in the side view. The group and stage faces remain too small for fine expression work. The earlier unrestricted pass had a lower detail error on the closed profile (.01132 vs .01329). Keep abstention because the profile has no matching second eye. Person generation took 0.63–2.01 seconds per study in the local lab, excluding painting and metrics. The cumulative process peak was 1.58 GiB.

Keep these settings optional. The tests measure stability on the cases above. An unchanged baseline can still put too much ink in a fold or lose a small lip corner. Test a separate, contour-constrained hatch treatment on unfamiliar portraits before altering any default.

## Fine hatching · 2026-12-31

Choose **Person** and **Fine hatching** for this trial. Leave Adaptive surfaces and Preserve expression off. Compare this pair with Universal and Realistic on the same full frame, seed and budget. This compares two complete settings, so it cannot attribute all differences to the change of style alone.

The five additional [directed studies](../lab/head-studies.mjs) come from [Vanessa Serpas](https://commons.wikimedia.org/wiki/File:Woman_with_hair_over_her_face_%28Unsplash%29.jpg), [Ehimetalor Unuabona](https://commons.wikimedia.org/wiki/File:Woman_in_glasses_smiling_%28Unsplash%29.jpg), [Foto Sushi](https://commons.wikimedia.org/wiki/File:Gray-haired_man_portrait_%28Unsplash%29.jpg), [Larm Rmah](https://commons.wikimedia.org/wiki/File:Deep_Eyes_%28Unsplash%29.jpg) and [NASA / Bill Stafford](https://commons.wikimedia.org/wiki/File:Jessica_Watkins_Astronaut_portrait.jpg). Four were dedicated to the public domain under CC0. The last is a US government photograph. Inspect the hair crossing the face, the shadow across a smile, reflections in glasses, flowers crossing a dark iris and the pair of catchlights. The second set of proofs removed a line behind the fringe and reduced dark tooth divisions.

```sh
npm run references
PROOF=1 CASES=wind,shade,silver,bouquet,watkins npm run lab -- hatchproofs
# After checking the studies, run the two comparisons separately.
STYLE="fine hatching" CASES=gesture,beard,jemison,fisher,astronaut npm run lab -- finedraw
STYLE="fine hatching" CASES=bouquet,watkins,wind,shade,silver,reunion,stage,rest,covered,spectacles,crew npm run lab -- finefinal
npm run compare -- "$(ls -td reports/*-finedraw-* | head -1)" "$(ls -td reports/*-finefinal-* | head -1)"
```

Build three inclined hatch families on jittered grids. Follow gradual changes of direction in smooth planes. Use a fourth family for short marks along measured edges. Stop extending each curve at a change in light. Correct the deposited ink by sampling the actual cubic with a tapered weight. Apply extra pressure to two-sided maxima that persist across two scales. Test a small bright point against an eight-direction ring before reserving white within a dark mass.

The first pass lost the lower smile on a small portrait. A broad increase in local contrast burdened smooth skin. Adding separate strokes to local maxima left short, disconnected marks around the eyes. Reject those variants. The fourth pass kept the pressure adjustment on existing curves. The dim reflection in the occluded kiss portrait was still hard to see, so that case moved to development. The fifth pass restored the small reflection. In two fresh controls, paired reflections stayed visible and the partly obscured eye behind the flowers stayed dark. High preserved the small reflection but softened the teeth in the small portrait.

| Normal, 11 validation groups | Universal | Fine hatching |
| --- | ---: | ---: |
| Photo MS-SSIM | .62466 | .73887 |
| Photo edge F1 | .52878 | .65659 |
| Photo edge recall | .98081 | .95419 |
| Photo Chamfer distance in pixels | 7.724 | 4.298 |
| Assisted detail MAE | .01631 | .10245 |
| Assisted detail MS-SSIM | .98298 | .56693 |
| Mean generation time in ms | 1529 | 1357 |
| Mean strokes | 251465 | 265080 |

All eleven cases gained photo similarity and edge F1. All eleven lost edge recall. The biggest recall loss was in the hand across the face. The assisted drawings share the original stroke layout with Universal and diverge from the new hatching even at equal tone. Realistic remains the default. Prefer the optional style for quieter cheeks and clear planes. Inspect hair, faint folds and small faces carefully. The metrics do not establish that people prefer this style.

The comparison command weights each scene or person equally within a split. New lab manifests record the source digest of the engine and lab alongside HEAD and the local change flag. Proof runs write `proof.json` in their own folders. Never compare expression stability based on frame averages alone.

## Guard hairs and flyaways · 2026-12-31

Use an explicit Animal or Person profile with Realistic or Fine hatching. The optional pass keeps the existing drawing as the undercoat. It integrates the double-angle field with midpoint steps, traces both ways from a ridge and emits groups of two to five candidate cubics with a shared direction and converging tips. Some tips overshoot independently. A separate seed keeps the base repeatable. Pressure refinement still sees the original curves. Two optional layers follow the finish in the canvas and SVG.

The first trial added marks across blurred backgrounds. A bright wall behind dark curls became busy. Photo edge F1 on those curls fell from 0.408 to 0.379. The second trial requires local activity, checks the path of every curve including its loose end and reserves clearance around compact reflections and steep contrast. Edge F1 rose to 0.410. The field does not identify an eye or a nose. With Person, reliable facial contrast can reserve a larger area around the eyes, nose and mouth. Preserve expression disables the extra pass when that pattern is uncertain.

The [registered studies](../lab/coat-studies.mjs) use CC0 photographs. The first proof gave too much weight to the gravel behind [Zikmund105's Pomeranian](https://commons.wikimedia.org/wiki/File:Pomeranian_Gerry.jpg). A soft silhouette and individually directed locks keep the ears separate from the background. For [HS61's black dog](https://commons.wikimedia.org/wiki/File:Black_dog_face_close_up.webp), reduce the shadow lift and hatch the reflected light on the nose. The first pair of eyes looked washed out. Layer radial and diagonal hatching under the white flecks on this dog and [Aquinassixthway's Siamese](https://commons.wikimedia.org/wiki/File:Siamese_cat_HD.jpg). The extra [Labrador by Dktue](https://commons.wikimedia.org/wiki/File:Portrait_of_a_labrador_retriever.jpg) tests an upturned head with a visible iris, folded ear, small white whiskers and strong reflections on the teeth. The automatic path gets no guides, outlines or exposure correction from these studies.

```sh
npm run references
PROOF=1 CASES=ruff,velvet,siamese,upward npm run lab -- coats
COAT=1 CASES=beard,curls,fisher,chelsea npm run lab -- stranddev
COAT=1 CASES=ruff,velvet,upward,siamese,spitz,kitten,wind,watkins,silver npm run lab -- guardreview
```

The validation compares against Universal and also removes only the extra layers from the candidate. The latter is a paired control with the same subject, pressure, instrument, geometry and seed. The output named `undercoat` in each report is that second control. Full photo mode keeps the original background for registration.

| Mean of nine validation photographs | Universal | Profile alone | Profile and strands |
| --- | ---: | ---: | ---: |
| Photo edge F1 | 0.34411 | 0.36347 | 0.35663 |
| Photo edge recall | 0.98007 | 0.97727 | 0.97840 |
| Photo MS-SSIM | 0.60532 | 0.59342 | 0.59071 |
| Absolute ink error against photo | 0.35620 | 0.37747 | 0.37583 |
| Absolute ink error against directed study | 0.09362 | 0.08380 | 0.08499 |
| Edge recall against directed study | 0.88730 | 0.85441 | 0.86153 |
| Directional coherence | 0.62813 | 0.62013 | 0.62384 |

The extra layers improved coherence, photo tone error and recall relative to the same profile alone. They cost some precision and increased directed ink error by 0.00119. Most of the advantage over Universal in directed tone comes from the Animal pressure response. Added marks ranged from 220 to 13,111. On the three human cases the effect was subtle. The full frame and enlarged panels showed no new marks across the glasses, iris reflections or smile. The pale dog's ear and the dark labrador's muzzle remain lighter than the assisted studies. Fine flyaways cannot fix busy gravel or recover the contrast missing from the underexposed kitten. The effect remains optional. Inspect the paired details at export size. For digital print checks use `npm run proof -- reports/<folder> ruff velvet wind`.

## Mixed surfaces · 2026-12-31

The [eight additional directed studies](../lab/surface-studies.mjs) all use CC0 sources. For each photograph, inspect the directed proof and registered crops first. On the second proof, shorten the planks where a post occludes the edge, break the arc above the hand, remove a stray line in the reflection and follow the current with a faint curve instead of a detached group of straight strokes. On the extra wet leaf study, reserve the glints and keep the droplet outlines already in the underdrawing.

| Case | Main contrast | Source |
| --- | --- | --- |
| Table | Grain, phone edge, tinted glass | [freestocks.org](https://commons.wikimedia.org/wiki/File:Sunglasses_and_phone_on_the_table_%2826465082504%29.jpg) |
| Brook | Fine branches crossing foam and rocks | [NaNaWe](https://commons.wikimedia.org/wiki/File:Stream-1346447.jpg) |
| Sewing | Thread, skin and metal | [Kris Atomic](https://commons.wikimedia.org/wiki/File:Seamstress_at_work_%28Unsplash%29.jpg) |
| Pier | Planks, posts, cast shadows and water | [Stch2022](https://commons.wikimedia.org/wiki/File:Walking_on_a_wooden_board_boat_pier_at_Derwentwater_Lake.jpg) |
| Window | Reflected sky over a steering wheel | [Ant Rozetsky](https://commons.wikimedia.org/wiki/File:Vintage_car_window_reflection_%28Unsplash%29.jpg) |
| Denim | Cloth, stitching and a frown | [Brooke Cagle](https://commons.wikimedia.org/wiki/File:Man_in_denim_jacket_posing_%28Unsplash%29.jpg) |
| Still | Leaves and long-exposure water | [Free Nature Stock](https://commons.wikimedia.org/wiki/File:Autumn_Leaves_River.jpg) |
| Maple | Specular droplets and wet pavement | [Antti Pääkkönen](https://commons.wikimedia.org/wiki/File:Fallen_Maple_Leaf_%28Unsplash%29.jpg) |

The optional pass measures overlapping neighborhoods. Local color, anisotropy, highlight prominence, roughness and repeated intensity reversals modulate nine responses. Each point on the grid holds weights, which are interpolated before altering a curve. Weak evidence leaves the original stroke alone. Strong edges and high-priority expression regions veto geometric changes. A proposed change is undone if samples along the curve cross a sufficiently large change in value or the isolation mask.

The first version mistook flat warm color for skin and treated the cup as a mix of grain, soft hatching and hair. On the coffee study its detail error rose by 0.00381 over adaptive pressure alone. Require local variation for skin, downweight responses unlikely for the chosen subject and measure repeated peaks across potential ripples. This removed the coffee error to five decimal places. On five development photographs (table, brook, sewing, coffee and rocket), detail error changed from 0.05502 to 0.05464. A smooth specular surface can still suggest ripples. The UI names drawing effects rather than inferring object identity.

```sh
npm run references
PROOF=1 CASES=table,pier,brook,window,sewing,denim,still,maple npm run lab -- surfaceproof
export CASES=maple,pier,window,denim,still,car,surf,flower,ruff,watkins
ADAPTIVE=1 npm run lab -- matpressval
MATERIALS=1 npm run lab -- matval
npm run surfaces -- reports/<pressure> reports/<materials>
unset CASES
```

| Mean on ten comparisons | Universal | Pressure only | Pressure and geometry |
| --- | ---: | ---: | ---: |
| Photo edge F1 | 0.53523 | 0.54688 | 0.54746 |
| Photo MS-SSIM | 0.61896 | 0.61094 | 0.61086 |
| Directed full-frame ink error | 0.11276 | 0.10786 | 0.10766 |
| Directed detail error | 0.08185 | 0.08324 | 0.08346 |
| Directed detail MS-SSIM | 0.80222 | 0.79121 | 0.79064 |

Keep the effect opt-in. The two adaptive variants retained the same number of strokes and registration in every pair. For measurable changes, the mean change in the normal derivative at grid lines was 0.983 to 1.023 times the change elsewhere. The number of new extrema outside a five-pixel neighborhood by 0.08 or more near a strong transition was at most 36 per image, on the waves. Inspect the full frame, enlarged panels and print crops. I saw no repeating seams or doubled edges. Small differences on the waves and the persistent dark background around the maple leaf remain limitations. The individual stroke response has a smaller effect than the underlying subject choice.

The first material trial moved the ink center by 0.745 registered pixel around one eye and 0.720 at the mouth in the Watkins study. Reject that version. For Person, require a reliable pattern or retain pressure alone. Test the paired pressure-only result for byte equality in that case. Reserve an area around both eyes and the mouth on reliable portraits. The ten-case table includes this regression case and is not a blind result. The largest measured shift in three existing frontal controls was 0.0043 pixel.

Two new CC0 controls followed the correction. The [smile under a brim by Allef Vinicius](https://commons.wikimedia.org/wiki/File:Smiling_woman_%28Unsplash%29.jpg) changed by at most 0.0002 pixel in the three registered windows. The [sunglasses and leather portrait by Dami Adebayo](https://commons.wikimedia.org/wiki/File:Confidence_is_key_%28unsplash%29.jpg) retained the pressure-only PNG byte for byte. Run the same pair of commands and the surface check with `CASES=jemison,fisher,astronaut,brim,lapel`. The measurements concern ink distribution. A small change does not guarantee a faithful expression.

## Instrument contact and paper · 2026-12-31

Run `npm run ink` and `npm run swatches`. The first command retrieves six public-domain sheets into `.local/`, verifies each checksum and measures cross sections in the [source registry](../lab/mark-sources.mjs). Open `reports/ink-comparison.png` for enlarged marks, `ink-lines.png` for crossings and `swatches.png` for the same photograph, framing and seed. The real marks in the comparison are individually enlarged for inspection. Use the measurements from the **original** files in `physical-ink.json` and the synthetic control in `digital-ink.json` for numerical comparisons.

[Glrx's vellum sheet](https://commons.wikimedia.org/wiki/File:Lines_on_Vellum_600dpi.png) documents fountain pen, 0.7 mm gel and 0.5 mm HB pencil on one surface at 600 dpi. Probe three long straight segments per tool, away from starts, smudges and labels. At each pixel along the guide sample a normal at quarter-pixel spacing. Use the brighter shoulder as the paper level. Width is the interpolated distance between half-contrast crossings. Interior variation measures the mean absolute change between adjacent sections, averaging five points across the central 40% of the width. This statistic includes the response of the scanner. Compare three full-weight horizontal marks of unit width at 12 pixels per drawing unit. This is a calibration scale, not a print-size guarantee.

| Medium | Source sections | Median width, real / simulated px | Median contrast, real / simulated | Interior variation, real / simulated |
| --- | ---: | ---: | ---: | ---: |
| Fountain | 2,762 | 13.028 / 12.987 | 0.948 / 0.861 | 0.0097 / 0.0098 |
| Gel | 2,763 | 10.304 / 10.092 | 0.793 / 0.768 | 0.0206 / 0.0182 |
| HB | 2,763 | 9.763 / 9.834 | 0.507 / 0.503 | 0.0298 / 0.0276 |

These are calibration results on a single sheet. An independent sheet could change the ordering. [Northwalker's blue writing](https://commons.wikimedia.org/wiki/File:Fountain_pen_ink_Feathering_example_with_Levenger_Cobalt_Blue_Ink.jpg) shows more feathering than the simulation. Inspect the black fineliner on the fingers in [Mikael Myyrä's ink portrait](https://molentum.me/gallery/2026/sketch-dump/), avoiding the painted hair. The ruled edges of [Antoine Borel's India ink drawing](https://www.nga.gov/artworks/1862-le-mari-confident) have pronounced width changes. Inspect the upper blue biro sample in [Max Naylor's handwriting](https://commons.wikimedia.org/wiki/File:Handwriting.png) and the dark lines in [Fyrius's ballpoint study](https://commons.wikimedia.org/wiki/File:Drawing_of_a_jian_sword.JPG). The authors identify the tools. The apparent colors are visual classifications. The historical ink has aged, the biro pages differ in color and resolution and neither gives a controlled brand or pressure test. Keep pigment and tip selection independent. The blue and black controls use the same ballpoint geometry. Do not infer chemical composition, real force or speed.

The initial one-piece ribbon reproduced mean width but had flat interiors. Even after leaving pencil flecks, interior variation reached only 0.0009. The second trial uses two seeded, repeating vector patterns with different periods, wrapped at the boundaries, plus a direction-dependent nib and rounded caps. A separate backing canvas preserves raw strokes during incremental playback so the paper is applied just once per frame. Layer selection, color changes and replay do not move the grain. On the test card, a nested pattern viewBox caused coarse bands in a native SVG reader. Scaling the fiber paths in user space fixed the discrepancy. The browser and native checks rasterize the vector separately. Fine antialiasing still differs. In Stroke JSON, version 2 identifies the nib. Its pressure column is the applied stroke opacity before the common paper texture. Classic files retain version 1 and the original rendering.

The optional settings work on the same centerlines and leave correction marks intact. Natural ballpoint is a little lighter, graphite has the softest shadows, and fountain keeps heavier downstrokes. Some contours look too regular at high magnification. The surface model cannot reproduce individual paper fibers or the spread of a particular ink. No reference pixels or sample-specific guides ship with these tips.

## Photographed sheets · 2026-12-31

Enable **Correct photographed pages** under Sample a pen. Mark the visible boundaries of one rectangular drawing or a clean section of paper. Choose a known ratio if possible. Adjust the crease handles and the fold fraction separately. The preview shows the exact normalized darkness field used for sampling. The source and handles stay inside the review session. A queued preview has to match the current edit number before it can be accepted. Closing the dialog terminates its worker and clears the rasters. Cancelling a batch discards all unconfirmed measurements and keeps the previous pen. Direct scans still use their original procedure.

The inverse homography maps output pixel centers into the source. On a folded sheet the maps are constrained to the same endpoints. Two arbitrary maps can disagree between the endpoints, so match their one-dimensional perspective along the crease using the geometric mean of the projective scale ratios. Ease the adjustment away from the fold. The two halves get separate white estimates to keep a lighting jump from becoming a drawn edge. Repeated weighted local means suppress already-dark pixels, then a robust high-frequency estimate sets the minimum contrast. Thin connected marks survive the isolated-pixel check. The long edge is 1,400 samples. Camera blur, glare, more than one fold and page curl can still change the relative ink estimate. A hidden stroke cannot be reconstructed.

Run `npm run scans` to reproduce the development study on [Couple](https://commons.wikimedia.org/wiki/File:Couple_pen_and_ink_-_line_drawing.jpg) and `HOLDOUT=1 npm run scans` for [Walking man](https://commons.wikimedia.org/wiki/File:Walking_man_-_pen_and_ink_sketch.jpg) and [Indian woman in wait](https://commons.wikimedia.org/wiki/File:Indian_woman_in_wait_-_pen_sketch_created_by_me.jpg). These three originals by PVRMurty1944 carry CC0 dedications. The sheets, not the artist, are the independent units in this test. The originals are kept outside the site. Each run writes new aligned contact sheets, input captures and JSON reports in `reports/scan-*`. The pinhole camera is independent of the inverse implementation. It applies a known projective transform, uneven light, a color cast and seeded noise. The folded cases additionally change the depth and exposure of one panel. This controls the geometry and works with measured ink from paper. It does not test arbitrary hand placement, optical distortion or the full variety of phone cameras.

| Held-out sheet | Flat F1 | Horizontal F1 | Vertical F1 | Lowest recall |
| --- | ---: | ---: | ---: | ---: |
| Walking man | 0.934 | 0.925 | 0.922 | 0.977 |
| Indian woman in wait | 0.928 | 0.920 | 0.917 | 0.993 |

Threshold the registered clean and recovered ink at 0.12. The six captures averaged 0.9246 F1 and 0.9861 recall. Mean background darkness outside the original marks was 0.0025 over the full image. Absolute error summed over the page and divided by original ink mass was 0.1925. Inspect fine hatching on the jacket and the line below the chin. Repeated resampling spreads some lines. In both folded walking studies the width multiplier changed from 1.1375 to 1.3125. The proof is useful for comparison, but a straight-on scan at a consistent physical scale is preferable when available. A separate drawing and the artist's assessment are required for a claim about a personal style.

## Reusable pen measurements · 2026-12-31

Use the [three drawings above](#photographed-sheets--2026-12-31). Lock a profile on *Couple* before comparing any work to *Walking man* or *Indian woman in wait*. The holdouts are by the same artist as the first sheet. No coordinates, file names, image samples or drawing settings enter the pen file. The profile modifies stroke width and opacity. It leaves geometry, drawing order, layer and white recovery marks unchanged. The range interpolates from each unmodified mark to its fully adjusted value.

```sh
npm run references
CASES=car,surf,stage,brim,spitz PROOF=1 npm run lab -- penproof
# Inspect the proofs and their registered details before continuing.
CASES=car,surf,stage,brim,spitz npm run lab -- penbase
npm run transfer -- reports/*-penbase-*
```

Use a single output directory as the argument. Inspect the new `profile-*/` panels and `transfer.json` inside the comparison. All five unmodified PNGs must reproduce the Universal control byte for byte. The checker compares the control points of every cubic at all three settings. On the rendered drawings, rescale to a maximum side of 1,400 pixels and measure the apparent line statistics again. For each feature average absolute differences at the 10th, 50th and 90th percentiles over both reserved sheets, giving each photo equal weight. Also measure ink errors against the registered assisted drawings, which use a different pen.

| Influence | Width error (px) | Darkness error | Mean ink | Assisted MAE |
| ---: | ---: | ---: | ---: | ---: |
| 0% | 0.333 | 0.4363 | 0.3163 | 0.0817 |
| 50% | 0.533 | 0.4176 | 0.3692 | 0.1323 |
| 100% | 0.533 | 0.4047 | 0.4142 | 0.1768 |

All five moved closer in darkness at full influence. Width error increased on three. Median measured width was six pixels in the input and two in both reserved sheets. Different physical scales, repeated hatching and differences between the artist's drawings matter. On the car the building becomes obtrusive. The dog retains catchlights but needs better separation from the background. The sampled instrument remains optional. A preferred finish is useful evidence for choosing a pen. Claiming a match to an artist requires independent work by that artist and their assessment.

The full-strength pen moved the center of ink in the smiling portrait's mouth by 1.110 registered pixels. The unprotected setting changed mass by more than 30% in all three windows. With **Person** and **Preserve expression**, bound all four control points of each curve and ease in the effect outside a band across the face. A failed location pauses the sampled pen. The guarded panels show the protected Person control, unrestricted Universal with the pen, and protected Person with the pen. Compare the first and third for the effect of the pen alone. The criterion remains under 0.5 pixel and 5% mass change per eye and mouth. The largest shift on the smile was 0.040 pixel with 0.122% mass change.

Repeat `npm run transfer -- reports/*-safelids-*` on the portrait comparison above. The other three front views moved by at most 0.0028 pixel, with changes in mass below 0.018%. The eight ambiguous photos retained their entire Universal PNG. On an older recipe that combines a sampled pen with Preserve expression, the new guard also applies on replay. Uncheck Preserve expression to let the pen cover the whole image.

## Registered inspection · 2026-12-31

The two views share one source rectangle. Intersect the normalized crop boxes and convert the common corners to each drawing's units, including its margin. Multiply both axes by the long-side raster scale. Dividing by the rounded short raster dimension separately would introduce a small drift under zoom. Reject a pin comparison with no shared area. The original is the RGB input used in analysis, limited to 2,048 pixels. The viewer paints the full drawing at 2,200 pixels and crops it to the registered image area. Magnifying the comparison does not increase its resolution or change an export.

`tests/registration.test.mjs` checks coordinates, different margins, crop loss, cursor-centered zoom and pan limits. `scripts/check-inspection.mjs` pins a completed drawing during partial playback, changes the ink and sampled pressure, tests keyboard and pointer interaction and restores the exact original pixel digest. A new photo releases the pin. An additional offline mobile Chromium test dragged the divider from 32% to 63%, then pinched to 2.5× without moving the divider. Inspected the sample at 375 × 812 and 1,340 × 880. A central handle covered the subject's features, so the final design uses a low handle and supports dragging anywhere along the rule.

## Animal backgrounds · 2026-12-31

P03 in 3.17 adds an opt-in background control to Animal with Full photo. The camera framing, texture directions and line coordinates remain the same. Each image is reduced to at most 208 cells on its longer axis. Two rounds of a binary minimum cut use local brightness, two color differences, texture and an elliptical position prior. Neighbor costs fall where the photograph has evidence for an edge. Flooding from the focus keeps one component. Filling enclosed areas retains dark details in light fur. Local color projection softens the boundary and a wider taper handles joins without contrast. Weak overall results fall back to unchanged Animal.

An earlier center-weighted crop overlapped 49% and 54% of the two directed masks by intersection over union. A first cut introduced grid remnants and an artificial edge below a black muzzle. A wider rolloff at uncertain edges and a texture test reduced these errors. The preview runs on the actual input in another local worker. Optional Keep and Fade taps change regional costs. No taps enter the automatic comparison. The maximum of 24 is enforced on import as well. The output scales opacity after the pen pass so dry skips remain registered. At 100%, zero-opacity strokes are dropped from the sequence and vector. **This is not a privacy filter.** Check for stray or overlapping subjects.

### Directed references

All sources below have CC0 dedications on Wikimedia Commons. See `lab/silhouette-studies.mjs` and `lab/pale-studies.mjs` for SHA-256 digests, credits, crop registration, split, feathered masks and measured cubics. These files run in the lab only.

- Development used [a Pomeranian against a wire grid](https://commons.wikimedia.org/wiki/File:Cheesecake_-_A_pomeranian_breed_dog.jpg) by JovyLiza, [a pale Pomeranian](https://commons.wikimedia.org/wiki/File:Pomeranian_in_Tallinn_(52131288682).jpg) by PeCeT_full and [a curly dog](https://commons.wikimedia.org/wiki/File:Dog_IMG_1057.jpg) by JasonAstros123. The last study shares its source and group with `curls`. Removing the grid **before** measuring the assisted stroke directions avoided false whiskers. No eye marks were added below the dense curls.
- Review used [Black dog head tilt](https://commons.wikimedia.org/wiki/File:Black_dog_head_tilt.jpg) by Reid Campbell, [a charcoal Labrador](https://commons.wikimedia.org/wiki/File:Labrador_Farbe_charcoal.jpg) by Sciencia58 and [an Arctic fox](https://commons.wikimedia.org/wiki/File:Arctic_fox_sits_in_the_ice_and_snow_in_the_winter.jpg) by Jonatan Pie. Retain the small wet glints on dark coats and do not turn a white throat into a cutout. These and the previous coat studies informed the abstention check.
- Two additional validation images were inspected after fixing the automatic settings. [Japanese spitz Simba Tsar Zverei](https://commons.wikimedia.org/wiki/File:Japanese_spitz_Simba_Tsar_Zverei.jpg) by Yuliya Strizhkina and Ilona Didkovska has a narrow distant eye. [White cat](https://commons.wikimedia.org/wiki/File:White_cat_(29928888616).jpg) by freestocks.org has a partly shaded cheek. On the first assisted proof the two pale irises filled in too dark. Reducing pressure locally retained the narrow pupils. Review full images and registered details before running an automatic pass.

### Measured limits

The following normal-quality, full-frame trials use the same seed. Error is mean absolute difference in normalized ink from the directed study. Inside and outside use hand-mask values ≥0.975 and ≤0.025. IoU compares the 0.5 contours. These targets deliberately favor portraits on white paper. A broad decrease in error can conceal a lost ear.

| Case | Universal | Animal | Quiet 100% | IoU | Interior ink retained | Surrounding ink removed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| gate | .2047 | .2046 | .0426 | .955 | 99.7% | 99.8% |
| market | .2172 | .1841 | .0477 | .958 | 99.5% | 100.0% |
| wool | .1799 | .1605 | .1295 | .977 | 100.0% | 99.6% |
| tilt | .1207 | .1177 | .1029 | .941 | 99.0% | 94.6% |
| charcoal | .1723 | .1636 | .0897 | .977 | 99.8% | 100.0% |
| pearl | .1469 | .1164 | .0264 | .976 | 100.0% | 100.0% |
| terrace | .1922 | .1707 | .0305 | .895 | 74.3% | 100.0% |

Across six pairs of registered eye windows, all 4,924 aligned raster pixels were unchanged from Animal. The grid disappeared except for faint edge texture. The white cat lost peripheral whiskers and some shaded body fur. On `velvet` the global error fell from .2029 to .0706 while the detail error worsened from .1167 to .1363. Try a smaller amount on dark-on-dark subjects. The fox, `ruff` and `chelsea` abstained with byte-identical PNGs. The spitz ear tips were pale. P04 addresses the latter problem separately.

```sh
npm run references
export CASES=gate,market,wool,tilt,charcoal,snow,ruff,velvet,spitz,chelsea,pearl,terrace
PROOF=1 npm run lab -- background-proof
# Inspect each registered proof first. Choose fresh labels for repeated runs.
npm run lab -- background-original
QUIET=100 npm run lab -- background-quiet
npm run backgrounds -- reports/*-background-original-* reports/*-background-quiet-*
unset CASES
```

## Pale fur · 2026-12-31

P04 in 3.18 adds optional **Pale fur edges** to Realistic and Fine hatching in Animal with Quiet background. Light tips can disappear where the outer shading is gone. The proposed marks are constrained to the local silhouette. The pen follows short sections of the measured brightness step and makes separate open fans of hair perpendicular or oblique to the edge. Local orientation tensors, two smoothed boundary normals and color differences set the tilt and strength. A strong color change can help where relative brightness alone fails. No anatomical points or long whisker templates are inferred.

The first pass left very short sawtooth clusters. Longer strokes based only on the fine normals crossed one another. Coarser normals and a bounded angle correction reduced those crossings. A trial also changed 241 pixels in the sleeping cat's eyelid windows. Absolute brightness and exclusion zones around dark details now prevent that regression. Low-light scenes, low boundary confidence and dark coats can trigger no marks at all. Disabling the option recovers the exact old drawing. The extra marks are appended to Flyaways. Removing both hair layers retains the original underdrawing even for dry pen skips. Old recipes do not enable the option.

### Registration and evidence

Four CC0 photographs extend the previous background set. See `lab/crown-studies.mjs` and `lab/light-studies.mjs`. Directed studies retain the shape of each ear, the closed lids on the cat and the line of the mouth. The assisted forehead of the puppy initially had a diagonal band. Reducing the pressure there and adding upright tufts gave it a softer shape.

- The [Samoyed in the woods](https://commons.wikimedia.org/wiki/File:Samoyed_in_the_woods_(54052050412).jpg) by PeCeT_full and the [sleeping cat](https://commons.wikimedia.org/wiki/File:White_sleepy_cat.jpg) by ABCDéLTDP revealed defects, so they are diagnostics for this pass.
- The independently sourced [Samoyed puppy](https://commons.wikimedia.org/wiki/File:%D0%A9%D0%B5%D0%BD%D0%BE%D0%BA_%D1%81%D0%B0%D0%BC%D0%BE%D0%B5%D0%B4%D0%B0.jpg) by ALEEN and [Arctic fox](https://commons.wikimedia.org/wiki/File:Arctic_Fox_(24434689591).jpg) by Mathias Appel were held for the final comparison. Both have detailed directed studies and independent photo registration.

`lab/check-fringe.mjs` compares the same crop, ink, quality, seed, base hair settings and full background reduction. Each column samples four pixels above through 24 below the directed outline at study scale. A blank column has no local ink over .038 after a radius-two box filter. A lower blank fraction alone can reward a solid ring, so inspect enlarged details and compare ink to the directed target as well.

| Case | Blank columns before → after | Mean ink before → after | Directed mean |
| --- | ---: | ---: | ---: |
| woodland | 60.4% → 10.8% | .0152 → .0439 | .0899 |
| pearl | 51.3% → 1.1% | .0180 → .0530 | .0997 |
| gate | 49.5% → 9.6% | .0227 → .0465 | .0787 |
| market | 11.9% → 0.0% | .0287 → .0617 | .0702 |
| terrace | 5.5% → 2.0% | .0641 → .0945 | .1221 |
| ribbon | 27.5% → 13.7% | .0197 → .0395 | .0557 |
| rocks | 28.3% → 27.6% | .1248 → .1405 | .1206 |

The independent puppy gained definition around the crown. The fox's dark ears were already clear and the new marks added too much ink. The option stays off by default. Global ink MAE increased by up to .0009 even on some improved silhouettes. The bright tips can still be faint against white paper. In the 14-case comparison all undercoat PNGs were identical, including the difficult dark-on-dark case. There were no changed pixels in 59,666 aligned samples across 11 sets of eye or occlusion windows. These observations apply to the listed settings only.

```sh
npm run references
export CASES=gate,market,wool,tilt,charcoal,snow,velvet,spitz,pearl,terrace,woodland,dusk,ribbon,rocks
PROOF=1 npm run lab -- pale-proof
# Inspect full portraits and aligned crops before automatic trials.
QUIET=100 COAT=1 npm run lab -- pale-base
QUIET=100 COAT=1 FRINGE=1 npm run lab -- pale-edge
npm run fringe -- reports/*-pale-base-* reports/*-pale-edge-*
unset CASES
```

## Sea and sky · 2026-12-31

The directed studies precede each trial. Inspect the paper and the registered details. In `lab/coast-studies.mjs` the water marks follow individually placed bends with short broken reflections, separate dark silhouettes, light rims, a reserved foam line and varying pressure. The automatic path receives the same unmarked crop as Universal. All eight new photographs are CC0. The source URLs, authors, crops and SHA-256 digests are in that file. The Unsplash captures below predate the June 2017 license change.

- [Aditya Siva](https://commons.wikimedia.org/wiki/File:Paddleboarding_at_Trincomalee_(Unsplash).jpg) supplied the bent sunrise horizon, [Ethan Robertson](https://commons.wikimedia.org/wiki/File:Sand_beach_by_the_ocean_(Unsplash).jpg) the shallow focus and glare, [Ramiro Cardozo](https://commons.wikimedia.org/wiki/File:View_of_a_horizon_from_a_beach_(Unsplash).jpg) the sea stacks, and [Karthika Manikandan](https://commons.wikimedia.org/wiki/File:Beach_with_a_cloudy_blue_sky.jpg) the overcast water.
- [Rowan Heuvel](https://commons.wikimedia.org/wiki/File:Blue_car_under_blue_sky_(Unsplash).jpg) and [Brandmeister](https://commons.wikimedia.org/wiki/File:Blue_Mustang.jpg) supplied blue vehicle controls. Existing surf, pier and stream studies test foam, mountains and a waterfall.
- Review after freezing the detector used [Julianibarra's panorama](https://commons.wikimedia.org/wiki/File:Waikiki_Beach,_Hawaii.jpg) and [Brodie Vissers' aerial shore](https://commons.wikimedia.org/wiki/File:Tropical-beach.jpg). Both remain validation cases for later work. The panorama shows tiny swimmers. The aerial breaker has no horizon.

A simple gradient search confused a bright sunrise band 38% down the picture with a horizon near 60%. Color alone also picked up the cars. On a grid up to 384 pixels across, require a broad transition, calm sky and a rise in repeated vertical changes below it. Favor a sustained, cool band of ripples. Stop at a persistent change in color or direction. The sunrise estimate moved to 58%. The renderer adjusts existing marks around their centers, checks the original and proposed cubic hulls against a summed-area barrier, subdivides ambiguous hulls and skips the Structure layer and paper recovery. Testing just the endpoints left stray diagonals at the transition. A single large bounding box preserved too many crossing marks around rocks.

Measurements below use a normal full-frame pass at seed 928371. The variation fraction is the sum of absolute horizontal pixel differences divided by the sum of absolute horizontal and vertical differences in a preselected water window. Lower indicates more horizontal marks. Zero would erase useful wave detail. Measure distance from the directed study as well as reduction from the base.

| Open water | Directed | Universal | Landscape | Sea and sky |
| --- | ---: | ---: | ---: | ---: |
| Surf | .393 | .382 | .338 | .213 |
| Paddle | .267 | .405 | .366 | .226 |
| Footprints | .238 | .322 | .314 | .265 |
| Headlands | .245 | .402 | .355 | .247 |
| Squall | .185 | .324 | .312 | .268 |
| Waikiki | .248 | .271 | .278 | .255 |

All six windows lost diagonal variation. Five moved closer to the directed treatment. Surf became too horizontal. Mean MS-SSIM to the drawing was .7280 for Universal, .7225 for Landscape and .7468 with Sea and sky. Against the photograph the means were .6474, .6740 and .6782. The average absolute horizon offset was .90% of frame height. The two blue cars, pier, stream and overhead breaker kept identical PNGs. The option stays off by default.

The paddleboard, silhouettes and small dark marks remain visible under magnification. The sky can look streaky and low surf still contains long diagonals. Ink differences near the swell below the swimmers reached .045 mean absolute error relative to Landscape. Do not assume unchanged pixels in an entire protected neighborhood. Uncertain horizons and strongly tilted viewpoints are reasons to retain the original drawing.

```sh
npm run references
export CASES=paddle,footprints,headlands,meadow,mustang,squall,waikiki,tropic,pier,surf,brook
PROOF=1 npm run lab -- coast-proof
# Check full drawings, figures and rock silhouettes before automatic passes.
npm run lab -- coast-base
COAST=1 npm run lab -- coast-proposal
npm run coast -- reports/*-coast-base-* reports/*-coast-proposal-*
unset CASES
```

## Line balance · 2026-12-31

Four directed CC0 studies in `lab/line-studies.mjs` cover different reasons to preserve a mark.

- [Vera Kratochvil's pale cat](https://commons.wikimedia.org/wiki/File:Cat_with_green_eyes.jpg) has asymmetrical reflections bordering vertical pupils. Reserve the glints separately.
- [Leroy Skalstad's lateral light portrait](https://commons.wikimedia.org/wiki/File:Black_bearded_man_smiling,_2442565.jpg) has a narrow smile beneath a moustache, bright beard curls and a hand against a cheek in deep shade. The initial hand almost disappeared. The revised study separates its shadow from the beard.
- [William Stitt's concentrated gaze](https://commons.wikimedia.org/wiki/File:Face_portrait_(Unsplash).jpg) has dark, lowered brows and closed lips. The initial lower lip read as teeth. The directed drawing restores the faint internal tone. This remains difficult in the automatic treatment.
- [Toa Heftiba's closed eyes](https://commons.wikimedia.org/wiki/File:Closed_Eyes_(Unsplash).jpg) call for two uninterrupted lids with no invented pupil. The latter two Unsplash photographs were published before June 2017.

A layer alone is a poor predictor of function. In Realistic, the first shading pass follows local structure, later passes cross, and Finish contains both deep hatches and small accents. The initial layer switch left stray long lines and drained dark pupils. The correction records a continuous signed fraction per original stroke. Positive values indicate hatching, negative values indicate deep shading and the remainder contributes to line work. Compare local contrast with a wider neighborhood to retain compact dark accents and reclassify sweeping marks over flat areas. Keep all recovery marks unchanged. The mix follows a dry pen split, background exclusion and the layer mask. Apply it after the sampled pen and before manual edits. At 100/100/100 return the original object. The worker cache includes the additional buffer in its memory limit.

The following trials held frame, quality, seed, subject and base geometry fixed. The image measures are paired means in each trial. The trials have different subjects and protection settings.

| Setting | Studies | Directed MS-SSIM, Universal / subject / adjusted | Photo MS-SSIM, Universal / subject / adjusted |
| --- | ---: | --- | --- |
| Lighter shading, 124/56/62 with expression protection | 14 | .7243 / .7272 / .7336 | .6309 / .6331 / .6241 |
| Lines only, 145/0/0 without protection | 10 | .7084 / .7108 / .6925 | .6019 / .6050 / .5675 |

With protection, five uncertain portraits stayed byte-identical. Maximum movement of the squared ink centroid in the nine registered eye and lip windows on three active portraits was .005 pixel. Six drawings improved against the directed study, three lost similarity and five were unchanged. Reducing the tonal passes can actually darken a heavily textured surface when line pressure rises.

In the second trial, mean ink at the two pale cat catchlights stayed below .053 and pupil windows retained over .81. The two dark centers in the concentrated gaze retained .824 and .779. The side-lit smile is still recognizable, but its unprotected mouth window shifted 6.91 pixels in ink centroid when broad shading was removed. Lines only improved similarity to four directed studies and erased useful values in other drawings. It is a deliberate stylistic extreme. Leave the mix neutral or enable Preserve expression for portraits.

```sh
npm run references
export CASES=jade,sidelight,tension,exhale,gate,ribbon,beard,lapel,brim,jemison,fisher,chelsea,table,mustang
PROOF=1 npm run lab -- balance-proof
# Inspect before comparing automatic variants.
EXPRESSION=1 npm run lab -- balance-base
EXPRESSION=1 BALANCE='{"line":124,"hatch":56,"shade":62}' npm run lab -- balance-light
npm run balance -- reports/*-balance-base-* reports/*-balance-light-*
export CASES=jade,sidelight,tension,exhale,brim,jemison,gate,mustang,chelsea,table
npm run lab -- tonal-base
BALANCE='{"line":145,"hatch":0,"shade":0}' npm run lab -- tonal-lines
npm run balance -- reports/*-tonal-base-* reports/*-tonal-lines-*
unset CASES
```

## Connected edges · 2026-12-31

P07 in 3.21 adds an optional pass to Realistic and Fine hatching. Six new CC0 studies are registered in `lab/edge-studies.mjs`. Use the linked source pages for provenance. The four Unsplash releases predate the June 2017 license change.

- [Tobias van Schneider's staircase](https://commons.wikimedia.org/wiki/File:Level_D1_Concrete_Staircase_(Unsplash).jpg) contrasts small perforations with long joints, lettering and the changing pitch of concrete stairs.
- [Tomasz Rynkiewicz's cornice](https://commons.wikimedia.org/wiki/File:Corner_of_building_and_windows_(Unsplash).jpg) has an acute tip and peeling plaster. [Samuel Zeller's white walls](https://commons.wikimedia.org/wiki/File:White_Bauhaus_architecture_(Unsplash).jpg) have smooth curves and slim bands of glazing.
- [Darius Soodmand's bicycle](https://commons.wikimedia.org/wiki/File:Bike_against_brick_wall_(Unsplash).jpg) needs separation between thin spokes and mortar. Extra revolutions of the pen kept background highlights from crossing both tires in the directed drawing.
- [Colin McLaughlin's backlit stairs](https://commons.wikimedia.org/wiki/File:Stairs_and_handrails.jpg) and [Alexander Andrews's white bicycle](https://commons.wikimedia.org/wiki/File:Bike_with_window_and_ivy_(Unsplash).jpg) provide complementary checks on opposing light conditions. Inspected the directed studies and kept these two out of the initial quick adjustments. They belong to the validation set.

Find luminance transitions at two scales. Thin each ridge on its dominant axis to avoid competing paths on a diagonal. Interpolate the peak, then join only reciprocal candidates with similar signed normals and measured support. On sharp turns break the tangent. Fit cubic handles to the chord-length samples with least squares. Split at excessive deviation and overlap tapered ends within a section. A loop may close only if its measured links form a cycle.

A narrow wire can be thinner than the filter. Separately follow dark centers with lighter flanks, checking the centerline between samples and again at wider offsets. An early near-only pass linked the perforations into spurious diagonal scratches. The wider check rejected most of them. The isolated layer still misses some spokes against uneven mortar.

A first centered pass actually degraded position. Across the eight measured scenes, mean offset rose from .437 to .573 study pixel. Deposit ink to the dark side and recover a narrow highlight on the light side instead. Both strengths respond to the sampled values. The custom pen, dry nib, layer list, replay and exports see the result as ordinary strokes. In Person with Preserve expression, test the whole cubic hull before adding a stroke. An uncertain face disables the pass.

### Registered edge checks

`lab/edge-strips.mjs` samples bands drawn on eight photographs. Within three pixels of each prescribed position, locate the strongest signed transition across the normal. Ignore contrast under .105. Look up to two pixels to either side for a matching transition in the drawing. Count a hit at contrast ≥ .23 within 1.25 study pixels. Offset is the absolute peak shift with a two-pixel penalty for a missing edge. Longest miss is the longest consecutive run of eligible samples without a hit on one band. The means weight photographs equally. A directed drawing may deliberately omit a photographed boundary. Use the measurements for registration and continuity. Assess aesthetic quality separately.

There were 11,537 eligible positions. A gap is a consecutive miss of at least four positions.

| Eight measured scenes | Directed | Universal | Subject | Connected edges |
| --- | ---: | ---: | ---: | ---: |
| Hit rate | .766 | .940 | .931 | .964 |
| Mean offset, px | .746 | .450 | .437 | .290 |
| Gaps per picture | 18.00 | 3.38 | 4.50 | 1.63 |
| Longest miss per picture | 49.00 | 11.88 | 13.75 | 7.13 |
| Contrast | .492 | .585 | .570 | .635 |

All eight improved on both hit rate and position over their subject setting. The longest miss shrank in seven and held at seven positions on the white bicycle. The mean MS-SSIM against the photograph went from .6595 to .6601. Against the directed drawing it **fell** from .7542 to .7465. The greatest disagreements are on the perforated panels and brick wall. Both are more emphatic than the selective drawings. Leave the feature opt-in and check the surroundings before printing.

Five portraits with Preserve expression were also inspected. The concentrated gaze and closed eyes gave no reliable anchor set and stayed byte-identical. The largest eye or mouth centroid shift in the other three was .0014 study pixel or less. The closed-lip value problem remains separate. Additional tests cover interrupted one-pixel wires, masks, parallel gaps, a sharp corner, dotted fields and circles across four radii and three edge softnesses. A browser test isolates the new layer, hides it and reloads the saved settings with a sampled pen, manual edit, hidden Shadows and a graphite tip.

```sh
npm run references
export CASES=flight,corner,arcade,bicycle,landing,ivy,car,window,beacon,rocket,tension,exhale,brim,jemison,fisher,table
PROOF=1 npm run lab -- edge-proof
# Check the directed views before running the variants.
EXPRESSION=1 npm run lab -- edge-base
EXPRESSION=1 CONTOURS=1 npm run lab -- edge-proposal
npm run edges -- reports/*-edge-base-* reports/*-edge-proposal-*
unset CASES
```

## Crosshatch angle · 2026-12-31

P08 in 3.22. Open the CC0 records below for the source photographs. `lab/cross-studies.mjs` specifies the crops, authors, checksums, individual pressure maps, contours and reserved lights. `lab/hatch-bands.mjs` lays short cubics along and across hand-placed bands. Inspect all seven proofs before running automatic variants.

- Development involved [opposing spoons](https://commons.wikimedia.org/wiki/File:Metal_Chinese_spoon_-_01.jpg), [folded cotton](https://commons.wikimedia.org/wiki/File:White_towel_%2823403430576%29.jpg) and [weathered skin](https://commons.wikimedia.org/wiki/File:Wrinkled_hand_-_DSC01563.jpg). Rework the light on the stems, vary the spacing of cotton loops and keep the underside of the thumb in shadow.
- Validation used a [splayed hand](https://commons.wikimedia.org/wiki/File:Human_hand.jpg), a [silver spoon](https://commons.wikimedia.org/wiki/File:Soup_spoons_MET_1971.230.40-.50.jpg), [suspended fabric](https://commons.wikimedia.org/wiki/File:White_towel_in_tiled_bathroom_%28Unsplash%29.jpg) and [interlocking hands](https://commons.wikimedia.org/wiki/File:Hands-699486.jpg). The first directed wrist resembled a woven sleeve. Shorter, staggered arcs and small irregular creases reduced the interference.

Realistic and Fine hatching tag return strokes separately from the main pass. Measure the difference between the stroke chord and the local primary direction modulo half a turn. Preserve the two return families. Turn a cubic around its chord center toward the requested relative angle, easing off in textured areas. Only accept smaller angle errors. An integral image and subdivided Bézier hulls protect boundaries along the original and proposed curves. Exclude protected faces, catchlights, compact accents and the existing Sea and sky band. The initial gate held most fabric strokes. Adjusting the sensitivity to weak neighboring texture moved 2,512 return strokes instead of 1,353 on the towel while retaining a conservative 484 of 27,128 on the paired spoons.

| Experiment | Turned / return strokes | Mean absolute angle error on turned strokes | Largest blank paper change | Largest shadow change |
| --- | ---: | ---: | ---: | ---: |
| Realistic, 45°, 11 photos | 36,853 / 272,902 | 35.36° → 5.55° | .000232 | .000550 |
| Fine hatching, 30°, 7 photos | 206,864 / 391,227 | 33.32° → 3.43° | .000124 | .000391 |

Angle error measures how well the control responds on the selected strokes. It cannot establish fidelity. Measure blank paper below .04 density on the rendered detail. For shadow depth, register the darkest fifth of the directed detail once and measure mean ink on those same pixels in all four views. Layer boundaries, stroke counts and pressure stay fixed. Overlap can still change local density.

| Realistic, mean detail | Directed | Universal | Subject | Subject at 45° |
| --- | ---: | ---: | ---: | ---: |
| Blank paper | .3429 | .2867 | .2862 | .2862 |
| Shadow depth | .6310 | .6867 | .6849 | .6848 |
| Orientation coherence | .7918 | .8084 | .8104 | .8036 |
| MS-SSIM against directed | 1 | .6344 | .6401 | .6371 |

Keep the original angles by default. Realistic changes the cast shadow beneath the hand without blurring its small creases. The 30° option made Fine hatching more directional (.5629 to .6110 coherence). It still overfills the dark ground of the clasp. Overall, Fine hatching at 30° scored .4961 on directed detail against .4965 at the original angle and .5573 for Universal. The automatic open hand has too much coarse texture. See P21. Six portraits with Preserve expression retained the same aligned eye and mouth details. The three uncertain portraits were byte-identical throughout. For all runs the checker requires identical directed and Universal PNGs between the two folders.

```sh
npm run references
export CASES=cutlery,linen,knuckles,hand,silverware,drape,clasp
PROOF=1 npm run lab -- cross-proof
# Inspect complete drawings and details.
STYLE='fine hatching' npm run lab -- cross-fine
STYLE='fine hatching' CROSSING=30 npm run lab -- cross-narrow
npm run crossing -- reports/*-cross-fine-* reports/*-cross-narrow-*
export CASES=$CASES,denim,sewing,window,table
npm run lab -- cross-base
CROSSING=45 npm run lab -- cross-angle
npm run crossing -- reports/*-cross-base-* reports/*-cross-angle-*
export CASES=brim,tension,exhale,jemison,fisher,lapel
EXPRESSION=1 npm run lab -- cross-face
EXPRESSION=1 CROSSING=45 npm run lab -- cross-guard
npm run crossing -- reports/*-cross-face-* reports/*-cross-guard-*
unset CASES
```

## Guided brush · 2026-12-31

P09 in 3.23. The photographer supplies the stroke direction. This is a local correction after the automatic drawing. Direction retains the original straight gesture so that older settings replay correctly.

Three new CC0 studies are registered in `lab/guide-studies.mjs`. Inspect [porcelain by Douglas Perkins](https://commons.wikimedia.org/wiki/File:Coffee_and_white_saucer.jpg), [a satin bow by Nithyashree Balasupramaniyan](https://commons.wikimedia.org/wiki/File:Gift_ribbon_flower.jpg) and [fabric samples by Thegreatmutata](https://commons.wikimedia.org/wiki/File:Fabric_swatches.jpg). The cup uses staggered curved hatching and a narrow band reserved along its rim. The ribbon uses paired bands at the gold edges and denser return strokes behind the knot. The first swatch study showed checks through the overlying cloth. Additional paper passes before laying down the next piece fixed that.

The editor builds a color field up to 512 cells across on the exact photographic crop. Short color differences protect wires. A longer, smoothed comparison catches a soft but sustained boundary. A third check in dark areas looks for smaller changes across a longer distance. Initial trials moved 949 stroke centers in the wood beyond the cup. The wider comparison stopped that leak. The towel still moved 37 centers in the shadow below its hem. The low-light check held those in place.

Sample a cubic until the first barrier. Propagate its tangents by an eight-neighbor shortest path with increasing cost at small edges. Block corner cutting. Check both the original and turned cubic against the connected region using subdivided hulls. Use the resulting angle at the center with a smooth falloff, retaining length, bend and pressure. Skip structural lines, recovery strokes, uncertain protected faces and the expression band. Only the normalized gesture, tool, strength and radius enter the edit history. The preview and drawing use the same Canvas rasterization settings. Separate highlight overlays never enter a download.

### Replaying a gesture

`lab/guide-trials.mjs` holds ten gestures and neighboring control rectangles plus three portrait checks. Each of the two brushes receives the same endpoints. Only Guide direction reads the intermediate points. Terrain thresholds were adjusted on the cup, towel, paired spoons and wrinkled hand. The other six are validation. Compare registered PNGs against a subject run with no edits. The two brushes selected different strokes, so their angular errors are measured on separate populations.

| Ten gestures | Original Direction | Guide direction |
| --- | ---: | ---: |
| Moved strokes | 381,718 | 36,193 |
| Structural strokes moved | 182,722 | 0 |
| Centers moved inside neighboring windows | 22,875 | 0 |
| Changed output pixels in those 553,374 pixels | 275,176 | 0 |
| Mean error to nearest gesture tangent on selected strokes | 44.04° → 20.06° | 62.23° → 29.63° |
| Mean detail MS-SSIM against directed study | .4768 | .4937 |

Universal scored .4982 on those details and the unedited subjects scored .4977. Guiding the cup softened the rigid diagonals but did not recover its full profile. See P22. One very textured start on a knuckle and one on the satin trim were blocked. They remain in the table as unchanged results. In a separate interaction check, starting within the planes turned 73 and 1,025 strokes respectively. The alternative paths in study coordinates were `[64,51,91,94,146,91,184,132]` and `[76,254,92,228,124,215,147,205]`. The same control rectangles retained all their stroke centers.

The three portrait gestures left the registered eyes and mouths pixel-identical. One changed shading outside the protected area. The other two drawings remained byte-identical. Tests also cover an equal-brightness color boundary, a narrow line, oblique travel, a cropped source, tilted ends, protection, release, cancel, undo, exact preview and recipe replay.

```sh
npm run references
export CASES=saucer,satin,remnants,drape,linen,silverware,cutlery,hand,clasp,knuckles
PROOF=1 npm run lab -- guide-proof
# Review the studies before processing the automatic branches.
npm run lab -- guide-base
GUIDANCE=direction npm run lab -- guide-straight
GUIDANCE=guide npm run lab -- guide-curve
npm run guide -- reports/*-guide-base-* reports/*-guide-straight-*
npm run guide -- reports/*-guide-base-* reports/*-guide-curve-*
export CASES=brim,tension,jemison
EXPRESSION=1 npm run lab -- guide-face
EXPRESSION=1 GUIDANCE=guide npm run lab -- guide-portrait
npm run guide -- reports/*-guide-face-* reports/*-guide-portrait-*
unset CASES
```

## Portable looks · 2026-12-31

P10 in 3.24. This changes comparison and file handling. Drafts use the same worker and the same order of pen, line balance, local edits and layer filtering as a final drawing. Only the selected result can launch a higher budget. The photo is registered using the draft's source rectangle and paper margin. Click a detail in the photo to magnify all views together. A draft is an approximation of a higher budget. Fine highlights, automatic framing and measured face confidence can change with resolution.

- With networking disabled after startup, open the CC0 cup and fabric photographs from [Guided brush](#guided-brush--2026-12-31) and the smiling portrait from [the surface studies](../lab/surface-studies.mjs) in the browser. Use the full source files. Set Objects, Draft, Fountain, Natural tips, Connected edges, 45° and Sepia on the cup. Save the active look. Import it on the cup, fabric and a protected Person portrait.
- In all three trials the selected draft and the current draft after applying it had byte-identical PNG data URLs at 1,120 px. The ink changed on the fabric and face. The portrait stayed in Person with protection on. The smile was still legible. No additional HTTP requests occurred. The light underside of the cup still loses part of its arc, tracked in P22.
- The browser check in `scripts/check-looks.mjs` takes the style from a drawing with a measured pen and a hidden layer to a different image. It checks cancel, zoom, malformed groups, transfer, re-export, memory release and narrow screens. `tests/looks.test.mjs` covers the field whitelist, old settings, expression protection and strict decoding. Loaded styles are held in memory until cleared or the tab reloads. Closing the dialog terminates its worker and drops its rasters.

## Colored paper · 2026-12-31

P11 in 3.25. The three historical inks on white keep their original palettes and renderer. A custom pair has a base ink, a light and a dark accent derived from signed channel differences, and the selected paper. Swapping to light ink reverses the apparent tones. The same marks carry the same coordinates, pressure and timing. Choosing a background does not launch a new drawing pass.

The first tinted raster implementation overlaid paper-colored fibers. Premultiplied alpha rounding changed blank margins by up to three channel levels. Rendering onto transparent ink, removing ink at highlights and fiber contacts, then adding opaque paper behind it reduced all three blank-channel errors to zero. The SVG uses a luminance mask for the grain. Closing each microscopic fiber with two semicircles avoids thin strokes dropping out of that mask. This increases the SVG size for a textured, tinted sheet.

- Run `node --test tests/colors.test.mjs` and `npm run ink`. The 26-unit contact card at 260 px covers all six natural tips on cream, blue and slate papers. The 18 colored cards replayed pixel-for-pixel. Native canvas and decoded SVG retained the blank margin. Relative RGB error was under 3.5% and coverage error under 1.5%. Full recovery followed by another mark also worked for dry, tapered and continuous paths.
- Run `npm run check`. The desktop and mobile paths verify the exported 4,800 px PNG background, SVG geometry, replay and recipe round trip. In the independent Chrome SVG check at 260 px, the pale graphite sample improved from 6.01% normalized red-channel error to 5.56% against the native raster. Its integrated red-channel difference fell from 1.97% to 1.23%. Browser antialiasing is still scale-dependent. At 78 px the two methods disagree on small specks and at very large zoom the closed outlines can resolve differently from round strokes. Do not expect identical pixels across vector viewers.

## Calibrated contact · 2026-12-31

P12 in 3.26. Select Scale in Sample a pen only if the physical width of the crop or the original scanner dpi is known. Automatic resampling and a projective correction can reduce resolution. The corrected page is limited by the smaller local scale of the mapping sampled over a grid. A narrow or distant part of the page can make calibration fail. The old unscaled route and pen file format remain available.

The detector measures both sides of a dark valley against local paper. Consecutive cross sections estimate the tangent and correct for slant. A sharp flat core uses an area estimate. A soft peak uses half-maximum crossings with a bounded correction for pixel and interpolation spread. The two 10th, 50th and 90th percentile triples describe width and relative darkness. Spread initializes tip stiffness. For the same deposit, reducing stiffness narrows lower-pressure marks. Deposit affects opacity alone. Dry tips retain the original pressure for their silhouette in the stroke file. The mapping is bounded around a 0.44 mm reference. Pressure, nib flex, paper absorption and scanner response cannot be recovered separately from a flat image.

Run `npm run contact:proof`, inspect `reports/contact/assisted.png` and the unmarked crops, then run `npm run contact`. The [source list](../lab/contact-sources.mjs) pins the downloads and contains the measurement guides. The app sees only the crop and a scale. The guided readings share the source raster, so they are reference estimates with their own error.

- On [Glrx's CC0 vellum](https://commons.wikimedia.org/wiki/File:Lines_on_Vellum_600dpi.png) the guided medians were 0.552, 0.436 and 0.413 mm for fountain, gel and graphite. At 600 dpi the automatic readings were 0.548, 0.433 and 0.419. All 15 readings from 180 through 600 dpi were within 0.05 mm of the guided medians. These lower resolutions were resampled from the same scan. Soft graphite widened enough to reverse the order of the two thin marks. At 150 dpi the gel mark failed. At 120 dpi only the fountain sample passed.
- Two [public-domain copies of a manuscript](https://commons.wikimedia.org/wiki/File:Constitution_of_the_United_States,_page_1.jpg) have conflicting density tags. Use the median sheet width across 19 rows and the [documented 23⅝ inch width](https://prologue.blogs.archives.gov/2012/09/07/constitution-225-friday-facts/) for an approximate scale. On the broad W, 2.309 and 2.284 mm compared to guided 2.242 and 2.296 mm. The cracked numeral produced an abstention on the larger copy and a 1.047 mm estimate on the smaller one. The differing resolutions do not establish independent scanner captures.
- On two public-domain reproductions of Dürer's hands from [Google Arts and Culture](https://commons.wikimedia.org/wiki/File:Albrecht_D%C3%BCrer_-_Praying_Hands,_1508_-_Google_Art_Project.jpg) and [Web Gallery of Art](https://commons.wikimedia.org/wiki/File:Albrecht_D%C3%BCrer_-_Study_of_an_Apostle%27s_Hands_%28Praying_Hands%29_-_WGA07062.jpg), the automated check declined both the finger and the hatching in each image. Use the 197 mm paper width and a corresponding fingertip-to-cuff distance to approximate the scale. The guided widths on the finger alone changed from 0.324 to 0.798 mm. Mixed strokes and unresolved lines remain unreliable.

Repeat the `penbase` and `safelids` experiments above and append `fountain` to each `node lab/transfer.mjs <directory>` command. Compare the assisted reference, Universal, 50% and 100% on the same crop, then check the portrait strips. Across 15 distinct photos at full influence, 1,201,232 of 3,292,604 marks changed. All 2,089,680 delicate marks (width ≤ 0.78, opacity ≤ 0.18, endpoint distance ≤ 2.5 in drawing units, or a recovery stroke) retained their original width and opacity. With expression protection, eight uncertain portraits stayed identical. In four accepted views the largest measured feature shift was under 0.002 px. At zero influence the original PNGs matched byte for byte.

The dog kept the eye reflections. Ink increased from 0.155 to 0.157. On the car it increased from 0.322 to 0.326 and the wall grew more distracting. Error against the directed car study increased from 0.097 to 0.102. The pen is an optional change of style. Leave it off when matching the tonal balance of the assisted studies. The browser checks include two scan resolutions in one group, a corrected sheet, saved pen replay and an error that must leave the previous pen active.

## Vector print · 2026-12-31

P13 in 3.27. The browser exports one local PDF 1.7 page. Preview and export use one millimeter layout. Page dimensions, the visible artwork and the clip rectangle are independent of preview resolution. Cover mode clips the geometry, which remains recoverable in the PDF. Only visible layers enter the file. The photo, file name, recipe and playback position are omitted.

A worker serializes batches of 1,024 paths with streaming Flate compression when available. Coordinates are rounded to 0.001 drawing units and opacity to 0.001. Quadratic caps are raised to cubic curves. Pencil gaps use even-odd fill. The natural-tip paper uses two vector patterns in an alpha mask. Painting patterns directly on a tinted sheet caused white flecks on Ghostscript's blank paper. The isolated alpha pass removed them. Below one dot at 300 dpi, taper the contrast of each fiber and return the missing average lift as a flat alpha. The coverage constants of 0.301 and 0.160 come from supersampling the two tiles, including overlap and wrapped edges.

Run `npm run print` with Poppler and inspect `reports/print/*-compare.png`. For all three rasterizers install Ghostscript as well and use `PPM=12 PRINT_MORE=1 npm run print`. This rerenders the final files at 304.8 dpi and checks the MediaBox and ArtBox values to 0.005 mm, white margins, shifted crop and color coverage. The following values are integrated absolute RGB differences from the specified paper relative to the corresponding canvas preview at print scale. Values above 100% mean more ink. They do not measure whether two marks are in the same place.

| Sheet and drawing | Cairo | Poppler Splash | Ghostscript |
| --- | ---: | ---: | ---: |
| Square, pale graphite test on slate | 99.9% | 99.1% | 97.1% |
| A4, blue complete drawing | 98.9% | 105.0% | 107.9% |
| A4, graphite on cream | 99.5% | 108.1% | 92.0% |
| Letter portrait, pale dry ink on slate, off-center crop | 101.7% | 103.5% | 109.3% |
| A3, sepia fountain with Shadows hidden | 99.3% | 102.6% | 98.1% |
| A5 portrait, continuous black line | 99.8% | 100.4% | 110.5% |

The eye reflections, paper edges and crop aligned in all six comparisons. Continuous curves had the largest relative pixel differences (17–20% of the integrated reference ink). Thin geometry still renders differently at low zoom. The public cat at Draft took about 3.6 MB for ordinary outlines and 32 MB for graphite. Higher budgets may take substantially more memory. Closing the dialog during generation stopped the worker and preserved the original drawing. Actual printer scaling and color profiles were not tested.

`tests/page.test.mjs` checks all six sheet sizes, both crop axes, xref byte offsets, binary stream lengths, tip paths and opacity. `scripts/check-print.mjs` checks clipping controls, a disabled invalid margin, the selected layer count and a complete export from a paused frame.

## Isolated ink · 2026-12-31

P14 in 3.28. The single transparent PNG paints all visible strokes on clear pixels. Highlight strokes remove existing ink. Fibers lift the finished image once. Directly repeating that operation on separate layers left ink under highlights and applied the grain more than once at crossings. The layer exporter walks the stack backwards to distribute those effects.

For each layer, measure alpha `a` over transparent paper and transmittance `T` through every mark, including erasing strokes. Let `m` describe the remaining fraction of the ink after later lifts. Start at the top with the paper texture. Save this layer with alpha `m × a`. For the next layer down use `m × T / (1 − m × a)`. The normal source-over stack then gives each earlier contribution exactly its original factor `m × T` before 8-bit rounding. At a fully opaque pixel with no residual lift the lower content can stay intact. Coefficients are stored in one byte per pixel and processed in strips. Pure erasers affect lower layers. They carry no separate paint. Hiding an exported layer in an editor cannot reverse a lift in an earlier one.

- `node --test tests/archive.test.mjs tests/layers.test.mjs` checks header offsets, independent CRCs, recovery followed by new ink, grain for six tips, layer order, repeated export, the thumbnail and hidden layers. An early ZIP wrote the central header flags two bytes late. Independent readers rejected it. The index now matches each local header.
- `npm run layers` uses unzip, xmllint and ImageMagick for a separate check of the public cat at 1,200 px, Draft, Animal, Full photo, fur and connected edges. Follow the [OpenRaster file layout](https://www.openraster.org/baseline/file-layout-spec.html) and read the [layer stack](https://www.openraster.org/baseline/layer-stack-spec.html) top first. Reassemble all seven images in reverse order, independent of the embedded preview. Compare the stack to the transparent export on white and #172238. Normalized RGB RMSE was 0.00217 and 0.00206 for blue ink, then 0.00133 and 0.00219 for cream. Blue on a blue ground is hard to see even when the files match. The preview flags low contrast.
- Repeat with the browser offline, using Swap ink and paper on cream, then Graphite with Natural tips at 4,800 px. Cancel after the first layer and export again. Only the second operation produced a download. The layered 4,800 × 3,310 px file was 66.8 MB. Reassembling the individual PNGs with ImageMagick gave 0.00138 and 0.00180 normalized error on the same grounds. Large documents can use considerable memory. Reduce the long edge on smaller devices.
- `scripts/check-ink.mjs` verifies shared PNG content, ordinary alpha compositing, missing Shadows, original studio state and an 8-bit RGBA export. The same browser check succeeded with OffscreenCanvas unavailable. That path yields between encodings and can pause the interface while rasterizing one layer.

## Local series · 2026-12-31

P15 in 3.29. One photo at a time shares the studio decoder, frame rules and final visible-layer composition. The worker has a fresh cache for each photo. An interrupted image returns to Waiting. Errors and successful drawings release their input. The queue holds compressed PNGs and 192 px previews until closed. Peak memory still depends on the largest original and all remaining compressed files. On a small device prefer short groups and 1,200 px outputs. Closing the tab loses unfinished work.

- `node --test tests/series.test.mjs` checks stop, resume, skipped images, serialized settings, drawing identity and archive order. `scripts/check-series.mjs` tests the limit, duplicate names, a middle decode failure, an explicit close during drawing, a fresh empty session and the original studio drawing. Clicking the backdrop leaves the queue open. Escape clears it.
- With Chrome offline, choose Draft, Animal, Fur and hair detail, Connected edges, cream paper and hidden Shadows for the public cat. Download one 4,800 px PNG. Start a series with two copies, stop during the second image and save with settings. The first PNG matched the individual file byte for byte (20,397,642 bytes). Resume and save both. The two drawing files matched. The studio preview digest stayed fixed.
- For the limit test, use the two light animal studies, eight coast studies and first two guided brush studies in manifest order. Select Universal, Full photo, Draft and 1,200 px. Instrument File URL creation, revocation and Worker lifetime after page load. One source URL and one queue worker were the respective peaks. Both counts returned to zero on completion. The 12 preview URLs were revoked on close. These counts measure live resources, not immediate garbage collection. There were no HTTP requests. The numbered archive passed `unzip -t` and visual review in order. The light glaze under the rim and near-white sky still lose tone at this budget.

## Independent review · 2026-12-31

P16 in 3.30. The [assessment and measured failures](REVIEW.md) document 45 automatic comparisons on nine held-out photographs. `lab/review.mjs` checks all engine TypeScript files against 3.29. The fixed trials use a shared crop and settings. `lab/review-studies.mjs` contains directed paths. These are kept separate from both the development set and the ordinary blind controls. To reproduce this snapshot, use the 3.30 commit. A later engine should reject the historical trial to preserve the record.

The first directed portrait had an oversized glint and a heavy lip seam. A shorter lift, reduced local pressure and curved hatching restored the small reflection and lip value. The camera needed a darker aperture and lighter milling on the lens. Some tiny lettering remained indistinct. The assisted wave initially had a uniform crossing pattern in the near water. Shorter curved shadows helped retain the broad troughs. Lower pressure in the center of the flower and greater coverage along the pale petals separated more folds. Only after these corrections and a visual check did the five automatic trials run. Each assisted proof matched its final preregistered image byte for byte.

The studio includes optional notes next to the subject controls. Auto reports the final profile and Quiet background reminds users to check the subject at high strength. In offline Chrome the blue wheel reproduced the mistaken Landscape choice. Opening tips preserved all visible pixels. Changing subjects updated the advice at 336 px without horizontal overflow. The guide does not change drawing settings.

## Protecting animal profiles · 2026-12-31

P23 in 3.31. The [paired comparison, photographs and reproduction steps](OUTLINES.md) cover 42 full-frame drawings. Thirty newly directed CC0 photographs carry 198 local measurements. The remaining twelve are existing controls. Two adverse outcomes remain open in P27. Keep the historical review fixed when making new measurements.

A centered, unmarked Animal drawing checks Quiet background in both reading directions. Each pass first estimates the usual minimum cut. The additional code in `src/engine/projections.ts` samples across the contour using normals to a smoothed binary mask. It counts weak crossings and rejects highly elongated or complicated contours. A smooth backdrop has a separate robust color model. The alternate cut on a varied ground compares color and fine texture separately, with a weak position bias. The fine residual uses a grid with at most twice the long edge of the main cut. The aligned proposal snaps to measured light transitions. The last step preserves supported details through the feathering band.

An uncertain alternate cut cannot certify the first. Test agreement in full patches around the focus and above it. Also look for an unexplained connected patch against a roughly stationary surround, with conservative bounds on channel spread. The two accepted masks combine by maximum so a narrow feature survives either direction. If either direction declines or a broad disagreement remains, return the original drawing. Inputs above 832 pixels are area averaged to four source cells per cut cell on each axis. The mirrored read visits the original array in reverse column order. The custom focus, reach and hint path still uses the earlier directed algorithm.

Several alternatives failed. Relaxing the position penalty recovered a nose but admitted pieces of furniture. Texture alone retained long rails. A strict second grid suppressed useful drawings of a pale dog in front of wire. A four-pass test increased browser cost without changing the decision counts on the first validation group. A non-integral sampling ratio left 18% of the grid background in the estimated mask. Repeating the last row or column while testing local disagreement gave excessive weight to frame pixels. Restrict the comparison to full windows.

The browser test checks the displayed package version. The welcome screen was also inspected at 320, 375 and 1,280 px. On narrow screens the version sits below the repository link so the action arrows stay with their labels.

## Light color shading · 2026-12-31

[Examples, measurements and reproduction](VALUES.md) cover P17. Sources, credits, original crops, SHA-256 digests, guides and measurement windows for the new photographs are in `lab/value-studies.mjs` and `lab/warm-studies.mjs`. All 23 additions use CC0 images. An extra crop of an existing independent review file was noticed by the disjointness test. It was excluded, the affected pair was rerun and the catalog now performs that check before a normal proof. The independent file stayed outside development.

### How it works

1. Use the active photo box, mask and a 688-pixel long edge. A red–green response with a larger penalty for yellow than blue separates a small pink region from most ochre skin. Require local agreement at three scales. Measure exposure, soft edges and peaks of reflected light on the existing analysis planes. Check the original green channel too, because exposure normalization can clip a glint and the surrounding skin to the same value.
2. Label connected areas. At least 55% of the eligible pressure must be in one elongated band. Reject tiny marks, broad color casts and low contrast. Use the covariance of the color support to estimate its short axis. Look outward in both directions, up to a few local standard deviations. Require darker material on both sides and at least one steep transition. The measurements cannot identify a lip or separate all fabrics from skin.
3. A double-angle structure tensor follows the color boundary. Short strokes, occasional crossing strokes and continuous pressure come from a separate seeded sequence. Stop both ends at a fall in support. Earlier geometry, pressure, natural tips and dry-pen randomness remain reproducible. Apply the same finish to the additional strokes. Classify them as hatching for line balance and append a removable Midtones layer. An explicit Person drawing with Preserve expression skips the pass entirely.
4. The standalone test swatch uses a raised band, a glint and a dark backing. Rotate it, duplicate it or remove its backing to check for accidental changes. A separate browser check toggles the layer, opens a recipe written before this pass existed and verifies the OpenRaster stack.

### Rejected approaches

- Strong chroma alone produced stripes and shaded a flag. Low chroma alone filled skin and fingernails. An axis test helped with the nails, but left an isolated patch on a cheek in `auburn`.
- A less selective version added 6,525 strokes in `cheer`, including marks near the brows and smile. It also darkened the jacket in `lapel`. Neither drawing changes with the released option.
- Suppressing every bright pixel removed the wet highlight and its surroundings together. The blank patches looked like a row of teeth again. Measuring local peaks before clipping preserved the distinction between a small reflection and a pale area. Brightness is still imperfect near the center of `steam`.
- Showing only the largest improvements would overstate the benefit. The error increased on the last four portraits as a group. Review the actual openings of the eyes and mouth, including the unchanged drawings, before revisiting the default. See P28.

## Colored pencil · 2026-12-31

The [color studies](PENCILS.md) describe the directed references, common palette, exact proof check and measurements on registered color details. Keep the ink baseline and its measurements separate.

## Animal portraits · 2026-12-31

P36 ships in 3.36.0. See the [study designs, sample and replay instructions](FUR.md). Each of 19 CC0 photos has an ink target and a colored pencil target. Read these as comparisons of complete profiles, including their framing decisions and mark budgets. A target shares part of its construction with the baseline. No statistic measures artistic quality directly.

Mean absolute differences use darkness in [0, 1]. The whole photo region is reduced to 128 px on its longer side, each registered feature to 120 px. Average eyes, nose, tongue or toy windows per photo first. Displacement is the mean distance between darkness centers in analysis pixels, excluding missing centers. Auto in this table refers to framing. Universal and Animal are explicit subjects.

| Instrument and frame | Subject | Isolated | Page | Features | Displacement | Missing | Mean marks |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pencil, Auto | Universal, both | 1 | .26850 | .08806 | 1.31 | 0 | 429365 |
| Pencil, Auto | Animal 3.35 | 1 | .26562 | .08807 | 1.32 | 0 | 429365 |
| Pencil, Auto | Animal 3.36 | 8 | .18612 | .08165 | .93 | 0 | 400221 |
| Ink, Auto | Universal, both | 1 | .16171 | .05250 | 1.20 | 0 | 216935 |
| Ink, Auto | Animal 3.35 | 1 | .14938 | .05683 | 1.32 | 0 | 216935 |
| Ink, Auto | Animal 3.36 | 8 | .10447 | .04891 | .72 | 0 | 184630 |
| Pencil, Portrait | Animal 3.35 | 19 | .07811 | .16053 | 8.52 | 1 | 311844 |
| Pencil, Portrait | Animal 3.36 | 19 | .07848 | .09183 | 1.48 | 0 | 367606 |
| Ink, Portrait | Animal 3.35 | 19 | .06505 | .17878 | 9.70 | 1 | 154146 |
| Ink, Portrait | Animal 3.36 | 19 | .05749 | .07167 | 1.16 | 0 | 181638 |

- All 38 Auto Universal controls reproduced their old PNGs. Seven full-scene pencil Animal comparisons were unchanged. With optional strands, seven Auto pencil feature differences averaged .09556 before and .08223 after. Another 33 controls on 11 unrelated photos reproduced the 3.35.0 drawings.
- An early ink crop recalculated exposure within the selected shape. On 14 photos its mean local error grew from .05045 to .08669. Keeping the full-frame stroke plan and applying a matte reduced it to .04643 in that pilot. The shared silhouette preserves the eye in `alpine` and much more of the nose in `topaz`. At full size, small changes in coat direction and short bright strokes inside dark folds matter. At page scale, a missing eye or a heavy cast dominates the entire effect.
- Sixteen photos informed iteration. The three final unseen scenes (`chalk`, `harlequin`, `braid`) all stayed wide in Auto. They show conservative fallback, with no evidence of a better automatic crop there. A forced portrait recovered a lost muzzle in `chalk`, though the tip still fades. The broader mask includes more scenery on the spaniels. Local pencil error in `harlequin` grew from .05733 to .06157. Forced pencil portraits were also slightly worse on the page overall. Preserve **Full photo** and focus adjustment. The largest local Auto errors are `padded` in pencil and `lamp` in ink.
- Mean Auto Animal draw and paint times in concurrent Node runs were 4.02 and 3.22 s in pencil, 4.22 and .99 s in ink. Drawing alone took roughly 3 s before this change. Peak process RSS reached about 1.8 GiB with comparisons and exports in memory. Three development cases with SVG measurement averaged 89.6 MB in pencil and 19.4 MB in ink. These figures describe the lab process, with multiple renderers and canvases. Measure browser memory separately before raising export limits.

## Portrait emphasis · 2026-12-31

R001–R006, 3.37.0. Test whether lowering the priority of small surrounding shapes makes a face more legible without changing the gaze, the smile or the number of paths. See the [matched proofs, method and reproduction commands](PLANNING.md). Ten CC0 photographs, two media, 20 directed proofs and 200 automatic drawings. The proof and its control share an underdrawing. Lower differences indicate closer agreement with that particular interpretation.

Each technique starts from Universal. Emphasis combines R001–R003 in ink and R001 with R003 in pencil. AllValues adds R002 back to the pencil comparison. Focus adds R006 to ink emphasis. Stage also applies R004 and R005. The last two rows of each medium exercise real Person drawings at zero and maximum emphasis. Compare them as a pair. Page and individual windows use mean absolute darkness error. Features averages the two eye regions, nose and mouth. Shift is the mean distance between darkness centers in source crop pixels. Stage time excludes input preparation and drawing. Peak is the process high-water mark through that trial including earlier variants, in GiB.

| Medium | Plan | Page | Features | Eyes | Mouth | Jaw | Surroundings | Shift | Stage s | Peak |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ink | Universal | .11235 | .07005 | .07875 | .06598 | .08622 | .18433 | 1.40 | 0.00 | 1.71 |
| Ink | R001 | .10675 | .06807 | .07689 | .06426 | .08454 | .17681 | 1.41 | 0.22 | 1.73 |
| Ink | R002 | .11163 | .07010 | .07864 | .06616 | .08652 | .18338 | 1.41 | 0.14 | 1.82 |
| Ink | R003 | .07239 | .06879 | .07749 | .06510 | .08380 | .12978 | 1.41 | 0.29 | 1.83 |
| Ink | R004 | .11234 | .07112 | .07993 | .06689 | .08697 | .18437 | 1.39 | 0.26 | 1.87 |
| Ink | R005 | .11235 | .07011 | .07880 | .06606 | .08624 | .18431 | 1.40 | 2.94 | 1.91 |
| Ink | R006 | .10448 | .07003 | .07888 | .06592 | .08622 | .17722 | 1.40 | 0.12 | 1.91 |
| Ink | Emphasis | .07111 | .06808 | .07697 | .06434 | .08311 | .12463 | 1.45 | 0.26 | 1.91 |
| Ink | Focus | .07263 | .06837 | .07742 | .06447 | .08329 | .12555 | 1.45 | 0.29 | 1.91 |
| Ink | Stage | .07269 | .06968 | .07892 | .06559 | .08420 | .12565 | 1.45 | 2.40 | 1.91 |
| Ink | Person | .11221 | .07038 | .07922 | .06616 | .08611 | .18438 | 1.40 | 0.00 | 1.91 |
| Ink | Studio | .07098 | .06831 | .07730 | .06450 | .08301 | .12478 | 1.45 | 0.00 | 1.91 |
| Pencil | Universal | .13986 | .08863 | .08411 | .08463 | .08780 | .20612 | .99 | 0.00 | 3.10 |
| Pencil | R001 | .13862 | .08819 | .08371 | .08419 | .08735 | .20485 | .99 | 0.18 | 3.10 |
| Pencil | R002 | .13973 | .08923 | .08441 | .08550 | .08922 | .20572 | 1.02 | 0.12 | 3.10 |
| Pencil | R003 | .09191 | .08834 | .08385 | .08439 | .08578 | .15805 | .99 | 0.19 | 3.13 |
| Pencil | AllValues | .09153 | .08857 | .08385 | .08488 | .08678 | .15673 | 1.02 | 0.23 | 3.15 |
| Pencil | Emphasis | .09148 | .08798 | .08355 | .08400 | .08536 | .15699 | .99 | 0.17 | 3.15 |
| Pencil | Person | .13992 | .08871 | .08420 | .08469 | .08780 | .20623 | .99 | 0.00 | 3.15 |
| Pencil | Studio | .09150 | .08806 | .08364 | .08406 | .08536 | .15710 | .99 | 0.00 | 3.15 |

- **Transfer.** R001 reduced pressure substantially on an average 27,510 structural marks in ink. The soft jaw transitions in `cascade` held, while a few corners of the beard in `thicket` remained heavy. R003 made the largest difference at page scale. R002 alone helped little. It adjusted 71,700 ink marks on average, with the near-white fraction of the eye windows going from .2386 to .2384. With all three, a tilted mouth and the glare on sunglasses still read clearly. The four middle photographs exposed a pencil regression. On all seven validation photos adding the value pass increased feature error from .09494 to .09575. Leave it out of pencil emphasis.
- **Evidence away from tuning.** On `aviators`, `autumn` and `balustrade`, Person to Studio page error went from .12242 to .07475 in ink and .13904 to .08499 in pencil. Feature error went from .08020 to .07816 and .10054 to .09962. All 20 paired pages improved. The strongest effect is the recession of leaves and surrounding tone. Keep it optional. The profile in `balustrade` was the largest local error in both media (.12951 and .13592 for Studio). Its dark backdrop still competes with the eyelid. The colored eye region of `shadowleaf` got slightly worse (+.00085), as did the ink smile of `aviators` (+.00044). Inspection at print scale found no shift in expression. Eye sockets on `timber` and `thicket` remain too dark. Lip warmth in `cascade` and a harsh tooth boundary in `aviators` need separate tests.
- **Lab decisions.** An initial direction solve introduced 434 abrupt changes among 18,167 quiet neighbors on `canopy`, up from 16. Retaining prior direction through ambiguous votes and pinning brush constraints reduced average field turns above 35° from .1283% to .1057% across the set. Actual mark comparisons fell from 3.443% to 2.497%. Solve energy fell 44.6% on average. Feature error increased. R005 connected 3,247 pairs per drawing, reduced pen-up travel from 151.8 to 70.1 million analysis units, and matched full paint after four replay steps. About .205% of pixels darkened by at least 12 green-channel levels. Its routing cost and new overlaps bought little visible improvement. R006 moved 10,133 strokes per drawing on average. The full Stage combination lost local definition relative to Emphasis alone. Leave all three out of the studio. The tests protect peripheral curves even when other strokes are moved.
- **Cost and reproduction.** Each variant averaged 251,759 ink or 484,532 pencil marks. The 84 repeated ink drawings on the first seven photos matched the earlier PNGs byte for byte. Concurrent Node runs for Studio averaged 4.52 / 4.23 seconds to draw, 1.72 / 5.24 to paint a 2,400 px page, and .45 / 2.52 to serialize a 31.1 / 126.2 MB SVG (ink / pencil). These are lab timings with other processes active. The browser checks also exercise cancellation, mobile layout, recipes, layer and export controls and replay. One browser run changed 34 channel values by a single level when seeking. While seeking, keep the completed preview up to 1,850 px and release it on completion or edit. Export still uses the curves.

## Light and curved form · 2026-12-31

[Plates, sources and reproduction](FORM.md). Check whether softer pressure can separate hands from their own shadows and whether a curved stroke budget can describe glaze without sealing the highlights. For R007, R008, R032 and R009, test if an estimated direction beats the observed image structure. Inspect the lamp, smile, cheek, folds, nail, lip, side, spoon, foot and handle before looking at means. Both studio controls require an explicit choice. The four geometry trials remain in the lab.

The directed studies use frozen `0cecad7` with local changes at fixed cost. Each study shares some of the algorithm's stroke structure. Error here measures distance from an interpretation. All 27 pairs at 2,400 px use Realistic, Universal, Full photo, Normal, Ballpoint, seed 928371. Lower is closer. Detail gives each named window equal weight within a photo and each photo one vote. Page uses a thumbnail. Turns are the fraction of abrupt neighbor changes in quiet regions. Plan is additional milliseconds after shared preparation. Peak is the highest process RSS so far, including references, canvases, SVG and earlier trials in the same process. Times include competing processes. Texture and Relief isolate the two parts of P21.

| Method | Page | Detail | Better / unchanged | Worst detail | Largest increase | Turns | Plan ms | Paint ms | SVG MB | Save ms | Peak MiB |
| --- | ---: | ---: | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Universal | .09525 | .07932 | 0 / 27 | clasp .18917 | — | .02789 | 0 | 610 | 18.70 | 155 | 2084 |
| P21 | .06412 | .06422 | 23 / 0 | timber .13118 | steamcup +.00250 | .02912 | 61 | 609 | 18.70 | 147 | 2084 |
| Texture | .08556 | .07179 | 22 / 0 | clasp .18025 | robusta +.00073 | .02819 | 53 | 616 | 18.70 | 139 | 2084 |
| Relief | .07267 | .07014 | 25 / 0 | timber .13925 | infusion +.00083 | .02879 | 41 | 609 | 18.70 | 146 | 2084 |
| P22 | .09352 | .07866 | 3 / 24 | clasp .18917 | — | .02983 | 43 | 613 | 18.70 | 145 | 2084 |
| R007 | .09526 | .07959 | 0 / 1 | clasp .18917 | flute +.00466 | .02686 | 36 | 613 | 18.70 | 138 | 2084 |
| R008 | .09525 | .07933 | 4 / 1 | clasp .18917 | flute +.00004 | .02799 | 20 | 606 | 18.70 | 141 | 2084 |
| R032 | .09527 | .07961 | 0 / 1 | clasp .18917 | flute +.00499 | .02689 | 33 | 609 | 18.70 | 140 | 2084 |
| R009 | .09437 | .07838 | 21 / 0 | clasp .17717 | flute +.00213 | .02678 | 49 | 609 | 18.70 | 140 | 2084 |

- **Hands.** On eight hand photos, page error fell from .12377 to .06860. Detail fell from .10583 to .07291. Removing ground windows still left a change from .09596 to .07188. On `fingers`, `twilight` and `palmup`, first measured after tuning, detail fell from .09019 to .06575 (.07593 to .06135 without ground). On `hand`, the first adjustments left the main crease at .336 darkness against .258 directed. A stronger pass reduced skin to .178 against .231. Final values were .315 and .220. The crease is still heavy. Wrinkle error on `knuckles` improved by .02014 while older skin remained distinct. The dark slot in `twilight` stayed visible. The distant fingertips in `clasp` still fade. All 27 photos changed, including the glove, clouds, colored glaze and warm faces. Nose error on `timber` rose by .00461. Use this as a subject choice. Keep it off for guarded expressions.
- **Pale glaze.** On the three accepted scenes, page error fell from .05883 to .04326 and detail from .06761 to .06166. On `saucer`, wall darkness went from .05169 to .13883 against .13632 directed. An early .153 overfill and a .122 trial with a hook at the outer flank led to the orientation check. The final pass moved 8,576 strokes. The spoon, gap and foot all improved. On `steamcup`, 8,082 pressure adjustments and zero moves brought .13034 wall darkness down to .10030 against .09424. The cost of bending across the cup is visible in the turn count. The `infusion` confirmation moved 1,696 marks. Detail fell from .04874 to .04476, mostly in the wall and cast shadow. Edge and foot errors rose by .01841 and .01935. Its handle remained open. On `robusta` the handle is too pale to recover confidently.
- **Multiple objects.** The first 21 photos exposed a false wall on `bottles` (+.01242 detail, +.04175 on its wall and +.08161 behind). Requiring both sides of a lip removed the false wall. Four more photographs then exposed the aligned pair in `twopots` (.06480 to .08990 detail). A sustained internal boundary now vetoes the treatment. Its response was .993 at a .35 cutoff. All 224 other outputs in those 25 rerun sets were byte identical. On the final `yuanpair` and `flute`, the conservative check preserved the open spaces and the scalloped lip. It also left a few faint side planes undescribed. Skin, glove and cloud controls were unchanged by P22.
- **Geometry.** A frontal cylinder without the slope correction gave about 21.4° normal error. Large correction (.82) helped there but cost over 21° under oblique light. A .32 mixture gave 16.68°, 11.48° and 12.42° for the frontal and two oblique lamps (−29° and 32°, with the cylinders turned 65° and 26°). Mean confidence was .68, .75 and .77. The projected axes stayed within .20° and the principal axes within .64°. The principal test activated on 82.7–92.4% of the cylinders, 0% of the plane and 2.89% and .31% of the two round domes. Where a direction was absent, keep the original stroke.
- **Tangent continuity and light.** In an early `steamcup` test, turns over 35° rose from .00756 to .052 with normals, .053 with isophotes and .063 with shading. Opposite signs of a nearly perpendicular line can yield opposing bends. Reduce the rotation near that ambiguity. On synthetic colored bands crossing a fourfold cast shadow, log error stayed below .022. Shadow votes exceeded .92 at the neutral step and stayed below .001 at the color edge. On actual stripes, a dark paint boundary remains ambiguous. A local geometric success alone cannot justify altering an eyelid. Final `steamcup` turns were .00700 with normals, .00701 with isophotes and .00688 with shading. R009 improved mean detail but raised the error on the `claret` bar by .000013, the `burnish` smile by .00009 and the `timber` nose by .00016. The principal lines were especially weak on skin. Keep all four experiments separate from the drawing controls.
- **Cost and checks.** The 243 drawings each kept their per-photo count (65,990–265,749, mean 152,151), layer structure and crop. The largest SVG was 32.62 MB. Universal took 1.235 s to draw. The joint research analysis took .938 s, including estimates unused by the studio. Complete studio runs averaged 1.441 s for P21 and 1.258 s for P22. All 54 matched the separate drawing arrays byte for byte. The pre-trial check passed 187 unit tests, the production build and desktop and mobile browser checks. Tests cover look and recipe defaults, protected expressions, export and restoring the original.

## Paper and pressure · 2026-12-31

P35, R010, R011, R015 and R050–R061 in 3.39. [Implementation, provenance and steps](PAPER.md) · [Photo comparisons](review/pencil-paper.webp) · [Graphite atlas](review/graphite-lab.webp) · [Print proof](review/pressure-print.webp). Test whether a sheet that remembers contact can reduce uniform overworking. Separate the high-resolution physical experiments from a bounded vector adaptation. Keep Original as the default.

### Physical samples

- **R010, R050.** Build from the ordered gestures on demand. Reconstructing the same surface across tile sizes, preallocation order, negative indices and fixed-pitch crop origins gave identical readings. The continuous fiber field rotates with the paper. The atlas compares 0.025 mm sampling, a 90° turn and twice the sampling density. A 352 × 112 patch initially touches no tiles and uses 1,376,256 bytes of tile arrays when fully read. The 56-patch run took 1.70 s, peak RSS 321 MiB including image generation. A full sheet at this pitch would be excessive.
- **R011, R051, R054.** A uniform 6B contact at 0.83 on printing paper added .494 and .294 optical units per cell in two identical passes. Darkness rose .379 → .527 and uncovered area fell 4.91% → 3.56%. For independent grade validation, discard the odd swatches **before** estimating the monotone scale. Keeping them in the first fit would leak their exposure. With four sweeps and relative loads 1, .85, .65, .60, .45 and .35, held-out mean absolute darkness error was .05389, worst at 9B (.15555). Do not infer newtons from the scan.
- **R015.** With zero, one, three and six burnishing passes, measured uptake of later graphite was 3418, 2285, 1408 and 1217 relative units. Later color uptake was 4481, 2850, 1754 and 1528. The preceding graphite mass stayed at 13,587. The unmarked circular reserve remained clear. Residual relief prevents the polished surface from becoming impervious.
- **R052–R055.** At 0.74 N for 2 m, initial simulated tip width .224 mm became .253 / .271 / .295 / .433 for 4H / HB / 2B / 6B at the reference orientation. Rolling the pencil by 90° at .8 rad tilt gave .493 / .566 / .667 / 1.247 mm. Their dimensionless indentation proxies under a single full load were .172 / .148 / .120 / .052. Transfer across deep stylus grooves as a fraction of transfer on intact paper was .036 / .195 / .501 / .962 at loads .31 / .48 / .64 / .92. Light hatching leaves the pale channels visible. The order follows measured hardness where available. Absolute wear and groove depths still need a physical calibration.
- **R056–R058.** The worst relative material balance residual was 1.03 × 10⁻¹⁴ over 28 checks. Pushing particles during a later stroke shifted 266 / 1459 units on sparse / dense paper with changes of −.40 / −.25 to the new dose. A narrow / wide / reverse rub moved the sparse centroid +.032 / +.164 / −.143 mm, dense +.030 / +.151 / −.134 mm. Early dragging left a second hard boundary. A tapered distribution and projection through the end caps reduced the duplicate. The stump took 1229 units, released 963, carried 266, released 233 onto clear paper, then 33 on a second sheet.
- **R059–R061.** Center darkness after 0 / 1 / 2 / 6 putty dabs was .06631 / .02706 / .01130 / .00038. Flat white recovery gave .06631 / .01459 / .00321 / .00001 on white. Knockout reduced alpha to .22 after one dab, while white stayed opaque. Lifting preserved compaction. Under fixed light a matte sample shifted .346 → .342 and a compacted one .669 → .602 at unchanged mass. Six overload passes gave 30 and 27 interrupted samples for two seeds, zero under protection or at low stress. This is an optional defect study and a poor default for eyelashes.

RMS roughness in µm, measured at 0 / 20 / 50 passes. The fit uses 6B only. The extra loose particle height experiment with 1.5 or 3 µm scale sometimes helped 8B but degraded 6B. Keep it out of the model. The source's kraft 8B 20-pass mean differs from the average of its listed readings (2.38). Report the published mean and avoid a claim of cross-grade calibration.

| Stock | Measured 6B | Simulated 6B | Measured 8B | Simulated 8B |
| --- | --- | --- | --- | --- |
| Printing | 5.19 / 1.41 / 1.29 | 5.155 / 1.400 / 1.282 | 5.21 / 1.86 / 1.81 | 5.155 / 1.412 / 1.282 |
| Kraft | 5.99 / 2.22 / 1.83 | 5.95 / 2.21 / 1.83 | 5.84 / 2.53 / 2.23 | 5.95 / 2.235 / 1.831 |

### Print and vector surfaces

For P35, test 192 marks at .09 / .24 / .48, a white recovery stroke, two pencil media, three finishes and A5 and A3. Simulate printing at 300 dpi with Poppler. No physical copies were measured. At A5 the light colored pencil patch showed .70% / 2.22% / .41% open paper (Original / Open / Burnished). Its normalized high-frequency residual was .0223 / .0213 / .0182. At heavy pressure mean darkness in the green channel was .635 / .602 / .534 and the share of pale reserve pixels was 3.06% / 4.17% / 5.39%. The marks scale with the sheet.

The original hairline SVG grain gave large renderer-dependent changes. Use filled outlines for the pencil fibers. Against PNG, mean absolute **patch tone** differences in SVG changed .03502 → .00159 at A3 and .07085 → .00364 at A5 in the native renderer. Chrome changed .01319 → .00332 and .01706 → .00340. The small sample SVG grew from 130,836 to 527,138 bytes. PDF averaged .00322 / .00586, worst .01557. These are patch averages, not pixel equality. The browser suite also checks settings, transparency, selected layers, playback and desktop and phone layouts.

### Directed drawings and rejected trials

The first batch covered pale vessels, hands, eyes in sun and shadow, the slit between two fingers, white and ginger fur, a pink flower, sea and parrot. Compare 6 graphite and 9 colored pencil proofs. The original burnishing trial worsened all 15 detail errors (.08808 → .09736 graphite, .09191 → .10998 color). Isolating ten drawings showed that changing the tip and final lift alone made every one worse. Changing absorption alone improved all ten. A revised balance improved 14/15, but worsened the macaw by .00053. In the blue feathers the lightness bias grew from +3.01 to +6.21, ΔE00 8.62 → 10.73. Protecting dark saturated color using the source channel range and lightness brought it to +2.76 and 8.54. Color difference to the photograph there changed 10.50 → 10.23. The model receives no annotation or feather mask.

The second batch reserved seven new photographs and both media. Rework the directed color studies before scoring. Correct a blue cast on the lime, excess yellow on white petals, the sunflower-like center of the gerbera, too much orange on grapefruit and rectangular yellow marks along tomato seeds. The tomato still lacks some depth and the tulip is deliberately high key. Freeze those references before trying automatic finishes. CIEDE2000 passed 34 published pairs in both directions with maximum error .0000495.


### Graphite on registered details

Reconstruct 13 actual path windows in the same local physical frame as their directed controls. Score green-channel mean absolute error at the 55 µm patch pitch, with 17 contact trials per window. This is a close comparison of texture. It has a different reading scale from the page tests. Universal and the directed study are resampled from their 2400 px proofs. No raster patch enters an export. Changing tile width from 64 to 37 produced byte-identical PNGs on all 13. Protection restored all 13 no-chip outputs exactly. The largest measured buffer count for a window was 62.1 MB, including coverage work arrays. Peak process RSS including the two drawings, source, image buffers and temporary objects reached 1236 MiB. Across the 221 trials, maximum relative graphitic mass imbalance was below 1.3 × 10⁻¹³.

| Contact | Detail error | White fraction | Time in ms | Worst detail |
| --- | ---: | ---: | ---: | --- |
| Universal | .0635 | .3069 | 135 | hand .1492 |
| 2B | .1072 | .4230 | 433 | timber .1504 |
| Rotated fibers | .1068 | .4221 | 378 | timber .1493 |
| Kraft | .1098 | .4260 | 410 | timber .1593 |
| 4H | .1173 | .5099 | 404 | twilight .2683 |
| 6B | .1285 | .4085 | 388 | timber .1816 |
| Worn | .1357 | .3418 | 521 | hand .1934 |
| Worn and rolled | .1615 | .2992 | 626 | hand .2297 |
| Groove | .1074 | .4241 | 420 | timber .1522 |
| Polished | .1044 | .4180 | 413 | twilight .1489 |
| Fixed light on polished patch | .1033 | .4180 | 387 | twilight .1470 |
| Displaced | .1036 | .4035 | 689 | hand .1411 |
| Smudged | .1041 | .3831 | 678 | twilight .1495 |
| Stump | .1052 | .4026 | 593 | twilight .1486 |
| Dab | .1077 | .4250 | 404 | timber .1564 |
| Chipped | .1065 | .4271 | 455 | twilight .1506 |

Times cover crop sampling from the pre-painted Universal page or regeneration of the local sheet, excluding full-page drawing, PNG encoding and scoring. Displacement, smudging and the stump improved all 13 compared with the 2B patch. The plain 2B patch lost to Universal on 12/13. The dark eye in `timber` was particularly noisy. The worn tip filled in finger creases and the gerbera pollen. Pale passages through the handle and between fingers remained open, although the 4H lost depth. Reject a microscopic sheet as the default rendering path. Transfer only pressure, partial uptake, grain and bounded compression to ordinary vector marks.

### Studio measurements

Compare 16 colored studies and 13 graphite studies at Normal, Realistic, Universal, full frame and seed 928371. Use a 128 px thumbnail for the page and average registered windows at 120 px per long side for detail. Scores are mean absolute differences in normalized darkness from the directed study. For the animals the directed drawing isolates the subject, so whole-page error includes a background difference. For every drawing, direct studio calls reproduced the Open and Polished mark arrays and impression records exactly. Neither finish changed a centerline, layer break, pencil index or recovery stroke. The dose grid and sampled tip are tested separately as Absorption and Tip, with the same planning cost before disabling half of the result. Unprotected omits the chromatic shadow safeguard.

| Medium / variant | Page | Detail | Better / identical PNG | Worst error | Largest loss | Marks | Plan ms | Paint ms | SVG MB | SVG ms | Peak MiB |
| --- | ---: | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| colored pencil / Universal | .13140 | .08468 | 0 / 16 | cascade .11623 | — | 400265 | 0 | 4048 | 106.07 | 1944 | 2864 |
| colored pencil / Open | .11969 | .07829 | 13 / 0 | cascade .10142 | roma +.00787 | 400265 | 334 | 4671 | 106.07 | 2170 | 2864 |
| colored pencil / Polished | .11598 | .07601 | 16 / 0 | cascade .10187 | — | 400265 | 346 | 4764 | 106.07 | 2136 | 2864 |
| colored pencil / Absorption | .11100 | .07381 | 14 / 0 | canopy .09319 | roma +.00813 | 400265 | 351 | 4492 | 106.07 | 2148 | 3028 |
| colored pencil / Tip | .13854 | .08944 | 3 / 0 | cascade .12690 | amber +.01108 | 400265 | 390 | 4577 | 106.07 | 2277 | 3039 |
| colored pencil / Unprotected | .11456 | .07768 | 12 / 0 | canopy .09551 | roma +.02038 | 400265 | 338 | 4673 | 106.07 | 2156 | 3039 |
| graphite / Universal | .05647 | .06332 | 0 / 13 | timber .14975 | — | 178786 | 0 | 6313 | 175.95 | 3449 | 3615 |
| graphite / Open | .04825 | .05663 | 13 / 0 | timber .14105 | — | 178786 | 128 | 6954 | 175.95 | 3840 | 3615 |
| graphite / Polished | .05021 | .05795 | 12 / 0 | timber .14214 | rubycut +.00012 | 178786 | 150 | 6752 | 175.96 | 3921 | 3615 |
| graphite / Absorption | .04804 | .05549 | 13 / 0 | timber .13783 | — | 178786 | 166 | 6553 | 175.96 | 3689 | 3800 |
| graphite / Tip | .05944 | .06670 | 0 / 0 | timber .15522 | twilight +.00728 | 178786 | 112 | 6752 | 175.95 | 3817 | 3800 |

The plan column is additional time. Normal base generation averaged 2536 ms in color and 1801 ms in graphite. A separate full call averaged 2808 / 2750 ms for Open / Polished color and 2180 / 2452 ms in graphite. Paint at 2400 px. Serialize the regular SVG. Peak memory is the process high-water mark, including previous candidates, verification, full document strings and temporary raster images, not the cost of keeping the pressure grid. Jobs ran concurrently. Large exports remain an issue for P37.

- On the seven reserved photographs, detail error for Universal / Open / Polished was .07539 / .07189 / .06737 in color and .04209 / .03593 / .03715 in graphite. **Burnished** improved all 16 color details and thumbnails, including the tomato and cut lime. **Open grain** improved all 13 graphite details, with one thumbnail regression on the cup (+.00108). Open color lost on the lime, grapefruit and tomato. Polished graphite lost slightly on the grapefruit. The absorption-only average hides the loss of color on red subjects.
- Mean local ΔE00 to the directed drawings was 8.812 / 8.222 / 8.258. To the original photographs it was 7.394 / 8.324 / 8.258. Color fidelity to the photograph **declined** with both finishes. The first batch and reserved photos both show this trade-off. The tip alone preserves more photographic color but tends to over-darken the drawing. Use the optional finishes to vary the handling of the sheet. Keep the existing appearance for previous settings and as the default.
- At matching scale, the polish softens the dense gerbera and the dark ground around the lemon. It preserves the small slit between two fingers. Neither surface fixes the missing divisions in the graphite lemon, orange cast in red fruit, the heavy eye shadow on `timber`, excess light inside the iris on `cascade` or the hard mouth crease. The directed animal eyes sometimes have stylized highlights of their own. Use the photographs for reflection position and size. Continue with P25, P26, P28 and P32–P34.

## Hand movement · 2026-12-31

See [methods, provenance and replay](MOVEMENT.md) for R012, R013, R020 and R044–R049. The hypothesis was that movement timing and shared gestures would give the marks a human rhythm without taking shortcuts across the drawing.

### Timed letters

Use 1,441 letters from even zero-based character classes for development. Reserve the other 1,417 letters from the same writer for the final comparison. Remove timing by resampling each trajectory into 128 equal-distance intervals. Retain the measured total duration and sample count for the comparison. The first development cutoff of .69 chord/length left only one direct gesture. Before the check, lower the direct cutoff to .46 and also score local eighths on all paths. Require 5.5% peak prominence and separation over 7.7% of total duration. The writer averaged 3.38 peaks in the check group.

| Clock or motion | Speed MAE | Peaks | Nearest peak ms | Strongest peak ms | Shape error | Jerk | Max velocity step | ms/letter |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Uniform speed | .522 | 1.26 | 159.8 | 263.5 | .002 | 3488 | 1.274 | .008 |
| Linear by segment | .492 | 1.18 | 130.4 | 196.7 | .002 | 3344 | 1.269 | .008 |
| Minimum jerk | .600 | 4.01 | 42.6 | 131.6 | .001 | 1424 | .634 | .009 |
| Curvature −1/3 | .544 | 4.14 | 53.7 | 204.4 | .001 | 4454 | 1.009 | .010 |
| Sigma | .670 | 3.87 | 36.2 | 122.3 | .013 | 1071 | .542 | .029 |
| Follow | .669 | 3.81 | 40.7 | 136.5 | .001 | 2354 | .924 | .051 |
| Balanced | .569 | 3.86 | 44.1 | 135.8 | .001 | 1881 | .600 | .051 |
| Restrained | .540 | 3.93 | 49.9 | 157.3 | .001 | 1937 | .529 | .050 |
| Curvature −.20 | .524 | 4.19 | 57.5 | 225.9 | .002 | 3579 | .799 | .009 |
| More overlap | .609 | 3.77 | 40.1 | 120.3 | .032 | 844 | .419 | .030 |
| Rounded | .625 | 3.85 | 39.7 | 120.5 | .023 | 840 | .412 | .038 |

Normalize distance by arc length and time by duration. Use the same five-sample binomial filter on speed before matching peaks. Nearest-peak time is a symmetric mean. A match can reuse a peak. The strongest peak often lands on the wrong part of the letter. Shape error measures mean point distance after spatial resampling. Jerk is the RMS second difference of the velocity vector scaled by the squared sample count. Max step is the mean over traces of the largest sampled velocity difference, including entry. The original smooth records score 566 and .290 on these two measures. The full check took 1.44 s and peaked at 242 MiB including archive reading, comparisons and scoring before JSON serialization.

- On development letters, Restrained improved normalized speed MAE slightly over Linear (.414 vs .419). It lost on the check (.540 vs .492). The measured mean log-speed slope with respect to log-curvature was −.214 in development and −.255 on check. The unmodified power law did poorly on jerk. On 929 loops, Sigma scored 35.7 ms nearest-peak error against Minimum's 41.1 ms but lost on speed (.681 vs .592). On just 41 relatively direct letters, Power had the lowest speed error (.437).
- In the check set, 5,273 near-straight eighths (local chord fraction above .996) took 48.77 ms on average. Linear predicted 67.32 ms, Minimum 49.42, Power 45.69 and SoftPower 55.06. Their respective mean absolute errors were 24.03, 10.67, 18.08 and 22.25 ms. For 3,500 tight eighths (below .86), the measured mean was 107.21 ms. Predictions were 84.46, 112.07, 112.90 and 99.13 ms, with errors of 25.33, 28.78, 28.85 and 24.58 ms.
- Direct pulse overlap rounded a turn in the synthetic atlas. More overlap reduced jerk at the expense of 3.2% spatial drift. Keep the original path. Combine eased progress with a weak curvature term for optional inspection. The product clock uses an inexpensive local approximation. The letter comparison does not establish its absolute duration for a drawing.

### Fourteen matched pages

Evaluate six ink, six color and two graphite cases at Normal and 2,400 px with seed 928371. Keep the directed studies and Universal controls from the [form](FORM.md) and [paper](PAPER.md) experiments. A five-image pilot showed small changes from motor memory and a larger apparent improvement from drift. Add Level to test whether lowering pressure alone explains the latter. This is a repeated study on known drawings. Reserve the separately registered graphite fruit and flower as checks on transfer across media. All 11 variants use the same marks and layer cuts as their matched control.

| Variant | Page | Detail | Better / unchanged PNG | Worst | Largest loss | Plan ms | Paint ms | SVG MB | Write ms | Peak MiB |
| --- | ---: | ---: | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Universal | .127633 | .088719 | 0 / 14 | timber 0.15498 | — | 0 | 2431 | 81.87 | 1161 | 3534 |
| Solo | .127672 | .088755 | 2 / 1 | timber 0.15508 | twilight +0.000114 | 18 | 2418 | 81.87 | 1200 | 3747 |
| R012 | .127667 | .088741 | 6 / 1 | timber 0.15509 | twilight +0.000118 | 26 | 2458 | 81.87 | 1180 | 3797 |
| Right | .127618 | .088729 | 6 / 1 | timber 0.15497 | twilight +0.000064 | 32 | 2402 | 81.87 | 1130 | 3797 |
| Left | .127583 | .088704 | 7 / 1 | timber 0.15488 | cascade +0.000113 | 27 | 2410 | 81.87 | 1091 | 3797 |
| R046 | .127638 | .088774 | 3 / 1 | timber 0.15510 | rubycut +0.000187 | 105 | 2378 | 81.87 | 1098 | 3797 |
| R047 | .127637 | .088735 | 4 / 1 | timber 0.15499 | rubycut +0.000070 | 53 | 2373 | 81.87 | 1084 | 3797 |
| Miss | .127623 | .088967 | 1 / 1 | timber 0.15601 | timber +0.001040 | 23 | 2380 | 81.87 | 1093 | 3797 |
| R048 | .127679 | .088795 | 3 / 1 | timber 0.15538 | timber +0.000406 | 25 | 2453 | 81.87 | 1069 | 3797 |
| R049 | .125574 | .087473 | 13 / 1 | timber 0.15341 | — | 29 | 2399 | 81.87 | 1142 | 3797 |
| Together | .127706 | .088830 | 5 / 1 | timber 0.15546 | timber +0.000485 | 48 | 2412 | 81.87 | 1170 | 3797 |
| Level | .125513 | .087450 | 13 / 1 | timber 0.15344 | — | 30 | 2441 | 81.87 | 1162 | 3797 |

Mean darkness MAE from the directed drawing, averaged once per case across all media. Page thumbnails are 128 px and aligned detail windows 120 px on the long side. The average page had 271,937 marks. Base planning took 1,633 ms, shared preparation 110 ms. Report additional motion planning, raster painting and regular SVG serialization separately. Peak resident memory includes earlier variants in each process, images and vector encoding. Timings include concurrent work. The two animal proofs with isolated backgrounds are useful for local comparisons but increase page error.

- R012 reduced the mean within-run step in angle (radians), speed multiplier and pressure multiplier from .01609 / .07364 / .04400 to .00457 / .02091 / .01231. Between runs the same estimates went from .01616 / .07406 / .04378 to .01674 / .07689 / .04534. There were 24,939 eligible within-run and 113,989 between-run pairs per page on average. A first test shared none of nine parallel pairs because the route expected end-to-start proximity. The additional origin check now shares all nine without joining them. The aggregate drawing error rose slightly.
- Each hand reversed the exact order of eligible controls (34,006 right and 134,768 left per page). On the 13 active pages, 88.2% and 99.7% of eligible directions followed their respective biases. The asymmetry reflects the starting orientation. Estimated lifts in the proposed route averaged 271,853 / 271,835 / 271,916 for neutral / right / left across all 14 drawings. Exact lifts in the unchanged paint order averaged 271,936 in all three. Original-order travel changed from 109.93 to 109.81 / 110.34 million drawing units. Some tapers changed on reversal. Reject a benefit claim for either hand.
- The first pivot cap produced the same −.519 bow at 25.5 mm for both variants. With smooth limiting, signed mean offsets in the atlas at 1.8 / 7 / 25.5 mm were −.028 / −.216 / −.408 drawing units at the wrist and −.027 / −.079 / −.256 with the arm. The repeated lines ease into wider sweeps. Both variants increased detail error on both graphite pages. The combined model also lost to Universal on average.
- R048 corrected 120,868 eligible trajectories per page on average. All restored the specified endpoint. It beat the artificial miss on 11/14 but beat unchanged Universal on only three. No double lines appeared. R049 reduced error on all 13 active pages, including graphite. Level achieved the same number of improvements at a mean multiplier of .9759, a slightly lower average error and the same estimated load. R049 beat Level on four pages. Disjoint seek and resume tests were exact. Prefer an intentional pressure choice over the simulated drift.
- The guards held all 432,476 marks on `tennis`. This is a coverage failure. All variants preserved the narrow finger gap, the cup handle, the white petals and the existing eye direction in the reviewed details. The dark eye socket on `timber`, harsh lip line on `burnish`, pale iris on `cascade` and diagonal hatching in the reflection on `amber` persist. The drawn glints on `ginger` are a poor target for local color. Use a fresh close-up of a cat with an identifiable reflection before evaluating eye color. Keep these geometry experiments in the lab. The player offers Hand timing separately. The local suite passed 210 tests plus browser checks including stepping, a raised tip, seeking, static export, mobile layout and the final image.

## Pencil sets and small color accents · 2026-12-31

Version 3.41.0 covers R014, R018, P32 and the P34 comparison. [Source photographs, hand decisions, pencil sets and reproduction steps](PALETTES.md) · [Matched details](review/pencil-sets.webp).

**Hypothesis.** Ranking by perceptual distance should reduce visible hue errors. More pencils in a mixture could help with bright colors at the expense of frequent changes of pencil. A small saturated detail may need stronger color than a broad patch. Check these separately. A flat swatch has no stroke direction or paper gaps.

### Patches

Compare the original search to weighted RGB and Oklab with a two-pencil limit. Keep the same projector and coverage freedom in RGB2 and OK2. Compare OK2, OK3 and OK5 without the extra endpoint penalty. Pair, Studio and Many apply a mild penalty of 0.015. FinalPair, FinalStudio, FinalMany, Compact, Extended and Large5 use 0.15. A penalty discourages isolated complementary strokes even if their average is a good match. The five-pencil search allows up to five endpoints.

The development and check runs each have 4,096 deterministic 8-bit colors, alternating sets of 128 greys and 726 face pixels from six registered 11 × 11 blocks. Development uses `burnish` and `timber`. The check uses `canopy` and `cascade`. These patches were held out of swatch tuning. The project used the same faces in earlier studies. The sample is small and nearby pixels are correlated. CIEDE2000 in D65, lower is better. The implementation agreed with all 34 published pairs in both directions to within 0.00005. Times cover just the 4,096 check mixtures and include warm-up effects.

| Search | Dev RGB | Check RGB | Check p95 | Grey | Skin | Mean pencils | More than three | ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 9.196 | 9.122 | 18.025 | 10.424 | 3.46 | 1.88 | 0 | 31 |
| RGB2 | 6.689 | 6.569 | 17.015 | 3.129 | 1.281 | 1.93 | 0 | 20 |
| OK2 | 5.674 | 5.57 | 14.441 | 3.011 | 1.06 | 1.89 | 0 | 16 |
| OK3 | 4.943 | 4.816 | 14.158 | 3.011 | 0.008 | 2.38 | 0 | 28 |
| OK5 | 4.862 | 4.736 | 14.158 | 3.011 | 0 | 2.6 | 713 | 47 |
| Pair | 5.683 | 5.576 | 14.441 | 3.057 | 1.153 | 1.88 | 0 | 18 |
| Studio | 4.966 | 4.839 | 14.168 | 3.057 | 0.266 | 2.38 | 0 | 27 |
| Many | 4.886 | 4.756 | 14.168 | 3.057 | 0.193 | 2.86 | 1252 | 47 |
| Compact | 6.463 | 6.341 | 16.566 | 3.188 | 3.061 | 2.29 | 0 | 22 |
| Extended | 3.096 | 3.089 | 9.437 | 0.633 | 0.841 | 2.7 | 0 | 43 |
| Large5 | 2.928 | 2.917 | 8.922 | 0.633 | 0.749 | 3.34 | 1783 | 62 |
| FinalPair | 5.859 | 5.764 | 14.573 | 3.188 | 2.809 | 1.87 | 0 | 23 |
| FinalStudio | 5.238 | 5.121 | 14.295 | 3.188 | 2.682 | 2.33 | 0 | 31 |
| FinalMany | 5.163 | 5.04 | 14.295 | 3.188 | 2.585 | 2.68 | 1005 | 49 |

The worst check swatch in Original was [7, 254, 188] at 31.54. Extended's worst was [253, 16, 241] at 15.08. The absolute mean gain on the randomized check when increasing the cap from three to five pencils was 0.080 for the plain Oklab search. Projection with two pencils separated the ranking effect (6.569 → 5.570). Extra endpoints made a few skin patches almost exact after byte rounding, but the same patches rendered with discrete strokes can look flecked. The regularized three-pencil version trades some of the patch score for quieter individual lines. Keep five-pencil mixtures in the laboratory.

### Final drawings

Universal, Realistic, full photo, Normal, white paper, intensity 100%, seed 928371. Each of the 22 photographs has an individually directed reference checked byte for byte. No blind records enter this comparison. The six development photographs were `ginger`, `burnish`, `roma`, `macaw`, `cosmos` and `amber`. The other sixteen broaden the review. The six additional animal studies test reflections, pale plumage and small flashes of color. See [the paired study](PALETTES.md#directed-studies) for deliberate simplifications.

Here `Universal` is Original. `Studio` uses the same 24 pencils with the final penalty, and `Extended` uses 48. The two local color controls are Extended with boost and suppression both off (`NoAccent`), or with a larger boost and weaker suppression (`Tiny`). The RGB and OK controls still use the same neighborhood readout and stroke allocation. Every automatic test starts with the original coverage budget. The complete studio run for each box must produce exactly the same packed marks as its corresponding laboratory pass.

The first three scores are mean CIEDE2000 for the photo windows, the whole photo and the directed drawing windows respectively. Color windows have 28 pixels on their long side and whole frames have 64. Average windows within each photograph before averaging photographs. Wins and largest increase use the original photo-window score. A switch is a change of pencil between consecutive marks after removing paper lifts. It measures drawing order rather than a count of distinct pigments.

| Plan | Photo | Frame | Directed | Wins | Worst photo score | Largest increase | Switches | Pencils used |
| --- | ---: | ---: | ---: | ---: | --- | --- | ---: | ---: |
| Universal | 7.435 | 11.169 | 9.297 | 0 | snowstar 13.39 | — | 179259 | 21.7 |
| RGB2 | 7.007 | 10.342 | 9.48 | 17 | snowstar 11.54 | roma +0.8 | 197643 | 24 |
| OK2 | 6.782 | 10.187 | 9.499 | 19 | snowstar 11.23 | burnish +0.06 | 197812 | 23.9 |
| OK3 | 6.791 | 10.179 | 9.422 | 19 | snowstar 11.09 | canopy +0.27 | 206511 | 24 |
| OK5 | 6.764 | 10.131 | 9.444 | 18 | snowstar 10.87 | canopy +0.28 | 208224 | 24 |
| Compact | 7.232 | 10.457 | 9.46 | 14 | snowstar 11.1 | cosmos +0.97 | 179942 | 11.7 |
| Studio | 6.807 | 10.223 | 9.367 | 19 | snowstar 11.13 | canopy +0.17 | 200077 | 22.5 |
| Extended | 6.544 | 10.03 | 9.304 | 19 | snowstar 10.78 | canopy +0.17 | 229662 | 43.1 |
| NoAccent | 6.553 | 10.029 | 9.297 | 19 | snowstar 10.76 | canopy +0.21 | 229361 | 43 |
| Tiny | 6.528 | 10.027 | 9.323 | 19 | snowstar 10.76 | burnish +0.1 | 230221 | 43.2 |

The page average is 430,826 curves with 9,478,162 curves per method across the set. All 138 detail windows enter the tone and color review. The packed comparisons keep every control point, width, pressure and lift. The reference draw takes 2285 ms on average. Plan is the incremental pigment assignment. Studio time covers a new end-to-end draw for the three exposed alternatives. Paint is at 2,400 pixels and SVG uses standard precision. Times in milliseconds are local observations under concurrent load. MB is decimal. Peak is the maximum process high-water mark including other variants, page buffers and SVG construction. It cannot isolate the cost of a single variant.

| Plan | Tone MAE | ΔL* | ΔC* | Plan ms | Studio ms | Paint ms | SVG ms | SVG MB | Peak MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Universal | 0.08622 | 6.67 | -2.51 | 0 | — | 3879 | 1845 | 112.15 | 3701 |
| RGB2 | 0.08866 | 5.27 | -3.93 | 207 | — | 4108 | 1952 | 112.15 | 3701 |
| OK2 | 0.08932 | 5.43 | -3.63 | 216 | — | 4086 | 1945 | 112.15 | 3701 |
| OK3 | 0.08851 | 5.67 | -3.73 | 294 | — | 4219 | 1865 | 112.15 | 3701 |
| OK5 | 0.08844 | 5.72 | -3.64 | 378 | — | 4113 | 1834 | 112.15 | 3701 |
| Compact | 0.08965 | 5.59 | -4.22 | 260 | 2591 | 4174 | 1870 | 112.15 | 3701 |
| Studio | 0.08852 | 5.66 | -3.76 | 310 | 2557 | 4180 | 1763 | 112.15 | 3701 |
| Extended | 0.08743 | 5.77 | -3.9 | 251 | 2595 | 4060 | 1744 | 112.15 | 3701 |
| NoAccent | 0.08748 | 5.75 | -3.96 | 242 | — | 4048 | 1840 | 112.15 | 3701 |
| Tiny | 0.08737 | 5.8 | -3.8 | 270 | — | 4135 | 1901 | 112.15 | 3701 |

Tone is darkness MAE to the directed windows at the standard 120 px scale. The next two columns give signed lightness and chroma differences from the photograph. Extended reduced the mean photo-window color error by 12.0% and helped on 19 of 22 photographs. The three exceptions were `cosmos`, `burnish` and `canopy`. The average went from 6.757 to 6.222 on the six development photos and from 7.689 to 6.665 on the other sixteen. The assisted comparison stayed essentially level (9.297 to 9.304) and the tone error rose. Color improved relative to the photograph without closing the drawing gap. OK5 also required more changes of pencil and extra planning for little gain over OK3.

### Accent area

The source column gives the number of target pixels over the number sampled. Each drawing column gives the number in range, with the intersection with the photograph in parentheses. The last column gives mean CIELAB chroma over the original mask for photograph, Original and Extended. Light areas use a brightness threshold. These are separate windows and may overlap. A higher count can mean a larger fringe.

| Window | Source | Original | NoAccent | Extended | Tiny | Mean chroma |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| coronet.crest | 493 / 1872 | 376 (333) | 389 (349) | 411 (367) | 429 (380) | 37 / 28.2 / 30.9 |
| coronet.white | 706 / 1584 | 656 (649) | 740 (698) | 738 (697) | 739 (697) | 4 / 1.6 / 2.4 |
| cosmos.pollen | 887 / 2160 | 641 (641) | 570 (570) | 570 (570) | 574 (574) | 62.2 / 51.8 / 45.8 |
| ginger.eye | 1021 / 2016 | 16 (11) | 32 (28) | 34 (29) | 38 (30) | 11.8 / 5.2 / 5.1 |
| glassleaf.aqua | 1495 / 1968 | 1414 (1326) | 1456 (1269) | 1456 (1269) | 1457 (1269) | 25.5 / 26.7 / 27.1 |
| glassleaf.window | 214 / 1872 | 211 (197) | 230 (206) | 230 (206) | 230 (206) | 3.9 / 2.1 / 2.5 |
| kingblue.spots | 214 / 2064 | 43 (39) | 59 (57) | 56 (53) | 56 (53) | 29.8 / 23.5 / 23.8 |
| lakebird.flecks | 218 / 2016 | 336 (121) | 332 (148) | 348 (158) | 355 (157) | 12.7 / 10.2 / 11.1 |
| opal.blue | 146 / 2256 | 53 (33) | 45 (42) | 46 (43) | 48 (44) | 10.9 / 7.9 / 7.9 |
| roma.seeds | 38 / 1824 | 38 (34) | 37 (31) | 35 (31) | 35 (31) | 61.1 / 52.7 / 51.3 |
| snowstar.pollen | 166 / 960 | 42 (38) | 25 (25) | 23 (23) | 25 (25) | 27.3 / 15.7 / 12.5 |
| tealwing.flash | 58 / 1344 | 14 (14) | 26 (26) | 20 (20) | 24 (24) | 30 / 16.7 / 19.3 |

There was one high-chroma result among the 1,731 dark, near-neutral window samples in Universal, five in RGB2 and none in the other alternatives. The guarded accent pass raised crest overlap from 349 to 367 against NoAccent and reduced overlap on the narrow wing strip from 26 to 20. At the level of whole photographs its contribution was small. Tiny gave the lowest photo score, but pushed the drawing further from the directed version and widened the cluster on `lakebird`. Even Extended retained only 29 of 1,021 source-mask pixels in the low-chroma `ginger` iris and lost some pollen against the dark `snowstar` center. A thresholded area can collapse on a small shift in saturation. The other color and visual comparisons remain necessary.

### Decision and limitations

- The first trial with strong accents left a bright red edge on the shadow side of the nose in `burnish`. Limiting warm shadows helped, though some red remains. The mouth corners in `canopy` still look too dense. The blue irises in `cascade` are still too bright. I found no change in the direction of gaze or the side of a smile in the three portraits. Compact showed the most conspicuous cool and warm streaks across pale skin. The automatic results do not reproduce all of the directed marks.
- The extended reds improved the separation between flesh and reflected light on `roma` and `rubycut`. The smaller set broke up the yellow transition on `limon`. The neck fur on `ginger` and the white coat on `wintercoat` retained individual strands. Green from the background was still visible in pale fur on `tennis`.
- The darker blues in `macaw` followed the overlapping feathers. All options kept the narrow strip of reflected light on the water in `amber`. The body of `coronet` stayed light with a cool shadow. The bright area in the eye of `glassleaf` still lost the fine crossbar. In `opal`, even a strong boost could not follow the full curve of the blue reflection. `kingblue` kept the pattern of spots with too much white at the centers.
- Original remains the default. Expose the new choices explicitly, keep the pressure and intensity controls independent and leave enhanced accent strength and larger mixtures in the laboratory. P34 is a comparison with remaining losses. It does not establish reliable reconstruction of tiny patches.

`npm run check` with media tests enabled passed 216 unit tests, the TypeScript build and the Chrome suite. The studio checks include legacy settings, looks, series, pins, replay, paper color, alpha, layer visibility and a 360 px viewport. An additional Chrome export of the public sample with Extended at 118% in Draft used 40 pencils. All 40 displayed colors were present in the SVG and vector PDF. The SVG carried 166,695 drawing paths plus two paper texture paths. The PNG was 4,800 × 3,310. No photo is needed to replay the sequence.
