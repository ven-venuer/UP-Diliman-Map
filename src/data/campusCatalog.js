import osmData from './upd-osm.json' with { type: 'json' };
import campusPhotos from './campusPhotos.json' with { type: 'json' };

export const OSM_DATA = osmData;

const EXTRA_PHOTO_MATCHERS = [
  [/dilimall|shopping center/i, 'dilimall'],
  [/benitez/i, 'benitez-hall'],
  [/vargas museum/i, 'vargas-museum'],
  [/gonzales|gonzalez|main library/i, 'gonzales-hall'],
  [/carillon/i, 'carillon'],
  [/institute of biology/i, 'biology'],
  [/college of science library/i, 'cs-library'],
  [/centennial hall|alumni engineers/i, 'aech'],
  [/national engineering center/i, 'nec'],
  [/romulo hall/i, 'romulo-hall'],
  [/film/i, 'film-center'],
  [/town center/i, 'uptc']
];

function findBuildingPhoto(id, name = '') {
  if (campusPhotos[id]) return campusPhotos[id];
  for (const [rx, key] of EXTRA_PHOTO_MATCHERS) {
    if (rx.test(name) && campusPhotos[key]) return campusPhotos[key];
  }
  return null;
}

const LAT0 = osmData.meta.lat0;
const LON0 = osmData.meta.lon0;

export function latLonToWorld(lat, lon) {
  return [
    Math.round((lon - LON0) * 10770.0 * 100) / 100,
    Math.round(-(lat - LAT0) * 11065.0 * 100) / 100
  ];
}

export const CATEGORIES = {
  academic: {
    id: 'academic',
    label: 'Colleges & Academic',
    color: '#D97706',
    facadeTheme: 'concreteClassic',
    roofStyle: 'terracotta'
  },
  science: {
    id: 'science',
    label: 'Science & Engineering',
    color: '#0284C7',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal'
  },
  administration: {
    id: 'administration',
    label: 'Administration',
    color: '#7B1113',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete'
  },
  landmark: {
    id: 'landmark',
    label: 'Landmarks & Grounds',
    color: '#014421',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete'
  },
  dormitory: {
    id: 'dormitory',
    label: 'Dormitories',
    color: '#C2410C',
    facadeTheme: 'brickWarm',
    roofStyle: 'terracotta'
  },
  facility: {
    id: 'facility',
    label: 'Facilities & Services',
    color: '#7C3AED',
    facadeTheme: 'industrialLab',
    roofStyle: 'metal'
  }
};

