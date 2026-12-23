import { clamp, hypot, abs } from '../core.mjs'
// One place for the keyboard, mouse, touch and gamepad. Every finger keeps
// its own role by pointerId, so steering, a pedal and the camera work at once.
const hold = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'hand',
  ShiftLeft: 'run',
  ShiftRight: 'run',
}
const tap = {
  KeyE: 'ride',
  KeyC: 'camera',
  KeyV: 'aerial',
  KeyM: 'map',
  KeyR: 'recover',
  KeyL: 'lights',
  KeyH: 'help',
  KeyT: 'weather',
  KeyN: 'mute',
  KeyF: 'full',
  Escape: 'menu',
  KeyP: 'menu',
}
export class Controls {
  constructor(surface, { action, settings, signal }) {
    this.surface = surface
    this.action = action
    this.s = settings
    this.keys = new Set()
    this.pointers = new Map()
    this.buttons = new Set()
    this.look = { x: 0, y: 0, zoom: 0, idle: 9 }
    this.stick = { x: 0, y: 0 }
    this.steer = 0
    this.active = false
    this.mode = 'drive'
    this.touch = false
    this.sprint = false
    const on = (el, name, fn, opt = {}) => el.addEventListener(name, fn, { signal, ...opt })
    on(window, 'keydown', (e) => this.key(e, true))
    on(window, 'keyup', (e) => this.key(e, false))
    for (const n of ['blur', 'pagehide']) on(window, n, () => this.clear())
    on(document, 'visibilitychange', () => document.hidden && this.clear())
    // Rotating the phone moves every pad; drop the fingers held on the old layout.
    on(window, 'resize', () => this.clear(true))
    on(window, 'orientationchange', () => this.clear(true))
    const root = surface.parentElement
    on(root, 'contextmenu', (e) => e.preventDefault())
    for (const n of ['gesturestart', 'gesturechange', 'dblclick']) on(root, n, (e) => e.preventDefault())
    // Older WebKit ignores touch-action for pinches that start on two pads.
    on(root, 'touchmove', (e) => !e.target.closest?.('[data-scroll]') && e.cancelable && e.preventDefault(), {
      passive: false,
    })
    on(root, 'pointerdown', (e) => this.down(e))
    on(window, 'pointermove', (e) => this.move(e))
    for (const n of ['pointerup', 'pointercancel']) on(window, n, (e) => this.up(e))
    on(root, 'lostpointercapture', (e) => this.up(e))
    on(
      surface,
      'wheel',
      (e) => {
        if (!this.active) return
        e.preventDefault()
        this.look.zoom += clamp(e.deltaY, -120, 120) / 400
      },
      { passive: false }
    )
    on(document, 'mousemove', (e) => {
      if (this.active && document.pointerLockElement === surface) this.turn(e.movementX, e.movementY, 0.0021)
    })
  }
  key(e, down) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const h = hold[e.code]
    if (!down) {
      if (h) this.keys.delete(e.code)
      return
    }
    if (e.target?.matches?.('input,select,textarea') && e.code !== 'Escape') return
    if (h && this.active) {
      // Space must not press the last focused button.
      e.preventDefault()
      document.activeElement?.blur?.()
      this.keys.add(e.code)
      this.pad = false
    } else if (tap[e.code] && !e.repeat && this.action(tap[e.code], e)) e.preventDefault()
  }
  held(name) {
    for (const k of this.keys) if (hold[k] === name) return true
    return false
  }
  turn(dx, dy, rate) {
    this.look.x += dx * rate * this.s.look
    this.look.y += dy * rate * this.s.look * (this.s.invert ? -1 : 1)
    this.look.idle = 0
  }
  down(e) {
    if (!this.active || this.pointers.has(e.pointerId)) return
    const finger = e.pointerType !== 'mouse'
    const hit = e.target.closest?.('[data-hold]')
    const p = {
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      finger,
    }
    if (hit) {
      p.role = hit.dataset.hold
      p.el = hit
      hit.classList.add('on')
    } else if (e.target === this.surface || e.target.closest?.('[data-look]')) {
      const box = this.surface.getBoundingClientRect(),
        u = (e.clientX - box.left) / box.width,
        v = (e.clientY - box.top) / box.height
      if (finger && this.mode === 'walk' && u < 0.42 && v > 0.3 && !this.has('stick')) p.role = 'stick'
      else p.role = 'look'
    } else return
    e.preventDefault()
    this.pointers.set(e.pointerId, p)
    try {
      ;(p.el ?? this.surface).setPointerCapture(e.pointerId)
    } catch {}
    if (p.role === 'stick') this.onStick?.(p)
    if (p.role === 'steer') this.wheel(p)
    if (p.role === 'look' && !finger && this.mode === 'walk' && this.s.lock) this.lock()
  }
  lock() {
    try {
      this.surface.requestPointerLock?.()?.catch?.(() => {})
    } catch {}
  }
  unlock() {
    if (document.pointerLockElement) document.exitPointerLock?.()
  }
  has(role) {
    for (const p of this.pointers.values()) if (p.role === role) return p
    return null
  }
  move(e) {
    const p = this.pointers.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (p.role === 'look') {
      const other = [...this.pointers.values()].find((o) => o !== p && o.role === 'look')
      if (other && this.mode === 'aerial') {
        const a = hypot(p.x - other.x, p.y - other.y),
          b = hypot(e.clientX - other.x, e.clientY - other.y)
        this.look.zoom += (a - b) / 160
      } else if (document.pointerLockElement !== this.surface) this.turn(dx, dy, p.finger ? 0.0052 : 0.0036)
    }
    p.x = e.clientX
    p.y = e.clientY
    if (p.role === 'stick') {
      const R = 52,
        ox = p.x - p.x0,
        oy = p.y - p.y0,
        l = hypot(ox, oy)
      // The base follows a thumb that slides past the rim.
      if (l > R * 1.6) {
        p.x0 += ox * (1 - (R * 1.6) / l)
        p.y0 += oy * (1 - (R * 1.6) / l)
      }
      const k = l < 7 ? 0 : clamp((l - 7) / (R - 7)) / l
      this.stick.x = ox * k
      this.stick.y = -oy * k
      this.onStick?.(p)
    } else if (p.role === 'steer') this.wheel(p)
  }
  wheel(p) {
    const b = p.el.getBoundingClientRect(),
      half = b.width * 0.4,
      u = clamp((p.x - b.left - b.width / 2) / half, -1, 1),
      dead = 0.07
    this.steer = abs(u) < dead ? 0 : (u - Math.sign(u) * dead) / (1 - dead)
    p.el.style.setProperty('--turn', this.steer)
  }
  up(e) {
    const p = this.pointers.get(e.pointerId)
    if (!p) return
    this.pointers.delete(e.pointerId)
    this.free(p)
  }
  free(p) {
    if (p.role === 'stick') {
      this.stick.x = this.stick.y = 0
      this.onStick?.(null)
    } else if (p.role === 'steer') {
      this.steer = 0
      p.el.style.setProperty('--turn', 0)
    }
    if (p.el && ![...this.pointers.values()].some((o) => o.el === p.el)) p.el.classList.remove('on')
  }
  // Release everything held. Called on blur, rotation, menus and mode changes.
  clear(fingers = false) {
    if (!fingers) this.keys.clear()
    for (const p of this.pointers.values()) this.free(p)
    this.pointers.clear()
    this.stick.x = this.stick.y = this.steer = 0
    this.look.x = this.look.y = this.look.zoom = 0
  }
  gamepad() {
    const g = navigator.getGamepads?.()
    const p = g && [...g].find((q) => q?.connected && q.mapping === 'standard')
    if (!p) return null
    const ax = (i) => (abs(p.axes[i]) < 0.14 ? 0 : (p.axes[i] - Math.sign(p.axes[i]) * 0.14) / 0.86),
      b = (i) => p.buttons[i]?.value ?? 0
    const names = { 0: 'ride', 3: 'camera', 1: 'recover', 8: 'map', 9: 'menu' }
    for (const i of Object.keys(names)) {
      const was = this.before?.[i],
        now = b(i) > 0.5
      if (now && !was) this.action(names[i])
      ;(this.before ??= {})[i] = now
    }
    return {
      x: ax(0),
      y: -ax(1),
      lx: ax(2),
      ly: ax(3),
      gas: b(7),
      brake: b(6),
      hand: b(5) > 0.5,
      run: b(10) > 0.5 || b(4) > 0.5,
    }
  }
  read(dt) {
    const g = this.active ? this.gamepad() : null
    if (g && (g.lx || g.ly)) this.turn(g.lx * dt * 640, g.ly * dt * 460, 0.0045)
    const k = (n) => +(this.active && this.held(n)),
      x = k('right') - k('left'),
      y = k('up') - k('down')
    const out = (this.out ??= { move: {}, drive: {} })
    out.move.x = clamp(x + this.stick.x + (g?.x ?? 0), -1, 1)
    out.move.y = clamp(y + this.stick.y + (g?.y ?? 0), -1, 1)
    out.move.run = !!(k('run') || this.sprint || this.has('run') || g?.run)
    const touchSteer = this.steer * this.s.steer
    out.drive.steer = clamp(x + touchSteer + (g?.x ?? 0), -1, 1)
    out.drive.throttle = clamp(k('up') + +!!this.has('gas') + (g?.gas ?? 0))
    out.drive.brake = clamp(k('down') + +!!this.has('brake') + (g?.brake ?? 0))
    out.drive.hand = !!(k('hand') || this.has('hand') || g?.hand)
    return out
  }
  // Take the accumulated look movement for this frame.
  gaze(dt) {
    const l = this.look,
      g = (this.g ??= {})
    g.x = l.x
    g.y = l.y
    g.zoom = l.zoom
    l.x = l.y = l.zoom = 0
    l.idle += dt
    if (this.has('look')) l.idle = 0
    g.idle = l.idle
    return g
  }
}
