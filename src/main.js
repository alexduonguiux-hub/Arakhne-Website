import { createStage } from './stage/stage.js'
import { setupMenu } from './ui/menu.js'
import { setupTester } from './ui/tester.js'
import { setupGlyphs } from './ui/glyphs.js'
import { setupFaq } from './ui/faq.js'
import { setupSound } from './ui/sound.js'
import { greet } from './ui/gate.js'
import { createSound } from './stage/sound.js'
import { clamp, easeOut, lerp, ramp } from './stage/math.js'

const $ = s => document.querySelector(s)
const root = document.documentElement

let stage = null
setupMenu($('#menu'), $('.nav .nav__menu'), () => stage)
setupTester($('.tester'))
setupGlyphs($('.glyphs'))
setupFaq($('.faq'))
const sound = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : createSound(`${import.meta.env.BASE_URL}sounds/`)
if (sound) setupSound($('.nav__sound'), sound)

// Sections in storyboard order. Each holds its picture while it fills the screen.
const sections = ['.count', '.myth', '.languages', '.specimens', '.tester', '.thread', '.price', '.faq'].map($)
const title = $('.hero__title'), hero = $('.hero'), glyphs = $('.glyphs'), poster = $('.poster'), price = $('.price')
const priceLines = [...price.querySelectorAll('.display')], priceRows = [...price.querySelectorAll('li')].map(element => ({ element }))
let rise = 0, below = 0, posterFrom = 0

// The title in words, so each can take over from its silk when it is finished.
const words = []
for (const node of [...title.childNodes]) {
  if (node.nodeType !== Node.TEXT_NODE) continue
  node.replaceWith(...node.data.split(/(\s+)/).filter(Boolean).map(part => {
    if (!part.trim()) return part
    const word = document.createElement('span')
    word.textContent = part
    words.push(word)
    return word
  }))
}

// The numbers come in from both sides, line after line. What hangs on them is on the last line of each text.
const count = $('.count'), sides = []
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  count.classList.add('sides')
  for (const text of count.querySelectorAll('p')) {
    const lines = [document.createElement('span')]
    for (const node of [...text.childNodes]) node.nodeName === 'BR' ? lines.push(document.createElement('span')) : lines.at(-1).append(node)
    lines.forEach(line => (line.className = 'line'))
    text.replaceChildren(...lines)
    sides.push({ text, lines, from: sides.length ? 1 : -1, shown: [] })
  }
}
const pushing = { from: 0, to: 1 }
function push(scroll) {
  const p = clamp((scroll - pushing.from) / (pushing.to - pushing.from))
  for (const { text, lines, from, wide, shown } of sides) lines.forEach((line, i) => {
    const last = lines.length - 1, x = +(from * wide * (1 - easeOut(clamp((p - (0.3 * i) / last) / 0.7)))).toFixed(1)
    if (shown[i] === x) return
    shown[i] = x
    for (const element of i === last ? [line, ...text.querySelectorAll('.cobweb')] : [line]) element.style.transform = x ? `translate3d(${x}px, 0, 0)` : ''
  })
}

// The glyph viewer and the frame of its guides, where they are on the screen right now.
const guides = () => ({ frame: $('.glyphs__large').getBoundingClientRect(), view: $('.glyphs__view').getBoundingClientRect() })

function measure() {
  const W = root.clientWidth, H = $('.hero .pin').offsetHeight, end = root.scrollHeight - innerHeight
  const u = Math.min(innerWidth / 1512, H / 940), portrait = innerWidth / innerHeight <= 17 / 20
  const span = el => [Math.min(el.offsetTop, end), Math.min(Math.max(el.offsetTop, el.offsetTop + el.offsetHeight - H), end)]
  // Everything is measured where it comes to rest.
  title.style.transform = laid = ''
  for (const side of sides) {
    for (const element of side.text.children) element.style.transform = ''
    Object.assign(side, { wide: side.text.offsetWidth + parseFloat(getComputedStyle(side.text)[side.from < 0 ? 'left' : 'right']), shown: [] })
  }
  const marks = [[0, 0], [hero.offsetHeight - H, hero.offsetHeight - H], ...sections.map(span)]
  marks[2][0] -= parseFloat(getComputedStyle(count).marginTop) // it is on the screen before its time
  Object.assign(pushing, { from: marks[2][0] - 0.4 * H, to: marks[2][0] + 0.12 * H })
  // Tester and glyphs share a stage, until the viewer comes loose at the end of the sheet.
  const { frame, view } = guides(), high = $('.glyphs__view').offsetHeight
  marks[6][1] = glyphs.offsetTop + glyphs.offsetHeight - parseFloat(getComputedStyle(glyphs).paddingBottom) - high
  const heroTop = title.offsetTop
  // On a tall screen it stays about the middle, with its web all around it.
  rise = heroTop - (portrait ? Math.max(84, 0.42 * (H - title.offsetHeight)) : 90 * u)
  // The poster waits under the fold until the page starts to move, then catches up.
  posterFrom = $('.specimens').offsetTop
  below = Math.max(0, H - $('.poster-slot').offsetTop)
  return {
    W, H, u, portrait, end, marks, heroTop, rise,
    canvasH: $('#stage').offsetHeight,
    held: { frame: { left: frame.left, top: frame.top - view.top, width: frame.width, height: frame.height }, view: { left: view.left, top: 0, right: view.right, bottom: high } },
    titleBox: title.getBoundingClientRect(), titleSize: parseFloat(getComputedStyle(title).fontSize),
    priceBox: price.getBoundingClientRect(), priceTop: price.offsetTop,
  }
}

