import { clamp, lerp, ramp, smooth, sin, PI } from './math.js'

// The storyboard. Positions are the ones in the 1512 × 982 Figma frames: `x` from the
// centre line, scale in pixels per metre of model. Each beat is a still from the design;
// each transition below says how the spider and her web travel between two of them.
// Beats: 0 hero, 1 web, 2 glyph count, 3 myth, 4 languages, 5 specimens, 6 tester and glyphs, 7 thread, 8 price.

const CREAM = [237, 235, 230], MINT = [194, 222, 218], NIGHT = [18, 18, 18]
const tones = [CREAM, CREAM, MINT, CREAM, NIGHT, CREAM, CREAM, MINT, MINT]

const CYCLE = 0.257 // metres climbed in one Descend or Ascend clip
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
  const cx = W / 2
  const hang = (y, size) => ({ x: cx - 2 * k, y, size: size * k })
  const web = (x, y, size, alpha) => ({ x: cx + x * k, y: y * H, size: size * k, alpha })
  return {
    W, H, k,
    above: -0.2 * 2018 * k, // out of sight over the top edge
    heroBody: hang(heroTop - (portrait ? 70 : 88) * k, 1513),
    heroWeb: web(portrait ? 0 : 14, portrait ? 0.76 : 0.849, 1789, 1),
    crawl: portrait
      ? { x: -0.27 * W, y: -0.05 * H, bend: 0.3 }
      : { x: -575.6 * k, y: -0.0675 * H, bend: 1 },
    countWeb: web(portrait ? 0 : 18.6, 0.55, 2645 * near, 0.3),
    mythBody: hang(portrait ? 0.32 * H : 0.3305 * H, 2018 * (portrait ? 0.9 : 1)),
    nightWeb: web(0, 0.508, 3193 * near, 1),
    specimenWeb: web(portrait ? 0 : 20, 0.555, 2889 * near, 0.4),
    threadBody: hang(threadTop + 58 * k, 2018 * (portrait ? 0.9 : 1)),
    priceBody: hang(H + 168.6 * k, 2018 * (portrait ? 0.9 : 1)),
  }
}

const hung = (body, from, extra) => ({
  ...body, on: 'thread', phase: (body.y - from) / (CYCLE * body.size), weave: 0, planted: 0, turn: 0, thread: 1, ...extra,
})

/** Rest state of beat i, q runs 0 → 1 while the page is held on it. */
function rest(L, i, q) {
  switch (i) {
    case 0: return { body: hung(L.heroBody, L.heroBody.y) }
    case 1: return hero(L, 1)
    case 2: return { web: { ...L.countWeb, size: L.countWeb.size * (1 + 0.07 * q), spin: 1 } }
    case 3: return { body: hung(L.mythBody, L.mythBody.y) }
    case 4: {
      const web = { ...L.nightWeb, spin: 1 }
      return { web, body: { x: web.x, y: web.y, size: web.size * BIG, on: 'web', weave: 1, planted: 0, phase: 0, turn: 0, thread: 1 }, opacity: 0.5 }
    }
    case 5: return { web: { ...L.specimenWeb, spin: 1 } }
    case 7: return { body: hung(L.threadBody, L.threadBody.y) }
    case 8: return { body: hung(L.priceBody, L.priceBody.y) }
    default: return {}
  }
}

// 1 → 2: she runs down her thread, spins the web, then walks off to its lower left.
function hero(L, t) {
  const drop = smooth(clamp((t - 0.02) / 0.34)), a = L.heroBody, w = L.heroWeb
  const web = { ...w, spin: clamp((t - 0.24) / 0.26) }
  const q = smooth(clamp((t - 0.54) / 0.45)), c = L.crawl
  const at = {
    x: lerp(a.x, w.x, drop) + bezier(0, c.x * 0.26, c.x * 0.68, c.x, q),
    y: lerp(a.y, w.y, drop) - bezier(0, -c.y * 0.5 * c.bend, -c.y * 0.95 * c.bend, c.y, q),
    size: lerp(a.size, a.size * 1.1236, drop),
  }
  return {
    web, title: smooth(clamp(t / 0.36)),
    pitch: 0.42 * sin(PI * smooth(clamp((t - 0.12) / 0.8))),
    body: {
      ...at, on: 'thread', phase: ((w.y - a.y) * drop) / (CYCLE * a.size), weave: ramp(t, 0.28, 0.38), spin: web.spin, planted: ramp(t, 0.5, 0.57),
      turn: -(lerp(0, 78, ramp(q, 0, 0.36)) - 24.32 * ramp(q, 0.45, 1)) * deg, thread: 1 - ramp(t, 0.5, 0.58),
    },
  }
}

