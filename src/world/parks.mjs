// © OpenStreetMap contributors, ODbL 1.0. The two leisure=park boundaries
// come from geo/osm_features.geojson in the game's local x,z frame.
// The shelters are design interpretations on the existing inferred pads.
export const parks = [
  {
    id: 'bardan', ref: '512433918',
    outline: [
      [817.651, 2145.832], [854.168, 2140.155], [863.866, 2155.749],
      [868.406, 2171.907], [847.319, 2202.818], [875.265, 2227.763],
      [872.702, 2244.486], [860.58, 2247.186], [843.321, 2262.348],
      [830.773, 2270.859], [815.939, 2280.498], [807.953, 2251.58],
      [787.419, 2232.865], [782.858, 2211.317], [794.842, 2180.705],
    ],
  },
  {
    id: 'dafra', ref: '512433920',
    outline: [
      [352.18, 1992.452], [378.413, 1986.077], [378.126, 1965.094],
      [376.137, 1937.315], [369.864, 1924.555], [350.755, 1906.98],
      [342.194, 1893.932], [331.922, 1863.884], [324.223, 1840.92],
      [311.676, 1804.066], [317.099, 1766.36], [307.964, 1747.933],
      [284.868, 1763.239], [292.567, 1782.806], [301.403, 1796.131],
      [319.949, 1865.013], [331.359, 1898.469], [341.333, 1917.184],
      [357.879, 1934.194], [362.154, 1948.371], [362.728, 1952.909],
    ],
  },
]
export function parkFor(h) {
  if (h.mapped || h.outline || h.source || h.tone || h.z < 1747 || h.z > 2281) return
  for (const { id, outline } of parks) {
    let inside = false
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [x, z] = outline[i], [u, v] = outline[j]
      if ((z > h.z) !== (v > h.z) && h.x < x + (u - x) * (h.z - z) / (v - z)) inside = !inside
    }
    if (inside) return id
  }
}

// A mix of open lookouts, family shelters, coffee stalls and two entrances.
export function parkKind(h) {
  if ([3494, 711].includes(h.id)) return 'gate'
  if ([747, 1972, 2435, 463, 1182, 1666].includes(h.id)) return 'sail'
  if ([866, 2227, 657, 3179].includes(h.id)) return 'kiosk'
  if ([1667, 3258, 4817, 700, 1455].includes(h.id)) return 'deck'
  return 'pergola'
}
const heights = { gate: 6.35, sail: 4.85, kiosk: 3.64, deck: 1.46, pergola: 3.48 }
export function parkHeight(h) {
  if (parkFor(h)) return heights[parkKind(h)]
}
