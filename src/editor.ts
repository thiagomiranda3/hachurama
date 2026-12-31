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
  function sync() {
    history.textContent = marks.length + ' edits';
    undo.disabled = clear.disabled = marks.length === 0;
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
    marks = [
      ...marks,
      {
        tool: select.value as Mark['tool'],
        radius: Number(radius.value) / 100,
        amount: Number(strength.value) / 100,
        path: controls,
      },
    ];
    sync();
    update();
  };
  undo.onclick = () => {
    marks = marks.slice(0, -1);
    sync();
    update();
  };
  clear.onclick = () => {
    marks = [];
    sync();
    update();
  };
  sync();
  return {
    get: () => marks,
    set: (value: Mark[]) => {
      marks = value;
      sync();
      active.checked = false;
      canvas.classList.remove('editing');
    },
  };
}