// She lets herself down from above on a fresh thread, turning as she comes.
const arrive = (body, L, t) => {
  const e = 1 - (1 - t) ** 2.4
  return { ...hung({ ...body, y: lerp(L.above, body.y, e) }, body.y), yaw: 1.5 * (1 - e) }
}

const transitions = [
  hero,
  // 2 → 3: the camera moves in on the web and she walks out of frame.
  (L, t) => {
    const e = smooth(t), web = { ...between(L.heroWeb, L.countWeb, e), spin: 1 }
    web.alpha = lerp(1, 0.3, ramp(t, 0, 0.7))
    const ratio = web.size / L.heroWeb.size, away = 0.29 * e * web.size
    return {
      web, title: 1, pitch: 0.3 * sin(PI * e),
      body: t > 0.97 ? null : {
        x: web.x + L.crawl.x * ratio - away, y: web.y - L.crawl.y * ratio + 0.22 * away, size: L.heroBody.size * 1.1236 * ratio,
        on: 'web', phase: 0, weave: 1, planted: 1, turn: -(53.68 + 26 * ramp(t, 0, 0.4)) * deg, thread: 0,
      },
    }
  },
  // 3 → 4: the web gathers to its hub, she comes down in front of it.
  (L, t) => ({
    web: t > 0.7 ? null : { ...L.countWeb, size: L.countWeb.size * 1.07, spin: 1 - ramp(t, 0.02, 0.66) },
    body: t < 0.3 ? null : arrive(L.mythBody, L, (t - 0.3) / 0.7),
  }),
  // 4 → 5: "ever since, she has continued to weave" — push in while the Weave clip bursts open.
  (L, t) => {
    const e = ramp(t, 0.04, 0.92), a = L.mythBody, b = L.nightWeb
    const at = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), size: lerp(a.size, b.size, e) }
    const spin = clamp((t - 0.16) / 0.76)
    return {
      web: { ...at, alpha: 1, spin },
      body: { ...at, size: at.size * lerp(1, BIG, e), on: 'thread', phase: 0, weave: ramp(t, 0.1, 0.2), spin, planted: 0, turn: 0, thread: 1 },
      yaw: -0.5 * sin(PI * e), pitch: 0.24 * sin(PI * e), opacity: lerp(1, 0.5, ramp(t, 0.5, 0.95)),
    }
  },
  // 6 → 7: the Ascend clip takes her back up the thread; the web stays.
  (L, t) => {
    const e = smooth(t), web = { ...between(L.nightWeb, L.specimenWeb, e), spin: 1 }
    const climb = clamp(t / 0.74)
    return {
      web, opacity: lerp(0.5, 1, ramp(t, 0.36, 0.8)), pitch: -0.22 * sin(PI * e),
      body: climb >= 1 ? null : { x: web.x, y: web.y, size: web.size * BIG, on: 'climb', climb, weave: 1, planted: 0, phase: 0, turn: 0, thread: 1 - ramp(t, 0.6, 0.74) },
    }
  },
  (L, t) => ({ web: { ...L.specimenWeb, spin: 1 - ramp(t, 0.1, 0.9), alpha: 0.4 * (1 - ramp(t, 0.55, 0.95)) } }),
  (L, t) => ({ body: t < 0.2 ? null : arrive(L.threadBody, L, (t - 0.2) / 0.8) }),
  (L, t) => {
    // Two whole cycles of the Descend clip, so she lands in the pose of the design.
    const e = smooth(t), y = lerp(L.threadBody.y, L.priceBody.y, e)
    return { body: { ...hung({ ...L.threadBody, y }, y), phase: 2 * e }, yaw: 0.9 * sin(PI * smooth(t)) }
  },
]

/** The picture for beat `i`, `t` of the way to the next one (or resting at `q`). */
export function frame(L, i, t, q) {
  const s = t > 0 ? transitions[i](L, t) : rest(L, i, q)
  return { web: null, body: null, opacity: 1, yaw: 0, pitch: 0, title: i > 0 ? 1 : 0, ...s }
}

/** Page colour for beat `i`: it turns once she is under way, never half-way for long. */
export const tone = (i, t) => tones[t > 0.4 ? i + 1 : i]
export const isNight = colour => colour === NIGHT
