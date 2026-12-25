import { createCobweb } from './cobweb.js'
import { createCrawl } from './crawl.js'
import { createWisps } from './wisps.js'
import { fury, THRASH } from './thrash.js'
import { createWalker } from './walk.js'
import { clamp, hypot, max, min, sin } from './math.js'

// The specimen poster: a second, smaller stage. A spider crawls about on the page itself, no
// web and no thread, under letters draped with old cobwebs. Poke her and she fights: she
// brightens, the cobwebs all but hold still and thin out so that nothing hides her, and then
// she runs. The torn veils on the edges blow about as the page scrolls.
// Lengths are in the 464 px of the Figma frame. HUB and SIZE place the cobwebs, BODY sizes her.
const W = 464, HUB = [13.5, 37.4], SIZE = 1980, SIDE = 0.34, ENDS = 0.5
const ratio = 464 / 682.05, BODY = 1180

export function createPoster({ card, stage, cover, button }, { canvas, paint }) {
  const crawl = createCrawl({ x: HUB[0], y: HUB[1] - 20, turn: 0.35, reach: [120, 205], pace: 125 }), { her } = crawl
  const walker = createWalker([], { sway: () => [0, 0] }) // no strands to look for: a foot goes where she wants it
  const cobweb = createCobweb({ width: W / SIZE, left: -(W / 2 + HUB[0]) / SIZE, top: (W / ratio / 2 + HUB[1]) / SIZE }), wisps = createWisps()
  const sheet = document.createElement('canvas') // the cobwebs as last drawn, under the moving veils
  let c = 1, w = 0, h = 0, dpr = 1, visible = false, poked = 0, tick = 0, stale = true, thin = 0, topAt = null, since = 0, pace = 1 / 60
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; stale = true; topAt = null }, { rootMargin: '20% 0px' }).observe(card)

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
    poke() { poked = 0.0001 },
    /** What is under the pointer: her or a cobweb. */
    pick(x, y, reach, take) {
      if (!visible) return null
      const p = local(x, y), size = SIZE * c, out = SIDE * w / size
      if (p[0] < -(W / 2 + HUB[0]) / SIZE - out || p[0] > (W / 2 - HUB[0]) / SIZE + out || Math.abs(y - card.getBoundingClientRect().top - h / 2) > h / 2 + ENDS * w) return null
      const spider = hypot(p[0] * SIZE - her.x + HUB[0], p[1] * SIZE + her.y - HUB[1]) < 0.095 * BODY, tap = spider ? this.poke : null
      const hit = cobweb.nearest(p[0], p[1], reach / size), { motion } = cobweb
      if (hit) {
        if (take) motion.take(hit)
        return { on: spider ? 'spider' : 'silk', tap, pull: (dx, dy) => motion.pull(dx / size, -dy / size), release: () => motion.release() }
      }
      return spider ? { on: 'spider', tap, pull() {}, release() {} } : null
    },
    step(dt, { hold, still }) {
      if (poked) {
        poked += dt
        const f = fury(poked)
        if (f > 0) cobweb.motion.kick((her.x - HUB[0]) / SIZE, (HUB[1] - her.y) / SIZE, 0.3 * dt * f * sin(poked * 6), 0.4 * dt * f * sin(poked * 5 + 1), 0.3)
        if (poked > THRASH) { poked = 0; crawl.flee() }
      }
      const glow = poked ? clamp(poked / 0.15) * clamp((THRASH - poked) / 0.9) : 0
      const shaking = cobweb.motion.awake
      cobweb.motion.step(dt)
      if (!visible) return false
      if (!still) { crawl.step(dt, poked > 0); since += dt }
      // The poster is pulled through the air by the scroll.
      const { top } = card.getBoundingClientRect(), moved = topAt == null || Math.abs(top - topAt) > h ? 0 : top - topAt
      topAt = top
      const airy = !still && dt > 0 && wisps.step(dt, -moved / dt / w, 0.35 * fury(poked))
      const mx = SIDE * w * dpr, my = ENDS * w * dpr, redraw = shaking || stale || glow !== thin
      const look = { unit: max(0.62, c * 0.72) * dpr, fade: 1 - 0.6 * glow, paper: '#edebe6', ink: '#121212', card: { x: mx, y: my, w: w * dpr, h: h * dpr } }
      if (redraw) {
        thin = glow
        const ctx = sheet.getContext('2d'), shape = new Path2D()
        shape.rect(look.card.x, look.card.y, look.card.w, look.card.h)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, sheet.width, sheet.height)
        cobweb.draw(ctx, {
          x: mx + (w / 2 + HUB[0] * c) * dpr, y: my + (h / 2 + HUB[1] * c) * dpr, size: SIZE * c * dpr,
          ...look, shape,
        })
      }
      if (redraw || airy || (!still && tick % 2 === 0)) {
        const ctx = cover.getContext('2d')
        ctx.clearRect(0, 0, cover.width, cover.height)
        ctx.drawImage(sheet, 0, 0)
        wisps.draw(ctx, look)
      }
      // A device that cannot keep up gets her at half the rate.
      tick++
      if (dt) pace += (dt - pace) * 0.06
      if (!stale && (still || (pace > 0.024 && !poked && tick % 2))) return false
      stale = false
      const ground = { x: w / 2, y: h / 2, size: BODY * c }
      paint({
        night: 1, yaw: 0, pitch: 0,
        body: { x: ground.x + her.x * c, y: ground.y + her.y * c, size: ground.size, turn: her.turn, on: 'page', phase: 0, weave: 1, planted: 1, thread: 0, thrash: poked, walker, ground },
      }, stage.width, stage.height, hold, min(0.05, since))
      since = 0
      button.style.transform = `translate(${((her.x - HUB[0]) * c).toFixed(1)}px, ${((her.y - HUB[1]) * c).toFixed(1)}px)`
      const ctx = stage.getContext('2d')
      ctx.clearRect(0, 0, stage.width, stage.height)
      ctx.globalAlpha = 0.72 + 0.28 * glow
      ctx.drawImage(canvas, 0, 0, stage.width, stage.height, 0, 0, stage.width, stage.height)
      return true
    },
  }
}
