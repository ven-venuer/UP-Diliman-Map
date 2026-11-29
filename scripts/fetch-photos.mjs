import fs from 'node:fs/promises';
import path from 'node:path';

const HEADERS = {
  'User-Agent': 'UP-Diliman-Interactive-3D-Map/1.0 (educational campus project)'
};

// Direct verified Wikimedia Commons building photos (plus optional matching key in campusCatalog)
const VERIFIED_COMMONS_FILES = {
  'quezon-hall': 'File:UP Diliman Quezon Hall.jpg',
  'palma-hall': 'File:Palma Hall, U.P. Diliman, April 2023.jpg',
  'melchor-hall': 'File:Melchor Hall, U.P. Diliman, April 2023.jpg',
  'malcolm-hall': 'File:Malcolm Hall, U.P. Diliman, April 2023.jpg',
  'statistics': 'File:U.P. Diliman School of Statistics, Mar 2024.jpg',
  'dmmme': 'File:UP DMMME Building.jpg',
  'ice': 'File:UP Institute of Civil Engineering.jpg',
  'nip': 'File:UP National Institute of Physics, Oct 2023.jpg',
  'ic': 'File:UP Institute of Chemistry, Oct 2023.jpg',
  'imath': 'File:UP Diliman Institute of Mathematics 6Sep2025 03.jpg',
  'cfa': 'File:U.P. College of Fine Arts, Apr 2024.jpg',
  'architecture': 'File:UP Diliman College of Architecture - panoramio.jpg',
  'pagasa': 'File:PAGASA Astronomical Observatory, UP Diliman.jpg',
  'sunken-garden': 'File:Sunset at UP Diliman Sunken Garden.jpg',
  'up-lagoon': 'File:UP Lagoon, University of the Philippines Diliman.jpg',
  'university-theater': 'File:UPDilimanjf3476 03.JPG',
  'vinzons-hall': 'File:UPDilimanjf2622 03.JPG',
  'benitez-hall': 'File:UP College of Education - EDUK.jpg',
  'biology': 'File:Institute of Biology building, National Science Complex, UP Diliman.jpg',
  'cs-library': 'File:CSLibjf3722 01.JPG',
  'aech': 'File:UP Alumni Engineers Centennial Hall, Dec 2023.jpg',
  'nec': 'File:National Engineering Center, UP Diliman, Dec 2023.jpg',
  'romulo-hall': 'File:Romulo Hall, U.P. Diliman.jpg',
  'film-center': 'File:Front of UP Film Institute Film Center in Quezon City.jpg',
  'uptc': 'File:JfPansol Balara U.P. Campus Town Center C. P. Garcia Avenue Quezon Cityfvf0241jfPansol Balara U.P. Campus Town Center C. P. Garcia Avenue Quezon Cityfvf 06.jpg'
};

const WIKI_FALLBACKS = [
  { id: 'parish-holy-sacrifice', slug: 'Parish_of_the_Holy_Sacrifice' },
  { id: 'carillon', slug: 'University_of_the_Philippines_Carillon' },
  { id: 'vargas-museum', slug: 'Jorge_B._Vargas_Museum_and_Filipiniana_Research_Center' },
  { id: 'school-of-economics', slug: 'University_of_the_Philippines_School_of_Economics' },
  { id: 'vsb', slug: 'Cesar_E._Virata_School_of_Business' }
];

async function fetchBatchCommons(entries) {
  const photos = {};
  const chunkSize = 20;
  for (let i = 0; i < entries.length; i += chunkSize) {
    const chunk = entries.slice(i, i + chunkSize);
    const params = new URLSearchParams({
      action: 'query',
      titles: chunk.map(([, title]) => title).join('|'),
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '640',
      format: 'json'
    });
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: HEADERS });
    if (!res.ok) continue;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    const byNormTitle = new Map();
    for (const p of pages) {
      if (!p.imageinfo?.[0]) continue;
      const info = p.imageinfo[0];
      const url = info.thumburl || info.url;
      if (!url) continue;
      const artistRaw = info?.extmetadata?.Artist?.value || '';
      const artist = artistRaw.replace(/<[^>]+>/g, '').trim().slice(0, 38);
      byNormTitle.set(p.title.replace(/\s+/g, '_').toLowerCase(), {
        url,
        credit: artist ? `Wikimedia Commons · ${artist}` : 'Wikimedia Commons'
      });
    }

    for (const [id, title] of chunk) {
      const hit = byNormTitle.get(title.replace(/\s+/g, '_').toLowerCase());
      if (hit) {
        photos[id] = hit;
        console.log(`✓ ${id} -> ${title}`);
      }
    }
  }
  return photos;
}

async function main() {
  const photos = await fetchBatchCommons(Object.entries(VERIFIED_COMMONS_FILES));

  for (const w of WIKI_FALLBACKS) {
    if (photos[w.id]) continue;
    await new Promise(r => setTimeout(r, 300));
    try {
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w.slug)}`, { headers: HEADERS });
      if (!res.ok) continue;
      const data = await res.json();
      const src = data.thumbnail?.source || data.originalimage?.source;
      if (src && /\.(jpe?g|png|webp)(\?|$)/i.test(src) && !/logo|seal|emblem/i.test(src)) {
        photos[w.id] = { url: src.replace(/\/\d+px-/, '/640px-'), credit: 'Wikimedia Commons' };
        console.log(`✓ ${w.id} (wiki) -> ${photos[w.id].url}`);
      }
    } catch {
      // Skip if unreachable
    }
  }

  const outPath = path.resolve('src/data/campusPhotos.json');
  await fs.writeFile(outPath, JSON.stringify(photos, null, 2), 'utf8');
  console.log(`Saved ${Object.keys(photos).length} verified building photos to ${outPath}`);
}

main().catch((err) => {
  console.error('Photo fetch failed:', err);
  process.exit(1);
});
