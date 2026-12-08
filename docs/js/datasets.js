// Ready-made data files students add to their workspace to practise with
// (📊 in the workspace's file toolbar). The planets and ASEAN files hold real,
// well-known facts (rounded); the others are made up for practice, and say so.

// A small seeded random generator, so made-up files are the same every time.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const NAMES = ['Ananya', 'Ben', 'Chai', 'Dao', 'Emma', 'Fah', 'Gun', 'Hana', 'Ice', 'James', 'Kai', 'Lin', 'Mali', 'Nok', 'Oscar', 'Ploy', 'Q', 'Ravi', 'Sara', 'Tan', 'Uma', 'Vee', 'Win', 'Xin', 'Yui', 'Zack', 'Beam', 'Mint', 'Pond', 'Tara'];

export const DATASETS = [
  {
    file: 'planets.csv',
    title: '🪐 Planets',
    about: 'The 8 planets: size, distance from the Sun, length of a day and number of known moons (real, rounded).',
    make: () =>
      'planet,diameter_km,distance_from_sun_million_km,day_length_hours,moons\n' +
      [
        ['Mercury', 4879, 57.9, 4222.6, 0],
        ['Venus', 12104, 108.2, 2802.0, 0],
        ['Earth', 12756, 149.6, 24.0, 1],
        ['Mars', 6792, 228.0, 24.7, 2],
        ['Jupiter', 142984, 778.5, 9.9, 95],
        ['Saturn', 120536, 1432.0, 10.7, 146],
        ['Uranus', 51118, 2867.0, 17.2, 28],
        ['Neptune', 49528, 4515.0, 16.1, 16],
      ]
        .map((r) => r.join(','))
        .join('\n') +
      '\n',
  },
  {
    file: 'asean.csv',
    title: '🌏 ASEAN countries',
    about: 'The 10 ASEAN countries with their capital city and currency (real).',
    make: () =>
      'country,capital,currency\n' +
      [
        ['Brunei', 'Bandar Seri Begawan', 'Brunei dollar'],
        ['Cambodia', 'Phnom Penh', 'Riel'],
        ['Indonesia', 'Jakarta', 'Rupiah'],
        ['Laos', 'Vientiane', 'Kip'],
        ['Malaysia', 'Kuala Lumpur', 'Ringgit'],
        ['Myanmar', 'Naypyidaw', 'Kyat'],
        ['Philippines', 'Manila', 'Peso'],
        ['Singapore', 'Singapore', 'Singapore dollar'],
        ['Thailand', 'Bangkok', 'Baht'],
        ['Vietnam', 'Hanoi', 'Dong'],
      ]
        .map((r) => r.join(','))
        .join('\n') +
      '\n',
  },
  {
    file: 'class_scores.csv',
    title: '📊 Class test scores',
    about: '30 made-up students with scores out of 100 in four subjects. Good for averages, top scores and charts.',
    make: () => {
      const r = rng(7);
      const score = (base) => Math.max(20, Math.min(100, Math.round(base + (r() - 0.5) * 40)));
      return 'name,maths,science,english,coding\n' + NAMES.map((n) => { const b = 55 + r() * 30; return [n, score(b), score(b), score(b), score(b + 5)].join(','); }).join('\n') + '\n';
    },
  },
  {
    file: 'weather.csv',
    title: '🌦 A year of weather (made up)',
    about: 'A made-up year of daily weather for a hot city: highest and lowest temperature and rain. Not real measurements.',
    make: () => {
      const r = rng(42);
      const rows = [];
      const d = new Date(Date.UTC(2025, 0, 1));
      for (let i = 0; i < 365; i++, d.setUTCDate(d.getUTCDate() + 1)) {
        const season = Math.sin(((i - 30) / 365) * 2 * Math.PI);
        const wet = i > 130 && i < 290;
        const hi = (33 + season * 3 + (r() - 0.5) * 3).toFixed(1);
        const lo = (24 + season * 2.5 + (r() - 0.5) * 2.5).toFixed(1);
        const rain = wet && r() < 0.55 ? (r() * 40).toFixed(1) : r() < 0.06 ? (r() * 8).toFixed(1) : '0.0';
        rows.push([d.toISOString().slice(0, 10), hi, lo, rain].join(','));
      }
      return 'date,max_temp_c,min_temp_c,rain_mm\n' + rows.join('\n') + '\n';
    },
  },
  {
    file: 'shop_sales.json',
    title: '🛒 Shop sales (made up)',
    about: 'A made-up month of sales from a school shop, as JSON: date, item, how many and price in baht.',
    make: () => {
      const r = rng(99);
      const items = [['Water', 10], ['Milk', 15], ['Sandwich', 35], ['Noodles', 40], ['Pencil', 8], ['Notebook', 25], ['Banana', 5], ['Juice', 20]];
      const sales = [];
      for (let day = 1; day <= 30; day++) {
        if ([6, 7, 13, 14, 20, 21, 27, 28].includes(day)) continue; // weekends
        const n = 4 + Math.floor(r() * 6);
        for (let k = 0; k < n; k++) {
          const [item, price] = items[Math.floor(r() * items.length)];
          sales.push({ date: `2025-06-${String(day).padStart(2, '0')}`, item, quantity: 1 + Math.floor(r() * 4), price_baht: price });
        }
      }
      return JSON.stringify({ shop: 'School shop (made up)', currency: 'THB', sales }, null, 2) + '\n';
    },
  },
  {
    file: 'words.txt',
    title: '🔤 Word list',
    about: 'About 130 common English words, one per line. For word games like hangman or a spelling quiz.',
    make: () =>
      ('apple banana orange mango grape lemon cherry melon peach pear tiger lion zebra horse rabbit monkey eagle shark whale snake ' +
      'school pencil teacher student lesson library science history music garden window kitchen bridge castle rocket planet galaxy ' +
      'computer keyboard program python button screen mouse robot circuit battery energy magnet signal pixel camera picture ' +
      'happy brave clever gentle quiet strong bright simple honest friendly yellow purple silver golden orange green purple ' +
      'river mountain island forest desert ocean valley thunder rainbow sunshine winter summer autumn spring morning evening ' +
      'family friend neighbour doctor farmer pilot artist driver singer player captain builder baker dancer writer reader ' +
      'jump swim climb dance write paint build cook sleep laugh travel explore listen remember imagine discover create share ' +
      'football tennis chess puzzle treasure journey dragon wizard knight market festival holiday birthday present ticket')
        .split(' ')
        .filter((w, i, a) => a.indexOf(w) === i)
        .join('\n') + '\n',
  },
];
