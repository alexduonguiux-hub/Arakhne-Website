import { createCobweb } from '../src/stage/cobweb.js'
import { clamp, floor, hypot, max, min, ramp } from '../src/stage/math.js'
import { createTitle } from '../src/stage/title.js'
import { createWisps } from '../src/stage/wisps.js'
import siteOutlines from '../src/data/outlines.json'
import { deep, web } from './spider.js'

// The silk of the site as line art. There it is drawn on a graphics card and on canvases, here the same
// threads become SVG paths, which stay hair-fine and sharp in the PDF at any size.
const NS = 'http://www.w3.org/2000/svg', UNITS = 2000, LINE_TOP = 2120
let ids = 0
export const node = (name, attributes = {}, ...children) => {
  const element = document.createElementNS(NS, name)
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value)
  element.append(...children)
  return element
}
/** A drawing as large as its page. */
export const sheet = (page, name = 'silk') => page.appendChild(node('svg', { class: name, viewBox: `0 0 ${page.offsetWidth} ${page.offsetHeight}` }))

const px = v => String(Math.round(v * 20) / 20)

/** Threads that come in any order, put together by weight and strength, so that there are few paths. */
function bundle() {
  const paths = new Map()
  return {
    add(points, wide, alpha) {
      if (alpha < 0.012 || points.length < 2) return
      const key = `${Math.round(wide * 8) / 8}|${Math.round(alpha * 40) / 40 || 0.0125}`
      if (!paths.has(key)) paths.set(key, [])
      paths.get(key).push(points.map(([x, y], i) => `${i ? (i === 1 ? 'L' : ' ') : 'M'}${px(x)} ${px(y)}`).join(''))
    },
    into(group) { for (const [key, d] of paths) { const [wide, alpha] = key.split('|'); group.append(node('path', { d: d.join(''), 'stroke-width': wide, 'stroke-opacity': alpha })) } },
  }
}

/** The runs of points that belong together in what strands.js keeps. */
function* runsOf({ points, joins }, from = 0, to = joins.length) {
  let run = null
  for (let k = from; k < to; k += 6) {
    const i = joins[k] >> 1
    if (run && run.at(-1) === i) run.push(i + 1)
    else { if (run) yield run; run = [i, i + 1] }
  }
  if (run) yield run
}

const FOCAL = 1.72, NEAR = 1 - deep / FOCAL // the web lies a little behind her, and is seen so much smaller
/** Where a place in web metres is on the page. */
export const seat = ({ x, y, size }) => ([u, v]) => [x + (u * size) / NEAR, y - (v * size) / NEAR]

/**
 * The web, its hub at x, y and `size` px to the metre. `edge` is over how much of the page it thins out
 * (sides, top, bottom, what is left there); `laid` is how it is drawn aside where text is tied to it.
 */
export function drawWeb(svg, { x, y, size, alpha, ink = 'currentColor', edge = [0.001, 0.001, 0.001, 1], laid, hole }) {
  const { width: W, height: H } = svg.viewBox.baseVal, place = seat({ x, y, size }), { strands, seats } = web, threads = bundle(), thick = clamp(size / 2000, 0.72, 1.5)
  const thin = ([a, b]) => edge[3] + (1 - edge[3]) * ramp(min(a, W - a) / W, 0, edge[0]) * ramp(b / H, 0, edge[1]) * ramp((H - b) / H, 0, edge[2])
  const at = i => place([seats[i][0] + (laid?.[i * 6] ?? 0), seats[i][1] + (laid?.[i * 6 + 1] ?? 0)])
  for (const run of runsOf(strands)) for (let i = 0; i < run.length - 1; i += 6) {
    const piece = run.slice(i, i + 7), line = piece.map(at)
    if (line.every(([a, b]) => a < -20 || a > W + 20 || b < -20 || b > H + 20)) continue
    const middle = piece[piece.length >> 1], fade = laid?.[middle * 6 + 2] ?? 0
    threads.add(line, strands.place[middle * 8 + 3] * thick, strands.course[middle * 6 + 2] * alpha * thin(line[line.length >> 1]) * (1 - fade))
  }
  const group = node('g', { fill: 'none', stroke: ink, ...(hole ? { 'clip-path': `url(#${hole})` } : {}) })
  threads.into(group); svg.append(group)
  return group
}

