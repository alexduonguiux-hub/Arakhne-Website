import { atan2, clamp, floor, hypot, lerp, max, min, sin } from './math.js'
import { createStrands, createStrip } from './strands.js'

// Writing in silk: she shoots a strand at every contour of some text and draws it round,
// many at a time. Used for the hero title and for the prices.
const FLIGHT = 0.2, LET_GO = 0.3 // seconds a strand takes to reach the page, and to fall away

/**
 * A contour in pieces for drawing: a new one begins at every corner, so that corners stay sharp.
 * `along` is how far on each point is, in px, and `long` how long it all is; `step` is the longest piece of a straight line.
 */
export function course(path, step = 24) {
  const runs = [{ points: [path[0]], along: [0] }]
  let long = 0, before = null
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], d = hypot(bx - ax, by - ay)
    if (d < 0.01) continue
    const turn = atan2(by - ay, bx - ax), n = max(1, Math.ceil(d / step))
    if (before != null && Math.cos(turn - before) < 0.86) runs.push({ points: [[ax, ay]], along: [long] })
    for (let j = 1; j <= n; j++) { runs.at(-1).points.push([lerp(ax, bx, j / n), lerp(ay, by, j / n)]); runs.at(-1).along.push(long + (d * j) / n) }
    long += d; before = turn
  }
  return { runs, long }
}

/**
 * `strokes` come from letters.js, in px. They are drawn between `begin` and about
 * `begin + span`, roughly in the order of their words; `mess` is how far they stray from it.
 * `trims` are threads that belong to a word and are drawn elsewhere, with `from` and `time` as
 * shares of the word's own time: only the strands that lay them are shown here.
 */
export function createScript(strokes, { begin, span, mess, trims = [], seed = 7 }) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const longest = max(...strokes.map(s => s.points.length)), last = max(1, ...strokes.map(s => s.word))
  const lines = strokes.map(s => ({
    ...s, from: begin + span * ((1 - mess) * (s.word / last) + mess * random()), time: 0.26 + 0.5 * (s.points.length / longest) ** 0.6,
    sway: random() * 6.3, bow: (random() - 0.5) * 0.3,
  }))
  /** When each word is whole and the set text can take its place. */
  const done = Array.from({ length: last + 1 }, (_, w) => max(...lines.filter(s => s.word === w).map(s => s.from + s.time)) + 0.1)
  /** While a word is being made, and what hangs on it. */
  const making = done.map((end, w) => [min(...lines.filter(s => s.word === w).map(s => s.from)), end + 0.25])
  for (const t of trims) { const [a, b] = making[t.word]; lines.push({ ...t, from: lerp(a, b, t.from), time: (b - a) * t.time, sway: random() * 6.3, bow: (random() - 0.5) * 0.3 }) }
  let before = 0

  return {
    lines: lines.slice(0, strokes.length), done, making, begin, end: max(...done),

    /** The contours as threads that are laid from their beginning to their end; the type takes over from them. */
    threads(wide = 1) {
      const threads = createStrands()
      for (const s of this.lines) {
        const { runs, long } = course(s.path), gone = done[s.word] + 0.3
        for (const { points, along } of runs) threads.add(points.map(([x, y]) => [x, -y]), { wide, tag: i => [s.from + (s.time * along[i]) / long, gone] })
      }
      return threads
    },

    /** Middle of what is being drawn, 0 at `x = 0`, or null between shots. */
    middle(now) {
      const live = lines.filter(s => now > s.from && now < s.from + s.time)
      return live.length ? live.reduce((sum, s) => sum + s.points[floor(s.points.length / 2)][0], 0) / live.length : null
    },

    /** The strands in the air, from the spinneret `tip` to each point being drawn; x, y is the corner of the text. */
    air(tip, x, y, now, onShot) {
      const strip = createStrip()
      for (const s of lines) {
        const t = now - s.from
        if (t < -FLIGHT || t > s.time + LET_GO) continue
        if (before < s.from - FLIGHT) onShot(x + s.points[0][0] - tip.x)
        const at = s.points[clamp(floor((s.points.length * t) / s.time), 0, s.points.length - 1)]
        const reach = t < 0 ? 1 + t / FLIGHT : 1, loose = clamp((t - s.time) / LET_GO)
        const ex = x + at[0], ey = y + at[1], long = hypot(ex - tip.x, ey - tip.y) || 1, turn = atan2(ey - tip.y, ex - tip.x)
        // Taut while it is being laid; bows out and falls away once it lets go.
        const wave = u => sin(u * 3.1416) * long * (s.bow * (0.35 + loose) + 0.018 * sin(now * 21 + s.sway + u * 7))
        const point = u => [lerp(tip.x, ex, u) - sin(turn) * wave(u), lerp(tip.y, ey, u) + sin(turn + 1.5708) * wave(u) + 60 * loose * loose * sin(u * 3.1416)]
        const alpha = (1 - loose) * 0.62, start = loose * 0.6
        strip.add(Array.from({ length: 15 }, (_, i) => [...point(lerp(start, reach, i / 14)), alpha]), 0.9)
      }
      before = now
      return strip
    },
  }
}
