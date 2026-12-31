import { choices } from './engine/profiles.ts';
import { labelFor } from './engine/colors.ts';
import { Series, seriesState, maxPhotos, order, type SeriesSize } from './engine/series.ts';
import { type Recipe } from './engine/settings.ts';
import { seriesPhoto } from './series-task.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const button = (id: string) => $<HTMLButtonElement>('series' + id);
const select = (id: string) => $<HTMLSelectElement>('series' + id);
const input = (id: string) => $<HTMLInputElement>('series' + id);

export function seriesDialog(
  base: Recipe,
  studio: boolean,
  initial: File[],
  save: (file: Blob, extension: string, title: string) => void,
) {
  const dialog = $<HTMLDialogElement>('seriesDialog');
  const subject = select('Subject'),
    quality = select('Quality'),
    frame = select('Frame'),
    size = select('Size');
  const protect = input('Protect'),
    pen = input('Pen'),
    recipe = input('Recipe'),
    picker = input('Files');
  const run = button('Run'),
    choose = button('Choose'),
    stop = button('Stop'),
    archive = button('Save');
  const list = $('seriesList'),
    status = $('seriesStatus'),
    meter = $<HTMLProgressElement>('seriesProgress');
  const fields = $<HTMLFieldSetElement>('seriesOptions');
  const session = new AbortController(),
    { signal } = session;
  const urls: string[] = [];
  let files: File[] = [];
  let series: Series<File> | undefined,
    state: Recipe | undefined,
    packing = false;
  const active = () => dialog.open && !signal.aborted;
  const rows: {
    label: HTMLElement;
    action: HTMLButtonElement;
    preview: HTMLImageElement;
    li: HTMLLIElement;
  }[] = [];
  function setOptions(el: HTMLSelectElement, values: readonly string[], selected: string) {
    el.replaceChildren(...values.map((v) => new Option(v.charAt(0).toUpperCase() + v.slice(1), v)));
    el.value = selected;
  }
  const { settings } = base;
  $('seriesSource').textContent = studio ? 'Current studio settings' : 'Studio defaults';
  $('seriesLook').textContent =
    [
      settings.style,
      settings.instrument,
      settings.finish,
      labelFor(base.color, settings.instrument, settings),
    ].join(' · ') + (base.hidden.length ? ' · ' + base.hidden.length + ' hidden layers' : '');
  setOptions(subject, choices.subject, settings.subject);
  setOptions(quality, choices.quality, settings.quality);
  frame.value = settings.autoFrame ? 'auto' : settings.scene ? 'full' : 'center';
  size.value = '2400';
  protect.checked = settings.subject === 'person' ? !!settings.expression : true;
  pen.checked = !!(base.gesture && base.keep);
  $('seriesPenChoice').hidden = !base.gesture;
  recipe.checked = false;
  function help() {
    $('seriesProtectChoice').hidden = subject.value !== 'person' || settings.style === 'continuous';
    $('seriesPrivacy').textContent =
      pen.checked && recipe.checked
        ? 'Settings include your pen measurements. Keep this archive private.'
        : 'The ZIP uses numbers instead of photo names.';
  }
  for (const node of [subject, pen, recipe]) node.addEventListener('change', help, { signal });
  help();
  function update() {
    if (!active()) return;
    const count = series?.entries.length ?? files.length;
    const pending = series?.pending ?? count,
      ready = series?.ready ?? 0,
      failed = series?.failures ?? 0;
    const busy = !!series?.busy;
    $('seriesEmpty').hidden = !!count;
    list.hidden = !count;
    $('seriesCount').textContent = count + ' / ' + maxPhotos + ' photos';
    choose.hidden = !!series;
    choose.disabled = count === maxPhotos;
    choose.textContent = count ? 'Add photos' : 'Choose photos';
    fields.disabled = !!series;
    recipe.disabled = packing;
    stop.hidden = !busy;
    stop.disabled = false;
    run.hidden = busy || (!pending && !!series);
    run.disabled = !pending || packing;
    run.textContent = series ? 'Resume' : 'Start drawing';
    archive.hidden = !ready || busy;
    archive.disabled = packing;
    archive.textContent = packing ? 'Packing…' : 'Save ZIP (' + ready + ')';
    meter.max = count || 1;
    meter.value = ready + failed;
    let message = 'Select photos to begin.';
    if (count && !series)
      message = 'Ready to draw ' + count + ' photo' + (count === 1 ? '' : 's') + '.';
    if (series) {
      const index = series.entries.findIndex((e) => e.status === 'drawing');
      message =
        busy && index !== -1
          ? 'Photo ' + (index + 1) + ' of ' + count + ' · ' + series.entries[index].message
          : ready +
            ' ready' +
            (failed ? ' · ' + failed + ' failed' : '') +
            (pending ? ' · ' + pending + ' remaining' : '');
    }
    status.textContent = message;
  }
  function refreshRows() {
    rows.length = 0;
    list.replaceChildren();
    for (const [i, file] of files.entries()) {
      const li = document.createElement('li');
      const preview = document.createElement('img');
      preview.hidden = true;
      preview.alt = '';
      const number = document.createElement('span');
      number.textContent = order(i);
      const text = document.createElement('div');
      const title = document.createElement('strong'),
        label = document.createElement('small');
      title.textContent = file.name;
      title.title = file.name;
      label.textContent = 'Waiting';
      text.append(title, label);
      const action = document.createElement('button');
      action.className = 'text';
      action.textContent = 'Remove';
      action.setAttribute('aria-label', 'Remove photo ' + (i + 1));
      action.onclick = () => {
        if (series) return;
        files.splice(i, 1);
        refreshRows();
        (rows[Math.min(i, rows.length - 1)]?.action ?? choose).focus();
      };
      li.append(number, preview, text, action);
      list.append(li);
      rows.push({ label, action, preview, li });
    }
    update();
  }
  function add(items: File[]) {
    if (series || !items.length) return;
    if (items.length + files.length > maxPhotos) {
      status.textContent = 'Choose up to ' + maxPhotos + ' photos in total. No files were added.';
      return;
    }
    files.push(...items);
    refreshRows();
  }
  choose.addEventListener('click', () => picker.click(), { signal });
  picker.addEventListener(
    'change',
    () => {
      const added = Array.from(picker.files ?? []);
      picker.value = '';
      add(added);
    },
    { signal },
  );
  dialog.addEventListener(
    'drop',
    (event) => {
      event.preventDefault();
      add(Array.from(event.dataTransfer?.files ?? []));
    },
    { signal },
  );
  function itemChanged(index: number) {
    if (!active() || !series) return;
    const row = rows[index],
      item = series.entries[index],
      result = item.output;
    row.li.dataset.state = item.status;
    row.label.textContent =
      item.message +
      (result?.protected === undefined
        ? ''
        : result.protected
          ? ' · Face protected'
          : ' · Protection paused');
    if (result) {
      const url = URL.createObjectURL(result.thumb);
      urls.push(url);
      row.preview.src = url;
      row.preview.hidden = false;
      row.action.hidden = false;
      row.action.textContent = 'PNG';
      row.action.setAttribute('aria-label', 'Save drawing ' + (index + 1));
      row.action.onclick = () => save(result.png, 'png', order(index));
    }
    update();
  }
  run.addEventListener(
    'click',
    async () => {
      if (!active() || series?.busy || packing) return;
      if (!series) {
        if (!files.length) return;
        state = seriesState(base, {
          subject: subject.value as typeof settings.subject,
          quality: quality.value as typeof settings.quality,
          frame: frame.value as 'full' | 'center' | 'auto',
          expression: protect.checked,
          includePen: pen.checked,
        });
        series = new Series(files);
        files = [];
        for (const row of rows) row.action.hidden = true;
      }
      const side = Number(size.value) as SeriesSize;
      await series.run(
        (file, abort, progress) => seriesPhoto(file, state!, side, abort, progress),
        itemChanged,
      );
      update();
    },
    { signal },
  );
  stop.addEventListener(
    'click',
    () => {
      stop.disabled = true;
      series?.stop();
    },
    { signal },
  );
  archive.addEventListener(
    'click',
    async () => {
      if (!series || packing || series.busy) return;
      packing = true;
      update();
      try {
        const packed = await series.zip(signal, recipe.checked ? state : undefined);
        if (active()) save(packed, 'zip', 'Series');
        packing = false;
        update();
      } catch {
        packing = false;
        update();
        if (active()) status.textContent = 'Could not pack the series. Use the individual PNG buttons.';
      }
    },
    { signal },
  );
  dialog.addEventListener(
    'close',
    () => {
      series?.stop();
      session.abort();
      for (const url of urls) URL.revokeObjectURL(url);
      rows.length = 0;
      list.replaceChildren();
      files = [];
      picker.value = '';
      series = undefined;
      state = undefined;
    },
    { once: true },
  );
  dialog.showModal();
  refreshRows();
  add(initial);
  initial = [];
}
