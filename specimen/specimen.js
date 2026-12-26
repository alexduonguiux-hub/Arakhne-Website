import glyphs from '../src/data/glyphs.json'
import { drape, drawThread, drawWeb, hangOver, know, node, seat, shapeOf, sheet, trace, weaveIn } from './silk.js'
import { drawSpider } from './spider.js'

const $ = (query, from = document) => from.querySelector(query), $$ = (query, from = document) => [...from.querySelectorAll(query)]
const make = (html, tag = 'div') => { const e = document.createElement(tag); e.innerHTML = html; return e }
const CREAM = '#edebe6', MINT = '#c2deda', INK = '#121212'
const pages = $$('.page'), outlines = await (await fetch('./.build/outlines.json')).json()
know(outlines)
const look = page => (page.matches('.night') ? { ink: CREAM, paper: INK, bite: 0.9 } : { ink: INK, paper: page.matches('.mint') ? MINT : CREAM })

/** Puts her on a page, her middle at x, y, `size` px to the metre; answers with where her thread leaves her. */
function spider(page, x, y, size, shot = {}, { sharp = 2.4, opacity = 1 } = {}) {
  const { url, side, tip } = drawSpider({ size: Math.round(size * sharp), night: page.matches('.night, .cover') ? 1 : 0, ...shot }), img = new Image()
  img.className = 'spider'; img.alt = ''; img.src = url
  Object.assign(img.style, { left: `${x}px`, top: `${y}px`, width: `${side * size}px`, opacity })
  page.append(img)
  return [x + tip[0] * size, y + tip[1] * size]
}

// ── Text that comes from data.
for (const p of $$('[data-line]')) p.textContent = outlines[p.dataset.line].text

const about = (label, text) => `<div><p class="label">${label}</p><p>${text}</p></div>`
const list = rows => `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`
$('#styles aside').innerHTML = about('About', 'Zen Arakhne draws inspiration from the form of spiders, including their silk. Its capitals reach for one another and hold on, as threads do in a web.')
  + `<div><p class="label">Styles</p>${list([['Regular', '400'], ['Medium', '500'], ['SemiBold', '600'], ['Bold', '700']])}</div>`
  + about('Character set', '1,448 glyphs in each style<br>65 ligatures<br>420 contextual alternatives') + about('Languages', '570+, Vietnamese among them') + about('Version', '1.000') + about('Copyright', '© 2026 Đìzai Studio')
$('#features aside').innerHTML = about('In use', 'Ligatures and contextual alternates are on from the start. The rest is a click away, in any program that knows OpenType.')
  + `<div><p class="label">OpenType features</p>${list([['Standard ligatures', 'liga'], ['Contextual alternates', 'calt'], ['Case-sensitive forms', 'case'], ['Tabular figures', 'tnum'], ['Zero with a star', 'zero'], ['Short V, Y and f', 'ss01'], ['Straight quotes', 'ss02'], ['Superscripts', 'sups'], ['Composition', 'ccmp'], ['Kerning', 'kern'], ['Marks', 'mark']])}</div>` + about('Variable', 'One axis, weight, from 400 to 700')

$('.styles').innerHTML = ['Regular', 'Medium', 'SemiBold', 'Bold'].map((name, i) => `<div style="font-weight:${400 + 100 * i}"><span class="weight">${400 + 100 * i}</span><span class="weight">${400 + 100 * i} Italic</span><p>${name}</p><p class="italic">${name}</p></div>`).join('')
const off = "'rclt' 0, 'liga' 0, 'calt' 0"
$('.features').innerHTML = [
  ['Ligatures', 'fifty soft tufts', off, "'rclt' 0"], ['Ligatures<br>of capitals', 'THE HUMBLE HUB', off, "'rclt' 0"], ['Contextual<br>alternates', 'WEAVE THE WARP', off, "'rclt' 0"],
  ['Case-sensitive<br>forms', '(SPIN-OFF) «WEB»', off, "'rclt' 0, 'liga' 0, 'calt' 0, 'case'"], ['Tabular<br>figures', '1,117.10', off, `${off}, 'tnum'`], ['Zero<br>with a star', '10,000', off, `${off}, 'zero'`],
  ['Short<br>V, Y and f', 'Very Yellow Leaf', off, `${off}, 'ss01'`], ['Straight<br>quotes', '"It\'s a web"', "'rclt' 0", "'rclt' 0, 'ss02'"], ['Superscripts', 'hub1 radii2 snare3', off, `${off}, 'sups'`],
].map(([name, text, before, after]) => `<div><span class="label">${name}</span><p style="font-feature-settings:${before.replaceAll('"', '')}">${text}</p><p style="font-feature-settings:${after}">${name === 'Superscripts' ? text.replace(/\d/g, d => `<span style="font-feature-settings:'sups'">${d}</span>`) : text}</p></div>`).join('')

