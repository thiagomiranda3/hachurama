import { version } from '../package.json';
import { subjectTips } from './subject-tips.ts';
import { seriesDialog } from './series-dialog.ts';
import { studioStart } from './engine/series.ts';
import { checkPhoto, readPixels } from './photo.ts';
import { inkDialog } from './ink-dialog.ts';
import { printDialog } from './print.ts';
import { mediumPanel } from './medium.ts';
import { colorPanel } from './colors.ts';
import { labelFor } from './engine/colors.ts';
import { crossingAngles } from './engine/crossing.ts';
import { balancePanel } from './balance.ts';
import {
  controls,
  defaults,
  ranges,
  decodeRecipe,
  inked,
  composeDrawing,
  type Recipe,
} from './engine/settings.ts';
import { compareLooks } from './looks.ts';
import { focusDialog } from './focus-dialog.ts';
import { inspection } from './inspection.ts';
import { nibDescriptions } from './engine/nib.ts';
import { penPanel } from './pens.ts';
import { patch } from './engine/patch.ts';
import { drawings } from './engine/cache.ts';
import { sequence } from './engine/timeline.ts';
import { visibleLayers, layerNames } from './engine/edits.ts';
import { editor } from './editor.ts';
import { player, record } from './playback.ts';
import { choices, profileVersion } from './engine/profiles.ts';
import { paint, svg, type Color } from './engine/render.ts';
import type { Options, Sketch, Request, Response } from './engine/types.ts';
import DrawingWorker from './engine/worker.ts?worker&inline';
type Photo = Pick<Request, 'pixels' | 'w' | 'h'> & {
  url: string;
  W: number;
  H: number;
  name: string;
  base: string;
};
type ElementFor<K extends string> = K extends
  | 'position'
  | 'photo'
  | 'reference'
  | 'recipe'
  | 'reach'
  | 'emphasis'
  | 'pattern'
  | 'quiet'
  | 'ink'
  | 'detail'
  | 'length'
  ? HTMLInputElement
  : K extends 'thumb' | 'original' | 'focusImg' | 'large' | 'examplePhoto' | 'exampleAuto'
    ? HTMLImageElement
    : K extends 'focusDialog' | 'zoom'
      ? HTMLDialogElement
      : K extends 'picture'
        ? HTMLCanvasElement
        : K extends
              | 'sequence'
              | 'play'
              | 'gif'
              | 'webm'
              | 'png'
              | 'svg'
              | 'pdf'
              | 'exportInk'
              | 'exportLayers'
              | 'parameters'
              | 'less'
              | 'more'
          ? HTMLButtonElement
          : K extends `${string}Value`
            ? HTMLOutputElement
            : HTMLElement;
function $<K extends string>(id: K): ElementFor<K> {
  const el = document.getElementById(id);
  if (!el) throw Error('Missing element ' + id);
  return el as ElementFor<K>;
}
$('release').textContent = 'v' + version;
const buttons = (id: string) => $(id).querySelectorAll('button');
let settings: Options = { ...defaults },
  color: Color = 'blue',
  art: Sketch | null = null,
  input: Photo | null = null,
  attached: { url: string } | null = null;
let cache = drawings();
let busy = false;
function stopWorker() {
  worker?.terminate();
  worker = undefined;
  busy = false;
}
let worker: Worker | undefined,
  timer: number,
  noticeTimer: number,
  readId = 0,
  attachmentId = 0,
  locked = false;
