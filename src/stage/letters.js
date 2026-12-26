import outlines from '../data/outlines.json'
import glyphs from '../data/glyphs.json'
import { hypot } from './math.js'

// The outlines of the hero title, the menu and the price lines (built by scripts/fonts.py),
// placed exactly over the text the browser has set.
const { unitsPerEm, lineTop } = glyphs.metrics

export const contents = element => { const range = document.createRange(); range.selectNodeContents(element); return range }

/** Where a run of text sits: left edge and baseline, relative to `box`, and its scale in px per font unit. */
export function place(range, box, element) {
  const line = range.getBoundingClientRect(), scale = parseFloat(getComputedStyle(element).fontSize) / unitsPerEm
  return { x: line.left - box.left, y: line.top - box.top + lineTop * scale, scale }
}

/** A contour as a dense polyline in px. */
function flatten(contour, { x, y, scale }) {
  const out = []
  let px = 0, py = 0
  for (const s of contour) {
    if (s.length === 2) { [px, py] = s; out.push([x + px * scale, y - py * scale]); continue }
    const [cx, cy, ex, ey] = s, n = Math.max(2, Math.ceil(hypot(cx - px, cy - py) + hypot(ex - cx, ey - cy)) * scale / 4)
    for (let i = 1; i <= n; i++) {
      const t = Math.min(1, i / n), a = (1 - t) * (1 - t), b = 2 * t * (1 - t), c = t * t
      out.push([x + (px * a + cx * b + ex * c) * scale, y - (py * a + cy * b + ey * c) * scale])
    }
    px = ex; py = ey
    out.push([x + px * scale, y - py * scale])
  }
  out.push(out[0])
  return out
}

/** Points along a polyline at an even gap. */
function dots(line, gap) {
  const out = []
  let next = 0, walked = 0
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1], [bx, by] = line[i], d = hypot(bx - ax, by - ay)
    for (; next <= walked + d && d; next += gap) { const t = (next - walked) / d; out.push([ax + (bx - ax) * t, ay + (by - ay) * t]) }
    walked += d
  }
  return out
}

/**
 * Texts as strokes: [{ word, glyph, path, points }], in px from the corner of `box`: the contour with its corners, and points along it.
 * `ends[word]` are the first glyph and the place of an end that has an element of its own, and maybe a line.
 */
const strokes = (elements, glyphs, box, gap, ends = []) => elements.flatMap((element, word) => {
  const [first, begin] = ends[word] ?? [Infinity], start = place(contents(ends[word] ? element.firstChild : element), box, element)
  const end = ends[word] && place(contents(element.lastChild), box, element)
  if (end) end.x -= begin * end.scale
  return glyphs[word].flatMap((contours, glyph) => contours.map(contour => { const path = flatten(contour, glyph < first ? start : end); return { word, glyph, path, points: dots(path, gap) } }))
}).filter(s => s.points.length > 3)

export const titleStrokes = (words, box, gap) => (words.length === outlines.title.words.length ? strokes(words, outlines.title.outlines, box, gap) : [])

/** Lines of text, if the page still says what the outlines were made from. */
const lineStrokes = known => (lines, box, gap) => {
  const same = lines.length === known.length && lines.every((l, i) => l.textContent.toUpperCase() === known[i].text)
  return same ? strokes(lines, known.map(p => p.outlines), box, gap, known.map(p => p.price)) : []
}
export const priceStrokes = lineStrokes(outlines.prices), menuStrokes = lineStrokes(outlines.menu)
