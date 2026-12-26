import { clamp, exp, floor, hypot, max, min, sin, PI } from './math.js'

// Torn cobweb caught on the edges of the specimen poster, and on the cobwebs over the headlines.
// Each tatter is a little veil: a few ribs of light, inextensible links, held together by slack
// threads, hanging in moving air. When the page scrolls it is dragged through that air, so the
// veils stream out behind it, flutter, and float back down. Lengths are in poster widths, y downwards.
const FOOT = 682.05 / 464, ROWS = 10
const GRAVITY = 1.5, DRAG = 6.5 // so light that they fall at about a quarter of a width a second

// Where each hangs: from one point of the edge to another, how many ribs, how long, and how far
// it stands off sideways. Instead of `a` and `b`, `tie(u)` can give a place that moves.
const POSTER = [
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

const LAY = 0.4 // share of the spinning that one thread takes

export function createWisps(tatters = POSTER, seed = 97) {
  const at = [], links = [], held = [], push = [], beat = [], threads = new Map(), motes = [], ties = []
  let laid = 0
  tatters.forEach(({ a, b, tie, ribs, long, off }, n) => {
    const random = dice(seed + n * 61), first = at.length / 2, lean = random() * 6.3
    // Ribs at any distance from one another: here it has gathered, there it is torn open.
    const gaps = Array.from({ length: max(0, ribs - 1) }, () => 0.25 + random() ** 2 * 2.2), whole = gaps.reduce((sum, g) => sum + g, 0)
    const along = r => (ribs > 1 ? gaps.slice(0, r).reduce((sum, g) => sum + g, 0) / whole : 0)
    const tops = Array.from({ length: ribs }, (_, r) => {
      const u = along(r), place = tie?.(u)
      if (place) ties.push([first + r * (ROWS + 1), place])
      return place ? place() : [mix(a[0], b[0], u), mix(a[1], b[1], u)]
    })
    for (let r = 0; r < ribs; r++) {
      const u = along(r), [x, y] = tops[r], span = r ? hypot(x - tops[r - 1][0], y - tops[r - 1][1]) : 0
      const reach = long * (ribs > 1 ? (0.35 + 0.65 * random()) * (0.75 + 0.25 * sin(PI * u)) : 1) / ROWS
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
      const v = sin(++laid * 12.9898) * 43758.5453
      run.from = (v - floor(v)) * (1 - LAY)
      return run
    }
    // Most threads keep to a few of the ribs.
    const heavy = [0, 1, 2].map(() => random() * (ribs - 1)), rib = () => (random() < 0.3 ? random() * (ribs - 1) : clamp((heavy[floor(random() * 3)] + (random() + random() - 1) * 0.9) / max(1, ribs - 1)) * (ribs - 1))
    const last = ribs - 1, shade = k => Math.round(k * 10) / 10
    if (!last) { lay(0, 0, 0, ROWS, 0.6, 0.6); lay(0, 0, 0, ROWS * 0.7, 0.3, 0.4); motes.push([[first + ROWS - 1, first + ROWS - 1, 0, 1, 0, 0], 0.9, 0.5]); return }
    // Haze where the sheet is still thick, then threads down it, slack ones across, and dust.
    for (let i = 0; i < ribs * 2; i++) { const r = rib(); lay(r, 0, r, ROWS * (0.15 + 0.55 * random() ** 1.5), 0.02, [8, 14, 20][i % 3]) }
    for (let r = 0; r < ribs; r++) lay(r, 0, r, ROWS, shade(0.3 + 0.2 * random()), 0.6)
    for (let i = 0; i < ribs * 5; i++) { const r = rib(), from = random() ** 2 * 4; lay(r, from, r + (random() - 0.5) * 1.4, min(ROWS, from + 3 + random() * 7), shade(0.12 + random() * 0.3), 0.42) }
    for (let i = 0; i < last * 6; i++) { const r = rib(), row = random() ** 1.4 * 9; lay(r, row, r + 0.8 + random() * 1.8, row + (random() - 0.5) * 1.6, shade(0.12 + random() * 0.26), 0.42, 0.3 + random() * 1.6) }
    for (let i = 0; i < ribs * 3; i++) { const row = random() ** 1.3 * ROWS, run = lay(rib(), row, rib(), min(ROWS, row + random()), 0.1, 0.4); motes.push([run.slice(24, 30), 0.35 + random() ** 3 * 0.9, 0.25 + random() * 0.4]) }
  })

  const n = at.length / 2, now = Float32Array.from(at), was = Float32Array.from(at)
  let blow = 0, stir = 0, phase = 0, slow = 0

  // The links as plain rows of numbers, which is several times as quick to go through: from where to
  // where in `now`, how long, how far each end gives way, and whether it only pulls.
  const real = links.filter(([a, b]) => !(held[a] && held[b])), count = real.length
  const from = Int32Array.from(real, l => l[0] * 2), to = Int32Array.from(real, l => l[1] * 2), rest = Float64Array.from(real, l => l[2]), slack = Uint8Array.from(real, l => (l[3] ? 0 : 1))
  const give = (l, end) => (held[l[end]] ? 0 : (l[3] ? 1 : 0.35) / ((held[l[0]] ? 0 : 1) + (held[l[1]] ? 0 : 1)))
  const giveA = Float64Array.from(real, l => give(l, 0)), giveB = Float64Array.from(real, l => give(l, 1)), still = Uint8Array.from(held, Number), beats = Float64Array.from(beat), pushes = Float64Array.from(push)

  function advance(h) {
    for (const [i, place] of ties) { const [x, y] = place(); now[i * 2] = was[i * 2] = x; now[i * 2 + 1] = was[i * 2 + 1] = y }
    const gust = 0.06 + 0.52 * stir, keep = 1 - DRAG * h, way = blow < 0 ? -1 : 1
    for (let i = 0; i < n; i++) {
      if (still[i]) continue
      const x = now[i * 2], y = now[i * 2 + 1], p = beats[i]
      // Eddies run along with the wind, so a wave travels down every strand.
      const run = way * y
      const wx = gust * (0.62 * Math.sin(phase - run * 13 + p) + 0.38 * Math.sin(phase * 1.73 - run * 21 + p * 2.3)) + 0.05 * Math.sin(slow * 0.8 + y * 3)
      const wy = blow + gust * 0.45 * Math.sin(phase * 1.31 + x * 11 + p * 1.7)
      const nx = x + (x - was[i * 2]) * keep + (DRAG * wx + GRAVITY * pushes[i]) * h * h
      const ny = y + (y - was[i * 2 + 1]) * keep + (DRAG * wy + GRAVITY) * h * h
      was[i * 2] = x; was[i * 2 + 1] = y; now[i * 2] = nx; now[i * 2 + 1] = ny
    }
    for (let round = 0; round < 7; round++) for (let l = 0; l < count; l++) {
      const a = from[l], b = to[l], dx = now[b] - now[a], dy = now[b + 1] - now[a + 1], d = Math.sqrt(dx * dx + dy * dy) || 1e-6, long = rest[l]
      if (slack[l] && d < long) continue
      const k = (d - long) / d, ka = k * giveA[l], kb = k * giveB[l]
      now[a] += dx * ka; now[a + 1] += dy * ka
      now[b] -= dx * kb; now[b + 1] -= dy * kb
    }
  }
  // They have been hanging there for a while. That is worked out bit by bit when there is time for it (true
  // once it is done), or at the latest when they are looked at.
  let ahead = 500
  const settle = (rounds = ahead) => { for (rounds = min(rounds, ahead); rounds > 0; rounds--) { advance(1 / 120); ahead-- } return !ahead }

  return {
    settle,
    /** `wind` is the air passing the poster, in widths a second; `jolt` shakes it. True while they are properly in the air. */
    step(dt, wind) {
      if (ahead) settle()
      dt = min(dt, 0.034)
      blow += (clamp(wind, -4.5, 4.5) - blow) * (1 - exp(-dt * 14))
      // The air stays troubled for a while after the poster has stopped.
      stir = max(Math.abs(blow), stir * exp(-dt * 1.2))
      phase += dt * (1.5 + 4.6 * min(stir, 2.6)); slow += dt
      advance(dt / 2); advance(dt / 2)
      return stir > 0.12
    },
    /** `size` is px per poster width and x, y the origin on the canvas; the rest is as for the cobwebs. */
    draw(ctx, { x, y, size, unit, paper, ink, shape, spun = 1, dust = 1 }) {
      if (ahead) settle()
      const place = (run, i, k) => {
        const a = run[i] * 2 + k, b = run[i + 1] * 2 + k, g = run[i + 2], h = run[i + 3]
        return (k ? y : x) + (mix(mix(now[a], now[a + 2], h), mix(now[b], now[b + 2], h), g) + run[i + 4 + k]) * size
      }
      ctx.save()
      ctx.fillStyle = ctx.strokeStyle = ink
      for (const [key, runs] of threads) {
        const [alpha, wide] = key.split('|').map(Number)
        ctx.globalAlpha = alpha; ctx.lineWidth = wide * unit
        // Hairs need no round ends, and are far quicker to draw without.
        ctx.lineCap = wide > 5 ? 'round' : 'butt'; ctx.lineJoin = wide > 5 ? 'round' : 'bevel'
        ctx.beginPath()
        for (const run of runs) {
          const last = spun < 1 ? floor(clamp((spun - run.from) / LAY) * (run.length / 6 - 1)) * 6 : run.length - 6
          if (last <= 0) continue
          let px = place(run, 0, 0), py = place(run, 0, 1)
          ctx.moveTo(px, py)
          for (let i = 6; i <= last; i += 6) { const qx = place(run, i, 0), qy = place(run, i, 1); ctx.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2); px = qx; py = qy }
          ctx.lineTo(px, py)
        }
        ctx.stroke()
      }
      if (spun >= 1) for (const [run, radius, alpha] of motes) { ctx.globalAlpha = alpha; ctx.beginPath(); ctx.arc(place(run, 0, 0), place(run, 0, 1), radius * unit * dust, 0, 2 * PI); ctx.fill() }
      // Where it crosses a letter, or the poster, all silk is pale.
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = paper
      ctx.fill(shape)
      ctx.restore()
    },
  }
}