// All 25 UPCAT 2026 numbered venues + iconic UP Diliman landmarks mapped to real OSM geometry
const CURATED_VENUES = [
  {
    id: 'ait',
    osmId: 'rel-1363334',
    upcatNo: 1,
    name: 'Asian Institute of Tourism',
    shortName: 'AIT',
    abbr: 'AIT',
    category: 'academic',
    area: 'Commonwealth Ave',
    patterns: [/asian institute of tourism/i, /\bAIT\b/],
    anchor: [14.6606, 121.0611],
    customModel: 'ait',
    facadeTheme: 'brickWarm',
    roofStyle: 'terracotta',
    description: 'UP Asian Institute of Tourism campus building along Commonwealth Avenue.'
  },
  {
    id: 'solair',
    osmId: 'way-258067544',
    upcatNo: 2,
    name: 'School of Labor & Industrial Relations (Bonifacio Hall)',
    shortName: 'SOLAIR',
    abbr: 'SOLAIR',
    category: 'academic',
    area: 'E. Jacinto St',
    patterns: [/solair/i, /bonifacio hall/i, /labor and industrial/i],
    anchor: [14.6542, 121.0616],
    customModel: 'solair',
    facadeTheme: 'concreteClassic',
    roofStyle: 'terracotta',
    description: 'Bonifacio Hall housing the UP School of Labor and Industrial Relations.'
  },
  {
    id: 'surp',
    osmId: 'way-370292333',
    upcatNo: 3,
    name: 'School of Urban & Regional Planning',
    shortName: 'SURP',
    abbr: 'SURP',
    category: 'academic',
    area: 'E. Jacinto St',
    patterns: [/school of urban and regional planning/i],
    anchor: [14.6544, 121.0628],
    customModel: 'surp',
    facadeTheme: 'modernGlass',
    roofStyle: 'concrete',
    description: 'Graduate school for urban, regional, and environmental planning.'
  },
  {
    id: 'plaridel-hall',
    osmId: 'way-27835896',
    upcatNo: 4,
    name: 'Plaridel Hall (College of Media & Communication)',
    shortName: 'Plaridel Hall (CMC)',
    abbr: 'CMC',
    category: 'academic',
    area: 'Ylanan Rd',
    patterns: [/plaridel/i, /mass communication/i, /media and communication/i],
    anchor: [14.6556, 121.0637],
    customModel: 'plaridel',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'UP College of Media and Communication (Plaridel Hall) along Ylanan Road.'
  },
  {
    id: 'abelardo-hall',
    osmId: 'way-69033139',
    upcatNo: 5,
    name: 'Abelardo Hall (College of Music)',
    shortName: 'Abelardo Hall (Music)',
    abbr: 'CMu',
    category: 'academic',
    area: 'Osmeña Ave / Ylanan Rd',
    patterns: [/^abelardo hall$/i],
    anchor: [14.6562, 121.0650],
    customModel: 'abelardo',
    facadeTheme: 'neoclassical',
    roofStyle: 'terracotta',
    description: 'Home of the UP College of Music named after composer Nicanor Abelardo.'
  },
  {
    id: 'melchor-hall',
    osmId: 'way-1332806907',
    upcatNo: 6,
    name: 'Melchor Hall (College of Engineering)',
    shortName: 'Melchor Hall',
    abbr: 'CoE',
    category: 'science',
    area: 'Osmeña Ave',
    patterns: [/melchor hall/i, /college of engineering/i],
    anchor: [14.6567, 121.0695],
    customModel: 'melchor',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'Main International-Style building of the UP College of Engineering along Osmeña Avenue.'
  },
  {
    id: 'malcolm-hall',
    osmId: 'way-20283619',
    upcatNo: 7,
    name: 'Malcolm Hall (College of Law)',
    shortName: 'Malcolm Hall',
    abbr: 'Law',
    category: 'academic',
    area: 'Osmeña Ave',
    patterns: [/malcolm hall/i, /college of law/i],
    anchor: [14.6567, 121.0715],
    customModel: 'malcolm',
    facadeTheme: 'neoclassical',
    roofStyle: 'terracotta',
    description: 'Historic home of the UP College of Law on the Academic Oval.'
  },
  {
    id: 'bocobo-hall',
    osmId: 'way-30605388',
    upcatNo: 8,
    name: 'Bocobo Hall (UP Law Center)',
    shortName: 'Bocobo Hall',
    abbr: 'UPLC',
    category: 'academic',
    area: 'Osmeña Ave / Magsaysay',
    patterns: [/bocobo/i, /law center/i],
    anchor: [14.6572, 121.0721],
    customModel: 'bocobo',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'UP Law Center and legal research complex adjacent to Malcolm Hall.'
  },
  {
    id: 'school-of-economics',
    osmId: 'rel-19698710',
    upcatNo: 9,
    name: 'School of Economics (Encarnacion Hall)',
    shortName: 'School of Economics',
    abbr: 'SE',
    category: 'academic',
    area: 'Osmeña Ave',
    patterns: [/school of economics/i, /encarnacion hall/i],
    anchor: [14.6561, 121.0737],
    customModel: 'upse-main',
    facadeTheme: 'modernGlass',
    roofStyle: 'concrete',
    description: 'UP School of Economics (Encarnacion Hall) overlooking the northeast Academic Oval.'
  },
  {
    id: 'vsb',
    osmId: 'way-30605393',
    upcatNo: 10,
    name: 'Cesar E. Virata School of Business',
    shortName: 'Virata School of Business',
    abbr: 'VSB',
    category: 'academic',
    area: 'East Academic Oval',
    patterns: [/cesar.*virata/i, /school of business/i],
    anchor: [14.65529, 121.07345],
    customModel: 'vsb',
    facadeTheme: 'brickWarm',
    roofStyle: 'concrete',
    description: 'Cesar E.A. Virata School of Business (designed by Arch. Gabriel Formoso) along the east curve of the Academic Oval, fronted by Napoleon Abueva’s Spirit of Business sculpture.'
  },
  {
    id: 'upis',
    osmId: 'way-393078054',
    upcatNo: 11,
    name: 'UP Integrated School',
    shortName: 'UPIS',
    abbr: 'UPIS',
    category: 'academic',
    area: 'Katipunan Ave / Regidor',
    patterns: [/integrated school 7-12/i],
    anchor: [14.6518, 121.0748],
    customModel: 'upis',
    facadeTheme: 'brickWarm',
    roofStyle: 'terracotta',
    description: 'Laboratory K–12 school of the UP College of Education near Katipunan Ave.'
  },
  {
    id: 'che',
    osmId: 'rel-15879411',
    upcatNo: 12,
    name: 'College of Home Economics (Alonso Hall)',
    shortName: 'Home Economics (CHE)',
    abbr: 'CHE',
    category: 'academic',
    area: 'Regidor St',
    patterns: [/home economics/i, /alonso hall/i],
    anchor: [14.6512, 121.0735],
    customModel: 'che',
    facadeTheme: 'brickWarm',
    roofStyle: 'terracotta',
    description: 'Alonso Hall and CHE complex along A. Ma. Regidor Street.'
  },
  {
    id: 'palma-hall',
    osmId: 'rel-19435339',
    upcatNo: 13,
    name: 'Palma Hall (CSSP)',
    shortName: 'Palma Hall (AS)',
    abbr: 'PH',
    category: 'academic',
    area: 'M. Roxas Ave',
    patterns: [/^palma hall$/i],
    anchor: [14.6532, 121.0697],
    customModel: 'palma',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'Iconic "AS" building designed by Cesar Concio along Roxas Avenue.'
  },
  {
    id: 'pavilion-1',
    osmId: 'way-40671359',
    upcatNo: 14,
    name: 'Palma Hall Pavilion 1',
    shortName: 'Pavilion 1',
    abbr: 'Pav 1',
    category: 'academic',
    area: 'Quirino Ave',
    patterns: [/pavilion 1/i],
    anchor: [14.6529, 121.0689],
    customModel: 'pavilion-1',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'Palma Hall Pavilion 1 behind the main AS wing along Quirino Avenue.'
  },
  {
    id: 'cal',
    osmId: 'way-29252618',
    upcatNo: 15,
    name: 'College of Arts & Letters (New Building)',
    shortName: 'CAL New Building',
    abbr: 'CAL',
    category: 'academic',
    area: 'M. Roxas Ave',
    patterns: [/college of arts and letters/i],
    anchor: [14.6531, 121.0676],
    customModel: 'cal',
    facadeTheme: 'modernGlass',
    roofStyle: 'concrete',
    description: 'UP College of Arts and Letters building along Roxas Avenue.'
  },
  {
    id: 'cfa',
    osmId: 'way-149993694',
    upcatNo: 16,
    name: 'College of Fine Arts (Bartlett Hall)',
    shortName: 'Fine Arts (CFA)',
    abbr: 'CFA',
    category: 'academic',
    area: 'E. Jacinto St',
    patterns: [/college of fine arts/i, /bartlett hall/i],
    anchor: [14.6512, 121.0630],
    customModel: 'cfa',
    facadeTheme: 'brickWarm',
    roofStyle: 'terracotta',
    description: 'Bartlett Hall and studio buildings of the UP College of Fine Arts.'
  },
  {
    id: 'architecture',
    osmId: 'way-40670690',
    upcatNo: 17,
    name: 'College of Architecture',
    shortName: 'Architecture',
    abbr: 'CA',
    category: 'academic',
    area: 'E. de los Santos St',
    patterns: [/college of architecture/i],
    anchor: [14.6508, 121.0652],
    customModel: 'architecture',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal',
    description: 'UP College of Architecture design studios along E. de los Santos Street.'
  },
  {
    id: 'statistics',
    osmId: 'way-499040278',
    upcatNo: 18,
    name: 'School of Statistics',
    shortName: 'School of Statistics',
    abbr: 'STAT',
    category: 'academic',
    area: 'Quirino / E. de los Santos',
    patterns: [/school of statistics/i],
    anchor: [14.6516, 121.0672],
    customModel: 'statistics',
    facadeTheme: 'modernGlass',
    roofStyle: 'concrete',
    description: 'UP School of Statistics building near Quirino Ave and Velasquez St.'
  },
  {
    id: 'ice',
    osmId: 'way-183246491',
    upcatNo: 19,
    name: 'Institute of Civil Engineering',
    shortName: 'Civil Engg (ICE)',
    abbr: 'ICE',
    category: 'science',
    area: 'Velasquez St / C.P. Garcia',
    patterns: [/^institute of civil engineering$/i],
    anchor: [14.6485, 121.0663],
    customModel: 'ice',
    facadeTheme: 'industrialLab',
    roofStyle: 'metal',
    description: 'Institute of Civil Engineering complex along Velasquez Street.'
  },
  {
    id: 'dmmme',
    osmId: 'way-117163465',
    upcatNo: 20,
    name: 'Dept. of Mining, Metallurgical & Materials Engg.',
    shortName: 'DMMME',
    abbr: 'DMMME',
    category: 'science',
    area: 'Velasquez St',
    patterns: [/mining, metallurgical/i],
    anchor: [14.6482, 121.0678],
    customModel: 'dmmme',
    facadeTheme: 'industrialLab',
    roofStyle: 'metal',
    description: 'Mining, Metallurgical, and Materials Engineering complex.'
  },
  {
    id: 'nigs',
    osmId: 'rel-6058407',
    upcatNo: 21,
    name: 'National Institute of Geological Sciences',
    shortName: 'NIGS',
    abbr: 'NIGS',
    category: 'science',
    area: 'National Science Complex',
    patterns: [/^national institute of geological sciences$/i],
    anchor: [14.6481, 121.0695],
    customModel: 'nigs',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal',
    description: 'National Institute of Geological Sciences inside the National Science Complex.'
  },
  {
    id: 'imath',
    osmId: 'way-40671090',
    upcatNo: 22,
    name: 'Institute of Mathematics',
    shortName: 'Institute of Math',
    abbr: 'IM',
    category: 'science',
    area: 'National Science Complex',
    patterns: [/^institute of mathematics$/i],
    anchor: [14.6486, 121.0715],
    customModel: 'imath',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal',
    description: 'Institute of Mathematics building in the National Science Complex.'
  },
  {
    id: 'im-mban',
    osmId: 'way-117163464',
    upcatNo: 23,
    name: 'Institute of Mathematics – MBAN',
    shortName: 'IM - MBAN',
    abbr: 'MBAN',
    category: 'science',
    area: 'National Science Complex',
    patterns: [/math building annex/i, /mban/i],
    anchor: [14.6486, 121.0720],
    customModel: 'immban',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal',
    description: 'Mathematical Sciences Building Annex (MBAN) in the Science Complex.'
  },
  {
    id: 'ic',
    osmId: 'rel-8092763',
    upcatNo: 24,
    name: 'Institute of Chemistry',
    shortName: 'Chemistry (IC)',
    abbr: 'IC',
    category: 'science',
    area: 'National Science Complex',
    patterns: [/institute of chemistry teaching/i],
    anchor: [14.6502, 121.0731],
    customModel: 'ichem',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal',
    description: 'Institute of Chemistry teaching and research laboratories.'
  },
  {
    id: 'nip',
    osmId: 'way-98329030',
    upcatNo: 25,
    name: 'National Institute of Physics',
    shortName: 'Physics (NIP)',
    abbr: 'NIP',
    category: 'science',
    area: 'National Science Complex',
    patterns: [/^national institute of physics$/i],
    anchor: [14.6492, 121.0730],
    customModel: 'nip',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal',
    description: 'National Institute of Physics complex in the National Science Complex.'
  },

  // ---- Iconic Landmarks (with custom 3D models!) ----
  {
    id: 'quezon-hall',
    osmId: 'way-107153083',
    upcatNo: null,
    name: 'Quezon Hall & Oblation Plaza',
    shortName: 'Quezon Hall',
    abbr: 'QH',
    category: 'administration',
    area: 'University Ave / Academic Oval',
    patterns: [/^quezon hall$/i],
    anchor: [14.6549, 121.0649],
    customModel: 'quezon',
    facadeTheme: 'neoclassical',
    roofStyle: 'concrete',
    description: 'Main administration building of UP Diliman fronted by the Oblation statue.'
  },
  {
    id: 'gonzales-hall',
    upcatNo: null,
    name: 'Gonzales Hall (UP Main Library)',
    shortName: 'Main Library',
    abbr: 'Lib',
    category: 'landmark',
    area: 'Academic Oval',
    patterns: [/gonzales hall/i, /gonzalez hall/i, /main library/i],
    anchor: [14.6551, 121.0711],
    customModel: 'gonzales',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'UP Diliman Main Library at the center of the Academic Oval.'
  },
  {
    id: 'benitez-hall',
    osmId: 'way-30605394',
    upcatNo: null,
    name: 'Benitez Hall (College of Education)',
    shortName: 'Benitez Hall',
    abbr: 'Educ',
    category: 'academic',
    area: 'M. Roxas Ave',
    patterns: [/benitez hall/i],
    anchor: [14.6534, 121.0721],
    customModel: 'benitez',
    facadeTheme: 'neoclassical',
    roofStyle: 'terracotta',
    description: 'Historic Juan Arellano Neo-Classical building housing the UP College of Education.'
  },
  {
    id: 'vargas-museum',
    osmId: 'way-29252614',
    upcatNo: null,
    name: 'Jorge B. Vargas Museum & Filipiniana Center',
    shortName: 'Vargas Museum',
    abbr: 'Vargas',
    category: 'landmark',
    area: 'M. Roxas Ave',
    patterns: [/vargas museum/i],
    anchor: [14.6533, 121.0668],
    customModel: 'vargas',
    facadeTheme: 'modernGlass',
    roofStyle: 'concrete',
    description: 'Modernist gallery and art museum along Roxas Avenue west of Palma Hall.'
  },
  {
    id: 'dilimall',
    osmId: null,
    upcatNo: null,
    name: 'DiliMall (UP Shopping Center)',
    shortName: 'DiliMall',
    abbr: 'DiliMall',
    category: 'facility',
    area: 'Apacible St / Laurel Ave',
    patterns: [/dilimall/i, /shopping center/i],
    anchor: [14.6596, 121.0700],
    explicitPolygon: [
      [10.6, -64.4],
      [17.4, -64.4],
      [17.4, -63.4],
      [20.5, -63.4],
      [20.5, -60.85],
      [10.6, -60.85]
    ],
    customModel: 'dilimall',
    facadeTheme: 'modernGlass',
    roofStyle: 'concrete',
    description: 'Three-story open-air commercial and student services hub along Apacible Street and Laurel Avenue.'
  },
  {
    id: 'vinzons-hall',
    osmId: 'way-97654153',
    upcatNo: null,
    name: 'Vinzons Hall (Student Center)',
    shortName: 'Vinzons Hall',
    abbr: 'VH',
    category: 'administration',
    area: 'East Academic Oval',
    patterns: [/vinzons hall/i],
    anchor: [14.6542, 121.0735],
    customModel: 'vinzons',
    facadeTheme: 'concreteClassic',
    roofStyle: 'terracotta',
    description: 'Student union center housing the University Student Council and student organizations.'
  },
  {
    id: 'university-theater',
    osmId: 'way-69033169',
    upcatNo: null,
    name: 'University Theater (Villamor Hall)',
    shortName: 'University Theater',
    abbr: 'UT',
    category: 'landmark',
    area: 'Osmeña Ave',
    patterns: [/villamor hall/i, /university theater/i],
    anchor: [14.6567, 121.0660],
    customModel: 'theater',
    facadeTheme: 'brickWarm',
    roofStyle: 'concrete',
    description: 'Flagship cultural theater and auditorium along Osmeña Avenue.'
  },
  {
    id: 'parish-holy-sacrifice',
    upcatNo: null,
    name: 'Parish of the Holy Sacrifice (UP Chapel)',
    shortName: 'UP Chapel',
    abbr: 'Chapel',
    category: 'landmark',
    area: 'Laurel Ave / Apacible St',
    patterns: [/holy sacrifice/i],
    anchor: [14.6589, 121.0712],
    customModel: 'parish',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'National Historical Landmark saucer-dome church designed by Leandro Locsin.'
  },
  {
    id: 'carillon',
    upcatNo: null,
    name: 'UP Carillon Tower',
    shortName: 'Carillon Tower',
    abbr: 'Carillon',
    category: 'landmark',
    area: 'Osmeña Ave / Magsaysay',
    patterns: [/carillon/i],
    anchor: [14.6566, 121.0665],
    customModel: 'carillon',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: '40-meter Andres Bonifacio Centennial Carillon Tower beside University Theater.'
  },
  {
    id: 'pagasa',
    upcatNo: null,
    name: 'PAGASA Astronomical Observatory',
    shortName: 'PAGASA Observatory',
    abbr: 'PAGASA',
    category: 'science',
    area: 'Science Complex / Regidor',
    patterns: [/pagasa/i],
    anchor: [14.6511, 121.0723],
    customModel: 'observatory',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'Astronomical observatory dome operated by PAGASA on the UP Diliman campus.'
  },
  {
    id: 'our',
    osmId: 'way-117164671',
    upcatNo: null,
    name: 'Office of the University Registrar (OUR)',
    shortName: 'Registrar (OUR)',
    abbr: 'OUR',
    category: 'administration',
    area: 'E. de los Santos St',
    patterns: [/office of the university registrar/i],
    anchor: [14.6516, 121.0665],
    customModel: 'our',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'Office of the University Registrar handling enrollment and academic records.'
  },
  {
    id: 'admissions',
    osmId: 'way-117164674',
    upcatNo: null,
    name: 'UP Office of Admissions',
    shortName: 'Admissions Office',
    abbr: 'OA',
    category: 'administration',
    area: 'E. de los Santos St',
    patterns: [/office of admissions/i],
    anchor: [14.6516, 121.0659],
    customModel: 'admissions',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'Coordinates the UP College Admission Test (UPCAT) and university admissions.'
  },
  {
    id: 'upse-auditorium',
    osmId: 'way-97654144',
    upcatNo: null,
    name: 'UPSE Auditorium & Economics Library',
    shortName: 'UPSE Auditorium',
    abbr: 'UPSE-A',
    category: 'academic',
    area: 'Osmeña Ave',
    patterns: [/upse auditorium/i, /economics library/i],
    anchor: [14.65625, 121.07327],
    customModel: 'economics',
    facadeTheme: 'concreteClassic',
    roofStyle: 'concrete',
    description: 'UP School of Economics Auditorium and Economics Library.'
  },
  {
    id: 'gyud-food',
    osmId: 'way-1134293064',
    upcatNo: null,
    name: 'Gyud Food Market (UP Food Hub)',
    shortName: 'Gyud Food',
    abbr: 'GYUD',
    category: 'facility',
    area: 'E. Jacinto St',
    patterns: [/gyud food/i],
    anchor: [14.6518, 121.0626],
    customModel: 'gyud-food',
    facadeTheme: 'modernGlass',
    roofStyle: 'metal',
    description: 'Popular UP Diliman dining complex near the College of Fine Arts.'
  }
];

