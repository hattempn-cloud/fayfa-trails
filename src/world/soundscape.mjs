import { AudioRack } from '../sound.mjs'
import { clamp, smooth, min, max, hypot, rng } from '../core.mjs'
// Engine and rain voices come from the race's sound rack. Footsteps, gravel,
// valley wind and the market murmur are synthesised here.
export class Soundscape extends AudioRack {
  connect(c) {
    super.connect(c)
    if (!this.ready || this.noise) return
    const n = c.sampleRate * 3,
      b = (this.noise = c.createBuffer(1, n, c.sampleRate)),
      d = b.getChannelData(0),
      r = rng(911)
    let brown = 0
    for (let i = 0; i < n; i++) {
      const w = r() * 2 - 1
      brown = (brown + 0.03 * w) / 1.03
      d[i] = 0.35 * w + brown * 4
    }
    // Fade the ends together so the loop has no click.
    for (let i = 0; i < 2000; i++) d[i] = (d[i] * i + d[n - 2000 + i] * (2000 - i)) / 2000
    const loop = (type, f, q, rate = 1) => {
      const g = this.gain(0, this.amb),
        flt = this.filter(type, f, q, g),
        src = c.createBufferSource()
      src.buffer = b
      src.loop = true
      src.loopEnd = (n - 2000) / c.sampleRate
      src.playbackRate.value = rate
      src.connect(flt)
      src.start()
      return { g: g.gain, f: flt.frequency, q: flt.Q }
    }
    this.wind = loop('lowpass', 420, 0.6, 0.8)
    this.gust = loop('bandpass', 700, 1.2, 0.6)
    this.stones = loop('bandpass', 2100, 0.7, 1)
    // Voices: slow swells of three formant bands, never intelligible speech.
    this.crowd = [
      [430, 4.5],
      [760, 5.5],
      [1180, 7],
    ].map(([f, q], i) => loop('bandpass', f, q, 0.55 + i * 0.13))
  }
  burst(vol, freq, q, length, rate = 1, pan = 0) {
    if (!this.ready || this.muted) return
    const c = this.ctx,
      t = c.currentTime,
      g = c.createGain(),
      f = c.createBiquadFilter(),
      s = c.createBufferSource(),
      p = c.createStereoPanner()
    f.type = 'bandpass'
    f.frequency.value = freq
    f.Q.value = q
    p.pan.value = pan
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0004, t + length)
    s.buffer = this.noise
    s.playbackRate.value = rate
    s.connect(f)
    f.connect(g)
    g.connect(p)
    p.connect(this.master)
    s.start(t, this.random() * 2, length + 0.05)
    s.onended = () => p.disconnect()
  }
  step(surface, run) {
    const r = this.random(),
      k = run ? 1.5 : 1,
      side = ((this.foot = !this.foot) ? 1 : -1) * 0.12
    if (surface === 'stone') {
      this.burst(0.16 * k, 1500 + 500 * r, 1.4, 0.07, 1, side)
      this.burst(0.2 * k, 190 + 40 * r, 1.6, 0.1, 0.8, side)
    } else if (surface === 'road') this.burst(0.17 * k, 900 + 400 * r, 0.9, 0.09, 0.9, side)
    else {
      this.burst(0.16 * k, 2600 + 900 * r, 0.7, 0.13, 1, side)
      this.burst(0.12 * k, 420 + 90 * r, 0.9, 0.12, 0.8, side)
    }
  }
  door(open) {
    if (!this.ready || this.muted) return
    this.play('clutch', 0.6, open ? 0.62 : 0.5, 0, this.master)
    this.burst(0.35, open ? 240 : 150, 1.1, open ? 0.12 : 0.19, 0.7)
  }
  chime() {
    this.play('select', 0.3, 1.5, 0, this.master)
    this.play('select', 0.24, 1.9, 0, this.master, 0.12)
  }
  // `s`: { v, gear, throttle, brake, slip, steer, dist, view, rain, loose,
  //        height, market, running, night }
  scene(s, dt, paused) {
    if (!this.ready) return
    const you = (this.you ??= {
      d: 0,
      x: 0,
      dir: 1,
      boost: false,
      water: 0,
      waterSide: 0,
    })
    you.v = s.v
    you.gear = s.gear
    you.slip = clamp(s.slip)
    you.brake = s.brake
    you.throttle = s.throttle
    you.steer = s.steer
    you.turn = 0
    you.water = s.rain * 0.4
    const race = (this.fake ??= { cars: [], you, clock: 1 })
    race.rain = s.rain > 0
    this.update(race, { gas: s.throttle }, s.running, paused, dt, s.view, s.dist, 1, s.rain)
    const t = this.ctx.currentTime
    if (paused || this.muted) {
      for (const a of [this.wind, this.gust, this.stones, ...this.crowd]) this.set(a.g, 0, 0.1)
      return
    }
    // Dry asphalt has no spray; loose ground adds gravel instead.
    if (s.running)
      for (const w of this.spray)
        this.set(w.g, s.rain * 0.3 * smooth(2, 20, s.v) + 0.02 * smooth(4, 24, s.v), 0.05)
    this.set(this.stones.g, s.running ? s.loose * smooth(0.4, 9, s.v) * 0.5 : 0, 0.06)
    this.set(this.stones.f, 1500 + s.v * 60, 0.1)
    const inside = s.view === 5 && s.running
    const breeze = 0.5 + 0.5 * Math.sin(t * 0.23) * Math.sin(t * 0.071 + 1.3)
    const high = smooth(900, 1750, s.height)
    this.set(
      this.wind.g,
      (0.05 + 0.11 * high * breeze + 0.16 * smooth(8, 30, s.v)) * (inside ? 0.35 : 1),
      0.4
    )
    this.set(this.wind.f, 260 + 340 * breeze + s.v * 14, 0.4)
    this.set(this.gust.g, 0.035 * high * breeze * breeze * (inside ? 0.2 : 1), 0.6)
    this.crowd.forEach((c, i) => {
      const swell = 0.55 + 0.45 * Math.sin(t * (1.7 + i * 0.6) + i * 2.1) * Math.sin(t * (0.53 + i * 0.21))
      this.set(c.g, s.market * swell * [0.2, 0.13, 0.07][i] * (inside ? 0.3 : 1), 0.12)
    })
    // Cups and trays now and then.
    if (s.market > 0.25 && t > (this.nextCup ?? 0)) {
      this.nextCup = t + 0.8 + this.random() * 3.4
      this.play('select', 0.035 * s.market, 2.3 + this.random() * 1.2, this.random() * 1.4 - 0.7, this.master)
    }
    this.set(
      this.birds.g,
      (s.night ? 0.02 : 0.075) * (1 - s.rain) * (1 - smooth(2, 16, s.v)) * (1 - 0.6 * s.market),
      0.3
    )
  }
  end() {
    if (this.entry) this.entry.muted = true
    this.muted = true
    this.ctx?.close().catch(() => {})
    this.ready = false
  }
}
export const loudness = (d, near, far) => 1 - smooth(near, far, d)
