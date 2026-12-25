import { abs, sin, cos, PI, sqrt, min, max, hypot, atan2, TAU, clamp, ramp, add, sub, mul, dot, cross, unit, qmul, qinv, qrot, qaxis } from './math.js'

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

/**
 * Lets the spider walk anywhere on a web. Planted feet stay on their strand while
 * the body moves; a foot that falls behind lifts and reaches for the next strand.
 * Legs step in two alternating sets of four, as spiders do.
 */
export function createWalker(footholds) {
  const feet = legs.map(({ j, s }, i) => ({ set: (j + (s > 0 ? 0 : 1)) % 2, at: null, from: null, to: null, t: 1, time: 0.2, phase: i * 0.77 }))
  let last = null, pace = 0

  // Nearest point on a spun strand, in web metres.
  const snap = (x, y, reach) => {
    let best = null, d = reach * reach
    for (const p of footholds) {
      const k = (p[0] - x) ** 2 + (p[1] - y) ** 2
      if (k < d) { d = k; best = p }
    }
    return best || [x, y, 0]
  }

  /**
   * body: { x, y, turn, size } in web metres and radians. `size` is spider scale over web scale.
   * Returns leg joint rotations keyed by joint index.
   */
  function update(body, dt, clock, depth) {
    const c = cos(body.turn), s = sin(body.turn)
    const toWeb = (x, y) => [body.x + (x * c - y * s) * body.size, body.y + (x * s + y * c) * body.size]
    const toBody = ([x, y]) => {
      const a = (x - body.x) / body.size, b = (y - body.y) / body.size
      return [a * c + b * s, b * c - a * s]
    }
    const moved = last && hypot(body.x - last.x, body.y - last.y) < 0.12 ? last : body
    const step = max(dt, 1 / 240)
    const vx = clamp((body.x - moved.x) / step, -1.2, 1.2), vy = clamp((body.y - moved.y) / step, -1.2, 1.2)
    const spin = clamp((body.turn - moved.turn) / step, -4, 4)
    const speed = hypot(vx, vy) + abs(spin) * 0.09
    pace += (speed - pace) * (1 - Math.exp(-dt * 10))
    if (moved !== last) for (const f of feet) f.at = null
    last = { ...body }

    const busy = [0, 0]
    for (const f of feet) if (f.t < 1) busy[f.set]++
    const joints = {}
    legs.forEach((leg, i) => {
      const f = feet[i], home = side(leg.s, [...stance[leg.j], 0])
      const lead = min(0.13, 0.05 + 0.05 / (pace + 0.35))
      const turnX = -spin * lead * home[1], turnY = spin * lead * home[0]
      const goal = toWeb(home[0] + turnX, home[1] + turnY)
      goal[0] += vx * lead; goal[1] += vy * lead
      if (!f.at) { f.at = f.to = snap(...goal, 0.03 * body.size); f.t = 1 }
      const local = toBody(f.to), off = hypot(local[0] - home[0], local[1] - home[1])
      const late = off > 0.052
      if (f.t >= 1 && (off > 0.024 && !busy[1 - f.set] || late) && pace > 0.004) {
        f.from = f.at; f.to = snap(...goal, 0.03 * body.size); f.t = 0
        f.time = clamp(0.03 / (pace + 0.05), 0.09, 0.26)
        busy[f.set]++
      }
      let arc = 0
      if (f.t < 1) {
        f.t = min(1, f.t + dt / f.time)
        const e = f.t * f.t * (3 - 2 * f.t)
        arc = sin(PI * f.t)
        f.at = [f.from[0] + (f.to[0] - f.from[0]) * e, f.from[1] + (f.to[1] - f.from[1]) * e, f.from[2] + (f.to[2] - f.from[2]) * e]
      }
      const [x, y] = toBody(f.at)
      // Quiet feet keep testing their thread.
      const probe = ramp(sin(clock * 0.9 + f.phase * 4.1), 0.8, 1) * (1 - clamp(pace * 12))
      const target = mul([x, y, (depth + f.at[2]) / body.size + 0.024 * arc + 0.012 * probe], UNITS)
      angles(leg, fit(leg, target, 0.1 * sin(clock * 1.7 + f.phase) * (0.3 + arc), 0.84 * arc + 0.5 * probe, 0.9 * arc + 0.4 * probe))
        .forEach((q, k) => { joints[leg.first + k] = q })
    })
    const beat = clock * 2.1, busyWalk = clamp(pace * 6)
    joints.root = qmul(qaxis(0, 0, 1, 0.035 * sin(beat * 3.1) * busyWalk), qaxis(1, 0, 0, 0.05 + 0.012 * sin(beat)))
    joints.abdomen = qmul(qaxis(1, 0, 0, -0.06 + 0.02 * sin(beat)), qaxis(0, 0, 1, -0.05 * sin(beat * 3.1 - 0.7) * busyWalk))
    // The root tilt above must not drag planted feet along.
    const undo = qinv(joints.root)
    for (const leg of legs) joints[leg.first] = qmul(undo, joints[leg.first])
    return joints
  }
  return { update, reset() { last = null } }
}
