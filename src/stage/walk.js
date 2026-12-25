import { abs, sin, cos, PI, min, max, hypot, atan2, clamp, ramp, add, sub, mul, dot, cross, unit, qmul, qinv, qrot, qaxis } from './math.js'

// Leg solver from the model's own source (gait.mjs), in its units: 5000 to the metre.
const UNITS = 5000
const poses = [
  [[0, 613, 0], [0, 774, 0]],
  [[392, -140, -41], [529, 101, -64]],
  [[428, -324, -93], [492, -318, -104]],
  [[132, -625, -21], [281, -845, -13]],
]
const sockets = [[49, 93, -6], [68, 57, -4], [65, 16, -3], [45, -19, -2]]
const spans = [871, 606, 630, 957]
const ratios = [[0.315, 0.067, 0.294, 0.226, 0.098], [0.326, 0.052, 0.267, 0.225, 0.13], [0.34, 0.047, 0.268, 0.24, 0.105], [0.303, 0.052, 0.319, 0.212, 0.114]]
const poles = [[1, 0.54, 0.69], [0.06, 0.53, 1.13], [0.35, 0.55, 1.24], [1, -0.3, 1.1]]
const profiles = [[1.13, 0.35, 0.28, -0.95, -1.24], [1.14, 0.3, 0.19, -0.94, -1.16], [1.3, 0.18, 0.06, -0.87, -1.09], [1.24, 0.24, 0.18, -0.91, -1.07]]
const side = (s, p) => [s * p[0], p[1], p[2]]

function basis(X, Y, Z) {
  const [a, d, g] = X, [b, e, h] = Y, [c, f, i] = Z
  if (a + e + i > 0) return unit([h - f, c - g, d - b, 1 + a + e + i])
  if (a > e && a > i) return unit([1 + a - e - i, b + d, c + g, h - f])
  if (e > i) return unit([b + d, 1 - a + e - i, f + h, c - g])
  return unit([c + g, f + h, 1 - a - e + i, d - b])
}

function fit(leg, goal, swing = 0, lift = 0, curl = 0) {
  const { j, s, root, lengths } = leg
  const v = sub(goal, root), axis = unit(v), distance = min(spans[j] * 0.993, hypot(...v))
  const pole = side(s, poles[j])
  if (j === 1 && s > 0) pole[1] = 0.61
  pole[2] += swing + 0.27 * lift
  pole[1] += 0.11 * lift
  const bend = unit(sub(pole, mul(axis, dot(axis, pole)))), z = unit(cross(axis, bend))
  const K = profiles[j].slice()
  if (j === 3 && s === 1) K.splice(0, 5, 0.99, 0.16, -0.54, -0.26, -0.57)
  K[0] += 0.18 * lift; K[2] += 0.19 * curl; K[3] -= 0.16 * lift; K[4] -= 0.46 * curl
  const arc = k => {
    let x = 0, y = 0
    for (let i = 0; i < 5; i++) { x += lengths[i] * cos(K[i] * k); y += lengths[i] * sin(K[i] * k) }
    return [x, y]
  }
  let a = 0, b = 1.95
  for (let i = 0; i < 23; i++) {
    const k = (a + b) / 2, [x, y] = arc(k)
    if (x * x + y * y > distance * distance) a = k; else b = k
  }
  const k = (a + b) / 2, [x, y] = arc(k), turn = -atan2(y, x)
  return K.map(bendAt => {
    const theta = turn + bendAt * k, d = add(mul(axis, cos(theta)), mul(bend, sin(theta)))
    return basis(cross(d, z), d, z)
  })
}

const legs = []
for (const s of [1, -1]) {
  for (let j = 0; j < 4; j++) {
    const leg = { j, s, root: side(s, sockets[j]), lengths: ratios[j].map(t => t * spans[j]), first: 3 + legs.length * 5 }
    leg.zero = fit(leg, side(s, poses[j][s > 0 ? 1 : 0]))
    legs.push(leg)
  }
}
const angles = (leg, frames) => {
  let previous = [0, 0, 0, 1]
  return frames.map((q, k) => {
    const world = qmul(q, qinv(leg.zero[k])), local = qmul(qinv(previous), world)
    previous = world
    return local
  })
}

// Resting footholds on a web, in metres from the body: hind, two middle, front pair.
const stance = [[0.071, 0.139], [0.112, 0.043], [0.112, -0.034], [0.075, -0.139]]

// One full cycle of a leg covers this much ground (metres of spider); feet are down for DUTY of it.
const STRIDE = 0.08, DUTY = 0.64
const easeSwing = t => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2)

/**
 * Lets the spider walk anywhere on a web. The gait clock runs on the ground she covers, not
 * on time, so the legs always match her speed. Legs lift in two sets of four, each set
 * rippling from hind to front; a planted foot stays on its strand, even while that moves.
 */
