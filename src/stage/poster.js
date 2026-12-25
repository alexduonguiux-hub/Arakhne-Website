import { createCobweb } from './cobweb.js'
import { fury, THRASH } from './thrash.js'
import { clamp, hypot, max, min, sin } from './math.js'

// The specimen poster: a second, smaller stage with its own web, and old cobwebs over the
// letters. Poke the spider and she fights: she brightens, her web shakes with her, and the
// cobwebs only sway and thin out, so that nothing hides her.
// Lengths are in the 464 px of the Figma frame.
const W = 464, HUB = [13.5, 37.4], SIZE = 1980, MARGIN = 0.16
const ratio = 464 / 682.05

export function createPoster({ card, stage, cover }, { web, canvas, paint }) {
  const motion = web.createMotion()
  const cobweb = createCobweb({ width: W / SIZE, left: -(W / 2 + HUB[0]) / SIZE, top: (W / ratio / 2 + HUB[1]) / SIZE })
  let c = 1, w = 0, h = 0, dpr = 1, visible = false, poked = 0, tick = 0, stale = true, thin = 0
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; stale = true }).observe(card)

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
      cover.width = Math.round(w * (1 + 2 * MARGIN) * dpr); cover.height = Math.round((h + 2 * MARGIN * w) * dpr)
      stale = true
    },
    poke() { poked = 0.0001 },
    /** What is under the pointer: her, a cobweb, or a strand of her web. */
    pick(x, y, reach, take) {
      if (!visible) return null
      const p = local(x, y), size = SIZE * c, out = MARGIN * w / size
      if (p[0] < -(W / 2 + HUB[0]) / SIZE - out || p[0] > (W / 2 - HUB[0]) / SIZE + out || Math.abs(y - card.getBoundingClientRect().top - h / 2) > h / 2 + MARGIN * w) return null
      const on = hypot(p[0], p[1]) < 0.07 ? 'spider' : 'silk'
      const inside = Math.abs(p[0] + HUB[0] / SIZE) < W / 2 / SIZE && Math.abs(y - card.getBoundingClientRect().top - h / 2) < h / 2
      for (const net of [{ find: cobweb.nearest, motion: cobweb.motion }, inside && { find: web.nearest, motion }]) {
        const hit = net && net.find(p[0], p[1], reach / size)
        if (!hit) continue
        if (take) net.motion.take(hit)
        return { on, tap: on === 'spider' ? this.poke : null, pull: (dx, dy) => net.motion.pull(dx / size, -dy / size), release: () => net.motion.release() }
      }
      return on === 'spider' ? { on, tap: this.poke, pull() {}, release() {} } : null
    },
    step(dt, { hold, pointer, still }) {
      if (poked) {
        poked += dt
        const f = fury(poked), jolt = k => (Math.random() - 0.5) * 2 * k * f
        if (f > 0) {
          // Eight feet and a body, all pulling on the web at once.
          motion.shove(0, 0, jolt(0.08), jolt(0.08))
          for (let i = 0; i < 4; i++) motion.kick((i % 2 ? 1 : -1) * (0.05 + 0.08 * Math.random()), (Math.random() - 0.5) * 0.3, jolt(0.6), jolt(0.6), 0.045)
          cobweb.motion.kick(0, 0, 1.1 * dt * f * sin(poked * 9), 1.4 * dt * f * sin(poked * 7 + 1), 0.3)
        }
        if (poked > THRASH) poked = 0
      }
      const glow = poked ? clamp(poked / 0.15) * clamp((THRASH - poked) / 0.9) : 0
      motion.step(dt)
      const shaking = cobweb.motion.awake
      cobweb.motion.step(dt)
      if (!visible) return false
      if (shaking || stale || glow !== thin) {
        thin = glow
        const ctx = cover.getContext('2d'), m = MARGIN * w * dpr
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, cover.width, cover.height)
        cobweb.draw(ctx, {
          x: m + (w / 2 + HUB[0] * c) * dpr, y: m + (h / 2 + HUB[1] * c) * dpr, size: SIZE * c * dpr, unit: max(0.62, c * 0.72) * dpr,
          fade: 1 - 0.5 * glow, paper: '#edebe6', ink: '#121212', card: { x: m, y: m, w: w * dpr, h: h * dpr },
        })
      }
      const busy = poked || motion.awake
      if (!stale && !busy && (still || ++tick % 2)) return false
      stale = false
      const at = { x: w / 2 + HUB[0] * c, y: h / 2 + HUB[1] * c, size: SIZE * c, spin: 1 }
      paint({
        web: { ...at, alpha: 1 - 0.5 * glow }, motion, night: 1, yaw: 0, pitch: 0,
        body: { ...at, on: 'web', phase: 0, weave: 1, planted: 0, turn: 0, thread: 1, thrash: poked },
      }, stage.width, stage.height, [pointer.x * 0.9, pointer.y * 0.9], hold)
      const ctx = stage.getContext('2d')
      ctx.clearRect(0, 0, stage.width, stage.height)
      ctx.globalAlpha = 0.5 + 0.5 * glow
      ctx.drawImage(canvas, 0, 0, stage.width, stage.height, 0, 0, stage.width, stage.height)
      return true
    },
  }
}