/** The outlines of a big line, as fonts.py has read them, where the browser has set it: an SVG path in px of the page. */
export function shapeOf(element, page) {
  const { glyphs } = outlines[element.dataset.line], range = document.createRange()
  range.selectNodeContents(element)
  const box = page.getBoundingClientRect(), line = range.getBoundingClientRect(), k = parseFloat(getComputedStyle(element).fontSize) / UNITS
  const x = line.left - box.left, y = line.top - box.top + LINE_TOP * k, em = k * UNITS
  return { x, y, em, d: trace(glyphs, x, y, k) }
}
export const trace = (glyphs, x, y, k) => glyphs.flatMap(([, , contours]) => contours.map(c => c.map((p, i) => `${i ? (p.length > 2 ? 'Q' : 'L') : 'M'}${p.map((v, j) => px(j % 2 ? y - v * k : x + v * k)).join(' ')}`).join('') + 'Z')).join('')
let outlines = {}
export const know = data => { outlines = data }
export const outline = name => outlines[name].glyphs

/** Something for cobweb.js and wisps.js to draw on, that keeps what they draw. Its `sides` are what lies on the letters and what lies beside them. */
function recorder(width, height) {
  let d = '', dot = '', side = 0
  const sides = [new Map(), new Map()], put = (kind, path, wide) => { const key = `${kind}|${wide}|${Math.round(ctx.globalAlpha * 50) / 50}`, m = sides[side]; if (!m.has(key)) m.set(key, []); m.get(key).push(path) }
  const ctx = {
    canvas: { width, height }, globalAlpha: 1, lineWidth: 1,
    save() {}, restore() {}, clip(_, rule) { side = rule === 'evenodd' ? 1 : 0 },
    beginPath() { d = dot = '' }, moveTo(x, y) { d += `M${px(x)} ${px(y)}` }, lineTo(x, y) { d += `L${px(x)} ${px(y)}` }, quadraticCurveTo(a, b, x, y) { d += `Q${px(a)} ${px(b)} ${px(x)} ${px(y)}` },
    arc(x, y, r) { dot += `M${px(x - r)} ${px(y)}a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)} 0a${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)} 0` },
    stroke() { if (d) put('line', d, Math.round(ctx.lineWidth * 20) / 20) }, fill(shape) { if (!shape && dot) put('dot', dot, 0) },
  }
  return { ctx, sides, both() { sides[0].forEach((v, k) => { if (!sides[1].has(k)) sides[1].set(k, v) }) } }
}
function emit(group, side, soft) {
  for (const [key, paths] of side) {
    const [kind, wide, alpha] = key.split('|')
    if (alpha <= 0) continue
    // Haze has to build up stroke by stroke; all else can share a path.
    for (const d of soft(+wide) ? paths : [paths.join('')]) group.append(node('path', kind === 'dot' ? { d, fill: group.getAttribute('stroke'), stroke: 'none', 'fill-opacity': alpha } : { d, 'stroke-width': wide, 'stroke-opacity': alpha }))
  }
}

const METRES = 0.16, WIDTH = 2.2 // of net to one em, and ems to what a poster width is for the loose threads (drapes.js)
/** What has come loose from a cobweb and hangs from it. */
function tatters(cobweb, sheets) {
  let seed = 0
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return sheets.flatMap(({ dense, seed: own }, n) => {
    seed = own * 7919
    const tie = (s, t) => { const at = cobweb.hook(n, s, t); return () => { const [x, y] = at(); return [x / METRES / WIDTH, -y / METRES / WIDTH] } }
    const off = () => (random() - 0.5) * 0.4, from = 0.14 + 0.2 * random(), wide = 0.4 + 0.14 * random()
    const threads = Array.from({ length: dense > 0.5 ? 5 : 2 }, (_, i) => { const place = tie(i % 2 ? 0.35 + 0.65 * random() : 1, i % 2 ? floor(random() * 2) : 0.12 + 0.76 * random()); return { tie: () => place, ribs: 1, long: 0.12 + 0.2 * random(), off: off() } })
    return dense > 0.5 ? [{ tie: u => tie(0.97, from + wide * u), ribs: 6, long: 0.18 + 0.08 * random(), off: off() * 0.7 }, ...threads] : threads
  })
}

/**
 * An old cobweb on a big line: `sheets` as in src/data/cobwebs.json, in ems from the first letter's origin,
 * y upwards. Dark on the page and pale where it crosses a letter; `shape` is all the letters it may cross.
 */
