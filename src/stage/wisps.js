import { clamp, exp, floor, hypot, max, min, sin, PI } from './math.js'

// Torn cobweb caught on the edges of the specimen poster. Each tatter is a little veil: a few
// ribs of light, inextensible links, held together by slack threads, hanging in moving air.
// When the page scrolls the poster is dragged through that air, so the veils stream out
// behind it, flutter, and float back down. Lengths are in poster widths, y downwards.
const FOOT = 682.05 / 464, ROWS = 10
const GRAVITY = 1.5, DRAG = 6.5 // so light that they fall at about a quarter of a width a second

// Where each hangs: from one point of the edge to another, how many ribs, how long, and how far it stands off sideways.
const TATTERS = [
  { a: [0.03, FOOT], b: [0.36, FOOT], ribs: 7, long: 0.36, off: -0.04 },
  { a: [0.55, FOOT], b: [0.98, FOOT], ribs: 9, long: 0.44, off: 0.05 },
  { a: [0, 0.92], b: [0, 1.4], ribs: 7, long: 0.34, off: -0.5 },
  { a: [0, 0.1], b: [0, 0.52], ribs: 7, long: 0.36, off: -0.46 },
  { a: [1, 0.04], b: [1, 0.42], ribs: 6, long: 0.38, off: 0.46 },
  { a: [1, 0.78], b: [1, 1.24], ribs: 7, long: 0.4, off: 0.5 },
  { a: [0.01, 0], b: [0.28, 0], ribs: 5, long: 0.2, off: -0.3 },
  { a: [0.72, 0], b: [0.99, 0], ribs: 5, long: 0.22, off: 0.34 },
  // single threads that have come loose
  ...[[0.13, FOOT, 0.46, -0.05], [0.43, FOOT, 0.4, 0.04], [0.47, FOOT, 0.27, -0.03], [0.8, FOOT, 0.47, 0.06], [0, 0.6, 0.4, -0.3], [0, 1.18, 0.44, -0.36], [1, 0.5, 0.46, 0.32], [1, 1.02, 0.42, 0.4], [0.2, 0, 0.24, -0.2], [0.9, 0, 0.3, 0.3]]
    .map(([x, y, long, off]) => ({ a: [x, y], b: [x, y], ribs: 1, long, off })),
]
const dice = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647
const mix = (a, b, t) => a + (b - a) * t

