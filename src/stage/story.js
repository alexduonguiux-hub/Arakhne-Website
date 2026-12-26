import { atan2, clamp, cos, easeOut, exp, glide, lerp, max, min, ramp, smooth, sin, PI } from './math.js'

// The storyboard. Positions are the ones in the 1512 × 982 Figma frames: `x` from the
// centre line, scale in pixels per metre of model. Each beat is a still from the design;
// each transition below says how the spider and her web travel between two of them.
// Nothing waits: while a beat is held, `q` keeps the picture drifting with the scroll.
// Beats: 0 hero, 1 web, 2 glyph count, 3 myth, 4 languages, 5 specimens, 6 tester and
// glyphs, 7 thread, 8 price, 9 questions.

const CREAM = [237, 235, 230], MINT = [194, 222, 218], NIGHT = [18, 18, 18]
const tones = [CREAM, CREAM, MINT, CREAM, NIGHT, CREAM, CREAM, MINT, MINT, CREAM]

export const CYCLE = 0.257 // metres of thread to one unit of `phase`
const BIG = 1.035 // on the dark web she is drawn a touch larger than the silk
const deg = PI / 180
const between = (a, b, t) => {
  const out = {}
  for (const k in a) out[k] = lerp(a[k], b[k], t)
  return out
}
const bezier = (a, b, c, d, t) => {
  const s = 1 - t
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d
}

/** Rest poses for the current viewport. k scales the stage, u the typography. */
export function layout({ W, H, u, portrait, heroTop, threadTop }) {
  const k = portrait ? Math.min(W / 580, H / 1000) : u
  const near = portrait ? 0.72 : 1 // close-ups are pulled back on narrow screens
  const hung = portrait ? 0.9 : 1
  const cx = W / 2
  const hang = (y, size) => ({ x: cx - 2 * k, y, size: size * k })
  const web = (x, y, size, alpha) => ({ x: cx + x * k, y: y * H, size: size * k, alpha })
  const heroWeb = web(portrait ? 0 : 14, portrait ? 0.76 : 0.849, 1789, 1)
  // Where she leaves the hero web, and the way off its left edge; in web metres, y up.
  const crawl = portrait
    ? { x: (-0.27 * W) / heroWeb.size, y: (0.05 * H) / heroWeb.size, bend: 0.3 }
    : { x: -575.6 / 1789, y: (0.0675 * H) / heroWeb.size, bend: 1 }
  const nightWeb = web(0, 0.508, 3193 * near, 1), specimenWeb = web(portrait ? 0 : 20, 0.555, 2889 * near, 0.4)
  const priceY = H + 168.6 * k
  return {
    W, H, k, crawl, sway: portrait ? 0.5 : 1, heroWeb, nightWeb, specimenWeb,
    above: -0.2 * 2018 * k, // out of sight over the top edge
    heroBody: hang(heroTop - (portrait ? 70 : 88) * k, 1513),
    countWeb: web(portrait ? 0 : 18.6, 0.55, 2645 * near, 0.3),
    mythBody: hang(portrait ? 0.32 * H : 0.3305 * H, 2018 * hung),
    threadBody: hang(threadTop + 58 * k, 2018 * hung),
    priceBody: hang(priceY, 2018 * hung),
    menuBody: { ...hang(portrait ? 0.3 * H : 0.4 * H, portrait ? 1650 : 1900), x: W * (portrait ? 0.76 : 0.74) }, // when the menu finds her away
    round: min(0.2, (0.21 * W) / (1513 * k)), // how far she strolls to either side in the hero
    // The lower right corner of the screen, from the hub of the dark web.
    corner: { x: W / 2 / specimenWeb.size, y: -(0.445 * H) / specimenWeb.size },
  }
}

const hang = (body, extra) => ({ ...body, on: 'thread', phase: 0, weave: 0, planted: 0, turn: 0, thread: 1, ...extra })

