import { atan2, cos, floor, hypot, lerp, max, min, PI, sin } from './math.js'
import { course } from './script.js'

// Letters in a web, the way a spider would have them there: they are not laid on top of it, the web is
// made round them. Strands that come near the corner of a letter are drawn over to it and tied there,
// the rings go on more finely between the letters, from outline to outline, some sides of a letter
// run on until they meet the next thread, and every thread that is tied to an outline pulls it out a little.
// All of it in px.
const REACH = 0.2 // of the type size: how far a strand is drawn aside to a corner

/** Where the line a–b crosses p–q, as shares of both. */
const meet = ([ax, ay], [bx, by], [px, py], [qx, qy]) => {
  const dx = bx - ax, dy = by - ay, ex = qx - px, ey = qy - py, det = dx * ey - dy * ex
  return det ? [((px - ax) * ey - (py - ay) * ex) / det, ((px - ax) * dy - (py - ay) * dx) / det] : [-1, -1]
}
const toward = (a, b) => { const d = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }

/**
 * `lines` are contours (`path`, and the `word` and `glyph` they belong to), `threads` the strands of the
 * web ({ line, spoke }), `gaps` what is between its rings, `em` the size of the type.
 * `firm`: the letters are not pulled out of shape; whatever is tied to them comes to them as they are.
 * `lay(points, look)` is called for every thread there is to be besides those of the web.
 */
