import { tools, type Mark } from './engine/edits.ts';
export function editor(canvas: HTMLCanvasElement, update: () => void) {
  const select = document.querySelector<HTMLSelectElement>('#brush')!;
  const radius = document.querySelector<HTMLInputElement>('#radius')!;
  const strength = document.querySelector<HTMLInputElement>('#strength')!;
  const undo = document.querySelector<HTMLButtonElement>('#undo')!;
  const clear = document.querySelector<HTMLButtonElement>('#clear')!;
  const history = document.querySelector<HTMLElement>('#interventions')!;
  const active = document.querySelector<HTMLInputElement>('#editing')!;
  let marks: Mark[] = [];
  for (const tool of tools) select.add(new Option(tool[0].toUpperCase() + tool.slice(1), tool));
  const handles = document.querySelector<HTMLElement>('#handles')!;
  const curve = document.querySelector<HTMLCanvasElement>('#curve')!;
  let handle = -1,
    previous: Mark[][] = [];
  const selected = () => marks.map((m) => m.tool).lastIndexOf('contour');
  function store(next: Mark[]) {
    previous.push(marks);
    if (previous.length > 100) previous.shift();
    marks = next;
    sync();
    update();
  }
  function move(e: PointerEvent) {
    const bounds = curve.getBoundingClientRect();
    return [(e.clientX - bounds.left) / bounds.width, (e.clientY - bounds.top) / bounds.height].map(
      (v) => Math.max(0, Math.min(1, v)),
    );
  }
  curve.onpointerdown = (e) => {
    const index = selected();
    if (index < 0) return;
    const p = marks[index].path,
      [x, y] = move(e);
    let min = Infinity;
    for (let k = 0; k < 8; k += 2) {
      const d = Math.hypot(p[k] - x, p[k + 1] - y);
      if (d < min) {
        handle = k;
        min = d;
      }
    }
    curve.setPointerCapture(e.pointerId);
    previous.push(marks);
  };
  curve.onpointermove = (e) => {
    if (handle < 0 || !curve.hasPointerCapture(e.pointerId)) return;
    const index = selected(),
      path = [...marks[index].path];
    path.splice(handle, 2, ...move(e));
    marks = marks.map((m, i) => (i === index ? { ...m, path } : m));
    sync();
  };
  curve.onpointerup = curve.onpointercancel = () => {
    handle = -1;
    update();
  };
  function sync() {
    handles.hidden = selected() < 0;
    if (!handles.hidden) {
      const ctx = curve.getContext('2d')!,
        p = marks[selected()].path.map((v, i) => v * (i % 2 ? curve.height : curve.width));
      ctx.clearRect(0, 0, curve.width, curve.height);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(p[2], p[3]);
      ctx.moveTo(p[4], p[5]);
      ctx.lineTo(p[6], p[7]);
      ctx.strokeStyle = '#939ab3';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.bezierCurveTo(p[2], p[3], p[4], p[5], p[6], p[7]);
      ctx.strokeStyle = '#122871';
      ctx.stroke();
      for (let j = 0; j < 8; j += 2) {
        ctx.fillStyle = j === 0 || j === 6 ? '#152674' : '#d47230';
        ctx.beginPath();
        ctx.arc(p[j], p[j + 1], 6, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    history.textContent = marks.length + ' edits';
    clear.disabled = marks.length === 0;
    undo.disabled = !previous.length && !marks.length;
  }
  function position(e: PointerEvent) {
    const bounds = canvas.getBoundingClientRect();
    const scale = Math.min(bounds.width / canvas.width, bounds.height / canvas.height);
    return [
      0.5 + (e.clientX - bounds.left - bounds.width / 2) / (scale * canvas.width),
      0.5 + (e.clientY - bounds.top - bounds.height / 2) / (scale * canvas.height),
    ].map((n) => Math.min(1, Math.max(0, n)));
  }
  let path: number[][] = [];
  active.onchange = () => {
    canvas.classList.toggle('editing', active.checked);
  };
  canvas.onpointerdown = (e) => {
    if (!active.checked || !e.isPrimary || marks.length >= 100) return;
    canvas.setPointerCapture(e.pointerId);
    path = [position(e)];
  };
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) path.push(position(e));
  };
  canvas.onpointerup = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId) || !path.length) return;
    path.push(position(e));
    const controls = [0, 1 / 3, 2 / 3, 1].flatMap((t) => path[Math.round(t * (path.length - 1))]);
    store([
      ...marks,
      {
        tool: select.value as Mark['tool'],
        radius: Number(radius.value) / 100,
        amount: Number(strength.value) / 100,
        path: controls,
      },
    ]);
  };
  undo.onclick = () => {
    marks = previous.pop() ?? marks.slice(0, -1);
    sync();
    update();
  };
  clear.onclick = () => {
    store([]);
  };
  sync();
  return {
    get: () => marks,
    set: (value: Mark[]) => {
      previous = [];
      marks = value;
      sync();
      active.checked = false;
      canvas.classList.remove('editing');
    },
  };
}
