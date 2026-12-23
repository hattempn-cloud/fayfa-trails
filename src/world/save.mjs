// Versioned progress and settings in this browser. Storage may be missing or
// blocked inside an embedded page, so nothing depends on it.
const KEY = 'fayfa-trails'
export const VERSION = 1
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(KEY + ':' + k))
  } catch {
    return null
  }
}
const write = (k, v) => {
  try {
    localStorage.setItem(KEY + ':' + k, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
export const defaults = {
  lang: 'ar',
  quality: 'auto',
  volume: 0.8,
  mute: false,
  look: 1,
  steer: 1,
  invert: false,
  lock: true,
  weather: 0,
  traffic: 1,
  minimap: true,
  atlas: true,
  paint: 1,
  model: 2,
  bob: true,
}
const limits = {
  volume: [0, 1],
  look: [0.3, 2.5],
  steer: [0.5, 1.6],
  weather: [0, 4],
  traffic: [0, 2],
  paint: [0, 7],
  model: [0, 2],
}
export function loadSettings(raw = read('settings')) {
  const s = { ...defaults }
  if (raw && typeof raw === 'object')
    for (const k of Object.keys(defaults)) {
      const v = raw[k]
      if (typeof v !== typeof defaults[k]) continue
      if (limits[k] && !(v >= limits[k][0] && v <= limits[k][1])) continue
      if (k === 'lang' && v !== 'ar' && v !== 'en') continue
      if (k === 'quality' && !['auto', 'low', 'medium', 'high', 'ultra'].includes(v)) continue
      s[k] = v
    }
  return s
}
export const saveSettings = (s) => write('settings', s)
// Returns null unless the record is complete and inside the playable area.
export function checkProgress(p) {
  if (!p || p.v !== VERSION || !['drive', 'walk'].includes(p.mode)) return null
  const ok = (q) =>
    q && [q.x, q.z, q.yaw].every(Number.isFinite) && Math.abs(q.x) < 2340 && Math.abs(q.z) < 2440
  if (!ok(p.car) || !ok(p.foot)) return null
  return {
    v: VERSION,
    mode: p.mode,
    car: p.car,
    foot: { pitch: 0, ...p.foot },
    to: typeof p.to === 'string' ? p.to : null,
    seen: Array.isArray(p.seen) ? p.seen.filter((s) => typeof s === 'string') : [],
    metres: Number.isFinite(p.metres) ? p.metres : 0,
  }
}
export const loadProgress = () => checkProgress(read('progress'))
export const saveProgress = (p) => write('progress', { v: VERSION, ...p })
export function wipe() {
  try {
    localStorage.removeItem(KEY + ':progress')
  } catch {}
}
