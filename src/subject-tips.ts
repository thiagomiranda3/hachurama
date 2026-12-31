import type { Subject } from './engine/profiles.ts';

// These notes describe observable trade-offs in the studio. They neither
// change drawing options nor make a second guess at the image content.
const suggestions: Record<Subject, string> = {
  universal:
    'Start here for mixed scenes. Pin the drawing before trying another subject so you can check what changed.',
  person:
    'For one front-facing face, try Preserve expression. If a closed lip looks white, try Light color shading separately. Check the eyelids, catchlights and lips in Compare details.',
  animal:
    'Try Fur and hair detail for a coat. Raise Quiet background slowly in Full photo. Check the ears, muzzle and eyes before saving.',
  landscape:
    'Look at the direction of water and the distant shore. Sea and sky works best in Full photo with a level horizon.',
  vehicle:
    'Check wheel rims and reflections. Connected edges can clarify the outline or darken the gaps around chrome.',
  architecture:
    'Use Connected edges for long joints and cables. Inspect small gaps where windows meet the frame.',
  objects:
    'Check openings, bright rims and small inscriptions. Compare Universal if narrow spaces fill with ink.',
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
