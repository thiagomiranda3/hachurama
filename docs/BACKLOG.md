# Research and product backlog

The goal is to match the finish and expression of individually directed ink studies on unfamiliar photographs. A working prototype does not close a research question. A check marks an implemented item with evidence. See [experiments](EXPERIMENTS.md) for limitations and rejected trials.

## TC-01 · Visual regression lab

- [x] Generate separate experiment folders with manifests, registered comparisons, enlarged details, error maps and an HTML report.
- [ ] Catalogue lighting, subject, texture, pose, framing, resolution and difficulty. Keep the same person, scene or sequence in a single split across development, validation and blind tests.
- [ ] Expand documented public-domain sources and literature as needed. Prioritize subtle expressions, varied skin tones, colored light, dark fur, hands across faces and groups.
- [x] Index runs and record discarded candidates with hypotheses, costs and limitations.
- [ ] Continue separating geometry, marking, light, segmentation, optimization, materials, research and presentation modules.

## TC-02 · Quantitative and artistic evaluation

- [x] Record the photo-to-paper transform and crop loss independently.
- [ ] Measure multi-scale structural similarity, edge Chamfer, gradient alignment, relative positions and fine-detail recall. Verify synthetic eye and line displacements.
- [ ] Compare tone histograms, ink density, saturation, blank paper, direction coherence and curve fragmentation.
- [ ] Collect time, peak memory, paths and SVG bytes. Aggregate by region and category and surface worst cases.
- [ ] Judge geometry against photographs and finish against directed studies. Record visual preferences at thumbnail, print and magnified scales even when metrics disagree.

## TC-03 · Iterative drawing

- [ ] Evaluate stroke-based rendering research for composition, structural sketch, volumes, shadows, texture, correction and finishing.
- [ ] Rasterize and prioritize residuals in tone, contours and orientation. Optical depth is the first proxy.
- [ ] Compare adding, removing, shortening, moving and adjusting strokes. Protect expression, keep the best iteration and allow rollback.
- [x] Fix candidate order, tie breaks, seed, pass caps and convergence tolerance. Record pressure refinement loss after every pass.

## TC-04 · Subject profiles

- [x] Keep subject, framing, finish and instrument independent. Offer manual choice, conservative automatic suggestions, Universal fallback, focus, reach and full frame.
- [x] Version edge response, texture, length, width, bend, density, hatch layers, glints, shadows and direction.
- [x] Allow algorithm overrides and save choices, profile revision and adjustments in JSON.
- [ ] Validate Person and Animal first. Compare every experimental profile to Universal with identical framing, seed and budget. Require unseen examples before promotion.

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

- [ ] Estimate regions with classical vision, expose confidence and support manual protection.
- [ ] Preserve lid opening and angle, pupils, gaze, glints, brows, lip corners, tension, asymmetry, folds, relative geometry and occlusion by hands, hair and glasses.
- [ ] Compare bilateral and anisotropic smoothing, frequency decomposition, curvature, lighting separation and selective contrast control.
- [ ] Lighten smooth cheeks and forehead without erasing wrinkles. Follow brows and use short beard strokes. Never add teeth, invent a lip gap or open closed eyes.
- [ ] Test relative geometry priorities of 100, 95, 90, 85, 80, 50, 30 and 15 percent for eyes, lips, brows, nose, outline, hair, clothing and background. Keep pressure continuous.

Reject changes that alter gaze, a kiss or perceived emotion, even when mean scores improve.

## TC-06 · Pen physics

- [ ] Couple variable pressure, velocity, acceleration, tilt and width to deposition along each curve.
- [ ] Simulate skipping, pooling, saturation and paper texture.
- [ ] Model seeded correlated tremor and gesture continuity. Inspect tips, crossings and gradients at actual size and 10×.

## TC-07 · Fur and hair

- [ ] Compare multi-scale tensors, edge tangent flow, line integral convolution, smoothed fields and numerical streamline tracing.
- [ ] Group strands and detect reversals. Maintain continuity in weak contrast.
- [ ] Layer undercoat, guard hairs and flyaways. Test light, dark, long and short fur and human hair while protecting eyes and muzzle.

## TC-08 · Calibration

- [ ] Grow paired photo and assisted sets. Bound a small set of interpretable parameters and freeze the starting point.
- [ ] Compare grids, seeded random search, simulated annealing, CMA-ES, genetic algorithms, particle swarms and multi-objective search.
- [ ] Use equal evaluation budgets, score quality and complexity, validate finalists on a separate split and review visually.
- [ ] Version category settings. Replace blind controls after any tuning on those images. Reproduce the winning settings from a seed.

## TC-09 · Materials

- [ ] Evaluate local binary patterns, Gabor responses, entropy, spectra and co-occurrence alongside shape, color and light.
- [ ] Blend region responses with confidence and soft boundaries in mixed scenes.
- [ ] Distinguish skin hatching, fur bundles, metal glints, glass gaps, wood grain, fabric folds, water ripples, stone and leaves.
- [ ] Allow local material overrides with a neutral fallback. Check for doubled contours and halos.

## TC-10 · Processing budgets

- [ ] Separate quick preview and final export. Vary analysis size, candidate count, strategies and refinement passes.
- [ ] Benchmark Draft (1–3 s), Normal (5–15 s), High (30–90 s), Artist (3–10 min), Master (15–60 min) and Experimental (convergence). These are exploration budgets, never artificial delays.
- [ ] Show progress, cancel and preserve the best result. Record actual work for repeatability across machines.

## TC-11 · Assisted editing

- [x] Provide importance, protection, direction, material, exclusion, lighting and pressure brushes.
- [x] Edit cubic contours and separate structure, texture, shadow and finish layers.
- [ ] Restore interventions from recipes, undo changes and update affected areas incrementally.

## TC-12 · Performance

- [ ] Profile analysis, rendering and export. Keep CPU output as the reference.
- [ ] Evaluate Rust or C++ WebAssembly, SIMD, workers and WebGPU with a fixed merge order.
- [ ] Expand the last-result cache and incremental playback. Test analysis caching, tiling, stroke indexes, region updates and batches.
- [ ] Compare bounded vector compression with full precision export.

## TC-13 · Finish, style and instrument

- [x] Combine Delicate, Classic and Intense finishes with all subjects.
- [ ] Compare realistic ballpoint, sketch, crosshatching, stippling, engraving, technical, minimal, scribble, continuous line and hyperreal studies on the same composition.
- [ ] Validate blue and black ballpoint, gel, India ink, fineliner, fountain pen and graphite against physical marks.

## TC-14 · Playback

- [ ] Record order, duration, geometry and pressure. Distinguish calculation order from any presentation order.
- [x] Offer estimated real time, time lapse, pause, rewind, speed, tip and pressure controls.
- [x] Export video and GIF. Preserve overlaps and verify seeking to the end against the static drawing.

## TC-15 · Personal style

- [ ] Collect opt-in local scans and remove lighting, paper and camera effects. Sample a pen currently estimates four aggregate features after local paper correction.
- [ ] Measure length, curvature, thickness, pressure, orientation, crossings, hatch regularity and tremor distributions.
- [ ] Apply optional instrument and gesture statistics without transferring subject geometry. Require held-out comparisons and artist approval before claiming a match.