// With its outlines in the spider's web, the title is only there to be read and selected, and follows them.
let laid = ''
function onTitle(transform) {
  root.classList.add('woven')
  if (laid !== transform) title.style.transform = laid = transform
}

let shownTone = '', ground = null
const themeColor = $('meta[name=theme-color]')
function onFrame({ scroll, tone, title: lift, prices, rules }) {
  const wait = below * (1 - clamp((scroll - posterFrom) / (below * 0.9 || 1)))
  poster.style.transform = wait ? `translate3d(0, ${wait.toFixed(2)}px, 0)` : ''
  push(scroll)
  if (!root.classList.contains('woven')) title.style.transform = lift ? `translate3d(0, ${(-lift * rise).toFixed(2)}px, 0)` : ''
  priceLines.forEach((line, i) => {
    const opacity = prices[i] >= 1 ? '' : prices[i].toFixed(2)
    if (line.style.opacity !== opacity) line.style.opacity = opacity
  })
  // The rule under a line is drawn tight before it is written, and its button comes when it is.
  priceRows.forEach((row, i) => {
    const drawn = `${+(rules[i] ?? 1).toFixed(3)}`, made = `${+(prices[Math.min(i, prices.length - 1)]).toFixed(2)}`
    if (row.drawn !== drawn) row.element.style.setProperty('--drawn', (row.drawn = drawn))
    if (row.made !== made) row.element.style.setProperty('--made', (row.made = made))
  })
  const bg = `rgb(${tone.map(Math.round).join(' ')})`
  if (bg === shownTone) return ground
  shownTone = bg
  // Ink turns over quickly around the point where the page is half dark.
  const dark = ramp(clamp((225 - tone[1]) / 207), 0.4, 0.62)
  const ink = [237, 235, 230].map(v => Math.round(lerp(18, v, tone[1] > 215 ? 0 : dark)))
  root.style.setProperty('--bg', bg)
  root.style.setProperty('--ink', `rgb(${ink.join(' ')})`)
  // The frame is subtracted from what lies under it: from a pale page to ink, from a dark one to cream.
  root.style.setProperty('--over', `rgb(${tone.map((v, k) => Math.round(lerp(Math.max(0, v - 18), [237, 235, 230][k], tone[1] > 215 ? 0 : dark))).join(' ')})`)
  themeColor.content = bg
  return (ground = { ink: `rgb(${ink.join(' ')})`, paper: bg })
}

const counter = $('.loader span')
const onLoad = share => { counter.textContent = Math.round(share * 100) }
const show = () => root.classList.remove('loading')

document.fonts.ready.then(async () => {
  try {
    stage = await createStage({
      canvas: $('#stage'), words, prices: priceLines, guides, measure, onFrame, onTitle, onLoad, onOpen: show, sound,
      poster: { card: poster, stage: $('.poster__stage'), cover: $('.poster__cover') },
      url: `${import.meta.env.BASE_URL}model/vespera.bin`, bytes: __MODEL_BYTES__,
      opening: root.classList.contains('loading'), ready: () => greet($('.gate'), sound),
    })
    let queued = 0, settled = null
    const main = $('main'), faq = $('.faq')
    const refresh = () => {
      cancelAnimationFrame(queued)
      queued = requestAnimationFrame(() => {
        // While a question unfolds the page gets longer, frame by frame, and everything in it stays as it is.
        const rest = [innerWidth, innerHeight, devicePixelRatio, main.offsetWidth, faq.offsetTop].join()
        if (rest === settled) stage.stretch()
        else { settled = rest; stage.resize() }
      })
    }
    addEventListener('resize', refresh)
    new ResizeObserver(refresh).observe(main)
    if (import.meta.env.DEV) Object.assign(window, { arakhneStage: stage, arakhneSound: sound }) // for screenshots
    root.dataset.stage = 'ready'
  } catch (error) {
    // The page reads without the spider; colours fall back to the CSS ones.
    console.error(error)
    root.dataset.stage = 'off'
    count.classList.remove('sides')
    sides.length = 0
    show()
  }
})
