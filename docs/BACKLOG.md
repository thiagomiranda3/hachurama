# Research and product backlog

The goal is to match the finish and expression of individually directed ink studies on unfamiliar photographs. A working prototype does not close a research question. A check marks an implemented item with evidence. See [experiments](EXPERIMENTS.md) for limitations and rejected trials.

Continue with the [photo-to-drawing product review and follow-up backlog](NEXT.md).

## TC-01 · Visual regression lab

- [x] Generate separate experiment folders with manifests, registered comparisons, enlarged details, error maps and an HTML report.
- [x] Catalogue lighting, subject, texture, pose, framing, resolution and difficulty. Keep the same person, scene or sequence in a single split across development, validation and blind tests.
- [x] Expand documented public-domain sources and literature as needed. Prioritize subtle expressions, varied skin tones, colored light, dark fur, hands across faces and groups.
- [x] Index runs and record discarded candidates with hypotheses, costs and limitations.
- [x] Continue separating geometry, marking, light, segmentation, optimization, materials, research and presentation modules.

## TC-02 · Quantitative and artistic evaluation

- [x] Record the photo-to-paper transform and crop loss independently.
- [x] Measure multi-scale structural similarity, edge Chamfer, gradient alignment, relative positions and fine-detail recall. Verify synthetic eye and line displacements.
- [x] Compare tone histograms, ink density, saturation, blank paper, direction coherence and curve fragmentation.
- [x] Collect time, peak memory, paths and SVG bytes. Aggregate by region and category and surface worst cases.
- [x] Judge geometry against photographs and finish against directed studies. Record visual preferences at thumbnail, print and magnified scales even when metrics disagree.

## TC-03 · Iterative drawing

- [x] Evaluate stroke-based rendering research for composition, structural sketch, volumes, shadows, texture, correction and finishing.
- [x] Rasterize and prioritize residuals in tone, contours and orientation. Optical depth is the first proxy.
- [x] Compare adding, removing, shortening, moving and adjusting strokes. Protect expression, keep the best iteration and allow rollback.
- [x] Fix candidate order, tie breaks, seed, pass caps and convergence tolerance. Record pressure refinement loss after every pass.

## TC-04 · Subject profiles

- [x] Keep subject, framing, finish and instrument independent. Offer manual choice, conservative automatic suggestions, Universal fallback, focus, reach and full frame.
- [x] Version edge response, texture, length, width, bend, density, hatch layers, glints, shadows and direction.
- [x] Allow algorithm overrides and save choices, profile revision and adjustments in JSON.
- [x] Validate Person and Animal first. Compare every experimental profile to Universal with identical framing, seed and budget. Require unseen examples before promotion.

| Subject | Review priorities |
| --- | --- |
| Person | Expression, anatomy, skin, hair and occlusion |
| Animal | Fur, volume, silhouette, muzzle and eyes |
| Landscape | Sky, clouds, depth, water, horizon and vegetation |
| Vehicle | Curves, wheels, paint, glass and reflections |
| Architecture | Perspective, corners, straight lines and repeating elements |
| Food | Moisture, grains, texture, contact shadows and irregularity |
| Objects | Form, surface, lighting and support |
| Botanical | Stems, leaves, petals and veins |
| Universal | Unknown or mixed subjects |

## TC-05 · Expression

- [x] Estimate regions with classical vision, expose confidence and support manual protection.
- [x] Preserve lid opening and angle, pupils, gaze, glints, brows, lip corners, tension, asymmetry, folds, relative geometry and occlusion by hands, hair and glasses.
- [x] Compare bilateral and anisotropic smoothing, frequency decomposition, curvature, lighting separation and selective contrast control.
- [x] Lighten smooth cheeks and forehead without erasing wrinkles. Follow brows and use short beard strokes. Never add teeth, invent a lip gap or open closed eyes.
- [x] Test relative geometry priorities of 100, 95, 90, 85, 80, 50, 30 and 15 percent for eyes, lips, brows, nose, outline, hair, clothing and background. Keep pressure continuous.

