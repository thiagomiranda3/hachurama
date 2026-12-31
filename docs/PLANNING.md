# Portrait emphasis and the first six drawing plans

In the [studio](https://thiagomiranda3.github.io/hachurama/?medium=pencil), choose **Person**, **Full photo** and **Realistic** or **Fine hatching**. Start with one face against a busy background. Pin the drawing. Increase **Portrait emphasis** in either Ballpoint or Colored pencil. Use **Adjust portrait focus and reach** if the subject is away from the center. Compare both eyes, the mouth, the shadow below the jaw and the edge of the hair. Returning to zero recovers the previous drawing. An imported style carries the amount. A full recipe also remembers the focus point. A series should use the full frame. Each photo starts with a fresh focus.

![Original, directed drawing, Universal and maximum portrait emphasis on three CC0 photographs](review/portrait-emphasis.webp)

Each row has an identical mark count across the three drawings. Autumn leaves, pale sleeves and glare on sunglasses come from the photos by REASONS ART, Jimmy Chang and Matthew Hamilton credited below.

## What changes in a drawing

- **R001.** Measure darkness and edge strength on either side of each structural stroke. A weak, narrow boundary loses pressure progressively. Contact shadows and silhouettes carry through the fade. The next clear landmark restores local pressure. The jaw and the background can therefore have different breaks even when their average values match.
- **R002.** Estimate three tonal masses from a masked histogram of the broad blur. Use their continuous transitions to steer the load on fine passes. Bound the pressure change and withdraw at strong local contrasts. The studio uses this pass in ink. In pencil a second redistribution of pressure over the pigment layers increased local errors on four regression cases.
- **R003.** Rank the silhouette, contact, form and texture roles independently. Consult a foreground estimate when one is available. Reduce the width of competing texture and reduce pressure on secondary passes including the underdrawing. Protect expression regions when the face estimate is reliable. The slider leaves all cubic coordinates, pigment choices, paper recoveries and layer counts intact.
- **R004.** Solve two positive definite systems on a sparse grid for the components of a double-angle axis. Use an edge-weighted Laplacian, local evidence and fixed brush values. Eliminate pins before Jacobi-preconditioned conjugate gradients. Normalize after solving. The quadratic is convex in the free components. Ambiguous directions revert to the previous tangent. The lab also measures turns from the final marks, since agreement on the grid can hide a kink in the drawing.
- **R005.** Find compatible neighbors within a layer by proximity, axis and length. Continue on paper only for nearly touching endpoints with the same pigment. Translate the first control handle with the join. Paper and protected marks interrupt a run. Compare travel, contacts, darker overlaps and a four-step replay against the same page painted in one call.
- **R006.** Exchange a weak peripheral mark for a short neighbor of a measured focal accent in the same layer. Divide the pressure between the two local strokes. Test each protected disc against the full cubic control bounds, with a width allowance. The lab checks manual protection as well as rank and count.

Only the first three techniques affect the new studio control. The other three are reproducible experiments. Their routes and coordinates stay out of the production drawing.

## Directed studies

These ten photographs are dedicated to the public domain under CC0. The [guide file](../lab/plan-studies.mjs) contains the original filenames, credited authors, digests, crop rectangles and all construction curves. [Local pencil choices](../lab/leaf-pencils.mjs) add pigment directions and pressure differences. Each composition stays in one group. Three follow-up photographs stayed out of automatic tuning. The four middle photos became regression cases during a second test of the value groups.

| ID | Author and original | Inspection |
| --- | --- | --- |
| `canopy` | [Jimmy Chang](https://commons.wikimedia.org/wiki/File:Woman_beneath_trees_and_sun_%28Unsplash%29.jpg) | Backlit black hair and pale sleeves |
| `burnish` | [mari lezhava](https://commons.wikimedia.org/wiki/File:Sunlit_Smiles_%28Unsplash%29.jpg) | Small highlights crossing a tilted cheek |
| `timber` | [Nik MacMillan](https://commons.wikimedia.org/wiki/File:Bearded_man_in_the_wilderness_%28Unsplash%29.jpg) | Deep orbital shadows and beard |
| `cascade` | [Neal Kharawala](https://commons.wikimedia.org/wiki/File:Woman_lying_in_autumn_leaves_%28Unsplash%29.jpg) | An oblique gaze against autumn leaves |
| `shadowleaf` | [Olivia Snow](https://commons.wikimedia.org/wiki/File:Monochrome_woman_in_leaves_%28Unsplash%29.jpg) | Monochrome foliage against skin |
| `moss` | [Camila Cordeiro](https://commons.wikimedia.org/wiki/File:Partial_Smile_%28Unsplash%29.jpg) | An asymmetric smile through ferns |
| `thicket` | [Allef Vinicius](https://commons.wikimedia.org/wiki/File:Young_man_in_a_pale_forest_%28Unsplash%29.jpg) | Braids and a high-contrast beard |
| `aviators` | [Matthew Hamilton](https://commons.wikimedia.org/wiki/File:Fall_is_here_%28Unsplash%29.jpg) | Reflective sunglasses and an interrupted smile |
| `autumn` | [REASONS ART](https://commons.wikimedia.org/wiki/File:Smiling_woman_in_blanket_%28Unsplash%29.jpg) | Blonde hair, a tilted lid and yellow leaves |
| `balustrade` | [Eli DeFaria](https://commons.wikimedia.org/wiki/File:Smiling_woman_on_a_balcony_%28Unsplash%29.jpg) | A downcast eye and the space beyond the bridge of the nose |

- Build a 2,400 px page from a frozen underdrawing. Choose guides separately for the arcs of each lid, observed highlights, nose shadow, short breaks at the lips, hair groups and features of the background. Reserve light below a lid or at the corner of the mouth with a separate pass. Remove one weak mark for each inserted gesture, ranking non-paper marks by width times chord length times pressure. Review at page, face and detail scales. This method uses an algorithmic base. Treat agreement with a target as a paired comparison.
- In development, a dark outline ran too far down a nose. Shortening it and separating the light restored the shadow edge. In `timber` a highlight could read as teeth. Correct the lip boundary first, then choose the darkest pencil. Two amber irises looked yellow and too much dark pencil in the orbits read like a pair of glasses. Soften the sockets and leave a thin warm band around a darker pupil. The four later studies needed individual adjustments to an eyelash, a branch, the shape of a leaf and the beard before comparisons.
- Match the inspected proof byte for byte before comparing. Keep the crop, 928371 seed, Normal quality, Realistic style and path count fixed. Run Universal, individual techniques, selected combinations and the actual studio calls. Measure thumbnail darkness on the source rectangle reduced to 128 px on its long side. Reduce each individual window to 120 px. The local score weights both eye windows, nose and mouth equally. The eye windows cover the reflections on the sunglasses in `aviators`. In `balustrade`, the second window checks the background for spurious features. Displacement measures darkness centers in source crop pixels. Inspect the images as well as the numbers.

## Reproduction

Use a full checkout with `0cecad7`. First run these commands for the three development photos. Repeat for `cascade,shadowleaf,moss,thicket` and then for `aviators,autumn,balustrade` only after fixing the algorithm and inspecting the new proofs. Choose unique labels.

```sh
export CASES=canopy,burnish,timber
npm run references
node lab/matched-proof.mjs directionInk
PENCILS=1 node lab/matched-proof.mjs directionColor
```

Inspect the files in each printed folder. Use those two paths as `INK` and `COLOR`. Omit `MEASURE_SVG` to reduce memory use and skip SVG size and time. The default ink run includes the individual studies and their combinations. The pencil experiment changes pressure and width only.

```sh
REVIEW_PROOF="$INK" MEASURE_SVG=1 node lab/plan-trials.mjs edgesInk
PENCILS=1 REVIEW_PROOF="$COLOR" TRIALS=R001,R002,R003,AllValues,Emphasis,Person,Studio \
  MEASURE_SVG=1 node lab/plan-trials.mjs edgesColor
node lab/summarize-plans.mjs "$INK_TRIALS" "$COLOR_TRIALS"
```

The last command expects folders containing `plans.json` from the second stage. It checks image digests, source versions, settings, study definitions, path counts and repeated controls before combining batches. See the [experiment record](EXPERIMENTS.md#portrait-emphasis--2026-12-31).
