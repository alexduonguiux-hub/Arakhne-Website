import { titleStrokes } from './letters.js'
import { clamp, cos, floor, hypot, lerp, max, min, PI, qrot, sin } from './math.js'
import { course, createScript } from './script.js'
import { createStrands } from './strands.js'
import { weave } from './weave.js'

// The hero title, drawn round in silk and a part of her web: its letters lie in the plane of the web,
// and the web is woven round them (weave.js). Whatever pulls at the web pulls at the title.
const FOREVER = 1e9
const FAINT = 0.18 // how strong the threads between the letters and the web are, next to those of the web
const GRID = [30, 16], NEAR = 0.05 // the title moves as the web does about these points, within so many metres

/** `full`: whether the letters fill in with ink once they have been drawn, or stay open. */
export function createTitle({ renderer, web, words, full }) {
  let script = null, now = FOREVER, end = 0, points = [], seats = [], grid = [], drawn = [], shift = null, moved = false, rest = null, corner = null, set = ''

  /**
   * A contour as it is when it is put together from silk: along each of its sides (`runs`) a thread of
   * uneven weight with finer ones wound about it; short taut ones, straight as silk is, that overlap
   * around every curve; ends that stick out where threads are tied to each other at the corners; and a
   * few that have come loose. `lay(points, along, look, body)`.
   */
  function spin(runs, em, random, lay) {
    const off = (points, by) => points.map(([x, y], i) => { const [ax, ay] = points[max(0, i - 1)], [bx, by_] = points[min(points.length - 1, i + 1)], d = hypot(bx - ax, by_ - ay) || 1, o = by(i); return [x - ((by_ - ay) / d) * o, y + ((bx - ax) / d) * o] })
    const wave = () => { const a = random() * 6.3, b = random() * 6.3, k = (2 * PI) / (em * (0.24 + 0.2 * random())); return s => 0.6 * sin(a + s * k) + 0.4 * sin(b + s * k * 2.7) }
    // The body first, all the way round.
    for (const { points, along } of runs) {
      const heavy = wave(), faint = wave(), sway = wave(), last = points.length - 1
      lay(full ? points : off(points, i => em * 0.0022 * sway(along[i]) * (i && i < last ? 1 : 0)), along, { wide: i => 0.95 + 0.26 * heavy(along[i]), alpha: i => 0.84 + 0.14 * faint(along[i]) }, true)
    }
    for (const { points, along } of runs) {
      const last = points.length - 1, from = along[0], side = along[last] - from, closed = runs.length === 1
      if (side < em * 0.03) continue
      const way = (i, j) => { const d = hypot(points[j][0] - points[i][0], points[j][1] - points[i][1]) || 1; return [(points[j][0] - points[i][0]) / d, (points[j][1] - points[i][1]) / d] }
      // Tied at the corners: the thread goes on for a little, and so does what crosses it there.
      if (!closed) for (const [i, j, at] of [[last, max(0, last - 1), along[last]], [0, min(last, 1), from]]) if (random() < 0.42) {
        const [dx, dy] = way(j, i), far = em * (0.018 + 0.06 * random() ** 2), bend = (random() - 0.5) * far * 0.5
        lay([0, 0.5, 1].map(u => [points[i][0] + dx * far * u - dy * bend * u * u, points[i][1] + dy * far * u + dx * bend * u * u]), Array(3).fill(at), { wide: 0.6, alpha: n => 0.7 - 0.28 * n })
      }
      // Wound about it.
      if (last > 3) for (let n = 1 + (random() < 0.45) + (side > em ? 1 : 0); n--;) {
        const sway = wave(), far = em * (0.01 + 0.016 * random()), alpha = 0.26 + 0.26 * random(), kept = (_, i) => last < 9 || i % 2 === 0 || i === last
        lay(off(points, i => far * sway(along[i]) * (closed ? 1 : Math.sqrt(sin((PI * i) / last) + 1e-6))).filter(kept), along.filter(kept), { wide: 0.5, alpha })
      }
      // Taut pieces, one over the end of the other. Along a straight side they cross it at a very small angle.
      for (let s = random() * em * 0.16; s < side - em * 0.1; s += em * (0.22 + 0.34 * random())) {
        const to = min(side, s + em * (0.18 + 0.26 * random())), near = v => { let k = 0; while (k < last && along[k] - from < v) k++; return k }, i = near(s), j = near(to)
        if (j <= i || hypot(points[j][0] - points[i][0], points[j][1] - points[i][1]) < em * 0.05) continue
        const [dx, dy] = way(i, j), d = hypot(points[j][0] - points[i][0], points[j][1] - points[i][1]), out = d * (0.06 + 0.14 * random()), a = (random() - 0.5) * em * 0.024, b = (random() - 0.5) * em * 0.024, alpha = 0.2 + 0.24 * random()
        const start = [points[i][0] - dx * out - dy * a, points[i][1] - dy * out + dx * a], end = [points[j][0] + dx * out - dy * b, points[j][1] + dy * out + dx * b]
        lay([0, 0.2, 0.8, 1].map(u => [lerp(start[0], end[0], u), lerp(start[1], end[1], u)]), [0, 0.2, 0.8, 1].map(u => lerp(along[i], along[j], u)), { wide: 0.45, alpha: n => alpha * (n % 3 ? 1 : 0.3) })
      }
      // Loose.
      if (random() < 0.09) {
        const i = floor(random() * last), turn = random() * 6.3, bow = (random() - 0.5) * 3, step = (em * (0.05 + 0.12 * random())) / 7
        let at = points[i]
        lay([at, ...Array.from({ length: 7 }, (_, n) => (at = [at[0] + step * cos(turn + (bow * n) / 7), at[1] + step * sin(turn + (bow * n) / 7)]))], Array(8).fill(along[i]), { wide: 0.5, alpha: 0.36 })
      }
    }
  }

  /** The nodes of the web that a point of the grid follows, and how closely each. */
  function follow(x, y) {
    const near = []
    let whole = 0, nearest = 0, least = Infinity
    web.nodes.forEach(([u, v], i) => {
      const d = hypot(u - x, v - y), k = d < NEAR ? (1 - (d / NEAR) ** 2) ** 2 : 0
      if (k) { near.push([i, k]); whole += k }
      if (d < least) { least = d; nearest = i }
    })
    return near.length ? near.map(([i, k]) => [i, k / whole]) : [[nearest, clamp(1.6 - (0.4 * least) / NEAR)]]
  }

  return {
    get script() { return script },
    get on() { return Boolean(script) },
    /** When she has shot all of it, and when it is tied to her web as well. */
    get end() { return end },
    full,
    /**
     * Reads the title from the page as set. `box` is where it is, and `top` how far down it is before the
     * page is scrolled, when its web is where `plate` says; `trims` are the threads of its cobwebs, and `size` that of the type.
     */
    layout(box, top, plate, size, trims) {
      // A phone that hides its address bar changes nothing here.
      const { left, width, height } = box, all = JSON.stringify([left, width, height, top, plate, size])
      if (script && all === set) return
      set = all
      const strokes = titleStrokes(words, box, max(1.7, box.width / 700))
      script = strokes.length ? createScript(strokes, { begin: 1.15, span: 1.75, mess: 0.18, trims }) : null
      if (!script) return
      rest = plate; corner = [plate.x - box.left, plate.y - top]
      const metres = ([x, y]) => [(x - corner[0]) / plate.size, (corner[1] - y) / plate.size], pixels = ([x, y]) => [x * plate.size + corner[0], corner[1] - y * plate.size]
      const threads = createStrands(), wide = clamp(size / 100, 0.95, 1.8), close = ([x, y]) => x > -size && x < box.width + size && y > -size && y < box.height + size
      let seed = 5
      const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
      end = script.end + 2.3
      const woven = weave({
        lines: script.lines, em: size, firm: full,
        threads: web.threads.map(({ line, spoke }) => ({ spoke, line: line.map(pixels) })).filter(({ line }) => line.some(close)),
        gaps: web.gaps.map(({ inner, outer }) => ({ inner: inner.map(pixels), outer: outer.map(pixels) })).filter(({ inner, outer }) => inner.some(close) || outer.some(close)),
        lay(line, look) { const from = script.end + 0.8 + 1.1 * random(); threads.add(line.map(metres), { alpha: typeof look.alpha === 'function' ? i => FAINT * look.alpha(i) : FAINT * look.alpha, wide: look.wide * wide, tag: i => [from + (0.35 * i) / line.length, FOREVER] }) },
      })
      // The strands of the web itself go where they are tied, and are fainter among the letters.
      const laid = new Float32Array(web.seats.length * 6)
      web.seats.forEach((p, i) => {
        const at = pixels(p)
        if (!close(at)) return
        const [x, y] = woven.aside(at), here = [x / plate.size, -y / plate.size, 0.34 * woven.amid(at)]
        laid.set(here, i * 6); laid.set(here, i * 6 + 3)
      })
      renderer.setWeave(laid)

      const under = threads.joins.length, fill = [], fine = []
      script.lines.forEach((line, n) => {
        const { runs, long } = course(line.path, max(5, size * 0.06)), first = threads.points.length
        // A point wherever a thread is tied to it.
        for (const { points, along } of runs) for (const s of woven.pulls(n)) {
          const i = along.findIndex(v => v > s)
          if (i > 0 && s - along[i - 1] > 0.5 && along[i] - s > 0.5) { const t = (s - along[i - 1]) / (along[i] - along[i - 1]); points.splice(i, 0, [0, 1].map(k => lerp(points[i - 1][k], points[i][k], t))); along.splice(i, 0, s) }
        }
        spin(runs, size, random, (points, along, look, body) => {
          const thick = typeof look.wide === 'function' ? i => (look.wide(i) + woven.knot(n, along[i])) * wide : look.wide * wide
          const thread = [points.map(metres), { ...look, wide: thick, pull: i => { const [x, y] = woven.drag(n, along[i]); return [x / plate.size, -y / plate.size] }, tag: i => [line.from + (line.time * clamp(along[i], 0, long)) / long, script.done[line.word]] }]
          if (!body) return fine.push(thread)
          // What hides the web is the contour itself.
          const from = threads.add(...thread)
          for (let i = max(first + 1, from); i < threads.points.length - 1; i++) fill.push(first * 2, i * 2, i * 2 + 2)
        })
      })
      const edges = threads.joins.length
      // Where the card can count no further, it is without some of the finest threads.
      for (const thread of fine) if (threads.points.length + thread[0].length + 4 < renderer.most) threads.add(...thread)
      // One sheet over all of it, for when every letter is full.
      const pad = 0.15 * size, sheet = threads.add([[-pad, -pad], [box.width + pad, -pad], [-pad, box.height + pad], [box.width + pad, box.height + pad]].map(metres), { bare: true })
      renderer.setScript('title', threads, { fill: [...fill, ...[0, 1, 2, 2, 1, 3].map(i => (sheet + i) * 2)], under, edges })

      points = threads.points; shift = new Float32Array(points.length * 4); moved = false
      const [nx, ny] = GRID, xs = points.map(p => p[0]), ys = points.map(p => p[1]), low = [min(...xs), min(...ys)], span = [max(...xs) - low[0], max(...ys) - low[1]]
      grid = Array.from({ length: nx * ny }, (_, n) => follow(low[0] + (span[0] * (n % nx)) / (nx - 1), low[1] + (span[1] * floor(n / nx)) / (ny - 1)))
      drawn = new Float32Array(grid.length * 2)
      seats = points.map(([x, y]) => { const g = ((x - low[0]) / span[0]) * (nx - 1), h = ((y - low[1]) / span[1]) * (ny - 1), i = min(nx - 2, floor(g)), j = min(ny - 2, floor(h)); return [j * nx + i, g - i, h - j] })
    },
    /** `opening` is the clock of the opening, while it runs; what is left of the tying goes on after it. */
    step(dt, opening) { now = opening ?? (now < end ? now + dt : FOREVER) },
    /** Follows the web, if that moves. */
    ride(motion) {
      if (!motion.awake && !moved) return
      moved = motion.awake
      const d = motion.shown, [nx] = GRID
      grid.forEach((near, n) => {
        let x = 0, y = 0
        for (const [i, k] of near) { x += d[i * 2] * k; y += d[i * 2 + 1] * k }
        drawn[n * 2] = x; drawn[n * 2 + 1] = y
      })
      seats.forEach(([n, g, h], i) => {
        for (const c of [0, 1]) {
          const at = k => drawn[(n + k) * 2 + c]
          shift[i * 4 + c] = shift[i * 4 + 2 + c] = lerp(lerp(at(0), at(1), g), lerp(at(nx), at(nx + 1), g), h)
        }
      })
    },
    /** For the renderer: the title in the web `on`, which is a scene's web, and how much of it is tied to that. */
    scene: (on, alpha, laid) => ({ name: 'title', now, done: full && now === FOREVER, alpha, laid, full, edge: on.edge, x: on.x, y: on.y, size: on.size, focal: on.focal, turn: on.turn, shift: moved ? shift : null }),
    /** Whether there is a letter at a point of the web, in metres. */
    near: (x, y, reach) => points.some((p, i) => i < points.length - 4 && hypot(p[0] - x, p[1] - y) < reach),
    /** What the browser has to do to the text, which is still there to be read and selected, to lay it over its outlines; `depth` is that of the web. */
    transform({ x, y, size, focal, turn }, depth, down) {
      const k = size / rest.size, a = qrot(turn, [1, 0, 0]), b = qrot(turn, [0, 1, 0]), hub = qrot(turn, [0, 0, depth]), f = focal, n = v => +v.toFixed(7)
      const left = x + hub[0] * size - (rest.x - corner[0]), top = y - hub[1] * size - (rest.y - corner[1]) + down
      return `translate(${left.toFixed(2)}px, ${top.toFixed(2)}px) matrix3d(${[k * a[0], -k * a[1], 0, (-k * a[2]) / f, -k * b[0], k * b[1], 0, (k * b[2]) / f, 0, 0, 1, 0, 0, 0, 0, 1].map(n)}) translate(${(-corner[0]).toFixed(2)}px, ${(-corner[1]).toFixed(2)}px)`
    },
  }
}
