import { createStage } from './stage/stage.js'
import { setupMenu } from './ui/menu.js'
import { setupTester } from './ui/tester.js'
import { setupGlyphs } from './ui/glyphs.js'
import { clamp, lerp, ramp } from './stage/math.js'

const $ = s => document.querySelector(s)
const root = document.documentElement
root.classList.add('js')

setupMenu($('#menu'), $('.nav .nav__menu'))
setupTester($('.tester'))
setupGlyphs($('.glyphs'))

// Sections in storyboard order. Each holds its picture while it fills the screen.
const sections = ['.count', '.myth', '.languages', '.specimens', '.tester', '.thread', '.price'].map($)
const title = $('.hero__title'), hero = $('.hero'), glyphs = $('.glyphs'), poster = $('.poster')
let rise = 0, below = 0, posterFrom = 0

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
  return { W, H, u, portrait, end, marks, canvasH: $('#stage').offsetHeight, heroTop, threadTop: H / 2 + 7.5 * u - $('.thread__title').offsetHeight / 2 }
}

let shownTone = ''
const themeColor = $('meta[name=theme-color]')
function onFrame({ scroll, tone, title: lift }) {
  const wait = below * (1 - clamp((scroll - posterFrom) / (below * 0.9 || 1)))
  poster.style.transform = wait ? `translate3d(0, ${wait.toFixed(2)}px, 0)` : ''
  title.style.transform = lift ? `translate3d(0, ${(-lift * rise).toFixed(2)}px, 0)` : ''
  const bg = `rgb(${tone.map(Math.round).join(' ')})`
  if (bg === shownTone) return
  shownTone = bg
  // Ink turns over quickly around the point where the page is half dark.
  const dark = ramp(clamp((225 - tone[1]) / 207), 0.4, 0.62)
  const ink = [237, 235, 230].map(v => Math.round(lerp(18, v, tone[1] > 215 ? 0 : dark)))
  root.style.setProperty('--bg', bg)
  root.style.setProperty('--ink', `rgb(${ink.join(' ')})`)
  themeColor.content = bg
}

document.fonts.ready.then(async () => {
  try {
    const stage = await createStage({ canvas: $('#stage'), poster: $('.poster__stage'), url: `${import.meta.env.BASE_URL}model/vespera.bin`, measure, onFrame })
    let queued = 0
    const refresh = () => { cancelAnimationFrame(queued); queued = requestAnimationFrame(stage.resize) }
    addEventListener('resize', refresh)
    new ResizeObserver(refresh).observe($('main'))
    if (import.meta.env.DEV) window.arakhneStage = stage // for screenshots
    root.dataset.stage = 'ready'
  } catch (error) {
    // The page reads without the spider; colours fall back to the CSS ones.
    console.error(error)
    root.dataset.stage = 'off'
  }
})
