// Coordinates for the preview and print area are in millimeters from top left.
export const formats = {
  A5: [148, 210],
  A4: [210, 297],
  A3: [297, 420],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
  Square: [210, 210],
} as const;

export type PageSettings = {
  format: keyof typeof formats;
  orientation: 'auto' | 'portrait' | 'landscape';
  margin: number;
  fit: 'contain' | 'cover';
  position: number;
};
export const defaultPage: PageSettings = {
  format: 'A4',
  orientation: 'auto',
  margin: 10,
  fit: 'contain',
  position: 50,
};

type Size = { w: number; h: number };
export type Rect = Size & { x: number; y: number };
export type Page = Size & {
  drawing: Rect;
  visible: Rect;
  scale: number;
  trim: 'horizontal' | 'vertical' | null;
};
export const pointsPerMm = 72 / 25.4;
export function layout(source: Size, settings: PageSettings): Page {
  const { format, orientation, margin, fit, position } = settings;
  if (
    !Object.hasOwn(formats, format) ||
    !['auto', 'portrait', 'landscape'].includes(orientation) ||
    !['contain', 'cover'].includes(fit) ||
    !Number.isFinite(position) ||
    position < 0 ||
    position > 100 ||
    ![source.w, source.h].every((n) => Number.isSafeInteger(n) && n > 0)
  )
    throw Error('Invalid page settings.');
  const landscape = orientation === 'landscape' || (orientation === 'auto' && source.w > source.h);
  const [short, long] = formats[format];
  const w = landscape ? long : short,
    h = landscape ? short : long;
  if (!Number.isFinite(margin) || margin < 0 || margin > (short - 10) / 2)
    throw Error('Use a margin from 0 to ' + (short - 10) / 2 + ' mm.');
  const innerW = w - 2 * margin,
    innerH = h - 2 * margin;
  const scale = (fit === 'cover' ? Math.max : Math.min)(innerW / source.w, innerH / source.h);
  const dw = source.w * scale,
    dh = source.h * scale;
  const dx = innerW - dw,
    dy = innerH - dh;
  const drawing = {
    x: margin + dx * (dx < 0 ? position / 100 : 0.5),
    y: margin + dy * (dy < 0 ? position / 100 : 0.5),
    w: dw,
    h: dh,
  };
  const visible = {
    x: Math.max(margin, drawing.x),
    y: Math.max(margin, drawing.y),
    w: Math.min(dw, innerW),
    h: Math.min(dh, innerH),
  };
  const trim = dx < -1e-6 ? 'horizontal' : dy < -1e-6 ? 'vertical' : null;
  return { w, h, drawing, visible, scale, trim };
}
