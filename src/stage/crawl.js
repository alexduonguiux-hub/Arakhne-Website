import { atan2, clamp, cos, exp, hypot, min, sin } from './math.js'

// Where the poster's spider goes. Spiders do not stroll: she runs a stretch, checks herself for
// a moment, runs on, and now and then stands and feels about before she picks another way. She
// never leaves the page. Lengths are in poster px from its centre, y down; `turn` 0 faces down.
const wrap = a => atan2(sin(a), cos(a))

/** `reach` is how far from the centre she may go, [x, y]; `pace` is her walking speed in px/s. */
export function createCrawl({ x, y, turn, reach, pace }) {
  const her = { x, y, turn }
  let speed = 0, spin = 0, wait = 0.6, clock = 0, goal = null, haste = 1, burst = 1, halt = 0

  /** The best of a few random spots: far enough to be worth it, and not straight behind her. */
  function choose() {
    let best = null, most = -Infinity
    for (let i = 0; i < 7; i++) {
      const a = [(Math.random() * 2 - 1) * reach[0], (Math.random() * 2 - 1) * reach[1]], far = hypot(a[0] - her.x, a[1] - her.y)
      const score = min(far, 240) - 45 * Math.abs(wrap(atan2(a[0] - her.x, a[1] - her.y) - her.turn)) + 60 * Math.random()
      if (score > most) { most = score; best = a }
    }
    return best
  }

  return {
    her,
    step(dt) {
      clock += dt
      if (!goal && (wait -= dt) <= 0) { goal = choose(); haste = 0.62 + 0.55 * Math.random(); burst = 0.5 + 1.5 * Math.random(); halt = 0 }
      // Runs come in bursts, with short checks between them.
      if (goal && (burst -= dt) <= 0) {
        if (halt <= 0) halt = 0.14 + 0.5 * Math.random() ** 2
        else if ((halt -= dt) <= 0) burst = 0.5 + 1.8 * Math.random()
      }
      let steer = 0, go = 0
      if (goal) {
        const dx = goal[0] - her.x, dy = goal[1] - her.y, far = hypot(dx, dy)
        // She does not walk a ruler's line.
        const off = wrap(atan2(dx, dy) - her.turn) + 0.4 * sin(clock * 1.9) * clamp(far / 160)
        const run = halt > 0 ? 0 : 1
        steer = clamp(off * 3.5, -2.3, 2.3) * (0.2 + 0.8 * run)
        go = run * haste * pace * clamp(1.25 - Math.abs(off) * 0.8, 0.12, 1) * clamp(far / 45, 0.35, 1)
        if (far < 16) {
          goal = null
          wait = Math.random() < 0.3 ? 0 : 0.5 + 1.9 * Math.random()
        }
      }
      speed += (go - speed) * (1 - exp(-dt * (go > speed ? 9 : 15)))
      spin += (steer - spin) * (1 - exp(-dt * 9))
      her.turn += spin * dt
      her.x = clamp(her.x + sin(her.turn) * speed * dt, -reach[0] - 20, reach[0] + 20)
      her.y = clamp(her.y + cos(her.turn) * speed * dt, -reach[1] - 20, reach[1] + 20)
    },
  }
}