// ── Walks. `s` is how far along she actually is; stage.js keeps that at a spider's pace.
function heroWalk(L, web, s, flip) {
  const c = L.crawl, q = smooth(clamp(s)), out = max(0, s - 1)
  const x = bezier(0, c.x * 0.26, c.x * 0.68, c.x, q) - 0.34 * out
  const y = bezier(0, c.y * -0.5 * c.bend, c.y * -0.95 * c.bend, -c.y, q) - 0.07 * out
  return {
    x: web.x + x * web.size, y: web.y - y * web.size, size: web.size * 0.9503,
    turn: -(lerp(0, 78, ramp(q, 0, 0.36)) - 24.32 * ramp(q, 0.45, 1) + 26 * ramp(out, 0, 0.5)) * deg - PI * flip,
  }
}

// Out of the hub in a curve to the right, then down past the corner of the screen.
function nightWalk(L, web, s, flip) {
  const { x: w, y: h } = L.corner, q = 0.7 * s + 0.3 * smooth(s)
  const X = [0, w * 0.16, w * 1.12, w * 0.93], Y = [0, -0.06, 0.13, h - 0.3]
  const at = t => [bezier(...X, t), bezier(...Y, t)]
  const [x, y] = at(q), [ax, ay] = at(max(0, q - 0.02)), [bx, by] = at(q + 0.02)
  return {
    x: web.x + x * web.size, y: web.y - y * web.size, size: web.size * BIG,
    turn: atan2(bx - ax, ay - by) * ramp(s, 0, 0.12) + PI * flip,
  }
}
const night = (L, web, goal) => {
  const { s, flip } = L.walk('night', goal, 0.62)
  if (s > 0.985) return null
  return {
    ...nightWalk(L, web, s, flip), on: s > 0 ? 'web' : 'thread', weave: 1, spin: 1, phase: 0, thread: 1 - ramp(s, 0, 0.07), planted: ramp(s, 0, 0.05),
  }
}

// ── What the picture does while a beat is held.
const count = (L, q) => ({ ...L.countWeb, size: L.countWeb.size * (1 + 0.1 * q), y: L.countWeb.y - 0.03 * L.H * q, spin: 1 })
const myth = (L, q) => hang({ ...L.mythBody, y: L.mythBody.y + 0.07 * L.H * q, size: L.mythBody.size * (1 + 0.06 * q) }, { phase: 0.18 * q })
const dark = (L, q) => ({ ...L.nightWeb, size: L.nightWeb.size * (1 + 0.09 * q), y: L.nightWeb.y - 0.03 * L.H * q, spin: 1 })
const pale = (L, q) => ({ ...L.specimenWeb, size: L.specimenWeb.size * (1 + 0.07 * q), y: L.specimenWeb.y - 0.05 * L.H * q, spin: 1 })

function rest(L, i, q) {
  switch (i) {
    case 0: return hero(L, 0)
    case 1: return hero(L, 1)
    case 2: { const web = count(L, q); return { web, body: leaving(L, web, 2), yaw: 0.16 * q } }
    case 3: return { body: myth(L, q), yaw: 0.5 * sin(PI * q) }
    case 4: { const web = dark(L, q); return { web, body: night(L, web, 0), opacity: 0.5, yaw: 0.22 * sin(PI * 2 * q), pitch: 0.1 * q } }
    case 5: { const web = pale(L, q); return { web, body: night(L, web, 1), yaw: 0.14 * q } }
    case 7: return priced(L, 0)
    case 8: return priced(L, 1)
    case 9: return L.at('leave') < 1.98 ? priced(L, 1, 1, 6) : {}
    default: return {}
  }
}

const leaving = (L, web, goal) => {
  const { s, flip } = L.walk('hero', goal, 0.42)
  return s > 1.98 ? null : { ...heroWalk(L, web, s, flip), on: 'web', phase: 0, weave: 1, spin: 1, planted: 1, thread: 0 }
}

