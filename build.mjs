import { readFileSync as read, writeFileSync as write, mkdirSync, existsSync, rmSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
// node build.mjs          the site folder and the offline page
// node build.mjs debug    the same, unminified, with window.trails for tests
// node build.mjs race     only the original race as one page
const args = process.argv.slice(2)
const release = !args.includes('debug')
const here = import.meta.dirname
const kinds = ['.bin', '.wav', '.mp3', '.webp', '.jpg', '.png']
const base = {
  write: false,
  format: 'iife',
  bundle: true,
  minify: release,
  target: 'es2021',
  legalComments: 'none',
  charset: 'utf8',
  metafile: true,
}
const font = (name, path, weight = '100 900', style = 'normal') =>
  `@font-face{font-family:${name};font-weight:${weight};font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${read('node_modules/@fontsource' + path + '.woff2').toString('base64')}) format("woff2")}`
const fonts =
  font('Outfit', '-variable/outfit/files/outfit-latin-wght-normal') +
  font('Cairo', '-variable/cairo/files/cairo-arabic-wght-normal') +
  font('Barlow', '/barlow-condensed/files/barlow-condensed-latin-800-italic', '800', 'italic') +
  font('Barlow', '/barlow-condensed/files/barlow-condensed-latin-700-normal', '700')
const licenses = (
  read('LICENSE', 'utf8') +
  '\n' +
  ['three', '@fontsource/barlow-condensed', '@fontsource-variable/cairo', '@fontsource-variable/outfit']
    .map((p) => read('node_modules/' + p + '/LICENSE', 'utf8'))
    .join('\n') +
  '\n' +
  read('assets/ACKNOWLEDGMENTS.md', 'utf8')
).replaceAll('--', '–')
const safe = (code) => code.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--')
const viewport =
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover,user-scalable=no">'
const raceCss =
  'body{margin:0;background:#082126}#world{width:100vw;height:100vh;display:block}' +
  read('src/ui.css', 'utf8')
const raceBody = '<div id="stage"><canvas id="world"></canvas>' + read('src/ui.html', 'utf8') + '</div>'

if (args.includes('race')) {
  const b = await build({
    ...base,
    entryPoints: ['src/main.mjs'],
    loader: Object.fromEntries(kinds.map((k) => [k, 'dataurl'])),
    define: { DEBUG: String(!release) },
  })
  const out = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>سباق فيفاء • جازان، السعودية</title>${viewport}<meta name="theme-color" content="#081e22"><style>${fonts}${raceCss}</style></head><body>${raceBody}<script>${safe(b.outputFiles[0].text)}</script>\n<!--\n${licenses}\n-->\n</body></html>`
  write(release ? 'Fayfa Rush.html' : 'debug.html', out)
  console.log('race built', Math.round(out.length / 1024) + ' kB')
  process.exit()
}

// Assets become names in a shared registry instead of being inlined twice.
const bundle = async (entry) => {
  const used = new Set()
  const b = await build({
    ...base,
    entryPoints: [entry],
    ...(entry.includes('world') && {
      globalName: 'fayfaWorldModule',
      footer: { js: 'globalThis.fayfaWorld=fayfaWorldModule;' },
    }),
    define: { DEBUG: String(!release), PACKS: '__PACKS__', PACK_FILES: '__PACK_FILES__' },
    plugins: [
      {
        name: 'packs',
        setup(b) {
          b.onLoad({ filter: /\.(bin|wav|mp3|webp|jpg|png)$/ }, (a) => {
            const name = relative(here, a.path).replaceAll('\\', '/')
            used.add(name)
            return {
              contents: `export default globalThis.fayfaAssets.url(${JSON.stringify(name)})`,
              loader: 'js',
            }
          })
        },
      },
    ],
  })
  return { code: b.outputFiles[0].text, used }
}
const [shell, world, race] = await Promise.all(
  ['src/app.mjs', 'src/world/index.mjs', 'src/main.mjs'].map(bundle)
)
const pack = (names) => {
  const parts = names.map((n) => read(n)),
    index = Buffer.from(JSON.stringify(names.map((n, i) => [n, parts[i].length]))),
    head = Buffer.alloc(4)
  head.writeUInt32LE(index.length)
  return Buffer.concat([head, index, ...parts])
}
// Loaded by the race alone.
world.used.delete('assets/terrain/relief.bin')
const both = [...world.used].filter((n) => race.used.has(n)).sort()
const lists = {
  shared: both,
  world: [...world.used].filter((n) => !race.used.has(n)).sort(),
  race: [...race.used].filter((n) => !world.used.has(n)).sort(),
}
const packs = Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, pack(v)]))
const sizes = Object.fromEntries(Object.entries(packs).map(([k, v]) => [k, v.length]))
const app = shell.code
  .replace('__PACKS__', JSON.stringify(sizes))
  .replaceAll('__PACKS__', JSON.stringify(sizes))
  .replaceAll(
    '__PACK_FILES__',
    JSON.stringify(Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.map((n) => [n, read(n).length])])))
  )
const search =
  'لعبة استكشاف ثلاثية الأبعاد في المتصفح لجبال فيفاء بمنطقة جازان: قيادة على طرق جبلية حقيقية، ومشي بين المدرجات وسوق النفيعة، وخريطة وإرشاد. تعمل بلوحة المفاتيح واللمس. Open-world driving and walking game set in the Fayfa mountains, with day, sunset, night and sea-of-cloud weather, plus the original race.'
const poster = existsSync('assets/world/poster.jpg') ? read('assets/world/poster.jpg') : Buffer.alloc(0)
const page = (offline) =>
  `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>دروب فيفاء</title><meta name="claude:search" content="${search}">${viewport}<meta name="theme-color" content="#b2451d"><style>${fonts}html,body{height:100%;margin:0;overflow:hidden;background:#14201a}</style><style id="app-css">${read('src/app.css', 'utf8')}</style></head><body>${read('src/app.html', 'utf8')}<script type="text/plain" id="race-css">${raceCss}</script><template id="race-html">${raceBody}</template>` +
  (offline
    ? `<script type="text/plain" id="poster-data">data:image/jpeg;base64,${poster.toString('base64')}</script>` +
      Object.entries(packs)
        .map(([k, v]) => `<script type="text/plain" id="pack-${k}">${v.toString('base64')}</script>`)
        .join('') +
      `<script type="text/plain" id="code-world">${safe(world.code)}</script><script type="text/plain" id="code-race">${safe(race.code)}</script>`
    : '') +
  `<script>${safe(app)}</script>\n<!--\n${licenses}\n-->\n</body></html>`
const out = release ? 'site' : 'site-debug'
mkdirSync(out, { recursive: true })
write(join(out, 'index.html'), page(false))
write(join(out, 'world.js'), world.code)
write(join(out, 'race.js'), race.code)
write(join(out, 'poster.jpg'), poster)
for (const name of Object.values(lists).flat()) {
  const data = name.endsWith('.bin'),
    to = join(out, data ? name.replace(/bin$/, 'json') : name)
  mkdirSync(dirname(to), { recursive: true })
  write(to, data ? JSON.stringify(read(name).toString('base64')) : read(name))
}
// Packs written by earlier builds.
for (const k of Object.keys(packs)) rmSync(join(out, k + '.bin'), { force: true })
const single = page(true)
if (release || args.includes('offline')) write(release ? 'Fayfa Trails.html' : 'debug.html', single)
const kb = (n) => Math.round(n / 1024) + ' kB'
console.log(
  'site  index',
  kb(page(false).length),
  ' world.js',
  kb(world.code.length),
  'gz',
  kb(gzipSync(world.code).length),
  ' race.js',
  kb(race.code.length)
)
console.log(
  'packs',
  Object.entries(sizes)
    .map(([k, v]) => k + ' ' + kb(v))
    .join(', '),
  ' offline',
  kb(single.length)
)
