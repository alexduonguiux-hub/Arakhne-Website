// The drawing behind the large glyph: its contour with every node and handle, shown while the
// pointer is on it, or from one tap to the next. scripts/fonts.py builds the contours.
import { onTap } from './tap.js'

const NS = 'http://www.w3.org/2000/svg'
const files = {}
const load = style => (files[style] ??= fetch(`${import.meta.env.BASE_URL}glyphs/${style}.json`).then(r => (r.ok ? r.json() : Promise.reject(r.status))).catch(() => { delete files[style] }))

/** Pen moves and points of an entry at a weight. */
function at(entry, weight) {
  if (entry.length > 2) return entry[{ 400: 0, 500: 1, 600: 2, 700: 3 }[weight]]
  const [ops, [regular, medium, bold, off]] = entry
  const move = { 400: () => 0, 500: i => medium[i], 600: i => Math.floor((medium[i] + bold[i]) / 2) + (off?.[i] ?? 0), 700: i => bold[i] }[weight]
  return [ops, regular.map((v, i) => v + move(i))]
}

export function createOutline(stage, order) {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', 'glyphs__outline')
  svg.setAttribute('aria-hidden', 'true')
  const [contour, handles, nodes, ends] = ['contour', 'handles', 'nodes', 'ends'].map(name => {
    const path = document.createElementNS(NS, 'path')
    path.setAttribute('class', name)
    svg.append(path)
    return path
  })
  stage.append(svg)
  let on = false, wanted = null, near = false

  async function render() {
    if (!on || !wanted) return
    const now = wanted, sheet = await load(now.style)
    if (now !== wanted || !on) return
    const entry = sheet?.[order.indexOf(now.glyph)]
    stage.classList.toggle('is-drawn', Boolean(entry))
    if (!entry) return
    const [ops, points] = at(entry, now.weight), box = stage.getBoundingClientRect(), x0 = now.letter.getBoundingClientRect().left - box.left, y0 = stage.querySelector('[data-base]').getBoundingClientRect().bottom - box.top - 0.5
    const px = i => [x0 + points[i * 2] * now.scale, y0 - points[i * 2 + 1] * now.scale].map(v => v.toFixed(2))
    const size = Math.max(4, Math.min(7, now.scale * 26)), out = { d: '', bars: '', squares: '', dots: '' }
    const square = ([x, y]) => { out.squares += `M${x - size / 2} ${y - size / 2}h${size}v${size}h${-size}z` }
    const handle = (from, to) => { out.bars += `M${from}L${to}`; out.dots += `M${to}m${-size * 0.36} 0a${size * 0.36} ${size * 0.36} 0 1 0 ${size * 0.72} 0a${size * 0.36} ${size * 0.36} 0 1 0 ${-size * 0.72} 0` }
    let i = 0, last = null, start = null
    for (const op of ops) {
      if (op === 'M') { if (last) out.d += 'Z'; start = last = px(i++); out.d += `M${last}`; square(last); continue }
      if (op === 'L') { const p = px(i++); out.d += `L${p}`; if (String(p) !== String(start)) square(p); last = p; continue }
      const a = px(i++), b = px(i++), end = px(i++)
      out.d += `C${a} ${b} ${end}`
      if (String(a) !== String(last)) handle(last, a)
      if (String(b) !== String(end)) handle(end, b)
      if (String(end) !== String(start)) square(end)
      last = end
    }
    contour.setAttribute('d', `${out.d}Z`); handles.setAttribute('d', out.bars); nodes.setAttribute('d', out.squares); ends.setAttribute('d', out.dots)
  }
  const turn = next => { on = next; if (on) render(); else stage.classList.remove('is-drawn') }
  stage.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') turn(true) })
  stage.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') turn(false) })
  // A tap turns it on and off again; not off while it is still on its way.
  const tapped = () => turn(!on || !stage.classList.contains('is-drawn'))
  onTap(stage, tapped)
  stage.addEventListener('click', e => { if (e.pointerType === 'pen') tapped() })
  // The drawings are fetched when the page gets near, so that they are there at the first touch.
  new IntersectionObserver(([{ isIntersecting }], me) => { if (isIntersecting) { near = true; me.disconnect(); load(wanted?.style ?? 'normal') } }, { rootMargin: '150% 0px' }).observe(stage)

  return {
    /** Tells which glyph is set, how, and at how many px per font unit; `letter` is its element. */
    draw(letter, { glyph, style, weight, scale }) { wanted = { letter, glyph, style, weight, scale }; if (near) load(style); render() },
  }
}
