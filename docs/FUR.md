# Fur, short folds and catchlights

[Try the pet portrait in colored pencil](https://thiagomiranda3.github.io/hachurama/?medium=pencil&subject=animal) or [try it in ink](https://thiagomiranda3.github.io/hachurama/?subject=animal). Open **Try the sample** to redraw the dog in this browser. Each preview was made with the public engine, without the lab's drawing guides.

For a photo of your own, start with one animal near the center. Pick **Pet portrait** on the first screen or **Subject → Animal** in the studio. Use **Realistic** or **Fine hatching** with **Colored pencil** or **Ballpoint**. Check the far eye, nose and ear tips against **Original**. Auto keeps a wider view if the cut is uncertain. Pick **Portrait** to try a centered cut. If the animal is off center, use **Adjust focus and reach**. Pick **Full photo** for a wider composition or if part of the face disappears. The studio leaves the subject choice to you. Selecting Auto as the *subject* does not identify pets.

| Photograph | Colored pencil | Ballpoint |
| --- | --- | --- |
| ![White spitz with a striped ball](../public/spitz.png) | ![Portrait with colored pencils](../public/spitz-pencil.webp) | ![Portrait in blue ink](../public/spitz-ink.webp) |

Photo by [Joselodos, CC0](https://commons.wikimedia.org/wiki/File:Happy_white_pomeranian.jpg). The sample uses a 546 × 606 resampling of a 4,550 × 5,050 region. Run `CASES=tennis npm run references` and `npm run fur:sample` to rebuild it from the verified original. Both sample drawings use Auto framing at Normal quality with the standard seed. Where a reliable cut supports them, `Coat` groups the bundles and ear-edge strokes. `Accents` contains short shadow strokes, measured contours, fine light threads and compact reflections. Toggle them in **Drawing layers**. **Fur and hair detail** still adds the optional Strands and Flyaways passes. A subject switch changes the frame and underdrawing too. Pin the original before comparing with Universal.

## What changed

![A white dog holding a ball. The second row shows the face and ball at the same scale.](review/tennis-fur.webp)

Read left to right. The photo is followed by the directed target, Universal, Animal in 3.35.0 and Animal in 3.36.0. The first row shows the whole scene and the second enlarges the same area in each version. The new estimate keeps the far eye and the ball. Some green still shows between the outer hairs. The target has a smoother outline around the toy. This is a development example from the same CC0 photograph by Joselodos.

## Construction

1. Check the user's framing choice. Keep a manually moved focus, changed reach or full frame. In a centered portrait, compare the radial cut with a second estimate that has already survived a reflected reading. Require sufficient foreground contrast, size and overlap. Where both agree, protect a projecting feature against the side taper. Ease away from the ground below the subject. Soften unusually colorful thin extensions outside the common interior. For a newly agreed mask in ink, use the exposure and mark positions of the whole view and trim the drawing with the agreed matte. Recomputing the black point inside the crop had turned dark folds into solid shapes. Colored pencil uses the centered frame for its pigment estimates. An early cut also needs a check for a dark band beyond each side, separated from the background by a lighter flank. If both persist for more than half of the central rows, require corroboration or show the full scene in Auto. In a forced, unusually narrow portrait with little support, keep a wider soft center. Avoid bundles along its artificial boundary. A human bust mask is unreliable here and can remove a far eye.
2. Find a center of detail in the upper portion of the crop. Measure directions modulo half a turn. Average double-angle vectors across each patch and combine the local evidence with a broad outward sweep. Let the direction turn down near the chest. Shorten marks in dark or disorganized texture. Suppress pale tips that cross into deep, uniform shadow. The method has no anatomy model and cannot tell which breed is in the photo.
3. Estimate light, middle and shadow values by minimizing within-group variance on a weighted histogram. Use them for a bounded, continuous adjustment to broad tones. Leave steep local contrasts alone. Make loose, curved bundles with overlapping bright and dark fibers. Limit travel using actual values, test for abrupt changes and separate tip lengths. An upper ridge must have visible slopes on both sides before it can receive extra short strokes along its measured arc.
4. In color, reduce weak casts in pale fur, leave high chroma available and add short translucent passes to dark features. A cool glaze needs local color and light support. Keep the darkest part of a colored iris distinct. In ink, use the same geometric evidence with one ink and pressure variation. Contrast polarity distinguishes a thin white whisker from a dark fold. For a compact reflection, measure the width at half contrast along both axes. Fit short paper-recovery marks inside the observed region. For shadows, retain one byte per analysis sample before setting the black point. Follow the strongest measured gradient across a fold. Trace a short light curve only on its brighter side. Stop it if the tangent turns too far or the tone changes. The cache counts this extra plane and the worker discards it with the frame.
5. Store the extra curves in the same ordered list as the other layers. Photo pixels and the lab's annotations stay out of the list. The original pressure pass, independent strand seed and layer indexes make the optional strand control reversible.

## Study design

The artist-directed references in [fur-color.mjs](../lab/fur-color.mjs) define masks, pressure, paths, pigment layers and measurement windows for each photo. The frozen underdrawing is from `049d6ff`. Inspect the whole drawing and the same eye, nose and coat windows before running a comparison. The lab rebuilds the proof and requires byte equality. Photo-derived underdrawings make the targets correlated with the engine. Automatic variants use the same photo, quality, stroke length, density, style and seed. Different masks and layer sets change the number of marks. These trials evaluate the complete Animal profile. The separate research trials need a fixed budget before attributing a change to one technique.

- Development used `tennis`, `ginger` and `wintercoat`. Early references needed more separation between the ball and jaw, cooler irises and lighter noses. The automatic portrait lost an eye and most of a ball with a central cut. A dark glaze obscured iris color. A stronger cool pass colored the chin, and excess pink dominated a tongue. The revised pass gates chroma by brightness and keeps the darkest parts legible.
- Seven further photos exposed two errors. A second taper removed part of the nose even where both estimates agreed in `topaz`. A dark patch of lawn appeared between the feet in `tuft`. Protection for the common interior and a gradual lower stop resolved both in the inspected crop. The wider check then showed a failure on `alpine`, where the old human bust crop removed an eye and an ear. Explicit Animal now falls back to the full photo when the independent foreground check abstains there. Treat these observations as regression tests after the correction.
- The four later additions cover a white puppy, curls in snow, a blue-eyed cat and an extreme profile. In the first assisted proofs, two noses looked flat. Short curved highlights and separate indications of the nostrils restored depth. Some photos needed stronger direction changes to avoid a pinwheel. The close profiles also test whether the far side can vanish. These are recorded examples, not a blind measure of future performance.
- Two additional cases stayed out of the first automatic runs. The directed study for `truffle` needed continuous pressure across the nose and separate warm and cool reflections. The near and far pupils in `lamp` needed different depths. In the first automatic trial, `truffle` lost the ears in Auto. Pale strokes crossed the nose, and the forced center cut erased the eyes in `lamp`. These cases became regressions. A wide soft fallback improved coverage, but drawing long fibers along that curve created an artificial halo. The final fallback skips the extra bundles and retains the measured accents.
- Three further photos stayed out of automatic tuning. In their studies, a flat brown nose needed a continuous transition into the muzzle. Two eyes needed separate pupil and iris pressure, and deep blue-grey curls needed a neutral dark layer. Review the photos at their original resolution as well as the printed strokes.

## Public sources

The following photographs are dedicated to the public domain under CC0. The lab verifies input hashes, keeps the photographed scene in one split and uses the exact crop and dimensions in the study file.

| Study | Author and original | Lighting or risk |
| --- | --- | --- |
| `tennis` | [Joselodos](https://commons.wikimedia.org/wiki/File:Happy_white_pomeranian.jpg) | White coat, toy and yellow flowers |
| `ginger` | [Dorota Dylka](https://commons.wikimedia.org/wiki/File:Ginger_long-haired_cat_%28Unsplash%29.jpg) | Colored irises and whiskers |
| `wintercoat` | [Dominika.czarniewska](https://commons.wikimedia.org/wiki/File:Samoyed_winter.jpg) | Snow, branches and white hair |
| `gardenbell` | [jasminerebecca42](https://commons.wikimedia.org/wiki/File:White_cat_%2827179247741%29.jpg) | Dark background and ear tips |
| `topaz` | [Kamonnat Onnom](https://commons.wikimedia.org/wiki/File:Furry_gray_cat_%28Unsplash%29.jpg) | Pale muzzle and hooded far eye |
| `padded` | [Flauflauflau](https://commons.wikimedia.org/wiki/File:Fluffy_Cat.jpg) | Low light and a blanket |
| `tuft` | [AnGomPe](https://commons.wikimedia.org/wiki/File:Bichon_fris%C3%A9_blanc.jpg) | Short curls above grass |
| `serve` | [Joselodos](https://commons.wikimedia.org/wiki/File:ShihTzu_with_his_tennis_ball.jpg) | Covered eyes and a small tongue |
| `fetch` | [Thegreatmutata](https://commons.wikimedia.org/wiki/File:Black_dog_with_yellow_ball_on_grass.jpg) | Glossy near-black coat |
| `windowcat` | [0x0077BE](https://commons.wikimedia.org/wiki/File:Ruby_-_Bicolor_cat_on_windowsill.jpg) | Strong backlight |
| `bowtie` | [ALEEN](https://commons.wikimedia.org/wiki/File:%D0%A9%D0%B5%D0%BD%D0%BE%D0%BA_%D1%81%D0%B0%D0%BC%D0%BE%D0%B5%D0%B4%D0%B0.jpg) | Soft folds and a colored ribbon |
| `snowday` | [Savexig63](https://commons.wikimedia.org/wiki/File:Cute_dog_playing_on_snow.jpg) | Curly hair against snow |
| `alpine` | [Mikhail Vasilyev](https://commons.wikimedia.org/wiki/File:Startled_blue-eyed_cat_%28Unsplash%29_%282016%3B_cropped_2025%29.jpg) | Cool iris and pale flank |
| `profilecat` | [Pacto Visual](https://commons.wikimedia.org/wiki/File:Romeo_%28Unsplash%29.jpg) | Grazing light on a thin profile |
| `truffle` | [DiasGomes](https://commons.wikimedia.org/wiki/File:Cachorro_Vira_Lata.jpg) | Dark nose and blue reflections |
| `lamp` | [Lucia Velez](https://commons.wikimedia.org/wiki/File:Cat_eyes_up_close_%28Unsplash%29.jpg) | One iris in shade and one reflecting a window |
| `chalk` | [Hári Zalán](https://commons.wikimedia.org/wiki/File:Labrador_kutya.jpg) | Short white coat and a pink-brown nose |
| `harlequin` | [Erivers2](https://commons.wikimedia.org/wiki/File:Prince_Albert_Spaniel_aka_Clumber_Spaniel.jpg) | Wet black curls, backlit ear and tongue |
| `braid` | [Avietar](https://commons.wikimedia.org/wiki/File:English_Cocker_tricolor.jpg) | Dark curls in garden shade |

## Reproduce

Use a full clone with `049d6ff` and `0cecad7`. Rebuild the directed studies before comparing. Inspect the saved proofs at page and detail scale. Change the label on each run. The same cases and the same medium must be used on both sides of the review.

```sh
export CASES=tennis,ginger,wintercoat,gardenbell,topaz,padded,tuft,serve,fetch,windowcat,bowtie,snowday,alpine,profilecat,truffle,lamp,chalk,harlequin,braid
npm run references
PENCILS=1 PROOF=1 npm run lab -- furColorProof
PROOF=1 npm run lab -- furInkProof
```

After inspection, set `REVIEW_PROOF` to the printed report folder for that medium. Omit `PENCILS=1` for ink. `FRAME` can be `auto`, `center` or `scene`. For a smaller experiment name one or more cases and select comma-separated trials. Add `MEASURE_SVG=1` for export bytes and time. It increases the high-water memory reading for the whole process.

```sh
PENCILS=1 FUR=1 FRAME=auto REVIEW_PROOF="$COLOR_DIR" npm run lab -- colorAuto
FUR=1 FRAME=center REVIEW_PROOF="$INK_DIR" \
  TRIALS=oldUniversal,oldAnimal,Animal npm run lab -- inkPortrait
node lab/compare-fur.mjs "$COLOR_REPORT" "$INK_REPORT"
```

Use output folders containing `comparison.json` for the last command. It refuses duplicate trials, mixed code digests, changed photos, modified images or a changed Universal control. A scene comparison should include both `oldAnimal` and `Animal`. `old` selects the 3.35.0 engine and renderer from Git. `Coat` selects the optional **Fur and hair detail** control as well as Animal. All measurements are registered to the source frame. See the [experiment log](EXPERIMENTS.md#animal-portraits--2026-12-31).
