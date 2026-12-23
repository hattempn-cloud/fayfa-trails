// WGS84 to the local tangent frame: x metres east, z metres south, y metres
// above the geoid (EGM2008, as delivered by Copernicus GLO-30). The scale is
// one everywhere: neither the relief nor the distances are exaggerated.
export const LAT0 = 17.2605,
  LON0 = 43.1045
const A = 6378137,
  F = 1 / 298.257223563,
  E2 = F * (2 - F),
  s0 = Math.sin((LAT0 * Math.PI) / 180)
export const KX = ((A / Math.sqrt(1 - E2 * s0 * s0)) * Math.cos((LAT0 * Math.PI) / 180) * Math.PI) / 180
export const KZ = (((A * (1 - E2)) / (1 - E2 * s0 * s0) ** 1.5) * Math.PI) / 180
export const toLocal = (lat, lon) => ({
  x: (lon - LON0) * KX,
  z: (LAT0 - lat) * KZ,
})
export const toGeo = (x, z) => ({ lat: LAT0 - z / KZ, lon: LON0 + x / KX })
// Compass bearing in degrees for a heading where 0 faces north (-z).
export const bearing = (dx, dz) => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360

// How far each position can be trusted. The interface shows this next to the name.
export const trust = {
  mapped: ['موقع موثق في OpenStreetMap', 'Mapped in OpenStreetMap'],
  pin: ['دبوس حدده صاحب المشروع', 'Pin supplied by the project owner'],
  walk: ['موقع من دليل سياحي، المسار تقريبي', 'Visitor guide pin · approximate path'],
  approx: ['موقع تقريبي', 'Approximate position'],
}
export const landmarks = [
  {
    id: 'market',
    lat: 17.2597673,
    lon: 43.1048839,
    ar: 'سوق النفيعة',
    en: 'Al Nafiah market',
    trust: 'pin',
    note: [
      'بعد البوابة يتفرع الطريق حول الدكان المقابل. خذ الممر الواسع يمينًا للتالقة. على اليسار درج وممر مظلّل. بعد المقهى انزل نحو بسطة الدرج ثم انعطف إلى المطل قيد الإنشاء. المخطط تقريبي.',
      'At the shop facing the gate, take the wider right passage to the fig. Steps and a shaded passage are on the left. Beyond the café, follow the switchback to the unfinished lookout. The layout is approximate.',
    ],
  },
  {
    id: 'bardan',
    lat: 17.24053,
    lon: 43.1123,
    ar: 'مطل بردان',
    en: 'Bardan view',
    trust: 'mapped',
    note: ['متنزه مطل على الأودية الجنوبية.', 'A park above the southern valleys.'],
  },
  {
    id: 'darah',
    lat: 17.25591,
    lon: 43.10604,
    ar: 'نيد الدارة',
    en: 'Nayd Al Darah',
    trust: 'mapped',
    note: ['قرية على السفح جنوب السوق.', 'A hamlet on the slope south of the market.'],
  },
  {
    id: 'lamah',
    lat: 17.2555,
    lon: 43.1139,
    ar: 'نيد اللمة',
    en: 'Nayd Al Lamah',
    trust: 'approx',
    note: [
      'الموقع من دليل جغرافي ولم يتأكد ميدانيًا.',
      'Position from a gazetteer. Not verified on the ground.',
    ],
  },
  {
    id: 'khatm',
    lat: 17.25916,
    lon: 43.10073,
    ar: 'إطلالة الخطم',
    en: 'Al Khatm view',
    trust: 'mapped',
    note: ['إطلالة على الوادي الغربي.', 'A viewpoint over the western valley.'],
  },
  {
    id: 'dali',
    lat: 17.25288,
    lon: 43.09701,
    ar: 'نيد الضالع',
    en: 'Nayd Al Dali',
    trust: 'mapped',
    note: ['قرية على طريق نيد الضالع.', 'A hamlet on Nayd Al Dali road.'],
  },
  {
    id: 'abar',
    lat: 17.24363,
    lon: 43.08613,
    ar: 'نيد أبار',
    en: 'Nayd Abar',
    trust: 'mapped',
    note: ['موضع في الجهة الجنوبية الغربية.', 'A locality in the south west.'],
  },
  {
    id: 'dafra',
    lat: 17.2436,
    lon: 43.10762,
    ar: 'منتزه الدفرة',
    en: 'Dafra park',
    trust: 'mapped',
    note: ['متنزه جبلي بمظلات وجلسات.', 'A hillside park with shelters.'],
  },
  {
    id: 'adwin',
    lat: 17.2710479,
    lon: 43.1163487,
    ar: 'العدوين',
    en: 'Al Adwin',
    trust: 'mapped',
    note: ['قرية شمال شرق القمة.', 'A hamlet north east of the peak.'],
  },
  {
    id: 'marwah',
    lat: 17.2690963,
    lon: 43.1148583,
    ar: 'مروح',
    en: 'Marwah',
    trust: 'mapped',
    note: ['قرية قرب مستشفى فيفاء العام.', 'A village near Fayfa General Hospital.'],
  },
  {
    id: 'absiyah',
    lat: 17.2626124,
    lon: 43.1110829,
    ar: 'العبسية',
    en: 'Absiyah',
    trust: 'mapped',
    note: ['قرية أسفل القمة مباشرة.', 'A hamlet just below the peak.'],
  },
  {
    id:'coffee',
    lat:17.2563285,
    lon:43.1069459,
    ar:'ممشى البن الخولاني',
    en:'Khawlani Coffee Walk',
    trust:'walk',
    note:[
      'توقّف بجانب بداية الممشى وانزل من السيارة. اتبع الخط الأخضر بين شجيرات البن والمدرّجات. يعرض الدبوس موقع المزرعة، وشكل الممر والجلسات تقديري.',
      'Park at the trailhead and follow the green line on foot between coffee shrubs and terraces. The farm pin comes from a visitor guide. The trail and seating are approximate.',
    ],
  },
  {
    id: 'peak',
    lat: 17.2635,
    lon: 43.10904,
    ar: 'قمة جبل فيفاء',
    en: 'Fayfa peak',
    trust: 'mapped',
    note: ['نقطة القمة في OpenStreetMap بارتفاع مسجل 1770 م.', 'The OpenStreetMap peak, tagged at 1770 m.'],
  },
]
