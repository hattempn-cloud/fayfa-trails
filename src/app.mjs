import { words, keysHelp } from './world/words.mjs'
import { loadSettings, saveSettings, loadProgress, saveProgress, wipe } from './world/save.mjs'
import { registry, getPack, runScript } from './packs.mjs'
import { listenForAudio } from './audio-entry.mjs'
import { isHandset } from './handset.mjs'
import { motors } from './credits.mjs'
// The shell: start screen, menus, map panel and in-game display. The world and
// the original race are separate scripts, loaded only when they are chosen.
globalThis.fayfaAssets = registry
const $ = (id) => document.getElementById(id),
  root = $('trails'),
  hud = $('hud'),
  panel = $('panel')
const s = loadSettings()
const w = (k) => words[k]?.[s.lang === 'ar' ? 0 : 1] ?? k
const name = (p) => (s.lang === 'ar' ? p.ar : p.en)
const life = new AbortController()
const coarse = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0
const phone = isHandset({
  ua: navigator.userAgent,
  platform: navigator.platform,
  touches: navigator.maxTouchPoints,
  mobile: navigator.userAgentData?.mobile,
  coarse: matchMedia('(pointer:coarse)').matches,
  shortSide: Math.min(screen.width, screen.height),
})
const sound = listenForAudio()
sound.muted = s.mute
let W, world, play, controls, chart, audio, mapLife
let fingers = matchMedia('(pointer:coarse)').matches,
  state = 'front',
  resumeTo = null,
  rotateSeen = false,
  last = 0

function speak(lang) {
  s.lang = lang
  document.documentElement.lang = lang
  root.dir = lang === 'ar' ? 'rtl' : 'ltr'
  root.lang = lang
  for (const e of root.querySelectorAll('[data-t]')) e.textContent = w(e.dataset.t)
  for (const e of root.querySelectorAll('[data-n]')) {
    e.setAttribute('aria-label', w(e.dataset.n))
    e.title = w(e.dataset.n)
  }
  $('sprint').setAttribute('aria-label', s.lang === 'ar' ? 'جري' : 'Run')
  front()
}
function front() {
  const save = loadProgress(),
    b = root.querySelector('[data-do=continue]')
  b.hidden = !save
  if (save) {
    const km = (save.metres / 1000).toFixed(1)
    $('saved').textContent =
      w(save.mode === 'walk' ? 'onFoot' : 'driving') +
      (s.lang === 'ar' ? '، ' : ', ') +
      km +
      (s.lang === 'ar' ? ' كم' : ' km')
  }
}
function trouble(key, err) {
  if (err) console.error(err.stack || err)
  $('trouble').textContent = w(key)
  $('trouble').hidden = false
  $('starting').hidden = true
  $('choices').hidden = false
}
const hasGl = () => {
  try {
    const g = document.createElement('canvas').getContext('webgl2')
    g?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!g
  } catch {
    return false
  }
}
function meter(f, key) {
  const v = Math.round(f * 100)
  $('starting').querySelector('i').style.width = v + '%'
  $('starting').querySelector('.bar').setAttribute('aria-valuenow', v)
  if (key) $('stage-name').textContent = w(key)
}
async function fetchAll(names) {
  const total = names.reduce((a, n) => a + PACKS[n], 0),
    got = {}
  meter(0.01, 'loadingData')
  await Promise.all(
    names.map((n) =>
      getPack(n, PACKS[n], (b) => {
        got[n] = b
        meter((0.5 * Object.values(got).reduce((a, q) => a + q, 0)) / total)
      })
    )
  )
}
const paint = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)))