export function createWalker(footholds, { sway, onStep }) {
  const feet = legs.map(({ j, s }, i) => ({
    offset: ((j + (s > 0 ? 0 : 1)) % 2) * 0.5 - j * 0.055, at: null, from: null, to: null, t: 1, time: 0.2, phase: i * 0.77, ready: true,
  }))
  let last = null, pace = 0, cycle = 0, trail = 0

  const snap = (x, y, reach) => {
    let best = null, d = reach * reach
    for (const p of footholds) {
      const k = (p[0] - x) ** 2 + (p[1] - y) ** 2
      if (k < d) { d = k; best = p }
    }
    return best || [x, y, 0]
  }

  /**
   * body: { x, y, turn, size } in web metres and radians; `size` is spider scale over web scale.
   * Returns joint rotations keyed by joint index, plus the sway of the body itself.
   */
  function update(body, dt, clock, depth) {
    const c = cos(body.turn), s = sin(body.turn), { size } = body
    const toWeb = (x, y) => [body.x + (x * c - y * s) * size, body.y + (x * s + y * c) * size]
    const toBody = (x, y) => {
      const a = (x - body.x) / size, b = (y - body.y) / size
      return [a * c + b * s, b * c - a * s]
    }
    const same = last && hypot(body.x - last.x, body.y - last.y) < 0.12, before = same ? last : body
    const step = max(dt, 1 / 240)
    const vx = clamp((body.x - before.x) / step, -1.4, 1.4), vy = clamp((body.y - before.y) / step, -1.4, 1.4)
    const spin = clamp((body.turn - before.turn) / step, -7, 7)
    if (!same) for (const f of feet) f.at = null
    last = { ...body }

    // Turning on the spot also covers ground, at the radius of the feet.
    const ground = hypot(vx, vy) / size + abs(spin) * 0.075
    pace += (ground - pace) * (1 - Math.exp(-dt * 12))
    const going = pace > 0.012, rate = clamp(pace / STRIDE, 0.7, 5.2), work = clamp(pace * 7)
    if (going) cycle += rate * dt
    const swinging = feet.filter(f => f.t < 1).length

    // The body rocks with the gait and the abdomen drags behind it.
    const beat = 2 * PI * cycle, breath = sin(clock * 2.1)
    trail += (clamp(-spin * 0.07, -0.3, 0.3) - trail) * (1 - Math.exp(-dt * 7))
    const shift = [0.0032 * sin(beat + 0.4) * work, 0.0026 * sin(2 * beat) * work]
    const root = qmul(qaxis(0, 0, 1, 0.042 * sin(beat) * work), qmul(qaxis(0, 1, 0, 0.05 * sin(beat + 0.7) * work), qaxis(1, 0, 0, 0.05 + 0.012 * breath + 0.022 * sin(2 * beat + 0.5) * work)))
    const unroot = qinv(root), joints = { root, shift }
    joints.abdomen = qmul(qaxis(1, 0, 0, -0.06 + 0.02 * breath + 0.03 * sin(2 * beat - 0.6) * work), qaxis(0, 0, 1, trail - 0.075 * sin(beat - 0.9) * work))
    joints.palp = [0.1, 0.1].map((k, i) => k * sin(clock * 7.3 + i * 2.4) * (0.4 + work))

    legs.forEach((leg, i) => {
      const f = feet[i], home = side(leg.s, stance[leg.j])
      const turnBy = seconds => [-spin * seconds * home[1], spin * seconds * home[0]]
      const aim = seconds => {
        const [tx, ty] = turnBy(seconds), g = toWeb(home[0] + tx, home[1] + ty)
        return snap(g[0] + vx * seconds, g[1] + vy * seconds, 0.026 * size)
      }
      if (!f.at) { f.at = f.to = aim(0); f.t = 1 }
      const local = toBody(f.at[0], f.at[1]), off = hypot(local[0] - home[0], local[1] - home[1])
      const place = (((cycle + f.offset) % 1) + 1) % 1, window = place < 1 - DUTY
      if (!window) f.ready = true
      // Lift in turn; lift early if the leg is over-stretched; tidy up slowly once she stops.
      const lift = f.t >= 1 && ((going && window && f.ready && off > 0.01) || off > 0.066 || (!going && off > 0.022 && swinging < 1))
      if (lift) {
        f.ready = false
        f.time = going ? clamp((1 - DUTY) / rate, 0.075, 0.26) : 0.28
        f.from = f.at; f.to = aim(f.time + (going ? DUTY / rate / 2 : 0)); f.t = 0
      }
      let arc = 0, tip = f.at
      if (f.t < 1) {
        f.t = min(1, f.t + dt / f.time)
        const e = easeSwing(f.t)
        // Up fast, forward, then a slower reach down on to the strand.
        arc = sin(PI * f.t ** 0.72)
        f.at = f.t >= 1 ? f.to : [0, 1, 2].map(k => f.from[k] + (f.to[k] - f.from[k]) * e)
        tip = f.at
        if (f.t >= 1) onStep?.(f.to, vx, vy)
      }
      const give = f.t >= 1 ? sway(f.to) : [0, 0]
      let [x, y] = toBody(tip[0] + give[0], tip[1] + give[1])
      x -= shift[0]; y -= shift[1]
      // Front legs feel their way; a quiet foot now and then tests its strand.
      const front = leg.j === 3 ? 1 : 0, probe = ramp(sin(clock * 0.9 + f.phase * 4.1), 0.8, 1) * (1 - clamp(pace * 12))
      const high = arc * (0.02 + 0.011 * front) + 0.012 * probe
      const target = mul(qrot(unroot, [x, y - 0.006 * front * arc, (depth + tip[2]) / size + high]), UNITS)
      angles(leg, fit(leg, target, 0.09 * sin(clock * 1.7 + f.phase) * (0.3 + arc), 0.8 * arc + 0.5 * probe, (0.75 + 0.35 * front) * arc + 0.4 * probe))
        .forEach((q, k) => { joints[leg.first + k] = q })
    })
    return joints
  }
  return { update, reset() { last = null; trail = 0 }, get pace() { return pace } }
}
