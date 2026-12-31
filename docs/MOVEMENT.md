# Drawing time and hand movement

Start with **Stroke playback → Hand timing → Show tip**. Pause, scrub, then step one mark forward. **Slow hand** stretches the estimated time tenfold. An orange dot follows the active curve. A hollow dot travels to the next start without drawing. The clock estimates the time for the full sequence, including travel. A drawing with hundreds of thousands of marks can take hours at real speed. Use an accelerated speed to see the whole page.

![Equal-time positions and velocity curves on four illustrative paths, three scales of repeated hatching, and the return from a missed target](review/hand-movement.webp)

The paths here are synthetic. Compare the last corner in the top row. Overlap smooths the speed but cuts across the original turn. The middle rows exaggerate the bows for inspection. The last row shows lateral error during one mark.

## What reaches the studio

- The default clock is unchanged. The optional one estimates length between the chord and control polygon, reduces speed for large heading changes, and adds travel for a gap, change of layer or change of pencil. The full table costs one extra 32-bit lift duration per mark. Binary search locates the current mark.
- For that mark only, integrate 16 intervals of length divided by a bounded speed. Use an exponent of 0.205 on a local measure of bend. Ease progress with `10t³ − 15t⁴ + 6t⁵`, which starts and ends with zero speed and acceleration in the scalar parameter. Subdivide the original cubic at the resulting parameter. A temporary centerline shows partial progress with the tip. The normal brush replaces it when the mark is complete. Corners and final geometry stay in place.
- The option belongs to the player. Loading a drawing does not require the original playback speed. In Stroke JSON, read the column names. With Hand timing, version 4 uses `durationModel: "hand-v1"`. Each `durationSeconds` **includes** its initial `liftSeconds`. The optional `tipPressure` column precedes the lift. GIF and WebM use the same timing and deposit complete marks at the frame boundaries. The temporary guide is absent from these files. Static exports ignore the playhead.
- These are estimates for inspecting a drawing. No recorded human motion, training data or tracking script is part of the studio. The clock does not estimate how long a particular person would take.

## Laboratory

### Movement along a line

Use the [minimum jerk model of Flash and Hogan](https://doi.org/10.1523/JNEUROSCI.05-07-01688.1985) as a one-dimensional timing rule, with fixed geometric paths. Separately test the [speed and curvature relation](https://pmc.ncbi.nlm.nih.gov/articles/PMC4517202/) with tangential speed proportional to curvature to the power −1/3 and weaker coupling. Bound speed at tight turns and on straight stretches. A curved line driven by a quintic parameter need not minimize jerk in the drawing plane.

For R020, follow the [lognormal movement model](https://files01.core.ac.uk/download/158171974.pdf) with a finite interval per impulse. Choose a mode at 39% of the interval and a log standard deviation of 0.34 for the primary test. Normalize each truncated pulse by its cumulative mass. Turn through an arc proportional to that mass. Sum displacements and velocities where pulses overlap. Stop the overlap at sharp corners. Compare direct paths, stronger overlap, and projection back to the sampled path with progressively more curvature timing. All methods get the original duration and spatial curve. None gets measured intermediate timestamps as a timing input.

### Motion between lines

All experiments below operate on the same frozen Universal marks. Group neighboring hatches using R005. Limit groups to 18 and allow parallel neighbors to share a tendency without bridging white space. Reject changes to protected marks, short or strong strokes, paper recovery, contours, continuous drawing and confident facial landmarks. No operation inserts a stroke, reorders pigment or moves a layer break.

| Trial | Intervention | Check |
| --- | --- | --- |
| Solo and R012 | Compare independent variations with one common drift per run plus up to four preceding innovations, decaying by 0.64 per step. | Compare adjacent changes of angle, speed multiplier and relative pressure inside runs and between runs. |
| Right and Left | Prefer a downstroke with a horizontal bias toward one side. Reverse the four control points together for an eligible isolated hatch. | Track preferred directions, air travel and estimated lifts. No reflection of the picture. |
| R046 and R047 | Move a pivot with a row of hatches. Blend the 53 mm wrist radius toward 237 mm and 480 mm for longer marks. | Use a nominal 245 mm page span. Inspect the transition and long bows. These are illustrative radii. |
| Miss and R048 | Simulate a small terminal error. Start a smooth correction at 38% of the interval. Fit its lateral displacement to one cubic by least squares with fixed endpoints. | Check the endpoint, stroke count and protected features. Miss is the deliberately damaged control. |
| R049 and Level | Saturate drift after a 30 second delay with a 1,200 second time constant. Compare an even change matching the sum of width × chord × opacity on eligible strokes. | Regenerate disjoint ranges, compare with full playback and separate pressure from temporal effects. |
| Together | Combine memory, broad motion and correction. | Check interaction and new worst cases. |

### Reproduce

Run in the repository root after installing the development dependencies. The first two commands use a digest-checked local copy of Ben Williams, [Character Trajectories](https://doi.org/10.24432/C58G7V), UCI, 2006, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The script fetches it from UCI if needed. It requires `curl` and `unzip`. The local lab restores axis scaling, trims padding below 2% of peak speed at the ends and integrates the two differentiated coordinates at 200 Hz. The source has already been smoothed and aligned. No pressure units or pen lifts are inferred from these single-contact letters. Results are computed on the transformed data. No source trace is redistributed.

```sh
mkdir -p .local reports
node lab/measure-rhythm.mjs timingStudy study
node lab/measure-rhythm.mjs timingCheck check
node lab/movement-atlas.mjs movementSheet
```

Use unused labels for each run. Follow the [form](FORM.md) and [paper](PAPER.md) protocols to inspect the directed drawings before comparing the marks. Each comparison reads one matching proof directory. Example for ink with the path to a completed proof in `PROOF`.

```sh
CASES=burnish,timber,hand REVIEW_PROOF="$PROOF" MEASURE_SVG=1 \
  TRIALS=Solo,R012,Right,Left,R046,R047,Miss,R048,R049,Together,Level \
  node lab/motor-trials.mjs movementInk
```

Use the same command for `twilight,fingers` and `infusion` with their respective proofs. Add `PENCILS=1` for `ginger,tennis`, `macaw,amber`, `cascade` and `limon`. Set `GRAPHITE=1` for `rubycut,oxeye`. Summarize the resulting directories with `node lab/summarize-proof.mjs` followed by the paths. Read the [measurements and decision](EXPERIMENTS.md#hand-movement--2026-12-31) before changing the player or adding a geometry control.
