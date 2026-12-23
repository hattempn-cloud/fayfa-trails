// Four levels. `auto` starts from the device class, then moves by measured
// frame time, first the resolution and then the level.
export const levels = {
  low: {
    ratio: 0.94,
    samples: 2,
    taps: 0,
    sharpness: 0.7,
    bloom: false,
    shadow: 1280,
    range: 34,
    plants: { detail: 26, trees: 220, sparse: 620, bushes: 95, grass: 13 },
    houses: 150,
    side: 200,
    mirror: 0,
    reflect: 0,
  },
  medium: {
    ratio: 1.2,
    samples: 2,
    taps: 8,
    sharpness: 0.8,
    bloom: true,
    shadow: 1792,
    range: 45,
    plants: { detail: 42, trees: 340, sparse: 880, bushes: 150, grass: 22 },
    houses: 210,
    side: 300,
    mirror: 0.2,
    reflect: 1,
  },
  high: {
    ratio: 1.6,
    samples: 4,
    taps: 12,
    sharpness: 0.88,
    bloom: true,
    shadow: 2560,
    range: 56,
    plants: { detail: 68, trees: 480, sparse: 1150, bushes: 220, grass: 36 },
    houses: 300,
    side: 380,
    mirror: 0.06,
    reflect: 2,
  },
  ultra: {
    ratio: 2,
    samples: 4,
    taps: 20,
    sharpness: 0.95,
    bloom: true,
    shadow: 3584,
    range: 72,
    plants: { detail: 96, trees: 740, sparse: 1650, bushes: 320, grass: 52 },
    houses: 420,
    side: 520,
    mirror: 0.05,
    reflect: 3,
  },
}
export const order = ['low', 'medium', 'high', 'ultra']
export class Governor {
  constructor(phone) {
    this.level = phone ? 'medium' : 'high'
    this.scale = 1
    this.goal = phone ? 30 : 60
    this.reset()
  }
  reset() {
    this.t = 0
    this.n = 0
    this.good = 0
  }
  // Returns true when something changed.
  sample(dt) {
    if (dt > 0.4) return this.reset()
    this.t += dt
    if (++this.n < 40 || this.t < 1.8) return false
    const fps = this.n / this.t
    this.fps = fps
    this.t = this.n = 0
    const at = order.indexOf(this.level)
    if (fps < this.goal * 0.86) {
      this.good = 0
      if (this.scale > 0.72) this.scale = Math.max(0.7, this.scale - (fps < this.goal * 0.5 ? 0.2 : 0.1))
      else if (at > 0) {
        this.level = order[at - 1]
        this.scale = 1
      } else if (this.scale > 0.5) this.scale = Math.max(0.5, this.scale - 0.1)
      else return false
      return true
    }
    // Climb back slowly, and only the resolution, so it does not oscillate.
    if (fps > this.goal * 1.35 && ++this.good > 6 && this.scale < 1) {
      this.good = 0
      this.scale = Math.min(1, this.scale + 0.1)
      return true
    }
    return false
  }
}
