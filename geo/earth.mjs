// Run from the game root with node geo/earth.mjs ../Fayfa-Earth.kml.
// Export exactly the ground's accepted homes and the game's connected roads.
// No remote icons, basemaps, network links or imagery are embedded.
import { readFileSync, writeFileSync } from 'node:fs'
import { unpackWorld } from '../src/world/pack.mjs'
import { Ground } from '../src/world/ground.mjs'
import { landmarks, trust, toLocal, toGeo, LAT0, LON0 } from '../src/world/geo.mjs'
import { START } from '../src/world/play.mjs'
import { parks, parkFor } from '../src/world/parks.mjs'
import { gateSteps, plan, tree, stairSteps, taif, taifSeats, seatSteps, sideRamp, terrace, flight } from '../src/world/bazaarPlan.mjs'

const output = process.argv[2] || 'Fayfa-Earth.kml'
if (!output.toLowerCase().endsWith('.kml')) throw Error('Choose a .kml output file')
const ground = new Ground(await unpackWorld(readFileSync('assets/world/fayfa.bin')))
const { net, homes } = ground
const start = net.snap(START.x, START.z)
const esc = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const desc = (body) =>
  '<description><![CDATA[<div dir="rtl" lang="ar" style="font-family:Tahoma,Arial,sans-serif;line-height:1.7;color:#183932">' +
  body + '</div>]]></description>'
