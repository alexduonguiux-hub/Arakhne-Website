import { abs, atan2, clamp, cos, exp, hypot, lerp, max, min, qaxis, qmul, ramp, sin, PI } from './math.js'
import { turnOf } from './hang.js'
import { LEGS } from './legs.js'

// Resting footholds, in metres from the body: hind, two middle, front pair. On the move the
// feet come in under her and the knees go up, which leaves the legs room to reach.
const REST = [[0.071, 0.139], [0.112, 0.043], [0.112, -0.034], [0.075, -0.139]]
const MOVE = [[0.066, 0.141], [0.1, 0.02], [0.093, -0.044], [0.06, -0.142]]

// As spiders do, she takes longer strides and keeps her feet down for less of them the faster she
// goes. Speeds are in metres of spider a second, strides in metres of spider.
const strideAt = v => clamp(0.076 + 0.13 * v, 0.076, 0.112)
const dutyAt = v => clamp(0.74 - 0.42 * v, 0.56, 0.72)
const easeSwing = t => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2)

/**
 * Lets the spider walk anywhere on a web, or on bare ground. The gait clock runs on the ground
 * she covers, not on time, so the legs always match her speed. The diagonal legs R1 L2 R3 L4
 * swing about together and then the other four, along each side in the order 4-2-3-1; a planted
 * foot stays on its strand, even while that moves.
 */