async function explore(save, atGate = false) {
  if (state !== 'front') return
  if (!hasGl()) return trouble('noGl')
  state = 'loading'
  $('trouble').hidden = true
  $('choices').hidden = true
  $('starting').hidden = false
  const t0 = performance.now()
  try {
    await Promise.all([
      fetchAll(['shared', 'world']),
      document.fonts?.load('700 40px Cairo', 'فيفاء'),
      document.fonts?.load('600 40px Outfit'),
    ])
    await runScript('world')
    W = globalThis.fayfaWorld
    await paint()
    world = new W.Explorer($('view'), { phone, atlas: s.atlas })
    await world.load((f, key) => meter(0.5 + f * 0.45, key))
    controls = new W.Controls($('view'), {
      action: act,
      settings: s,
      signal: life.signal,
    })
    controls.onStick = stick
    play = new W.Play(world, controls, s, notice)
    chart = new W.Chart(world.ground, world.market)
    audio = new W.Soundscape(sound)
    audio.volume = s.volume
    audio.muted = s.mute
    if(atGate && !phone && s.quality==='auto') s.quality='ultra'
    quality()
    if (s.weather) world.setWeather(s.weather)
    play.begin(save)
    if(atGate) play.startAtGate()
    meter(0.97, 'shaders')
    await paint()
    // Compile before the curtain rises.
    size()
    play.warm(box.w, box.h)
    await paint()
    play.draw(box.w, box.h)
    await paint()
    play.draw(box.w, box.h)
    meter(1)
    $('view').addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      state = 'lost'
      hud.hidden = true
      $('front').hidden = false
      trouble('lost')
      $('choices').hidden = true
    })
    W.loadSound().then(() => audio.start())
    enter()
    globalThis.fayfaReady = performance.now() - t0
  } catch (e) {
    state = 'front'
    trouble('failed', e)
  }
}
function enter() {
  $('front').hidden = true
  hud.hidden = false
  state = 'play'
  play.paused = false
  controls.active = true
  mode()
  last = performance.now()
  requestAnimationFrame(loop)
  audio.start()
  if(!play.gateIntro) notice('view')
}
async function race() {
  if (state !== 'front') return
  if (!hasGl()) return trouble('noGl')
  state = 'loading'
  $('choices').hidden = true
  $('starting').hidden = false
  try {
    await fetchAll(['shared', 'race'])
    meter(0.9, 'shaders')
    await paint()
    life.abort()
    root.remove()
    document.getElementById('app-css').remove()
    const css = document.createElement('style')
    css.textContent = $('race-css').textContent
    document.head.append(css)
    document.body.insertAdjacentHTML('afterbegin', $('race-html').innerHTML)
    const back = document.createElement('button')
    back.className = 'glass'
    back.id = 'toTrails'
    back.innerHTML = '<span lang="ar">دروب فيفاء</span>'
    back.addEventListener('click', () => location.reload())
    document.querySelector('#home nav')?.prepend(back)
    globalThis.fayfaAudioEntry = sound
    sound.muted = false
    await runScript('race')
  } catch (e) {
    state = 'front'
    trouble('failed', e)
  }
}

