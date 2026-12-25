import { atan2, clamp, floor, hypot, lerp, max, min, sin } from './math.js'

// Writing in silk: she shoots a strand at every contour of some text and draws it round,
// many at a time. Used for the hero title and for the prices.
const FLIGHT = 0.2, LET_GO = 0.3 // seconds a strand takes to reach the page, and to fall away

/**
 * `strokes` are [{ word, points }] in px. They are drawn between `begin` and about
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
  const marks = [], joins = []
  for (const s of lines) s.points.forEach(([x, y], i) => {
    if (i) joins.push(marks.length / 4 - 1, marks.length / 4)
    marks.push(x, y, s.from + (s.time * i) / s.points.length, done[s.word] + 0.3)
  })
  for (const t of trims) { const [a, b] = making[t.word]; lines.push({ ...t, from: lerp(a, b, t.from), time: (b - a) * t.time, sway: random() * 6.3, bow: (random() - 0.5) * 0.3 }) }
  let before = 0

  return {
    marks: Float32Array.from(marks), joins: Uint16Array.from(joins), done, making, begin, end: max(...done),

    /** Middle of what is being drawn, 0 at `x = 0`, or null between shots. */
    middle(now) {
      const live = lines.filter(s => now > s.from && now < s.from + s.time)
      return live.length ? live.reduce((sum, s) => sum + s.points[floor(s.points.length / 2)][0], 0) / live.length : null
    },

    /** The strands in the air, from the spinneret `tip` to each point being drawn; x, y is the corner of the text. */
    air(tip, x, y, now, onShot) {
      const path = [], dots = []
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
        let from = point(start)
        for (let i = 1; i <= 14; i++) {
          const to = point(lerp(start, reach, i / 14))
          path.push(...from, 0, alpha, ...to, 0, alpha)
          from = to
        }
        for (let d = 0; d < long * reach; d += 5.5) {
          const u = d / long
          if (u >= start) dots.push(...point(u), 0.35 + 0.5 * sin(d * 12.9 + s.sway) ** 2, min(1, alpha * 1.3))
        }
      }
      before = now
      return { lines: Float32Array.from(path), dots: Float32Array.from(dots) }
    },
  }
}
