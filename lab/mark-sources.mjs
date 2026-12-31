// Each line is a visible centerline segment and a search radius in source pixels.
// These measurements stay in the lab. They are never paths in a drawing.
export const marks = [
  {
    id: 'vellum',
    license: 'CC0 1.0 · Glrx',
    source: 'https://commons.wikimedia.org/wiki/File:Lines_on_Vellum_600dpi.png',
    file: '.local/Lines_on_Vellum_600dpi.png',
    digest: '808bf82fa9aac6e6548190e1172b349e8d90b8d08730971346686401e92a171e',
    dpi: 600,
    samples: {
      fountain: [
        [350, 150, 1270, 150, 26],
        [350, 204, 1270, 196, 24],
        [350, 269, 1270, 262, 24],
      ],
      gel: [
        [350, 455, 1270, 447, 24],
        [350, 513, 1270, 506, 22],
        [350, 556, 1270, 569, 21],
      ],
      graphite: [
        [350, 711, 1270, 726, 22],
        [350, 763, 1270, 784, 20],
        [350, 804, 1270, 824, 19],
      ],
    },
  },
  {
    id: 'feathering',
    license: 'CC0 1.0 · Northwalker',
    source:
      'https://commons.wikimedia.org/wiki/File:Fountain_pen_ink_Feathering_example_with_Levenger_Cobalt_Blue_Ink.jpg',
    file: '.local/Fountain_pen_ink_Feathering_example_with_Levenger_Cobalt_Blue_Ink.jpg',
    digest: '96628fa9157dd01669b2f3e6e20d97f9a36d914befa321f929ab88cd1d33bdce',
    samples: { fountain: [[322, 251, 326, 185, 33]] },
  },
  {
    id: 'fineliner',
    license: 'CC0 1.0 · Mikael Myyrä',
    source: 'https://molentum.me/gallery/2026/sketch-dump/',
    image: 'https://molentum.me/gallery/2026/sketch-dump/portrait_1.jpg',
    file: '.local/fineliner-portrait.jpg',
    digest: '398db0cf6212f2545e5fd0ff4e22c50aa917e214a39ce229d941ad9cf49ae84a',
    samples: {
      fineliner: [
        [1560, 2334, 1644, 2375, 12],
        [1367, 2437, 1440, 2470, 8],
      ],
    },
  },
  {
    id: 'india',
    license: 'Public domain · Antoine Borel, National Gallery of Art',
    source: 'https://www.nga.gov/artworks/1862-le-mari-confident',
    image: 'https://api.nga.gov/iiif/e0cd90a6-b764-421c-8c1b-f367daf91951/full/full/0/default.jpg',
    file: '.local/india-borel.jpg',
    digest: 'a0974ac1fa41f4e026423d87c4a9ffc98a2de6807fa5c66397989e09097e0a59',
    samples: {
      'india ink': [
        [285, 3289, 284, 3521, 20],
        [402, 3261, 838, 3255, 13],
        [320, 3568, 830, 3563, 24],
      ],
    },
  },
  {
    id: 'blue-biro',
    license: 'Public domain · Max Naylor',
    source: 'https://commons.wikimedia.org/wiki/File:Handwriting.png',
    file: '.local/Handwriting.png',
    digest: 'ce444e9bfec22a40e8d5744edbceff655014510c9a512906e5729ae80763a47f',
    samples: {
      'blue ballpoint': [
        [191, 266, 187, 295, 8],
        [79, 91, 86, 65, 9],
        [475, 126, 470, 152, 9],
      ],
    },
  },
  {
    id: 'dark-biro',
    license: 'Public domain · Fyrius',
    source: 'https://commons.wikimedia.org/wiki/File:Drawing_of_a_jian_sword.JPG',
    file: '.local/Drawing_of_a_jian_sword.JPG',
    digest: '85c869b5c929b4e8994745c93f6762f5f0cae028d6ee355ccdedca94ae14f1f6',
    samples: {
      'black ballpoint': [
        [303, 82, 303, 254, 5],
        [114, 565, 112, 652, 9],
        [154, 566, 152, 651, 5],
      ],
    },
  },
];
