import { clamp, floor, hypot, max, min, PI } from './math.js'

// The dragline: an elastic string with the spider as the weight on its end.
// `r` is how far each point is off the straight line, in pixels; `bob` is the spider's own offset.
const N = 28, STEP = 1 / 300
const RING = (2 * 3.1 * N) ** 2, SPRING = (2 * PI * 1.5) ** 2

export function createThread() {
  const r = new Float32Array((N + 1) * 2), v = new Float32Array((N + 1) * 2)
  const bob = { x: 0, y: 0, vx: 0, vy: 0 }
  let grab = null, awake = false, spare = 0

  function advance() {
    let goalX = 0, goalY = 0
    if (grab?.on === 'thread') {
      // The line is a little elastic: pulled sideways it lifts her, pulled down it stretches.
      const down = grab.at * grab.reach, extra = hypot(grab.x, down + grab.y) - down
      goalX = grab.x * 0.5; goalY = grab.y - 0.6 * extra
    }
    if (grab?.on === 'spider') {
      bob.x += (grab.x - bob.x) * 0.12; bob.y += (grab.y - bob.y) * 0.12; bob.vx = bob.vy = 0
    } else {
      const calm = 1 - (grab ? 9 : 1.7) * STEP
      bob.vx = (bob.vx + (goalX - bob.x) * SPRING * 0.5 * STEP) * calm; bob.x += bob.vx * STEP
      bob.vy = (bob.vy + (goalY - bob.y) * SPRING * STEP) * calm; bob.y += bob.vy * STEP
    }
    const keep = 1 - 2.4 * STEP
    for (let i = 2; i < N * 2; i++) v[i] = (v[i] + (r[i - 2] - 2 * r[i] + r[i + 2]) * RING * STEP) * keep
    for (let i = 2; i < N * 2; i++) r[i] += v[i] * STEP
    if (grab?.on === 'thread') {
      const i = grab.node, t = i / N
      r[i * 2] += (grab.x - bob.x * t - r[i * 2]) * 0.25; r[i * 2 + 1] += (grab.y - bob.y * t - r[i * 2 + 1]) * 0.25
      v[i * 2] = v[i * 2 + 1] = 0
    }
  }

  return {
    bob,
    step(dt) {
      if (!awake && !grab) return
      spare = min(0.05, spare + dt)
      for (; spare >= STEP; spare -= STEP) advance()
      let most = max(Math.abs(bob.x), Math.abs(bob.y), Math.abs(bob.vx) * 0.05, Math.abs(bob.vy) * 0.05)
      for (let i = 0; i < r.length; i++) most = max(most, Math.abs(r[i]), Math.abs(v[i]) * 0.02)
      awake = Boolean(grab) || most > 0.08
      if (!awake) this.rest()
    },
    take(on, at, reach) { grab = { on, at, reach, node: clamp(Math.round(at * N), 1, N - 1), x: 0, y: 0 }; awake = true },
    pull(x, y) {
      const far = hypot(x, y) || 1, most = min(280, 70 + grab.reach * 0.45), give = (most * Math.tanh(far / most)) / far
      grab.x = x * give; grab.y = y * give
    },
    release() { grab = null },
    nudge(vx, vy) { bob.vx += vx; bob.vy += vy; awake = true },
    /** Offset from the straight line at t, 0 at the top and 1 at the spider. */
    at(t) {
      const x = clamp(t) * N, i = min(N - 1, floor(x)), f = x - i
      return [r[i * 2] * (1 - f) + r[i * 2 + 2] * f, r[i * 2 + 1] * (1 - f) + r[i * 2 + 3] * f]
    },
    rest() { r.fill(0); v.fill(0); bob.x = bob.y = bob.vx = bob.vy = 0; grab = null; awake = false },
  }
}
