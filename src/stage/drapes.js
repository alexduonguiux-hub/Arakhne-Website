import spots from '../data/cobwebs.json'
import outlines from '../data/outlines.json'
import { createCobweb } from './cobweb.js'
import { place } from './letters.js'
import { clamp, floor, lerp, max, min } from './math.js'

// The poster's kind of cobweb, scattered over a few letters of the headlines. Each hangs from
// the letters themselves: src/data/cobwebs.json says where, in ems from the first letter's
// origin, y upwards. Silk is dark on the page and pale where it crosses a letter.
const METRES = 0.16 // of net to one em
const AROUND = [0.1, 0.12, 0.26] // room for silk that strays: at the sides, above, below

/** The run of characters `text` inside an element, if it is set on one line. */
function find(element, text) {
  const walk = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  for (let node; (node = walk.nextNode());) {
    const from = node.data.toUpperCase().indexOf(text)
    if (from < 0) continue
    const range = document.createRange()
    range.setStart(node, from); range.setEnd(node, from + text.length)
    const tops = [...range.getClientRects()].map(r => r.top)
    return max(...tops) - min(...tops) < 2 ? range : null
  }
  return null
}

const blend = (a, b, t) => { const p = a.match(/\d+/g), q = b.match(/\d+/g); return `rgb(${p.map((v, k) => Math.round(lerp(+v, +q[k], t))).join(' ')})` }

