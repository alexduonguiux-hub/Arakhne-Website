import { clamp, cos, floor, hypot, max, min, sin, PI } from './math.js'
import { createNet } from './net.js'
import { createStrands, curve } from './strands.js'

// The web as a net of springs. Every strand of the model becomes a chain of nodes that
// share their crossings, and the tips of the spokes are pinned. What is seen are hair-fine
// threads that ride on that net, the way old cobwebs are made (cobweb.js): each strand is a
// main thread of uneven weight and a few finer ones that wander along it, stray ends stand off,
// and long threads tie the spokes to somewhere out of the picture.
// Coordinates are web metres, after the gather.
const STIFF = 20000, SPOKE = 1.7

export function createWeb({ header, data }, fit) {
  const gather = (x, k) => (Math.abs(x) <= 0.155 ? x : Math.sign(x) * (0.155 + (Math.abs(x) - 0.155) * k))
  const nodes = [], pinned = [], edges = []
  const add = (p, pin = false) => {
    nodes.push([gather(p[0], fit[0]), gather(p[1], fit[1]), 0]); pinned.push(pin)
    return nodes.length - 1
  }
  const strand = ([group, first, count]) => ({ group, points: Array.from({ length: count }, (_, i) => [0, 1].map(k => data.strandPoints[(first + i) * 3 + k] * header.silkScale)) })
  const between = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t)
  const strands = header.strands.map(strand), rings = strands.filter(s => s.group > 3)
  const hub = add([0, 0]), crossings = []

  for (const { group, points } of strands.filter(s => s.group < 4)) {
    // Cut each spoke at its own points and wherever a ring is tied to it.
    const cuts = []
    points.slice(1).forEach((b, i) => {
      const a = points[i], dx = b[0] - a[0], dy = b[1] - a[1], long = hypot(dx, dy), n = max(1, Math.round(long / 0.02))
      for (let j = 1; j <= n; j++) cuts.push([i + j / n, null])
      for (const ring of rings) for (const end of [ring.points[0], ring.points.at(-1)]) {
        const t = ((end[0] - a[0]) * dx + (end[1] - a[1]) * dy) / (long * long)
        if (t >= 0 && t <= 1 && hypot(a[0] + dx * t - end[0], a[1] + dy * t - end[1]) < 0.003) cuts.push([i + t, end])
      }
    })
    cuts.sort((a, b) => a[0] - b[0])
    let last = hub, at = 0
    cuts.forEach(([s, tie], k) => {
      const i = min(points.length - 2, Math.floor(s))
      if (s - at < 0.06 && !tie && k < cuts.length - 1) return
      if (s - at >= 0.06 || last === hub) {
        const node = add(between(points[i], points[i + 1], s - i), k === cuts.length - 1)
        edges.push([last, node, group]); last = node; at = s
      }
      if (tie) crossings.push([tie, last])
    })
    pinned[last] = true
  }
  const tied = p => crossings.reduce((best, c) => { const d = hypot(c[0][0] - p[0], c[0][1] - p[1]); return d < best[0] ? [d, c[1]] : best }, [0.004, -1])[1]
  for (const { group, points } of rings) {
    let last = tied(points[0])
    if (last < 0) last = add(points[0])
    points.slice(1).forEach((p, i) => {
      let node = i === points.length - 2 ? tied(p) : -1
      if (node < 0) node = add(p)
      if (node !== last) edges.push([last, node, group])
      last = node
    })
  }

  const n = nodes.length
  const spring = edges.map(([a, b, group]) => STIFF * (group < 4 ? SPOKE : 1) * clamp(0.013 / hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]), 0.3, 1))

  const net = createNet({ nodes, edges, pinned, spring })

  // The threads to be seen. They always come out the same.
  let seed = 29
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const woven = createStrands(), carry = [], share = [], threads = [], settled = ([x, y]) => [gather(x, fit[0]), gather(y, fit[1])]
  /** One thread along a strand; `seats` say where it rides, if not where it is. */
  const lay = (points, group, wide, alpha, seat = null) => {
    const q = random() * 6.3, w = 0.8 + random()
    woven.add(points, { wide: i => wide * (1 + 0.28 * sin(q + i * 0.31 * w)), alpha: i => alpha * (0.84 + 0.22 * sin(q * 2 + i * 0.17 * w)), tag: [group, 0] })
    for (const p of points) {
      const s = seat ?? net.nearest(gather(p[0], fit[0]), gather(p[1], fit[1]), 1, group), [a, b] = edges[s.e]
      carry.push(a, b); share.push(s.t)
    }
  }
  for (const { group, points } of strands) {
    const spoke = group < 4, line = curve(points, 0.007), last = line.length - 1
    threads.push({ spoke, line: line.map(settled) })
    lay(line, group, spoke ? 1.25 : 0.95, (spoke ? 0.86 : 0.74) * (0.8 + 0.35 * random()))
    for (let n = spoke ? 3 : random() < 0.75 ? 2 : 1; n--;) {
      // The finer ones keep close to it, now on this side and now on that, and some only for part of the way.
      const from = random() < 0.4 ? floor(random() * 0.4 * last) : 0, to = random() < 0.4 ? last - floor(random() * 0.4 * last) : last, some = line.slice(from, to + 1), far = (spoke ? 0.0016 : 0.0021) * (0.5 + random()), q = random() * 6.3, k = (0.12 + 0.2 * random()) * (random() < 0.5 ? -1 : 1)
      if (some.length < 5) continue
      lay(some.map(([x, y], i) => {
        const [ax, ay] = some[max(0, i - 1)], [bx, by] = some[min(some.length - 1, i + 1)], long = hypot(bx - ax, by - ay) || 1, off = far * Math.sqrt(sin((PI * (i + 0.02)) / (some.length - 0.96))) * (sin(q + i * k) + 0.6 * sin(2 * q + i * k * 2.3))
        return [x - ((by - ay) / long) * off, y + ((bx - ax) / long) * off]
      }), group, 0.5, 0.2 + 0.28 * random())
    }
    // Ends that have come loose.
    if (random() < 0.7) {
      const i = 1 + floor(random() * (last - 1)), [x, y] = line[i], turn = random() * 6.3, long = 0.006 + 0.02 * random() ** 2, bow = (random() - 0.5) * 2.4, s = net.nearest(gather(x, fit[0]), gather(y, fit[1]), 1, group)
      let at = [x, y]
      lay([at, ...Array.from({ length: 7 }, (_, j) => (at = [at[0] + (long / 7) * cos(turn + (bow * j) / 7), at[1] + (long / 7) * sin(turn + (bow * j) / 7)]))], group, 0.5, 0.22 + 0.2 * random(), s)
    }
    if (spoke) {
      // Out of the picture, a little slack.
      const [x, y] = line[last], [ax, ay] = line[max(0, last - 6)], long = hypot(x - ax, y - ay), dx = (x - ax) / long, dy = (y - ay) / long, end = net.nearest(gather(x, fit[0]), gather(y, fit[1]), 1, group)
      for (const [far, wide, alpha] of [[0, 0.95, 0.5], [0.008, 0.5, 0.26]]) lay(Array.from({ length: 13 }, (_, i) => { const u = i / 12, off = far * sin(u * 5 + x * 40) * Math.sqrt(u); return [x + dx * 0.55 * u - dy * off, y + dy * 0.55 * u + dx * off - 0.014 * sin(PI * u)] }), group, wide, alpha, end)
    }
  }
  const total = woven.points.length

  // The gaps of the web, between one ring and the next and from spoke to spoke: both of these rings with
  // as many points each, from the same side, for more threads to be spun between them.
  const angle = ([x, y]) => Math.atan2(y, x), apart = (a, b) => Math.abs(Math.atan2(sin(a - b), cos(a - b)))
  const sides = rings.map(({ points }) => {
    const line = sin(angle(points.at(-1)) - angle(points[0])) < 0 ? [...points].reverse() : points, fine = curve(line, 0.002)
    return { from: angle(line[0]), to: angle(line.at(-1)), out: hypot(...line[0]) + hypot(...line.at(-1)), points: Array.from({ length: 15 }, (_, i) => settled(fine[Math.round((i / 14) * (fine.length - 1))])) }
  })
  const gaps = sides.flatMap(a => {
    const next = sides.filter(b => b.out > a.out + 0.006 && apart(a.from, b.from) < 0.09 && apart(a.to, b.to) < 0.09).sort((p, q) => p.out - q.out)[0]
    return next ? [{ inner: a.points, outer: next.points, at: a.from }] : []
  })

  // Points a foot can hold, every few millimetres of strand.
  const footholds = []
  edges.forEach(([a, b]) => {
    const p = nodes[a], q = nodes[b], steps = max(1, Math.round(hypot(p[0] - q[0], p[1] - q[1]) / 0.008))
    for (let j = 0; j < steps; j++) { const f = between(p, q, j / steps); f.a = a; f.b = b; f.t = j / steps; footholds.push(f) }
  })

  /** The web in motion. `shift` goes to the shader, for both corners of every point. */
  function createMotion() {
    const shift = new Float32Array(total * 4)
    const motion = net.createMotion(d => {
      for (let i = 0; i < total; i++) {
        const a = carry[i * 2] * 2, b = carry[i * 2 + 1] * 2, t = share[i]
        shift[i * 4] = shift[i * 4 + 2] = d[a] + (d[b] - d[a]) * t; shift[i * 4 + 1] = shift[i * 4 + 3] = d[a + 1] + (d[b + 1] - d[a + 1]) * t
      }
    })
    return Object.assign(motion, { shift })
  }

  /** `threads` are the main threads at rest, and `gaps` what is between them, for letters to be woven in; `seats` is where every point of `strands` is. */
  return { nearest: net.nearest, nodes, footholds, createMotion, strands: woven, threads, gaps, seats: woven.points.map(settled), size: [n, edges.length, total] }
}