function classifyOSMBuilding(b) {
  const txt = `${b.name || ''} ${b.kind || ''} ${b.amenity || ''}`.toLowerCase();
  if (/dorm|residence hall|kalayaan|molave|yakal|ipil|kamia|sampaguita|acacia|sanggumay|ilang/.test(txt)) {
    return 'dormitory';
  }
  if (/physics|chem|math|bio|geolog|science|engineering|eeei|computer|library|observatory|nismed|astin/.test(txt)) {
    return 'science';
  }
  if (/registrar|admission|quezon|vinzons|chancellor|admin|police|security/.test(txt)) {
    return 'administration';
  }
  if (/chapel|church|museum|theater|oblation|carillon|sunken|lagoon|oval|park/.test(txt)) {
    return 'landmark';
  }
  if (/shopping|food|market|bank|post|infirmary|health|alumni|town center|parking|canteen|store|kiosk/.test(txt)) {
    return 'facility';
  }
  return 'academic';
}

function makeAbbr(name) {
  const paren = name.match(/\(([A-Z0-9-]{2,10})\)/);
  if (paren) return paren[1];
  const words = name.replace(/[^a-zA-Z0-9 ]/g, ' ').trim().split(/\s+/);
  if (words.length === 1) return words[0].slice(0, 6);
  return words.filter(w => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 4).map(w => w[0].toUpperCase()).join('');
}

