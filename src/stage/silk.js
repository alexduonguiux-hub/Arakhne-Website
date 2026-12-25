import { clamp, hypot, max, min } from './math.js'
import { createNet } from './net.js'

// The web as a net of springs. Every strand of the model becomes a chain of nodes that
// share their crossings, the tips of the spokes are pinned, and each ink mark rides on
// the piece of strand it was drawn on. Coordinates are web metres, after the gather.
const STIFF = 20000, SPOKE = 1.7

export function createWeb({ header, data }, fit) {
  const gather = (x, k) => (Math.abs(x) <= 0.155 ? x : Math.sign(x) * (0.155 + (Math.abs(x) - 0.155) * k))
  const raw = [], nodes = [], pinned = [], edges = []
  const add = (p, pin = false) => {
    raw.push(p); nodes.push([gather(p[0], fit[0]), gather(p[1], fit[1]), p[2]]); pinned.push(pin)
    return nodes.length - 1
  }
  const strand = ([group, first, count]) => ({ group, points: Array.from({ length: count }, (_, i) => [0, 1, 2].map(k => data.strandPoints[(first + i) * 3 + k] * header.silkScale)) })
  const between = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t)
  const strands = header.strands.map(strand), rings = strands.filter(s => s.group > 3)
  const hub = add([0, 0, 0]), crossings = []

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

  const total = data.silkInk.length / 4, seatA = new Uint16Array(total), seatB = new Uint16Array(total), seatT = new Float32Array(total)
  for (let i = 0; i < total; i++) {
    const p = [0, 1].map(k => gather(data.silkPosition[i * 4 + k] * header.silkScale, fit[k])), s = net.nearest(...p, 1, data.silkInk[i * 4 + 1])
    seatA[i] = edges[s.e][0]; seatB[i] = edges[s.e][1]; seatT[i] = s.t
  }

  // The faint line under the stipple, as drawable vertices.
  const lineP = new Int16Array(edges.length * 8), lineK = new Uint8Array(edges.length * 8)
  edges.forEach(([a, b, group], e) => [a, b].forEach((node, j) => {
    raw[node].forEach((v, k) => { lineP[e * 8 + j * 4 + k] = Math.round(v / header.silkScale) })
    lineK[e * 8 + j * 4] = 255 * (group < 4 ? 0.2 : group === 11 ? 0.19 : 0.16)
    lineK[e * 8 + j * 4 + 1] = group
  }))

  // Points a foot can hold, every few millimetres of strand.
  const footholds = []
  edges.forEach(([a, b]) => {
    const p = nodes[a], q = nodes[b], steps = max(1, Math.round(hypot(p[0] - q[0], p[1] - q[1]) / 0.008))
    for (let j = 0; j < steps; j++) { const f = between(p, q, j / steps); f.a = a; f.b = b; f.t = j / steps; footholds.push(f) }
  })

  /** One moving web: the page has one, the poster another. `dots` and `lines` go to the shader. */
  function createMotion() {
    const dots = new Float32Array(total * 2), lines = new Float32Array(edges.length * 4)
    const motion = net.createMotion(d => {
      for (let i = 0; i < total; i++) {
        const a = seatA[i] * 2, b = seatB[i] * 2, t = seatT[i]
        dots[i * 2] = d[a] + (d[b] - d[a]) * t; dots[i * 2 + 1] = d[a + 1] + (d[b + 1] - d[a + 1]) * t
      }
      for (let e = 0; e < edges.length; e++) for (const j of [0, 1]) {
        lines[e * 4 + j * 2] = d[edges[e][j] * 2]; lines[e * 4 + j * 2 + 1] = d[edges[e][j] * 2 + 1]
      }
    })
    return Object.assign(motion, { dots, lines })
  }

  return { nearest: net.nearest, footholds, createMotion, lineP, lineK, size: [n, edges.length] }
}
