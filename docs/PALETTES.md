# Pencil sets and small color accents

[Open the studio](https://thiagomiranda3.github.io/hachurama/?medium=pencil) · [Original mixer](PENCILS.md) · [Measurements](EXPERIMENTS.md#pencil-sets-and-small-color-accents--2026-12-31)

In **Colored pencil** open an image and select **Realistic**. Pin the drawing, switch **Pencil set**, then compare a highlight, a shadow and a neutral surface at the same scale. Expand **pencils in use** for the names behind the bars. Hiding a layer updates the list.

| Set | Count | How it works |
| --- | ---: | --- |
| Original | 24 | Same one- and two-pencil search as the first release. Default for all existing drawings. |
| Compact | 12 | A subset of the original pencils, with peach and sienna for warm transitions. Expect coarser color matches. |
| Studio | 24 | Same swatches as Original, with the new perceptual search. |
| Extended | 48 | Includes extra reds, blues, greens, pale colors and three neutral greys. |

**Color intensity** ranges from 0% to 150%. At zero, every pencil becomes grey. Tinted paper keeps its color. At 100% each swatch uses its exact stored bytes. At higher values some bright colors already reach the edge of sRGB. **Pencil pressure** changes the mark itself. Use the two controls independently.

### Comparing the same detail

[![Five matching crops with the source, directed drawing and four pencil sets](review/pencil-sets.webp)](review/pencil-sets.webp)

The flower and macaw come from [Aaron Burden and Andrew Pons](PENCILS.md#sources-for-the-eleven-studies). The tomato is [WiseMan42's close-up](https://commons.wikimedia.org/wiki/File:Close-up_of_sliced_tomatoes.jpg). See the cat and flying kingfisher below. All five source photographs were released under CC0. The directed column includes hand-placed marks. Only the last four columns share identical geometry.

## R014 and R018

The [sets](../src/engine/pencil-box.ts) use descriptive names and digital sRGB values. Physical measurement of pencil brands is a separate question. The studio never sends the photograph or the selected colors to a service.

1. Start with the exact [original marks](../src/engine/pencils.ts). For each colored stroke, sample the input frame at the midpoint of its chord. Weight four neighbors at each of two distances by agreement in brightness and color. Clamp to the image. Keep the source, guides and measurements in separate code paths.
2. Cache plans in a per-drawing grid with six bits per RGB channel. Preserve the original mixer's estimated optical thickness. The [search](../src/engine/color-search.ts) models a fixed amount of coverage over white, with 65 coverage slices for the candidate endpoints. Very low-chroma targets reject highly colored pencils even when their diluted swatches look grey. Dark warm contours have a separate restraint. A tinted sheet changes the final appearance and is outside the white calibration.
3. Select the nearest pencil in [Oklab](https://bottosson.github.io/posts/oklab/) with extra weight on the two chromatic axes. Project the residual onto the chords to the remaining pencils. Add one endpoint at a time. Refit the fractions by moving weight between pairs and testing the resulting color after composition in encoded RGB. Reject steps that increase the objective. Fractions remain nonnegative. The laboratory swatches also let unmarked paper carry some of the weight. This is a bounded greedy search with local correction. A globally optimal mixture could still be missed.
4. The released search can select up to three pencils per local shading plan. Each Bézier mark still uses exactly one. [Convert the visible fractions](../src/engine/recolor.ts) back to cumulative optical thickness, allowing for later coats. Sample one interval deterministically using the seed and stroke index. A separate darker pencil can describe a contour. Keep all endpoints, width, pressure and order fixed. Paper recovery stays at index 3.
5. Reuse the mark buffer for a change of intensity. Scale the two [Oklab chromatic components](../src/engine/perceptual.ts) at fixed hue and lightness. Reduce the requested multiplier by bisection where a channel leaves the sRGB gamut, then round to eight bits. See [CSS Color 4, color conversion](https://www.w3.org/TR/css-color-4/#color-conversion-code). The same list goes to the canvas, tip, stroke sequence, SVG and vector PDF.

## P34

Three things can go wrong on a small patch. The color may lose strength, cover more area than the source or spread into a neighboring shadow. For short marks, compare the center color with the eight nearby samples. Favor a local peak with several compatible neighbors. Suppress an isolated saturated outlier. Limit the boost in warm shadows, where an early pass left a sharp red rim around a nostril. This step can change a pencil choice on an existing mark. It cannot restore missing geometry or invent a reflection.

The [diagnostic masks](../lab/palette-details.mjs) use fixed hue, chroma and lightness ranges in registered regions downsampled to 48 pixels on their longest side. Record source and output area, intersection and chroma on the source mask. Also count low-chroma dark pixels that became strongly colored. White regions use a lightness threshold and a separate check on chroma. A near-threshold shift can move many pixels in a smooth patch. Review the pictures alongside the numbers. The renderer never reads these masks.

### Directed studies

The six additional public-domain sources below carry CC0 declarations on their file pages. [The study definitions](../lab/color-studies.mjs) store the source digests, crop, drawing scale, hand-placed curves, pigment choices, pressure edits and measurement windows. The original files and full reports stay local. See [Paper and pressure](PAPER.md), [Fur](FUR.md) and [the original pencil studies](PENCILS.md) for the other subjects and their provenance.

| Case | Source | Decision before automatic testing |
| --- | --- | --- |
| `glassleaf` | [Drakonfly](https://commons.wikimedia.org/wiki/File:Cat's_Eye.jpg) | Keep the window cross and the change from gold to green beside it. |
| `coronet` | [John Robert McPherson](https://commons.wikimedia.org/wiki/File:Sulphur_crested_cockatoo%2C_Maiala_Tea_House_Mt_Glorious.jpg) | Leave the body pale against the lemon crest. Break the edge only along real feather gaps. |
| `lakebird` | [Purple Athena](https://commons.wikimedia.org/wiki/File:Common_Kingfisher_SD.jpg) | Use short, uneven strokes for the scattered blue flecks above a dark beak. |
| `opal` | [Miscellaneous contributor](https://commons.wikimedia.org/wiki/File:Closeup_of_a_black_cat.jpg) | Separate a muted blue reflection from the taper of a dark pupil. |
| `tealwing` | [Drsssuresh1961](https://commons.wikimedia.org/wiki/File:White-throated_kingfisher_image_1.jpg) | Keep the blue strip between two angular flight planes. Taper it towards the tip. |
| `kingblue` | [Vincent van Zalinge](https://commons.wikimedia.org/wiki/File:Perched_blue_and_orange_bird_%28Unsplash%29.jpg) | Place the bright blue feather tips inside the dark shoulder instead of lifting them to white. |

Early studies used a rectangular transition in the plumage and spilled color over the edge of a wing. The revised drawings follow irregular boundaries. The fast-moving bird still has a simplified head, and the perched bird's feather tips remain separate dashes. These are artistic interpretations. Measure against both the source photograph and the directed study.

## Reproduce

Use a checkout with the frozen engine commit available, install with `npm ci` and run `npm run check`. Use a fresh label each time. The first two face crops belong to the development set. The second two supply a separate check of the color solver. All four were used in other work on the project.

```sh
mkdir -p .local reports
CASES=burnish,timber,canopy,cascade node lab/fetch.mjs
node lab/palette-swatches.mjs development study
node lab/palette-swatches.mjs checkColors check
export CASES=glassleaf,opal
CASES="$CASES" node lab/fetch.mjs
PENCILS=1 node lab/matched-proof.mjs reflectedEyes
```

Inspect the directed page and the corresponding photo at small and large scales. Check the registered details before running the alternatives.

```sh
PENCILS=1 REVIEW_PROOF=$(ls -dt reports/*-reflectedEyes-* | head -1) \
  TRIALS=RGB2,OK2,OK3,OK5,Compact,Studio,Extended,NoAccent,Tiny FULL_MIX=1 MEASURE_SVG=1 \
  node lab/palette-trials.mjs eyeColors
node lab/summarize-proof.mjs reports/*-eyeColors-*
```

Repeat with `coronet,lakebird`, `tealwing,kingblue`, `tennis,wintercoat,ginger`, `burnish,cascade,canopy`, `cosmos,macaw,amber`, `limon,citrons`, `ivory,snowstar`, `rubycut,oxeye` and `roma`. Each batch needs its own reviewed proof. Recreating each reference must match its saved bytes. The comparison also asserts the ten non-color values of every mark and the paper index. `FULL_MIX=1` verifies that a complete studio draw with each optional set exactly reproduces the isolated recoloring pass. `MEASURE_SVG=1` includes serialization work and peak process memory.