export function createWalker(footholds, { sway, onStep }) {
  const feet = LEGS.map((leg, i) => ({ at: null, from: null, to: null, t: 1, time: 0.2, phase: i * 0.77, ready: true, late: 0, down: 9 }))
  let last = null, pace = 0, cycle = 0, trail = 0, whip = 0, moving = 0, stopped = 0

  /** How far round from the head a foot is, 0 in front to PI behind, on its own side. */
  const round = (leg, [x, y]) => atan2(leg.s * x, 0.012 - y)
  /**
   * The best place for a foot near (x, y): on a strand if there are any, within its reach, and
   * clear of the legs beside it, so that they do not end up across each other. `local` turns a
   * point of the ground into her own measures as she will be when the foot lands.
   */
  function choose(x, y, leg, i, local, size) {
    const beside = [i - 1, i + 1].filter(k => LEGS[k]?.s === leg.s && feet[k].to).map(k => [k < i ? 1 : -1, round(LEGS[k], local(feet[k].to[0], feet[k].to[1]))])
    let best = null, least = Infinity
    const weigh = (p, far) => {
      const at = local(p[0], p[1]), out = hypot(at[0] - leg.hip[0], at[1] - leg.hip[1]) / leg.reach, turn = round(leg, at)
      let cost = far / size + 0.6 * max(0, out - 0.93) + 0.1 * max(0, 0.12 - turn, turn - 3)
      for (const [way, other] of beside) cost += 0.4 * max(0, 0.42 - way * (other - turn))
      if (cost < least) { least = cost; best = p }
    }
    for (const p of footholds) {
      const far = hypot(p[0] - x, p[1] - y)
      if (far < 0.034 * size) weigh(p, far)
    }
    // Bare ground will do anywhere; so will the air between two strands, when none is handy.
    for (const d of [0, 0.014, 0.028, 0.044]) for (let k = 0; k < (d ? 8 : 1); k++) weigh([x + d * size * cos(k * PI / 4), y + d * size * sin(k * PI / 4), 0], (d + (footholds.length ? 0.02 : 0)) * size)
    return best
  }

  /**
   * body: { x, y, turn, size } in web metres and radians; `size` is spider scale over web scale.
   * `startled` is seconds since a fright. Returns places for the feet and the sway of the body.
   */
  function update(body, dt, clock, depth, startled = 0) {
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
    if (!same) for (const f of feet) f.at = f.to = null
    last = { ...body }

    // Turning on the spot also covers ground, at the radius of the feet.
    const ground = hypot(vx, vy) / size + abs(spin) * 0.075
    pace += (ground - pace) * (1 - exp(-dt * 12))
    const going = pace > 0.012, stride = strideAt(pace) * (1 - 0.3 * clamp(abs(spin) / 2)), // shorter steps in a turn
       duty = dutyAt(pace), rate = clamp(pace / stride, 0.6, 5), work = clamp(pace * 6)
    if (going) cycle += rate * dt
    moving += ((going ? 1 : 0) - moving) * (1 - exp(-dt * (going ? 10 : 4)))
    stopped = going ? 0 : stopped + dt
    const swinging = feet.filter(f => f.t < 1).length

    // Running spiders hold their body all but level: a slight rock and no bounce. The heavy
    // abdomen hangs on by a thin waist, and swings out late in every turn.
    const beat = 2 * PI * cycle, breath = sin(clock * 2.1)
    whip += ((clamp(-spin * 0.085, -0.32, 0.32) - trail) * 90 - whip * 11) * min(dt, 1 / 30)
    trail += whip * min(dt, 1 / 30)
    // A fright: she pumps her body to and fro on eight planted feet.
    const pump = startled > 0 ? sin(startled * 2 * PI * 6) * ramp(startled, 0, 0.05) * exp(-startled * 2.6) : 0
    const shift = [0.0018 * sin(beat + 0.4) * work, 0.0012 * sin(2 * beat) * work + 0.011 * pump, 0.012 * pump - 0.002 * work]
    const root = qmul(qaxis(0, 0, 1, 0.021 * sin(beat) * work), qmul(qaxis(0, 1, 0, 0.022 * sin(beat + 0.7) * work), qaxis(1, 0, 0, 0.05 + 0.01 * breath * (1 - work) + 0.009 * sin(2 * beat + 0.5) * work + 0.05 * pump)))
    const abdomen = qmul(qaxis(1, 0, 0, -0.06 + 0.018 * breath + 0.016 * sin(2 * beat - 0.9) * work + 0.09 * pump), qaxis(0, 0, 1, trail - 0.034 * sin(beat - 1) * work))
    // The palps drum on the ground in front of her, most of all just after she has stopped.
    const drum = 0.35 + work + 1.1 * ramp(stopped, 0.05, 0.3) * (1 - ramp(stopped, 0.9, 1.6))
    const palps = [0, 1].map(i => 0.11 * drum * sin(clock * 9 + i * 2.6))
    const pose = { feet: [], knee: [], curl: [], stand: 1, root, shift, abdomen, palps }

    LEGS.forEach((leg, i) => {
      const f = feet[i], home = [0, 1].map(k => (k ? 1 : leg.s) * lerp(REST[leg.j][k], MOVE[leg.j][k], moving))
      /** Where to put the foot down in `air` seconds, half a stance of `ahead` seconds in front of its place, or as far as the leg will go. */
      const aim = (air, ahead = 0, stray = 0) => {
        const go = [(vx * c + vy * s) / size - spin * home[1], (vy * c - vx * s) / size + spin * home[0]]
        const x = home[0] + go[0] * ahead + stray * (Math.random() - 0.5) - leg.hip[0], y = home[1] + go[1] * ahead + stray * (Math.random() - 0.5) - leg.hip[1]
        const k = min(1, Math.sqrt(max(0, (0.93 * leg.reach) ** 2 - (depth / size) ** 2)) / hypot(x, y))
        const [u, v] = [leg.hip[0] + x * k, leg.hip[1] + y * k], q = spin * air, a = cos(q), b = sin(q), g = toWeb(u * a - v * b, u * b + v * a)
        return choose(g[0] + vx * air, g[1] + vy * air, leg, i, (px, py) => { const [m, n] = toBody(px - vx * air, py - vy * air); return [m * a + n * b, n * a - m * b] }, size)
      }
      if (!f.at) { f.at = f.to = aim(0); f.t = 1 }
      const local = toBody(f.at[0], f.at[1]), off = hypot(local[0] - home[0], local[1] - home[1])
      const place = (((cycle - turnOf(leg) - f.late) % 1) + 1) % 1, window = place < 1 - duty
      if (!window) f.ready = true
      // Lift in turn; lift early if the leg is stretched out or folded up; tidy up slowly once she stops.
      const long = hypot(local[0] - leg.hip[0], local[1] - leg.hip[1], depth / size) / leg.reach
      // Or if a neighbour is about to be in the way.
      const tight = (going || stopped < 1) && f.t >= 1 && f.down > 0.1 && [i - 1, i + 1].some(k => LEGS[k]?.s === leg.s && feet[k].at && feet[k].t >= 1 && feet[k].down > f.down && (k < i ? 1 : -1) * (round(LEGS[k], toBody(feet[k].at[0], feet[k].at[1])) - round(leg, local)) < 0.22)
      const lift = f.t >= 1 && ((going && window && f.ready && off > 0.008 && f.down > (0.45 * duty) / rate) || long > 0.985 || off > 0.075 || tight || (!going && off > 0.02 && swinging < 1 && stopped > 0.12))
      if (lift) {
        f.ready = false; f.down = 0
        f.late = (Math.random() - 0.5) * (0.05 + 0.08 * clamp(pace)) // no two steps are timed alike
        f.time = going ? clamp((1 - duty) / rate, 0.08, 0.3) : 0.3
        f.from = f.at; f.to = aim(f.time, going ? duty / rate / 2 : 0, going ? 0.01 : 0.005); f.t = 0
      }
      if (f.t >= 1) f.down += dt
      let arc = 0, reach = 0, tip = f.at
      if (f.t < 1) {
        f.t = min(1, f.t + dt / f.time)
        const e = easeSwing(f.t)
        // Up fast and folded in, forward, then stretched out again and down on to the strand.
        arc = sin(PI * f.t ** 0.7); reach = sin(PI * f.t ** 1.6)
        f.at = f.t >= 1 ? f.to : [0, 1, 2].map(k => f.from[k] + (f.to[k] - f.from[k]) * e)
        tip = f.at
        if (f.t >= 1) onStep?.(f.to, vx, vy)
      }
      const give = f.t >= 1 ? sway(f.to) : [0, 0], [x, y] = toBody(tip[0] + give[0], tip[1] + give[1])
      // Front legs feel their way: higher, and once she stands they come up now and then and tap about.
      const front = leg.j === 3 ? 1 : 0, still = 1 - clamp(pace * 12)
      const probe = f.t < 1 ? 0 : ramp(sin(clock * 0.9 + f.phase * 4.1), front ? 0.35 : 0.82, 1) * still * (front ? 1 : leg.j === 2 ? 0.5 : 0.25)
      const tap = front * probe * sin(clock * 11 + f.phase), up = arc * (0.015 + 0.012 * front) + 0.012 * probe + 0.005 * tap
      // The way round is a little inwards of a straight line, as the leg is folded.
      const inward = 1 - 0.07 * arc * (leg.j === 1 || leg.j === 2 ? 1 : 0.4)
      pose.feet.push([x * inward + leg.s * front * probe * 0.012 * sin(clock * 2.3 + f.phase), y - 0.016 * front * probe, (depth + tip[2]) / size + up])
      pose.knee.push(0.7 * moving + 0.45 * arc + 0.35 * probe)
      pose.curl.push(0.85 * arc - 0.35 * reach + 0.2 * probe)
    })
    return pose
  }
  return { update, reset() { last = null; trail = whip = 0 }, get pace() { return pace } }
}