const { groups } = glyphs, by = Object.fromEntries(groups), pairs = [...by.Ligatures, ...by['Contextual pairs']]
for (const page of $$('.set')) {
  if (page.dataset.set) page.classList.add('italic')
  const rows = [['Uppercase', by.Uppercase], ['Lowercase', by.Lowercase], ['Ligatures', by.Ligatures], ['Contextual', by['Contextual pairs']], ['Figures', by.Figures], ['Currency', by.Currency], ['Punctuation', by['Punctuation & symbols']], ['Accented uppercase', by['Accented uppercase']], ['Accented lowercase', by['Accented lowercase']], ['Extended uppercase', by['Extended uppercase']], ['Extended lowercase', by['Extended lowercase']], ['Modifiers', by['Modifier letters']]]
  const box = make(rows.map(([name, list]) => `<section><span class="label">${name}</span><p class="${/Liga|Contextual/.test(name) ? `wide ${name.toLowerCase()}` : ''}"></p></section>`).join(''))
  rows.forEach(([, list], i) => $$('p', box)[i].append(...list.map(c => { const s = document.createElement('span'); s.textContent = c; if ('"\''.includes(c)) s.style.fontFeatureSettings = "'ss02'"; if ('ǄǅǇǈǊǋǱǲǆǉǌǳ'.includes(c)) s.style.gridColumn = 'span 2'; return s })))
  page.append(box)
}
for (const page of $$('.pairs')) {
  if (page.dataset.pairs) page.classList.add('italic')
  page.append(make(pairs.map(p => `<span>${p}</span>`).join('')))
}
const site = new DOMParser().parseFromString(await (await fetch('/index.html')).text(), 'text/html')
$('.languages__list').textContent = $('#languages .text', site).textContent

await document.fonts.ready
await Promise.all($$('[data-fit]').concat(document.body).map(() => document.fonts.load("400 20px 'Zen Arakhne'")))
for (const e of $$('[data-fit]')) { e.style.fontSize = '100px'; e.style.display = 'inline-block'; e.style.fontSize = `${(100 * 1840) / e.getBoundingClientRect().width}px` }

/** Lines one under the other: the capitals, or the ascenders, of the first at `top`, and `pitch` from one to the next. */
const stack = (page, top, pitch) => $$('p', page).forEach((p, i) => { const size = parseFloat(getComputedStyle(p).fontSize); p.style.top = `${top + i * pitch - (0.5 + (2120 - 600) / 4000 - 0.7) * size}px` })
stack($('#giant'), 132, 229); stack($('#giant-italic'), 132, 229); stack($('#caps'), 112.6, 250); stack($('#caps-italic'), 112.6, 250); stack($('#shout'), 190, 414)
$$('#parts > div').forEach((row, i) => { row.style.top = `${112 + i * 180}px` })