const working = () => !$('tools').hidden;
const group = (id: string, key: string, value: string | number) =>
  $(id)
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[key] === String(value))));
function notice(message: string) {
  clearTimeout(noticeTimer);
  $('alert').textContent = message;
  $('alert').hidden = false;
  noticeTimer = setTimeout(() => ($('alert').hidden = true), 5000);
}
function screen(active: boolean) {
  $('welcome').hidden = $('example').hidden = active;
  $('tools').hidden = $('workPanel').hidden = !active;
  $('home').hidden = !input;
  $('home').textContent = active ? 'View example' : 'Back to drawing';
}
function show(id: string, mode: string) {
  const work = id === 'results';
  if (work) adjustments.cancel();
  const container = $(id);
  group(work ? 'viewModes' : 'exampleModes', 'show', mode);
  container.classList.toggle('single', mode !== 'both');
  (container.children[0] as HTMLElement).hidden = mode === 'ref';
  (container.children[1] as HTMLElement).hidden = mode === 'auto';
}
for (const [id, target] of [
  ['exampleModes', 'demo'],
  ['viewModes', 'results'],
]) {
  for (const button of buttons(id)) button.onclick = () => show(target, button.dataset.show!);
}
$('home').onclick = () => {
  adjustments.cancel();
  screen(!working());
};
$('choose').onclick = $('replace').onclick = () => $('photo').click();
$('attach').onclick = () => $('reference').click();
function syncRef() {
  if (!input) return;
  $('original').src = (attached || input).url;
  $('original').alt = $('refLabel').textContent = attached ? 'Reference drawing' : 'Original photo';
  $('viewModes').children[1].textContent = attached ? 'Reference' : 'Original';
  $('restorePhoto').hidden = !attached;
  $('attach').textContent = attached ? 'Change reference' : '+ Compare with a reference drawing';
}
function forget() {
  attachmentId++;
  if (attached) URL.revokeObjectURL(attached.url);
  attached = null;
}
$('restorePhoto').onclick = () => {
  forget();
  syncRef();
  show('results', 'both');
};
async function openFile(file: File | undefined, asReference = false) {
  if (!file) return;
  try {
    checkPhoto(file);
  } catch (error) {
    notice((error as Error).message);
    return;
  }
  const url = URL.createObjectURL(file);
  const id = asReference ? ++attachmentId : ++readId;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (id !== (asReference ? attachmentId : readId)) {
      URL.revokeObjectURL(url);
      return;
    }
    const W = img.naturalWidth,
      H = img.naturalHeight;
    if (Math.min(W, H) < 12) throw Error('Choose a larger photo.');
    if (asReference) {
      forget();
      attached = { url };
      syncRef();
      show('results', 'both');
      return;
    }
    const decoded = readPixels(img);
    if (input) URL.revokeObjectURL(input.url);
    proofs.clear();
    looks.close();
    cache = drawings();
    stopWorker();
    input = {
      ...decoded,
      url,
      W,
      H,
      name: file.name,
      base: file.name.replace(/\.[^.]+$/, '') || 'photo',
    };
    forget();
    syncRef();
    $('thumb').src = $('focusImg').src = url;
    $('name').textContent = file.name;
    $('name').title = file.name;
    const inStudio = working();
    screen(true);
    show('results', 'auto');
    reset(true, inStudio);
  } catch (err) {
    URL.revokeObjectURL(url);
    notice(
      err instanceof Error && err.name === 'Error'
        ? err.message
        : 'Could not decode that image. Try another JPG, PNG or WebP.',
    );
  }
}
function startSeries(files: File[] = []) {
  if (locked || document.querySelector('dialog[open]')) return;
  const studio = working();
  const state = studio ? currentState() : studioStart();
  if (!studio) Object.assign(state.settings, { instrument: media.start, subject: media.subject });
  seriesDialog(state, studio, files, download);
}
$('startSeries').onclick = $('studioSeries').onclick = () => startSeries();
function openSelection(files: File[]) {
  if (files.length > 1) startSeries(files);
  else openFile(files[0]);
}
for (const id of ['photo', 'reference'] as const)
  $(id).onchange = (e) => {
    const files = Array.from((e.currentTarget as HTMLInputElement).files ?? []);
    (e.currentTarget as HTMLInputElement).value = '';
    if (id === 'reference') openFile(files[0], true);
    else openSelection(files);
  };
window.addEventListener('paste', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const files = Array.from(e.clipboardData?.files ?? []);
  if (files.length) {
    e.preventDefault();
    openSelection(files);
  }
});
for (const event of ['dragenter', 'dragover'])
  window.addEventListener(event, (e) => {
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) $('drag').hidden = false;
  });
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('drag').hidden = true;
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  $('drag').hidden = true;
  if (!document.querySelector('dialog[open]')) openSelection(Array.from(e.dataTransfer?.files ?? []));
});
for (const [id, label, lo, hi] of ranges) {
  const group = document.createElement('div');
  group.innerHTML =
    '<label class="row" for="' +
    id +
    '">' +
    label +
    '<output id="' +
    id +
    'Value"></output></label><input id="' +
    id +
    '" type="range" min="' +
    lo +
    '" max="' +
    hi +
    '" value="100">';
  $('sliders').append(group);
  $(id).oninput = () => {
    settings[id] = Number($(id).value) / 100;
    $(id + 'Value').textContent = $(id).value + '%';
    render(360);
  };
}
const pencilSet = $('pencilSet') as HTMLSelectElement;
const colorIntensity = $('colorIntensity') as HTMLInputElement;
pencilSet.onchange = () => {
  settings.pencilSet = pencilSet.value as Options['pencilSet'];
  render();
};
colorIntensity.oninput = () => {
  $('colorIntensityValue').textContent = colorIntensity.value + '%';
};
colorIntensity.onchange = () => {
  settings.colorIntensity = Number(colorIntensity.value) / 100;
  // Intensity is a display transform on the pencil set. Reuse the entire
  // mark buffer, including its paper state, without invalidating a pin.
  if (last && art && last.input === input && last.art.nib === 'colored pencil') {
    last = {
      ...last,
      settings: { ...settings },
      art: { ...last.art, colorIntensity: settings.colorIntensity },
    };
  }
  render();
};
const pencilSurface = $('pencilSurface') as HTMLSelectElement;
pencilSurface.onchange = () => {
  settings.pencilSurface = pencilSurface.value as Options['pencilSurface'];
  render();
};
const natural = $('natural') as HTMLInputElement;
natural.onchange = () => {
  settings.natural = natural.checked;
  render();
};
const expression = $('expression') as HTMLInputElement;
expression.onchange = () => {
  settings.expression = expression.checked;
  render();
};
const lightTones = $('lightTones') as HTMLInputElement;
lightTones.onchange = () => {
  settings.lightTones = lightTones.checked;
  render();
};
const fringe = $('fringe') as HTMLInputElement;
fringe.onchange = () => {
  settings.fringe = fringe.checked;
  render();
};
const crossing = $('crossing') as HTMLSelectElement;
for (const degrees of crossingAngles)
  crossing.add(new Option(degrees ? degrees + '°' : 'Original', String(degrees)));
