# Choosing a drawing method

[Open the studio](https://thiagomiranda3.github.io/hachurama/) · [Development backlog](NEXT.md)

Start with **Universal** and pin the drawing. Keep the same framing while you switch subjects. Use **Compare details** on the eyes, the thinnest opening or the edge where the subject meets its background. A page with less ink can look convincing at a distance and still omit a critical feature.

## Independent review · engine 3.29

Nine CC0 photographs were held out from development. I drew individual studies with registered curves, local pressure and light corrections, inspected each full drawing and detail, then compared five automatic treatments at Normal quality. No engine settings were fitted to these pictures. This is a small internal review. It cannot predict success rates on other photos.

Auto chose Universal six times, Architecture for the building and Landscape for both the wave and the blue car. Blue paint was enough to mislead it. Select subjects manually if a specific treatment matters. Auto framing and Auto subject are separate choices.

| Photo and source | What worked | Where to be careful |
| --- | --- | --- |
| [Hat in sun, Kahar Saidyhalam](https://commons.wikimedia.org/wiki/File:Man_with_wrinkles_and_cap_%28Unsplash%29.jpg) | Person with Preserve expression held the uneven lids and closed mouth close to Universal. | One eye reflection was too large in all automatic drawings. |
| [Window smile, Brooke Cagle](https://commons.wikimedia.org/wiki/File:Smiling_woman_by_a_window_%28Unsplash_NoRsyXmHGpI%29.jpg) | Universal kept the direction of the glance. Person with protection made little difference to the smile. | Individual teeth merged. Inspect the lower lip before adding surface detail. |
| [White dog, Reshmamohamed](https://commons.wikimedia.org/wiki/File:Pet_dog_white.jpg) | Animal alone retained both eyes and the muzzle. | At maximum Quiet background the combined tools erased part of an ear, the far eye and the nose. Start at zero. |
| [Facade, FlowerFlister Rico](https://commons.wikimedia.org/wiki/File:Black_and_blue_facade_%28Unsplash%29.jpg) | Architecture clarified the joints. Connected edges helped the long divisions. | Universal retained more grain in the shadow and came closer to the assisted detail. |
| [Blue wheel, Evan Kirby](https://commons.wikimedia.org/wiki/File:Vintage_Volkswagen_Beetle_%28Unsplash%29.jpg) | Vehicle held the rubber dark and the hub distinct. | Extra outlines darkened the grooves. Use Universal for a softer transition. |
| [Wave, Austin Schmid](https://commons.wikimedia.org/wiki/File:Blue_ocean_wave_%28Unsplash%29.jpg) | Landscape reduced distracting hatching in the foreground. Sea and sky correctly left the sloping crest alone. | Universal retained more of the dark base. The steep face lost some direction throughout. |
| [Film camera, FlanellKamerasFilm](https://commons.wikimedia.org/wiki/File:Canon_FTb_analog_camera_with_original_50mm_lens.jpg) | Objects separated the rings. Universal gave similar lettering. | Connected edges recovered a few contours but could not make tiny markings readable. |
| [Lemon, GiftedGirI](https://commons.wikimedia.org/wiki/File:Ripe_lemon%2C_sliced_in_half%2C_on_a_marble_table.jpg) | Food lifted fine edges slightly. | The marble drew too much attention. A different crossing angle could not recover translucent pulp. |
| [Dahlia, Annie Spratt](https://commons.wikimedia.org/wiki/File:Dahlia_%28Unsplash%29.jpg) | Botanical softened the heavy background. Adaptive surfaces with Shape strokes by texture helped separate fine edges. | The palest petals still lost their curvature. Universal kept the stronger silhouette. |

## Inspect the differences

Each strip shows the photo, the assisted study, Universal and the subject with its extra tools, from left to right. These are cropped illustrations of the CC0 sources above. The example files are stored only in the documentation.

**White dog · Animal with detail, quiet background at 100% and pale edges**

![Only the last drawing loses the far eye and nose](review/alert-strip.webp)

**Update in 3.31** · On the same white dog, the automatic boundary check leaves the drawing intact. The wall remains visible. The image above documents the original result. See the [new animal comparisons and limits](OUTLINES.md).

**Wave · Landscape with Sea and sky**

![Crest slopes down at right. The water keeps its natural slope.](review/longwave-strip.webp)

**Lemon · Food with a 45 degree crossing angle**

![The directed study shades each wedge. Both automatic drawings leave large blank areas.](review/pith-strip.webp)

## How to read the numbers

- With expression protection active, the largest displacement of an ink center from Universal across six eye and lip windows was 0.072 study pixels. The same maximum with the separate surfaces trial was 0.225. Neither test measures emotion or the shape of a reflection.
- On the dog, mean absolute ink error against the study fell from 0.233 to 0.059 when the background faded. Photo edge recall fell by 0.841. After inspection, windows over the far eye and nose retained only 2.3% and 0.1% of Universal ink. Reject this result despite the low error.
- Landscape improved fine edge F1 on the wave by 0.060, while detail MS-SSIM against the study fell by 0.027. Architecture improved photo MS-SSIM by 0.014, yet its detail score fell by 0.081. Both are useful alternatives. Neither measure by itself justifies a new default.

## Reproduce the review

Use a full clone at the 3.30 release commit. The renderer is locked to [3.29](https://github.com/thiagomiranda3/hachurama/commit/57d2a05c0da50b25febedb298aae814ba93e2fdd). The ordinary lab and blind runs exclude this set. The following commands require Node 24, curl and the historical study engine in Git.

```sh
npm ci
node lab/fetch.mjs --review
REVIEW=1 PROOF=1 npm run lab -- reviewproof
```

Inspect the nine proofs against their sources and measured details first. Pass the printed folder to the next command. Replace each example path with the exact path from that run.

```sh
REVIEW=1 REVIEW_PROOF=reports/your-proof-folder npm run lab -- review
npm run review -- reports/your-review-folder
```

The runner verifies the engine fingerprint and exact proof PNGs. Each trial uses the full registered crop, blue ballpoint, Realistic, seed 928371. Read the seven columns in `index.html` as photo, assisted, Universal, named profile, Auto, profile with [fixed tools](../lab/review.mjs) and profile with surface shaping. The terminal prints deltas from Universal for photo MS-SSIM, fine edge F1, edge recall and assisted detail MS-SSIM, followed by absolute mean ink. Compare relative changes within this run. Keep the controls separate from tuning.