const km = (distance) => (distance / 1000).toFixed(1) + ' كم'
const distance = (n) => n >= 1000 ? km(n) : Math.round(n) + ' م'
const heading = (title) => '<b style="font-size:16px;color:#196452">' + esc(title) + '</b>'
const osm = '<span dir="ltr">© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a></span>'
const sentinel = '<span dir="ltr">Contains modified Copernicus Sentinel-2 data (2023, 2025 and 2026).</span>'
const gba = '<span dir="ltr">GlobalBuildingAtlas · Zhu, Chen, Zhang, Shi &amp; Wang (2025) · <a href="https://doi.org/10.14459/2025mp1782307">10.14459/2025mp1782307</a> · <a href="https://source.coop/tge-labs/globalbuildingatlas-lod1">Source Cooperative</a> · <a href="https://creativecommons.org/licenses/by-nc/4.0/">CC BY-NC 4.0</a></span>'
const mode = '<altitudeMode>clampToGround</altitudeMode>'
const coordinates = ({ lat, lon }) => {
  if (!Number.isFinite(lat + lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180)
    throw Error('Invalid geographic coordinate')
  return lon.toFixed(7) + ',' + lat.toFixed(7) + ',0'
}
const position = (x, z) => coordinates(toGeo(x, z))
const view = ({ lat, lon }, range, tilt = 0) =>
  `<LookAt><longitude>${lon}</longitude><latitude>${lat}</latitude><altitude>0</altitude><heading>0</heading><tilt>${tilt}</tilt><range>${range}</range>${mode}</LookAt>`
const title = (name, visible = true) => '<name>' + esc(name) + '</name><visibility>' + Number(visible) + '</visibility>'
const folder = (id, name, content, visible = true, opened = false) =>
  `<Folder id="${id}">${title(name, visible)}<open>${+opened}</open>\n${content}\n</Folder>`
const multi = (name, body, style, geometry, visible = true) =>
  `<Placemark>${title(name, visible)}<Snippet maxLines="0"/>${desc(body)}<styleUrl>#${style}</styleUrl><MultiGeometry>\n${geometry.join('\n')}\n</MultiGeometry></Placemark>`

// KML uses alpha, blue, green, red in this order.
const color = (rgb, alpha = 'ff') => alpha + rgb.slice(4) + rgb.slice(2, 4) + rgb.slice(0, 2)
const lineStyle = (id, rgb, width, fill) =>
  `<Style id="${id}"><LineStyle><color>${color(rgb, 'e0')}</color><width>${width}</width></LineStyle>` +
  (fill ? `<PolyStyle><color>${color(rgb, fill)}</color><fill>1</fill><outline>1</outline></PolyStyle>` : '') +
  '</Style>'
const pinStyle = (id, rgb, size) =>
  `<Style id="${id}"><IconStyle><color>${color(rgb)}</color><scale>${size}</scale></IconStyle>` +
  `<LabelStyle><color>${color(rgb)}</color><scale>${size}</scale></LabelStyle></Style>`
const roadTypes = {
  secondary: ['الطرق الرئيسية', 'ffc252', 3.5],
  tertiary: ['الطرق الرابطة', 'ffe79a', 2.7],
  residential: ['طرق الأحياء', 'fffbf1', 1.8],
  unclassified: ['الطرق المحلية', 'd9efeb', 1.6],
  living_street: ['الشوارع السكنية الهادئة', 'cedee9', 1.2],
  service: ['طرق الخدمة', 'b1cada', 1.1],
  track: ['المسارات الترابية', 'efa680', 1.1],
}
const styles = [
  pinStyle('launch', 'b3fc82', 1.17),
  pinStyle('mapped', 'ffffff', .88),
  pinStyle('pin', 'ffdf80', 1.07),
  pinStyle('approx', 'ffae8f', .93),
  pinStyle('walk', '80df90', .99),
  lineStyle('gba', '4adbc9', 1.25, '2b'),
  lineStyle('osm', '85c8ff', 1.35, '32'),
  lineStyle('estimate', 'fc92b3', 1.2, '11'),
  lineStyle('park', 'a4e665', 2.4, '42'),
  lineStyle('amenity', 'ffda9e', 1.3, '38'),
  lineStyle('market-shops', 'ef955c', 1.65, '67'),
  lineStyle('market-taif', 'bc6576', 2.4, '85'),
  lineStyle('market-court', 'e9c688', 1.9, '35'),
  lineStyle('market-ramp', '7bcadd', 1.5, '84'),
  lineStyle('market-platform', 'ba9976', 1.25, '53'),
  lineStyle('market-seats', '915538', 1.4, 'ab'),
  lineStyle('market-alleys', 'fff4c1', 3.6),
  lineStyle('farm-path', '75e290', 4.2),
  lineStyle('market-steps', '5ddbf1', 4.2),
  lineStyle('market-square', 'f8de9e', 1.7, '33'),
  lineStyle('market-lookout', 'ff9d38', 2.5, '65'),
  pinStyle('market-tree', 'acf08a', .85),
  ...net.classes.map((type) => lineStyle('road-' + type, ...roadTypes[type].slice(1))),
].join('\n')

function pin(id, name, style, point, details, range) {
  const card = heading(name) + details +
    `<p>خط العرض <span dir="ltr">${point.lat.toFixed(7)}° N</span><br>خط الطول <span dir="ltr">${point.lon.toFixed(7)}° E</span></p>` +
    '<small>المسافات تخص اللعبة فقط. الخريطة للمقارنة البصرية ولا تصلح للملاحة الفعلية.</small>'
  return `<Placemark id="place-${id}">${title(name)}<Snippet maxLines="0"/>${desc(card)}${view(point, range, 38)}` +
    `<styleUrl>#${style}</styleUrl><Point>${mode}<coordinates>${coordinates(point)}</coordinates></Point></Placemark>`
}
const startRoad = net.names[start.edge.name]
const launch = pin('start', 'بداية القيادة', 'launch', toGeo(START.x, START.z),
  '<p>تبدأ الرحلة قرب مطل بردان' + (startRoad ? ' على ' + esc(startRoad) : '') +
  '. قرّب المشهد وقارن أول منعطف وحافة الوادي بما تراه من الكاميرا الخلفية في اللعبة.</p>' + osm, 400)
const places = landmarks.map((p) => {
  const { x, z } = toLocal(p.lat, p.lon)
  const result = net.snap(x, z)
  const route = net.route(start, result)
  const note = p.id === 'market'
    ? 'سوق تراثي بممرات حجرية وشجرة تالقة معمّرة. أظهر مجلد «سوق النفيعة · تصوّر اللعبة» لمقارنة المخطط التقريبي بالمشهد الجوي.'
    : p.note[0]
  const details = '<p>' + esc(note) + '</p><p><b>' + esc(trust[p.trust][0]) + '</b></p>' +
    (route ? '<p>مسافة القيادة من البداية إلى أقرب طريق للمعلم نحو ' + distance(route.length) +
      '.<br>يبعد الدبوس عن محور الطريق ' + distance(result.d) + ' بخط مستقيم.</p>' : '') +
    (p.trust === 'mapped' ? osm : '')
  const name = p.ar + (p.trust === 'approx' ? ' (تقريبي)' : '')
  return pin(p.id, name, p.trust, p, details, p.id === 'market' ? 430 : p.id === 'peak' ? 1400 : 780)
})

// Keep all graph vertices. One placemark per name and road class keeps
// the layer list short without drawing spurious links across junctions.
const roads = net.classes.map((type, cls) => {
  const [label] = roadTypes[type]
  const groups = new Map()
  let length = 0
  for (const e of net.edges) {
    if (e.cls !== cls) continue
    const name = net.names[e.name] || 'مقاطع بلا اسم مسجّل'
    if (!groups.has(name)) groups.set(name, { length: 0, lines: [] })
    const group = groups.get(name)
    group.length += e.length
    length += e.length
    const points = []
    for (let i = e.from; i <= e.to; i++) points.push(position(net.x[i], net.z[i]))
    group.lines.push(`<LineString><tessellate>1</tessellate>${mode}<coordinates>${points.join(' ')}</coordinates></LineString>`)
  }
  const lines = Array.from(groups, ([name, group]) => multi(name + ' · ' + distance(group.length),
    heading(name) + '<p>' + label + ' · ' + distance(group.length) +
    ' ضمن عالم اللعبة. يبيّن الخط محور الطريق ويتبع ارتفاعات الأرض في برنامج العرض.</p>' + osm,
    'road-' + type, group.lines))
  return folder('network-' + type, label + ' · ' + distance(length), lines.join('\n'))
})

function rectangle(h) {
  const c = Math.cos(h.yaw), s = Math.sin(h.yaw)
  return [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => {
    const u = i * h.w / 2, v = j * h.d / 2
    return [h.x + c * u + s * v, h.z - s * u + c * v]
  })
}
function outline(points) {
  // Local z is south, so a counterclockwise geographic outer ring
  // has a negative signed area in the game's x,z plane.
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i], [nextX, nextZ] = points[(i + 1) % points.length]
    area += x * nextZ - z * nextX
  }
  if (!Number.isFinite(area) || Math.abs(area) < .01) throw Error('Invalid polygon outline')
  const vertices = points.map(([x, z]) => position(x, z))
  if (area > 0) vertices.reverse()
  if (vertices.at(-1) !== vertices[0]) vertices.push(vertices[0])
  return `<Polygon>${mode}<outerBoundaryIs><LinearRing><coordinates>${vertices.join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon>`
}