export function createWisps() {
  const at = [], links = [], held = [], push = [], beat = [], threads = new Map(), motes = []
  TATTERS.forEach(({ a, b, ribs, long, off }, n) => {
    const random = dice(97 + n * 61), first = at.length / 2, span = hypot(b[0] - a[0], b[1] - a[1]) / max(1, ribs - 1), lean = random() * 6.3
    for (let r = 0; r < ribs; r++) {
      const u = ribs > 1 ? r / (ribs - 1) : 0, x = mix(a[0], b[0], u), y = mix(a[1], b[1], u)
      const reach = long * (ribs > 1 ? (0.55 + 0.45 * random()) * (0.75 + 0.25 * sin(PI * u)) : 1) / ROWS
      for (let j = 0; j <= ROWS; j++) {
        const me = at.length / 2
        at.push(x + off * reach * j, y + reach * j * 0.9); held.push(j === 0); push.push(off); beat.push(lean + r * 0.55)
        if (j) links.push([me - 1, me, reach, true])
        // Threads across give way when pushed together, and gather the veil towards its end.
        if (r) links.push([me - ROWS - 1, me, span * (1 - 0.3 * (j / ROWS)) * (0.95 + 0.25 * random()), false])
      }
    }
    /** A thread over the veil, between two places given as (rib, row). */
    const lay = (r0, s0, r1, s1, alpha, wide, sag = 0) => {
      const key = `${alpha}|${wide}`, count = 12, run = []
      const phase = random() * 6.3, stray = 0.003 + random() * 0.009
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1), r = clamp(mix(r0, r1, t) / max(1, ribs - 1)) * max(1, ribs - 1), s = min(ROWS, mix(s0, s1, t) + sag * sin(PI * t))
        const i0 = min(max(0, ribs - 2), floor(r)), j0 = min(ROWS - 1, floor(s)), k = first + i0 * (ROWS + 1) + j0, ends = sin(PI * t)
        run.push(k, ribs > 1 ? k + ROWS + 1 : k, r - i0, s - j0, stray * ends * sin(phase + t * 5), stray * ends * sin(phase * 2 + t * 4))
      }
      if (!threads.has(key)) threads.set(key, [])
      threads.get(key).push(run)
      return run
    }
    const last = ribs - 1, shade = k => Math.round(k * 10) / 10
    if (!last) { lay(0, 0, 0, ROWS, 0.6, 0.6); lay(0, 0, 0, ROWS * 0.7, 0.3, 0.4); motes.push([[first + ROWS - 1, first + ROWS - 1, 0, 1, 0, 0], 0.9, 0.5]); return }
    // Haze where the sheet is still thick, then threads down it, slack ones across, and dust.
    for (let i = 0; i < ribs * 2; i++) { const r = random() * last; lay(r, 0, r, ROWS * (0.35 + 0.35 * random()), 0.022, 14) }
    for (let r = 0; r < ribs; r++) lay(r, 0, r, ROWS, shade(0.3 + 0.2 * random()), 0.6)
    for (let i = 0; i < ribs * 5; i++) { const r = random() * last, from = random() ** 2 * 4; lay(r, from, r + (random() - 0.5) * 1.4, min(ROWS, from + 3 + random() * 7), shade(0.12 + random() * 0.3), 0.42) }
    for (let i = 0; i < last * 6; i++) { const r = random() * last, row = random() ** 1.4 * 9; lay(r, row, r + 0.8 + random() * 1.8, row + (random() - 0.5) * 1.6, shade(0.12 + random() * 0.26), 0.42, 0.3 + random() * 1.6) }
    for (let i = 0; i < ribs * 3; i++) { const row = random() ** 1.3 * ROWS, run = lay(random() * last, row, random() * last, min(ROWS, row + random()), 0.1, 0.4); motes.push([run.slice(24, 30), 0.35 + random() ** 3 * 0.9, 0.25 + random() * 0.4]) }
  })

  const n = at.length / 2, now = Float32Array.from(at), was = Float32Array.from(at)
  let blow = 0, stir = 0, phase = 0, slow = 0

  function advance(h) {
    const gust = 0.06 + 0.52 * stir, keep = 1 - DRAG * h
    for (let i = 0; i < n; i++) {
      if (held[i]) continue
      const x = now[i * 2], y = now[i * 2 + 1], p = beat[i]
      // Eddies run along with the wind, so a wave travels down every strand.
      const run = blow < 0 ? -y : y
      const wx = gust * (0.62 * sin(phase - run * 13 + p) + 0.38 * sin(phase * 1.73 - run * 21 + p * 2.3)) + 0.05 * sin(slow * 0.8 + y * 3)
      const wy = blow + gust * 0.45 * sin(phase * 1.31 + x * 11 + p * 1.7)
      const nx = x + (x - was[i * 2]) * keep + (DRAG * wx + GRAVITY * push[i]) * h * h
      const ny = y + (y - was[i * 2 + 1]) * keep + (DRAG * wy + GRAVITY) * h * h
      was[i * 2] = x; was[i * 2 + 1] = y; now[i * 2] = nx; now[i * 2 + 1] = ny
    }
    for (let round = 0; round < 7; round++) for (const [a, b, rest, firm] of links) {
      const dx = now[b * 2] - now[a * 2], dy = now[b * 2 + 1] - now[a * 2 + 1], d = hypot(dx, dy) || 1e-6
      if (!firm && d < rest) continue
      const wa = held[a] ? 0 : 1, wb = held[b] ? 0 : 1
      if (!(wa + wb)) continue
      const k = ((d - rest) / d / (wa + wb)) * (firm ? 1 : 0.35)
      now[a * 2] += dx * k * wa; now[a * 2 + 1] += dy * k * wa
      now[b * 2] -= dx * k * wb; now[b * 2 + 1] -= dy * k * wb
    }
  }
  for (let i = 0; i < 500; i++) advance(1 / 120)

  return {
    /** `wind` is the air passing the poster, in widths a second; `jolt` shakes it. True while they are properly in the air. */
    step(dt, wind, jolt = 0) {
      dt = min(dt, 0.034)
      blow += (clamp(wind, -4.5, 4.5) - blow) * (1 - exp(-dt * 14))
      // The air stays troubled for a while after the poster has stopped.
      stir = max(Math.abs(blow), jolt, stir * exp(-dt * 1.2))
      phase += dt * (1.5 + 4.6 * min(stir, 2.6)); slow += dt
      advance(dt / 2); advance(dt / 2)
      return stir > 0.12
    },
    /** x, y is the poster's corner on the canvas and `size` its width; `fade` thins what lies on it. */
    draw(ctx, { unit, fade, paper, ink, card }) {
      const { x, y, w: size } = card
      const place = (run, i, k) => {
        const a = run[i] * 2 + k, b = run[i + 1] * 2 + k, g = run[i + 2], h = run[i + 3]
        return (k ? y : x) + (mix(mix(now[a], now[a + 2], h), mix(now[b], now[b + 2], h), g) + run[i + 4 + k]) * size
      }
      ctx.lineCap = ctx.lineJoin = 'round'
      const paths = [...threads].map(([key, runs]) => {
        const path = new Path2D()
        for (const run of runs) {
          let px = place(run, 0, 0), py = place(run, 0, 1)
          path.moveTo(px, py)
          for (let i = 6; i < run.length; i += 6) { const qx = place(run, i, 0), qy = place(run, i, 1); path.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2); px = qx; py = qy }
          path.lineTo(px, py)
        }
        return [...key.split('|').map(Number), path]
      })
      const specks = motes.map(([run, radius, alpha]) => [place(run, 0, 0), place(run, 0, 1), radius * unit, alpha])
      for (const inside of [true, false]) {
        ctx.save()
        ctx.beginPath()
        if (!inside) ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height)
        ctx.rect(card.x, card.y, card.w, card.h)
        ctx.clip('evenodd')
        ctx.fillStyle = ctx.strokeStyle = inside ? paper : ink
        const strength = inside ? 0.9 * fade : 1
        for (const [alpha, wide, path] of paths) { ctx.globalAlpha = alpha * strength; ctx.lineWidth = wide * unit; ctx.stroke(path) }
        for (const [px, py, radius, alpha] of specks) { ctx.globalAlpha = alpha * strength; ctx.beginPath(); ctx.arc(px, py, radius, 0, 2 * PI); ctx.fill() }
        ctx.restore()
      }
    },
  }
}