// ---- play
const box = { w: 1, h: 1 }
function size() {
  const r = root.getBoundingClientRect()
  box.w = Math.max(1, Math.round(r.width))
  box.h = Math.max(1, Math.round(r.height))
  return box
}
function quality() {
  const g = play.governor,
    auto = s.quality === 'auto'
  world.setLevel(W.levels[auto ? g.level : s.quality], auto ? g.scale : 1)
}
function mode() {
  const m = controls.mode
  root.classList.toggle('fingers', fingers)
  root.classList.toggle('walking', m === 'walk')
  $('drivePads').hidden = !fingers || play.mode !== 'drive'
  $('walkPads').hidden = !fingers || m !== 'walk'
  $('gauge').hidden = play.mode !== 'drive'
  $('corner').hidden = !s.minimap
  if (m !== 'walk') sprint(false)
  portrait()
}
function sprint(on) {
  controls.sprint = on
  $('sprint').setAttribute('aria-pressed', String(on))
}
function portrait() {
  $('turnPhone').hidden = !(fingers && phone && !rotateSeen && innerHeight > innerWidth)
}
function stick(p) {
  const e = $('stick'),
    k = e.firstElementChild
  if (!p) {
    e.style.left = e.style.bottom = e.style.top = ''
    k.style.transform = ''
    return
  }
  const r = root.getBoundingClientRect()
  e.style.left = p.x0 - r.left - 64 + 'px'
  e.style.top = p.y0 - r.top - 64 + 'px'
  e.style.bottom = 'auto'
  const dx = p.x - p.x0,
    dy = p.y - p.y0,
    l = Math.hypot(dx, dy) || 1,
    q = Math.min(1, 46 / l)
  k.style.transform = `translate(${dx * q}px,${dy * q}px)`
}
let noteTimer
function say(text) {
  const n = $('note')
  n.textContent = text
  n.classList.add('on')
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => n.classList.remove('on'), 2600)
}
function banner(place, first) {
  const e = $('place')
  e.hidden = true
  e.querySelector('b').textContent = name(place)
  e.querySelector('small').textContent = W.trust[place.trust][s.lang === 'ar' ? 0 : 1]
  void e.offsetWidth
  e.hidden = false
  if (first) audio?.chime()
}
function notice(kind, place, first) {
  if (kind === 'in' || kind === 'out') {
    mode()
    audio?.door(kind === 'out')
    store()
  } else if (kind === 'near') {
    if(!play.gateIntro) banner(place,first)
  }
  else if (kind === 'arrived') {
    say(w('arrived') + ' ' + name(place))
    audio?.chime()
  } else if (kind === 'view') {
    mode()
    say(
      w(
        play.aerial
          ? 'viewAerial'
          : play.mode === 'walk'
            ? 'onFoot'
            : ['viewChase', 'viewClose', 'viewCabin'][play.view]
      )
    )
  } else say(w(kind))
}
// Shared by keys, buttons and the gamepad. Returns true when used.
function act(a) {
  if (state === 'menu') {
    if (a === 'menu' && panel.open) return (closePanel(), true)
    return false
  }
  if (state === 'map') {
    if (a === 'menu' || a === 'map') return (closeMap(), true)
    return false
  }
  if (state !== 'play') return false
  if (a === 'ride') play.ride()
  else if (a === 'camera') play.cycle()
  else if (a === 'aerial') play.fly()
  else if (a === 'recover') play.recover()
  else if (a === 'map') openMap()
  else if (a === 'menu') openPanel('menu')
  else if (a === 'help') openPanel('help')
  else if (a === 'lights') {
    play.lights = !play.lit
    say(w(play.lights ? 'lightsOn' : 'lightsOff'))
  } else if (a === 'weather') setWeather((s.weather + 1) % W.weathers.length)
  else if (a === 'mute') {
    mute(!s.mute)
    say(w(s.mute ? 'muted' : 'unmuted'))
  } else if (a === 'full') full()
  else if (a === 'sprint') sprint(!controls.sprint)
  else if (a === 'clear') play.setDestination(null)
  else if (a === 'rotateOk') {
    rotateSeen = true
    portrait()
  } else return false
  return true
}
function mute(on) {
  s.mute = on
  sound.muted = on
  if (audio) {
    audio.muted = on
    if (!on) audio.start()
  }
  saveSettings(s)
}
function setWeather(i) {
  s.weather = i
  play.lights = null
  world.setWeather(i)
  say(name(W.weathers[i]))
  saveSettings(s)
}
function full() {
  try {
    if (document.fullscreenElement) document.exitFullscreen()?.catch(() => {})
    else {
      const e = document.documentElement
      ;(e.requestFullscreen?.({ navigationUI: 'hide' }) ?? e.webkitRequestFullscreen?.())?.catch?.(() => {})
      if (phone) screen.orientation?.lock?.('landscape').catch(() => {})
    }
  } catch {}
}
function store() {
  if (play && (state === 'play' || state === 'menu' || state === 'map')) saveProgress(play.record())
}
function pause(on) {
  play.paused = on
  controls.active = !on
  controls.clear()
  if (on) controls.unlock()
  last = performance.now()
}

