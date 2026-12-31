// Additional measurement windows for existing CC0 studies. These are
// in the same coordinate system as their approved ink underdrawings.
export const shapeWindows = {
  knuckles: {
    crease: [193, 92, 134, 149],
    wrinkles: [372, 112, 154, 183],
    shadow: [76, 109, 142, 131],
    edge: [214, 301, 118, 86],
    ground: [26, 214, 47, 57],
  },
  hand: {
    crease: [125, 188, 125, 77],
    gap: [177, 112, 34, 167],
    nail: [215, 56, 56, 58],
    skin: [93, 334, 157, 112],
    thumb: [275, 333, 116, 105],
    background: [343, 205, 81, 116],
  },
  clasp: {
    far: [412, 55, 109, 231],
    finger: [316, 114, 136, 130],
    light: [142, 123, 91, 136],
    knuckle: [263, 158, 79, 156],
    nail: [320, 82, 64, 56],
    wrist: [63, 268, 120, 72],
    ground: [5, 10, 107, 128],
  },
  saucer: {
    wall: [168, 191, 196, 138],
    edge: [363, 236, 76, 159],
    rim: [145, 112, 247, 57],
    gap: [49, 133, 91, 112],
    foot: [174, 351, 215, 64],
    spoon: [422, 255, 70, 54],
    shine: [249, 138, 90, 28],
  },
  squall: {
    sky: [22, 14, 488, 212],
    cloud: [402, 73, 141, 102],
    ground: [28, 362, 316, 45],
    sea: [68, 266, 410, 78],
  },
};
export const registerShapes = (catalog) =>
  catalog.map((s) => (shapeWindows[s.id] ? { ...s, windows: shapeWindows[s.id] } : s));