// Each child starts enabled. The folder alone controls initial visibility,
// so one click reveals the entire interpretation independently of mapped data.
const marketName = 'سوق النفيعة · تصوّر اللعبة'
const marketNotice = '<p>هذا مخطط تقريبي لمشهد السوق في اللعبة. مواقع الدكاكين والسلالم والشجرة والمطل تقديرية، وقد تختلف عن الموقع الفعلي.</p>'
const marketPath = (points) =>
  `<LineString><tessellate>1</tessellate>${mode}<coordinates>${points.map(([x, z]) => position(x, z)).join(' ')}</coordinates></LineString>`
const marketPart = (name, note, style, shapes) =>
  multi(name, heading(name) + '<p>' + note + '</p>' + marketNotice, 'market-' + style, shapes)
const stairs = [...plan.stairs, gateSteps]
const stepCount = stairs.reduce((total, s) => total + stairSteps(s).n, flight.n)
const pad = ({x0,x1,z0,z1}) => outline([[x0,z0],[x1,z0],[x1,z1],[x0,z1]])
const market = folder('market-plan', marketName, [
  desc(heading(marketName) + marketNotice),
  view(toGeo(tree.x, tree.z), 204),
  marketPart('الدكاكين · ' + plan.shops.length, 'تبيّن الأشكال الطينية حدود الدكاكين داخل اللعبة.',
    'shops', plan.shops.map((b) => outline(plan.corners(b)))),
  marketPart('بيت الطايف', 'تُظهر الحدود الوردية موقع البيت في مخطط السوق داخل اللعبة.',
    'taif', [outline(plan.corners(taif))]),
  marketPart('ممرات المشاة · ' + plan.lanes.length, 'تشمل الممر العلوي المسقوف بجوار أربعة دكاكين. يخلو جانبا بيت الطايف من الدكاكين.',
    'alleys', plan.lanes.map((lane) => marketPath(lane.pts))),
  marketPart('السلالم · ' + (stairs.length+1), 'تربط السلالم الزرقاء مستويات السوق عبر ' + stepCount + ' درجة في اللعبة، منها أربع درجات عند بيت الطايف.',
    'steps', [...stairs.map((s) => marketPath([s.from, s.to])),marketPath([[flight.x,flight.z],[flight.x,flight.z+flight.run]])]),
  marketPart('المنحدر الجانبي', 'يمتد المنحدر الحجري بجوار الدرجات الأربع.', 'ramp', [pad(sideRamp)]),
  marketPart('منصة الجلوس', 'ترتفع المنصة درجتين عن أرض الساحة.', 'platform', seatSteps.map(pad)),
  marketPart('مقعدا الساحة', 'مقعد على أرض الساحة وآخر فوق المنصة.', 'seats',
    taifSeats.map(b => outline(rectangle({...b,w:b.width,d:.68})))),
  marketPart('منصة التالقة', 'جلسة مرتفعة فوق المقهى. توضح الخريطة حدودها الأفقية التقريبية.', 'square', [outline(terrace)]),
  ...plan.squares.map((s) => {
    const ring = [outline(s.poly)]
    if (s.name === 'lookout')
      return marketPart('المطل قيد التجهيز', 'يُظهر اللون البرتقالي جناحَي المطل المتصلين على شكل حرف L في مشهد اللعبة.', 'lookout', ring)
    if (s.name === 'taifCourt')
      return marketPart('ساحة بيت الطايف', 'يمتد الممر من هذه الساحة إلى المطل على المستوى نفسه.', 'court', ring)
    return marketPart('ساحة التالقة', 'تلتقي الممرات عند الساحة المحيطة بالشجرة.', 'square', ring)
  }),
  pin('market-fig', 'شجرة التالقة · موضع تقديري', 'market-tree', toGeo(tree.x, tree.z), marketNotice, 110),
].join('\n'), false)