// ---- panels
const option = (id, values) =>
  `<select id="set-${id}" data-set="${id}">${values.map(([v, t]) => `<option value="${v}"${String(s[id]) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select>`
const slide = (id, a, b, st) =>
  `<input id="set-${id}" data-set="${id}" type="range" min="${a}" max="${b}" step="${st}" value="${s[id]}">`
const tick = (id) => `<input id="set-${id}" data-set="${id}" type="checkbox"${s[id] ? ' checked' : ''}>`
const line = (id, html) =>
  `<div class="set"><label for="set-${id}">${w(id === 'lang' ? 'language' : id)}</label>${html}</div>`
const skies = [
  ['نهار', 'Day'],
  ['بحر السحاب', 'Sea of cloud'],
  ['غروب', 'Sunset'],
  ['ليل', 'Night'],
  ['مطر', 'Rain'],
]
const colours = ['برتقالي', 'أبيض لؤلؤي', 'أخضر', 'ليموني', 'أزرق', 'أحمر', 'بنفسجي', 'رمادي داكن'],
  coloursEn = ['Orange', 'Pearl white', 'Green', 'Lime', 'Blue', 'Red', 'Violet', 'Dark grey']
const pages = {
  menu: () => [
    w('paused'),
    `<button class="act main" data-do="close">${w('resume')}</button>
     <div class="acts"><button class="act" data-do="map">${w('map')}</button><button class="act" data-do="recover">${w('recover')}</button>
     <button class="act" data-do="settings">${w('settings')}</button><button class="act" data-do="help">${w('controls')}</button>
     <button class="act" data-do="full">${w('full')}</button><button class="act" data-do="lights">${w('lights')}</button>
     <button class="act" data-do="about">${w('about')}</button><button class="act" data-do="home">${w('home')}</button></div>
     <p style="margin-top:16px">${play.seen.size} / ${W.places.length} ${w('seenOf')}</p>`,
  ],
  settings: () => [
    w('settings'),
    line(
      'lang',
      option('lang', [
        ['ar', 'العربية'],
        ['en', 'English'],
      ])
    ) +
      line(
        'quality',
        option(
          'quality',
          ['auto', 'low', 'medium', 'high', 'ultra'].map((q) => [q, w(q)])
        )
      ) +
      line(
        'weather',
        option(
          'weather',
          skies.map((n, i) => [i, n[+(s.lang !== 'ar')]])
        )
      ) +
      line('volume', slide('volume', 0, 1, 0.05)) +
      line('mute', tick('mute')) +
      line('look', slide('look', 0.3, 2.5, 0.05)) +
      line('steer', slide('steer', 0.5, 1.6, 0.05)) +
      line('invert', tick('invert')) +
      line('lock', tick('lock')) +
      line('bob', tick('bob')) +
      line(
        'traffic',
        option('traffic', [
          [0, w('none')],
          [1, w('light')],
          [2, w('busy')],
        ])
      ) +
      line('minimap', tick('minimap')) +
      (!play ? line('atlas', tick('atlas')) : '') +
      line(
        'model',
        option('model', [
          [0, 'Saqr GT'],
          [1, 'Barq R'],
          [2, 'Nimr'],
        ])
      ) +
      line(
        'paint',
        option(
          'paint',
          (s.lang === 'ar' ? colours : coloursEn).map((c, i) => [i, c])
        )
      ) +
      `<button class="act" data-do="reset">${w('reset')}</button>`,
  ],
  help: () => [
    w('controls'),
    s.lang === 'ar'
      ? `<h3>الجوال والآيباد</h3><p>في السيارة: التوجيه بالإبهام الأيسر، والبنزين والفرامل باليمين. اسحب أي مكان فارغ لتدير الكاميرا.</p><p>على الأقدام: حرك إبهامك الأيسر للمشي في كل الاتجاهات، واسحب يمين الشاشة للنظر. زر العداء يشغل الجري ويوقفه.</p><h3>الكمبيوتر</h3>${table()}<p style="margin-top:12px">حرك الكاميرا بسحب الفأرة، وقرّب بالعجلة. يد التحكم مدعومة. الركوب والنزول يعملان والسيارة واقفة.</p>`
      : `<h3>Phone and iPad</h3><p>In the car: steer with the left thumb; throttle and brake are on the right. Drag any empty area to turn the camera.</p><p>On foot: move the left thumb to walk in any direction and drag the right side to look. The runner button toggles running.</p><h3>Computer</h3>${table()}<p style="margin-top:12px">Drag the mouse to look and use the wheel to zoom. Gamepads work. Get in and out while the car is standing.</p>`,
  ],
  about: () => [
    w('about'),
    s.lang === 'ar'
      ? `<h3>مصادر الخريطة</h3><p>ارتفاعات الجبل من Copernicus GLO‑30 بدقة ٣٠ مترًا. مسارات الطرق وأسماء المعالم من OpenStreetMap. الغطاء النباتي من Sentinel‑2 وESA WorldCover.</p><h3>دقة المباني</h3><p>عند تفعيل تحديث المباني والمنتزهات، تظهر حدود ٨ مبانٍ من OpenStreetMap و٦٨ من GlobalBuildingAtlas. بقية المواقع تقديرات من صور Sentinel‑2. تتبع مرافق بردان والدفرة حدود المنتزهين المرسومة، ومواقع الجلسات تقريبية. يمكنك الرجوع إلى توزيع البيوت السابق من إعدادات البداية.</p><p>تفاصيل الواجهات والارتفاعات والمدرجات وحواف الطرق مولّدة. ممرات سوق النفيعة ومحلاته وموقع التالقة والمطل قيد الإنشاء تصميم تقريبي. أسماء المحلات خيالية وموقع نيد اللمة تقريبي.</p><p>اللعبة غير مخصصة للملاحة. طبقة الأطلس للاستخدام غير التجاري.</p><h3>المصادر</h3>${credits()}`
      : `<h3>Map data</h3><p>Elevation comes from Copernicus GLO‑30 at 30 m resolution, roads and landmark names from OpenStreetMap and land cover from Sentinel‑2 and ESA WorldCover.</p><h3>Accuracy</h3><p>With building updates enabled, 8 outlines come from OpenStreetMap and 68 from GlobalBuildingAtlas. Other sites are inferred from 10 m Sentinel‑2 imagery. Bardan and Dafra have mapped park boundaries and approximate facilities. Switch off the update at the start screen to restore the original house layout.</p><p>Facades, heights, terraces and road edges are approximations. Al Nafiah market, its old fig, alleys, shop names and unfinished outlook are an interpretation. Nayd Al Lamah has an approximate location.</p><p>For play only. The Atlas layer is for noncommercial use.</p><h3>Sources</h3>${credits()}`,
  ],
}
const table = () =>
  `<dl class="keys">${keysHelp
    .map(
      ([k, a, e]) =>
        `<dt>${k
          .split(' ')
          .map((q) => `<kbd>${q}</kbd>`)
          .join(' ')}</dt><dd>${s.lang === 'ar' ? a : e}</dd>`
    )
    .join('')}</dl>`
const credits = () => {
  const by =
    '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>'
  const link = (t, href) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${t}</a>`
  return `<div dir="ltr" style="text-align:start"><p>Roads, buildings, parks and places · © ${link('OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright')}, ODbL. Extract of December 2026, adapted.</p>
<p>${link('GlobalBuildingAtlas LoD1','https://doi.org/10.14459/2025mp1782307')} · Zhu, Chen, Zhang, Shi &amp; Wang (2025), via ${link('Source Cooperative','https://source.coop/tge-labs/globalbuildingatlas-lod1')}. Outlines selected and reprojected, heights adapted. ${link('CC BY-NC 4.0','https://creativecommons.org/licenses/by-nc/4.0/')}.</p>
<p>Heights: Copernicus DEM GLO‑30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Colour: contains modified Copernicus Sentinel data. Land cover: © ESA WorldCover project 2021, ${by}.</p>
<p>Engine recordings, cut and mixed for the game: ${motors.map((m) => `${link(esc(m.title), m.link)} by ${esc(m.author)}`).join('; ')}, ${by}. Other sounds: Freesound, CC0. Surfaces, skies and plants: ${link('Poly Haven', 'https://polyhaven.com/license')}, CC0.</p>
<p>Based on ${link('Fayfa Rush', 'https://github.com/n201n/fayfa-rush')} by ${link('@NawafAi_', 'https://x.com/NawafAi_')}, MIT. Three.js, MIT. Cairo, Outfit and Barlow Condensed fonts, OFL.</p></div>`
}
function openPanel(page) {
  if (state === 'play') {
    pause(true)
    store()
    state = 'menu'
  }
  const [title, html] = pages[page]()
  panel.dataset.page = page
  panel.querySelector('h2').textContent = title
  panel.querySelector('.body').innerHTML = html
  panel.querySelector('.body').scrollTop = 0
  if (!panel.open) panel.showModal?.() ?? panel.setAttribute('open', '')
}
function closePanel() {
  panel.close?.()
  if (state === 'menu') {
    state = 'play'
    pause(false)
    mode()
  }
}
panel.addEventListener('cancel', (e) => {
  e.preventDefault()
  closePanel()
})
panel.addEventListener('input', (e) => change(e.target))
function change(el) {
  const k = el.dataset.set
  if (!k) return
  const old = s[k]
  s[k] = el.type === 'checkbox' ? el.checked : typeof old === 'number' ? +el.value : el.value
  saveSettings(s)
  if (k === 'lang') {
    speak(s.lang)
    openPanel('settings')
  }
  if (k === 'mute') mute(s.mute)
  if (!play) return
  if (k === 'quality') {
    play.governor.scale = 1
    quality()
  } else if (k === 'weather') setWeather(s.weather)
  else if (k === 'volume') audio.volume = s.volume
  else if (k === 'model' || k === 'paint') play.restyle()
  else if (k === 'minimap') mode()
}

