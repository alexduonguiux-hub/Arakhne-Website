import { abs, clamp, cos, exp, min, ramp, sin, PI } from './math.js'

// What she does of her own accord while nobody scrolls. A spider on her thread is never quite
// still: she lets herself down a little and climbs back, twists round on the line, feels about
// with her front legs, draws one of them through her jaws to clean it, gathers all eight in and
// spreads them again. On her feet she shifts her stance. Her body and her legs each do one
// thing after another, so that something is always going on and it is never quite the same.
const between = (a, b) => a + (b - a) * Math.random()
const either = () => (Math.random() < 0.5 ? -1 : 1)
const ACTS = { feel: [1.4, 2.4], groom: [1.9, 3], gather: [1.1, 1.5], paw: [1, 1.7] } // seconds
const LEASH = 0.05 // metres of thread, up or down

export function createWhims() {
  let alive = 0, wait = 0.3, goal = 0, rate = 0, face = 0, spin = 0, lull = 0.2, act = null, zeal = 0, zest = 0.2, change = 0, shift = 1, to = [0, 0, 0]
  const me = {
    climb: 0, twist: 0, stir: 0, act: null, // metres of thread, radians round it, how busy her legs are, and what they are at
    stance: [0, 0, 0], // on her feet: aside, along (metres) and round
    push: 0, // a nudge for the thread, in the frame she starts something
  }

  /** `calm`: nothing else is asked of her. `hanging` and `standing` 0–1: whether she is on her thread, or on her feet. */
  me.step = (dt, { calm, hanging, standing }) => {
    alive += ((calm ? 1 : 0) - alive) * (1 - exp(-dt * (calm ? 2.6 : 8)))
    const free = alive > 0.35
    me.push = 0

    // ── Her body on the thread.
    if (free && hanging > 0.5 && (wait -= dt) < 0) {
      if (Math.random() < 0.6) {
        const was = goal
        do goal = between(-LEASH, LEASH); while (abs(goal - was) < 0.026)
        wait = abs(goal - was) / 0.075 + between(0.2, 0.9)
      } else {
        face = -(Math.sign(face) || either()) * between(0.3, 0.85)
        wait = between(1, 2)
      }
      me.push = either() * between(0.5, 1)
    }
    rate += (alive * clamp((goal - me.climb) * 6, -0.085, 0.085) - rate) * (1 - exp(-dt * 8))
    me.climb += rate * dt
    // The line gives when she turns on it, and turns her back.
    spin += ((face * alive - me.twist) * 5 - spin * 2.9) * dt
    me.twist += spin * dt

    // ── Her legs: always stepping about a little, by bouts.
    if ((change -= dt) < 0) { zest = [0.1, 0.24, 0.24, 0.46][Math.floor(Math.random() * 4)]; change = between(0.6, 1.9) }
    zeal += (zest - zeal) * (1 - exp(-dt * 4))
    me.stir = zeal * alive
    if (act) {
      act.t += dt
      act.w = min(act.w + dt * 5, alive, 1) * (1 - ramp(act.t, act.long - 0.35, act.long))
      if (act.t >= act.long) { lull = between(0.05, 0.6); act = null }
    } else if (free && (lull -= dt) < 0) {
      const kinds = Object.keys(ACTS).filter(k => k !== me.last && (k !== 'gather' || hanging > 0.5)), kind = (me.last = kinds[Math.floor(Math.random() * kinds.length)])
      act = { kind, t: 0, w: 0, long: between(...ACTS[kind]), s: either(), j: kind === 'paw' ? 1 + Math.round(Math.random()) : 3 }
    }
    me.act = act

    // ── Her stance.
    if (free && standing > 0.9 && (shift -= dt) < 0) { to = [between(-0.022, 0.022), between(-0.018, 0.018), between(-0.34, 0.34)]; shift = between(1.3, 3.2) }
    const most = [0.05 * dt, 0.05 * dt, 0.75 * dt]
    if (free) me.stance.forEach((v, k) => { me.stance[k] += clamp((to[k] - v) * (1 - exp(-dt * 6)), -most[k], most[k]) })
  }
  return me
}

/** Puts a leg to what she is at; `out` is where its foot would be. Gives how far the knee goes up, and how far it folds. */
export function gesture({ j, s, hip }, out, { kind, t, w, long, s: side, j: which }) {
  if (w < 0.002) return [0, 0]
  const to = (x, y, z, by) => { out[0] += (s * x - out[0]) * by; out[1] += (y - out[1]) * by; out[2] += (z - out[2]) * by }
  const own = s === side && j === which
  if (kind === 'feel' && j > 1) {
    // The front legs, and a little the pair behind, grope about in the air, by turns.
    const a = t * 2 * PI * 0.95 + (s === side ? 0 : 2.4) + (j === 3 ? 0 : 1.3), k = w * (j === 3 ? 1 : 0.4)
    out[0] += s * k * (0.016 + 0.024 * sin(a)); out[1] += k * (-0.01 + 0.022 * cos(a * 0.83)); out[2] += k * (0.03 + 0.02 * sin(a + 1.1))
    return [0.55 * k, 0.25 * k * (1 + sin(a))]
  }
  if (kind === 'groom' && own) {
    // Up to the jaws with it, and drawn out between them, again and again.
    const u = 0.5 - 0.5 * cos(t * 2 * PI * 0.85)
    to(0.012 + 0.022 * u, -0.066 - 0.05 * u, 0.004 + 0.012 * u, w)
    return [0.7 * w, (0.95 - 0.5 * u) * w]
  }
  if (kind === 'gather') {
    const u = clamp(t / long), e = w * (u < 0.55 ? sin(PI * u / 0.55) ** 2 : -0.2 * sin(PI * (u - 0.55) / 0.45))
    for (const k of [0, 1]) out[k] += (hip[k] - out[k]) * 0.42 * e
    out[2] -= 0.012 * e
    return [0.5 * e, 0.8 * Math.max(0, e)]
  }
  if (kind === 'paw' && own) {
    const a = t * 2 * PI * 1.25
    out[0] += s * w * (-0.012 + 0.022 * sin(a)); out[1] += w * 0.03 * cos(a); out[2] += w * (0.028 + 0.016 * sin(a))
    return [0.6 * w, 0.4 * w]
  }
  return [0, 0]
}
