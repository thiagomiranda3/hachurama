# Paper and pressure

[Try the colored pencils](https://thiagomiranda3.github.io/hachurama/?medium=pencil) · [Comparison at full size](review/pencil-paper.webp) · [Measurements and decisions](EXPERIMENTS.md#paper-and-pressure--2026-12-31)

Select **Realistic** or **Fine hatching** and open **Paper grain**. Try the same crop at high zoom, especially a bright edge meeting a shadow. This control works with colored pencils and with the natural graphite tip.

- **Original** keeps the previous appearance. Older recipes open here.
- **Open grain** makes lightly touched areas more likely to show small gaps. Look at hair, a flower petal or a reflection.
- **Burnished** smooths the surface under pressure. Broad passes compress more of the sheet. Later layers have less room to deposit pigment. This can soften an overworked patch or take too much color out of a quiet one.

These finishes are optional. A closer match to the directed drawing can be a less accurate color match to the photograph. Keep the original handy for comparison. **Preserve expression** retains the original contact model on portraits.

![Photographs, directed studies, Universal, open grain and burnishing](review/pencil-paper.webp)

## From a study to a vector drawing

1. Work from the photograph and a fixed list of curves. The control is Universal with its usual tip and paper. In the comparison, the directed study has its own pressure, direction, recovery and color decisions with the same total mark budget. Each directed proof is saved, inspected and checked against its digest before evaluating automatic finishes.
2. In [pencil-paper.ts](../src/engine/pencil-paper.ts), sample the cubic at several positions before charging the sheet. Use the average earlier contact, swept area and a continuous estimate of pressure from opacity and layer. Repeated samples of one mark cannot compress the paper under that same mark. Treat the long side as 245 mm at the design size.
3. Estimate the fraction of relief left from the accumulated dose. Sample a seeded fiber field at the midpoint. Increase contact width slightly on firm burnished marks, vary absorption with contact and preserve more of the original pressure in small details. Reduce lightening in dark or saturated colors using local brightness and channel range. No case names or regions enter the engine.
4. Keep all control points, pencil assignments, mark order, layers and white recovery marks intact. Store the new widths and opacities once. The transient density grid is at most about 2.6 MB. Hiding a layer shows what was drawn on that sheet. It does not reconstruct an alternate pressure history. Playback uses the same marks.
5. Sample the tip along the ribbon and vary the final lift of the paper texture. The two wrapping fiber patterns retain the design scale. The sheet and marks resize together on a different print format. In SVG, the finest pencil fibers use filled outlines to avoid rasterizers thickening hairline strokes. Toned and transparent output use the paper mask. There is no photograph under the strokes.

The studio uses a bounded approximation. The following material model runs on small patches in the research tools. Its abrasive wear, chips, smudge, blending stump, eraser and light simulations are **lab experiments**, with no new drawing tools implied in the studio.

[Inspect the pencil loads at A3 and A5](review/pressure-print.webp) · [See 56 graphite samples](review/graphite-lab.webp)

## Contact model

[Sheet](../src/engine/tooth-map.ts) allocates square tiles on first access. Each sample uses 28 bytes of typed arrays for relief, compression, indentation and two graphite stores, plus 12 bytes for pigment and 4 for moisture only where those channels are used. The counters exclude maps, temporary transfer queues, canvases and object overhead. Sampling starts at the cell center. The origin is absolute in millimeters, including across negative coordinates. The [fiber field](../src/engine/fibers.ts) has two oriented bands, a small warp and finer irregularity. The specified lengths are modeling assumptions.

A contact is the fraction of the cell covered by the tip, weighted by height, force, prior compression and groove depth. The remaining relief approaches a measured floor exponentially. Deposit falls with occupancy as well as with residual capacity. A loose fraction can move. A burnisher fixes part of the loose material and compresses the relief. A stylus leaves a separate groove that survives lifting and admits less material on a light crossing. In color patches, the three additional channels accumulate optical absorption. Moisture is a separate limited reservoir.

[Point](../src/engine/lead.ts) tracks tip radius, travel, rotation and seeded interruptions. The wear law uses `volume = 0.0031 × force × distance / hardness` for nominal roughness, with newtons, mm and MPa. The wear coefficient, cone geometry, tip limit and chip probabilities are assumptions. A rotated ellipse changes the footprint independently of the path. Simulated stress can open a short gap in a fine overloaded lead. Protected strokes suppress this effect. Darkness, mechanical hardness and damage are different quantities.

[Tools](../src/engine/tooth-tools.ts) transfer loose material by fractional area. A drag gathers from the starting sheet and distributes a weighted trail before the next operation. A stump can retain graphite between gestures and release it on clear paper. A putty dab lifts some bound and loose graphite. A fixed light reduces apparent darkness most in dense, polished regions. The flat view remains available. Tests balance total deposited material against what stays on the sheet, is carried by the tool or is removed. The measured quantity is a relative optical dose. It has no conversion to grams.

## Calibration and limits

- [Sousa and Buchanan](https://doi.org/10.1111/1467-8659.00386) motivate contact between the pencil, paper grain and deposited material. This implementation uses an independent discretization and continuous height field.
- [Pencil grading chart](https://commons.wikimedia.org/wiki/File:PencilGradingChart.png) by Untitledmind72, public domain. Measure six 5 × 20 strips per swatch. Use the dark end and pooled adjacent violators for a monotone exposure scale from 9H to 9B. For the independent check, refit on alternate grades only, interpolate the omitted grades and match six relative contact levels at four passes. The chart provides no forces, brand, paper or pass counts. It supports a darkness comparison only.
- Table I in the preprint [The physics of pencil drawing](https://doi.org/10.21203/rs.3.rs-10448967/v1) supplies mechanical hardness in MPa for 4H (1100), 2H (884), HB (600), B (262), 2B (332), 4B (117) and 6B (50). Keep the B/2B inversion. Interpolate in log hardness between adjacent readings, extrapolate within 26–1650 MPa outside this interval and record provenance per grade. Wear and indentation use these anchors as proxies. Direct groove and tip measurements for this paper are unavailable.
- [Graphite on paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC7841772/) and [supplementary Tables S1–S2](https://doi.org/10.1021/acsomega.0c04792.s001) provide RMS roughness across repeated passes. For each paper use 6B at 0, 20 and 50 passes. Treat the last reading as an approximate floor and solve for the decay at 20. The reference load of 0.83 is a normalized convention. Compare the fixed result to 8B separately. The source did not establish a universal force scale.
- Color comparisons convert [sRGB](https://www.w3.org/TR/css-color-4/) to CIELAB using a D65 white for both samples. [Sharma, Wu and Dalal](https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/) supply the independent CIEDE2000 checks. A crop average cannot guarantee the position of a glint or a faithful facial expression.

## Color measurements

Read [color-distance.mjs](../lab/color-distance.mjs) alongside the [published test data](https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/dataNprograms/ciede2000testdata.txt). Linearize sRGB, use the XYZ matrix in the code and normalize the white point by its row sums. Let `f` denote the usual CIELAB cube root above `216/24389` and its linear continuation below. Then `L* = 116 f(Y) − 16`, `a* = 500 (f(X) − f(Y))` and `b* = 200 (f(Y) − f(Z))`. CIEDE2000 uses unit parametric factors, shortest hue arcs and the blue-region rotation term. Report signed lightness and chroma changes separately. Compare the same registered crop with the photograph and the directed study at 28 pixels on its long side. Average windows per drawing before averaging drawings. Leave the 64-pixel thumbnail out of detail averages.

## Public photographs

These additional Wikimedia Commons sources are CC0. The web app never fetches research photographs. The laboratory download command checks the recorded digest before accepting a source. The thumbnail and detail windows are only evaluation coordinates.

| Study | Photographer and source | What to inspect |
| --- | --- | --- |
| `limon` | [terri_bateman](https://commons.wikimedia.org/wiki/File:Shiny_half_lemon_%2821588021708%29.jpg) | Yellow peel, white pith and a bright wet section |
| `citrons` | [Jiafei Slay Queen](https://commons.wikimedia.org/wiki/File:Limes_with_halves.jpg) | Green lime halves against white, small reflections |
| `ivory` | [Almapayokels](https://commons.wikimedia.org/wiki/File:White_Tulip.jpg) | Overlapping white petals with a thin gold edge |
| `snowstar` | [Annie Spratt](https://commons.wikimedia.org/wiki/File:White_gerbera_on_black_%28Unsplash%29.jpg) | White flower against a dark background |
| `rubycut` | [Photos Public Domain](https://commons.wikimedia.org/wiki/File:Grapefruit_free.jpg) | Pale inner membranes between pink segments |
| `oxeye` | [Z3lvs](https://commons.wikimedia.org/wiki/File:White_daisy_with_a_yellow_centre_in_a_garden%2C_Seattle.jpg) | Narrow gaps between petals and a warm center |
| `roma` | [WiseMan42](https://commons.wikimedia.org/wiki/File:Close-up_of_sliced_tomatoes.jpg) | Red flesh, seeds and hard specular highlights |

Earlier controls include [hands, cups and light](FORM.md), [portrait expressions](PLANNING.md), [animal fur](FUR.md) and [colored pencils](PENCILS.md). The [directed subjects](../lab/paper-studies.mjs) and [pencil plans](../lab/pencil-plans.mjs) describe the seven new compositions. They stay outside the studio bundle.

## Reproduce

Use a complete Git history with the reference engine at `0cecad7`. Run `npm ci` and `npm run check` first. The print check uses Poppler's `pdftoppm` and the installed browser. Pick new labels for each run. The example below separates the proof stage from automatic candidates.

```sh
node lab/fetch.mjs --grades
node lab/graphite-swatches.mjs grades
node lab/sheet-atlas.mjs atlas
CHROME=1 node lab/pressure-print.mjs paperPrint
curl -fsSL https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/dataNprograms/ciede2000testdata.txt -o reports/delta.txt
node lab/check-distance.mjs reports/delta.txt
CASES=limon,citrons node lab/fetch.mjs
PENCILS=1 CASES=limon,citrons node lab/matched-proof.mjs paperColor
GRAPHITE=1 CASES=limon,citrons node lab/matched-proof.mjs paperGraphite
```

Compare the pages and registered details in the two printed output directories with the original photographs. After inspection, use each directory for its own medium.

```sh
PENCILS=1 CASES=limon,citrons REVIEW_PROOF=$(ls -dt reports/*-paperColor-* | head -1) \
  STUDIO=1 MEASURE_SVG=1 TRIALS=Open,Polished,Absorption,Tip,Unprotected node lab/tooth-trials.mjs testColor
export REVIEW_PROOF=$(ls -dt reports/*-paperGraphite-* | head -1)
GRAPHITE=1 CASES=limon,citrons STUDIO=1 MEASURE_SVG=1 TRIALS=Open,Polished,Absorption,Tip \
  node lab/tooth-trials.mjs testGraphite
GRAPHITE=1 CASES=limon,citrons WINDOWS=glints,spot node lab/graphite-window.mjs testWindow
node lab/summarize-proof.mjs reports/*-testColor-* reports/*-testGraphite-*
```

Use the same steps with these other batches. The high-resolution contact model works on 0.055 mm patches of the existing Universal paths. It clips the paths to the observation area, estimates prior travel on the whole page and models sharpening every 1.5 m of equivalent travel. Transfer at a patch edge is local to that experiment.

| Medium | Cases | Graphite windows |
| --- | --- | --- |
| Graphite | infusion,hand,knuckles | gap,crease,wrinkles |
| Graphite | burnish,timber,twilight | left,left,slit |
| Color | tennis,wintercoat,ginger | |
| Color | burnish,cascade,canopy | |
| Color | cosmos,macaw,amber | |
| Both | limon,citrons | glints,spot |
| Both | ivory,snowstar | fold,pollen |
| Both | rubycut,oxeye | section,crease |
| Both | roma | seeds |