// ---- map
function openMap() {
  if (state !== 'play' && state !== 'menu') return
  panel.close?.()
  pause(true)
  state = 'map'
  $('map').hidden = false
  hud.hidden = true
  mapLife = new AbortController()
  const p = play.position
  chart.open(
    $('map').querySelector('canvas'),
    {
      pos: { x: p.x, z: p.z },
      yaw: play.heading,
      car: play.mode === 'walk' ? { x: play.vehicle.p.x, z: play.vehicle.p.z } : null,
      to: play.guide.to,
      route: () => play.guide.route,
      lang: s.lang,
    },
    card,
    mapLife.signal
  )
  card(play.guide.to)
  $('map').querySelector('canvas').focus({ preventScroll: true })
}
function closeMap() {
  mapLife?.abort()
  $('map').hidden = true
  hud.hidden = false
  state = 'play'
  pause(false)
  mode()
}
const metres = (m) => {
  const n = m >= 1000 ? (m / 1000).toFixed(1) : String(Math.round(m / 10) * 10)
  return n + (s.lang === 'ar' ? (m >= 1000 ? ' كم' : ' م') : m >= 1000 ? ' km' : ' m')
}
const esc = (t) =>
  String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
let chosen
function card(p) {
  chosen = p
  const c = $('card'),
    here = play.position,
    i = +(s.lang !== 'ar')
  if (!p) c.innerHTML = `<h2>${w('map')}</h2><p>${w('pick')}</p>`
  else {
    const a = play.ground.net.snap(here.x, here.z),
      b = play.ground.net.snap(p.x, p.z),
      r = a && b && play.ground.net.route(a, b)
    const y = Math.round(play.ground.height(p.x, p.z))
    const on = play.guide.to && play.guide.to.id === p.id && play.guide.to.x === p.x
    c.innerHTML = `<h2>${esc(name(p))}</h2>${p.trust ? `<span class="tag">${W.trust[p.trust][i]}</span>` : ''}${p.note ? `<p>${esc(p.note[i])}</p>` : ''}
     <p>${r ? `${metres(r.length)} ${w('byRoad')}` : w('noRoute')}${s.lang === 'ar' ? '، الارتفاع ' + y + ' م' : ', elevation ' + y + ' m'}</p>
     <button class="act main" data-do="${on ? 'stop' : 'go'}">${w(on ? 'stop' : 'go')}</button><button class="act" data-do="jump">${w('jump')}</button>`
  }
  $('list').innerHTML = [...chart.places]
    .sort((q, r) => Math.hypot(q.x - here.x, q.z - here.z) - Math.hypot(r.x - here.x, r.z - here.z))
    .map(
      (q) =>
        `<button data-place="${q.id}" aria-current="${p?.id === q.id}">${esc(name(q))}<span>${metres(Math.hypot(q.x - here.x, q.z - here.z))}</span></button>`
    )
    .join('')
}

