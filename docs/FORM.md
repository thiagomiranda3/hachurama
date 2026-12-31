# Light and curved form

Open the [studio](https://thiagomiranda3.github.io/hachurama/), choose **Ballpoint**, **Full photo** and **Realistic** or **Fine hatching**. Pin the first drawing. Use **Form shading** for one of these two subjects.

- **Hands in shadow** works best with a close crop. Inspect creases, spaces between fingers and the highlights on nails. The control can also reduce pressure on warm clothing and other surfaces with similar light.
- **Pale vessels** needs a large, upright, nearly neutral object with two visible sides. Inspect the wall below the lip, the handle gap and the contact under the foot. A busy scene or uncertain geometry can leave the drawing unchanged.

Use **Off** to restore the original drawing. The setting travels in a look, a recipe or a series. Measurements start again on each photo. The expression guard takes precedence in Person mode. The [experiment log](EXPERIMENTS.md#light-and-curved-form--2026-12-31) includes unsuccessful estimates and transfer limits.

![Original, directed drawing, Universal and form shading with the same mark budget](review/form-shading.webp)

All four photos are credited in the table below. The last row was independent of the initial tuning.

## Drawing decisions

Measure linear RGB, luminance and normalized colors on a grid up to 352 pixels along its longest side. Keep the full path coordinates for the drawing.

- **P21** compares absolute exposure with the stretched values that drive the original hatching. Reduce excess midtone texture on broad warm surfaces. Recheck bright folds against local exposure. Keep strong changes across a finger and the narrow cast shadow below it. On monochrome images with a large black field, use a different pressure curve on flat dark areas and the reflected lights immediately above black. Retain negative space around nails and avoid changing guarded regions. No mark moves. Test the texture component and the shadow component separately.
- **P22** follows two pale flanks independently with dynamic programming. Allow the paths to stop. Require a broad supported transition at the lip. Look for a second, shorter valley between lighter surfaces below. Project the existing drawing onto a small coverage map. Exchange a limited number of redundant texture and shadow marks for bent passes across weakly shaded regions. Reserve white glints. Require a sustained rise in brightness on both halves of the same lip before moving any stroke. Follow the strongest interior division from row to row as a second check. A sustained vertical change of color or light can indicate a separate silhouette between the sides. Withhold the treatment in that case. A separate allowance for short edge fragments depends on tangent agreement with the photograph. An estimated side never becomes a continuous outline. Keep the layer and total count fixed.

Three geometry experiments and the equal-lightness tracer remain in the lab. [Kunsberg and Zucker](https://epubs.siam.org/doi/10.1137/13092647X) discuss the ambiguity of local shape under unknown light. [Grosse and colleagues](https://www.cs.toronto.edu/~rgrosse/iccv09-intrinsic.pdf) compare intrinsic layers and gradient separation. The implementations here are bounded drawing cues.

- **R007** constructs a unit normal from brightness derivatives at two scales. A limited frontal-light correction uses the local slope and concavity on round patches. Test projected axis and normal error separately. Shifting the lamp can reverse a shading gradient. Preserve the current mark when local contrast or agreement is weak.
- **R008** works in the tangent metric of that local height estimate. Trace one principal line only where curvature magnitudes separate and the two scales agree. Measure the axis modulo 180 degrees. A plane or locally round dome has no preferred principal line.
- **R032** follows an equal-lightness curve in both directions with midpoint integration and a correction across the gradient. Fit a cubic to the transported tangents. Stop where the derivative disappears. Blend rotations down near a right angle to keep adjacent passes from choosing opposite turns.
- **R009** assigns chromatic changes to reflectance in log light. Integrate candidate differences with a screened Poisson solve, using natural boundaries and coarse residual corrections. The two parts reconstruct the measured brightness. A fourfold illumination step through colored stripes tests which side of an edge to trust. The drawing variant starts from R032 on estimated shading and reduces pressure at likely neutral shadow edges. A grey stripe and a shadow can still look alike.

## Evidence and reproduction

All photographs below carry CC0. Original filenames, digests, crops, groups and manually placed guides are registered in [the catalogue](../lab/cases.mjs). The [new plates](../lab/shape-studies.mjs) and [additional windows](../lab/shape-windows.mjs) complement the existing directed studies. The first eight reserves (from `kettle` through `bottles`) were inspected after the initial trial. The failure on `bottles` motivated the bilateral test. Keep that group as regression cases now. The four following photographs test that change. Keep both bright cups by Petr Kratochvil in this group. `twopots` revealed a second failure on aligned rims and became a regression case for the inner boundary. The last two photographs test the final guard. No blind case is used.

| Plate | Credit and original | Inspection |
| --- | --- | --- |
| `steamcup` | [Jon-Isac Lindberg](https://commons.wikimedia.org/wiki/File:White_cup_of_black_coffee.jpg) | Coffee, cup flank and open handle |
| `rice` | [Gary Todd](https://commons.wikimedia.org/wiki/File:Tang_White_Porcelain_Cup_%2817106257161%29.jpg) | Warm glaze, lifted foot and small rim |
| `saucer` | [Douglas Perkins](https://commons.wikimedia.org/wiki/File:Coffee_and_white_saucer.jpg) | Thin spoon reflection, low contrast wall and shadow at the foot |
| `knuckles` | [Daderot](https://commons.wikimedia.org/wiki/File:Wrinkled_hand_-_DSC01563.jpg) | Age lines and folds in a dark hand |
| `candle` | [Daiga Ellaby](https://commons.wikimedia.org/wiki/File:Hands_%28Unsplash%29.jpg) | Bright nail and ring near the dark center |
| `embrace` | [Pablo Heimplatz](https://commons.wikimedia.org/wiki/File:Close_up_hands_%28Unsplash%29.jpg) | Joint hands with a watch and a deep contact shadow |
| `burnish` | [mari lezhava](https://commons.wikimedia.org/wiki/File:Sunlit_Smiles_%28Unsplash%29.jpg) | Angled cheek under a patch of sunlight |
| `timber` | [Nik MacMillan](https://commons.wikimedia.org/wiki/File:Bearded_man_in_the_wilderness_%28Unsplash%29.jpg) | Eyes in shadow above a dark beard |
| `hand` | [FrognerSvart](https://commons.wikimedia.org/wiki/File:Human_hand.jpg) | Nail and slit between fingers, regression |
| `clasp` | [Jclk8888](https://commons.wikimedia.org/wiki/File:Hands-699486.jpg) | Far fingers against black, regression |
| `safety` | [Petey21](https://commons.wikimedia.org/wiki/File:Yellow-work-glove.jpg) | Gloved hand, gap and seams |
| `claret` | [KaanaveniSaikiran](https://commons.wikimedia.org/wiki/File:A_person_stands_near_a_red_and_white_striped_wall_with_a_large_tree_and_building_under_a_cloudy_sky.jpg) | Chromatic stripes in shade and direct light |
| `squall` | [Karthika Manikandan](https://commons.wikimedia.org/wiki/File:Beach_with_a_cloudy_blue_sky.jpg) | Smooth sky, cloud edges and sea |
| `kettle` | [bady qb](https://commons.wikimedia.org/wiki/File:Pitcher_of_tea_%28Unsplash%29.jpg) | Small handle and transparent vessel, reserve |
| `lip` | [Gary Todd](https://commons.wikimedia.org/wiki/File:Yuan_White_Glaze_Porcelain_Vase.jpg) | Pale curved flank with a pattern, reserve |
| `fingers` | [Giulia Bertelli](https://commons.wikimedia.org/wiki/File:Crossed_hands_%28Unsplash%29.jpg) | Nail, crossing fingers and shadow, reserve |
| `twilight` | [Vero Photoart](https://commons.wikimedia.org/wiki/File:Human_Touch_%28Unsplash%29.jpg) | Rim light with a dark gap, reserve |
| `palmup` | [Alex wong](https://commons.wikimedia.org/wiki/File:Outstretched_Arm_%28Unsplash%29.jpg) | Forearm against a plain background, reserve |
| `alabaster` | [Museo Egizio, Turin](https://commons.wikimedia.org/wiki/File:Vase%2C_alabaster_-_Museo_Egizio_Turin_S_121_p01.jpg) | Pale vein and a chipped rim, reserve |
| `creamware` | [Rijksmuseum, photographer unknown](https://commons.wikimedia.org/wiki/File:Creamware_melkkannetje%2C_Petrus_Regout_%26_Co_%281%29.jpg) | Pitcher, handle and layers of decoration, reserve |
| `bottles` | [Daria-Yakovleva](https://commons.wikimedia.org/wiki/File:Milk_2.jpg) | Multiple necks and a dark gap, reserve |
| `infusion` | [Petr Kratochvil](https://commons.wikimedia.org/wiki/File:Cup_of_tea_isolated_on_white_background_-_Petr_Kratochvil.jpg) | Tea, a nearly white plate and an open handle |
| `twopots` | [The Metropolitan Museum of Art](https://commons.wikimedia.org/wiki/File:Cream_Pitcher_MET_141329.jpg) | Two spouts, two handles, separate feet |
| `willowcup` | [Sylwia Bartyzel](https://commons.wikimedia.org/wiki/File:Tea_cup_%28Unsplash%29.jpg) | Enamel, a forest print and nails on the handle |
| `robusta` | [Petr Kratochvil](https://commons.wikimedia.org/wiki/File:Cup_of_coffee_with_beans.jpg) | Dark coffee, pale foot and interrupted shadow over beans |
| `yuanpair` | [14GTR](https://commons.wikimedia.org/wiki/File:Two_export_Yuan_porcelain_vases%2C_British_Museum.jpg) | Vases touching at the belly, separate feet |
| `flute` | [The Metropolitan Museum of Art](https://commons.wikimedia.org/wiki/File:Cream_Pitcher_MET_ADA4306.jpg) | Scalloped lip, high handle and cast shadow |

Use a checkout containing `0cecad7` and the versions in the lockfile. Set one comma-separated group at a time. Use a new label for each run.

```sh
export CASES=steamcup,rice,saucer
npm run references
node lab/matched-proof.mjs cupStudy
```

Inspect the photo and the 2,400 px directed page, first in full and then at the registered cuts. Each added guide replaces a weak mark on the frozen base. The study shares algorithmic structure with Universal. Treat paired errors as distances to one artistic interpretation. Compare only after review. Set `REVIEW_PROOF` to the folder printed above.

```sh
export REVIEW_PROOF=$(find reports -maxdepth 1 -name '*-cupStudy-*' -type d)
STUDIO=1 MEASURE_SVG=1 node lab/shape-trials.mjs cupTrial
node lab/summarize-proof.mjs reports/*-cupTrial-* > reports/cup-summary.json
unset REVIEW_PROOF CASES
node --test tests/form.test.mjs
```

Repeat with `knuckles,candle,embrace`, `burnish,timber`, `hand,clasp` and `safety,claret,squall`. Freeze all parameters before `kettle,lip`, `fingers,twilight,palmup` and `alabaster,creamware,bottles`. Review `infusion,robusta` and `twopots,willowcup` separately after the bilateral check. End with `yuanpair,flute` after the inner division test. Pass all matching trial folders to the summarizer to pool results. The script checks photo and proof digests, the shared source fingerprint, file hashes, windows and mark counts. Studio mode compares the real drawing arrays with the isolated P21 and P22 experiments. Keep the same seed, quality, crop and mark count for every method.
