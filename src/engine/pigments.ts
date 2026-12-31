// A finite set, shared by the studio, vector writers and replay. Index 3 is
// reserved for paper recovery in every drawing. It is never a pencil.
export const pencils = [
  ['Burnt umber', '#542b21'],
  ['Blue grey', '#52647e'],
  ['Carbon', '#18151d'],
  ['Paper', '#ffffff'],
  ['Cream', '#ffde92'],
  ['Sun yellow', '#ffcc09'],
  ['Tangerine', '#f67313'],
  ['Vermilion', '#ec3320'],
  ['Carmine', '#ad113a'],
  ['Rose', '#e44589'],
  ['Violet', '#783b99'],
  ['Indigo', '#1a2860'],
  ['Ultramarine', '#244db2'],
  ['Sky blue', '#238fdb'],
  ['Turquoise', '#099caa'],
  ['Pine', '#0c5048'],
  ['Leaf green', '#38803c'],
  ['Lime', '#a2bd33'],
  ['Olive', '#78712a'],
  ['Gold ochre', '#d28c21'],
  ['Terracotta', '#b84629'],
  ['Walnut', '#8a4a28'],
  ['Sienna', '#d7804e'],
  ['Peach', '#ffa886'],
  ['Warm grey', '#938984'],
] as const;

export const pencilColors = (paper: string) => pencils.map(([, hex], i) => (i === 3 ? paper : hex));
