import { createNet } from './net.js'
import { cos, floor, hypot, max, min, sin, PI } from './math.js'

// Old cobwebs, over the specimen poster and over some headlines (drapes.js). Each sheet is a small
// net of springs that gives it its shape and its movement; what is drawn are hundreds of hair-fine
// threads laid over that net. As in a real one they are anything but even: matted and dusty deep in
// the corner, stuck together in bundles with openings between them, and at the edge only a few.
const dice = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647
const mix = (a, b, t) => a + (b - a) * t

// The poster's, in its widths from its top left corner. A thread at `s` runs from rail a to rail b and
// bows towards `pull`; both rails start at the corner, so s = 0 is deep in it.
const FOOT = 682.05 / 464
const SHEETS = [
  { a: [[0, 0.03], [0, 0.66]], b: [[0.03, 0], [0.74, 0]], pull: [0, 0], bow: 0.34, dense: 1, seed: 11 },
  { a: [[0.97, 0], [0.56, 0]], b: [[1, 0.03], [1, 0.5]], pull: [1, 0], bow: 0.36, dense: 0.62, seed: 5 },
  { a: [[1, FOOT - 0.03], [1, 0.72]], b: [[0.97, FOOT], [0.3, FOOT]], pull: [1, FOOT], bow: 0.33, dense: 1, seed: 23 },
  { a: [[0, FOOT - 0.03], [0, 1.12]], b: [[0.03, FOOT], [0.3, FOOT]], pull: [0, FOOT], bow: 0.36, dense: 0.45, seed: 37 },
  { a: [[0, 0.5], [0, 0.72]], b: [[1, 0.62], [1, 0.8]], pull: [0.52, 1.5], bow: 0.1, dense: 0.34, seed: 41, deep: false }, // slung right across
]
const S = 6, T = 9, STEPS = 13
const LAY = 0.4 // share of the spinning that one thread takes
/** When a thread is begun, 0–0.6 of the way through the spinning: the same for the same thread every time. */
const begun = point => { const v = sin(point * 12.9898) * 43758.5453; return (v - floor(v)) * (1 - LAY) }

