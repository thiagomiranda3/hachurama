import { marks } from './mark-sources.mjs';

// The manuscript uses the median visible sheet width at 19 heights divided by
// its documented 23 5/8 inches. Never use the two JPEG density tags as a scale.
// The art reproduction uses the paper width and two corresponding landmarks
// for a cropped second reproduction. Both physical estimates are approximate.
const controls = [
  {
    id: 'engrossed0',
    file: '.local/calligraphy-0.jpg',
    license: 'Public domain, US National Archives via Wikimedia Commons',
    source: 'https://commons.wikimedia.org/wiki/File:Constitution_of_the_United_States,_page_1.jpg',
    image:
      'https://upload.wikimedia.org/wikipedia/commons/c/c7/Constitution_of_the_United_States_-_DPLA_-_9ca804144bd5965e992ae3528bc3c6a3_%28page_1%29.jpg',
    digest: '9fcd480b19f747db2b2a2df51343f5e62a76be8c17dadf7dfa697f2436690edf',
    ppm: 11.9218,
  },
  {
    id: 'engrossed1',
    file: '.local/calligraphy-1.jpg',
    license: 'Public domain, US National Archives via Wikimedia Commons',
    source: 'https://commons.wikimedia.org/wiki/File:Constitution_of_the_United_States,_page_1.jpg',
    image:
      'https://upload.wikimedia.org/wikipedia/commons/archive/c/c7/20161103065707%21Constitution_of_the_United_States_-_DPLA_-_9ca804144bd5965e992ae3528bc3c6a3_%28page_1%29.jpg',
    digest: '9c159ca9863f52ad038805e43c9e68ec24961ba5d7ac07b47e235fd442b3de1a',
    ppm: 5.126,
  },
  {
    id: 'hands-google',
    file: '.local/hands-google.jpg',
    license: 'Public domain, Albrecht Dürer, Albertina via Google Arts and Culture',
    source:
      'https://commons.wikimedia.org/wiki/File:Albrecht_D%C3%BCrer_-_Praying_Hands,_1508_-_Google_Art_Project.jpg',
    image:
      'https://upload.wikimedia.org/wikipedia/commons/6/63/Albrecht_D%C3%BCrer_-_Praying_Hands%2C_1508_-_Google_Art_Project.jpg',
    digest: '86dd1676bee4391d209dce187f7ca40fc4233ca330aaf33b2c8449390597181b',
    ppm: 13.34,
  },
  {
    id: 'hands-wga',
    file: '.local/hands-wga.jpg',
    license: 'Public domain, Albrecht Dürer, Albertina via Web Gallery of Art',
    source:
      "https://commons.wikimedia.org/wiki/File:Albrecht_D%C3%BCrer_-_Study_of_an_Apostle's_Hands_(Praying_Hands)_-_WGA07062.jpg",
    image:
      'https://upload.wikimedia.org/wikipedia/commons/d/d7/Albrecht_D%C3%BCrer_-_Study_of_an_Apostle%27s_Hands_%28Praying_Hands%29_-_WGA07062.jpg',
    digest: '18bb28b6184f6747ea8ca96c092678d738d26a62da042c6344cfab6b34ea7bc3',
    ppm: 3.74,
  },
];
const vellum = marks.find(({ id }) => id === 'vellum');
export const contactSheets = [{ ...vellum, ppm: 600 / 25.4 }, ...controls];

// Artist-selected crop and one or more centerlines for evaluation only.
// A search window follows normal sections and is not passed to the sampler.
export const samples = [
  ['Vellum · fountain', 0, [300, 106, 1020, 204], vellum.samples.fountain],
  ['Vellum · gel', 0, [300, 400, 1020, 212], vellum.samples.gel],
  ['Vellum · graphite', 0, [300, 668, 1020, 204], vellum.samples.graphite],
  ['Broad W · large', 1, [387, 600, 185, 221], [[465, 610, 496, 809, 49]]],
  ['Broad W · small', 2, [166, 258, 80, 95], [[200, 262, 213, 348, 21]]],
  ['Numeral · large', 1, [3370, 1336, 165, 100], [[3454, 1344, 3450, 1430, 28]]],
  ['Numeral · small', 2, [1449, 575, 71, 43], [[1485, 578, 1484, 615, 12]]],
  ['Finger · large', 3, [390, 1251, 145, 218], [[424, 1285, 500, 1434, 21]]],
  ['Finger · small', 4, [92, 326, 42, 61], [[102, 333, 124, 375, 6]]],
  ['Hatching · large', 3, [717, 1210, 105, 88], [[734, 1266, 763, 1234, 8]]],
  ['Hatching · small', 4, [183, 313, 31, 25], [[190, 329, 199, 320, 4]]],
];
