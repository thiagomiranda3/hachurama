# When a muzzle reaches past the frame center

[Try the studio](https://thiagomiranda3.github.io/hachurama/) with **Animal → Full photo → Quiet background**. Start near 55% and inspect the far eye and ear tips before turning up the fade. If a busy floor remains, try **Set focus and reach**, then **Keep** and **Fade**. Version 3.31 leaves the entire drawing intact when the default estimate is uncertain. User guidance takes priority.

Each strip runs from **photograph** to **directed study**, **Universal**, **3.30 at 100%** and **3.31 at 100%**. Both Animal drawings use Fur and hair detail and Pale fur edges. The directed drawings use individually placed light, pressure and direction guides. Those guides and the measurement windows stay in the lab.

### A pale dog in profile

![The fourth column loses the end of the muzzle and the top of the ear. The fifth keeps both.](review/loft-comparison.webp)

[Dog facing right](https://commons.wikimedia.org/wiki/File:Dog_facing_right.jpg) by www.Pixel.la Free Stock Photos, CC0. In `loft` the nose retained 0% of its original Animal ink in 3.30 and 99.9% in 3.31. The ear went from 11.6% to 100%. Residual background ink fell from 10.1% to 4.1%.

### A tabby in front of railings

![The dark structures beside the tabby recede. A small trace remains near the ears.](review/ash-comparison.webp)

[Portrait of a cat](https://commons.wikimedia.org/wiki/File:Portrait_of_a_cat1.jpg) by Pavel Kovalev, CC0. In `ash` interior ink went from 96.1% to 99.7%. Background ink went from 18.2% to 0.3%. Check the ear gap as well as the eyes.

### A difficult floor

![The fourth column loses both ears and much of an eye. The fifth retains the texture of the floor and the complete head.](review/slate-comparison.webp)

[Kaleb's Gesicht](https://commons.wikimedia.org/wiki/File:Kaleb%27s_Gesicht.jpg) by DohleSchnackfass, CC0. The earlier cut erased both ears and left 3.9% of the near eye in `slate`. The new version keeps the full Animal drawing. In this case the user needs to guide the cut.

## How much of the improvement comes from leaving photos alone?

Thirty new directed portraits contribute 198 small elliptical windows on eyes, ears, muzzles and other visible details. Twelve earlier controls contribute whole-image and silhouette checks. We inspected the directed drawings and aligned crops before comparing automatic drawings. Of the 42 photos, 19 were for development and 23 for validation. The first 18 validation photos were inspected in successive rounds. Only the last five (`scout`, `tufts`, `ash`, `slate`, `noir`) were new to the locked candidate. The separate [nine-photo review](REVIEW.md) remains historical.

| Version and fade | Photos changed | Windows below half ink | Below 90% | Mean absolute error against directed drawing |
| --- | ---: | ---: | ---: | ---: |
| 3.30 at 100% | 41/42 | 28/198 | 35/198 | 0.0637 |
| 3.31 at 100% | 24/42 | 1/198 | 2/198 | 0.1065 |
| 3.31 at 55% | 24/42 | 0/198 | 1/198 | 0.1336 |

The mean error **increased** across all 42 photos. Directed studies often have white backgrounds, so preserving the entire scene carries a real cost. Universal scored 0.1709 and full Animal 0.1572. All 18 declined drawings at either new setting matched their unmodified Animal PNG byte for byte.

On the **same 24 photos that both versions changed**, the comparison is different.

| Version and fade | Windows below half ink | Mean inside | Mean outside | Mean absolute error |
| --- | ---: | ---: | ---: | ---: |
| 3.30 at 100% | 9/105 | 95.15% | 3.06% | 0.0623 |
| 3.31 at 100% | 1/105 | 100.65% | 1.83% | 0.0550 |
| 3.31 at 55% | 0/105 | 100.43% | 53.16% | 0.1024 |

At maximum fade, severe losses fell from 13 to 0 of 101 development windows and from 15 to 1 of 97 validation windows. The last five photos account for six earlier losses and the one remaining loss in 37 windows. Four of these photos changed. Their five-photo mean error fell from 0.0844 to 0.0606. The sample is small and the windows within one photograph are correlated.

We measure ink as `1 − (0.34 R + 0.57 G + 0.09 B) / 255` against white. Divide the sum in each region by the corresponding sum in Animal with fade off. Interior and exterior means give each photo equal weight and exclude the transition band of the directed silhouette (interior ≥ 0.975, exterior ≤ 0.025). New fringe marks can exceed 100%. The pale paw in `tufts` has so little original ink that the ratio exceeds 14×. Count losses in windows, avoid averaging their ratios and check the shapes visually.

## Limits and cost

- The tiny far eye in `noir` still retains just 40.3% at maximum fade, up from 2.1%. At 55% it retains 67.7%. The ear tip in `spots` keeps 84.7% at full fade. Background ink in `scout` increased from 4.1% to 8.7%.
- Across seven size and orientation checks per photo, the cut was used in 173 of 294 trials. These trials reuse the same 42 photographs. The folded ear in `boxer` failed at a 2,048 px long edge in both directions. See [P27](NEXT.md).
- The default check compares two reading directions, examines color and fine texture and tests agreement around the focus. In offline desktop Chrome with a 2,048 px long edge, the median time for separation across eight development images rose from 328 ms to 773 ms (rounded, one warm-up and three timed runs per photo and version). The slowest new per-photo median was 1,139 ms. These are local timings for separation only. The directed controls still use the earlier path.

## Reproduce a small panel

Use a full Git clone, Node 24 and `npm ci`. The selected downloads are checked against the registered SHA-256 digests. Run from a clean shell. Use unique run labels and inspect the proofs before running the comparison.

```sh
export CASES=loft,paws,terrier,ash,slate,noir
npm run references
PROOF=1 npm run lab -- proof23
```

Open the `*-proof.png` files in `reports/*-proof23-*/`. Compare each face, the boundary against paper and the aligned detail. Then run the same settings for all four drawings. The historical engine lives in a temporary copy under ignored reports. The current lab supplies identical controls and the frozen directed renderer in both versions.

```sh
export COAT=1 FRINGE=1
QUIET=0 npm run lab -- full23
QUIET=100 npm run lab -- new23
QUIET=55 npm run lab -- half23
old=$(mktemp -d reports/old23.XXXXXX)
git archive 93542f4 src/engine | tar -xf - -C "$old"
cp -R lab "$old/"
ln -s ../../.local "$old/.local"
(cd "$old" && QUIET=100 node lab/run.mjs old23)
PLATES=loft,ash,slate npm run muzzle -- reports/*-full23-* "$old"/reports/*-old23-* reports/*-new23-* reports/*-half23-*
```

Each trial folder receives `muzzle.json`. The comparator checks alignment, settings, Universal and directed PNG identity. The second trial at the same fade receives the optional comparison strips. The historical 3.31 measurements use Normal quality, Realistic, Full photo and seed 928371. To repeat the complete panel, replace `CASES` before downloading with the following selection.

```sh
export CASES=bristle,paws,loft,sentinel,terrier,wool,gate,market,golden,lead,ribbon,rocks,woodland,dusk,pearl,terrace,tilt,charcoal,snow,stoop,mumbai,street,sprig,counter,rally,bystander,railings,grit,planks,boxer,lamps,spots,socks,puppy,badge,dust,beagle,scout,tufts,ash,slate,noir
```

For a faster check of the mask only, use `CASES=loft,terrier npm run mattes -- direct` or `VALIDATION=1 CASES=slate,noir FLIP=1 LONG_EDGE=2048 npm run mattes -- reversed`. Pink marks omissions, cyan marks retained surroundings. The seven checks use native and 2,048 px in both directions, 874 px reflected, and 380 and 1,130 px unreflected. See [the experiment notes](EXPERIMENTS.md) for rejected alternatives.