Reject changes that alter gaze, a kiss or perceived emotion, even when mean scores improve. See [the eleven-study check](EXPERIMENTS.md#expression-under-occlusion--2026-12-31). Brow and beard direction use explicit brush gestures. Ambiguous faces retain Universal pressure.

## TC-06 · Pen physics

- [x] Couple variable pressure, velocity, acceleration, tilt and width to deposition along each curve.
- [x] Simulate skipping, pooling, saturation and paper texture.
- [x] Model seeded correlated tremor and gesture continuity. Inspect tips, crossings and gradients at actual size and 10×.

## TC-07 · Fur and hair

- [x] Compare multi-scale tensors, edge tangent flow, line integral convolution, smoothed fields and numerical streamline tracing.
- [x] Group strands and detect reversals. Maintain continuity in weak contrast.
- [x] Layer undercoat, guard hairs and flyaways. Test light, dark, long and short fur and human hair while protecting eyes and muzzle.

## TC-08 · Calibration

- [x] Grow paired photo and assisted sets. Bound a small set of interpretable parameters and freeze the starting point.
- [x] Compare grids, seeded random search, simulated annealing, CMA-ES, genetic algorithms, particle swarms and multi-objective search.
- [x] Use equal evaluation budgets, score quality and complexity, validate finalists on a separate split and review visually.
- [x] Version category settings. Replace blind controls after any tuning on those images. Reproduce the winning settings from a seed.

## TC-09 · Materials

- [x] Evaluate local binary patterns, Gabor responses, entropy, spectra and co-occurrence alongside shape, color and light.
- [x] Blend region responses with confidence and soft boundaries in mixed scenes.
- [x] Distinguish skin hatching, fur bundles, metal glints, glass gaps, wood grain, fabric folds, water ripples, stone and leaves.
- [x] Allow local material overrides with a neutral fallback. Check for doubled contours and halos.

## TC-10 · Processing budgets

- [x] Separate quick preview and final export. Vary analysis size, candidate count, strategies and refinement passes.
- [x] Benchmark Draft (1–3 s), Normal (5–15 s), High (30–90 s), Artist (3–10 min), Master (15–60 min) and Experimental (convergence). These are exploration budgets, never artificial delays.
- [x] Show progress, cancel and preserve the best result. Record actual work for repeatability across machines.

## TC-11 · Assisted editing

- [x] Provide importance, protection, direction, material, exclusion, lighting and pressure brushes.
- [x] Edit cubic contours and separate structure, texture, shadow and finish layers.
- [x] Restore interventions from recipes, undo changes and update affected areas incrementally.

## TC-12 · Performance

- [x] Profile analysis, rendering and export. Keep CPU output as the reference.
- [x] Evaluate Rust or C++ WebAssembly, SIMD, workers and WebGPU with a fixed merge order.
- [x] Expand the last-result cache and incremental playback. Test analysis caching, tiling, stroke indexes, region updates and batches.
- [x] Compare bounded vector compression with full precision export.

## TC-13 · Finish, style and instrument

- [x] Combine Delicate, Classic and Intense finishes with all subjects.
- [x] Compare realistic ballpoint, sketch, crosshatching, stippling, engraving, technical, minimal, scribble, continuous line and hyperreal studies on the same composition.
- [x] Validate blue and black ballpoint, gel, India ink, fineliner, fountain pen and graphite against physical marks. [Single-sheet measurements and limits](EXPERIMENTS.md#instrument-contact-and-paper--2026-12-31).

## TC-14 · Playback

- [x] Record order, duration, geometry and pressure. Distinguish calculation order from any presentation order.
- [x] Offer estimated real time, time lapse, pause, rewind, speed, tip and pressure controls.
- [x] Export video and GIF. Preserve overlaps and verify seeking to the end against the static drawing.

## TC-15 · Personal style

- [x] Collect opt-in local scans and remove lighting, paper and camera effects. [Tested with two independent drawings under six simulated camera conditions](EXPERIMENTS.md#photographed-sheets--2026-12-31). Residual blur and paper grain can still change width estimates.
- [x] Measure length, curvature, thickness, pressure, orientation, crossings, hatch regularity and tremor distributions.
- [x] Apply optional instrument and gesture statistics without transferring subject geometry. [Checked against two reserved drawings and five unrelated photos](EXPERIMENTS.md#reusable-pen-measurements--2026-12-31). A chosen pen is a preference. Require separate work and artist approval before claiming a match.
