# Photo-to-drawing backlog

This is the second series after the [original 56 items](BACKLOG.md). The goal is a more convincing drawing of the supplied subject, on the user's device. Curves must be traceable to the photo, a documented deterministic construction or an explicit brush gesture. Keep the default photo-to-drawing workflow short. Advanced controls belong in optional panels.

## Product review · 2026-12-31

This review covers published features. It is not a timed trial or a claim about the internal algorithms. No user photographs were submitted to any service.

| Product and evidence | What a photographer can do | Opportunity for Hachurama |
| --- | --- | --- |
| AKVIS Sketch [Maestro](https://akvis.com/en/sketch-tutorial/howwork/maestro.php), [tools](https://akvis.com/en/sketch-tutorial/howwork/tools.php) and [background](https://akvis.com/en/sketch-tutorial/howwork/background.php) | Vary hatch coverage, transverse strokes and contour cleanup. Direct strokes and soften distractions. | Condition transverse strokes on observed structure. Separate line strength, surrounding tones and background pressure. |
| FotoSketcher Studio [preview and simplification](https://fotosketcher.com/FotoSketcher_Studio_Help.pdf#page=9), [brush](https://fotosketcher.com/FotoSketcher_Studio_Help.pdf#page=14) and [comparison](https://fotosketcher.com/FotoSketcher_Studio_Help.pdf#page=21) | Preview effects, paint selectively, revisit earlier stages and compare with the source. | Inspect the same eye at high magnification on the exact paper transform. Restore a chosen pass and apply local corrections. |
| [Clip Studio Paint EX](https://help.clip-studio.com/en-us/manual_en/390_filters/Convert_to_lines_and_tones_%28EX_only%29.htm) | Extract lines and tones into separate layers, control line extraction and optionally omit shading. | Find the persistent edges of the actual subject at several scales. Offer line art and recoverable shading. |
| [Illustrator Image Trace](https://helpx.adobe.com/au/illustrator/desktop/manage-objects/traces-mockups-symbols/image-trace-panel-options.html) | Adjust fit, corners and noise rejection for vectorization. | Consolidate connected contours, preserve corners and test corner displacement on objects. |
| [Artista Sketch](https://jixipix.com/artista-sketch/info-desktop.html) and [Inkwork](https://apps.apple.com/us/app/inkwork/id1324779582) | Reuse settings, adjust the amount of detail and choose paper and ink appearances. | Compare a short selection of working styles on the user's photo. Preserve the actual stroke sequence across color changes. |
| [SketchMee Pro](https://apps.apple.com/au/app/sketchmee-pro/id409996212?mt=12) | Crop the output, export a vector PDF or separate pencil layers. | Produce a correctly sized print and allow the ink to be reused away from white paper. |
| SoftOrbits [Sketch Drawer](https://www.softorbits.net/photo-to-sketch-converter/) | Process multiple images together in the desktop program. | Check a consistent set of drawing choices across a local series without retaining the images. |

## Acceptance rules

- Review each new drawing method against an individually directed study and Universal, using the same frame and seed. Inspect a held-out group after adjusting on development cases. Record both adverse effects and successful cases. No private reports enter the repository.
- Test controls on a narrow phone and desktop. Compare the completed drawing, exports and recipe replay. Preserve existing recipes, opt out cleanly and keep the studio usable offline once loaded.
- Keep the [expression checks](EXPERIMENTS.md#expression-under-occlusion--2026-12-31) for portrait work. A better mean score cannot compensate for a changed expression. The default Universal drawing is the control.

## First priority · Read the photograph

[Registered inspection and proof checks](EXPERIMENTS.md#registered-inspection--2026-12-31) cover P01 and P02.

- [x] **P01 · Registered inspection.** Compare the original and final drawing through a movable divider. Use the exact crop, margin and analysis aspect ratio. Support synchronized zoom, pan, keyboard and touch. Verify with a cropped portrait, a landscape and a small detail under magnification.
- [x] **P02 · Keep a proof.** Pin a completed drawing from the current photo for comparison. Prevent mismatched framing from masquerading as a change in line quality. Restore settings, edits and pen exactly. Release the proof on a new photo or explicit removal.

[Animal backgrounds](EXPERIMENTS.md#animal-backgrounds--2026-12-31) and [pale fur tests](EXPERIMENTS.md#pale-fur--2026-12-31) cover P03 and P04.

- [x] **P03 · Quiet backgrounds.** Reduce ink behind a portrait without cropping the paper. Preserve the dog in front of a grid, a light coat on a dark wall and a dark coat on a light ground. Check for halos and protect glints. Offer a reversible strength control.
- [x] **P04 · Light silhouettes.** Recover the edge of pale fur with broken, directional strokes. Suppress hard rings, double edges and invented whiskers. Require visible ear and crown separation on independent pale animals.

[Sea and sky tests](EXPERIMENTS.md#sea-and-sky--2026-12-31) cover P05.

- [x] **P05 · Sea and sky.** In Landscape, test long low-contrast horizontal bands, cloud highlights and the scale of ripples. Reduce diagonal marks on open water without covering tiny figures, surf or distant land. Test a blue car and a non-coastal scene for false responses.

[Line balance tests](EXPERIMENTS.md#line-balance--2026-12-31) cover P06.

- [x] **P06 · Line hierarchy.** Vary structural strokes separately from hatch and shadow strength. Keep catchlights and the subject outline readable. Preserve base geometry, layer visibility, editing, playback and replay at neutral settings.

## Second priority · Refine the drawing

[Connected edge tests](EXPERIMENTS.md#connected-edges--2026-12-31) cover P07. See also the [crosshatch angle tests](EXPERIMENTS.md#crosshatch-angle--2026-12-31) for P08.

- [x] **P07 · Continuous contours.** Extract coherent curves at multiple scales. Reject texture fragments, keep narrow gaps and turn sharply at real corners. Compare edge continuity and displacement on architecture, vehicles and faces.
- [x] **P08 · Crosshatch direction.** Allow selective control of crossing strokes. Keep the original flow where neighboring evidence is strong. Compare direction, blank paper and shadow depth on skin, cloth and reflective metal.

[Guided brush tests](EXPERIMENTS.md#guided-brush--2026-12-31) cover P09.

- [x] **P09 · Local guidance.** Make a direction gesture fan out across a bounded region. Avoid crossing strong image boundaries. Add reversible protection and preview the affected area before committing a change.

[Portable look tests](EXPERIMENTS.md#portable-looks--2026-12-31) cover P10.

- [x] **P10 · Reusable looks.** Use a small local settings file across other photos. Omit crop, focus coordinates, brush paths, dimensions, names and sampled pen by default. Compare multiple approaches on the same input before committing to a long pass.

[Ink and paper checks](EXPERIMENTS.md#colored-paper--2026-12-31) cover P11.

- [x] **P11 · Ink and paper.** Allow independent ink and paper colors. Reproduce transparent gaps, highlight recovery and fine tips consistently in preview, PNG and SVG. Confirm geometry stays identical when only colors change.

[Calibrated contact tests](EXPERIMENTS.md#calibrated-contact--2026-12-31) cover P12.

- [x] **P12 · Scale-aware pen.** Compare different scans of a calibrated physical mark. Separate stiffness of the apparent width response from deposit strength. Verify on other physical marks and reject changes that thicken fine details.

## Third priority · Finish a series

[Vector print checks](EXPERIMENTS.md#vector-print--2026-12-31) cover P13.

- [x] **P13 · Print.** Export a local vector PDF at a chosen page size with explicit margins and fit. Check aspect, visible layers, paper, measurements and rendered coverage against the full drawing.

[Layer checks](EXPERIMENTS.md#isolated-ink--2026-12-31) cover P14.

- [x] **P14 · Isolated ink.** Save a transparent drawing and independently usable layers. White recovery strokes must lift prior ink when the paper changes. Check isolated output on both a dark ground and a white one.

[Local series checks](EXPERIMENTS.md#local-series--2026-12-31) cover P15.

- [x] **P15 · Local series.** Process a bounded group of uploads sequentially with cancellation, progress and error isolation. Reproduce a single-image run, keep names out of settings and release each decoded image.

[Independent assessment](REVIEW.md) covers P16.

- [x] **P16 · Independent review.** Reserve unrelated public-domain photos across difficult subjects. Run the shipped methods without tuning on these controls. Publish a short assessment of where each option helps and where Universal remains preferable.

## Follow-up observations

- [x] **P17 · Light midtones in portraits.** [Examples and limits](VALUES.md). Test the lower lip in the concentrated front view and a second, independently sourced portrait. Recover the faint internal value of a closed lip while preserving bright teeth, moist highlights, skin texture and closed eyelids. Check compact reflections in a pale animal and glass as controls. Keep ambiguous expressions unchanged and never add mouth geometry.
- [x] **P18 · Broken water near shore.** [Wave comparisons and limits](WAVES.md). Shorten oversized crossing strokes in the transition from open water to bright foam. Retain the actual direction of the breaker, the thin lip of a dark wave, shore texture and reflections. Check at least two new water surfaces plus a dry textured ground. Avoid flattening the existing surf study.
- [x] **P19 · Repeating backgrounds.** [Wall comparisons and limits](PATTERNS.md). In a scene with a high-contrast wall, reduce the visual weight of short repeating marks behind a more continuous foreground object. Check the black bicycle, two new layered scenes and the staircase sign. Preserve wheel spokes, a genuine repeating facade and fabric texture. Test with Connected edges both on and off.
- [ ] **P20 · Broad automotive reflections.** Compare smooth metal in sun and deep shade. Preserve the broad brightness gradient on painted panels, chrome and the windshield. Keep the shape of the headlamps and avoid diagonal scratches across glass. Include optically similar non-vehicle controls.
- [x] **P21 · Skin in low light.** [Examples and limits](FORM.md). The splayed hand reads as weathered and the far fingers in the backlit pair merge into the dark ground. Test restrained midtone texture and separation on a second pair of hands. Keep aged skin and nails legible. Compare against the assisted hand studies, a gloved hand, a face and a dark non-skin background.
- [x] **P22 · Pale curved surfaces.** [Examples and limits](FORM.md). The cup study loses the outer arc between the handle and the foot, while the assisted shading turns along the glaze. Compare low-pressure, curved hatching on white ceramics and two independent pale objects. Preserve the paper at the rim, the spoon reflection and narrow handle gaps. Check cloud and skin controls for unwarranted strokes.

## Independent review findings

[Animal outline comparisons](OUTLINES.md) cover P23 and show two remaining risks. Keep the nine review photos out of development. Use new images for directed studies, tuning and validation. Record where a control abstains.

- [x] **P23 · Preserve a projecting muzzle.** Check a pale side view, a dark snout on a light dog, upright ears, a frontal animal and a patterned wall. Measure surviving ink at the nose, ear tips, eyes and tongue at several background strengths. If the boundary is unreliable, retain the photo marks. Compare to the existing animal controls and keep local brush overrides.
- [ ] **P24 · Blue objects and sky.** Distinguish a curved blue panel or blue wall from a sky band before Auto recommends Landscape. Test new blue objects, blue clothing, a studio ground, hazy sky, open water and near-vertical surf. Retain the conservative Universal fallback. Check explicit subject selections for exact equivalence.
- [ ] **P25 · Pale interiors.** Study cut fruit and pale flowers in directional light. Test whether internal boundaries and short coherent shading can retain volume without darkening the white membrane, highlights, teeth or paper. Use two unrelated pale controls and a high-contrast dark background.
- [ ] **P26 · Small eye reflections.** Measure the shape, area and position of compact highlights against new portraits under different lighting. Keep the pupil direction, lids and weak reflections. Include glasses, a wet nose and reflective metal. Reject changes that add a catchlight or replace an uncertain eye.

## Remaining outline risks

- [ ] **P27 · Thin features against the background.** A white sliver on the far side of a black cat can disappear into paper. A dark folded ear can still disappear into a grainy floor when changing scale. Use new profiles and asymmetrical ears against varied grounds. Measure tiny windows at multiple native sizes, after reflection and after re-encoding. Keep reliable cuts and all brush overrides. Look for a faster alternative to the two directional checks. Report coverage, severe loss, processing time and unchanged drawings together.

## Remaining portrait risks

- [ ] **P28 · Restrain shading on a smile.** On previously unseen portraits compare the balance of light inside a colored band with the surrounding contrast. Check where a band is already well shaded, where reflected light cuts it in half and where a smile is asymmetrical. Reduce over-darkening and abrupt ends. Keep the separation between light lips and teeth. Report results with and without the original concentrated portrait and reserve a new final group. A separate Midtones strength control would also allow local correction without changing the other hatching.

## Remaining shoreline risks

- [ ] **P29 · Water at different scales.** In [the study](WAVES.md), resizing changed the decision on three photos. Some reflective troughs lost ink even where crossing marks were scarce. Compare two nearby analysis scales and protect those troughs on fresh water and wet rocks. Include glancing and overhead views. Measure changes in the open water, the crest and its reflection separately. Keep the existing sand and upright guards, and check the result with a user direction gesture.

## Remaining wall risks

- [ ] **P30 · Localized repeating backgrounds.** Try a limited area of regular material when the rest of the frame is irregular. Check for near and far screens on the same bike and partial walls behind seats, lamps and balconies. Preserve the saddle, wire contrast and tiny hardware at several scales. Compare a new plain wall seen at a steep angle, an occupied wall in low light, an unrelated screen and a piece of fabric. Keep the slider at zero by default. Check the changes against the [wall study](PATTERNS.md), including missed cases.

## Colored pencil

- [x] **P31 · Draw with colored pencils.** Turn a photo into strokes from a finite palette with separate pressure, color and direction decisions. Use an independent set of hand-directed references and compare them with both Universal and subject profiles. Offer the medium in the welcome screen, studio, series and reusable settings. Check the sample, replay and vector export. See [color studies](PENCILS.md).
- [x] **P32 · Pencil sets and color intensity.** Compare a compact set to the standard 24 and a larger set on skin, petals, fur, fruit and water. Let the artist vary color intensity independently of pencil pressure. Show the names of the actual pencils in use. Preserve neutral greys, paper, legibility and exact default settings across old recipes, pins, series and exports. See the [four choices](PALETTES.md) and [22-photo comparison](EXPERIMENTS.md#pencil-sets-and-small-color-accents--2026-12-31).
- [ ] **P33 · Gentle portrait shading.** Study the local direction and length of a soft pencil pass on warm and cool skin. Reduce alternating grey and orange strokes in smoother areas. Keep ridges, eyelids and smile asymmetry. Test new portraits with glasses and uneven illumination. Use the same registered eye and mouth checks as P26 and P28.
- [x] **P34 · Small regions of color.** Compare details such as a flower center, a tiny colored reflection in a pupil and a flash of plumage. Check saturation and visible size against the photograph. Keep white feathers white. Avoid fringe colors on dark edges. See [registered areas and remaining losses](EXPERIMENTS.md#accent-area). The faint eye reflection and dark pollen remain incomplete.
- [x] **P35 · Paper and pressure.** Compare visible paper grain and gaps at three pressures and more than one print scale. Try burnishing a smooth area while keeping the stroke direction and the pale reserves in the result. Check transparency, separated layers, animation and print. See [paper finishes and print proofs](PAPER.md).
- [x] **P36 · Fine fur in color.** Inspect pale animals against warm and cool backgrounds. Use different lengths and pencil choices for soft undercoat, individual strands, and the fine hairs around the eyes and nose. Compare the effect at full size and after downsampling. Retain the manual and automatic framing options. See the [19 animal studies](FUR.md) and [measured results](EXPERIMENTS.md#animal-portraits--2026-12-31).
- [ ] **P37 · Large color drawings.** Measure generation time, painting cost, memory and file size on a high-detail square. Keep the browser responsive during a long vector export. Test the maximum quality, full precision, transparent paper and cancellation. Verify vector output against the preview.
