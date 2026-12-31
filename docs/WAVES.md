# Following a breaking wave

[Open Hachurama](https://thiagomiranda3.github.io/hachurama/), choose **Landscape → Full photo** and try **Breaking waves** with **Realistic** or **Fine hatching**. Look for long diagonal strokes cutting through pale foam. Use **Compare details** to check the dark ridge below it and reflections near the shore. Switch the option off to restore the original strokes. It has a small effect on most photos and is off by default.

A clear horizon is optional. **Sea and sky** can run independently and already aligns much of the open water. The breaking wave pass can miss monochrome surf, strongly tilted waves and very small bands of foam. It can also lighten wet rock and reflections.

## Read the drawings

The five panels show **photo**, **directed study**, **Universal**, **Landscape** and **Landscape with Breaking waves**, except in the sunset comparison explained below. Open the strips at their full width to inspect individual marks. The manual guides are confined to the second panel. All source photos here are CC0.

### Dark water under a thin crest

![The upper rim and the long dark line underneath remain continuous across a curl of water.](review/lineup-detail.webp)

[Sunset surfing](https://commons.wikimedia.org/wiki/File:Sunset_surfing_(Unsplash).jpg) by Valentino Funghi. In `lineup`, transverse ink dropped from 0.2345 to 0.2135 against 0.1502 in the directed study. The underside, the distant surfer, open water and sun reflection had identical pixels in the registered windows.

### Broken light seen close up

![Shorter strokes break up the slanted hatching between pockets of white foam.](review/froth-detail.webp)

[Waves at beach](https://commons.wikimedia.org/wiki/File:Waves_at_beach.jpg) by Shitansh.dr. In `froth` the transverse value moved from 0.1224 to 0.0804 against 0.0473. The remaining marks are thicker and straighter than the small arcs in the study. Mean ink immediately below the crest went from 41.5% to 41.2% against 27.8% in the study.

### A rejected change near sunset

![The fourth panel cuts diagonals across a dark band. The fifth preserves more hatching there.](review/glow-detail.webp)

[Shallow sea at sunset](https://commons.wikimedia.org/wiki/File:Shallow_sea_at_sunset_(Unsplash).jpg) by Linda Xu. The fourth panel here is an **earlier experiment**, the fifth the **released pass**, both on Landscape. The experiment cut from 0.2232 to 0.1805 against 0.2057 in `glow`. An intermediate version came closer on this image but also changed a large area of a reflection on a different beach. The released pass leaves this drawing alone at study size.

### A reflection that still loses ink

![A blue breaker above black sand. The last rendering slightly weakens part of the lower right reflection.](review/glacier-detail.webp)

[Ice blue waves](https://commons.wikimedia.org/wiki/File:Ice_blue_waves_(Unsplash).jpg) by Ahmed Radwan. The mean ink of the `glacier` reflection went from 48.2% to 45.8% in an earlier experiment. The final result was 47.4% against 48.1% in the directed version. The original Landscape drawing was closer. The marked strip under the crest and the sand window remained unchanged.

## Evidence and limits

A directed study starts with the pinned renderer at `049d6ff`. Draw individual paths for projected water, pockets of shade, glints, silhouettes and rocks. Choose tangents, pressure regions and detail windows on the source photo. Inspect the assisted proof at full frame and in the detail window before comparing automatic versions. The targets share some geometry with the automatic drawing and represent an editorial choice.

For each registered breaker, sum the chord length times stroke width times opacity, in image units, of non-white marks centered inside the rectangle that extend more than 1.2% of the longer side **across** the observed front. The transverse component must also exceed 58% of the chord length. Divide by the window area. This is ink per unit area before compositing. It can exceed one. Use absolute error to the directed drawing, averaged over photos with a breaker window. Too little can be as wrong as too much.

| Comparison | Photos | Changed | Breaker windows | Universal error | Landscape error | With the option |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Development water and dunes | 16 | 10 | 15 | 0.06079 | 0.02339 | 0.01792 |
| Two earlier validation rounds, revisited | 23 | 5 | 19 | 0.08301 | 0.03515 | 0.03506 |
| New after the last change | 10 | 3 | 8 | 0.08091 | 0.02148 | 0.02142 |
| Repeated subset with Fine hatching at High, Sea and sky, Connected edges and 45° crossing | 10 | 8 | 9 | 0.06052 | 0.10134 | 0.08726 |

The first three rows use Realistic, Normal, full frame and seed 928371. The new ten are nine scene groups. Two photographs by Austin Neill (`turnback` and `tuck`) share light and composition and count separately in this photo mean. A different scene by the same photographer was already in development. Only `turnback` moved clearly closer in that last group. `surge` and `tuck` already had too little crossing ink and lost a little more. The other seven drawings stayed identical. This is weak evidence for a general improvement. **Universal** had the lowest error on the repeated Fine hatching group.

- Across the first three rows the mean absolute pixel difference to the study in the 42 breaker rectangles fell from 0.08957 to 0.08926. Whole-image MS-SSIM to the source on these photos fell slightly from 0.62732 to 0.62710. These numbers do not measure attractiveness.
- All 27 sand windows, 26 of 28 subject windows and 25 of 31 reflection windows were pixel-identical. The largest change in a lip window was on `sandbar`. Mean ink there fell from 33.3% to 31.6%, still above the study's 28.4%. The crest was still legible and a little lighter.
- Eleven more dry controls (cars, a facade, dunes, mountains and ice) retained their original output. Early prototypes had altered metal trim and even distant mountains behind dunes. Eleven older coast and control studies were also compared with Sea and sky on. Five changed, including 124 marks in `surf`, but the three registered `surf` windows remained identical. The full comparison covers 71 different photos and 87 pairs including repeated settings.
- The strength field was also checked at 320, 510, the registered long side, 900, 1365 and 2048 pixels. The short side is rounded from the camera aspect ratio and can differ by a pixel from the lab crop. `mist`, `oblique` and `ebb` crossed a detection threshold with resizing. Detection can still finish with zero changed strokes. In a full draw `mist` changed only at its registered 612 px, while `oblique` changed at 320 and 622 px. Keep checking the same frame at different scales.

## Why the pass is selective

[The TypeScript code](../src/engine/breakers.ts) works on a small analysis image. It looks for cool, repeated ridges, a field of pale local peaks, nearby shadow and a consistent direction. Narrow blue bands and fields of upright edges are weak evidence for surf. A strong horizon, when present, protects the far shore. The code estimates both transverse and parallel ink already on paper. Where there are too many diagonals, it shortens and bends a subset of the texture, shadow and finish curves around their original midpoints. The widths, layer order, number of marks, outlines and paper recovery passes stay fixed. It checks both curves against a map of obstructions.

## Repeat the experiment

Use a checkout with the baseline commit in its history. First fetch the desired CC0 files and inspect the proof images in the printed report folder. The lab checks the SHA-256 of each source.

```sh
export CASES=impact,surge,turnback,tuck,swimmer,longboard,baylight,borderline,stroll,cutbank
npm run references
PROOF=1 npm run lab -- surf-proof
```

After reviewing the drawings, run the pair with otherwise identical settings.

```sh
npm run lab -- surf-base
BREAKERS=1 npm run lab -- surf-pass
npm run breakers -- reports/*-surf-base-* reports/*-surf-pass-*
npm run strip -- reports/*-surf-base-* reports/*-surf-pass-* turnback 221,131,307,189
```

Use the exact folders when repeating a label. The comparator verifies the settings, crops, layers, count, horizon, unchanged PNGs and both controls. It writes `breakers.json` to the second folder. For the size check use `RENDER=1 node lab/wave-sizes.mjs mist oblique ebb sandbar glacier lineup froth` after fetching those IDs.

| Run | CASES | Additional settings on both sides |
| --- | --- | --- |
| Development | `lineup,amber,dunes,froth,barrel,branches,plume,wash,inlet,mist,pillar,shimmer,ebb,jetty,boulders,mirror` | Default |
| Earlier validation | `seam,glow,cove,overlook,lather,drone,slatefoam,lowlight,slope,sandbar,oblique,splash,shoal,offshore,hook,lagoon,schooner,glacier,through,flecks,blizzard,plain,arches` | Default |
| Road controls | `indigo,cobalt,commute,cabrio,balcony,minibus` | `COMPARE_AS=landscape` |
| Dry controls | `mesquite,mesa,summit,tundra,idaho` | Default |
| Earlier coast studies | `paddle,footprints,headlands,meadow,mustang,squall,waikiki,tropic,pier,surf,brook` | `COAST=1` |
| Repeated coast option | `lineup,amber,dunes,froth,barrel,branches` | `COAST=1` |
| Repeated fine subset | `lineup,froth,barrel,branches,dunes,surf,glow,sandbar,offshore,glacier` | `COAST=1 QUALITY=high STYLE="fine hatching" CONTOURS=1 CROSSING=45` |