// ---- clicks
root.addEventListener('click', (e) => {
  const place = e.target.closest('[data-place]')
  if (place) {
    const p = chart.places.find((q) => q.id === place.dataset.place)
    chart.selected = p
    chart.centre(p.x, p.z, Math.max(chart.view.k, 0.3))
    card(p)
    return
  }
  const b = e.target.closest('[data-do]')
  if (!b) return
  const a = b.dataset.do
  if (a === 'explore') return explore(null)
  if (a === 'gate') return explore(loadProgress(),true)
  if (a === 'continue') return explore(loadProgress())
  if (a === 'race') return race()
  if (a === 'lang') {
    speak(s.lang === 'ar' ? 'en' : 'ar')
    return saveSettings(s)
  }
  if (a === 'settings' || a === 'help' || a === 'about') return openPanel(a)
  if (a === 'close') {
    // A page opened from the pause menu goes back to it.
    if (state === 'menu' && panel.dataset.page !== 'menu') return openPanel('menu')
    return closePanel()
  }
  if (a === 'closeMap') return closeMap()
  if (a === 'in' || a === 'out') {
    chart.zoom(a === 'in' ? 1.45 : 1 / 1.45)
    return chart.draw()
  }
  if (a === 'me') return chart.centre(play.position.x, play.position.z, 0.45)
  if (a === 'go' || a === 'stop') {
    if (!play.setDestination(a === 'go' ? chosen : null)) say(w('noRoute'))
    store()
    return a === 'go' ? closeMap() : (chart.draw(), card(chosen))
  }
  if (a === 'jump') {
    play.travel(chosen)
    closeMap()
    return store()
  }
  if (a === 'home') {
    store()
    return location.reload()
  }
  if (a === 'reset') {
    wipe()
    if (!play) return (closePanel(), front())
    play.setDestination(null)
    play.travel(W.START)
    play.putCar(W.START.x, W.START.z, W.START.yaw, true)
    play.camera(0.02, true)
    state = 'menu'
    return closePanel()
  }
  if (a === 'map' && state === 'menu') return openMap()
  if (['recover', 'lights'].includes(a) && state === 'menu') {
    closePanel()
    return act(a)
  }
  if (a === 'full') return full()
  act(a)
  b.blur()
})

