/**
 * A spring in Apple's two designer terms instead of mass / stiffness / damping:
 *   damping  — 1 settles without overshoot, below 1 it bounces;
 *   response — roughly how fast it gets there, in seconds. Not a duration.
 *
 * It always moves from the value on screen with the velocity it already has, so
 * a new target halfway through bends the motion instead of restarting it.
 */
export interface SpringOpts {
  damping?: number
  response?: number
  /** initial velocity in units per second; keeps the current one when omitted */
  velocity?: number
  onRest?: () => void
}

export class Spring {
  value: number
  velocity = 0
  target: number
  private raf = 0
  private last = 0
  private damping = 1
  private response = 0.35
  private onRest?: () => void

  constructor(
    value: number,
    private onFrame: (v: number) => void,
    /** how close counts as arrived: 0.5 for pixels, 0.002 for a 0…1 progress */
    private eps = 0.5,
  ) {
    this.value = value
    this.target = value
  }

  /** Put the value somewhere at once: a finger is holding it. */
  set(v: number) {
    this.stop()
    this.value = v
    this.target = v
    this.velocity = 0
    this.onFrame(v)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.onRest = undefined
  }

  to(target: number, { damping = 1, response = 0.35, velocity, onRest }: SpringOpts = {}) {
    this.target = target
    this.damping = damping
    this.response = response
    if (velocity !== undefined) this.velocity = velocity
    this.onRest = onRest
    // frames do not run in a hidden tab: land at once rather than hang halfway
    if (document.hidden) return this.finish()
    if (!this.raf) {
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    }
  }

  private finish() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.value = this.target
    this.velocity = 0
    this.onFrame(this.value)
    const done = this.onRest
    this.onRest = undefined
    done?.()
  }

  private tick = (now: number) => {
    // a dropped frame must not blow the spring up
    let dt = Math.min(0.064, Math.max(0, (now - this.last) / 1000))
    this.last = now
    const w = (2 * Math.PI) / this.response
    const k = w * w
    const c = 2 * this.damping * w
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240)
      this.velocity += (-k * (this.value - this.target) - c * this.velocity) * h
      this.value += this.velocity * h
      dt -= h
    }
    if (Math.abs(this.value - this.target) < this.eps && Math.abs(this.velocity) < this.eps * 20) return this.finish()
    this.onFrame(this.value)
    this.raf = requestAnimationFrame(this.tick)
  }
}

/** Where a flick would come to rest, as scrolling decelerates. Velocity in px/s. */
export const project = (velocity: number, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate)

/** Past the edge the sheet follows less and less: «nothing more here», not a hard stop. */
export const rubberband = (over: number, size: number, k = 0.55) => (over * size * k) / (size + k * Math.abs(over))

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
