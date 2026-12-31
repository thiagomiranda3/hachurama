# Colored pencil studies

[Draw with colored pencils](https://thiagomiranda3.github.io/hachurama/?medium=pencil) · [Roadmap](NEXT.md#colored-pencil)

Choose **Colored pencil** on the welcome screen and try **Realistic**. Switch back to ink to compare. On a loaded photo, use **Pin drawing** before changing the medium and inspect both versions at the same magnification. For a lighter first pass, hide **Glaze** and reduce **Pencil pressure**. Start with white or cream paper. A dark sheet can hide several colors.

Compare the method below with the three new [pencil sets and color intensity control](PALETTES.md). The default remains **Original · 24**.

## Building a drawing

The first version uses three techniques familiar from [colored pencil practice](https://fabercastell.com/blogs/creativity-for-life/colored-pencil-techniques-with-goldfaber-color-pencils) and [pet portrait work](https://fabercastell.com/blogs/creativity-for-life/portrait-tutorial-goldfaber-color-pencil-pet). Start light, let several directions of hatching share an area, and sharpen the tip where the form changes. The implementation uses the same packed Bézier strokes for the shading and linework. Each mark has one pencil, a continuous pressure and a width.

1. **Measure the same frame.** Keep the full-resolution light fields for drawing the structure. Read color at the centers of a second grid with half as many samples per axis. Nearby samples of similar brightness and hue share color. Keep the original samples for stopping a stroke at an edge.
2. **Choose the pencils.** In [the mixer](../src/engine/pencil-mix.ts), a swatch has a darkness component and two color differences, red minus green and blue minus green. Project the target onto combinations of paper and one or two of [24 pencils](../src/engine/pigments.ts). Test the single pencils and the 276 pairs. Prefer compatible colors, penalize bright complements in quiet shadows, and reserve some paper. Cache mixtures per drawing in a six-bit grid per channel. Stroke pressure remains continuous.
3. **Allow for overlap.** If the dark coat should occupy fraction `b` and the light coat should still contribute `a`, the first coat needs coverage `a / (1 - b)`. Convert each coverage `c` to optical thickness `-log(1 - c)` before distributing it across strokes. This approximates translucent source-over layers. The paper texture, taper, irregular spacing and later lines also change the result. There is no physical simulation of wax or spectral mixing.
4. **Shade by hand motion.** [Three passes](../src/engine/pencils.ts) share the thickness in proportions 39%, 37% and 24%. Base uses a broad oblique motion. Color turns more readily with the subject. Glaze uses shorter and narrower marks. Each stroke ends early at a large color change or mask boundary. Local light structure steers the pencil through double-angle vectors, so two opposite directions on a contour agree.
5. **Finish the details.** [Short accents](../src/engine/pencil-accents.ts) follow narrow shadows with light on both sides. A plain step or an isolated dot is insufficient. Color the detail strokes with a locally dominant or darker pencil and keep selective lifts for reflected light. The paper occupies its own index, 3. The printed page, animated sequence and SVG use the same color indices and stroke order. Stipple, Continuous, Technical and Minimal retain the original geometry without broad shading.

The palette chart measures the sum of chord length × width × opacity per pencil, with a square-root scale for the bars. It is an estimate of use. A short line can matter even if its bar is small. The welcome example comes from `npm run pencil:sample`, using the digest-checked Chelsea photograph, the default settings and the colored pencil instrument. Opening it in the studio draws the curves again locally.

## Reproduce a review

Use a full clone with commit `049d6ff` available and Node.js 24. The references are local developer inputs. The studio never downloads them.

```sh
npm ci
export CASES=chelsea,blush,amber,macaw,cosmos
CASES="$CASES" npm run references
PENCILS=1 PROOF=1 npm run lab -- pencil-proof
```

Inspect every `*-proof.png` beside the source crop and its registered detail. The [pigment plans](../lab/pencil-plans.mjs) specify local pencil choices, direction and amount by hand. The [directed reference](../lab/pencil-proof.mjs) combines those instructions with a frozen ink underdrawing and a separate set of traced curves. A shared renderer and shared source make these references useful for visual comparison. They cannot establish drawing quality independently. The application never receives the plans, coordinates, annotations or subject names from this experiment.

After inspection, enter the proof folder printed by the first command and the comparison folder printed by the next one.

```sh
PENCILS=1 REVIEW_PROOF=reports/PROOF_FOLDER npm run lab -- pencil-comparison
npm run pencils -- reports/COMPARISON_FOLDER
unset CASES
```

The comparison rejects a changed proof when `REVIEW_PROOF` is supplied. Repeat with `copper,jemison,terrier` and then `malachite,berryfruit,mallow`. The latter three were held out during the initial design and have since been inspected. Keep new evaluation groups separate. All eleven use the full registered crop, the seed 928371, Normal quality and Realistic style. Universal and the named profile use automatic color. The assisted study has fixed manual choices. The photographed detail, assisted drawing, Universal and subject drawing appear in that order.

## Initial review · 3.35.0

![The macaw photograph, hand-directed study, Universal and Animal](review/macaw-pencils.webp)

The macaw's cheek and beak stay distinct. The guided study emphasized long groups of individual blue feathers and quieted the background. The automatic drawings caught more of the green in the crown, but kept bright foliage near the beak.

![Smile from the Blush photograph, assisted study, Universal and Person](review/blush-pencils.webp)

The lifted corner of this smile survived. The first trials left sections of the cheek as alternating orange and grey lines. A preference for related lighter pencils and a small neighborhood of similar tones helped, though the crossing is still apparent here. Larger gestures also reduced tight curls on the skin. A separate check on Jemison showed a one-pixel shadow between the teeth. The short accent pass recovered part of that shadow. Very bright teeth and eye reflections can still merge. In Copper the automatic strokes lost some iris color under the hair. The assisted lips were too uniformly red. Check all three at full size.

The [color review](../lab/check-pencils.mjs) writes `pencil-review.json` for each lab folder. It measures brightness, pale reserves and a pair of color coordinates perpendicular to the grey axis in RGB. Hue match uses a generous 30° tolerance on source colors with chroma of at least 32. The output needs chroma of at least 8 to count. Strength is the ratio of total output to source chroma over the same pixels. The table averages each measure across registered **details**, with equal weight per photo. Brightness error is mean absolute error on a 0–255 scale. These diagnostics can miss a wrong stroke or expression.

| Group | Method | Hue match | Strength | Brightness error |
| --- | --- | ---: | ---: | ---: |
| Development, 8 | Directed | 94.15% | 85.86% | 35.65 |
| Development, 8 | Universal | 98.90% | 97.86% | 18.03 |
| Development, 8 | Subject profile | 98.87% | 97.45% | 18.65 |
| Validation, 3 | Directed | 87.37% | 72.15% | 26.34 |
| Validation, 3 | Universal | 97.65% | 86.54% | 17.67 |
| Validation, 3 | Subject profile | 97.63% | 86.16% | 17.58 |

The subject profiles show no consistent advantage over Universal in this group. Keep Universal as the starting point. Across the nine fixed eye and mouth windows, switching from Universal to Person moved the center of squared darkness by at most 0.020 registered pixels. Compared to the photograph, the largest displacement was 2.01 pixels inside the 125 × 66 smile window on Jemison. This measures pressure and geometry together. It does not locate anatomical landmarks.

The red strawberry retained 80.7% of its detail chroma in Food. The flower in Mallow looked slightly darker than the photo and lost yellow accents at the center. The terrier's tongue lost pink against the warm background. New work needs fresh subjects for these areas. In the eleven profile drawings the number of curves ranged from 272,403 to 544,676. Ordinary SVGs ranged from about 74 to 125 MB. Try Draft first on a phone when exporting vectors.

## Sources for the eleven studies

All images below carry a CC0 dedication except the public-domain NASA portrait. The linked records identify the individual source files. The lab registry includes each file digest, author, crop, key detail, and split.

| Study | Photographer or source | What to inspect |
| --- | --- | --- |
| [Chelsea](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) | Stefan van der Walt | Yellow-green irises, nose and muzzle |
| [Blush](https://commons.wikimedia.org/wiki/File:I_Love_Portraits_%28Unsplash%29.jpg) | Clarisse Meyer | Tilted head, eyelids, soft smile and pink cloth |
| [Amber](https://commons.wikimedia.org/wiki/File:Sunset_reflected_in_the_sea%27s_waves_%28Unsplash%29.jpg) | Austin Neill | Short white glints, distant light and cool shadows |
| [Macaw](https://commons.wikimedia.org/wiki/File:Macaw_parrot_%28Unsplash%29.jpg) | Andrew Pons | Crown, cheek, beak and overlapping blue feathers |
| [Cosmos](https://commons.wikimedia.org/wiki/File:Pink_flower_after_rain_%28Unsplash%29.jpg) | Aaron Burden | Petal direction and yellow center |
| [Copper](https://commons.wikimedia.org/wiki/File:She%27s_Self-conscious_%28Unsplash%29.jpg) | Brooke Cagle | Eyes under hair, lips and narrow opening |
| [Jemison](https://commons.wikimedia.org/wiki/File:Mae_Carol_Jemison.jpg) | NASA | Reflections, smile corners and separation between teeth |
| [Terrier](https://commons.wikimedia.org/wiki/File:Jack_Russel_Terrier_%28Unsplash%29.jpg) | Thomas Borowski | White hair, visible eye and pink tongue against the ground |
| [Malachite](https://commons.wikimedia.org/wiki/File:Malachite_Kingfisher_1.jpg) | Robbie A | Blue feathers, small eye and tip of the beak |
| [Berryfruit](https://commons.wikimedia.org/wiki/File:Fresh_Strawberry_%28Unsplash%29.jpg) | Marc Fulgar | Red flesh, seeds, specular spots and pale fingers |
| [Mallow](https://commons.wikimedia.org/wiki/File:Crimsoneyed_rosemallow_macro.jpg) | FatalFit | Radial veins and small central accents |