// The hero. As soon as the title is written the camera moves round her in one slow arc and her web opens
// from under her; she takes hold of it, cuts the thread at her tail, and from then on she is on
// her feet, strolling about her web. That much runs on a clock, in seconds from the last letter.
const SEIZE = 1.35, SEVER = 2.1, STROLL = 2.4, OPEN = 3.7
export const BURST = 0 // how long after the title
export const CUTTING = 1.1 // how long a cut thread is still to be seen
const slow = x => ((x = clamp(x)), x * x * x * (x * (6 * x - 15) + 10)) // no jerk at either end
function burst(L, t) {
  if (L.at('burst') == null) L.start('burst', OPEN) // the opening was not played
  const b = L.follow('burst', OPEN, 1 + 5 * t)
  return {
    b, turned: slow(b / 2.7), near: slow(b / 1.2) * (1 - slow((b - 0.9) / 1.8)), hold: ramp(b, 0.4, SEIZE), planted: ramp(b, SEIZE, SEIZE + 0.35), cut: max(0, b - SEVER),
    spin: 0.35 * smooth((b - 0.3) / 1.1) + 0.65 * easeOut((b - 0.3) / 1.1), snip: ramp(b, SEVER - 0.32, SEVER - 0.12) * (1 - ramp(b, SEVER, SEVER + 0.22)),
    flung: ramp(b, 0.1, 0.55) * (1 - ramp(b, 0.8, SEIZE)),
  }
}
// Her round, a flat figure of eight across the hub, in web metres. She goes by fits and starts, as spiders do.
function stroll(L, away) {
  const time = L.run('stroll', L.at('burst') > STROLL ? 1 - ramp(away, 0.05, 0.3) : 0), pause = 3.1, u = 0.3 * (time - 0.86 * (pause / (2 * PI)) * sin((2 * PI * time) / pause)), wide = L.round
  return { x: wide * sin(u), y: 0.036 * sin(2 * u), turn: atan2(wide * cos(u), -0.072 * cos(2 * u)) * ramp(time, 0, 0.7) }
}

// 1 → 2: the scroll takes her down with her web and off it to the lower left, all while the title climbs.
function hero(L, t) {
  const { b, turned, near, hold, planted, cut, spin, snip, flung } = burst(L, t), e = glide(t), a = L.heroBody, w = L.heroWeb
  const down = { x: lerp(a.x, w.x, e), y: lerp(lerp(a.y, w.y, e), 0.46 * L.H, 0.3 * near), size: lerp(a.size / 0.9503, w.size, e) * (1 + 0.4 * near) }
  const web = b > 0.3 ? { ...down, spin, hold, alpha: lerp(0.62, 1, e) } : null
  const { s, flip } = L.walk('hero', glide(clamp((t - 0.1) / 0.9)), 0.42), path = heroWalk(L, down, s, flip)
  const round = stroll(L, s), still = 1 - ramp(s, 0, 0.5)
  return {
    web, title: 0.78 * t + 0.22 * t * t, cut,
    yaw: 0.62 * turned * (1 - e), pitch: 0.6 * turned * (1 - e) + 0.3 * sin(PI * e),
    body: {
      ...path, x: path.x + round.x * still * down.size, y: path.y - round.y * still * down.size, turn: lerp(round.turn, path.turn, ramp(s, 0.02, 0.3)) * planted,
      on: planted > 0.5 ? 'web' : 'thread', phase: 0, weave: ramp(b, 0.3, 0.9), planted, thread: cut > 0 ? 0 : 1, flung, snip,
      rapt: b < OPEN, settled: ramp(s, 0.6, 1),
    },
  }
}

// She swings down from above on a fresh thread, turning as she comes.
const arrive = (body, L, t) => {
  const e = 1 - (1 - t) ** 1.9
  return hang({ ...body, y: lerp(L.above, body.y, e) }, { phase: ((L.above - body.y) * (1 - e)) / (CYCLE * body.size), swung: 0.42 * (1 - t) ** 1.2 * cos(t * 8.5), busy: 0.8 * (1 - ramp(t, 0.55, 1)) * L.going })
}

