# Drawing against a repeating wall

[Open Hachurama](https://thiagomiranda3.github.io/hachurama/), choose **Full photo** and select **Vehicle**, **Architecture** or **Objects**. Use **Realistic** or **Fine hatching**. Pin the unmodified drawing, raise **Soften wall patterns** to 50%, then check the foreground in **Compare details**. A wall covered in evenly spaced joints can take more ink than the entire subject. The slider reduces the pressure on that texture. Zero restores the original drawing.

The pass starts off. It also stays inactive with Auto, Universal, other subjects, automatic framing and cropped portraits. **Connected edges** is independent. Under **Vehicle**, the pass may add a **Spokes** layer when narrow lines run across the surface being lightened. Hide it in **Drawing layers** to inspect the result. The layer can contain several segments per physical wire or miss a wire entirely.

## How to read the comparisons

Unless noted, each strip shows the **source**, **directed study**, **Universal**, **selected subject** and **same subject with wall softening at 100%**. Only the second panel uses manual guides. Open a strip at full size to inspect the strokes. The photographs are CC0. The source links and checked file digests for the complete set are in [the original line studies](../lab/edge-studies.mjs) and [the new studies](../lab/pattern-studies.mjs).


### Bicycle in front of brick

![Wheel spokes and brick mortar before and after reducing the pressure on the wall](review/bicycle-detail.webp)

[Photograph by Darius Soodmand](https://commons.wikimedia.org/wiki/File:Bike_against_brick_wall_(Unsplash).jpg). Follow the wires around the front hub and compare the wall inside both wheels. Connected edges is off here. The white gaps between bricks survive lighter strokes.

### Sign on a metal screen

![Staircase sign on a perforated panel with Connected edges on](review/flight-detail.webp)

[Photograph by Tobias van Schneider](https://commons.wikimedia.org/wiki/File:Level_D1_Concrete_Staircase_(Unsplash).jpg). Connected edges is on in both final panels. The dark letters of the sign must remain distinct from the quieter sheet around them.

### Motorbike against shutters

![Motorbike at the base of a shutter with deep shadows behind the wheels](review/shutterbike-detail.webp)

[Photograph by Evgeniy Galoshin](https://commons.wikimedia.org/wiki/File:Motorbike_with_store_shutters_(Unsplash).jpg). The first rule, based on color changes, missed this grayscale photo. The new check measures the variation along the slats. It deliberately leaves most of the foreground alone.

### Choosing the strength

![The same windows with mortar still readable at half strength and pale at full strength](review/brickrow-detail.webp)

[Photograph by Daderot](https://commons.wikimedia.org/wiki/File:Brick_wall_-_Arlington,_MA_-_01.jpg). The last two panels here show **50%** and **100%**. The directed drawing keeps dark mortar near the windows. The detail error at half strength was 0.0952, compared with 0.1182 at full strength. The window bars kept identical pixels at both settings. The same tradeoff is visible on the old saddle in `willow`. Its rectangle had 53.0% ink in the study, 56.7% in Vehicle, 52.9% at half strength and 43.4% at full strength. Start at 50% when the wall meets small dark parts. A more distracting wall may need the entire range.

### A rejected change

![A row of dark shutters that the first attempt incorrectly faded](review/garage-detail.webp)

[Photograph by Daniel von Appen](https://commons.wikimedia.org/wiki/File:Window_shutters_and_garage_(Unsplash).jpg). In this strip alone the fifth panel shows the **rejected** treatment. The shutters are the subject. Their bright surround had counted as an object in front. This case moved to development. The shipped result is the fourth panel.

## Method

1. Reduce the longer side to at most 624 pixels. Remove a blurred copy of the luminance and limit extreme values. Measure normalized autocorrelation in overlapping tiles along both axes. Vote for local maxima after a trough, downweighting low variation and allowing small changes of pitch.
2. Estimate typical brightness, two color differences and edge energy by weighted medians. A majority of tiles must resemble the repeated material. The image must also contain a significant interruption. A screen needs both dense dots and quieter areas. Regular slats need a clear shared direction and a darker break in the rhythm. A plain field of bricks or dots is insufficient. Bright tiles more than 42 luminance steps above the wall, connected to the perimeter by a path of such tiles in four directions, do not count as foreground interruptions. A light object surrounded by darker brick can still qualify. If the contrast is chromatic, a quarter of the interrupting tiles must also give evidence beyond a change in saturation. This can be a change in brightness, a color near neutral or a different hue.
3. Compute a soft strength from local texture and agreement with the material at two scales. Protect patches that change color, including small saturated details. Measure four positions on each cubic. Reduce opacity by at most 80% times the requested strength. Keep the geometry, widths and white accents of the original passes. A dry pen still applies its own response afterwards.
4. For a vehicle, inspect a second view up to 1,000 pixels across. Seek narrow dark centers with lighter flanks. Check 48 orientations, then refine the best with subpixel offsets. Walk in both directions, tolerating a short gap at a crossing. A set of segments needs multiple distinct directions meeting near a dark center, a surrounding dark ring and a more open interior. Extensions are used for voting only. A stroke ends at an observed point. No wheel or line is drawn from a template.

### Why the extra tests matter

Simple fading made the wall quieter but erased wires. In the first attempt at measuring that loss, the sampling direction was reversed. I discarded the counts and added a regression test for forward distance, normal direction and endpoints. The corrected development trials retained 368 and 384 strong samples out of 600 before the separate wire pass. Convergence by itself also reinforced brick joints on some larger photos. Requiring a rim removed that behavior on the development walls. Checks with a synthetic fan and an empty rim guard against drawing wires from either clue alone.

The small sign and the near lattice pose separate risks. On the human figure study, stopping the background strokes above the profile removed a distracting grid across the face. A field of dots with no interruption initially lost weight. A synthetic all-over dot pattern now stays unchanged. The directed exit sign needed ink behind its white arrow. A second white pass removed a line that crossed a lamp. The catalog now refuses malformed guides before rendering, after a flattened set of masonry courses was caught in a draft.


## Results on real photographs

I drew 30 new studies and reused six from the connected edge tests. Each study begins with the same fixed underdrawing. I changed local pressure, measured perspective and drew details such as the lamp brackets, curved rails, shutter slats, wheels and the narrow gaps between the spokes. I checked the whole drawing and its detail against the source before running the automatic comparisons. No scan, personal image or manual path enters the live effect.

Each row uses the same 36 registered frames. The two endpoint settings with Connected edges off and on give 144 comparisons. Seventeen photos have a region marked `field` before rendering where less ink might help. The other 19 check for accidental changes. Six of the 11 development photos used the pass. On 25 validation photos it applied to two of the eleven intended fields. The first six missed validation fields remain in the totals. I used no blind photos. The last two validation controls test the oblique wall correction.

At study size, all 19 controls kept identical subject PNGs, including the pleated fabric, white colonnade, dark shutters and bare brickwork. Nine intended changes also kept identical PNGs. These include the mixed screen around the white bicycle, a balcony and its shadow, the small brick field behind hanging lights and a surveillance camera seen from below. The foreground and background can share a pitch, or too little of the frame can agree. This makes the control most useful with a large, regular wall.

The table reports mean absolute error in ink density against the directed study. Each scene has equal weight. A score of zero would match its reference exactly. The directed choices set an artistic target and do not establish photographic fidelity.

| Region | Connected edges | Universal | Selected subject | Softer wall at 100% |
| --- | --- | ---: | ---: | ---: |
| Full drawing · all 36 | Off | 0.1134 | 0.1104 | 0.0959 |
| Detail · all 36 | Off | 0.1260 | 0.1289 | 0.1201 |
| Wall · 17 | Off | 0.1723 | 0.1601 | 0.0996 |
| Wall · validation only | Off | 0.1493 | 0.1364 | 0.1209 |
| Detail · validation only | Off | 0.1211 | 0.1248 | 0.1231 |
| Full drawing · all 36 | On | 0.1134 | 0.1170 | 0.1011 |
| Detail · all 36 | On | 0.1260 | 0.1362 | 0.1265 |
| Wall · 17 | On | 0.1723 | 0.1679 | 0.1047 |
| Wall · validation only | On | 0.1493 | 0.1457 | 0.1256 |
| Detail · validation only | On | 0.1211 | 0.1317 | 0.1290 |

The wall scores improved with both edge settings. Universal still led on average detail in the validation group. These are different goals. The new option makes a busy backdrop less prominent. It can take too much ink out of a drawing.

In the scene with a person in front of a pale wall, the small registered profile stayed pixel-identical in both runs. The hand rectangle includes the adjacent wall. Its mean absolute change was 0.0030 or 0.0047. A smaller check inside the fingers (12 × 16 at 264, 261) found no changed pixels. I examined this second window after seeing the first result. I selected Architecture for this example. The effect is unavailable in Person.

### Wires and a sign

On the black bicycle, I sampled 29 visible wire segments between hub and rim. I retained 600 points where the center in the photograph was darker than **both** flanks by at least 0.085. The lab measures the nearest matching contrast in the ink within half a pixel of that ridge. Values above 0.125 count as strong. These are correlated samples from one wheel. Multiple short marks can follow a single wire.

| Drawing | Strong | Below 0.04 | Mean contrast |
| --- | ---: | ---: | ---: |
| Directed | 375 | 112 | 0.189 |
| Universal | 471 | 54 | 0.296 |
| Vehicle | 466 | 47 | 0.291 |
| Vehicle with softer wall | 499 | 39 | 0.286 |
| Vehicle with Connected edges | 499 | 41 | 0.338 |
| Both settings | 516 | 35 | 0.308 |

More wire positions passed the threshold. Average contrast still fell, and the new pass drew 54 segments. The registered wall above that bicycle went from 35.8% ink to 13.0% against 13.8% in the study. The rim went from 59.9% to 57.9% against 57.5%. With Connected edges on, edge coverage on the measured paths went from 93.44% to 93.76%. The longest gap still measured nine samples.

On the staircase, the change reached 23 of 5,244 aligned sign pixels with Connected edges off and 25 with it on. The peak change in either comparison was below 0.003 on the 0–1 scale. Ink on the screen above and left of the sign dropped from 29.1% to 9.5% against 10.0% in the study. Stair coverage with Connected edges went from 98.84% to 98.91%.

### Resizing

In one development failure a close oblique wall became its own foreground. The near and distant bricks differed in saturation after resampling. The first rule triggered at ten of 18 input sizes. Requiring some contrast beyond saturation removed all ten triggers without changing any of the 234 other decisions in that probe. This is a correction on a known failure. Two additional unoccupied walls, including one corner, stayed intact in the later seven-size run.

I decoded each of the 36 registered crops at a long side of 452 pixels, its study size, then 788, 925, 1,180, 1,556 and 2,100 pixels. Of these 252 decisions, 55 applied a mask. The staircase sign missed at 452 pixels. The other seven active cases kept their decision. The black bicycle received 41–68 segments depending on sampling. No other input received extra segments. All 28 inactive photos remained inactive. The median analysis time was 95 ms, with 95% at or below 225 ms on this machine during local checks. This probe excludes decoding, rendering and export. It cannot establish that the strokes are equally good at every scale.

I also checked the studio offline on the bicycle at 1,320 CSS pixels wide and the motorbike at 375. Both used a long image side of 1,784 pixels. I exported the SVG, reverted the slider to zero and loaded the saved settings. Each canvas returned to the matching pixel digest. No network requests occurred during editing.

## Reproduce

Use Node 24, run `npm ci` and `npm run check`. The lab uses the registered frame, seed 928371, Normal quality, Realistic style and blue ballpoint. The assisted underdrawing is fixed at `049d6ff`. Inspect the drawings and detail crops in the proof folder before comparing automatic versions.

```sh
export CASES=lens,hatchway,willow,blocks,fins,curtain,bicycle,flight,ivy,landing,arcade,corner,wayout,shutterbike,shingles,roadster,mint,suite,mesh,garage,pendants,courses,awning,lemon,lightwell,bond,rollup,casement,brickrow,pedestrian,perspective,loading,cameraarm,odense,quoin,runbrick
npm run references
PROOF=1 npm run lab -- walls-proof
npm run lab -- walls-zero
PATTERN=100 npm run lab -- walls-full
CONTOURS=1 npm run lab -- walls-edges
CONTOURS=1 PATTERN=100 npm run lab -- walls-both
node lab/pattern-sizes.mjs
```

Use the four specific report folders printed by the lab. Substitute their paths for the variables below. Repeated runs can share a label.

```sh
npm run patterns -- "$zero" "$full"
npm run patterns -- "$edges" "$both"
npm run strip -- "$zero" "$full" bicycle 80,120,500,280
npm run strip -- "$edges" "$both" flight 131,36,303,199
npm run strip -- "$zero" "$full" shutterbike 176,356,319,261
```

Each check writes `patterns.json` inside the candidate folder. The checker requires the same input digest, regions, subject, framing and all settings except wall strength. It checks that the assisted and Universal PNGs are byte-identical, verifies the specialist PNG when the pass abstains and accounts for every layer. The size probe reports the mask decision and added lines, without rendering the final drawing.

For the intermediate setting, narrow the selection to the active scenes and match it to a second zero run.

```sh
export CASES=flight,bicycle,lens,hatchway,willow,shutterbike,brickrow,pedestrian
npm run lab -- gallery-match
PATTERN=50 npm run lab -- gallery-mid
npm run patterns -- "$match" "$mid"
npm run strip -- "$mid" "$full" brickrow 111,46,409,213
```