const houseTypes = {
  amenity: ['amenity', 'منصات ومرافق تقديرية', 'تدل الحدود على مساحة المنصة داخل اللعبة. مواقع المظلات والمرافق وأشكالها تقديرية.', sentinel],
  GBA: ['gba', 'حدود المباني من GlobalBuildingAtlas', 'اللون الفيروزي يبيّن حدوداً منتقاة أعيد إسقاطها في نظام إحداثيات اللعبة. قد تختلف عن حدود الأسطح في الصور الجوية.', gba],
  OSM: ['osm', 'حدود المباني من OpenStreetMap', 'اللون الأزرق يبيّن حدوداً من خريطة الشارع المفتوحة بعد تحويل الإحداثيات.', osm],
  estimate: ['estimate', 'مبانٍ تقريبية داخل اللعبة', 'المستطيلات الوردية تبيّن مواقع وأبعاد مبانٍ تقديرية في اللعبة. يشمل ذلك تقديرات من صور الأقمار الصناعية ومباني صمّمها مطوّر اللعبة. لا تمثّل هذه الأشكال مسحاً عقارياً.', sentinel],
}
const buildings = Object.entries(houseTypes).map(([key, [style, label, note, source]]) => {
  const visible = key !== 'estimate'
  const areas = new Map()
  let count = 0
  for (const h of homes) {
    const kind = parkFor(h) ? 'amenity' : h.outline?.length >= 3 && ['GBA', 'OSM'].includes(h.source) ? h.source : 'estimate'
    if (kind !== key) continue
    const sector = (h.z < 0 ? 'شمال' : 'جنوب') + (h.x < 0 ? ' غرب' : ' شرق') + ' المنطقة'
    if (!areas.has(sector)) areas.set(sector, [])
    areas.get(sector).push(outline(h.outline ?? rectangle(h)))
    count++
  }
  if (!count) return ''
  const groups = Array.from(areas, ([sector, shapes]) => multi(sector + ' · ' + shapes.length,
    heading(label) + '<p>' + sector + ' · ' + shapes.length + '</p><p>' + note + '</p>' + source,
    style, shapes))
  return folder('homes-' + style, label + ' · ' + count, groups.join('\n'), visible)
})
const intro = heading('دروب فيفاء · جازان') +
  '<p>ابدأ من مطل بردان أو افتح قائمة المعالم. اختر دبوساً لقراءة وصف المكان ومسافة القيادة إليه داخل اللعبة.</p>' +
  '<p>قارن المنعطفات وحدود المباني بإخفاء الطبقات وإظهارها. تظهر الطرق الرئيسية بالذهبي، والمباني بالفيروزي والأزرق. يمكنك إظهار المباني التقريبية بالوردي من مجلد المباني.</p>' +
  '<p>تتبع الأشكال تضاريس برنامج العرض. قد تختلف مواقع الأسطح والطرق في الصور باختلاف تاريخ التصوير أو زاوية المشاهدة. هذه خريطة للعبة ولا تصلح للملاحة الفعلية.</p>' +
  '<p><b>الطرق والمعالم وبعض المباني</b><br>أعيد إسقاط الشبكة وأخذ عينات على امتداد الطرق. تخضع بيانات الخريطة المشتقة لترخيص قاعدة البيانات المفتوحة.<br>' + osm + '</p>' +
  '<p><b>طبقة المباني الفيروزية</b><br>اختيرت الحدود وأعيد إسقاطها. يقتصر استخدام هذه البيانات على الأغراض غير التجارية وفق الترخيص.<br>' + gba + '</p>' +
  '<p><b>تقديرات مواقع بعض البيوت</b><br>' + sentinel + '</p>'