// Into the prices the camera dives under her: she turns and drops straight at the lens, legs
// flung wide. The first volley of silk throws her back out of the close-up, and while she
// writes the camera goes once round her. `close` is how near she is; below nought she has
// been thrown a little too far.
const DIVE = 0.42, VOLLEY = 0.08, NEAREST = 3.1
function plunge(L, t, now, stay) {
  const { begin, end } = L.bill, since = now - begin + VOLLEY
  const near = max(glide(clamp((t - 0.02) / DIVE)), stay ? smooth(clamp(now / 0.55)) : 0)
  const kick = since < 0 ? 1 : exp(-3 * since) * cos(4.7 * since), close = near * kick, round = 2 * PI * clamp((now - begin) / (end - begin))
  return {
    close: max(0, close),
    size: close > 0 ? 1 / lerp(1, 1 / NEAREST, close) : 1 + 0.9 * close,
    yaw: close * (0.5 - 1.7 * sin(PI * near)) + 0.45 * sin(round),
    pitch: -0.85 * Math.sign(close) * Math.abs(close) ** 0.8 + 0.16 * (cos(round) - 1),
    wide: lerp(1, 0.27, max(0, close)), // the lens
    // The silk of the first volley: a whole web flies open behind her and is gone. Not on the way back.
    web: since > 0 && since < 0.95 ? { x: L.W / 2, y: 0.5 * L.H, size: L.nightWeb.size * lerp(0.9, 1.25, since), spin: easeOut(since / 0.5), alpha: 0.85 * (1 - ramp(since, 0.25, 0.9)) * ramp(t, 0.12, 0.3), burst: true } : null,
    swing: since > 0 ? 0.3 * exp(-1.6 * since) * sin(4.6 * since) : 0,
  }
}

// She shoots the price lines out of silk. Then she takes hold of the
// page, cuts the thread at her tail and crawls down over the lines: to the bottom of the screen
// (`out` = 0), or right off it (1). The scroll starts it; from there it runs on its own clock, in seconds.
const LAND = 0.12, CUT = 0.62, GO = 0.86, OVER = 2.1 // after the last line is written
function priced(L, t, out = 0, rate = 1) {
  const { begin, end } = L.bill, gone = L.at('leave') ?? 0, stay = t > 0.3
  // On the way back she climbs up to her thread first, and only then unpicks what she wrote.
  const now = L.follow('bill', stay || gone > 0.03 ? end + OVER : 0, stay || L.at('bill') > end + CUT ? rate : 2), after = now - end
  const { s, flip } = L.walk('leave', stay && after > GO ? 1 + out : 0, stay ? 0.27 : 0.6)
  if (s > 1.98) return { prices: now }
  const a = hang(L.threadBody), y0 = lerp(a.y, 0.47 * L.H, glide(clamp(t / 0.8))), planted = ramp(after, LAND, LAND + 0.34), cut = after - CUT
  const path = u => [-0.05 * a.size * sin(PI * clamp(u)) ** 2, lerp(y0, L.priceBody.y, min(u, 1)) + 0.24 * a.size * max(0, u - 1)]
  const view = plunge(L, t, now, stay), free = 1 - planted
  const [x, y] = path(s), p = path(s - 0.02), n = path(s + 0.02), slack = cut > 0 ? 0.007 * a.size * sin(cut * 17) * exp(-cut * 6) : 0
  return {
    prices: now, cut, web: view.web,
    body: hang({ ...a, x: a.x + x, y: lerp(y, 0.5 * L.H, view.close * free) + slack, size: a.size * lerp(1, view.size, free) }, {
      on: planted > 0 ? 'page' : 'thread', planted, thread: cut > 0 ? 0 : 1, turn: atan2(n[0] - p[0], n[1] - p[1]) * ramp(s, 0, 0.06) + PI * flip,
      phase: (2 * (y0 - a.y)) / (L.priceBody.y - a.y), spin: clamp((now - begin) / (end - begin)), weave: ramp(now, begin - 0.35, begin - 0.05) * (1 - ramp(now, end - 0.3, end + 0.3)),
      // Her hind legs see to the cut.
      snip: ramp(after, 0.2, 0.4) * (1 - ramp(cut, 0, 0.2)),
      busy: ramp(t, 0.02, 0.25) * (1 - ramp(after, 0.1, 0.5)) * (stay ? 1 : L.going),
      swung: 0.2 * sin(PI * clamp(t)) * cos(t * 9), lean: view.swing, flung: ramp(view.close, 0.2, 0.75) * free, fine: view.close * free,
    }),
    yaw: view.yaw * free, pitch: view.pitch * free, wide: lerp(1, view.wide, free),
  }
}

