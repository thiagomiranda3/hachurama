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
