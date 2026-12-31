# Research and product backlog

The goal is to match the finish and expression of individually directed ink studies on unfamiliar photographs. A working prototype does not close a research question. A check marks an implemented item with evidence. See [experiments](EXPERIMENTS.md) for limitations and rejected trials.

Continue with the [photo-to-drawing product review and follow-up backlog](NEXT.md). The [100 drawing proposals](#future-drawing-research) follow TC-15.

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

## Future drawing research

This queue of 100 proposals is active alongside the [current product backlog](NEXT.md). Implement and compare established methods before combining them or proposing new variations. R is the proposed priority and T is the original technique number. Keep both stable. The first twenty priorities were ranked individually. The remaining work follows the thematic roadmap, with related experiments grouped together. Test a prerequisite early if needed and keep the dependent item open until evaluated.

### How to evaluate a proposal

- Check the current engine, [earlier trials](EXPERIMENTS.md), [pencil studies](PENCILS.md) and open P items first. These are research questions. Several extend existing work on paper, pressure, gestures, hatching, backgrounds and style. Link shared evidence instead of rebuilding the same feature.
- Keep computation local, deterministic and two-dimensional under [the repository rules](../AGENTS.md). Treat depth, surface and lighting estimates as uncertain cues for 2D paths. Preserve a plain image-based fallback, manual guides and the original framing. Never invent hidden anatomy.
- Compare Universal, the candidate and an individually directed study at the same crop, seed and budget. Use documented public-domain inputs. Inspect thumbnails, aligned details and print scale. Keep related subjects together and reserve unseen cases. Reject changes in gaze, expression or identity even when averages improve.
- Record the hypothesis, controls, failures, worst cases, timing, peak memory, path count and export size in [the experiment log](EXPERIMENTS.md). Check mobile and desktop, recipe compatibility, cancellation, replay, layer visibility and PNG, SVG and PDF agreement where relevant. Record any raster approximation explicitly. Check an item only with implementation and evidence. Document rejected trials without promoting them.
- A useful test scene is a portrait against foliage. Protect the eyes, describe the nose with shadow, group the hair and simplify distant leaves. Compare the drawing at the same mark budget. For volume, compare hatching on a low-contrast arm with a cylinder under different lights.

### First twenty priorities

[Portrait studies, controls and experiments for R001–R006](PLANNING.md) · [Measurements and release decision](EXPERIMENTS.md#portrait-emphasis--2026-12-31). R004–R006 remain lab comparisons.

[Light and curved form](FORM.md) · [R007–R009 and R032 results](EXPERIMENTS.md#light-and-curved-form--2026-12-31). These four methods remain lab comparisons. P21 and P22 use the light measurements in separate studio controls.

[Paper and pressure](PAPER.md) · [R010, R011, R015 and R050–R061 results](EXPERIMENTS.md#paper-and-pressure--2026-12-31). The studio uses bounded paper contact for P35. The microscopic sheet and graphite tools remain laboratory comparisons.

[Hand movement](MOVEMENT.md) · [R012, R013, R020 and R044–R049 results](EXPERIMENTS.md#hand-movement--2026-12-31). Hand timing is optional in playback. Changes to mark geometry and pressure remain lab experiments.

[Pencil sets and small color accents](PALETTES.md) · [R014 and R018 results](EXPERIMENTS.md#pencil-sets-and-small-color-accents--2026-12-31). The optional sets use up to three pencils per mix. Five-pencil search remains a laboratory comparison.

- [x] **R001 · T58 · Lost and found edges** — Fade low-priority boundaries into nearby values and resume at strong landmarks. Compare broken jawlines against lost silhouettes.
- [x] **R002 · T61 · Value grouping** — Plan large light, midtone and shadow masses before detail. Check thumbnail readability and retain small highlights.
- [x] **R003 · T59 · Edge hierarchy** — Rank silhouette, form, contact and texture edges. Compare line weight on a face against foliage.
- [x] **R004 · T11 · Globally optimal direction fields** — Solve for smooth axes over the frame with edge barriers and fixed brush constraints. Measure abrupt turns in flat areas.
- [x] **R005 · T55 · Gesture planning** — Group compatible marks into ordered runs with shared direction, reach and contact. Check pen lifts, overlaps and replay.
- [x] **R006 · T57 · Selective detail** — Redistribute a fixed stroke budget from background texture to focal features. Preserve manually protected peripheral detail.
- [x] **R007 · T02 · Surface normal estimation** — Estimate a confidence-weighted orientation map from local cues. Check cheeks and cylinders under different lighting before using it for hatching.
- [x] **R008 · T03 · Principal curvature directions** — Trace bends along estimated surface axes from T02. Suppress unstable turns on flat and nearly spherical patches.
- [x] **R009 · T05 · Intrinsic image decomposition** — Estimate reflectance and shading separately. Test colored stripes crossing a cast shadow without outlining the shadow as paint.
- [x] **R010 · T21 · Dynamic paper heightfield** — Represent local tooth as a mutable tiled surface. Test repeated passes, tile seams, memory and deterministic reconstruction.
- [x] **R011 · T22 · Graphite deposition** — Deposit particles by contact area, pressure and remaining tooth. Compare successive passes against measured swatches.
- [x] **R012 · T52 · Motor memory** — Share bounded direction, speed and pressure tendencies across adjacent gestures. Compare within-run and between-run variation.
- [x] **R013 · T47 · Minimum jerk trajectories** — Use smooth velocity profiles with controlled endpoints. Measure jerk and keep intentional corners sharp.
- [x] **R014 · T83 · Perceptual color optimization** — Compare the current mixer with OKLab ranking and evaluate held-out swatches using CIEDE2000. Check neutrals and skin.
- [x] **R015 · T27 · Burnishing** — Extend P35 with pressure-dependent polishing and residual tooth. Compare pale reserves, grain and later pigment uptake.
- [ ] **R016 · T19 · Example-based hatching** — Extend TC-15 with local distributions of spacing, grouping and crossings conditioned on tone. Test transfer without source geometry.
- [ ] **R017 · T86 · Differentiable rendering** — Prototype local raster derivatives for a small set of curves in the lab. Compare finite differences, memory and runtime against pressure refinement.
- [x] **R018 · T80 · Multi-pigment optimization** — Extend the single and pair search to bounded triples and larger mixtures. Compare color error, pencil changes and cost against the 24-pencil baseline.
- [ ] **R019 · T70 · Boundary ownership** — Assign each reliable edge to its foreground side with an unknown state. Inspect occluded faces, glass and thin animal profiles.
- [x] **R020 · T46 · Sigma-lognormal model** — Compose overlapping motor impulses to synthesize velocity and curvature. Compare measured speed peaks and joins against T47.

### Artistic decisions and contours

- [ ] **R021 · T56 · Visual saliency prediction** — Estimate attention from local contrast, scale and focus gestures. Check that bright clutter cannot override a protected subject.
- [ ] **R022 · T65 · Semantic importance** — Use subject profiles and region confidence to distinguish eyes, clothes, leaves and background. Fall back to Universal on ambiguity.
- [ ] **R023 · T60 · Negative space analysis** — Measure gaps between silhouettes before simplifying. Protect finger gaps, wheel spokes and spaces between stems.
- [ ] **R024 · T62 · Notan analysis** — Generate two-value composition studies and compare connected light and shadow shapes at thumbnail size.
- [ ] **R025 · T64 · Chiaroscuro** — Offer controlled shadow grouping and light emphasis. Check that light direction and expression survive the adjustment.
- [ ] **R026 · T73 · Multi-scale persistent edges** — Track edge survival across scales and resizes. Preserve isolated fine features using protection and confidence.
- [ ] **R027 · T69 · T-junction analysis** — Identify a terminating contour and a continuing bar. Check overlap order against crossings, reflections and wires.
- [ ] **R028 · T72 · Gestalt grouping** — Group segments by proximity, direction and similarity. Measure false merges across adjacent objects.
- [ ] **R029 · T71 · Contour completion** — Bridge short, supported interruptions in a contour. Leave uncertain gaps, occlusions and deliberate T58 breaks open.
- [ ] **R030 · T75 · Topology-preserving simplification** — Reduce curve counts while preserving junction degrees, holes and component counts. Check SVG geometry at print scale.
- [ ] **R031 · T74 · Medial axis transform** — Extract and prune stable skeletons for slender shapes. Check centerlines against stems, whiskers and cables.
- [x] **R032 · T68 · Isophote tracing** — Follow equal-lightness curves to describe rounded surfaces. Prevent flat-area noise and abrupt bands.

### Coherent hatching and mark distribution

- [ ] **R033 · T12 · Cross fields** — Represent two locally interchangeable axes. Compare continuity across turns and retain the preferred crossing angle where compatible.
- [ ] **R034 · T13 · Frame fields** — Allow nonorthogonal directions and unequal scale along each axis. Inspect oblique weave and foreshortened surfaces.
- [ ] **R035 · T18 · Singularity-aware hatching** — Locate unstable field centers. Route or end lines around them and measure accidental knots and voids.
- [ ] **R036 · T17 · Streamline seeding optimization** — Choose seeds from uncovered regions with minimum spacing. Compare gaps and overlaps at equal stroke counts.
- [ ] **R037 · T14 · Stripe patterns** — Integrate a phase field for coherent line families. Control where stripes split as density changes.
- [ ] **R038 · T20 · Curvature-adaptive spacing** — Vary spacing with reliable bend estimates. Keep total tone stable across curved and flat patches.
- [ ] **R039 · T15 · Tonal art maps** — Build nested sets of marks for increasing darkness and scale. Check that darker levels retain earlier strokes without visible repetition.
- [ ] **R040 · T94 · Blue noise sampling** — Compare seeded, variable-density sampling against current placement. Inspect clumps, spatial spectra and thin features.
- [ ] **R041 · T92 · Weighted Voronoi stippling** — Relax dots toward tone-weighted cell centroids. Compare tone error and edge leakage at a fixed dot count.
- [ ] **R042 · T93 · Linde-Buzo-Gray stippling** — Split overloaded cells and merge underloaded ones. Compare convergence, point count and fine detail with T92.
- [ ] **R043 · T95 · Structure-aware error diffusion** — Distribute residual tone along surface directions. Check halos at strong edges and banding in smooth ramps.

### Human movement

- [x] **R044 · T48 · Two-thirds power law** — Couple tangential speed to curvature with bounded extremes. Check tight loops and straight runs against measured timing.
- [x] **R045 · T49 · Handedness simulation** — Bias preferred directions and pen lifts by drawing hand. Preserve subject orientation and explicit guides.
- [x] **R046 · T50 · Wrist pivot simulation** — Generate short arcs around a shared moving pivot. Compare repeated hatches for natural variation without mechanical fans.
- [x] **R047 · T51 · Elbow and shoulder motion** — Blend larger movement radii into long gestures. Check joins between wrist strokes and broad sweeps.
- [x] **R048 · T54 · Corrective submovements** — Apply small, timed endpoint corrections where a gesture misses its target. Reject doubled outlines and expression drift.
- [x] **R049 · T53 · Fatigue modeling** — Introduce optional bounded drift over long sessions. Confirm that seeking and resuming reproduce the same marks.

### Paper, graphite and pencil contact

- [x] **R050 · T33 · Paper fiber simulation** — Build oriented fibers at physical scales. Compare paper crops across resolution, rotation and print size.
- [x] **R051 · T23 · Paper tooth compression** — Update roughness after pressure. Compare pigment uptake on fresh and compressed areas.
- [x] **R052 · T24 · Pencil tip wear** — Track contact footprint as a function of distance, force and hardness. Compare newly sharpened and worn strokes.
- [x] **R053 · T25 · Pencil rotation** — Rotate the worn contact patch without rotating the drawing. Inspect transitions between broad side and fine point.
- [x] **R054 · T26 · Graphite hardness** — Calibrate representative grades across 9H–9B for darkness, wear and indentation. Distinguish measured grades from interpolation.
- [x] **R055 · T34 · Pressure-induced indentation** — Store grooves left by firm strokes. Check whether a later light crossing retains the expected pale channel.
- [x] **R056 · T32 · Graphite displacement** — Move loose particles during subsequent strokes. Track transferred mass and prevent artificial darkening.
- [x] **R057 · T28 · Smudging** — Transport existing graphite with a local gesture. Test direction, distance and conservation on sparse and dense patches.
- [x] **R058 · T29 · Blending stump** — Model pickup, retention and release along a stump path. Check carryover from dark into blank paper.
- [x] **R059 · T30 · Kneaded eraser** — Lift a variable fraction of deposited material under repeated dabs. Compare with existing knockout and white recovery marks.
- [x] **R060 · T31 · Graphite sheen** — Approximate density-dependent reflectance under a fixed viewing condition. Compare matte and polished samples and keep a flat export option.
- [x] **R061 · T35 · Broken lead simulation** — Model seeded chips and contact discontinuities under high stress. Keep fine features intact and verify replay.

### Ink and nib mechanics

- [ ] **R062 · T43 · Directional nib contact** — Resolve contact along and across the nib axis. Compare upstrokes and downstrokes at identical pressure.
- [ ] **R063 · T36 · Ballpoint rotation dynamics** — Track ball travel and ink pickup through reversals. Compare starts, loops and stops with measured pen marks.
- [ ] **R064 · T45 · Stick-slip friction** — Couple brief stalls and releases to speed, force and roughness. Separate friction artifacts from deliberate tremor.
- [ ] **R065 · T37 · Ink reservoir depletion** — Model local feed depletion and recovery during lifts. Test long lines against sequences of short taps.
- [ ] **R066 · T44 · Flexible nib mechanics** — Simulate pressure-dependent tine spread and recovery. Inspect transitions from hairlines to broad strokes.
- [ ] **R067 · T39 · Capillary absorption** — Estimate uptake by paper type and grain direction. Compare absorbent and smooth paper under equal ink loads.
- [ ] **R068 · T38 · Ink diffusion** — Bound lateral spread by available ink and surface state. Check narrow white gaps and tile boundaries.
- [ ] **R069 · T40 · Ink drying** — Track wetness using simulated gesture time. Verify identical output at different playback speeds.
- [ ] **R070 · T41 · Wet-on-wet interaction** — Compare fresh and dry crossings at multiple delays. Preserve exact order during seek and export.
- [ ] **R071 · T42 · Feathering** — Grow fine edge branches along fibers on absorbent stock. Check print-scale width and avoid uniform halos.

### Color and pigment layers

- [ ] **R072 · T84 · Real pencil palette calibration** — Extend P32 with measured single and layered swatches. Record paper, lighting, pressure and palette provenance.
- [ ] **R073 · T79 · Pigment layer ordering** — Compare A over B with B over A at equal loads. Preserve layer order in recipes and replay.
- [ ] **R074 · T78 · Subtractive color mixing** — Fit absorption to measured mixtures. Compare saturation and darkening against the existing mixer.
- [ ] **R075 · T76 · Kubelka–Munk model** — Evaluate absorption and scattering in finite pigment layers. Check assumptions against thin uneven pencil deposits.
- [ ] **R076 · T77 · Spectral rendering** — Use measured wavelength samples where available. Compare under multiple illuminants and report calibration limits.
- [ ] **R077 · T81 · Wax and oil binder simulation** — Fit differences in adhesion and surface saturation from comparable pencil samples. Avoid assuming a universal binder response.
- [ ] **R078 · T82 · Colorless blender** — Redistribute existing pigment without adding hue. Compare grain reduction and changes to pale reserves.
- [ ] **R079 · T85 · Underpainting** — Plan a light base layer before local color. Compare warm and cool grounds at equal total coverage.

### Depth cues for a 2D drawing

- [ ] **R080 · T01 · Monocular depth estimation** — Construct a relative depth map with confidence and a neutral fallback. Test overlap ordering on ambiguous scenes.
- [ ] **R081 · T08 · Depth discontinuity detection** — Separate likely depth steps from paint changes. Test patterned clothing against silhouettes.
- [ ] **R082 · T09 · Occlusion reasoning** — Combine T69 and T70 into local front-to-back ordering. Resolve conflicts conservatively on hands, hair and glasses.
- [ ] **R083 · T04 · Shape from shading** — Infer local relief under explicit lighting assumptions. Check concave and convex ambiguity and reject unreliable cues.
- [ ] **R084 · T10 · Perspective reconstruction** — Estimate vanishing points and projected axes. Inspect receding windows and preserve intentionally irregular lines.
- [ ] **R085 · T07 · Ambient occlusion estimation** — Approximate contact darkness from local relief. Avoid doubling shadows already present in the photograph.
- [ ] **R086 · T06 · Inverse rendering** — Compare simplified joint estimates of material, orientation and light with T05. Report cases where the decomposition is ambiguous.
- [ ] **R087 · T16 · Surface parameterization** — Build local image-space coordinates from reliable orientation cues. Check hatching seams and foreshortening on bends.
- [ ] **R088 · T66 · Suggestive contours** — Test view-dependent curvature cues on supported relief estimates. Reject invented facial features and unsupported lines.
- [ ] **R089 · T67 · Apparent ridges** — Locate peaks of view-dependent curvature on reliable relief. Check line stability after resizing and slight changes in illumination.
- [ ] **R090 · T63 · Atmospheric perspective** — Reduce distant contrast and detail by depth confidence. Preserve far subjects marked as focal points.

### Global refinement and evaluation

- [ ] **R091 · T89 · Multi-resolution optimization** — Optimize large value groups before details. Compare convergence and protected landmarks across resolutions.
- [ ] **R092 · T88 · Perceptual loss** — Compare a local multiscale structure and feature objective with pixel error and human rankings. Retain expression checks.
- [ ] **R093 · T90 · Sparse stroke optimization** — Penalize redundant marks under fixed tone and geometry tolerances. Measure path count, SVG size and detail loss.
- [ ] **R094 · T91 · Optimal transport** — Compare local ink mass redistribution with pressure changes alone. Limit movement across contours and measure cost.
- [ ] **R095 · T87 · Stroke geometry optimization** — Revisit the rejected trial only with a changed objective and rollback. Check additions, removals, shifts, shortening and curvature separately on fresh cases.

### Additional drawing media

- [ ] **R096 · T96 · Hedcut illustration** — Combine T68 with adaptive dots and engraved lines. Inspect facial likeness and transitions at newspaper size.
- [ ] **R097 · T99 · Charcoal simulation** — Reuse deposition, lifting and smudging for friable particles and broad side strokes. Check deep blacks and soft gradients.
- [ ] **R098 · T97 · Scratchboard** — Cut tapered white marks from a dark ground. Check inverse tone, negative space and vector layering.
- [ ] **R099 · T98 · Silverpoint** — Limit deposition to a prepared ground with fine pale marks. Compare fine-line contrast against graphite.
- [ ] **R100 · T100 · Sanguine and trois crayons** — Assign red, black and white marks around a midtone ground. Check reserved paper and warm-to-cool modeling.

### Implementation notes

**Planning.** Start with the photo and classical analysis. Combine reliable cues into a scene description, decide which values and edges matter, plan gestures, construct editable vector marks, simulate contact, then evaluate and refine. Keep drawing order distinct from presentation order. Compare each stage with the previous one before combining changes.

**Paper.** The existing [nib field](../src/engine/nib.ts) is independent of drawing order. For R010 and R011, compare it against a tiled mutable surface with height, compression, graphite, pigment, moisture and indentation channels. Allocate only the channels needed by the selected medium. Test two identical passes on the same patch. Rebuild from ordered marks or checkpoints for editing and replay. Measure cost before increasing resolution.

**Optimization.** The [rejected geometry trial](EXPERIMENTS.md#geometry-trial--rejected) improved the rocket objective from 0.01513 to 0.01491 while detail MS-SSIM fell from 0.96369 to 0.96076. Cup ink error rose from 0.02594 to 0.02702. Keep [pressure-only refinement](../src/engine/refine.ts) as a control. Test a weighted sum of tone, edge, direction, perceptual, sparsity and gesture losses. Normalize terms, vary one weight at a time, protect landmarks and retain the best state. Recheck on held-out drawings before changing defaults.

**Optional analysis research outside the 100.** Preserve a fully classical path. Possible comparisons include Depth Anything V2 for relative depth, normal estimation networks for orientation, Segment Anything for masks, Face Mesh for landmarks, human parsing for body regions, image matting for fine boundaries, DINOv2 for features, LPIPS for perceptual distance, learned saliency for attention, neural style analysis for mark statistics, stroke sequence learning for gesture order and learning to rank for artist preferences. These are evaluation ideas only. Assess licensing, model size, memory, offline availability, reproducibility and WebAssembly or WebGPU support. Keep all marks procedural and editable. No generative models, inference services or uploads.

**Suggested milestones.** The version labels are planning ideas and do not schedule releases or override R order. 4.0 covers artistic planning, 5.0 coherent hatching, 6.0 motor gestures, 7.0 media physics, 8.0 depth cues for 2D, 9.0 artist-specific style and 10.0 global perceptual refinement.

### Reading by experiment

- [Interactive example-based hatching](https://tobias.isenberg.cc/personal/papers/Gerl_2013_IEH.pdf) for T19 and [suggestive contours](https://doi.org/10.1145/1201775.882354) for T66.
- [Observational models of graphite pencil materials](https://doi.org/10.1111/1467-8659.00386) for T21–T35 and [kinematic handwriting trajectories](https://doc.gold.ac.uk/autograff/post/papers/igs2017/) for T46.
- [Weighted Linde-Buzo-Gray stippling](https://graphics.uni-konstanz.de/publikationen/Deussen2017LindeBuzoGray/index.html) for T92–T93.