export function weave({ lines, threads, gaps, em, firm, lay }) {
  const ctx = document.createElement('canvas').getContext('2d')
  let seed = 71
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647

  // The letters, each with its contours and the corners that stand out.
  const found = new Map(), contours = lines.map(line => {
    const key = `${line.word}|${line.glyph}`, { path } = line, along = [0]
    if (!found.has(key)) found.set(key, { contours: [], shape: new Path2D(), box: [1e9, 1e9, -1e9, -1e9] })
    const letter = found.get(key), contour = { letter, path, along, pulls: [], box: letter.box }
    path.forEach(([x, y], i) => {
      if (i) { letter.shape.lineTo(x, y); along.push(along[i - 1] + hypot(x - path[i - 1][0], y - path[i - 1][1])) } else letter.shape.moveTo(x, y)
      letter.box = [min(letter.box[0], x), min(letter.box[1], y), max(letter.box[2], x), max(letter.box[3], y)]
    })
    letter.shape.closePath()
    letter.contours.push(contour)
    return contour
  })
  const letters = [...found.values()], inside = (letter, x, y) => ctx.isPointInPath(letter.shape, x, y, 'nonzero')
  const corners = contours.flatMap(contour => {
    const { runs } = course(contour.path)
    return runs.flatMap((run, i) => {
      const before = runs.at(i - 1), p = run.points[0], come = toward(before.points.at(-2) ?? p, p), go = toward(p, run.points[1] ?? p)
      if (runs.length < 2 || come[0] * go[0] + come[1] * go[1] > 0.86) return []
      const [x, y] = toward(come, go)
      return inside(contour.letter, p[0] + 1.5 * x, p[1] + 1.5 * y) ? [{ contour, p, tip: [p[0] + 1.6 * x, p[1] + 1.6 * y], s: run.along[0], come, go, sides: [before.along.at(-1) - before.along[0], run.along.at(-1) - run.along[0]] }] : []
    })
  })

  // The rings between the rings. At the spokes one takes up where the last one ended.
  const near = ([x, y], far) => letters.some(({ box }) => x > box[0] - far && x < box[2] + far && y > box[1] - far && y < box[3] + far)
  const strands = threads.map(t => ({ ...t, pull: t.spoke ? 0.026 : 0.019 }))
  for (const { inner, outer } of gaps) for (const u of [0.35, 0.68]) {
    const bend = (random() - 0.5) * 0.24, line = inner.map((p, i) => { const t = i / (inner.length - 1), k = u + bend * sin(PI * t); return [lerp(p[0], outer[i][0], k), lerp(p[1], outer[i][1], k)] })
    if (line.some(p => near(p, em * 0.3)) && random() < 0.8) strands.push({ line, fine: true, pull: 0.006 })
  }

  // Which of them is tied to which corner. None is drawn so far that it would run into the next one.
  const ties = [], tied = []
  for (const strand of strands) for (const [i, p] of strand.line.entries()) for (const c of corners) {
    const d = hypot(c.tip[0] - p[0], c.tip[1] - p[1])
    if (d < em * REACH) ties.push({ p, c, cost: d * (strand.fine ? 1.5 : 1) + (i % (strand.line.length - 1) ? 0 : em), v: [c.tip[0] - p[0], c.tip[1] - p[1]] })
  }
  ties.sort((a, b) => a.cost - b.cost)
  for (const t of ties) if (t.cost < em && tied.every(o => o.c !== t.c && hypot(o.v[0] - t.v[0], o.v[1] - t.v[1]) < 0.6 * hypot(o.p[0] - t.p[0], o.p[1] - t.p[1]))) tied.push(t)
  /** How far whatever of the web is at a point is drawn aside; most of all right at a corner, which is what gives the threads their kinks. */
  const aside = ([x, y]) => {
    let whole = 1 / (0.36 * em), dx = 0, dy = 0
    for (const { p, v } of tied) {
      const d = hypot(p[0] - x, p[1] - y)
      if (d > em * 0.9) continue
      if (d < 0.01) return v
      const k = 1 / d - 1 / (em * 0.9)
      whole += k; dx += v[0] * k; dy += v[1] * k
    }
    return [dx / whole, dy / whole]
  }
  for (const strand of strands) strand.line = strand.line.map(p => { const [x, y] = aside(p); return [p[0] + x, p[1] + y] })

  /** Every place where the line a–b crosses a letter. */
  const crossings = (a, b) => {
    const out = []
    for (const letter of letters) {
      const [l, t, r, d] = letter.box
      if (max(a[0], b[0]) < l || min(a[0], b[0]) > r || max(a[1], b[1]) < t || min(a[1], b[1]) > d) continue
      for (const contour of letter.contours) for (let i = 1; i < contour.path.length; i++) {
        const [u, v] = meet(a, b, contour.path[i - 1], contour.path[i])
        if (u >= 0 && u < 1 && v >= 0 && v < 1) out.push({ t: u, contour, s: lerp(contour.along[i - 1], contour.along[i], v), x: lerp(a[0], b[0], u), y: lerp(a[1], b[1], u) })
      }
    }
    return out
  }
  const joints = []
  /** A thread is tied to an outline: `way` is the one it goes off in, and `room` how much of it there is. */
  const join = (c, way, room, pull) => {
    c.contour.pulls.push({ s: c.s, v: [way[0] * pull * em, way[1] * pull * em] })
    joints.push({ ...c, way, room, pull })
  }
  for (const { line, pull } of strands) {
    const cuts = []
    let walked = 0
    for (let i = 1; i < line.length; i++) {
      const way = toward(line[i - 1], line[i]), d = hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
      for (const c of crossings(line[i - 1], line[i])) cuts.push({ ...c, at: walked + c.t * d, way })
      walked += d
    }
    cuts.sort((a, b) => a.at - b.at)
    cuts.forEach((c, i) => {
      const { letter } = c.contour, [dx, dy] = c.way, ahead = inside(letter, c.x + 0.8 * dx, c.y + 0.8 * dy), side = ahead ? -1 : 1
      if (ahead === inside(letter, c.x - 0.8 * dx, c.y - 0.8 * dy)) return // it only brushes past
      join(c, [side * dx, side * dy], ahead ? c.at - (cuts[i - 1]?.at ?? -1e9) : (cuts[i + 1]?.at ?? 1e9) - c.at, pull)
    })
  }

  /** The first thing in the way of a thread from `p`: a letter, or a strand. */
  const trace = (p, way, far) => {
    const goal = [p[0] + way[0] * far, p[1] + way[1] * far]
    let first = null
    for (const c of crossings(p, goal)) if (c.t * far > 1 && (!first || c.t < first.t)) first = c
    for (const { line } of strands) for (let i = 1; i < line.length; i++) {
      const [u, v] = meet(p, goal, line[i - 1], line[i])
      if (u * far > 1 && v >= 0 && v < 1 && u < (first?.t ?? 1)) first = { t: u, x: lerp(p[0], goal[0], u), y: lerp(p[1], goal[1], u) }
    }
    return first
  }
  const bow = (a, b, much) => Array.from({ length: 8 }, (_, i) => { const u = i / 7, [x, y] = toward(a, b); return [lerp(a[0], b[0], u) - y * much * 4 * u * (1 - u), lerp(a[1], b[1], u) + x * much * 4 * u * (1 - u)] })
  const spun = []
  /** One more thread, from an outline to whatever is there. */
  const run = (from, way, far, look, own) => {
    const to = trace([from.x + way[0], from.y + way[1]], way, far), long = to ? to.t * far : 0
    if (!to || long < em * 0.07 || (to.contour && to.contour.letter === from.contour.letter && !own)) return
    if (spun.some(([x, y]) => hypot(x - from.x, y - from.y) < em * 0.1 || hypot(x - to.x, y - to.y) < em * 0.1)) return
    spun.push([from.x, from.y], [to.x, to.y])
    join(from, way, long, 0.007)
    if (to.contour) join(to, [-way[0], -way[1]], long, 0.007)
    lay(bow([from.x, from.y], [to.x, to.y], long * 0.07 * (random() * 2 - 1)), look)
  }
  // Sides that run on beyond their corner, as the thread they are.
  for (const { contour, p, s, come, go, sides } of corners) if (random() < 0.42) {
    const way = sides[0] > sides[1] ? come : [-go[0], -go[1]]
    if (!inside(contour.letter, p[0] + 2 * way[0], p[1] + 2 * way[1])) run({ contour, s, x: p[0], y: p[1] }, way, em * 0.75, { wide: 0.7, alpha: 0.4 + 0.18 * random() })
  }
  // And a few that keep two letters together.
  for (const contour of contours) for (let s = em * random(); s < contour.along.at(-1); s += em * (0.9 + 1.4 * random())) {
    const p = spot(contour, s), [x, y] = toward(p, spot(contour, s + 1)), side = inside(contour.letter, p[0] - y * 1.5, p[1] + x * 1.5) ? -1 : 1, turn = atan2(side * x, -side * y) + (random() - 0.5) * 0.9
    run({ contour, s, x: p[0], y: p[1] }, [cos(turn), sin(turn)], em * 0.5, { wide: 0.55, alpha: 0.26 + 0.16 * random() })
  }

  // How each thread holds on: just before the outline it parts, and its fibres run out along it to both sides.
  for (const { contour, s, x, y, way, room, pull } of joints) {
    const far = min(room * 0.42, em * (0.034 + pull * 3) * (0.7 + 0.8 * random()))
    if (far < 2) continue
    const [dx, dy] = drag(contour, s), from = [x + way[0] * far, y + way[1] * far], by = [lerp(from[0], x + dx, 0.72), lerp(from[1], y + dy, 0.72)]
    for (const [side, much] of pull < 0.01 ? [[random() < 0.5 ? -1 : 1, 0.8]] : random() < 0.5 ? [[-1, 1], [1, 1]] : [[-1, 1], [1, 1], [random() < 0.5 ? -1 : 1, 0.5]]) {
      const at = s + side * much * far * (0.55 + 0.6 * random()), to = spot(contour, at), [px, py] = drag(contour, at)
      lay(Array.from({ length: 6 }, (_, i) => { const u = i / 5, v = 1 - u; return [0, 1].map(k => v * v * from[k] + 2 * u * v * by[k] + u * u * (to[k] + [px, py][k])) }), { wide: 0.6, alpha: pull < 0.01 ? 0.26 + 0.14 * random() : 0.42 + 0.26 * random() })
    }
  }
  for (const { line, fine } of strands) if (fine) {
    // They thin out away from the letters.
    const q = random() * 6.3, strong = 0.22 + 0.13 * random(), among = line.map(amid)
    lay(line, { wide: 0.6, alpha: i => strong * (0.85 + 0.2 * sin(q + i * 0.7)) * among[i] })
  }

  /** 1 among the letters, less and less around them. */
  function amid([x, y]) {
    let far = 0.9 * em
    for (const { box } of letters) far = min(far, hypot(max(box[0] - x, 0, x - box[2]), max(box[1] - y, 0, y - box[3])))
    return 1 - far / (0.9 * em)
  }
  /** The place `s` px along a contour, round and round. */
  function spot({ path, along }, s) {
    const long = along.at(-1), at = ((s % long) + long) % long
    let lo = 0, hi = along.length - 1
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (along[mid] <= at) lo = mid; else hi = mid }
    const t = (at - along[lo]) / (along[hi] - along[lo] || 1)
    return [lerp(path[lo][0], path[hi][0], t), lerp(path[lo][1], path[hi][1], t)]
  }
  /** How far the threads that are tied to it pull a contour out at `s`. */
  function drag({ along, pulls }, s) {
    if (firm) return [0, 0]
    const long = along.at(-1)
    let x = 0, y = 0
    for (const { s: at, v } of pulls) {
      const d = Math.abs(s - at) % long, k = Math.exp(-min(d, long - d) / (0.05 * em))
      if (k > 0.02) { x += v[0] * k; y += v[1] * k }
    }
    const much = hypot(x, y), most = min(0.03 * em, 0.04 * long)
    return much > most ? [(x * most) / much, (y * most) / much] : [x, y]
  }

  return {
    aside, amid,
    /** For contour number `i`: how far it is pulled at a place, where threads are tied to it, and how thick the silk is there. */
    drag: (i, s) => drag(contours[i], s),
    pulls: i => contours[i].pulls.map(p => p.s).sort((a, b) => a - b),
    knot: (i, s) => min(0.4, contours[i].pulls.reduce((sum, p) => sum + 12 * (hypot(...p.v) / em) * Math.exp(-Math.abs(s - p.s) / (0.03 * em)), 0)),
  }
}
