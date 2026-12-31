// Drawings used for capture and descriptor validation. Keep every holdout
// independent of adjustments to either the correction or the transfer curves.
const artist = 'CC0 1.0 · PVRMurty1944';
function sheet(id, name, digest, role) {
  return {
    id,
    digest,
    role,
    file: '.local/' + name,
    license: artist,
    source: 'https://commons.wikimedia.org/wiki/File:' + name,
  };
}

export const sheets = [
  sheet(
    'embrace',
    'Couple_pen_and_ink_-_line_drawing.jpg',
    '1acbdf1907d85413f90dfd0826abb67663f8f360b9bf90b9719f4352e3d55105',
    'development',
  ),
  sheet(
    'stride',
    'Walking_man_-_pen_and_ink_sketch.jpg',
    '166360a11b249c97f3fea9cf1e0b6ed750972660cd9544db6930bf3b8ef1241b',
    'holdout',
  ),
  sheet(
    'waiting',
    'Indian_woman_in_wait_-_pen_sketch_created_by_me.jpg',
    '94eda4bc38f0058fc843c68f327571a8df49a7812a1e14058e8be16f365a6d69',
    'holdout',
  ),
];
