import type { Subject } from './engine/profiles.ts';

// These notes describe observable trade-offs in the studio. They neither
// change drawing options nor make a second guess at the image content.
const suggestions: Record<Subject, string> = {
  universal:
    'Start here for mixed scenes. Pin the drawing before trying another subject so you can check what changed.',
  person:
    'For hands, try Ballpoint and Full photo for Form shading. For one front-facing face, try Preserve expression. For a busy background, use Full photo and increase Portrait emphasis. Check the eyelids and lips in Compare details.',
  animal:
    'Try a centered portrait in Ballpoint or Colored pencil. Check the muzzle, ears and eyes. Use Full photo for a whole animal, a group or a wider scene.',
  landscape:
    'Use Full photo to try Breaking waves near foam. With a level horizon, try Sea and sky for the open water.',
  vehicle:
    'Check wheel rims and reflections. Use Full photo to soften a repeating wall behind the vehicle. Connected edges can darken gaps around chrome.',
  architecture:
    'Use Connected edges for long joints and cables. Inspect small gaps where windows meet the frame. Keep wall patterns at full strength when they are the subject.',
  objects:
    'Try Ballpoint and Full photo for Form shading on a pale cup. Check openings, bright rims and small inscriptions. Use Full photo to soften wall patterns. Compare Universal if narrow spaces fill with ink.',
  food: 'Inspect pale ingredients and the surface underneath. Use a light touch with crosshatching on glossy areas.',
  botanical:
    'Check overlapping petals and leaf veins. Pin a Universal drawing first if the background is dark.',
};
const title = (s: Subject) => s[0].toUpperCase() + s.slice(1);
export function subjectTips(selected: Subject | 'auto', resolved?: Subject) {
  if (selected !== 'auto') return { caption: title(selected) + ' tips', note: suggestions[selected] };
  const caption = resolved ? 'Auto chose ' + title(resolved) : 'How Auto chooses';
  const note =
    resolved && resolved !== 'universal'
      ? suggestions[resolved]
      : 'Auto looks for a few patterns in color, edges and texture. It keeps Universal when no pattern wins.';
  return {
    caption,
    note:
      note +
      ' Choose the subject yourself for portraits, pets and blue objects that could be mistaken for sky.',
  };
}
