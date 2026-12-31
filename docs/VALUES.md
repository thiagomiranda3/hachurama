# When a closed lip looks like teeth

[Open Hachurama](https://thiagomiranda3.github.io/hachurama/) and choose **Person → Light color shading** with **Realistic** or **Fine hatching**. Turn off **Preserve expression** first. In **Drawing layers**, toggle **Midtones** and use **Compare details** to inspect the lip, teeth and reflected light. Hiding the layer restores the earlier ink.

This option is off by default. It adds hatching inside a small, well-defined band of pink that can become white after exposure correction. It does not locate a mouth or draw a new outline. If another area shares the same color or the shape is uncertain, it can leave the drawing unchanged. It cannot recover shaded color in a grayscale photo.

Read each strip from left to right as **photo**, **directed study**, **Universal**, **Person** and **Person with Light color shading**. All views show the same crop. Only the study has hand-placed guides.

### Closed lips in a concentrated expression

![The lower lip looks white in the third and fourth views. Short curved strokes restore its value in the fifth.](review/tension-detail.webp)

[Face portrait](https://commons.wikimedia.org/wiki/File:Face_portrait_(Unsplash).jpg) by William Stitt, CC0. The lower lip in `tension` went from 6.3% ink to 38.1% against 40.9% in the study. The two original lid shapes, nose and cheek stayed intact. A small highlight on the right still has 6.6% ink. An earlier attempt left it at 24.7%.

### A real gap between the lips

![A sliver of teeth between the darker upper lip and a pink lower lip remains visible across the drawings.](review/copper-detail.webp)

[She's Self-conscious](https://commons.wikimedia.org/wiki/File:She%27s_Self-conscious_(Unsplash).jpg) by Brooke Cagle, CC0. In `copper` the lower lip went from 18.9% to 45.2% against 52.0% in the study. The small tooth sample stayed at 14.4%. The lower lip still has stronger vertical marks than the photo.

### A narrow strip of reflected light

![The center of the lower lip regains volume, while both ends of the shading stop short of the corners.](review/steam-detail.webp)

[Portrait of Adolescence](https://commons.wikimedia.org/wiki/File:Portrait_of_Adolescence_(Unsplash).jpg) by Anton Darius, CC0. In `steam` the lower lip went from 13.9% to 37.4% against 41.6% in the study. The seam stayed at 87.7%. At this size the shading stops too abruptly on the sides. Keep the original if the new texture distracts from the expression.

## How often does it help?

For each registered ellipse, estimate the amount of ink on white paper as `1 − (0.34 R + 0.57 G + 0.09 B) / 255`. Take the absolute difference between its mean and the mean for the directed drawing. Average over photos with a lower-lip sample. Smaller errors indicate closer average darkness. The number cannot measure emotion.

| Run | Photos | Photos changed | Lip samples | Universal error | Person error | New error |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Realistic, Normal | 43 | 12 | 27 | 0.1371 | 0.1370 | 0.1056 |
| Same group without the motivating example | 42 | 11 | 26 | 0.1291 | 0.1290 | 0.1086 |
| Last four photos, first seen after the final changes | 4 | 2 | 4 | 0.1334 | 0.1334 | 0.1430 |
| Realistic, High, repeated subset | 10 | 7 | 10 | 0.1687 | 0.1686 | 0.0772 |
| Fine hatching, Normal, repeated subset | 10 | 7 | 10 | 0.1521 | 0.1841 | 0.0869 |

- **Normal.** Eight lower lips moved closer, four moved farther away and fifteen were unchanged. The 31 unchanged drawings matched the original subject PNG byte for byte. Across the 43 photos all pixels in 133 measured control windows stayed identical, including 61 eye or lid windows and 11 tooth windows. Some windows overlap. Whole-image mean absolute error changed only from 0.08170 to 0.08165.
- **When to leave it off.** `jemison`, `fisher`, `watkins` and `trellis` gained too much ink relative to the study. The last group includes a small improvement on `rail`, an overshoot on `trellis` and no change on `haze` and `concert`. Mean error got worse in this group. Strong backlight and a lipstick color close to the cheeks can still leave a bright patch. Neither the sample nor the improvements on earlier photos justify enabling this for every drawing.
- **Expression controls.** The 18 repeat checks with Preserve expression produced identical drawings with the option on and off. A pale animal, glass, a windshield and three hands were among the separate controls. No details from the personal archive or independent nine-photo review enter this comparison.
- **Design.** The 43 Normal photos include 23 new directed studies, earlier controls and the historical failure `tension`. The early comparison groups were inspected between versions. The final four were drawn, inspected and evaluated after the pressure and highlight rules were fixed. They are a small check on generalization. The High and Fine hatching comparisons reuse ten photographs. The Universal column uses Realistic at the run's quality.

## Reproduce the comparisons

Run in a full clone with Node 24 and `npm ci`. The full Normal list is below. For a smaller check use only `tension,copper,steam`. Only public-domain images are requested. Keep the reports local.

```sh
export CASES=pout,copper,fence,stillness,tension,jemison,fisher,astronaut,hand,knuckles,blush,auburn,slant,spill,closed,steam,scarlet,cheer,exhale,sidelight,brim,shade,silver,lapel,wind,watkins,bouquet,denim,jade,table,window,clasp,flare,fronds,mural,berry,reading,glasswall,shutters,haze,trellis,rail,concert
npm run references
PROOF=1 npm run lab -- proof17
```

Inspect the aligned details and full drawings in `reports/*-proof17-*/`. Then use the same crop, seed and options for both runs.

```sh
LIGHT_TONES=0 npm run lab -- base17
LIGHT_TONES=1 npm run lab -- color17
npm run values -- reports/*-base17-* reports/*-color17-*
npm run strip -- reports/*-base17-* reports/*-color17-* tension 171,227,218,163
npm run strip -- reports/*-base17-* reports/*-color17-* copper 145,247,161,138
npm run strip -- reports/*-base17-* reports/*-color17-* steam 136,322,240,180
```

Use fresh labels for repeated runs. The measurements in `values.json` follow the order study, Universal, subject, subject with shading. The three strips use the full paper transform of each drawing. The checker rejects changed photo digests, misaligned frames, altered controls, changed layer boundaries and changed pixels in the protected windows.

For the two repeat comparisons, set `CASES=tension,steam,closed,stillness,watkins,cheer,jemison,copper,auburn,pout` and use `QUALITY=high` or `STYLE="fine hatching"` in both runs. For protection checks use `EXPRESSION=1` on both sides with `CASES=covered,rest,spectacles,beard,crew,stage,reunion,gesture,jemison,fisher,astronaut,tension,pout,copper,fence,stillness,jade,table`. See [technical notes](EXPERIMENTS.md#light-color-shading--2026-12-31) for the rejected approaches.