export function drape(svg, { x, y, em }, sheets, shape, { ink, paper, bite = 1.35, loose = true, strength = 1 }) {
  const { width: W, height: H } = svg.viewBox.baseVal, down = ([a, b]) => [a, -b], id = `cut${++ids}`
  const cobweb = createCobweb({ width: METRES, left: 0, top: 0, sheets: sheets.map(s => ({ ...s, a: s.a.map(down), b: s.b.map(down), pull: down(s.pull) })) })
  const unit = clamp(em / 210, 0.7, 1.5), on = recorder(W, H), look = { x, y, unit, dust: 0.62, ink, paper, shape }
  cobweb.draw(on.ctx, { ...look, size: em / METRES, haze: em / 420, bite })
  svg.append(node('defs', {}, node('clipPath', { id: `${id}in` }, node('path', { d: shape })), node('clipPath', { id: `${id}out` }, node('path', { d: `M0 0H${W}V${H}H0Z${shape}`, 'clip-rule': 'evenodd' }))))
  const sides = [[paper, 'in'], [ink, 'out']].map(([colour, where]) => svg.appendChild(node('g', { fill: 'none', stroke: colour, opacity: strength, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'clip-path': `url(#${id}${where})` })))
  sides.forEach((group, i) => emit(group, on.sides[i], wide => wide > 5 * (em / 420)))
  if (!loose) return
  const veil = recorder(W, H)
  createWisps(tatters(cobweb, sheets), 1 + sheets[0].seed).draw(veil.ctx, { ...look, size: em * WIDTH })
  sides.forEach(group => emit(group, veil.sides[0], wide => wide > 5))
}

/** A cobweb that belongs to the page rather than to a line: `width` px wide, its places in shares of that. */
export function hangOver(svg, sheets, width, shape, look) {
  drape(svg, { x: 0, y: 0, em: width }, sheets.map(s => ({ ...s, a: s.a.map(([x, y]) => [x, -y]), b: s.b.map(([x, y]) => [x, -y]), pull: [s.pull[0], -s.pull[1]] })), shape, { loose: false, ...look })
}

/**
 * A big line woven into the web (weave.js on the site, there for the title of the first screen): the web
 * goes round its letters, and is tied to them. The letters are exact, and left open: silk alone draws them.
 */
export function weaveIn(svg, element, page, plate, { alpha, ink, edge, strong = 1 }) {
  const { text, glyphs } = outlines[element.dataset.line], { d } = shapeOf(element, page), box = page.getBoundingClientRect(), kept = {}
  siteOutlines.title.words = [text]; siteOutlines.title.outlines = [glyphs.map(([, , contours]) => contours)]
  const title = createTitle({ web, words: [element], full: true, renderer: { most: 1e6, setWeave(laid) { kept.laid = laid }, setScript(_, threads, parts) { Object.assign(kept, { threads }, parts) } } })
  title.layout({ left: box.left, top: box.top, width: box.width, height: box.height }, 0, plate, parseFloat(getComputedStyle(element).fontSize), [])
  const { width: W, height: H } = svg.viewBox.baseVal, id = `hole${++ids}`
  svg.append(node('defs', {}, node('clipPath', { id }, node('path', { d: `M0 0H${W}V${H}H0Z${d}`, 'clip-rule': 'evenodd' }))))
  // The title lies flat on the page, so the web is drawn at the size it was tied at.
  const flat = { ...plate, size: plate.size * NEAR }
  drawWeb(svg, { ...flat, alpha, ink, edge, laid: kept.laid, hole: id })
  const { threads, under } = kept, place = seat(flat)
  for (const [from, to, hole] of [[0, under, id], [under, threads.joins.length, null]]) {
    const lines = bundle()
    for (const run of runsOf(threads, from, to)) for (let i = 0; i < run.length - 1; i += 8) {
      const piece = run.slice(i, i + 9), middle = piece[piece.length >> 1]
      lines.add(piece.map(n => place([threads.points[n][0] + threads.laid[n * 6], threads.points[n][1] + threads.laid[n * 6 + 1]])), threads.place[middle * 8 + 3], min(1, threads.course[middle * 6 + 2] * strong))
    }
    const group = node('g', { fill: 'none', stroke: ink, 'stroke-linecap': 'round', ...(hole ? { 'clip-path': `url(#${hole})` } : {}) })
    lines.into(group); svg.append(group)
  }
}

/** A single thread: a stout one, and a finer one that winds about it. */
export function drawThread(svg, [ax, ay], [bx, by], { ink, alpha = 1, sag = 0, wide = 1.1 }) {
  const long = hypot(bx - ax, by - ay), n = max(8, Math.round(long / 24)), group = node('g', { fill: 'none', stroke: ink, 'stroke-linecap': 'round' })
  for (const [stray, much, width] of [[0, 0.85, 1], [1.5, 0.45, 0.45]]) {
    const points = Array.from({ length: n + 1 }, (_, i) => { const u = i / n, off = stray * Math.sin(u * long * 0.021) * Math.sin(u * long * 0.0047 + 1); return [ax + (bx - ax) * u - ((by - ay) / long) * off, ay + (by - ay) * u + ((bx - ax) / long) * off + sag * 4 * u * (1 - u)] })
    group.append(node('path', { d: points.map((p, i) => `${i ? 'L' : 'M'}${p.map(px).join(' ')}`).join(''), 'stroke-width': width * wide, 'stroke-opacity': much * alpha }))
  }
  svg.append(group)
}