// ── The four corners, and her way along the thread between two of them.
pages.forEach((page, i) => {
  if (page.matches('.cover')) return
  for (const [where, text] of [['name', 'Zen Arakhne'], ['what', 'Specimen'], ['who', 'Đìzai Studio'], ['page', `${i + 1} of ${pages.length}`]]) { const e = make(text, 'span'); e.className = `corner corner--${where}`; page.append(e) }
  const box = page.getBoundingClientRect(), from = $('.corner--name', page).getBoundingClientRect().right + 18, to = $('.corner--what', page).getBoundingClientRect().left - 18, svg = sheet(page), y = 47
  drawThread(svg, [from, y], [to, y], { ink: look(page).ink, sag: 5, alpha: 0.8, wide: 0.9 })
  if (page.dataset.walker === 'none') return
  const u = (i + 0.5) / pages.length, x = from + (to - from) * u
  spider(page, x, y + 20 * u * (1 - u), 232, { turn: Math.PI / 2, walk: { at: 1.4 + i * 0.173, seed: 11 + i } }, { sharp: 6 })
})

// ── Silk on the big lines.
const lay = (id, spots, options) => {
  const page = $(id), svg = sheet(page), lines = $$('[data-line]', page).map(p => [p, shapeOf(p, page)]), shape = lines.map(([, s]) => s.d).join('')
  for (const [name, ...sheets] of spots) drape(svg, lines.find(([p]) => p.dataset.line === name)[1], sheets, shape, { ...look(page), ...options })
}
if (location.search === '?grid') for (const p of $$('[data-line]')) { const page = p.closest('.page'), { x, y, em } = shapeOf(p, page), svg = sheet(page); for (let i = 0; i < 62; i++) for (const j of [0, 0.35, 0.7]) svg.append(node('path', { d: `M${x + i * em / 10} ${y - j * em}v${i % 5 ? 4 : 14}`, stroke: 'red', 'stroke-width': i % 10 ? 1 : 3 })) }
const { cobwebs } = await import('./cobwebs.js')
for (const [id, spots] of Object.entries(cobwebs)) lay(id, spots)

// 1 and 24: the old book. Bare letters on black, a spider under them, cobwebs over everything.
function old(page, letters, sheets, her, mirror) {
  const under = sheet(page, 'silk paper'), W = 1920, H = 1080, id = `bare${pages.indexOf(page)}`, flip = mirror ? { transform: `translate(${W} 0) scale(-1 1)` } : {}
  const picture = (name, more = {}) => node('image', { href: `./.build/${name}.jpg`, width: W, height: H, preserveAspectRatio: 'none', ...flip, ...more })
  under.append(picture('ink'))
  if (her) her()
  const over = sheet(page), d = letters.map(([line, x, y, em]) => trace(outlines[line].glyphs, x, y, em / 2000)).join('')
  over.style.zIndex = 4
  over.append(node('defs', {}, node('clipPath', { id }, node('path', { d }))), node('g', { 'clip-path': `url(#${id})` }, picture('bare')))
  hangOver(over, sheets, W, d, { ink: CREAM, paper: INK, bite: 1 })
}
{
  const page = pages[0], em = 616, F = 1080 / 1920
  old(page, [['S', 104, 508], ['P', 540, 508], ['E', 976, 508], ['C', 1396, 508], ['I', 196, 1016], ['M', 452, 1016], ['E', 1064, 1016], ['N', 1424, 1016]].map(l => [...l, em]), [
    { a: [[0, 0.02], [0, 0.36]], b: [[0.02, 0], [0.42, 0]], pull: [0, 0], bow: 0.34, dense: 1, seed: 11 },
    { a: [[0.98, 0], [0.74, 0]], b: [[1, 0.02], [1, 0.3]], pull: [1, 0], bow: 0.36, dense: 0.62, seed: 5 },
    { a: [[1, F - 0.02], [1, 0.24]], b: [[0.98, F], [0.6, F]], pull: [1, F], bow: 0.33, dense: 1, seed: 23 },
    { a: [[0, F - 0.02], [0, 0.42]], b: [[0.02, F], [0.2, F]], pull: [0, F], bow: 0.36, dense: 0.45, seed: 37 },
  ], () => spider(page, 1006, 560, 2750, { turn: 0.62, fine: 0.4, walk: { at: 2.35, pace: 0.16 } }, { sharp: 1.3, opacity: 0.8 }))
}
{
  const page = pages.at(-1), em = 520, F = 1080 / 1920
  old(page, [['end', 262, 660, em]], [
    { a: [[0.98, 0], [0.62, 0]], b: [[1, 0.02], [1, 0.34]], pull: [1, 0], bow: 0.34, dense: 1, seed: 17 },
    { a: [[0, 0.02], [0, 0.2]], b: [[0.02, 0], [0.26, 0]], pull: [0, 0], bow: 0.36, dense: 0.5, seed: 29 },
    { a: [[0, F - 0.02], [0, 0.34]], b: [[0.02, F], [0.24, F]], pull: [0, F], bow: 0.33, dense: 0.55, seed: 41 },
  ], null, true)
  const tip = spider(page, 1130, 905, 640, { hang: { at: 4.2, busy: 0.3 } }, { sharp: 4 })
  drawThread($$('.silk', page).at(-1), [1130, 657], tip, { ink: CREAM })
}