/** `words` are the words of the hero title, whose cobwebs are spun along with them. */
export function createDrapes(words) {
  const drapes = spots.flatMap((spot, n) => {
    const home = document.querySelector(spot.in)
    if (!home) return []
    const points = spot.sheets.flatMap(s => [...s.a, ...s.b]), xs = points.map(p => p[0]), ys = points.map(p => p[1])
    const box = { left: min(...xs) - AROUND[0], right: max(...xs) + AROUND[0], top: max(...ys) + AROUND[1], bottom: min(...ys) - AROUND[2] }
    const middle = [(box.left + box.right) / 2, (box.top + box.bottom) / 2], down = ([x, y]) => [x, -y]
    const cobweb = createCobweb({
      width: METRES, left: -middle[0] * METRES, top: -middle[1] * METRES,
      sheets: spot.sheets.map(s => ({ ...s, a: s.a.map(down), b: s.b.map(down), pull: down(s.pull) })),
    })
    const canvas = document.createElement('canvas')
    canvas.className = 'cobweb'
    canvas.setAttribute('aria-hidden', 'true')
    home.append(canvas)
    const drape = { spot, home, canvas, cobweb, box, middle, letters: outlines.cobwebs[n], em: 0, word: -1, spun: 1, on: false, visible: false, stale: true, colours: '' }
    new IntersectionObserver(([e]) => { drape.visible = e.isIntersecting }, { rootMargin: '10% 0px' }).observe(canvas)
    return [drape]
  })
  let dpr = 1, wind = 0, tick = 0, inHand = null

  const seen = d => d.on && d.visible
  /** A point of the screen in the metres of a cobweb. */
  const local = (d, x, y) => {
    const r = d.canvas.getBoundingClientRect(), size = d.em / METRES
    return [(x - r.left - d.x) / size, (d.y - (y - r.top)) / size]
  }

  function letters(d) {
    const path = new Path2D(), k = (d.em / outlines.unitsPerEm) * dpr, x0 = d.x * dpr - d.middle[0] * d.em * dpr, y0 = d.y * dpr + d.middle[1] * d.em * dpr
    for (const contour of d.letters.flat()) {
      contour.forEach((s, i) => {
        const p = s.map((v, j) => (j % 2 ? y0 - v * k : x0 + v * k))
        if (!i) path.moveTo(...p)
        else if (p.length === 2) path.lineTo(...p)
        else path.quadraticCurveTo(...p)
      })
      path.closePath()
    }
    return path
  }

  return {
    layout(ratio) {
      dpr = ratio
      for (const d of drapes) {
        const range = find(d.home, d.spot.text), { canvas, box } = d
        d.on = Boolean(range)
        canvas.hidden = !range
        if (!range) continue
        const at = place(range, d.home.getBoundingClientRect(), d.home), em = (d.em = at.scale * outlines.unitsPerEm)
        const left = at.x + box.left * em, top = at.y - box.top * em, x = Math.floor(left), y = Math.floor(top)
        const width = Math.ceil((box.right - box.left) * em) + 1, height = Math.ceil((box.top - box.bottom) * em) + 1
        canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
        Object.assign(canvas.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
        // The middle of the net on this canvas.
        d.x = left - x + (d.middle[0] - box.left) * em; d.y = top - y + (box.top - d.middle[1]) * em
        d.left = x; d.top = y
        d.word = words.indexOf(range.startContainer.parentNode)
        d.shape = letters(d)
        d.stale = true
      }
    },
    /** The stout threads over the hero title, in px from its corner, for the strands that lay them. */
    trims() {
      return drapes.filter(d => d.on && d.word >= 0).flatMap(d => d.cobweb.cables.map(({ points, ...when }) => {
        const size = d.em / METRES, line = points.map(([x, y]) => [d.left + d.x + x * size, d.top + d.y - y * size]), last = line.length - 1
        return { ...when, word: d.word, points: Array.from({ length: 61 }, (_, i) => { const u = (i / 60) * last, k = min(last - 1, floor(u)); return [0, 1].map(c => lerp(line[k][c], line[k + 1][c], u - k)) }) }
      }))
    },
    pick(x, y, reach, take) {
      for (const d of drapes) {
        if (!seen(d)) continue
        const size = d.em / METRES, hit = d.cobweb.nearest(...local(d, x, y), reach / size)
        if (!hit) continue
        if (take) { d.cobweb.motion.take(hit); inHand = d }
        return { on: 'silk', pull: (dx, dy) => d.cobweb.motion.pull(dx / size, -dy / size), release: () => { d.cobweb.motion.release(); inHand = null } }
      }
      return null
    },
    /** `moved` is how far the page has scrolled since the last frame, in px; `made` tells how far a word of the title is, while it is being spun. */
    step(dt, { moved, ink, paper, still, made }) {
      const colours = ink + paper
      wind += ((dt && !still ? clamp(moved / dt / 900, -1.6, 1.6) : 0) - wind) * min(1, dt * 12)
      tick++
      for (const [n, d] of drapes.entries()) {
        const { motion } = d.cobweb
        if (seen(d) && Math.abs(wind) > 0.04) motion.kick(0, 0, (Math.random() - 0.5) * 0.5 * Math.abs(wind) * dt * 10, wind * dt * (1.6 + 1.2 * Math.random()), 0.3)
        const making = d.word < 0 ? null : made?.(d.word), before = d.spun
        d.spun = making ? making.spun : min(1, d.spun + dt * 3)
        d.stale ||= motion.awake || colours !== d.colours || d.spun !== before || (making && making.filled < 1)
        motion.step(dt)
        // Silk drifts slowly: every other frame will do, and the cobwebs take turns.
        if (!seen(d) || !d.stale || ((motion.awake || making) && d !== inHand && (tick + n) % 2)) continue
        d.stale = false; d.colours = colours
        const ctx = d.canvas.getContext('2d'), size = d.em * dpr
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, d.canvas.width, d.canvas.height)
        d.cobweb.draw(ctx, { x: d.x * dpr, y: d.y * dpr, size: size / METRES, unit: clamp(d.em / 150, 0.62, 1.3) * dpr, haze: size / 420, dust: 0.66, ink, shape: d.shape, spun: d.spun,
          // Until its word has filled in, all of the silk lies on the bare page.
          paper: making && making.filled < 1 ? blend(ink, paper, making.filled) : paper })
      }
    },
  }
}
