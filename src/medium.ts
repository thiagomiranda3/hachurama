import { pencilBox, pencilTones } from './engine/pencil-box.ts';
import type { Options, Sketch } from './engine/types.ts';

const $ = (id: string) => document.getElementById(id)!;
const pencil = 'colored pencil';

export function mediumPanel(change: (item: Options['instrument']) => void) {
  const welcome = $('welcomeMedium').querySelectorAll('button');
  const tools = $('studioMedium').querySelectorAll('button');
  const image = $('exampleAuto') as HTMLImageElement;
  const photo = $('examplePhoto') as HTMLImageElement;
  const pet = $('petPortrait') as HTMLInputElement;
  pet.checked = new URL(location.href).searchParams.get('subject') === 'animal';
  const note = $('mediumNote').textContent;
  let selected = new URL(location.href).searchParams.get('medium') === 'pencil';
  let previous: Options['instrument'] = 'ballpoint';
  const active = (b: HTMLButtonElement, on: boolean) =>
    b.setAttribute('aria-pressed', String((b.dataset.medium === 'pencil') === on));

  function example() {
    for (const button of welcome) active(button, selected);
    const base = import.meta.env.BASE_URL;
    const name = pet.checked ? 'White spitz' : 'Chelsea';
    const author = pet.checked ? 'Joselodos' : 'Stefan van der Walt';
    const description = selected ? 'colored pencils' : 'blue ink';
    image.src = base + (pet.checked ? 'spitz-' : '') + (selected ? 'pencil' : 'ink') + '.webp';
    photo.src = base + (pet.checked ? 'spitz' : 'chelsea') + '.png';
    image.alt = name + ' drawn in ' + description;
    photo.alt = 'Original photo of ' + name;
    $('sampleName').textContent = name;
    $('sampleCredit').textContent = 'Photo by ' + author + ' · CC0';
    $('exampleCaption').textContent = selected ? 'Colored pencil drawing' : 'Pen drawing';
    $('mediumTitle').textContent = selected ? 'Photo to pencil' : 'Photo to ink';
    $('mediumNote').textContent = pet.checked
      ? 'Start with one pet near the center. Fine strokes follow the fur and bring out the eyes.'
      : selected
        ? 'Build up color with 24 pencils, from a light first pass to the finest details.'
        : note;
  }
  example();
  pet.onchange = () => {
    example();
    const url = new URL(location.href);
    if (pet.checked) url.searchParams.set('subject', 'animal');
    else url.searchParams.delete('subject');
    history.replaceState(history.state, '', url);
  };
  for (const button of welcome)
    button.onclick = () => {
      selected = button.dataset.medium === 'pencil';
      example();
      const url = new URL(location.href);
      if (selected) url.searchParams.set('medium', 'pencil');
      else url.searchParams.delete('medium');
      history.replaceState(history.state, '', url);
    };
  for (const button of tools)
    button.onclick = () => change(button.dataset.medium === 'pencil' ? pencil : previous);
  return {
    get subject(): Options['subject'] {
      return pet.checked ? 'animal' : 'universal';
    },
    get start(): Options['instrument'] {
      return selected ? pencil : 'ballpoint';
    },
    sync({ instrument, style }: Options) {
      const colored = instrument === pencil;
      if (!colored) previous = instrument;
      for (const b of tools) active(b, colored);
      tools[0].lastChild!.textContent = previous === 'graphite' ? 'Graphite' : 'Ink';
      $('inkCaption').hidden =
        $('colors').hidden =
        $('inkChoice').hidden =
        $('swapInk').hidden =
          colored;
      $('pencilBox').hidden = !colored;
      $('drawingCaption').textContent = colored
        ? 'Colored pencil drawing'
        : instrument === 'graphite'
          ? 'Graphite drawing'
          : 'Pen drawing';
      $('clearCaption').textContent = colored
        ? 'Transparent drawing & layers'
        : 'Transparent ink & layers';
      $('paperTitle').textContent = colored ? 'Paper color' : 'Custom ink and paper';
      $('paletteExample').classList.toggle('multicolor', colored);
      document.querySelector('label[for="ink"]')!.firstChild!.textContent = colored
        ? 'Pencil pressure'
        : 'Ink density';
      $('pencilNote').textContent = ['stipple', 'technical', 'minimal', 'continuous'].includes(style)
        ? 'This style colors individual marks. Choose Realistic for layered shading.'
        : 'Base, Color and Glaze can be switched off in Drawing layers.';
    },
    count(art: Sketch) {
      if (art.nib !== pencil) return;
      const pencils = pencilBox(art.pencilSet);
      const tones = pencilTones('#ffffff', art);
      const list = $('pencilNames'),
        bars = $('swatches');
      list.replaceChildren();
      bars.replaceChildren();
      bars.style.gridTemplateColumns =
        'repeat(' + Math.min(24, pencils.length - 1) + ', minmax(0,1fr))';
      const usage = new Float64Array(pencils.length),
        p = art.points;
      for (let i = 0; i < p.length; i += 11) {
        const index = p[i + 10];
        if (index !== 3)
          usage[index] += p[i + 9] * p[i + 8] * Math.hypot(p[i + 6] - p[i], p[i + 7] - p[i + 1]);
      }
      const peak = Math.max(1, ...usage),
        used = [];
      for (const [i, value] of usage.entries()) {
        if (i === 3) continue;
        const bar = document.createElement('span');
        bar.title = pencils[i][0];
        bar.style.backgroundColor = tones[i];
        bar.style.height = 6 + 19 * Math.sqrt(value / peak) + 'px';
        bar.style.opacity = value > 0 ? '1' : '.18';
        bars.append(bar);
        if (value > 0) {
          const li = document.createElement('li'),
            swatch = document.createElement('i');
          swatch.style.backgroundColor = tones[i];
          li.append(swatch, bar.title);
          li.title = tones[i];
          list.append(li);
          used.push(bar.title);
        }
      }
      $('pencilCount').textContent = used.length + ' of ' + (pencils.length - 1) + ' pencils in use';
      $('swatches').setAttribute(
        'aria-label',
        used.length ? used.join(', ') : 'No colored strokes visible',
      );
    },
  };
}