function estimateHeight(b) {
  if (b.h) return Math.max(0.55, Math.min(4.2, b.h));
  if (b.levels) return Math.max(0.55, Math.min(4.0, b.levels * 0.42));
  // Realistic default campus building height (2–3 floors)
  return 1.15;
}

function makeFallbackRect(cx, cz, w = 4.2, d = 2.8) {
  return [
    [cx - w / 2, cz - d / 2],
    [cx + w / 2, cz - d / 2],
    [cx + w / 2, cz + d / 2],
    [cx - w / 2, cz + d / 2]
  ];
}

function buildCatalog() {
  const claimedOsmIds = new Set();
  const interactive = [];

  const byOsmId = Object.fromEntries(osmData.buildings.map(b => [b.id, b]));

  // 1. Match curated UPCAT #1-25 & key landmarks against real OSM polygons
  for (const spec of CURATED_VENUES) {
    const [ax, az] = latLonToWorld(spec.anchor[0], spec.anchor[1]);

    if (spec.explicitPolygon) {
      const cx = spec.explicitPolygon.reduce((s, p) => s + p[0], 0) / spec.explicitPolygon.length;
      const cz = spec.explicitPolygon.reduce((s, p) => s + p[1], 0) / spec.explicitPolygon.length;
      interactive.push({
        id: spec.id,
        osmId: null,
        upcatNo: spec.upcatNo,
        name: spec.name,
        shortName: spec.shortName,
        abbr: spec.abbr,
        category: spec.category,
        area: spec.area,
        description: spec.description,
        facadeTheme: spec.facadeTheme,
        roofStyle: spec.roofStyle,
        customModel: spec.customModel || null,
        photo: findBuildingPhoto(spec.id, spec.name),
        cx,
        cz,
        h: spec.h || 1.45,
        outer: spec.explicitPolygon,
        holes: []
      });
      continue;
    }

    // Exact locked OSM ID takes priority
    let match = spec.osmId && !claimedOsmIds.has(spec.osmId) ? byOsmId[spec.osmId] : null;
    let bestScore = Infinity;

    if (!match) {
      for (const b of osmData.buildings) {
        if (claimedOsmIds.has(b.id)) continue;
        const candidateName = [b.name, b.shortName, b.altName].filter(Boolean).join(' ');
        if (!candidateName) continue;
        if (spec.patterns.some(rx => rx.test(candidateName))) {
          const d = Math.hypot(b.cx - ax, b.cz - az);
          if (d < bestScore) {
            bestScore = d;
            match = b;
          }
        }
      }
    }

    // Fallback: closest OSM footprint near real GPS anchor
    if (!match) {
      let closest = null;
      let minD = 5.5;
      for (const b of osmData.buildings) {
        if (claimedOsmIds.has(b.id)) continue;
        const d = Math.hypot(b.cx - ax, b.cz - az);
        if (d < minD) {
          minD = d;
          closest = b;
        }
      }
      match = closest;
    }

    if (match) {
      claimedOsmIds.add(match.id);
      interactive.push({
        id: spec.id,
        osmId: match.id,
        upcatNo: spec.upcatNo,
        name: spec.name,
        shortName: spec.shortName,
        abbr: spec.abbr,
        category: spec.category,
        area: spec.area,
        description: spec.description,
        facadeTheme: spec.facadeTheme,
        roofStyle: spec.roofStyle,
        customModel: spec.customModel || null,
        photo: findBuildingPhoto(spec.id, spec.name),
        cx: match.cx,
        cz: match.cz,
        h: spec.customModel === 'carillon' ? 4.4 : estimateHeight(match),
        outer: match.outer,
        holes: match.holes || []
      });
    } else {
      interactive.push({
        id: spec.id,
        osmId: null,
        upcatNo: spec.upcatNo,
        name: spec.name,
        shortName: spec.shortName,
        abbr: spec.abbr,
        category: spec.category,
        area: spec.area,
        description: spec.description,
        facadeTheme: spec.facadeTheme,
        roofStyle: spec.roofStyle,
        customModel: spec.customModel || null,
        photo: findBuildingPhoto(spec.id, spec.name),
        cx: ax,
        cz: az,
        h: spec.customModel === 'carillon' ? 4.4 : 1.35,
        outer: makeFallbackRect(ax, az),
        holes: []
      });
    }
  }

  // 2. Add Sunken Garden & UP Lagoon from real OSM park/water features as clickable landmarks!
  const sunkenOsm = osmData.parks.find(p => /sunken garden/i.test(p.name || ''));
  if (sunkenOsm) {
    const cx = sunkenOsm.outer.reduce((s, p) => s + p[0], 0) / sunkenOsm.outer.length;
    const cz = sunkenOsm.outer.reduce((s, p) => s + p[1], 0) / sunkenOsm.outer.length;
    interactive.push({
      id: 'sunken-garden',
      osmId: sunkenOsm.id,
      upcatNo: null,
      name: 'UP Sunken Garden',
      shortName: 'Sunken Garden',
      abbr: 'SG',
      category: 'landmark',
      area: 'East Academic Oval',
      description: 'Natural grass bowl enclosed by the eastern Academic Oval, home to UP Fair and campus gatherings.',
      facadeTheme: 'concreteClassic',
      roofStyle: 'concrete',
      isGroundLandmark: true,
      photo: findBuildingPhoto('sunken-garden', 'UP Sunken Garden'),
      cx,
      cz,
      h: 0.4,
      outer: sunkenOsm.outer,
      holes: []
    });
  }

  const lagoonOsm = osmData.waters.find(w => /lagoon/i.test(w.name || ''));
  if (lagoonOsm) {
    const cx = lagoonOsm.outer.reduce((s, p) => s + p[0], 0) / lagoonOsm.outer.length;
    const cz = lagoonOsm.outer.reduce((s, p) => s + p[1], 0) / lagoonOsm.outer.length;
    interactive.push({
      id: 'up-lagoon',
      osmId: lagoonOsm.id,
      upcatNo: null,
      name: 'UP Lagoon & Amphitheater',
      shortName: 'UP Lagoon',
      abbr: 'Lagoon',
      category: 'landmark',
      area: 'West Academic Oval',
      description: 'Scenic tree-lined pond and amphitheater behind Quezon Hall.',
      facadeTheme: 'concreteClassic',
      roofStyle: 'concrete',
      isGroundLandmark: true,
      photo: findBuildingPhoto('up-lagoon', 'UP Lagoon'),
      cx,
      cz,
      h: 0.4,
      outer: lagoonOsm.outer,
      holes: []
    });
  }

  // 3. Add all other real named OSM buildings across UP Diliman!
  const EXCLUDED_OSM_BUILDING_IDS = new Set([
    'way-1419952513', // GE Lawn (open grass, not a building)
    'way-608671235',  // Andy's Rose Garden
    'way-794268641',  // Stray Oblation lawn marker
    'way-794268640',
    'way-794301966',  // Unnamed placeholder blocking A. Roces Sr. Ave behind gateway arch
    'way-565582232',  // Unnamed box on Oval grass island NW of Roxas/Roces kiosk
    'way-565582231',  // Extruded Waiting Shed tower
    'way-794240131',  // Overlaps Palma Hall East
    'way-537376486',  // Overlaps Palma Hall SW
    'way-209304067',  // CSSP Reading Room placeholder inside Palma Hall rear court
    'way-117163460',  // Overlaps IMath
    'way-258072139',  // Overlaps IMath
    'way-798231769',  // Overlaps Malcolm Hall
    'way-1419952514', // Overlaps Melchor Hall
    'way-794266466',  // Overlaps University Theater
    'way-1318092034', // Duplicate NIMBB polygon overlapping North parking courtyard
    'way-531365575',  // Stray 4-pt shed box in NIMBB North courtyard
    'way-794301956',  // Stray 4-pt shed box in NIMBB North courtyard
    'way-794301957',  // Stray 4-pt shed box over NIMBB North barrier rail
    'way-794233034',  // Utility annex North of Gonzalez Hall (modeled in GonzalesHall.js)
    'way-565968549',  // M. Roxas Ave N waiting shed beside Gonzalez Hall (modeled in GonzalesHall.js)
    'way-565968551'   // M. Roxas Ave S waiting shed beside Gonzalez Hall (modeled in GonzalesHall.js)
  ]);

  const PEDESTRIAN_HW = new Set(['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'track']);
  const vehSegments = [];
  for (const r of osmData.roads || []) {
    if (PEDESTRIAN_HW.has(r.hw)) continue;
    for (let i = 0; i < (r.nodes || []).length - 1; i++) {
      const a = osmData.roadNodes?.[r.nodes[i]];
      const c = osmData.roadNodes?.[r.nodes[i + 1]];
      if (a && c) vehSegments.push([a[0], a[1], c[0], c[1]]);
    }
  }
  const nearVehicularRoad = (x, z, maxDist = 0.42) => {
    const maxSq = maxDist * maxDist;
    for (const [ax, az, bx, bz] of vehSegments) {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const d2 = (x - (ax + t * dx)) ** 2 + (z - (az + t * dz)) ** 2;
      if (d2 < maxSq) return true;
    }
    return false;
  };
  const smallUnnamedRoadBox = (b) => {
    if (b.name || !b.outer?.length) return false;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of b.outer) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    return (maxX - minX) * (maxZ - minZ) < 3.0 && nearVehicularRoad(b.cx, b.cz, 0.42);
  };

  const OSM_CUSTOM_MODELS = {
    'rel-1748585': 'ichem-research',
    'way-31489496': 'cslib',
    'way-300590561': 'csadmin',
    'way-567795777': 'nimbb',
    'way-40671346': 'pavilion-2',
    'way-40671349': 'pavilion-3',
    'way-40671350': 'pavilion-4',
    'way-808237897': 'pavilion-connector',
    'way-808237896': 'pavilion-connector',
    'way-129624173': 'pavilion-connector',
    'way-209304069': 'grandstand',
    'rel-8092380': 'biology',
    'rel-536080': 'msi',
    'way-181103776': 'iesm',
    'rel-1749293': 'csrc',
    'way-30605408': 'eeei',
    'way-183169386': 'eeei-2',
    'way-28756784': 'aech',
    'rel-8092950': 'dche',
    'way-499040277': 'pgc',
    'way-46918499': 'nismed',
    'rel-1620275': 'asti',
    'way-183246487': 'eeeb'
  };

  const seenNames = new Set(interactive.map(i => i.name.toLowerCase()));
  for (const b of osmData.buildings) {
    if (claimedOsmIds.has(b.id) || EXCLUDED_OSM_BUILDING_IDS.has(b.id)) continue;
    const isCustomModel = Boolean(OSM_CUSTOM_MODELS[b.id]);
    if ((!b.name || b.name.length < 2) && !isCustomModel) continue;
    const displayName = (b.name && b.name.trim().length >= 2) ? b.name : 'Palma Pavilion Connector';
    if (/^waiting shed$/i.test(displayName.trim())) continue;
    // Skip generic perimeter house numbers / unnamed stalls
    if (/^\d+$/.test(displayName.trim())) continue;

    const category = classifyOSMBuilding({ ...b, name: displayName });
    const catMeta = CATEGORIES[category];
    const uniqueKey = displayName.toLowerCase();
    const id = seenNames.has(uniqueKey) ? `osm-${b.id}` : `osm-${b.id}`;
    seenNames.add(uniqueKey);

    interactive.push({
      id,
      osmId: b.id,
      upcatNo: null,
      name: displayName,
      shortName: b.shortName || displayName,
      abbr: b.shortName || makeAbbr(displayName),
      category,
      area: 'UP Diliman Campus',
      description: `${displayName}${b.levels ? ` (${b.levels}-level building)` : ''} mapped from real UP Diliman OpenStreetMap footprints.`,
      facadeTheme: catMeta.facadeTheme,
      roofStyle: catMeta.roofStyle,
      customModel: OSM_CUSTOM_MODELS[b.id] || null,
      photo: findBuildingPhoto(id, b.name),
      cx: b.cx,
      cz: b.cz,
      h: estimateHeight(b),
      outer: b.outer,
      holes: b.holes || []
    });
    claimedOsmIds.add(b.id);
  }

  const customLandmarkBoxes = interactive
    .filter(item => item.customModel && item.outer?.length)
    .map((item) => {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [px, pz] of item.outer) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      return { minX: minX - 0.25, maxX: maxX + 0.25, minZ: minZ - 0.25, maxZ: maxZ + 0.25 };
    });

  // Background (unnamed) OSM building footprints rendered merged for 60fps
  const backgroundBuildings = osmData.buildings
    .filter((b) => {
      if (claimedOsmIds.has(b.id) || EXCLUDED_OSM_BUILDING_IDS.has(b.id)) return false;
      if (/^waiting shed$/i.test((b.name || '').trim())) return false;
      if (smallUnnamedRoadBox(b)) return false;
      if (!b.name && customLandmarkBoxes.some(box => b.cx >= box.minX && b.cx <= box.maxX && b.cz >= box.minZ && b.cz <= box.maxZ)) {
        return false;
      }
      return true;
    })
    .map(b => ({
      ...b,
      h: estimateHeight(b),
      facadeTheme: b.kind === 'residential' || b.kind === 'house'
        ? 'brickWarm'
        : b.kind === 'commercial' || b.kind === 'retail'
          ? 'modernGlass'
          : 'industrialLab',
      roofStyle: b.kind === 'residential' || b.kind === 'house' ? 'terracotta' : 'concrete'
    }));

  return { interactive, backgroundBuildings };
}

const catalog = buildCatalog();

export const BUILDINGS = catalog.interactive;
export const BACKGROUND_BUILDINGS = catalog.backgroundBuildings;
export const BUILDING_MAP = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));