crossing.onchange = () => {
  settings.crossing = Number(crossing.value);
  render();
};
const contours = $('contours') as HTMLInputElement;
contours.onchange = () => {
  settings.contours = contours.checked;
  render();
};
const breakers = $('breakers') as HTMLInputElement;
breakers.onchange = () => {
  settings.breakers = breakers.checked;
  render();
};
const coast = $('coast') as HTMLInputElement;
coast.onchange = () => {
  settings.coast = coast.checked;
  render();
};
const coat = $('coat') as HTMLInputElement;
coat.onchange = () => {
  settings.coat = coat.checked;
  render();
};
const form = $('form') as HTMLSelectElement;
form.onchange = () => {
  settings.form = form.value as Options['form'];
  render();
};
const surfaceLines = $('surfaceLines') as HTMLInputElement;
surfaceLines.onchange = () => {
  settings.surfaceLines = surfaceLines.checked;
  render();
};
const adaptive = $('adaptive') as HTMLInputElement;
adaptive.onchange = () => {
  settings.adaptive = adaptive.checked;
  render();
};
for (const key of controls) {
  const select = document.createElement('select');
  select.id = key;
  for (const option of choices[key])
    select.add(new Option(option.charAt(0).toUpperCase() + option.slice(1), option));
  select.onchange = () => {
    Object.assign(settings, { [key]: select.value });
    render(80);
  };
  const label = document.createElement('label');
  label.textContent = key.charAt(0).toUpperCase() + key.slice(1);
  label.append(select);
  $('profiles').append(label);
}
function reset(newPhoto = false, workingBeforeOpen = false) {
  if (newPhoto) pens.newPhoto();
  else pens.set();
  setLayers([]);
  balance.set();
  adjustments.set([]);
  const medium = !newPhoto || workingBeforeOpen ? settings.instrument : media.start;
  const subject = newPhoto && !workingBeforeOpen ? media.subject : defaults.subject;
  settings = {
    ...defaults,
    subject,
    instrument: medium === 'colored pencil' ? medium : defaults.instrument,
  };
  color = 'blue';
  for (const [id] of ranges) {
    $(id).value = '100';
    $(id + 'Value').textContent = '100%';
  }
  inks.sync(color);
  render();
}
$('reset').onclick = () => reset();
$('loadParams').onclick = () => $('recipe').click();
$('recipe').onchange = async (e) => {
  const file = (e.currentTarget as HTMLInputElement).files?.[0];
  (e.currentTarget as HTMLInputElement).value = '';
  if (!file) return;
  try {
    if (file.size > 65536) throw Error();
    const photo = input;
    const revision = decodeRecipe(await file.text());
    if (photo && photo === input) applyState(revision);
  } catch {
    notice('Choose a Hachurama settings JSON file.');
  }
};
for (const b of buttons('scenes'))
  b.onclick = () => {
    settings.autoFrame = b.dataset.scene === '2';
    settings.scene = b.dataset.scene === '1';
    render();
  };
