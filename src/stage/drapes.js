import spots from '../data/cobwebs.json'
import outlines from '../data/outlines.json'
import { createCobweb } from './cobweb.js'
import { contents, place } from './letters.js'
import { clamp, floor, lerp, max, min, PI } from './math.js'
import { createWisps } from './wisps.js'

// The poster's kind of cobweb, scattered over a few letters of the headlines. Each hangs from
// the letters themselves: src/data/cobwebs.json says where, in ems from the first letter's
// origin, y upwards. Torn veils and loose threads hang from it and blow about as the page
// scrolls, like the ones on the poster. Silk is dark on the page and pale where it crosses a letter;
// on the menu it is the other way round.
const METRES = 0.16 // of net to one em
const WIDTH = 2.2 // ems to what a poster width is for the veils
const AROUND = [0.62, 0.95, 1.2] // room for silk that blows about: at the sides, above, below
const NIGHT = { ink: 'rgb(237 235 230)', paper: 'rgb(18 18 18)', bite: 0.8 } // --cream and --night, on the menu; its links stay easy to read
const SLANT = Math.tan(PI / 15) // of the italic

/** What has come loose from sheet `n`: a veil from the free edge of a dense one, and single threads. */
function tatters(cobweb, sheets) {
  let seed = 0
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  return sheets.flatMap(({ dense, seed: own }, n) => {
    seed = own * 7919
    const tie = (s, t) => { const at = cobweb.hook(n, s, t); return () => { const [x, y] = at(); return [x / METRES / WIDTH, -y / METRES / WIDTH] } }
    const off = () => (random() - 0.5) * 0.5, from = 0.14 + 0.2 * random(), wide = 0.4 + 0.14 * random()
    const threads = Array.from({ length: dense > 0.5 ? 6 : 3 }, (_, i) => {
      // Some from the letters the sheet is tied to, some from its free edge.
      const s = i % 2 ? 0.35 + 0.65 * random() : 1, t = i % 2 ? floor(random() * 2) : 0.12 + 0.76 * random(), place = tie(s, t)
      return { tie: () => place, ribs: 1, long: 0.26 + 0.28 * random(), off: off() }
    })
    return dense > 0.5 ? [{ tie: u => tie(0.97, from + wide * u), ribs: 6, long: 0.32 + 0.1 * random(), off: off() * 0.7 }, ...threads] : threads
  })
}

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
  const nav = document.querySelector('.menu nav'), links = [...nav.querySelectorAll('a')]
  const same = links.every((a, i) => a.textContent.toUpperCase() === outlines.menu[i]?.text)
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
    const wisps = createWisps(tatters(cobweb, spot.sheets), 1 + n * 977)
    // Two layers: the sheets, which seldom move, and over them the loose veils, which always do.
    const canvas = document.createElement('div'), [sheet, veil] = [0, 1].map(() => canvas.appendChild(document.createElement('canvas')))
    canvas.className = 'cobweb'
    canvas.setAttribute('aria-hidden', 'true')
    // On the menu each comes after its link, and fades with it.
    if (home === nav) links.find(a => a.textContent.toUpperCase() === spot.text)?.after(canvas)
    else home.append(canvas)
    const drape = { spot, home, canvas, sheet, veil, cobweb, wisps, box, middle, at: [0, 0], drawn: 0, em: 0, word: -1, spun: 1, on: false, visible: false, stale: true, colours: '', topAt: null }
    // Several reports may come at once; the last one holds.
    new IntersectionObserver(seen => { drape.visible = seen.at(-1).isIntersecting; drape.topAt = null }, { rootMargin: '10% 0px' }).observe(canvas)
    return [drape]
  })
  let dpr = 1, wind = 0, tick = 0, inHand = null, slanted = -1

  const seen = d => d.on && d.visible
  /** A point of the screen in the metres of a cobweb. */
  const local = (d, x, y) => {
    const r = d.canvas.getBoundingClientRect(), size = d.em / METRES, k = d.canvas.offsetWidth / (r.width || 1) // the hero title is seen at an angle
    return [((x - r.left) * k - d.x) / size, (d.y - (y - r.top) * k) / size]
  }

  /** All that is set in a headline, line by line: [{ x, y, scale, glyphs, start }], in px from its corner. */
  function lines(home) {
    const box = home.getBoundingClientRect(), out = []
    if (home === nav) return same ? links.map((a, i) => ({ ...place(contents(a), box, home), start: 0, glyphs: outlines.menu[i][i === slanted ? 'slanted' : 'outlines'].map(contours => [0, 0, contours]) })) : out
    if (home.contains(words[0])) {
      words.forEach((word, i) => out.push({ ...place(contents(word), box, home), start: 0, glyphs: outlines.title.outlines[i].map(contours => [0, 0, contours]) }))
      return out
    }
    const known = outlines.headlines.find(h => home.matches(h.in)), walk = document.createTreeWalker(home, NodeFilter.SHOW_TEXT)
    let n = 0
    for (let node; (node = walk.nextNode());) for (const { 0: word, index } of node.data.matchAll(/\S+/g)) {
      if (word.toUpperCase() !== known?.words[n]) return [] // the text is not the one the outlines were made from
      const glyphs = known.outlines[n++], run = (from, to) => { const range = document.createRange(); range.setStart(node, index + from); range.setEnd(node, index + to); return range }
      const top = i => run(i, i + 1).getBoundingClientRect().top
      // A long word may be broken over several lines.
      for (let from = 0, to; from < word.length; from = to) {
        for (to = from + 1; to < word.length && Math.abs(top(to) - top(from)) < 2;) to++
        const mine = glyphs.filter(([c]) => c >= from && c < to)
        if (mine.length) out.push({ ...place(run(from, to), box, home), start: mine[0][1], glyphs: mine })
      }
    }
    return out
  }

  /** Every letter that this cobweb's silk may cross, as a path on its canvas. */
  function letters(d, set) {
    const path = new Path2D()
    for (const { x, y, scale, start, glyphs } of set) for (const [, , contours] of glyphs) {
      const px = v => (x + (v - start) * scale - d.left) * dpr, py = v => (y - v * scale - d.top) * dpr, placed = contours.map(c => c.map(s => s.map((v, j) => (j % 2 ? py(v) : px(v)))))
      const xs = placed.flat().map(s => s.at(-2)), ys = placed.flat().map(s => s.at(-1))
      if (max(...xs) < 0 || min(...xs) > d.veil.width || max(...ys) < 0 || min(...ys) > d.veil.height) continue
      for (const contour of placed) {
        contour.forEach((p, i) => { if (!i) path.moveTo(...p); else if (p.length === 2) path.lineTo(...p); else path.quadraticCurveTo(...p) })
        path.closePath()
      }
    }
    return path
  }

  /** How far a point of a link, in ems, moves when the link turns italic. */
  function slant(link) {
    const middles = ['outlines', 'slanted'].map(k => outlines.menu[link][k].map(glyph => { const xs = glyph.flat().map(s => s.at(-2)); return (min(...xs) + max(...xs)) / 2 / outlines.unitsPerEm }))
    return (x, y) => {
      const [from, to] = middles, last = from.length - 1
      let i = 0
      while (i < last - 1 && from[i + 1] < x) i++
      const t = last ? clamp((x - from[i]) / (from[i + 1] - from[i])) : 0
      return lerp(to[i] - from[i], last ? to[i + 1] - from[i + 1] : 0, t) + SLANT * (y - 0.35)
    }
  }

  /** The link under the pointer is set in italic, and what hangs on it is dragged along. */
  function follow(still) {
    const now = links.findIndex(a => getComputedStyle(a).fontStyle === 'italic')
    if (now === slanted) return
    slanted = now
    const set = lines(nav)
    for (const d of drapes) {
      if (d.home !== nav || !d.on) continue
      d.shape = letters(d, set); d.stale = true
      const leans = d.word === now
      if (leans === d.leans) continue
      d.leans = leans
      const by = leans ? slant(now) : () => 0
      d.cobweb.motion.shift(d.cobweb.nodes.map(([x, y]) => [by(x / METRES + d.middle[0], y / METRES + d.middle[1]) * METRES, 0]))
      if (still) d.cobweb.motion.rest()
    }
  }

  return {
    /** The menu, for its cobwebs: they are laid out and spun when it is opened. */
    nav,
    /** Hangs them where the text is now; with `only`, those of one element. */
    layout(ratio, only) {
      dpr = ratio
      const set = new Map()
      if (nav.offsetWidth) slanted = links.findIndex(a => getComputedStyle(a).fontStyle === 'italic')
      for (const d of drapes) {
        if (only && d.home !== only) continue
        const range = d.home.getClientRects().length ? find(d.home, d.spot.text) : null, { canvas, box } = d
        d.on = Boolean(range)
        canvas.hidden = !range
        if (!range) continue
        const at = place(range, d.home.getBoundingClientRect(), d.home), em = (d.em = at.scale * outlines.unitsPerEm)
        const left = at.x + box.left * em, top = at.y - box.top * em, x = Math.floor(left), y = Math.floor(top)
        const width = Math.ceil((box.right - box.left) * em) + 1, height = Math.ceil((box.top - box.bottom) * em) + 1
        d.veil.width = d.sheet.width = Math.round(width * dpr); d.veil.height = d.sheet.height = Math.round(height * dpr)
        Object.assign(canvas.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
        // The middle of the net on this canvas.
        d.x = left - x + (d.middle[0] - box.left) * em; d.y = top - y + (box.top - d.middle[1]) * em
        d.left = x; d.top = y
        d.word = (d.home === nav ? links : words).indexOf(range.startContainer.parentNode)
        if (!set.has(d.home)) set.set(d.home, lines(d.home))
        d.shape = letters(d, set.get(d.home))
        d.stale = true; d.topAt = null; d.drawn = 0
      }
    },
    /** The stout threads over the hero title, or the menu, in px from its corner, for the strands that lay them. */
    trims(home) {
      return drapes.filter(d => d.on && d.word >= 0 && (home === nav) === (d.home === nav)).flatMap(d => d.cobweb.cables.map(({ points, ...when }) => {
        const size = d.em / METRES, line = points.map(([x, y]) => [d.left + d.x + x * size, d.top + d.y - y * size]), last = line.length - 1
        return { ...when, word: d.word, points: Array.from({ length: 61 }, (_, i) => { const u = (i / 60) * last, k = min(last - 1, floor(u)); return [0, 1].map(c => lerp(line[k][c], line[k + 1][c], u - k)) }) }
      }))
    },
    pick(x, y, reach, take, home) {
      for (const d of drapes) {
        if (!seen(d) || (home === nav) !== (d.home === nav) || d.spun < 1) continue
        const size = d.em / METRES, hit = d.cobweb.nearest(...local(d, x, y), reach / size)
        if (!hit) continue
        if (take) { d.cobweb.motion.take(hit); inHand = d }
        return { on: 'silk', pull: (dx, dy) => d.cobweb.motion.pull(dx / size, -dy / size), release: () => { d.cobweb.motion.release(); inHand = null } }
      }
      return null
    },
    /** Where they are on the screen. Asked before the frame changes anything on the page, when the browser still knows. */
    look() { for (const d of drapes) if (seen(d)) { const { left, top } = d.canvas.getBoundingClientRect(); d.at = [left, top] } },
    /** Lets veils that nobody has seen yet hang for a while; true once all of them have. */
    settle(rounds) { return drapes.every(d => d.wisps.settle(0) || (d.wisps.settle(rounds), false)) },
    /** `moved` is how far the page has scrolled since the last frame, in px; `made` and `linked` tell how far a word of the title, or of the menu, is, while it is being spun. */
    step(dt, { moved, still, made, linked, ...ground }) {
      wind += ((dt && !still ? clamp(moved / dt / 900, -1.6, 1.6) : 0) - wind) * min(1, dt * 12)
      tick++
      if (drapes.some(d => d.home === nav && seen(d))) follow(still)
      for (const [n, d] of drapes.entries()) {
        const { motion } = d.cobweb, shown = seen(d), { ink, paper, bite } = d.home === nav ? NIGHT : ground, colours = ink + paper
        if (shown && Math.abs(wind) > 0.04) motion.kick(0, 0, (Math.random() - 0.5) * 0.5 * Math.abs(wind) * dt * 10, wind * dt * (1.6 + 1.2 * Math.random()), 0.3)
        const making = d.word < 0 ? null : (d.home === nav ? linked : made)?.(d.word), before = d.spun
        d.spun = making ? making.spun : min(1, d.spun + dt * 3)
        d.stale ||= motion.awake || colours !== d.colours || d.spun !== before || (making && making.filled < 1)
        motion.step(dt)
        if (!shown) continue
        // The veils are pulled through the air by the scroll.
        const [left, top] = d.at, aside = d.topAt == null ? 0 : left - d.leftAt, far = d.topAt == null || Math.abs(top - d.topAt) > 900 ? 0 : top - d.topAt
        d.topAt = top; d.leftAt = left
        // Pushed along with its line, it trails behind.
        if (aside && !still && d !== inHand && d.home !== nav) motion.kick(0, 0, clamp((-aside / d.em) * METRES, -0.05, 0.05), 0, 0.3)
        const airy = !still && dt > 0 && d.wisps.step(dt, -far / dt / max(300, d.em * WIDTH))
        // Every other frame will do, and the cobwebs take turns; in still air silk drifts so slowly that every fourth is plenty.
        const idle = !d.stale && !airy
        if (idle && still) continue
        if (d !== inHand && (motion.awake || making || idle || airy) && (idle ? tick % 4 : (tick + n) % 2)) continue
        const x = d.x * dpr, y = d.y * dpr, size = d.em * dpr, { width, height } = d.veil
        const look = { x, y, unit: clamp(d.em / 150, 0.62, 1.3) * dpr, dust: 0.66, ink, bite, shape: d.shape, spun: d.spun,
          // Until its word has filled in, all of the silk lies on the bare page.
          paper: making && making.filled < 1 ? blend(ink, paper, making.filled) : paper }
        // To draw the sheets is most of the work. While they are spun, or in a hand, it is done every time; the
        // wind of a scroll only rocks them, and every fourth frame shows that well enough.
        if (!d.drawn || (d.stale && (making || d === inHand || tick - d.drawn > 3))) {
          const on = d.sheet.getContext('2d')
          on.clearRect(0, 0, width, height)
          d.cobweb.draw(on, { ...look, size: size / METRES, haze: size / 420 })
          d.stale = false; d.drawn = tick
        }
        const ctx = d.veil.getContext('2d')
        ctx.clearRect(0, 0, width, height)
        d.colours = colours
        d.wisps.draw(ctx, { ...look, size: size * WIDTH })
      }
    },
  }
}