// ---- frame
const compass = $('compass').firstElementChild.getContext('2d')
function needle(yaw) {
  const g = compass,
    deg = ((yaw * 180) / Math.PI + 360) % 360
  g.clearRect(0, 0, 600, 68)
  g.textAlign = 'center'
  g.fillStyle = '#fff'
  const marks =
    s.lang === 'ar' ? { 0: 'ش', 90: 'ق', 180: 'ج', 270: 'غ' } : { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }
  for (let a = 0; a < 360; a += 15) {
    const d = ((a - deg + 540) % 360) - 180
    if (Math.abs(d) > 75) continue
    const x = 300 + d * 4
    if (marks[a]) {
      g.font = '700 34px Cairo, Outfit, sans-serif'
      g.fillText(marks[a], x, 46)
    } else g.fillRect(x - 1.5, a % 45 ? 26 : 18, 3, a % 45 ? 16 : 32)
  }
  g.fillStyle = '#ffd166'
  g.beginPath()
  g.moveTo(290, 0)
  g.lineTo(310, 0)
  g.lineTo(300, 12)
  g.fill()
}
let hudAge = 1,
  panelBox = null,
  saveAge = 0,
  shown = {}
const put = (id, v) => shown[id] !== v && (($(id).textContent = v), (shown[id] = v))
function display(dt) {
  hudAge += dt
  const cam = world.cam
  // Destination pin follows every frame; the rest is refreshed 12 times a second.
  const to = play.guide.to,
    pin = $('pin')
  let visible = false
  if (to) {
    const v = cam.position.clone().set(to.x, play.ground.lattice(to.x, to.z) + 9, to.z)
    const far = v.distanceTo(cam.position)
    v.project(cam)
    if (v.z < 1 && Math.abs(v.x) < 0.94 && v.y > -0.86 && v.y < 0.6 && far > 60) {
      const x = ((v.x + 1) / 2) * box.w,
        y = ((1 - v.y) / 2) * box.h,
        c = panelBox
      // The guidance box already names the destination, so the pin gives way to it.
      visible = !(c && x + c.pin > c.left && x - c.pin < c.right && y - 62 < c.bottom)
      pin.style.transform = `translate(${x}px,${y}px) translate(-50%,-120%)`
    }
  }
  if (pin.hidden === visible) pin.hidden = !visible
  if (hudAge < 0.08) return
  hudAge = 0
  const d = cam.getWorldDirection(cam.position.clone()),
    yaw = Math.atan2(d.x, -d.z)
  needle(yaw)
  if (play.mode === 'drive') {
    const v = play.vehicle
    put('kmh', Math.round(Math.abs(v.speed) * 3.6))
    put('gear', v.speed < -0.4 || v.gear < 0 ? 'R' : Math.abs(v.speed) < 0.4 && !v.throttle ? 'N' : v.gear)
  }
  const ride = $('ride'),
    can = play.rideable && (play.mode === 'walk' || Math.abs(play.vehicle.speed) < 3)
  if (ride.hidden === can) ride.hidden = !can
  if (can) {
    const t = w(play.mode === 'walk' ? 'getIn' : 'getOut')
    if (shown.ride !== t) ride.lastElementChild.textContent = shown.ride = t
  }
  const info = play.info,
    g = $('guide')
  g.hidden = !info
  if (info) {
    put('goal', name(to))
    const turn =
      info.turn && info.turnIn < 130
        ? (s.lang === 'ar'
            ? info.turn > 0
              ? 'منعطف لليمين بعد '
              : 'منعطف لليسار بعد '
            : info.turn > 0
              ? 'Right bend in '
              : 'Left bend in ') +
          metres(info.turnIn) +
          (s.lang === 'ar' ? '، ' : ', ')
        : ''
    put(
      'left',
      turn + (s.lang === 'ar' ? 'باقي ' : '') + metres(info.left) + (s.lang === 'ar' ? '' : ' left')
    )
    g.querySelector('svg').style.transform = `rotate(${info.bearing - yaw}rad)`
    pin.firstElementChild.textContent = name(to)
    pin.lastElementChild.textContent = metres(info.straight)
    const r = g.getBoundingClientRect()
    panelBox = { left: r.left, right: r.right, bottom: r.bottom, pin: (pin.offsetWidth || 110) / 2 + 6 }
  }
  if (s.minimap) {
    const p = play.position
    chart.corner(
      $('corner'),
      p,
      play.mode === 'walk' || play.aerial ? yaw : play.heading,
      play.guide.route,
      play.mode === 'walk' ? play.vehicle.p : null
    )
  }
}
function listen(dt) {
  const p = play.position,
    v = play.vehicle,
    walk = play.mode === 'walk',
    fast = Math.abs(v.speed) * 1.9
  const m = Math.hypot(p.x + 2, p.z - 81)
  const loose = Math.max(...v.wheels.map((q) => (q.touch ? [0, 0.5, 1][q.surface] : 0)))
  const limits = [0, 13.4, 22.4, 32, 41.8, 52, 69]
  let gear = play.voice ?? 1
  if (fast > limits[gear] && gear < 6) gear++
  else if (gear > 1 && fast < limits[gear - 1] * 0.88) gear--
  play.voice = gear
  audio.scene(
    {
      v: fast,
      gear,
      throttle: Math.abs(v.throttle),
      brake: v.brake > 0.05,
      slip: Math.max(...v.wheels.map((q) => q.slip)),
      steer: v.steer,
      dist: play.aerial ? play.drone.dist : play.view === 2 ? 1 : 6,
      view: !play.aerial && play.view === 2 ? 5 : 0,
      rain: W.U.uShower.value,
      loose,
      height: p.y,
      market: W.loudness(m, 12, 95),
      running: !walk,
      night: W.U.uNight.value > 0.5,
    },
    dt,
    play.paused
  )
  if (walk && !play.paused) {
    const k = play.walker,
      gap = k.speed > 4 ? 1.25 : 0.76
    if (k.grounded && k.stride - (play.lastFoot ?? 0) > gap) {
      play.lastFoot = k.stride
      audio.step(play.surface(), k.speed > 4)
    }
  }
  if (v.impact > 1.4) audio.event(v.impact > 5 ? 'wall' : 'hit', 0)
  v.impact = 0
}
function loop(now) {
  if (state === 'lost' || state === 'front') return
  requestAnimationFrame(loop)
  const dt = Math.max(0, (now - last) / 1000)
  // Behind a menu a few frames a second are enough.
  if (play.paused && dt < 0.12) return
  last = now
  if (state === 'map') return listen(dt)
  size()
  play.tick(dt)
  display(dt)
  play.draw(box.w, box.h)
  listen(dt)
  if (play.paused) return
  if (s.quality === 'auto' && play.time > 4 && play.governor.sample(dt)) quality()
  saveAge += dt
  if (saveAge > 5) {
    saveAge = 0
    store()
  }
}
// Touch and mouse layouts follow the last kind of pointer used.
root.addEventListener(
  'pointerdown',
  (e) => {
    const f = e.pointerType === 'touch'
    if (f !== fingers && (f || !coarse || e.pointerType === 'mouse')) {
      fingers = f
      if (play) mode()
    }
  },
  { capture: true }
)
const on = (t, n, f) => t.addEventListener(n, f, { signal: life.signal })
on(window, 'resize', () => play && (portrait(), state === 'map' && chart.draw()))
on(window, 'pagehide', store)
on(document, 'visibilitychange', () => {
  if (!document.hidden) return (last = performance.now())
  store()
  if (state === 'play') openPanel('menu')
})
on(document, 'pointerlockchange', () => {
  // Escape releases the mouse first; treat that as a pause request.
  if (
    !document.pointerLockElement &&
    play &&
    state === 'play' &&
    play.mode === 'walk' &&
    !play.aerial &&
    play.wasLocked
  )
    openPanel('menu')
  if (play) play.wasLocked = !!document.pointerLockElement
})
$('poster').src = $('poster-data')?.textContent || 'poster.jpg'
speak(s.lang)
if (DEBUG)
  globalThis.trails = {
    get play() {
      return play
    },
    get world() {
      return world
    },
    get controls() {
      return controls
    },
    get chart() {
      return chart
    },
    get audio() {
      return audio
    },
    get state() {
      return state
    },
    s,
  }