// 2: she lets herself down over the title.
{
  const page = $('.title'), tip = spider(page, 960, 348, 1360, { hang: { at: 6 } })
  drawThread(sheet(page), [960, 47], tip, { ink: INK, alpha: 1 })
}
// 9: at home.
{
  const page = $('#hero'), hub = { x: 960, y: 560, size: 2050 }
  drawWeb(sheet(page), { ...hub, alpha: 0.62, ink: INK, edge: [0.06, 0.09, 0.09, 0.15] })
  spider(page, hub.x, hub.y, 2050, { fine: 0.2, walk: { on: 'web', pace: 0 } }, { sharp: 2.2 })
}
// 13: how a letter is made, and what is behind it.
{
  const page = $('#anatomy'), k = 0.452, base = 792, order = groups.flatMap(([, l]) => l)
  const web = sheet(page), svg = sheet(page), { metrics } = glyphs
  drawWeb(web, { x: 960, y: 520, size: 2600, alpha: 0.34, ink: INK, edge: [0.05, 0.1, 0.1, 0.2] })
  for (const [name, height] of ['Ascender', 'Cap height', 'X-height', 'Baseline', 'Descender'].map(n => [n, metrics[n]])) {
    const y = base - height * k, low = name === 'Cap height' ? 6 : -20
    svg.append(node('path', { d: `M40 ${y}H1880`, stroke: INK, 'stroke-width': 0.75, 'stroke-opacity': 0.55 }))
    for (const [text, side] of [[name, 'left'], [String(height).replace('-', '−'), 'right']]) { const e = make(text, 'span'); e.className = side === 'left' ? 'label' : 'measure'; Object.assign(e.style, { [side]: '40px', top: `${y + low}px` }); page.append(e) }
  }
  for (const [style, x] of [['normal', 138], ['italic', 1046]]) {
    const [ops, [points]] = (await (await fetch(`/glyphs/${style}.json`)).json())[order.indexOf('ZA')], at = i => [x + points[i * 2] * k, base - points[i * 2 + 1] * k], d = { shape: '', bars: '', squares: '', dots: '' }
    const s = 7, r = 3, same = (a, b) => String(a) === String(b)
    const square = ([a, b]) => { d.squares += `M${a - s / 2} ${b - s / 2}h${s}v${s}h${-s}z` }, handle = (from, to) => { d.bars += `M${from}L${to}`; d.dots += `M${to[0] - r} ${to[1]}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0` }
    let i = 0, last, start
    for (const op of ops) {
      if (op === 'M') { start = last = at(i++); d.shape += `${i > 1 ? 'Z' : ''}M${last}`; square(last); continue }
      if (op === 'L') { last = at(i++); d.shape += `L${last}`; if (!same(last, start)) square(last); continue }
      const [a, b, end] = [at(i++), at(i++), at(i++)]
      d.shape += `C${a} ${b} ${end}`
      if (!same(a, last)) handle(last, a)
      if (!same(b, end)) handle(end, b)
      if (!same(end, start)) square(end)
      last = end
    }
    svg.append(node('path', { d: `${d.shape}Z`, fill: CREAM, stroke: INK, 'stroke-width': 1.6 }), node('path', { d: d.bars, stroke: INK, 'stroke-width': 0.8, 'stroke-opacity': 0.6 }), node('path', { d: d.squares, fill: INK }), node('path', { d: d.dots, fill: CREAM, stroke: INK, 'stroke-width': 1 }))
  }
}
// 16: the parts of a web, each picked out in a small plan of the whole.
$$('#parts > div').forEach((row, n) => {
  const R = 76, spokes = 17, turn = i => (i / spokes) * 6.2832 + 0.11 * Math.sin(i * 2.4), corners = [[-86, -66], [84, -74], [92, 22], [30, 82], [-58, 76], [-94, 6]]
  // How far the frame is, in a direction.
  const rim = a => { let best = 1e9; corners.forEach(([ax, ay], i) => { const [bx, by] = corners[(i + 1) % 6], ex = bx - ax, ey = by - ay, det = Math.cos(a) * ey - Math.sin(a) * ex, t = (ax * ey - ay * ex) / det, u = (ax * Math.sin(a) - ay * Math.cos(a)) / det; if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t) }); return best }
  const at = (a, r) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`, all = Array.from({ length: spokes }, (_, i) => turn(i))
  const ring = (from, to, turns) => { let d = ''; const steps = spokes * turns; for (let i = 0; i <= steps; i++) { const a = turn(i % spokes) , r = from + ((to - from) * i) / steps; d += `${i ? 'L' : 'M'}${at(a, r * (0.62 + 0.38 * rim(a) / 80))}` } return d }
  const parts = [`M-130 -58Q0 -70 130 -84`, `M${corners.map(c => c.join(' ')).join('L')}Z${corners.map(([x, y], i) => (i < 2 ? '' : `M${x} ${y}L${x * 1.28} ${y * 1.22}`)).join('')}`, all.map(a => `M${at(a, 5)}L${at(a, rim(a))}`).join(''), ring(3, 13, 3), ring(66, 22, 9)]
  const svg = node('svg', { class: 'plan', viewBox: '-130 -89 260 178' })
  parts.forEach((d, i) => svg.append(node('path', { d, fill: 'none', stroke: INK, 'stroke-width': i === n ? 1.7 : 0.6, 'stroke-opacity': i === n ? 1 : 0.38, 'stroke-linejoin': 'round' })))
  row.append(svg)
})
// 17: her own name, in her own web.
{
  const page = $('#woven'), line = $('p', page), svg = sheet(page)
  weaveIn(svg, line, page, { x: 960, y: 520, size: 2250 }, { alpha: 0.5, ink: CREAM, edge: [0.04, 0.08, 0.08, 0.1], strong: 1.25 })
  const tip = spider(page, 1500, 862, 1000, { turn: 0.9, walk: { on: 'web', pace: 0, at: 1, x: (1500 - 960) / 2250, y: (520 - 862) / 2250, scale: 1000 / 2250 } }, { sharp: 3 })
  drawThread(svg, tip, [1693, 670], { ink: CREAM, alpha: 0.9 })
}
// 20 and 21.
{
  const page = $('#verse'), tip = spider(page, 1700, 250, 620, { hang: { at: 9.3, busy: 0.4 } }, { sharp: 4 })
  drawThread(sheet(page), [1700, 47], tip, { ink: CREAM, alpha: 0.9 })
}
{
  const page = $('#languages')
  drawWeb(page.insertBefore(sheet(page), page.firstChild), { x: 960, y: 500, size: 2900, alpha: 0.3, ink: CREAM, edge: [0.05, 0.1, 0.1, 0.3] })
}
// 23: on the bare side of the old sheet.
{ const page = $('#old'), paper = new Image(); paper.src = './.build/bare.jpg'; paper.className = 'paper'; paper.alt = ''; page.prepend(paper); const p = $('p', page); let size = 60; p.style.fontSize = '60px'; while (size < 200 && p.offsetHeight < 872) p.style.fontSize = `${(size += 0.5)}px`; p.style.fontSize = `${size - 0.5}px`; p.style.top = `${116 + (872 - p.offsetHeight) / 2}px` }

await Promise.all($$('img').map(i => i.decode?.().catch(() => {})))
window.ready = true
