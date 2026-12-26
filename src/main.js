import { createStage } from './stage/stage.js'
import { setupMenu } from './ui/menu.js'
import { setupTester } from './ui/tester.js'
import { setupGlyphs } from './ui/glyphs.js'
import { setupFaq } from './ui/faq.js'
import { setupJump } from './ui/jump.js'
import { setupSound } from './ui/sound.js'
import { answerAtOnce } from './ui/tap.js'
import { setupCoast } from './ui/coast.js'
import { greet } from './ui/gate.js'
import { createSound } from './stage/sound.js'
import { clamp, easeOut, lerp, ramp } from './stage/math.js'

const $ = s => document.querySelector(s)
const root = document.documentElement

let stage = null
// A menu that is opened by hand puts the focus on its first button all the same. That is no news to a hand.
addEventListener('pointerdown', () => root.classList.add('by-hand'), true)
addEventListener('keydown', e => { if (!e.metaKey && !e.ctrlKey && !e.altKey) root.classList.remove('by-hand') }, true)
setupMenu($('#menu'), $('.nav .nav__menu'), () => stage)
setupTester($('.tester'))
setupFaq($('.faq'))
const keepOn = setupJump($('.jump'), $('.glyphs'))
setupGlyphs($('.glyphs'), by => { keepOn(); stage?.stretch(bounds(), by) })
answerAtOnce('.nav :is(a, button), .menu :is(a, button), .jump a, .glyphs__tabs button, .gate__quiet, .gate')
setupCoast()
const sound = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : createSound(`${import.meta.env.BASE_URL}sounds/`)
if (sound) setupSound($('.nav__sound'), sound)

// Sections in storyboard order. Each holds its picture while it fills the screen.
const sections = ['.count', '.myth', '.languages', '.specimens', '.tester', '.thread', '.price', '.faq'].map($)
const title = $('.hero__title'), hero = $('.hero'), glyphs = $('.glyphs'), poster = $('.poster'), price = $('.price'), foot = $('.foot')
const priceLines = [...price.querySelectorAll('.display')], priceRows = [...price.querySelectorAll('li')].map(element => ({ element }))
let rise = 0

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

// The book slides up over the alphabet, which gives way a little and fades, as far as it is covered, until it is as
// faint as the invitation of the tester once the caret is in it. Under a finger it only fades: there the page is moved by
// the browser itself, ahead of any script, and letters that crept along behind it would tremble. It is told of a few steps
// only, and gets from one to the next by itself (style.css), so that a picture that comes late is not seen.
const finger = matchMedia('(hover: none)')
const letters = $('.specimens__set .display'), sliding = { from: 0, room: 1, way: 1, foot: 0, tall: 1, up: 0, shown: '' }
function slide(scroll) {
  const { from, room, way, foot, tall } = sliding, gone = clamp(scroll - from, 0, way), up = (sliding.up * gone) / way
  let covered = clamp((foot - up - (room - gone)) / tall)
  if (finger.matches) covered = Math.round(covered * 4) / 4
  const look = `${up.toFixed(1)} ${lerp(1, 0.1, covered).toFixed(3)}`
  if (look === sliding.shown) return
  sliding.shown = look
  letters.style.transform = up ? `translate3d(0, ${(-up).toFixed(1)}px, 0)` : ''
  letters.style.opacity = covered ? lerp(1, 0.1, covered).toFixed(3) : ''
}

// The glyph viewer and the frame of its guides, where they are on the screen right now.
const guides = () => ({ frame: $('.glyphs__large').getBoundingClientRect(), view: $('.glyphs__view').getBoundingClientRect() })

