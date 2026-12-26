import { createNet } from './net.js'
import { cos, floor, hypot, max, min, sin, PI } from './math.js'

// Old cobwebs, over the specimen poster and over some headlines (drapes.js). Each sheet is a small net of springs that gives it
// its shape and its movement; what is drawn are hundreds of hair-fine threads laid over that
// net: arcs from rail to rail, fans out of the corner, strays, dust and loose ends.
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
  { a: [[0, 0.5], [0, 0.72]], b: [[1, 0.62], [1, 0.8]], pull: [0.52, 1.5], bow: 0.1, dense: 0.34, seed: 41 }, // slung right across
]
const S = 6, T = 9, STEPS = 13
const LAY = 0.4 // share of the spinning that one thread takes
/** When a thread is begun, 0–0.6 of the way through the spinning: the same for the same thread every time. */
const begun = point => { const v = sin(point * 12.9898) * 43758.5453; return (v - floor(v)) * (1 - LAY) }

export function createCobweb({ width, left, top, sheets = SHEETS }) {
  const nodes = [], pinned = [], edges = []
  // Threads are runs of STEPS points: rest place, the four nodes that carry it, their shares.
  const rest = [], carry = [], share = [], styles = new Map(), motes = [], cables = [], hooks = []
  let points = 0
  const metres = ([x, y]) => [left + x * width, top - y * width]
  const style = (alpha, wide, count = STEPS) => {
    const key = `${alpha}|${wide}`
    if (!styles.has(key)) styles.set(key, [])
    styles.get(key).push(points, count)
  }

  for (const { a, b, pull, bow, dense, seed } of sheets) {
    const random = dice(seed), first = nodes.length
    // Threads gather at a few anchor points along each rail and spread out between them.
    const anchors = [0, 1].map(() => Array.from({ length: 4 }, (_, i) => (i + 0.15 + random() * 0.7) / 4).concat(0, 1))
    const gather = (s, k) => { const near = anchors[k].reduce((m, x) => (Math.abs(x - s) < Math.abs(m - s) ? x : m), 9); return mix(s, near, 0.82) }
    const place = (s, t) => {
      const free = min(1, t / 0.3, (1 - t) / 0.3), tie = 1 - free * free * (3 - 2 * free)
      const sa = mix(s, gather(s, 0), tie), sb = mix(s, gather(s, 1), tie)
      const x = mix(mix(a[0][0], a[1][0], sa), mix(b[0][0], b[1][0], sb), t), y = mix(mix(a[0][1], a[1][1], sa), mix(b[0][1], b[1][1], sb), t)
      const arc = 4 * t * (1 - t) * bow
      return [mix(x, pull[0], arc), mix(y, pull[1], arc) + 0.012 * sin(PI * t)]
    }
    for (let i = 0; i < S; i++) for (let j = 0; j < T; j++) {
      nodes.push(metres(place(i / (S - 1), j / (T - 1)))); pinned.push(j === 0 || j === T - 1)
      const me = first + i * T + j
      if (j) edges.push([me - 1, me])
      if (i) { edges.push([me - T, me]); if (j) edges.push([me - T - 1, me]) }
    }
    /** What carries a place on the sheet: four nodes, and how it lies between them. */
    const cell = (s, t) => { const g = s * (S - 1), h = t * (T - 1), i = min(S - 2, floor(g)), j = min(T - 2, floor(h)); return [first + i * T + j, g - i, h - j] }
    hooks.push((s, t) => {
      const [x, y] = metres(place(s, t)), [k, g, h] = cell(s, t)
      const move = (d, c) => mix(mix(d[k * 2 + c], d[k * 2 + 2 + c], h), mix(d[(k + T) * 2 + c], d[(k + T) * 2 + 2 + c], h), g)
      return () => [x + move(motion.shown, 0), y + move(motion.shown, 1)]
    })
    /** One thread along a course through the sheet; `wild` is how far it strays from it. */
    const lay = (course, wild, alpha, wide, count = STEPS) => {
      const p1 = random() * 6.3, p2 = random() * 6.3, p3 = random() * 6.3, f = 0.7 + random() * 1.1
      style(alpha, wide, count)
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1), [s0, t0] = course(u), s = max(0, min(1, s0)), t = max(0, min(1, t0)), ends = Math.sqrt(sin(PI * max(0.0001, min(1, u))))
        const [x, y] = place(s, t), [k, g, h] = cell(s, t)
        rest.push(...metres([x + wild * ends * sin(p1 + u * 6.3 * f), y + wild * ends * (0.6 * sin(p2 + u * 6.3 * f) + 0.4 * sin(p3 + u * 14))]))
        carry.push(k, k + T); share.push(g, h)
        points++
      }
    }
    const some = n => Math.round(n * dense), shade = k => Math.round(k * 20) / 20
    // Haze first: a few very broad, very faint passes where the sheet is thick.
    for (let i = 0; i < some(20); i++) { const s = random() ** 0.8 * 0.95; lay(u => [s, u], 0.01, 0.013, [16, 26, 40][floor(random() * 3)]) }
    // Arcs, crowded towards the free edge, which ends in a few stouter cables.
    for (let i = 0; i < some(74); i++) { const s = i % 3 ? random() : 1 - random() ** 2.2 * 0.5, e = (random() - 0.5) * 0.14; lay(u => [s + e * u, u], 0.007 + random() * 0.007, shade(0.1 + random() * 0.26), 0.5) }
    for (let i = 0; i < some(6); i++) { const s = 1 - random() * 0.12; cables.push(points); lay(u => [s, u], 0.006, shade(0.4 + random() * 0.25), 0.9) }
    // Fans running out of the corner.
    for (let i = 0; i < some(26); i++) { const t = 0.08 + random() * 0.84, e = (random() - 0.5) * 0.3, to = 0.5 + random() * 0.5; lay(u => [u * to, t + e * u], 0.008, shade(0.1 + random() * 0.24), 0.5) }
    // Strays that cross everything else at any angle.
    for (let i = 0; i < some(80); i++) {
      const s = random(), t = random(), q = random() * 6.3, r = 0.12 + random() ** 2 * 0.55
      lay(u => [s + cos(q) * r * u * 1.2, t + sin(q) * r * u], 0.006 + random() * 0.012, shade(0.06 + random() * 0.2), 0.45)
    }
    // Dust: specks on the threads and short clotted lengths.
    const sheetEnd = points
    for (let i = 0; i < some(46); i++) { const s = random(), t = random(), long = 0.012 + random() * 0.05; lay(u => [s, t + long * u], 0.002, shade(0.25 + random() * 0.3), 1.3, 4) }
    for (let i = 0; i < some(110); i++) motes.push([floor(mix(sheetEnd - some(200) * STEPS, sheetEnd, random())), 0.35 + random() ** 3 * 1.3, 0.25 + random() * 0.5])
    // Loose ends, hanging straight down from the sheet.
    for (let i = 0; i < some(13); i++) {
      const s = 0.45 + random() * 0.55, t = 0.15 + random() * 0.7, long = 0.03 + random() * 0.1, from = points, drift = (random() - 0.5) * 0.03
      lay(() => [s, t], 0, shade(0.2 + random() * 0.25), 0.55, 6)
      for (let j = 0; j < 6; j++) { const u = j / 5; rest[(from + j) * 2] += (drift * u * u + 0.004 * sin(u * 9 + i)) * width; rest[(from + j) * 2 + 1] -= long * u * width }
      motes.push([points - 1, 0.6 + random(), 0.5])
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
        for (let r = 0; r < runs.length; r += 2) {
          // Haze has to build up pass by pass, so each of its strokes is separate.
          if (wide > 5 && r) { ctx.stroke(); ctx.beginPath() }
          const laid = spun < 1 ? min(1, (spun - begun(runs[r])) / LAY) * (runs[r + 1] - 1) : runs[r + 1] - 1, whole = floor(laid)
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
      for (const [i, radius, alpha] of motes) { if (spun < 1 && spun < begun(i) + LAY) continue; ctx.globalAlpha = inside ? min(1, alpha * bite / 1.35) : alpha; ctx.beginPath(); ctx.arc(at[i * 2], at[i * 2 + 1], radius * unit * dust, 0, 2 * PI); ctx.fill() }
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
