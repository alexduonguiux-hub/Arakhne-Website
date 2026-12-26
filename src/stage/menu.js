import { menuStrokes } from './letters.js'
import { createScript } from './script.js'
import { clamp, cos, easeOut, lerp, max, min, ramp } from './math.js'
import { CYCLE } from './story.js'

// The menu. The page goes dark around her while she stays exactly where she is; then she
// shoots the links out of silk, one after another. If she is not in the picture, she swings
// down for it first. The canvas moves into the dialog for as long as it is open.
const DARK = 0.4, LEAVE = 0.18 // seconds

/** `hang(nav)` lays out the cobwebs on the links, and gives their threads, in px from the corner of `nav`. */
export function createMenu({ renderer, canvas, hang }) {
  const home = canvas.nextSibling, page = canvas.parentNode
  let dialog = null, links = [], state = '', now = 0, rush = 1, dark = 0, seen = 1, stays = true, script = null, aim = 0, after = null, size = 1

  const paint = () => {
    dialog.style.setProperty('--dark', dark.toFixed(3))
    dialog.style.setProperty('--seen', seen.toFixed(3))
  }
  const putBack = () => { if (canvas.parentNode === dialog) page.insertBefore(canvas, home) }
  function end() {
    if (!state) return
    state = ''
    putBack()
    if (dialog.open) dialog.close()
    getComputedStyle(dialog).opacity // gone for good before its own fade could start
    dialog.classList.remove('spinning')
    links.forEach(a => a.classList.remove('spun'))
  }

  return {
    /** True while the picture belongs to the menu, and the page behind stands still. */
    get on() { return state === 'open' || state === 'back' || state === 'away' },
    get now() { return now },
    get script() { return state === 'back' ? null : script },
    /** How much of a link's cobweb is there, and how far the link itself has filled in. */
    made(w) { return state && script && now < script.end + 0.9 ? { spun: clamp((now - script.making[w][0]) / (script.making[w][1] - script.making[w][0])), filled: ramp(now, script.done[w], script.done[w] + 0.4) } : null },
    get radius() { return max(0.4, 0.0045 * size) },
    hurry() { rush = 4 },
    end,
    /** `shown` is where she is now, or null. */
    open(target, shown, view) {
      dialog = target; links = [...dialog.querySelectorAll('nav a')]
      dialog.classList.add('spinning')
      dialog.showModal()
      dialog.append(canvas)
      const { tip } = shown ?? {}
      stays = !!tip && tip.x > 0 && tip.x < view.W && tip.y > 0 && tip.y < view.H * 0.9
      state = 'open'; now = dark = aim = 0; seen = rush = 1
      this.layout()
      paint()
    },
    /** Reads the links as set, and decides when each contour is drawn. */
    layout() {
      if (state !== 'open') return
      size = parseFloat(getComputedStyle(links[0]).fontSize)
      const strokes = menuStrokes(links, { left: 0, top: 0 }, max(1.7, size / 80)), nav = links[0].parentNode, { left, top } = nav.getBoundingClientRect()
      const trims = hang(nav).map(t => ({ ...t, points: t.points.map(([x, y]) => [x + left, y + top]) }))
      script = strokes.length ? createScript(strokes, { begin: stays ? 0.52 : 1.15, span: 0.9, mess: 0.14, trims }) : null
      if (script) renderer.setScript('menu', script)
      else links.forEach(a => a.classList.add('spun'))
    },
    /** Closes the menu. With `go` the words and she fade first, `go` moves the page, and the dark lifts from there. */
    close(go) {
      if (state !== 'open') return end()
      after = go
      state = go || !stays ? 'away' : 'back'
    },
    step(dt) {
      if (!state) return
      if (state === 'open') {
        dark = min(1, dark + dt / DARK)
        now += dt * rush
        links.forEach((a, i) => { if (!script || now >= script.done[i]) a.classList.add('spun') })
      } else if (state === 'back') {
        seen = max(0, seen - dt / LEAVE)
        dark = max(0, dark - dt / DARK)
        if (!dark) return end()
      } else if (state === 'away') {
        dark = min(1, dark + dt / LEAVE)
        seen = max(0, seen - dt / LEAVE)
        if (!seen) { putBack(); state = 'lift'; after?.() }
      } else {
        dark = max(0, dark - dt / DARK)
        if (!dark) return end()
      }
      paint()
    },
    /** The picture with the menu over it. */
    act(picture, L, clock) {
      const night = ramp(dark, 0.4, 0.6), fade = state === 'away' ? seen : 1
      const writing = script ? ramp(now, script.begin - 0.35, script.begin - 0.05) * (1 - ramp(now, script.end - 0.25, script.end + 0.5)) : 0
      const middle = script?.middle(now)
      let { web, body, opacity } = picture
      if (!stays && now > 0.3) {
        // She comes down beside the words.
        const e = easeOut((now - 0.3) / 1.05), at = L.menuBody, y = lerp(L.above, at.y, e)
        body = { ...at, y, on: 'thread', phase: (y - at.y) / (CYCLE * at.size), weave: 0, planted: 0, turn: 0, thread: 1, lean: 0.5 * (1 - e) * cos(now * 4.4), busy: 1 - ramp(e, 0.7, 1) }
        web = null; opacity = 1
      } else if (!stays) opacity *= 1 - ramp(now, 0, 0.28)
      if (web) web = { ...web, alpha: min(web.alpha, lerp(web.alpha, 0.2, dark)) }
      if (body) {
        aim += ((middle == null || body.on !== 'thread' ? 0 : ((middle - body.x) / L.W) * 0.3) - aim) * 0.07
        body = { ...body, busy: max(body.busy || 0, writing * (1 - 0.5 * body.planted)), lean: (body.lean || 0) + aim }
        if (!web && script) {
          body.spin = body.weave > 0.5 ? body.spin : clamp((now - script.begin + 0.15) / (script.end - script.begin + 0.3))
          body.weave = max(body.weave, writing)
        }
      }
      return { ...picture, web, body, opacity: lerp(opacity, 1, stays ? dark : 0) * fade, dark: night }
    },
  }
}