/** Where the sections are along the page. This much changes when only its end or the bars of the browser move. */
function bounds() {
  const H = $('.hero .pin').offsetHeight, end = root.scrollHeight - innerHeight
  const span = el => [Math.min(el.offsetTop, end), Math.min(Math.max(el.offsetTop, el.offsetTop + el.offsetHeight - H), end)]
  const marks = [[0, 0], [hero.offsetHeight - H, hero.offsetHeight - H], ...sections.map(span)]
  marks[2][0] -= parseFloat(getComputedStyle(count).marginTop) // it is on the screen before its time
  Object.assign(pushing, { from: marks[2][0] - 0.4 * H, to: marks[2][0] + 0.12 * H })
  // Tester and glyphs share a stage, until the viewer comes loose at the end of the sheet.
  marks[6][1] = glyphs.offsetTop + glyphs.offsetHeight - parseFloat(getComputedStyle(glyphs).paddingBottom) - $('.glyphs__view').offsetHeight
  for (const part of parts) Object.assign(part, { from: part.element.offsetTop - 1.5 * H, to: part.element.offsetTop + part.element.offsetHeight + 0.5 * H })
  // The last screen: where it begins in the page, how far down it is empty, and how high it is.
  const { top } = foot.getBoundingClientRect(), last = { top: top + scrollY, room: foot.firstElementChild.getBoundingClientRect().top - top, high: root.scrollHeight - scrollY - top }
  return { H, end, marks, priceTop: price.offsetTop, foot: last }
}
function measure() {
  const { H, end, marks, priceTop, foot } = bounds(), W = root.clientWidth
  const u = Math.min(innerWidth / 1512, H / 940), portrait = innerWidth / innerHeight <= 17 / 20
  // Everything is measured where it comes to rest.
  title.style.transform = laid = ''
  for (const side of sides) {
    for (const element of side.text.children) element.style.transform = ''
    Object.assign(side, { wide: side.text.offsetWidth + parseFloat(getComputedStyle(side.text)[side.from < 0 ? 'left' : 'right']), shown: [] })
  }
  const { frame, view } = guides(), high = $('.glyphs__view').offsetHeight
  const heroTop = title.offsetTop
  rise = hero.offsetHeight - H
  // The alphabet waits in the middle for the book, which comes to rest a little above it.
  const room = letters.parentElement.offsetHeight, tall = letters.offsetHeight, book = $('.specimens__book')
  Object.assign(sliding, { from: $('.specimens').offsetTop, room, way: room - parseFloat(getComputedStyle(book).paddingTop), foot: (room + tall) / 2, tall, up: finger.matches ? 0 : 98 * u })
  return {
    W, H, u, portrait, end, marks, foot, heroTop, rise,
    canvasH: $('#stage').offsetHeight,
    held: { frame: { left: frame.left, top: frame.top - view.top, width: frame.width, height: frame.height }, view: { left: view.left, top: 0, right: view.right, bottom: high } },
    titleBox: title.getBoundingClientRect(), titleSize: parseFloat(getComputedStyle(title).fontSize),
    priceBox: price.getBoundingClientRect(), priceTop,
  }
}

// With its outlines in the spider's web, the title is only there to be read and selected, and follows them.
let laid = ''
function onTitle(transform) {
  root.classList.add('woven')
  if (laid !== transform) title.style.transform = laid = transform
}

// The colours are set on the sections that can be seen, or are about to be, never on the whole page: with
// a thousand glyphs in it the browser would take far too long to work out all of their styles, frame by frame.
const parts = [...document.querySelectorAll('main > section')].map(element => ({ element, wears: element === glyphs ? $('.glyphs__view') : element, tone: '' })), bar = $('.nav')
let ground = null
const themeColor = $('meta[name=theme-color]')
function onFrame({ scroll, tone, title: lift, prices, rules }) {
  slide(scroll)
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
  if (bg !== ground?.paper) recolour(tone, bg)
  for (const part of parts) if (part.tone !== bg && (!part.tone || (scroll > part.from && scroll < part.to))) {
    part.tone = bg
    part.wears.style.setProperty('--bg', bg)
    part.wears.style.setProperty('--ink', ground.ink)
  }
  return ground
}
function recolour(tone, paper) {
  // Ink turns over quickly around the point where the page is half dark.
  const dark = ramp(clamp((225 - tone[1]) / 207), 0.4, 0.62)
  const ink = [237, 235, 230].map(v => Math.round(lerp(18, v, tone[1] > 215 ? 0 : dark)))
  // The frame is subtracted from what lies under it: from a pale page to ink, from a dark one to cream.
  const over = `rgb(${tone.map((v, k) => Math.round(lerp(Math.max(0, v - 18), [237, 235, 230][k], tone[1] > 215 ? 0 : dark))).join(' ')})`
  ground = { ink: `rgb(${ink.join(' ')})`, paper }
  document.body.style.backgroundColor = themeColor.content = paper
  bar.style.setProperty('--over', over)
}

const counter = $('.loader span')
const onLoad = share => { counter.textContent = Math.round(share * 100) }
const show = () => root.classList.remove('loading')

document.fonts.ready.then(async () => {
  try {
    // The numbers are out of sight before there is a spider, and again whenever they have been measured: no picture is waited for.
    measure()
    push(scrollY)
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
        // While a question or a group of glyphs unfolds the page gets longer, frame by frame, and when the bars of a phone's browser come
        // and go the window does; everything in the page stays as it is.
        const rest = [root.clientWidth, $('.hero .pin').offsetHeight, $('#stage').offsetHeight, devicePixelRatio, main.offsetWidth, glyphs.offsetTop, faq.offsetTop - glyphs.offsetHeight].join()
        if (rest === settled) stage.stretch(bounds())
        else { settled = rest; stage.resize(); push(scrollY) }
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