const transitions = [
  hero,
  // 2 → 3: the camera moves in on the web and she walks out of frame.
  (L, t) => {
    const e = glide(t), web = { ...between(L.heroWeb, L.countWeb, e), spin: 1 }
    web.alpha = lerp(1, 0.3, ramp(t, 0, 0.7))
    return { web, title: 1, pitch: 0.3 * sin(PI * e), body: leaving(L, web, 1 + clamp(t / 0.62)) }
  },
  // 3 → 4: the web gathers to its hub as she swings down in front of it.
  (L, t) => ({
    web: t > 0.72 ? null : { ...count(L, 1), spin: 1 - ramp(t, 0, 0.7) },
    body: t < 0.06 ? null : arrive(L.mythBody, L, (t - 0.06) / 0.94), yaw: 0.16 * (1 - t) + 0.7 * sin(PI * t),
  }),
  // 4 → 5: "ever since, she has continued to weave" — push in while the web bursts open.
  (L, t) => {
    const e = glide(clamp(t / 0.95)), a = myth(L, 1), b = L.nightWeb
    const at = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), size: lerp(a.size, b.size, e) }
    const spin = clamp((t - 0.08) / 0.82)
    return {
      web: { ...at, alpha: 1, spin },
      body: hang({ ...at, size: at.size * lerp(1, BIG, e) }, { phase: 0.18 * (1 - t), weave: ramp(t, 0.02, 0.14), spin }),
      yaw: -0.5 * sin(PI * e), pitch: 0.24 * sin(PI * e), opacity: lerp(1, 0.5, ramp(t, 0.5, 0.95)),
    }
  },
  // 6 → 7: she walks off to the right and down past the corner; the web stays.
  (L, t) => {
    const e = glide(t), web = { ...between(dark(L, 1), pale(L, 0), e), spin: 1 }
    return { web, opacity: lerp(0.5, 1, ramp(t, 0.36, 0.7)), pitch: 0.1 * (1 - e) - 0.2 * sin(PI * e), body: night(L, web, clamp(t / 0.84)) }
  },
  (L, t) => ({ web: { ...pale(L, 1), spin: 1 - ramp(t, 0, 0.9), alpha: 0.4 * (1 - ramp(t, 0.55, 0.95)) }, yaw: 0.14 * (1 - t) }),
  (L, t) => { L.start('bill', 0); L.start('leave', 0); return { body: t < 0.1 ? null : arrive(L.threadBody, L, (t - 0.1) / 0.9) } },
  (L, t) => priced(L, t),
  // 9 → 10: she crawls on, off the bottom of the screen; the page ends on the questions.
  (L, t) => {
    if (L.at('bill') == null) { L.start('bill', L.bill.end + OVER); L.start('leave', 2) } // coming up from the end of the page
    return priced(L, 1, clamp(t / 0.35), 6)
  },
]

/** The picture for beat `i`, `t` of the way to the next one (or resting at `q`). */
export function frame(L, i, t, q) {
  const s = t > 0 ? transitions[i](L, t) : rest(L, i, q)
  return { web: null, body: null, opacity: 1, yaw: 0, pitch: 0, wide: 1, title: i > 0 ? 1 : 0, prices: i < 8 ? 0 : 99, cut: 0, ...s }
}

/** Page colour for beat `i`: it turns once she is under way, never half-way for long. */
export const tone = (i, t) => tones[t > 0.4 ? i + 1 : i]
export const isNight = colour => colour === NIGHT