const media = mediumPanel((instrument) => {
  if (instrument === settings.instrument) return;
  settings.instrument = instrument;
  render();
});
const inks = colorPanel((next) => {
  color = next;
  if (art) preview();
});
const pens = penPanel(render, notice, (blob) => download(blob, 'json', 'Pen'));
let hiddenLayers: string[] = [];
const layerInputs = layerNames.map((name) => {
  const label = document.createElement('label'),
    input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = true;
  input.value = name;
  input.onchange = () => {
    hiddenLayers = layerInputs.filter((el) => !el.checked).map((el) => el.value);
    if (last && art) {
      art = compose(last.art);
      preview();
    }
  };
  label.append(input, ' ' + name);
  $('layerList').append(label);
  return input;
});
function setLayers(hidden: string[]) {
  hiddenLayers = hidden;
  for (const el of layerInputs) el.checked = !hidden.includes(el.value);
}
const balance = balancePanel(() => {
  if (last && art) {
    art = compose(last.art);
    preview();
  }
});
function currentState(): Recipe {
  return {
    settings,
    color,
    hidden: hiddenLayers,
    balance: balance.get(),
    edits: adjustments.get(),
    gesture: pens.value,
    penAmount: pens.amount,
    keep: pens.keep,
  };
}
function compose(base: Sketch) {
  return composeDrawing(base, currentState(), input ?? undefined);
}
const adjustments = editor(
  $('picture'),
  () => {
    if (last && art) {
      const previous = art;
      art = compose(last.art);
      preview(previous);
    }
  },
  () => {
    if (!last || !art || !input || locked) return;
    if ($('position').value !== '1000') {
      $('position').value = '1000';
      $('position').dispatchEvent(new Event('input'));
    }
    return { base: inked(last.art, currentState()), source: input, hidden: hiddenLayers, color };
  },
);
$('position').addEventListener('input', adjustments.cancel);
$('play').addEventListener('click', adjustments.cancel);
function readRevision() {
  if (!art || !input || locked) return;
  return {
    sketch: art,
    color,
    summary: [art.subject, settings.style, labelFor(color, settings.instrument, settings)].join(' · '),
    state: currentState(),
  };
}
function applyStyle(revision: Recipe) {
  settings = revision.settings;
  color = revision.color;
  inks.sync(color);
  for (const [id] of ranges) {
    $(id).value = String(Math.round(settings[id] * 100));
    $(id + 'Value').textContent = $(id).value + '%';
  }
  balance.set(revision.balance);
  render();
}
function applyState(revision: Recipe) {
  setLayers(revision.hidden);
  adjustments.set(revision.edits);
  pens.set(revision.gesture, revision.penAmount, revision.keep);
  applyStyle(revision);
}
const proofs = inspection(
  readRevision,
  () => input,
  (revision) => {
    show('results', 'auto');
    applyState(revision);
  },
  notice,
);
const looks = compareLooks(
  () => input,
  () => readRevision()?.state,
  (revision) => {
    show('results', 'auto');
    applyStyle(revision);
  },
  (blob) => download(blob, 'json', 'Look'),
);
$('sequence').onclick = async () => {
  if (!input || !art || locked) return;
  const snapshot = art,
    name = input.base,
    rhythm = ($('rhythm') as HTMLInputElement).checked,
    palette = color;
  exporting(true);
  $('sequence').textContent = 'Saving…';
  try {
    await new Promise((resolve) => setTimeout(resolve, 30));
    download(sequence(snapshot, palette, rhythm), 'strokes.json', name);
  } catch {
    notice('Could not save the stroke sequence.');
  } finally {
    $('sequence').textContent = 'Stroke JSON';
    exporting(false);
  }
};
const replay = player(
  $('picture'),
  $('play'),
  $('position'),
  $('speed') as HTMLSelectElement,
  $('pressure'),
);
$('webm').hidden = !window.MediaRecorder?.isTypeSupported('video/webm');
for (const ext of ['gif', 'webm'] as const) {
  const button = $(ext);
  button.onclick = async () => {
    if (!art || !input || locked) return;
    const name = input.base;
    exporting(true);
    try {
      download(
        await record(
          art,
          color,
          ext,
          (n) => (button.textContent = n + '%'),
          ($('rhythm') as HTMLInputElement).checked,
        ),
        ext,
        name,
      );
    } catch {
      notice('Recording failed. Try a different format.');
    } finally {
      button.textContent = ext === 'gif' ? 'GIF' : 'WebM';
      exporting(false);
    }
  };
}
function exporting(on: boolean) {
  locked = on;
  proofs.ready(!on && !!art);
  looks.ready(!on && !!art);
  for (const id of [
    'sequence',
    'gif',
    'webm',
    'png',
    'svg',
    'pdf',
    'exportInk',
    'exportLayers',
    'parameters',
  ] as const)
    $(id).disabled = on || !art;
}
function updateSubjectTips(resolved?: Sketch['subject']) {
  const { caption, note } = subjectTips(settings.subject, resolved);
  $('subjectCaption').textContent = caption;
  $('subjectNote').textContent = note;
}
function preview(previous?: Sketch) {
  adjustments.cancel();
  if (!art) return;
  if (!previous || $('position').value !== '1000' || !patch($('picture'), previous, art, 1850, color))
    paint($('picture'), art, 1850, color);
  replay(art, color);
  balance.update(art);
  media.count(art);
  updateSubjectTips(art.subject);
  $('penProtection').textContent =
    art.protectedFace === null
      ? 'Preserve expression paused this pen because the face is uncertain.'
      : art.protectedFace
        ? 'Preserve expression keeps this pen away from the eyes and mouth.'
        : '';
  $('expressionInfo').textContent = !settings.expression
    ? 'For a single, front-facing portrait.'
    : art.expressionConfidence === undefined
      ? 'No reliable match. Using Universal pressure. Use Protect for local edits.'
      : 'Pattern confidence · ' + Math.round(100 * art.expressionConfidence) + '%';
  const passes = last?.art.layers ?? art.layers;
  const tones = passes.some((layer) => layer.name === 'Midtones');
  $('lightTonesPanel').hidden =
    art.subject !== 'person' || !['realistic', 'fine hatching'].includes(settings.style);
  $('lightTonesInfo').textContent = lightTones.disabled
    ? 'Preserve expression keeps the original shading.'
    : !settings.lightTones
      ? 'Add light hatching where pink tones fade to white.'
      : !tones
        ? 'No clear band of pink found. Drawing unchanged.'
        : hiddenLayers.includes('Midtones')
          ? 'Show Midtones in Drawing layers to see this shading.'
          : 'Compare with and without Midtones in Drawing layers.';
  let edgeCount = 0,
    fibers = 0,
    previousEnd = 0;
  for (const layer of passes) {
    if (layer.name === 'Edges') edgeCount = layer.end - previousEnd;
    if (layer.name === 'Strands' || layer.name === 'Flyaways') fibers += layer.end - previousEnd;
    previousEnd = layer.end;
  }
  for (const el of layerInputs)
    if (
      [
        'Base',
        'Color',
        'Glaze',
        'Edges',
        'Strands',
        'Flyaways',
        'Midtones',
        'Coat',
        'Accents',
        'Spokes',
      ].includes(el.value)
    )
      el.parentElement!.hidden = !passes.some((layer) => layer.name === el.value);
  $('inspectEdges').hidden = !edgeCount || hiddenLayers.includes('Edges');
  $('crossingInfo').textContent = !settings.crossing
    ? 'Choose how the second pass crosses the first.'
    : art.protectedFace === null
      ? 'Preserve expression paused this change because the face is uncertain.'
      : !art.crossings?.changed
        ? 'No open shading found. Kept the original angles.'
        : art.crossings.changed.toLocaleString('en') +
          ' strokes turned toward ' +
          settings.crossing +
          '°. Strong edges keep their direction.';
  $('contourInfo').textContent = !settings.contours
    ? 'Trace long curves, corners and fine wires in a separate layer.'
    : art.protectedFace === null
      ? 'Preserve expression paused this layer because the face is uncertain.'
      : !edgeCount
        ? 'No long edges found. Kept the original lines.'
        : hiddenLayers.includes('Edges')
          ? 'Edges are hidden in Drawing layers.'
          : edgeCount.toLocaleString('en') + ' traced strokes. Inspect them in Drawing layers.';
  $('formInfo').textContent =
    !settings.form || settings.form === 'off'
      ? 'Try a close view of hands or one upright cup.'
      : !art.formPass
        ? 'Preserve expression paused form shading.'
        : art.formPass.kind === 'hands'
          ? art.formPass.adjusted
            ? 'Softer pressure on ' +
              art.formPass.adjusted.toLocaleString('en') +
              ' strokes. Check the nails and finger gaps.'
            : 'No eligible hand shading. Kept the original pressure.'
          : art.formPass.relocated
            ? art.formPass.relocated.toLocaleString('en') +
              ' strokes moved to the vessel. Check the lip and handle.'
            : art.formPass.adjusted
              ? 'Lightened existing strokes around the vessel. No strokes moved.'
              : 'No clear pale vessel. Drawing unchanged.';
  $('emphasisInfo').textContent = !settings.emphasis
    ? 'Soften the surroundings and vary line weight around one subject.'
    : art.emphasized === undefined
      ? 'No reliable face for Preserve expression. Emphasis skipped.'
      : 'The full photo is still here. Check the eyes and the edge of the jaw against Original.';
  $('patternInfo').textContent = !settings.pattern
    ? 'Lighten repeating marks on brickwork, screens and shutters.'
    : !art.patterned
      ? 'No clear wall pattern behind a subject. Drawing unchanged.'
      : art.patterned.toLocaleString('en') +
        ' strokes lightened. ' +
        (passes.some((layer) => layer.name === 'Spokes')
          ? hiddenLayers.includes('Spokes')
            ? 'Spokes are hidden in Drawing layers.'
            : 'Check Spokes in Drawing layers.'
          : 'Check the fine details against the background.');
  $('quietInfo').textContent = !settings.quiet
    ? 'Fade ink around one animal without cropping the photo.'
    : art.foreground === undefined
      ? 'Uncertain boundary. Drawing unchanged. Try a different focus or reach.'
      : 'Estimated subject area · ' +
        Math.round(art.foreground * 100) +
        '% of the photo.' +
        (settings.quiet > 0.67
          ? ' Check the ears, nose and eyes. Lower the strength if they fade.'
          : '');
  const edgeActive =
    settings.fringe && settings.scene && settings.quiet && settings.subject === 'animal';
  $('fringeInfo').textContent = !edgeActive
    ? 'Define light tufts along the silhouette.'
    : !art.paleEdges
      ? 'No reliable light edge. Kept the original lines.'
      : 'Adjust the new tips in Flyaways.';
  $('breakersInfo').textContent = !settings.breakers
    ? 'Shorten long strokes across foam, even without a horizon.'
    : !art.breakers
      ? 'No clear breaking wave. Kept the existing strokes.'
      : art.breakers.toLocaleString('en') +
        (art.breakers === 1 ? ' stroke shortened' : ' strokes shortened') +
        ' near the surf. Check the foam and reflections.';
  $('coastInfo').textContent = !settings.coast
    ? 'Let the sky breathe and follow the ripples on open water.'
    : !art.seascape
      ? 'No clear horizon. Kept the original lines.'
      : 'Horizon near ' +
        Math.round(art.seascape.level * 100) +
        '% of the photo height. Check distant details.';
  const portraitPass = passes.some((layer) => layer.name === 'Coat');
  const strandTip = portraitPass
    ? 'Coat and Accents are in Drawing layers. Check the ears, nose and eyes before saving.'
    : settings.subject === 'animal' && settings.autoFrame && !art.isolated
      ? 'Kept the full photo. Try Portrait and adjust focus if needed.'
      : 'Follow the direction of the fur or hair.';
  $('coatInfo').textContent = !settings.coat
    ? strandTip
    : fibers
      ? fibers.toLocaleString('en') + ' added strokes. Adjust them in Drawing layers.'
      : 'No reliable strands found. Kept the original lines.';
  $('surfaceInfo').textContent =
    art.materialConfidence === undefined
      ? 'Adjust strokes to local texture and light.'
      : 'Texture confidence · ' + Math.round(100 * art.materialConfidence) + '%';
  const labels: Record<string, string> = {
    skin: 'soft hatching',
    fur: 'bundles',
    metal: 'glints',
    glass: 'highlight gaps',
    wood: 'grain lines',
    fabric: 'folds',
    water: 'ripples',
    stone: 'short grain',
    leaves: 'leaf groups',
  };
  const threshold = Math.max(1, (last?.art.count ?? art.count) * 0.012);
  const responses = Object.entries(art.materialUse ?? {})
    .filter(([, n]) => n > threshold)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => labels[name]);
  $('materialInfo').textContent = !settings.surfaceLines
    ? 'Use different marks for smooth, grainy and reflective areas.'
    : art.subject === 'person' && !art.materialUse
      ? 'No reliable face pattern. Kept pressure-only adjustments.'
      : responses.length
        ? 'Strongest responses · ' + responses.join(', ')
        : 'No strong response. Subtle or unchanged strokes.';
  $('stats').textContent =
    art.count.toLocaleString('en') +
    ' strokes · ' +
    (art.isolated ? 'Portrait' : 'Full photo') +
    ' · ' +
    art.subject +
    (art.nib === 'colored pencil' ? ' · colored pencil' : '');
  const ratio = 4800 / Math.max(art.w, art.h);
  $('metadata').textContent =
    'PNG ' + Math.round(art.w * ratio) + ' × ' + Math.round(art.h * ratio) + ' px · vector SVG';
}
let last: { input: Photo; settings: Options; art: Sketch } | undefined;
$('cancel').onclick = () => {
  clearTimeout(timer);
  stopWorker();
  $('busy').hidden = true;
  if (last && last.input === input) {
    settings = { ...last.settings };
    for (const [id] of ranges) {
      $(id).value = String(Math.round(settings[id] * 100));
      $(id + 'Value').textContent = $(id).value + '%';
    }
    render();
  } else {
    $('stats').textContent = 'Cancelled. Change a setting or reset to draw again.';
    $('picture').width = 1;
  }
};
function render(delay = 0) {
  adjustments.cancel();
  updateSubjectTips();
  media.sync(settings);
  pencilSet.value = settings.pencilSet ?? 'original';
  colorIntensity.value = String(Math.round((settings.colorIntensity ?? 1) * 100));
  $('colorIntensityValue').textContent = colorIntensity.value + '%';
  $('mixNote').textContent =
    pencilSet.value === 'original'
      ? 'Classic mixes of one or two pencils.'
      : 'Mix up to three pencils by perceived color.';
  inks.medium(settings.instrument === 'colored pencil');
  natural.checked = !!settings.natural;
  $('naturalPanel').hidden =
    ['stipple', 'continuous'].includes(settings.style) ||
    settings.instrument === 'dry ballpoint' ||
    settings.instrument === 'colored pencil';
  $('tipInfo').textContent = nibDescriptions[settings.instrument];
  adaptive.checked = !!settings.adaptive;
  surfaceLines.checked = !!settings.surfaceLines;
  $('surfacePanel').hidden =
    !settings.adaptive || !['realistic', 'fine hatching'].includes(settings.style);
  expression.checked = !!settings.expression;
  lightTones.checked = !!settings.lightTones;
  lightTones.disabled = settings.subject === 'person' && expression.checked;
  $('lightTonesPanel').hidden =
    !(
      settings.subject === 'person' ||
      (settings.subject === 'auto' && last?.input === input && last?.art.subject === 'person')
    ) || !['realistic', 'fine hatching'].includes(settings.style);
  const landscape =
    settings.subject === 'landscape' && ['realistic', 'fine hatching'].includes(settings.style);
  contours.checked = !!settings.contours;
  $('contourPanel').hidden = !['realistic', 'fine hatching'].includes(settings.style);
  crossing.value = String(settings.crossing ?? 0);
  $('crossingPanel').hidden = $('contourPanel').hidden;
  const showPaper =
    settings.instrument === 'colored pencil' ||
    (settings.instrument === 'graphite' && settings.natural);
  $('pencilSurfacePanel').hidden = !showPaper || $('contourPanel').hidden;
  pencilSurface.value = settings.pencilSurface ?? 'off';
  pencilSurface.disabled = settings.subject === 'person' && expression.checked;
  $('pencilSurfaceInfo').textContent = pencilSurface.disabled
    ? 'Preserve expression keeps the original paper.'
    : pencilSurface.value === 'open'
      ? 'Leave small gaps where the pencil barely touches.'
      : pencilSurface.value === 'polished'
        ? 'Smooth the grain as each layer presses down.'
        : 'Compare paper finishes at high zoom.';
  form.value = settings.form ?? 'off';
  $('formPanel').hidden =
    !settings.scene || settings.instrument !== 'ballpoint' || $('contourPanel').hidden;
  const emphasis =
    settings.subject === 'person' &&
    !$('contourPanel').hidden &&
    ['ballpoint', 'colored pencil'].includes(settings.instrument);
  $('showEmphasis').hidden = !emphasis || settings.scene;
  $('emphasisPanel').hidden = !emphasis || !settings.scene;
  $('emphasis').value = String(Math.round(100 * (settings.emphasis ?? 0)));
  $('emphasisValue').textContent = $('emphasis').value + '%';
  $('aimEmphasis').hidden = !settings.emphasis;
  const patterned =
    ['architecture', 'vehicle', 'objects'].includes(settings.subject) && !$('contourPanel').hidden;
  $('showWall').hidden = !patterned || settings.scene;
  $('patternPanel').hidden = !patterned || !settings.scene;
  $('pattern').value = String(Math.round(100 * (settings.pattern ?? 0)));
  $('patternValue').textContent = $('pattern').value + '%';
  breakers.checked = !!settings.breakers;
  coast.checked = !!settings.coast;
  $('coastPanel').hidden = !landscape || !settings.scene;
  $('showSea').hidden = !landscape || settings.scene;
  coat.checked = !!settings.coat;
  fringe.checked = !!settings.fringe;
  $('fringePanel').hidden = !settings.quiet || !['realistic', 'fine hatching'].includes(settings.style);
  const animal = settings.subject === 'animal' && settings.style !== 'continuous';
  $('keepFrame').hidden = !animal || settings.scene;
  $('backgroundPanel').hidden = !animal || !settings.scene;
  $('quiet').value = String(Math.round(100 * (settings.quiet ?? 0)));
  $('setSubject').hidden = !settings.quiet;
  $('quietValue').textContent = $('quiet').value + '%';
  $('coatPanel').hidden =
    !['person', 'animal'].includes(settings.subject) ||
    !['realistic', 'fine hatching'].includes(settings.style);
  $('expressionPanel').hidden = settings.subject !== 'person' || settings.style === 'continuous';
  for (const key of controls) ($(key) as HTMLSelectElement).value = settings[key];
  clearTimeout(timer);
  if (busy) stopWorker();
  group('scenes', 'scene', settings.autoFrame ? 2 : settings.scene ? 1 : 0);
  $('focus').hidden = settings.scene;
  if (last?.input !== input) last = undefined;
  const hit = cache.get(settings);
  if (input && hit) last = { input, settings: { ...settings }, art: hit };
  if (last && (hit || JSON.stringify(last.settings) === JSON.stringify(settings))) {
    art = compose(last.art);
    preview();
    $('busy').hidden = true;
    exporting(false);
    return;
  }
  replay();
  $('stats').textContent = 'Drawing…';
  $('stage').textContent = 'Preparing photo';
  $('busy').classList.remove('withDraft');
  $('busy').hidden = false;
  $('metadata').textContent = '';
  art = null;
  exporting(false);
  const fail = (message: string) => {
    $('busy').hidden = true;
    $('stats').textContent = 'Try a different photo or framing.';
    $('picture').width = 1;
    notice(message);
    stopWorker();
  };
  timer = setTimeout(() => {
    try {
      worker ??= new DrawingWorker();
      busy = true;
      const active = worker;
      worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if (active !== worker) return;
        if ('draft' in data) {
          paint($('picture'), compose(data.draft), 1050, color);
          $('busy').classList.add('withDraft');
          return;
        }
        if ('stage' in data) {
          $('stage').textContent =
            ($('busy').classList.contains('withDraft') ? 'Preview · ' : '') + data.stage;
          return;
        }
        if ('error' in data) {
          fail(data.error);
          return;
        }
        art = data.art;
        if (input) last = { input, settings: { ...settings }, art };
        cache.set(settings, art);
        art = compose(art);
        busy = false;
        try {
          preview();
        } catch {
          fail('Could not display the drawing.');
          return;
        }
        $('busy').hidden = true;
        exporting(false);
        if (!settings.autoFrame && !settings.scene && !art.isolated)
          notice('Showing the full photo. Try a different focus point.');
      };
      worker.onerror = () =>
        active === worker && fail('Could not draw this image. Try a smaller photo.');
      if (!input) return;
      const { pixels, w, h } = input;
      worker.postMessage({ pixels, w, h, options: settings });
    } catch {
      fail('Could not start the drawing worker. Try a different browser.');
    }
  }, delay);
}
const aim = focusDialog((params) => {
  Object.assign(settings, params, { autoFrame: false });
  show('results', 'auto');
  render();
});
$('showSea').onclick = () => {
  document.querySelector<HTMLButtonElement>('#scenes [data-scene="1"]')!.click();
  coast.focus();
};
$('showEmphasis').onclick = () => {
  settings.scene = true;
  settings.autoFrame = false;
  render();
  $('emphasis').focus();
};
$('emphasis').oninput = () => {
  settings.emphasis = Number($('emphasis').value) / 100;
  render(260);
};
$('aimEmphasis').onclick = () => aim({ ...settings, scene: false }, input ?? undefined);
$('showWall').onclick = () => {
  settings.scene = true;
  settings.autoFrame = false;
  render();
  $('pattern').focus();
};
$('pattern').oninput = () => {
  settings.pattern = Number($('pattern').value) / 100;
  render(260);
};
$('keepFrame').onclick = () => {
  settings.scene = true;
  settings.autoFrame = false;
  render();
  $('quiet').focus();
};
$('quiet').oninput = () => {
  settings.quiet = Number($('quiet').value) / 100;
  render(260);
};
$('focus').onclick = $('setSubject').onclick = () => aim(settings, input ?? undefined);
function download(blob: Blob, ext: string, base: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = base + ' - Hachurama.' + ext;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function raster(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('PNG'))), 'image/png'),
  );
}
async function save(ext: 'png' | 'svg' | 'json') {
  if (!art || locked || !input) return;
  const snapshot = art,
    gesture = pens.value,
    penAmount = gesture ? pens.amount : undefined,
    hidden = hiddenLayers,
    mix = balance.get(),
    edits = adjustments.get(),
    params = { ...settings, color },
    record = input;
  exporting(true);
  const b = $(ext === 'json' ? 'parameters' : ext),
    label = b.innerHTML;
  b.textContent = 'Saving…';
  try {
    await new Promise((resolve) => setTimeout(resolve, 35));
    let blob;
    if (ext === 'png') {
      const c = document.createElement('canvas');
      paint(c, snapshot, 4800, params.color);
      blob = await raster(c);
      c.width = c.height = 1;
    } else if (ext === 'svg')
      blob = new Blob([svg(snapshot, params.color, ($('exact') as HTMLInputElement).checked)], {
        type: 'image/svg+xml',
      });
    else {
      const meta = {
        version: 3,
        gesture,
        penAmount,
        hidden,
        balance: mix,
        edits,
        original: [record.W, record.H],
        analysis: [record.w, record.h],
        settings: { ...params, profileVersion },
        subject: snapshot.subject,
        iterations: snapshot.iterations,
        analysisSide: Math.max(snapshot.w, snapshot.h) - 2 * snapshot.margin,
        completedPasses: Math.max(0, snapshot.iterations.length - 1),
        isolated: snapshot.isolated,
        box: snapshot.box,
        strokes: snapshot.count,
      };
      blob = new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' });
    }
    download(blob, ext, record.base);
  } catch {
    notice('Export failed. Try another format.');
  } finally {
    b.innerHTML = label;
    exporting(false);
  }
}
$('png').onclick = () => save('png');
$('svg').onclick = () => save('svg');
$('pdf').onclick = () => {
  if (!art || !input || locked) return;
  const base = input.base;
  const full = $('position').value === '1000' ? $('picture') : undefined;
  printDialog(art, color, full, (pdf) => download(pdf, 'pdf', base));
};
function openInk(layers = false) {
  if (!art || !input || locked) return;
  const base = input.base;
  const suffix = art.nib === 'colored pencil' ? ' - Colored pencil' : ' - Ink';
  inkDialog(art, color, layers, (blob, format) => download(blob, format, base + suffix));
}
$('exportInk').onclick = () => openInk();
$('exportLayers').onclick = () => openInk(true);
$('parameters').onclick = () => save('json');
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector<HTMLButtonElement>('.close')!.onclick = () => dialog.close();
  // A series contains unsaved results. Require a deliberate close.
  if (dialog.id === 'seriesDialog') continue;
  dialog.addEventListener('click', (e) => {
    const rect = dialog.getBoundingClientRect();
    if (
      e.target === dialog &&
      (e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom)
    )
      dialog.close();
  });
}
let zoom = 1;
function resizeZoom(value: number) {
  const c = $('zoomBody'),
    img = $('large');
  const rx = (c.scrollLeft + c.clientWidth / 2) / Math.max(c.scrollWidth, 1),
    ry = (c.scrollTop + c.clientHeight / 2) / Math.max(c.scrollHeight, 1);
  zoom = Math.max(1, Math.min(6, value));
  const scale = zoom * Math.min(c.clientWidth / img.naturalWidth, c.clientHeight / img.naturalHeight);
  img.style.width = img.naturalWidth * scale + 'px';
  img.style.height = img.naturalHeight * scale + 'px';
  c.scrollLeft = c.scrollWidth * rx - c.clientWidth / 2;
  c.scrollTop = c.scrollHeight * ry - c.clientHeight / 2;
  $('less').disabled = zoom <= 1;
  $('more').disabled = zoom >= 6;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-zoom]'))
  b.onclick = async () => {
    let src: HTMLCanvasElement | HTMLImageElement;
    if (b.dataset.zoom === 'edges') {
      if (!art) return;
      const outline = visibleLayers(
        art,
        layerNames.filter((layer) => layer !== 'Edges'),
      );
      if (!outline.count) return;
      src = document.createElement('canvas');
      paint(src, outline, 2200, color);
    } else src = $(b.dataset.zoom!) as HTMLCanvasElement | HTMLImageElement;
    if (src === $('picture') && !art) return;
    const large = $('large');
    large.alt = b.dataset.zoom === 'edges' ? 'Traced edges in isolation' : 'Enlarged preview';
    large.src = src instanceof HTMLCanvasElement ? src.toDataURL() : src.src;
    await large.decode();
    $('zoom').showModal();
    resizeZoom(1);
  };
$('more').onclick = () => resizeZoom(zoom * 1.5);
$('less').onclick = () => resizeZoom(zoom / 1.5);
$('large').onclick = () => resizeZoom(zoom === 1 ? 2 : 1);
window.addEventListener('resize', () => {
  if ($('zoom').open) resizeZoom(zoom);
});

$('try').onclick = async () => {
  const img = $('examplePhoto');
  const source = img.src;
  try {
    await img.decode();
  } catch {
    if (img.src === source) notice('Could not open that sample. Try choosing a photo.');
    return;
  }
  if (source !== img.src || working()) return;
  const file = media.subject === 'animal' ? 'Spitz.png' : 'Chelsea.png';
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext('2d')!.drawImage(img, 0, 0);
  const png = await raster(c);
  if (source === img.src && !working()) await openFile(new File([png], file, { type: 'image/png' }));
};