export function createCobweb({ width, left, top, sheets = SHEETS }) {
  const nodes = [], pinned = [], edges = []
  // Threads are runs of points: rest place, the four nodes that carry it, their shares, and how thick the silk is there.
  const rest = [], carry = [], share = [], lie = [], styles = new Map(), motes = [], cables = [], hooks = []
  let points = 0
  const metres = ([x, y]) => [left + x * width, top - y * width]
  /** To be drawn as a thread: `count` points from `from` on. What clings to other threads is spun last. */
  const styled = (from, count, alpha, wide, clings = false) => {
    const key = `${alpha}|${wide}`
    if (!styles.has(key)) styles.set(key, [])
    styles.get(key).push(from, count, clings ? 1 - LAY : begun(from))
  }

  for (const { a, b, pull, bow, dense, seed, deep = true } of sheets) {
    const random = dice(seed), first = nodes.length
    // Threads hold on at a few places of each rail, at any distance from one another.
    const anchors = [0, 1].map(() => Array.from({ length: 5 }, random).concat(0, 1))
    const gather = (s, k, hold) => { const near = anchors[k].reduce((m, x) => (Math.abs(x - s) < Math.abs(m - s) ? x : m)); return mix(s, near, hold) }
    /** Where (s, t) is; `slack` is how deep the thread there hangs, `hold` how closely it keeps to the anchors. */
    const place = (s, t, slack = 1, hold = 0.82) => {
      const tie = (1 - min(1, t / 0.45, (1 - t) / 0.45)) ** 2
      const sa = mix(s, gather(s, 0, hold), tie), sb = mix(s, gather(s, 1, hold), tie)
      const x = mix(mix(a[0][0], a[1][0], sa), mix(b[0][0], b[1][0], sb), t), y = mix(mix(a[0][1], a[1][1], sa), mix(b[0][1], b[1][1], sb), t)
      const arc = 4 * t * (1 - t) * bow * slack
      return [mix(x, pull[0], arc), mix(y, pull[1], arc) + 0.012 * sin(PI * t)]
    }
    // Silk sticks to silk. Threads that run close to each other are drawn together, now here, now
    // there along their way, and leave long openings between them.
    const waves = [[1.3, 0.5], [2.4, 0.45], [4.1, 0.4], [7, 0.3], [12, 0.2]].map(([often, much]) => {
      const k = 2 * PI * often * (0.8 + 0.4 * random())
      return { k, m: (random() < 0.5 ? -1 : 1) * 2 * PI * (0.25 + 0.5 * random()), p: random() * 6.3, much }
    })
    const stuck = (s, t) => max(0, waves.reduce((sum, w) => sum + (w.much / w.k) * sin(w.k * s + w.m * t + w.p), s))
    /** How much silk there is at (s, t), 0–1: thick in the corner, ever less towards the free edge, and in patches. */
    const thick = (s, t) => min(1, max(0, 0.45 - 0.6 * waves.reduce((sum, w) => sum + w.much * cos(w.k * s + w.m * t + w.p), 0))) * (deep ? (1 - 0.86 * s) ** 2 : 1)
    /** A place on the sheet, found the more often the thicker it is there. */
    const pick = () => { let s, t, n = 0; do { s = random() ** (deep ? 1.25 : 1); t = random() } while (random() > thick(s, t) && ++n < 24); return [s, t] }
    for (let i = 0; i < S; i++) for (let j = 0; j < T; j++) {
      nodes.push(metres(place(i / (S - 1), j / (T - 1)))); pinned.push(j === 0 || j === T - 1)
      const me = first + i * T + j
      if (j) edges.push([me - 1, me])
      if (i) { edges.push([me - T, me]); if (j) edges.push([me - T - 1, me]) }
    }
    /** What carries a place on the sheet: four nodes, and how it lies between them. */
    const cell = (s, t) => { const g = s * (S - 1), h = t * (T - 1), i = min(S - 2, floor(g)), j = min(T - 2, floor(h)); return [first + i * T + j, g - i, h - j] }
    hooks.push((s, t) => {
      const [x, y] = metres(place(stuck(s, t), t)), [k, g, h] = cell(s, t)
      const move = (d, c) => mix(mix(d[k * 2 + c], d[k * 2 + 2 + c], h), mix(d[(k + T) * 2 + c], d[(k + T) * 2 + 2 + c], h), g)
      return () => [x + move(motion.shown, 0), y + move(motion.shown, 1)]
    })
    /** One thread along a course through the sheet; `wild` is how far it strays from it. */
    const lay = (course, wild, alpha, wide, { count = STEPS, slack = 1, hold } = {}) => {
      const p1 = random() * 6.3, p2 = random() * 6.3, p3 = random() * 6.3, f = 0.7 + random() * 1.1, from = points
      styled(points, count, alpha, wide)
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1), [s0, t0] = course(u), s = max(0, min(1, s0)), t = max(0, min(1, t0)), ends = Math.sqrt(sin(PI * max(0.0001, min(1, u))))
        const [x, y] = place(stuck(s, t), t, slack, hold), [k, g, h] = cell(s, t)
        rest.push(...metres([x + wild * ends * sin(p1 + u * 6.3 * f), y + wild * ends * (0.6 * sin(p2 + u * 6.3 * f) + 0.4 * sin(p3 + u * 14))]))
        carry.push(k, k + T); share.push(g, h); lie.push(thick(s, t))
        points++
      }
      return from
    }
    /** Dust that has settled on some lengths of a thread, and left it thicker there. */
    const settle = (from, alpha, wide, much) => {
      for (let i = 0; i < STEPS - 3; i++) if (random() < much) { const long = 2 + floor(random() * 3); styled(from + i, min(long, STEPS - i), alpha, wide, true); i += long }
    }
    const some = n => Math.round(n * dense), shade = k => Math.round(k * 20) / 20
    // Haze first: short, very broad, very faint passes where silk and dust are thick.
    for (let i = 0; i < some(40); i++) { const [s, t] = pick(), r = 0.05 + random() * 0.16, e = (random() - 0.5) * 0.3; lay(u => [s + e * r * u, t + r * (u - 0.5)], 0.012, 0.02, [14, 24, 38][floor(random() * 3)], { count: 6 }) }
    const woven = points
    // Threads from rail to rail, in bundles of any size, each with a slack of its own.
    const bundles = Array.from({ length: deep ? 7 : 4 }, (_, i) => ({ s: deep ? ((i + random()) / 7) ** 1.35 : (i + 0.2 + 0.6 * random()) / 4, share: random() ** 2 + 0.06, slack: 0.86 + 0.3 * random(), hold: 0.7 + 0.28 * random() }))
    const whole = bundles.reduce((sum, b) => sum + b.share, 0)
    for (const { s: middle, share: part, slack, hold } of bundles) for (let i = 0, n = max(1, some((58 * part) / whole)); i < n; i++) {
      const s = middle + (random() + random() + random() - 1.5) * 0.09, e = (random() - 0.5) * 0.16, from = lay(u => [s + e * u, u], 0.004 + random() * 0.007, shade(0.1 + random() ** 2 * 0.4), 0.5, { slack: slack + (random() - 0.5) * 0.12, hold })
      if (i % 4 === 0) settle(from, 0.15, 1.5, 0.12)
    }
    // Only a few stout ones hold it all, far apart, and dust has thickened them in places.
    for (let i = 0; i < max(3, some(6)); i++) {
      const s = deep ? 1 - random() ** 1.5 * 0.7 : random(), e = (random() - 0.5) * 0.2, from = lay(u => [s + e * u, u], 0.004, shade(0.45 + random() * 0.25), 0.85, { slack: 0.8 + 0.3 * random(), hold: 0.3 + 0.5 * random() })
      cables.push(from); settle(from, 0.2, 2, 0.25)
    }
    // Fans running out of the corner.
    for (let i = 0; i < some(20); i++) { const t = 0.05 + random() * 0.9, e = (random() - 0.5) * 0.3, to = 0.25 + random() ** 1.6 * 0.75; lay(u => [u * to, t + e * u], 0.006, shade(0.1 + random() * 0.24), 0.5) }
    // Short ones between their neighbours, a few of them long; the thicker the silk, the more there are.
    for (let i = 0; i < some(170); i++) {
      const [s, t] = pick(), q = random() * 6.3, r = 0.05 + random() ** 3.5 * 0.6
      lay(u => [s + cos(q) * r * (u - 0.5) * 1.2, t + sin(q) * r * (u - 0.5)], 0.003 + random() * 0.009, shade(0.08 + random() ** 1.6 * 0.3), 0.45, { count: r > 0.2 ? STEPS : 7 })
    }
    // Dust: clots of it on the threads, most where they are thickest, and specks. `threads` are those so far.
    const threads = points - woven, on = () => { let i, n = 0; do i = woven + floor(random() * threads); while (random() > lie[i] && ++n < 24); return i }
    /** A thread that hangs on another one at point `i`: `shape(u)` is how far it is from there, in widths. */
    const hang = (i, count, alpha, wide, shape) => {
      styled(points, count, alpha, wide, true)
      for (let j = 0; j < count; j++) {
        const [x, y] = shape(j / (count - 1))
        rest.push(rest[i * 2] + x * width, rest[i * 2 + 1] - y * width); carry.push(carry[i * 2], carry[i * 2 + 1]); share.push(share[i * 2], share[i * 2 + 1]); lie.push(lie[i])
        points++
      }
    }
    for (let i = 0; i < some(22); i++) {
      const at = on(), size = 0.002 + random() ** 2 * 0.007
      for (let j = 0, n = 2 + floor(random() * 5); j < n; j++) { const q = random() * 6.3, r = random() * size, long = 0.003 + random() * 0.01, turn = random() * 6.3; hang(at, 4, shade(0.1 + random() * 0.2), 0.8, u => [cos(q) * r + long * (u - 0.5) * cos(turn + u), sin(q) * r + long * (u - 0.5) * sin(turn + u)]); motes.push([points - 2, 0.3 + random() ** 3 * 0.9, 0.15 + random() * 0.3]) }
    }
    for (let i = 0; i < some(90); i++) motes.push([on(), 0.3 + random() ** 4 * 1.5, 0.2 + random() * 0.5])
    // Loose ends, hanging straight down from a thread.
    for (let i = 0; i < some(11); i++) {
      const long = 0.02 + random() ** 2 * 0.16, drift = (random() - 0.5) * 0.03
      hang(woven + floor(random() * threads), 6, shade(0.2 + random() * 0.25), 0.55, u => [drift * u * u + 0.004 * sin(u * 9 + i) * min(1, u * 3), long * u])
      motes.push([points - 1, 0.5 + random(), 0.5])
    }
  }
  const spring = edges.map(([a, b]) => 9000 * min(1, max(0.25, 0.012 / (hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]) || 1))))
  const net = createNet({ nodes, edges, pinned, spring })
  const motion = net.createMotion(), at = new Float32Array(points * 2)

  /** Draws the sheets. `size` is px per metre, x and y the hub on this canvas; `shape` is what the silk is pale on, `bite` how strongly; `spun` is how much of it is there yet. */
  function draw(ctx, { x, y, size, unit, haze = 0, dust = 1, paper, ink, shape, bite = 1.35, spun = 1 }) {
    const d = motion.shown
    for (let i = 0; i < points; i++) {
      const a = carry[i * 2] * 2, b = carry[i * 2 + 1] * 2, g = share[i * 2], h = share[i * 2 + 1]
      for (const k of [0, 1]) {
        const move = mix(mix(d[a + k], d[a + 2 + k], h), mix(d[b + k], d[b + 2 + k], h), g)
        at[i * 2 + k] = k ? y - (rest[i * 2 + 1] + move) * size : x + (rest[i * 2] + move) * size
      }
    }
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const inside of [true, false]) {
      ctx.save()
      const area = new Path2D(shape)
      if (!inside) area.rect(0, 0, ctx.canvas.width, ctx.canvas.height)
      ctx.clip(area, inside ? 'nonzero' : 'evenodd')
      ctx.fillStyle = ctx.strokeStyle = inside ? paper : ink
      for (const [key, runs] of styles) {
        const [alpha, wide] = key.split('|').map(Number)
        if (!inside && wide > 5 && !haze) continue
        ctx.globalAlpha = min(1, alpha * (inside ? bite : 0.9)); ctx.lineWidth = wide * (wide > 5 && haze ? haze : unit)
        ctx.beginPath()
        for (let r = 0; r < runs.length; r += 3) {
          // Haze has to build up pass by pass, so each of its strokes is separate.
          if (wide > 5 && r) { ctx.stroke(); ctx.beginPath() }
          const laid = spun < 1 ? min(1, (spun - runs[r + 2]) / LAY) * (runs[r + 1] - 1) : runs[r + 1] - 1, whole = floor(laid)
          if (laid <= 0) continue
          let i = runs[r] * 2
          const end = i + whole * 2
          ctx.moveTo(at[i], at[i + 1])
          for (i += 2; i < end; i += 2) ctx.quadraticCurveTo(at[i], at[i + 1], (at[i] + at[i + 2]) / 2, (at[i + 1] + at[i + 3]) / 2)
          ctx.lineTo(at[end], at[end + 1])
          if (laid > whole) ctx.lineTo(mix(at[end], at[end + 2], laid - whole), mix(at[end + 1], at[end + 3], laid - whole))
        }
        ctx.stroke()
      }
      for (const [i, radius, alpha] of motes) { if (spun < 1 && spun < 0.7 + begun(i) / 2) continue; ctx.globalAlpha = inside ? min(1, alpha * bite / 1.35) : alpha; ctx.beginPath(); ctx.arc(at[i * 2], at[i * 2 + 1], radius * unit * dust, 0, 2 * PI); ctx.fill() }
      ctx.restore()
    }
  }
  return {
    nearest: net.nearest, motion, nodes, draw, size: [nodes.length, edges.length, points],
    /** Where the place (s, t) of sheet `n` is now, in metres, for something to hang from. */
    hook: (n, s, t) => hooks[n](s, t),
    /** The stoutest threads at rest, in metres, each with its part of the spinning. */
    cables: cables.map(p => ({ from: begun(p), time: LAY, points: Array.from({ length: STEPS }, (_, i) => [rest[(p + i) * 2], rest[(p + i) * 2 + 1]]) })),
  }
}
