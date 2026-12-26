import { clamp, hypot, max, min } from './math.js'

// A net of springs. `nodes` are [x, y] in metres, `edges` are [a, b, …], `spring` holds the
// stiffness of each edge. What moves is only the displacement, so at rest it costs nothing.
const STEP = 1 / 300
const HOME = 40, DRAG = 2.6
const BOUNCE = (2 * Math.PI * 2.5) ** 2, FADE = 2.1 // the slow give of the whole patch around a pull
const REACH = 0.15 // how far a strand can be pulled

export function createNet({ nodes, edges, pinned, spring }) {
  const n = nodes.length
  // Knots that many strands pull on, a hub above all, are heavier; it also keeps the sum stable.
  const load = new Float32Array(n)
  edges.forEach(([a, b], e) => { load[a] += spring[e]; load[b] += spring[e] })
  const lightness = load.map(k => min(1, 95000 / (k || 1)))

  /** The strand nearest to a point: its edge, how far along it, and the distance. */
  const nearest = (x, y, reach = 1, group = -1) => {
    let best = null, far = reach * reach
    for (let e = 0; e < edges.length; e++) {
      if (group >= 0 && edges[e][2] !== group) continue
      const a = nodes[edges[e][0]], b = nodes[edges[e][1]], dx = b[0] - a[0], dy = b[1] - a[1]
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))
      const d = (a[0] + dx * t - x) ** 2 + (a[1] + dy * t - y) ** 2
      if (d < far) { far = d; best = { e, t, d: Math.sqrt(d) } }
    }
    return best
  }

  /** One moving copy of the net. `onMove` is called with the displacement of every node. */
  function createMotion(onMove) {
    const d = new Float32Array(n * 2), v = new Float32Array(n * 2), f = new Float32Array(n * 2)
    const shown = new Float32Array(n * 2), base = new Float32Array(n * 2)
    let grab = null, awake = false, spare = 0
    // The patch that swings as one piece, on top of the ripples that run along the strands.
    const soft = { x: 0, y: 0, vx: 0, vy: 0, w: new Float32Array(n) }
    const moved = (i, k) => d[i * 2 + k] + (k ? soft.y : soft.x) * soft.w[i]
    const settleOn = (x, y) => {
      for (let i = 0; i < n; i++) {
        d[i * 2] += soft.x * soft.w[i]; d[i * 2 + 1] += soft.y * soft.w[i]
        const r = hypot(nodes[i][0] - x, nodes[i][1] - y) / 0.13
        soft.w[i] = pinned[i] ? 0 : Math.exp(-r * r) * clamp(1.25 - (hypot(nodes[i][0], nodes[i][1]) / 0.4) ** 4)
      }
      soft.x = soft.y = soft.vx = soft.vy = 0
    }

    function advance() {
      f.fill(0)
      for (let e = 0; e < edges.length; e++) {
        const a = edges[e][0] * 2, b = edges[e][1] * 2, k = spring[e]
        const x = (d[b] - d[a]) * k, y = (d[b + 1] - d[a + 1]) * k
        f[a] += x; f[a + 1] += y; f[b] -= x; f[b + 1] -= y
      }
      const keep = 1 - DRAG * STEP
      for (let i = 0; i < n; i++) {
        if (pinned[i]) continue
        for (const k of [i * 2, i * 2 + 1]) {
          v[k] = (v[k] + (f[k] * lightness[i] - HOME * d[k]) * STEP) * keep
          d[k] += v[k] * STEP
        }
      }
      const goalX = grab ? grab.x * 0.55 : 0, goalY = grab ? grab.y * 0.55 : 0, calm = 1 - (grab ? 14 : FADE) * STEP
      soft.vx = (soft.vx + (goalX - soft.x) * BOUNCE * STEP) * calm; soft.x += soft.vx * STEP
      soft.vy = (soft.vy + (goalY - soft.y) * BOUNCE * STEP) * calm; soft.y += soft.vy * STEP
      if (grab) for (const i of grab.nodes) {
        if (pinned[i]) continue
        d[i * 2] += (grab.x - moved(i, 0)) * 0.2; d[i * 2 + 1] += (grab.y - moved(i, 1)) * 0.2
        v[i * 2] = v[i * 2 + 1] = 0
      }
    }

    return {
      get awake() { return awake },
      shown,
      step(dt) {
        if (!awake && !grab) return
        spare = min(0.05, spare + dt)
        for (; spare >= STEP; spare -= STEP) advance()
        let most = max(Math.abs(soft.x), Math.abs(soft.y), Math.abs(soft.vx) * 0.02, Math.abs(soft.vy) * 0.02)
        for (let i = 0; i < d.length; i++) most = max(most, Math.abs(d[i]), Math.abs(v[i]) * 0.02)
        awake = Boolean(grab) || most > 0.00012
        if (!awake) this.rest()
        for (let i = 0; i < n; i++) { shown[i * 2] = moved(i, 0) + base[i * 2]; shown[i * 2 + 1] = moved(i, 1) + base[i * 2 + 1] }
        onMove?.(shown)
      },
      take({ e, t }) {
        const [a, b] = edges[e].map(i => nodes[i])
        settleOn(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        grab = { nodes: edges[e].slice(0, 2), x: 0, y: 0 }; awake = true
      },
      pull(x, y) {
        const far = hypot(x, y) || 1, give = (REACH * Math.tanh(far / REACH)) / far
        grab.x = x * give; grab.y = y * give
      },
      release() { grab = null },
      /** Knocks the strands within `reach` of a point; speeds are in metres per second. */
      kick(x, y, vx, vy, reach = 0.03) {
        awake = true
        for (let i = 0; i < n; i++) {
          const near = 1 - hypot(nodes[i][0] - x, nodes[i][1] - y) / reach
          if (near > 0 && !pinned[i]) { v[i * 2] += vx * near; v[i * 2 + 1] += vy * near }
        }
      },
      /** Displacement of a foothold, or of the strand nearest to a point. */
      at(p) {
        if (!awake) return [0, 0]
        const h = p.a === undefined ? nearest(p[0], p[1]) : p, a = (h.a ?? edges[h.e][0]) * 2, b = (h.b ?? edges[h.e][1]) * 2
        return [shown[a] + (shown[b] - shown[a]) * h.t, shown[a + 1] + (shown[b + 1] - shown[a + 1]) * h.t]
      },
      /** What the net is tied to moves by `by` (metres, for every node); the net itself comes after it. */
      shift(by) {
        for (let i = 0; i < n; i++) for (const k of [0, 1]) { const at = i * 2 + k; if (!pinned[i]) d[at] += base[at] - by[i][k]; base[at] = by[i][k] }
        awake = true
      },
      rest() { d.fill(0); v.fill(0); shown.set(base); soft.x = soft.y = soft.vx = soft.vy = 0; grab = null; awake = false; onMove?.(shown) },
    }
  }

  return { nearest, createMotion }
}
