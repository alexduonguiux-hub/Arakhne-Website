import { createStage } from './stage/stage.js'
import { setupMenu } from './ui/menu.js'
import { setupTester } from './ui/tester.js'
import { setupGlyphs } from './ui/glyphs.js'
import { setupSound } from './ui/sound.js'
import { greet } from './ui/gate.js'
import { createSound } from './stage/sound.js'
import { clamp, lerp, ramp } from './stage/math.js'

const $ = s => document.querySelector(s)
const root = document.documentElement

let stage = null
setupMenu($('#menu'), $('.nav .nav__menu'), () => stage)
setupTester($('.tester'))
setupGlyphs($('.glyphs'))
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

function measure() {
  const W = root.clientWidth, H = $('.hero .pin').offsetHeight, end = root.scrollHeight - innerHeight
  const u = Math.min(innerWidth / 1512, H / 940), portrait = innerWidth / innerHeight <= 17 / 20
  const span = el => [Math.min(el.offsetTop, end), Math.min(Math.max(el.offsetTop, el.offsetTop + el.offsetHeight - H), end)]
  const marks = [[0, 0], [hero.offsetHeight - H, hero.offsetHeight - H], ...sections.map(span)]
  marks[6][1] = glyphs.offsetTop + glyphs.offsetHeight - H // tester and glyphs share an empty stage
  const heroTop = title.offsetTop
  rise = heroTop - (portrait ? 84 : 90 * u)
  // The poster waits under the fold until the page starts to move, then catches up.
  posterFrom = $('.specimens').offsetTop
  below = Math.max(0, H - $('.poster-slot').offsetTop)
  return {
    W, H, u, portrait, end, marks, heroTop, rise,
    canvasH: $('#stage').offsetHeight,
    threadTop: H / 2 + 7.5 * u - $('.thread__title').offsetHeight / 2,
    titleBox: title.getBoundingClientRect(), titleSize: parseFloat(getComputedStyle(title).fontSize),
    priceBox: price.getBoundingClientRect(), priceTop: price.offsetTop,
  }
}

let shownTone = '', ground = null
const themeColor = $('meta[name=theme-color]')
function onFrame({ scroll, tone, title: lift, prices, rules }) {
  const wait = below * (1 - clamp((scroll - posterFrom) / (below * 0.9 || 1)))
  poster.style.transform = wait ? `translate3d(0, ${wait.toFixed(2)}px, 0)` : ''
  title.style.transform = lift ? `translate3d(0, ${(-lift * rise).toFixed(2)}px, 0)` : ''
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
      canvas: $('#stage'), words, prices: priceLines, measure, onFrame, onLoad, onOpen: show, sound,
      poster: { card: poster, stage: $('.poster__stage'), cover: $('.poster__cover') },
      url: `${import.meta.env.BASE_URL}model/vespera.bin`, bytes: __MODEL_BYTES__,
      opening: root.classList.contains('loading'), ready: () => greet($('.gate'), sound),
    })
    let queued = 0
    const refresh = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(stage.resize) }
    addEventListener('resize', refresh)
    new ResizeObserver(refresh).observe($('main'))
    if (import.meta.env.DEV) Object.assign(window, { arakhneStage: stage, arakhneSound: sound }) // for screenshots
    root.dataset.stage = 'ready'
  } catch (error) {
    // The page reads without the spider; colours fall back to the CSS ones.
    console.error(error)
    root.dataset.stage = 'off'
    show()
  }
})