const kml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<kml xmlns="http://www.opengis.net/kml/2.2"><Document id="fayfa">',
  title('دروب فيفاء · مقارنة خريطة اللعبة') + '<open>1</open>',
  '<Snippet maxLines="1">جازان · ' + landmarks.length + ' معلماً · ' + km(net.total) + ' من الطرق</Snippet>',
  desc(intro),
  view({ lat: LAT0, lon: LON0 }, 8800),
  styles, launch,
  folder('places', 'معالم فيفاء · ' + places.length, places.join('\n'), true, true),
  market,
  folder('network', 'شبكة الطرق · ' + km(net.total), roads.join('\n')),
  folder('coffee-walk','ممشى البن الخولاني', multi('الممر الزراعي · مسار تقريبي',
    'ممر قابل للمشي داخل اللعبة، يمر قرب دبوس المزرعة. تعرّجاته تقديرية.', 'farm-path',
    [marketPath(ground.coffee.map(q=>[q.x,q.z]))])),
  folder('parks', 'حدود المنتزهات', parks.map(p=>multi(landmarks.find(l=>l.id===p.id).ar, osm, 'park', [outline(p.outline)])).join('\n')),
  folder('homes', 'حدود المباني · ' + homes.length, buildings.join('\n')),
  '</Document></kml>',
].join('\n')
writeFileSync(output, kml, 'utf8')
console.log(output, { landmarks: places.length, roads: net.edges.length, km: net.total / 1000, homes: homes.length })
