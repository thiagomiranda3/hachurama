# Hachurama

[**Try the live studio →**](https://thiagomiranda3.github.io/hachurama/)

Turn a photograph into an editable pen drawing. Drop a JPG, PNG or WebP, paste from the clipboard, or choose **Try the sample**. Compare the result to the original or to a separate reference drawing. Export a 4,800 px PNG, a vector SVG or a JSON recipe.

[![Blue ink study of Chelsea](public/ink.webp)](https://thiagomiranda3.github.io/hachurama/)

## How it works

The browser decodes the photo locally. A TypeScript worker estimates the framing, measures light at several scales and follows local gradients to draw tapered Bézier strokes. A seeded sequence varies curvature and pressure. Overlapping passes build shadow, with lighter strokes recovering small highlights. The canvas preview and SVG use the same ordered stroke records.

No model, upload API, remote fonts or analytics. GitHub Pages serves static assets. Production disables network connections through the content security policy. A recipe stores drawing settings and dimensions. Keep the original photo separately for replay. Results can vary slightly across browser image decoders.

## Development

Use Node.js 24 and Chrome. Set `CHROME_PATH` if Chrome is installed in a custom location.

```sh
npm ci
npm run dev
npm run check
```

`npm run check` runs deterministic engine tests, strict TypeScript checking, a Vite production build and browser tests. Run `npm run preview` to inspect the build. Set `SITE` to test a deployed build with `npm run test:browser`.

Every push to `main` runs [the Pages workflow](.github/workflows/pages.yml). Pull requests run checks without publishing. A successful main build publishes only `dist/`.

## License and sample

[MIT](LICENSE) for the software. [Chelsea](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.chelsea) is a photograph by Stefan van der Walt dedicated to the public domain under CC0. The [source photo](https://github.com/scikit-image/scikit-image/blob/v0.24.0/skimage/data/chelsea.png) and its ink rendering are the included example.

## Studio controls

- **Compare details** aligns the photo to the drawing. Drag the divider, use the wheel or pinch to zoom, then drag the image to pan. With the divider focused, use arrows to move it, Home and End to reveal either side, + or − for zoom and Shift with arrows for panning. Fit shows the complete comparison area.
- **Custom ink and paper** accepts six-digit hex colors and native color pickers. Try Cream, Mist or a custom paper. Swap the two colors for light ink on a dark ground. This reverses the tones. The drawing and replay order stay fixed. Highlights reveal the selected paper. The colors are carried by settings, looks and exports.
- **Compare looks** shows the original crop and quick drafts. Tap the photo to magnify the same area in all of them. Choose a draft to apply it at the studio's selected quality. **Save current look** writes the active studio style, ink and line balance. **Load looks** replaces the local selection with up to three files. They stay in this tab until forgotten or reloaded. Each photo keeps its framing, brushwork, layer visibility, quality and sampled pen. A protected portrait keeps Person and Preserve expression. Continuous lines are unavailable on that portrait. Use **Save settings** for a complete recipe.
- **Pin drawing** keeps one completed version in memory. Change the tools and choose Compare details to inspect the pin against the current drawing, even during partial playback. Different frames show only their overlap. Restore recalls the pinned settings, pen, layer visibility and edits. Remove or open another photo to release the pin. It is separate from exported files.
- **Subject** changes how marks respond to the image. Universal is the reference. Experimental Auto recognizes a limited set of color and structure patterns and falls back to Universal. Select a specialist manually for more control.
- **Preserve expression** is an optional Person setting for one frontal portrait. It limits pressure changes near the eyes and mouth. A weak or occluded pattern retains Universal pressure. The score is a contrast heuristic. Inspect the result, especially with glasses or several people. Use Protect to lock strokes before editing. Drag Brow or Beard along hair growth for shorter directional marks.
- **Crosshatch angle** turns the return passes on open shading in Realistic or Fine hatching. Try 30° for a narrow crossing or 75° for a more open one. The angle is relative to the first pass. Edges, bright points and textured regions can keep their own directions. Choose **Original** to reset. Inspect the difference at high zoom.
- **Connected edges** adds an optional Edges layer in Realistic and Fine hatching. Try it on a facade, bicycle or car. It follows long boundaries, leaves gaps at interruptions and traces narrow dark wires. In **Drawing layers**, use **Inspect edges alone** for a magnified proof or hide Edges to recover the original drawing. Try Preserve expression with Person for faces. Busy walls can compete with the subject.
- **Drawing layers → Line balance** adjusts Line strength, Hatching and Deep shadows on the completed drawing. Try **Lighter shading** for a gentler version. **Lines only** retains compact dark accents and removes broad shading. Pale hair and smooth forms can disappear. Use **Reset balance** for the original pressures. With Preserve expression enabled, the controls protect eyes and lips or pause on an uncertain portrait. These changes never retrace the subject.
- **Adaptive surfaces** combines the subject's ink response with local measurements of grain, direction, contrast and light. Try Vehicle on a dark sky or Food on a glazed cup. Texture confidence measures how strongly the local filters responded. The option starts off.
- **Shape strokes by texture** is available with Adaptive surfaces in Realistic and Fine hatching. It can soften skin hatching, group hair or leaves, emphasize reflections, leave gaps, follow grain and folds, shorten stone marks or curve ripples. The panel reports the strongest drawing effects. These filters cannot reliably identify objects. In Person, uncertainty about the eyes or mouth keeps the pressure-only result. Try local brushes to override a texture.
- **Landscape → Full photo → Sea and sky** changes the length, angle and pressure of open-air hatching and ripples in Realistic or Fine hatching. Check the reported horizon and zoom in on boats or foam. A weak signal keeps the original marks. Leave it off for oblique breakers, lakes with large banks and images without a horizon.
- **Animal → Full photo → Quiet background** fades the surroundings while keeping the paper frame. Start below 100% to retain fine hairs. Choose **Set focus and reach** to see the estimated subject, move the focus and tap **Keep** or **Fade** on overlapping areas. Undo individual taps or reset the focus. With insufficient contrast the drawing stays intact. Overlapping subjects can remain visible, so check the result before sharing. Excluding strokes is a drawing tool and does not guarantee redaction.
- **Pale fur edges** appears after increasing Quiet background with Realistic or Fine hatching. Try this when white ear tips dissolve into paper. Short directional marks and broken accents follow the photo. Toggle them off for dark ears or already distinct outlines. The strokes share the Flyaways layer.
- **Fur and hair detail** adds converging strand groups and fine flyaways in Animal or Person with Realistic or Fine hatching. Sharp changes and small reflections limit their path. If Preserve expression cannot find a reliable face, the new layers stay off. Hide Strands and Flyaways together to see the original drawing with the same profile.
- **Quality** sets analysis resolution and pressure passes. Draft is a quick preview. Normal preserves the original drawing method. High, Artist, Master and Experimental run up to 2, 4, 8 and 32 refinement passes. The four higher settings display a draft first and enable export when the selected pass finishes. More work can soften important details. Cancel restores the previous completed drawing for that photo.
- **Style, instrument and finish** adjust the marks independently of subject and framing. Dry ballpoint models intermittent flow and paper grain. Continuous follows a single alternating path with variable pressure, without crosshatching or refinement. These are artistic approximations. Select an ink color separately.
- **Natural tips** simulates the contact, pressure and release of the selected instrument. Try Gel with Blue, or Graphite with Black. Graphite leaves tiny gaps and a stronger paper texture. SVG keeps that texture as vector patterns. Detailed marks can increase vector size and playback memory. Dry ballpoint, Continuous and Stipple have their own tips. Reset restores the original blue ballpoint.
- **Fine hatching** under Style draws light inclined strokes, crosses them in shadow and reserves small observed reflections. Try Person with this style on a portrait. Keep Normal for the comparison. Realistic preserves the original flow. Inspect faint folds and tiny smiles at full size before exporting.
- **Sample a pen** accepts up to 12 drawings on plain paper. Compare local measurements of width, intensity, direction, curvature, fragment length, crossings, spacing and wobble. These are estimates from static scans. The recipe can contain aggregate measurements and hand-drawn contours. Keep it private. Existing four-value recipes remain playable.
- **Save pen** writes only pen measurements, the file version and influence to a local JSON file. **Load pen** reuses it on another photo. Slide **Pen influence** to 0% for the original lines or 100% for full width and pressure changes. **Keep this pen** is opt-in for subsequent photos in the current tab. Reset clears it. With **Person → Preserve expression**, the sampled pen fades out at the face and pauses on uncertain portraits. Measurements can be personal. Keep the file private.
- **Correct photographed pages** opens a private preview for each scan. Adjust the four corners, select the paper shape if known and place the orange handles on a horizontal or vertical fold. The fold position is measured from the top or left of the flat page. Use the arrows for a one-pixel adjustment or Shift and arrows for ten. Check **Corrected** on a phone. Cancelling any page keeps the previous profile. Only the aggregate measurements go into a recipe.
- **Drawing layers** toggles texture, shadows, structure, finishing marks and manual contours. Visible layers export as SVG groups. Compact SVG rounds coordinates to the nearest 0.05 drawing unit. Full precision preserves the path coordinates.
- **Local adjustments** apply to the paper in order. Enable a brush and drag over the drawing. Choose **Protect** or **Release protection**, review the marks, then apply. **Show protection** displays the current locks. Releasing a lock affects subsequent gestures. Contour adds a cubic stroke. Drag its handles in the curve editor. Save settings to retain edits. Changing framing changes how paper coordinates line up with the photo.
- **Guide direction** follows a curved drag across nearby shading. Use **Show boundaries** to avoid starting on a strong edge. Review the orange strokes, adjust Size or Strength and choose **Show result**. Apply commits the gesture. Discard or Escape leaves the drawing as it was. The tool preserves outlines, expression safeguards and highlights. A textured area can stop the guide immediately. Try starting on open shading. The original **Direction** brush still applies a straight stroke without edge checks.
- **Stroke playback** replays the drawing in computation order with estimated timing. Seek, display the pen tip, change speed, or save an animated GIF or WebM where supported. Stroke JSON stores every visible curve with its estimated timing and pressure in calculation order. The smaller settings file is sufficient for replay with the original photo. PNG and SVG always export the complete drawing.

See [research notes and reproducible experiments](docs/EXPERIMENTS.md), the [original backlog](docs/BACKLOG.md) and the [product review and next studies](docs/NEXT.md). The included browser GIF encoder uses [gifenc under MIT](public/gifenc-license.txt).
