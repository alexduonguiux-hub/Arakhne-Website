import { hypot, max, min } from './math.js'

// All silk is drawn as threads: ribbons a pixel or so wide that keep their width at any size and
// angle. Here their courses are turned into what the shaders in renderer.js widen into ribbons.

/** A smooth curve through `points`, with a point every `gap` or so. */
export function curve(points, gap) {
  const out = [], last = points.length - 1
  for (let i = 0; i < last; i++) {
    const [a, b, c, d] = [points[max(0, i - 1)], points[i], points[i + 1], points[min(last, i + 2)]], n = max(1, Math.round(hypot(c[0] - b[0], c[1] - b[1]) / gap))
    for (let j = 0; j < n; j++) {
      const t = j / n, u = t * t, v = u * t
      out.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * v)))
    }
  }
  out.push(points[last].slice(0, 2))
  return out
}

/** The way a course has at point `i`. */
const heading = (points, i) => {
  const a = points[max(0, i - 1)], b = points[min(points.length - 1, i + 1)], long = hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
}

/** Threads that are laid out once. Every point of theirs becomes two corners, one on each side. */
export function createStrands() {
  const place = [], course = [], tags = [], laid = [], joins = [], points = []
  return {
    place, course, tags, laid, joins, points,
    /** `wide` in px, `alpha`, two numbers for the shader (`tag`), and where it is drawn to once it is `laid`: each a value, or a function of the point's number. A `bare` one is only its points. */
    add(line, { wide = 1, alpha = 1, tag = [0, 0], pull = [0, 0], bare = false }) {
      const of = (v, i) => (typeof v === 'function' ? v(i) : v), first = points.length
      line.forEach((p, i) => {
        const [x, y] = heading(line, i), w = of(wide, i), a = of(alpha, i), t = of(tag, i), l = of(pull, i), k = points.length * 2
        points.push(p)
        for (const side of [-1, 1]) { place.push(p[0], p[1], side, w); course.push(x, y, a); tags.push(t[0], t[1]); laid.push(l[0], l[1], 0) }
        if (i && !bare) joins.push(k - 2, k - 1, k, k, k - 1, k + 1)
      })
      return first
    },
  }
}

/** Threads that are different in every picture, in px of the screen, as one strip. */
export function createStrip() {
  const at = [], way = []
  return {
    at, way,
    /** `points` are [x, y, alpha]. */
    add(points, wide) {
      points.forEach((p, i) => {
        const [x, y] = heading(points, i)
        for (const side of [-1, 1]) {
          // Nothing is drawn between the end of one thread and the beginning of the next.
          if (!i && side < 0 && at.length) { at.push(...at.slice(-4)); way.push(...way.slice(-2)); at.push(p[0], p[1], side * wide, 0); way.push(x, y) }
          at.push(p[0], p[1], side * wide, p[2]); way.push(x, y)
        }
      })
    },
  }
}
