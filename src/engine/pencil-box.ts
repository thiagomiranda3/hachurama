// Pencil labels are descriptive. The RGB values define this digital set.
// Keep the standard indexes stable, including the paper in slot three.
import { pencils } from './pigments.ts';
import { chromaHex } from './perceptual.ts';
export const pencilSets = ['original', 'compact', 'studio', 'extended'] as const;
export type PencilSet = (typeof pencilSets)[number];
export type BoxChoice = { pencilSet?: PencilSet; colorIntensity?: number };
type Swatch = readonly [string, string];
const compact = [0, 1, 2, 3, 5, 7, 9, 12, 14, 16, 22, 23, 24].map((i) => pencils[i]);
const extended: readonly Swatch[] = [
  ...pencils,
  ['Ivory', '#fff2c7'],
  ['Lemon', '#ffe72e'],
  ['Amber', '#ffa117'],
  ['Coral', '#ff765d'],
  ['Scarlet', '#f00b18'],
  ['Crimson', '#970c27'],
  ['Garnet', '#540c24'],
  ['Blush', '#f5b1b3'],
  ['Bordeaux', '#72284d'],
  ['Mauve', '#9b6589'],
  ['Lilac', '#bea5ee'],
  ['Cobalt', '#1936e2'],
  ['Ice blue', '#a5d8f7'],
  ['Lagoon', '#02bada'],
  ['Aqua', '#4addbf'],
  ['Deep teal', '#015679'],
  ['Emerald', '#038969'],
  ['Grass', '#60b23a'],
  ['Moss', '#46522e'],
  ['Oat', '#d4b18b'],
  ['Chestnut', '#ac6e56'],
  ['Soft grey', '#bfbfbf'],
  ['Slate', '#696969'],
  ['Charcoal', '#222222'],
];
export function pencilBox(set: PencilSet = 'original'): readonly Swatch[] {
  return set === 'compact' ? compact : set === 'extended' ? extended : pencils;
}
export function pencilTones(paper: string, { pencilSet, colorIntensity = 1 }: BoxChoice = {}) {
  return pencilBox(pencilSet).map(([, hex], i) =>
    i === 3 ? paper : colorIntensity === 1 ? hex : chromaHex(hex, colorIntensity),
  );
}
