import { createCobweb } from './cobweb.js'
import { createCrawl } from './crawl.js'
import { createWisps } from './wisps.js'
import { createWalker } from './walk.js'
import { max, min } from './math.js'

// The specimen poster: a second, smaller stage. A spider crawls about on the page itself, no
// web and no thread, under letters draped with old cobwebs. She cannot be touched; the cobwebs
// can be pulled. The torn veils on the edges blow about as the page scrolls.
// Lengths are in the 464 px of the Figma frame. HUB and SIZE place the cobwebs, BODY sizes her.
const W = 464, HUB = [13.5, 37.4], SIZE = 1980, SIDE = 0.34, ENDS = 0.5
const ratio = 464 / 682.05, BODY = 1180

export function createPoster({ card, stage, cover }, { canvas, paint, onStep }) {
  const crawl = createCrawl({ x: HUB[0], y: HUB[1] - 20, turn: 0.35, reach: [120, 205], pace: 125 }), { her } = crawl
  const walker = createWalker([], { sway: () => [0, 0], onStep: p => { const r = card.getBoundingClientRect(); onStep?.(r.left + w / 2 + p[0] * BODY * c) } }) // no strands to look for: a foot goes where she wants it
  const cobweb = createCobweb({ width: W / SIZE, left: -(W / 2 + HUB[0]) / SIZE, top: (W / ratio / 2 + HUB[1]) / SIZE }), wisps = createWisps()
  const sheet = document.createElement('canvas') // the cobwebs as last drawn, under the moving veils
  let c = 1, w = 0, h = 0, dpr = 1, visible = false, tick = 0, stale = true, top = 0, topAt = null, since = 0, pace = 1 / 60
  new IntersectionObserver(seen => { visible = seen.at(-1).isIntersecting; stale = true; topAt = null }, { rootMargin: '20% 0px' }).observe(card)

  const local = (x, y) => {
    const r = card.getBoundingClientRect(), size = SIZE * c
    return [(x - r.left - w / 2 - HUB[0] * c) / size, -(y - r.top - h / 2 - HUB[1] * c) / size]
  }

  return {
    resize(ratioNow) {
      dpr = ratioNow
      const r = card.getBoundingClientRect()
      w = r.width; h = r.height; c = w / W
      stage.width = min(canvas.width, Math.round(w * dpr)); stage.height = min(canvas.height, Math.round(h * dpr))
      sheet.width = cover.width = Math.round(w * (1 + 2 * SIDE) * dpr); sheet.height = cover.height = Math.round((h + 2 * ENDS * w) * dpr)
      stale = true
    },
    /** Whether the page itself is under the pointer, hiding what is behind it. */
    covers(x, y) {
      const r = visible && card.getBoundingClientRect()
      return Boolean(r) && x > r.left && x < r.right && y > r.top && y < r.bottom
    },
    /** The cobweb under the pointer. */
    pick(x, y, reach, take) {
      if (!visible) return null
      const p = local(x, y), size = SIZE * c, out = SIDE * w / size
      if (p[0] < -(W / 2 + HUB[0]) / SIZE - out || p[0] > (W / 2 - HUB[0]) / SIZE + out || Math.abs(y - card.getBoundingClientRect().top - h / 2) > h / 2 + ENDS * w) return null
      const hit = cobweb.nearest(p[0], p[1], reach / size), { motion } = cobweb
      if (!hit) return null
      if (take) motion.take(hit)
      return { on: 'silk', pull: (dx, dy) => motion.pull(dx / size, -dy / size), release: () => motion.release() }
    },
    look() { if (visible) ({ top } = card.getBoundingClientRect()) },
    settle: wisps.settle,
    /** `high` is how much can be seen of the page; `light` is for a device that has a finger's scroll to keep up with. */
    step(dt, { still, high, light }) {
      const shaking = cobweb.motion.awake
      cobweb.motion.step(dt)
      if (!visible) return false
      if (!still) { crawl.step(dt); since += dt }
      // The poster is pulled through the air by the scroll.
      const moved = topAt == null || Math.abs(top - topAt) > h ? 0 : top - topAt
      topAt = top
      // Not on the screen yet, or any more: it is ready, and waits.
      if (!stale && !shaking && (top - ENDS * w > high || top + h + ENDS * w < 0)) return false
      const airy = !still && dt > 0 && wisps.step(dt, -moved / dt / w)
      const mx = SIDE * w * dpr, my = ENDS * w * dpr, redraw = shaking || stale
      const look = { unit: max(0.62, c * 0.72) * dpr, paper: '#edebe6', ink: '#121212' }, shape = new Path2D()
      shape.rect(mx, my, w * dpr, h * dpr)
      if (redraw) {
        const ctx = sheet.getContext('2d')
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, sheet.width, sheet.height)
        cobweb.draw(ctx, {
          x: mx + (w / 2 + HUB[0] * c) * dpr, y: my + (h / 2 + HUB[1] * c) * dpr, size: SIZE * c * dpr,
          ...look, shape,
        })
      }
      if (redraw || (airy && !light) || (!still && tick % 2 === 0)) {
        const ctx = cover.getContext('2d')
        ctx.clearRect(0, 0, cover.width, cover.height)
        ctx.drawImage(sheet, 0, 0)
        wisps.draw(ctx, { ...look, shape, x: mx, y: my, size: w * dpr })
      }
      // A device that cannot keep up gets her at half the rate, and so does a phone, by turns with the cobwebs.
      tick++
      if (dt) pace += (dt - pace) * 0.06
      if (!stale && (still || ((light || pace > 0.024) && tick % 2))) return false
      stale = false
      const ground = { x: w / 2, y: h / 2, size: BODY * c }
      paint({
        night: 1, yaw: 0, pitch: 0,
        body: { x: ground.x + her.x * c, y: ground.y + her.y * c, size: ground.size, turn: her.turn, on: 'page', phase: 0, weave: 1, planted: 1, thread: 0, walker, ground },
      }, stage.width, stage.height, min(0.05, since))
      since = 0
      const ctx = stage.getContext('2d')
      ctx.clearRect(0, 0, stage.width, stage.height)
      ctx.globalAlpha = 0.72
      ctx.drawImage(canvas, 0, 0, stage.width, stage.height, 0, 0, stage.width, stage.height)
      return true
    },
  }
}
