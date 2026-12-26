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
const deg = PI / 180
// How strong her web is behind each part of the page. It is there to be felt; the text is there to be read.
const FAINT = { hero: 0.29, night: 0.38, specimens: 0.2, viewer: 0.15, wide: 0.2, prices: 0.1, questions: 0.05, foot: 0.17 }
const EDGE = [0.36, 0.17, 0.36, 0.05] // the web of the hero thins out toward the sides, the top and the bottom, over so much of the screen, to so much of it
const ALONE = 0.55 // and how much of that is left once she has walked out of the picture
const leaving = (L, walk, from, to) => ramp(L.at(walk) ?? to, from, to)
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
export function layout({ W, H, u, portrait, heroTop, rise, titleBox, held, marks }) {
  const k = portrait ? Math.min(W / 580, H / 1000) : u
  const near = portrait ? 0.72 : 1 // close-ups are pulled back on narrow screens
  // On a narrow screen there is only one column, and she would sit on all of it. She is smaller there, as
  // far back as the text needs to be read; only in the dark, with the story read, does she come close.
  const large = portrait ? { hero: 1290, count: 1120, myth: 930, night: 0.8, writer: 0.48 } : { hero: 1513, count: 1420, myth: 2018, night: 1.035, writer: 0.58 }
  const cx = W / 2
  const hang = (y, size) => ({ x: cx - 2 * k, y, size: size * k })
  const web = (x, y, size, alpha) => ({ x: cx + x * k, y: y * H, size: size * k, alpha })
  // Her web hangs down over the title, and is a little larger than that on every side.
  const heroBody = hang(heroTop - (portrait ? 70 : 88) * k, large.hero), high = heroTop - heroBody.y + titleBox.height
  const plate = { x: heroBody.x, y: heroBody.y, size: max((0.62 * titleBox.width) / 0.365, (high + (portrait ? 0.2 : 0.3) * H) / 0.37) }
  const nightWeb = web(0, 0.508, 3193 * near, FAINT.night), specimenWeb = web(portrait ? 0 : 20, 0.555, 2889 * near, FAINT.specimens)
  const wideWeb = web(0, 0.508, 3193 * near, FAINT.wide)
  return {
    W, H, k, rise, plate, heroBody, sway: portrait ? 0.5 : 1, nightWeb, specimenWeb, wideWeb,
    above: -0.2 * 2018 * k, // out of sight over the top edge
    // Next to the numbers, in the corner they leave free; on a tall screen between them.
    countBody: portrait ? hang(0.4 * H, large.count) : { ...hang(0.27 * H, large.count), x: 0.815 * W },
    mythBody: hang(portrait ? 0.215 * H : 0.3305 * H, large.myth),
    // Into the dark: when she moves to the middle of the web and when she comes close, from and to; and how strong she is under the languages.
    into: portrait ? { move: [0.06, 0.46], zoom: [0.3, 0.98], web: [0.3, 0.92] } : { move: [0, 0.95], zoom: [0, 0.95], web: [0.08, 0.9] }, big: large.night, dim: portrait ? 0.4 : 0.5,
    menuBody: { ...hang(portrait ? 0.3 * H : 0.4 * H, portrait ? 1650 : 1900), x: W * (portrait ? 0.76 : 0.74) }, // when the menu finds her away
    round: min(0.2, (0.21 * W) / heroBody.size) * (heroBody.size / plate.size), // how far she strolls to either side in the hero
    // Her way over the title: across the lines to and fro, and off to the lower left; in web metres from the hub.
    cross: { x: W / plate.size, low: (plate.y - rise - (portrait ? 0.7 : 0.8) * H) / plate.size, legs: (0.19 * heroBody.size) / plate.size },
    gap: marks[2][0] - marks[1][1], // how far the page is scrolled from the end of the title to the numbers
    // The lower right corner of the screen, from the hub of the dark web.
    corner: { x: W / 2 / specimenWeb.size, y: -(0.445 * H) / specimenWeb.size },
    // Behind the guides of the glyph viewer while that is held.
    strung: strung(W, H, held),
    // Slantwise over the screen, from the hub of the web that comes out of there; and how large she is on it.
    slant: { w: W / wideWeb.size, h: H / wideWeb.size, from: portrait ? -0.74 : -0.62, to: portrait ? 0.31 : 0.365, low: portrait ? -0.37 : -0.275 }, writer: large.writer, visitor: portrait ? 0.31 : 0.29, resident: (portrait ? 1180 : 1380) * k,
  }
}

const hang = (body, extra) => ({ ...body, on: 'thread', phase: 0, weave: 0, planted: 0, turn: 0, thread: 1, ...extra })

// ── Walks. `s` is how far along she actually is; stage.js keeps that at a spider's pace.
function heroWalk(L, web, s, flip) {
  const { x: w, low, legs } = L.cross, X = [0, 0.2 * w, 0.16 * w, -0.35 * w], Y = [0, 0.16 * low, 0.86 * low, low]
  const at = t => (t < 1 ? [bezier(...X, t), bezier(...Y, t)] : [X[3] - (0.15 * w + legs) * (t - 1), Y[3] + 0.1 * low * (t - 1)])
  const [x, y] = at(clamp(s, 0, 2)), [ax, ay] = at(max(0, s - 0.04)), [bx, by] = at(s + 0.04)
  return { x: web.x + x * web.size, y: web.y - y * web.size, size: (L.heroBody.size * web.size) / L.plate.size, turn: atan2(bx - ax, ay - by) - PI * flip }
}

// Out of the hub in a curve to the right, then down past the corner of the screen.
function nightWalk(L, web, s, flip) {
  const { x: w, y: h } = L.corner, q = 0.7 * s + 0.3 * smooth(s)
  const X = [0, w * 0.16, w * 1.12, w * 0.93], Y = [0, -0.06, 0.13, h - 0.3]
  const at = t => [bezier(...X, t), bezier(...Y, t)]
  const [x, y] = at(q), [ax, ay] = at(max(0, q - 0.02)), [bx, by] = at(q + 0.02)
  return {
    x: web.x + x * web.size, y: web.y - y * web.size, size: web.size * L.big,
    turn: atan2(bx - ax, ay - by) * ramp(s, 0, 0.12) + PI * flip,
  }
}
// Once she is out of the picture she does not come back that way: whenever the page returns, by
// whatever way, she is let down from above on a fresh thread, as she was the first time.
const GONE = 0.985
const depart = L => { L.start('night', 1); L.start('drop', 0) }
const night = (L, web, goal, rate = 0.62) => {
  settled(L)
  if ((L.at('night') ?? goal) > GONE) {
    if (goal > 0.12) return depart(L), null
    L.start('night', 0)
  }
  if (L.at('drop') < 1) {
    const body = lowered(L, { x: web.x, y: web.y, size: web.size * L.big }, goal > 0.5 ? 0 : 1), d = L.at('drop') // still on her way; or up again, if she is not wanted after all
    if (d < 0.01 && goal > 0.5) depart(L)
    return body && { ...body, phase: (body.y - web.y) / (CYCLE * body.size), weave: ramp(d, 0.7, 1), spin: 1 }
  }
  if (goal === 0 && L.at('night') < 0.004) L.start('night', 0)
  const { s, flip } = L.walk('night', goal, rate)
  if (s > GONE) return depart(L), null
  return {
    ...nightWalk(L, web, s, flip), on: s > 0 ? 'web' : 'thread', weave: 1, spin: 1, phase: 0, thread: 1 - ramp(s, 0, 0.07), planted: ramp(s, 0, 0.05),
  }
}

// ── The web behind the guides of the glyph viewer. It is larger than their frame, and thins out
// before it gets to the sheet of glyphs. As the page goes on it comes out of there until it fills
// the screen, and there it stays to the end of the page.
const SPAN = [0.73, 0.8] // how wide and how high the whole web is, in its metres
function strung(W, H, { frame: { left, top, width, height }, view }) {
  const beside = view.right < 0.9 * W // the sheet is next to it, not below
  return {
    x: left + width / 2, y: top + height / 2, size: 1.5 * min(width / SPAN[0], height / SPAN[1]), alpha: FAINT.viewer, spin: clamp((H - top) / (0.95 * height)),
    clip: [-W, beside ? -H : view.top, beside ? view.right + 14 : 2 * W, beside ? 2 * H : view.bottom], soft: beside ? 90 : 26,
  }
}
function framed(L) {
  const now = L.guides()
  if (L.at('slant') > 0.01 && now.view.top <= 0) return emerge(L, 0) // she is still on her way off
  return now.frame.top < L.H && now.frame.height ? { web: strung(L.W, L.H, now) } : {}
}
// Slantwise over the web, from beyond the upper left (0) to the lower right (1), then down and off the screen (2).
function slantwise(L, web, s, flip) {
  const { w, h, from, to, low } = L.slant, X = [from * w, from * 0.3 * w, to * 0.1 * w, to * w], Y = [0.4 * h, 0.34 * h, 0.24 * low * h, low * h]
  const at = t => (t < 1 ? [bezier(...X, t), bezier(...Y, t)] : [X[3] + 0.05 * w * (t - 1), Y[3] - 0.62 * h * (t - 1) ** 1.3])
  const [x, y] = at(s), [ax, ay] = at(max(0, s - 0.03)), [bx, by] = at(s + 0.03)
  return { x: web.x + x * web.size, y: web.y - y * web.size, size: web.size * L.writer, turn: atan2(bx - ax, ay - by) + PI * flip }
}
const crawling = (L, web, goal, rate) => {
  const { s, flip } = L.walk('slant', goal, rate)
  return s < 0.01 || s > 1.98 ? null : { ...slantwise(L, web, s, flip), on: 'web', phase: 0, weave: 1, spin: 1, planted: 1, thread: 0 }
}
// At the end of the page she comes by now and then, across from one side and the next time back from
// the other, at another height, by fits and starts. When the page is scrolled up she hurries off.
// She walks over the questions there, and is small, so that they can still be read.
const ROUND = 23, AWAY = 5, AMBLE = 0.16 // seconds from one visit to the next, the least she stays away, metres of spider a second
const chance = n => { const v = sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v) }
function visit(L, web, here) {
  const time = L.at('visit') ?? 0, n = Math.floor(time / ROUND), { w, h } = L.slant, scale = L.visitor, edge = w / 2 + 0.18 * scale
  const since = time - n * ROUND - AWAY - (n ? 5 * chance(n) : 0), long = min(12, (2 * edge) / scale / AMBLE), on = since > 0 && since < long
  if (on || here) L.run('visit', here ? 1 : 5)
  if (!on) return null
  const way = n % 2 ? 1 : -1, from = lerp(-0.3, 0.34, chance(n + 50)), to = clamp(from + lerp(-0.3, 0.3, chance(n + 90)), -0.36, 0.38), bow = lerp(-0.12, 0.12, chance(n + 130))
  const u = since / long, stops = long > 7 ? 3 : 2, q = u - (0.93 * sin(2 * PI * stops * u)) / (2 * PI * stops)
  const at = v => [way * lerp(-edge, edge, v), h * (lerp(from, to, v) + bow * sin(PI * v))]
  const [x, y] = at(q), [ax, ay] = at(q - 0.03), [bx, by] = at(q + 0.03)
  return { x: web.x + x * web.size, y: web.y - y * web.size, size: web.size * scale, turn: atan2(bx - ax, ay - by), on: 'web', phase: 0, weave: 1, spin: 1, planted: 1, thread: 0, rapt: true }
}
/** `t` of the way from the viewer to the next text: the viewer leaves, the web stays where it was and grows. */
const MIDWAY = 0.44 // how far across she is when that text has come up
function emerge(L, t) {
  const e = glide(clamp(t / 0.62)), a = L.strung, b = L.wideWeb, away = [-L.W, -L.H, 2 * L.W, 2 * L.H]
  const web = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) - 0.1 * L.H * sin(PI * e), size: a.size * (b.size / a.size) ** e, alpha: lerp(a.alpha, b.alpha, e), spin: 1 }
  if (e < 1) Object.assign(web, { clip: a.clip.map((v, i) => lerp(v, away[i], ramp(t, 0, 0.4))), soft: a.soft * (1 + 4 * e) })
  return { web, yaw: 0.2 * sin(PI * e), pitch: 0.26 * sin(PI * e), body: crawling(L, web, MIDWAY * clamp((t - 0.46) / 0.54), t > 0.46 ? 0.5 : 1.6) }
}

// ── What the picture does while a beat is held.
const count = (L, q) => ({ ...L.countBody, size: L.countBody.size * (1 + 0.05 * q), y: L.countBody.y + 0.05 * L.H * q })
const myth = (L, q) => hang({ ...L.mythBody, y: L.mythBody.y + 0.07 * L.H * q, size: L.mythBody.size * (1 + 0.06 * q) }, { phase: 0.18 * q })
/** Let down on her thread to where `body` is, as far as `goal` says and no faster than she can. */
function lowered(L, body, goal = 1) {
  const d = L.follow('drop', goal, 1.25), e = 1 - (1 - d) ** 1.9, y = lerp(min(L.above, -0.2 * body.size), body.y, e)
  return d < 0.01 ? null : hang({ ...body, y }, { phase: (y - L.mythBody.y) / (CYCLE * L.mythBody.size), swung: (body.swung ?? 0) + 0.3 * (1 - d) ** 1.2 * cos(d * 8.5), busy: 0.8 * (1 - ramp(d, 0.55, 1)) * max(L.going, 0.6) })
}
// From the numbers to the story she swings across in one long arc, past the middle and back, and comes closer.
function swinging(L, t) {
  const e = glide(t), a = count(L, 1), b = L.mythBody, over = (1 - t) ** 1.5 * cos(5.6 * t)
  return { x: b.x + (a.x - b.x) * over, y: lerp(a.y, b.y, e) + 0.17 * L.H * sin(PI * t) ** 2, size: a.size * (b.size / a.size) ** e, swung: 0.34 * sin(7.2 * t) * (1 - t) ** 1.2 }
}
const dark = (L, q) => ({ ...L.nightWeb, size: L.nightWeb.size * (1 + 0.09 * q), y: L.nightWeb.y - 0.03 * L.H * q, spin: 1 })
const pale = (L, q) => ({ ...L.specimenWeb, size: L.specimenWeb.size * (1 + 0.07 * q), y: L.specimenWeb.y - 0.05 * L.H * q, spin: 1 })
/** Her web as she walks out of it to the right: it fades after her. */
const alone = (L, web) => ({ ...web, alpha: web.alpha * lerp(1, ALONE, leaving(L, 'night', 0.45, 0.95)) })

function rest(L, i, q) {
  switch (i) {
    case 0: return hero(L, 0)
    case 1: return hero(L, 1)
    case 2: { const { body } = numbers(L, L.gap, q); return { body, yaw: 0.16 * q } }
    case 3: settled(L); return { body: lowered(L, myth(L, q)), yaw: 0.5 * sin(PI * q) }
    case 4: { const web = dark(L, q); return { web, body: night(L, web, 0), opacity: L.dim, yaw: 0.22 * sin(PI * 2 * q), pitch: 0.1 * q } }
    case 5: { const web = pale(L, q), body = night(L, web, 1); return { web: alone(L, web), body, yaw: 0.14 * q } }
    case 6: return framed(L)
    case 7: return priced(L, 0)
    case 8: return priced(L, 1, 0, 1, q)
    case 9: return last(L, q)
    default: return {}
  }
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
const PAUSE = 3.1 // seconds from one stop to the next
function stroll(L, away) {
  const time = L.run('stroll', L.at('burst') > STROLL ? 1 - ramp(away, 0.05, 0.3) : 0), u = 0.3 * (time - 0.86 * (PAUSE / (2 * PI)) * sin((2 * PI * time) / PAUSE)), wide = L.round
  return { x: wide * sin(u), y: 0.17 * wide * sin(2 * u), turn: atan2(cos(u), -0.34 * cos(2 * u)) * ramp(time, 0, 0.7) }
}

// 1 → 2: the title goes along with the page from the first touch, as anything else on it does (`L.page` is how
// far that has got), and the web it is a part of with it, while she crawls down across the letters and off to
// the lower left. `gone` is how far it has been carried since `t` was 1, in px.
function hero(L, t, gone = 0) {
  const { b, turned, near, hold, planted, cut, spin, snip, flung } = burst(L, t), p = L.plate, way = clamp(L.page, 0, L.rise + L.gap), e = glide(clamp(way / (0.9 * L.H)))
  const plate = { x: p.x + 0.02 * L.W * turned * (1 - e), y: p.y - way, size: p.size * (1 + 0.03 * near) }
  const web = b > 0.3 ? { ...plate, spin, hold, alpha: FAINT.hero, edge: EDGE } : null
  const { s, flip } = L.walk('hero', gone ? 1 + clamp(gone / (0.55 * L.H)) : glide(clamp((t - 0.06) / 0.94)), gone ? 0.62 : 0.34), path = heroWalk(L, plate, s, flip)
  const round = stroll(L, s), still = 1 - ramp(s, 0, 0.35)
  return {
    web, plate, tied: ramp(b, 0, 0.9), title: min(1, way / L.rise), cut,
    yaw: turned * lerp(0.24, -0.12, e) + 0.2 * sin(PI * turned), pitch: turned * lerp(0.2, 0.1, e) + 0.24 * sin(PI * turned) + 0.12 * sin(PI * e),
    body: s > 1.98 ? null : {
      ...path, x: path.x + round.x * still * plate.size, y: path.y - round.y * still * plate.size, turn: lerp(round.turn, path.turn, ramp(s, 0.02, 0.2)) * planted,
      on: planted > 0.5 ? 'web' : 'thread', phase: 0, weave: ramp(b, 0.3, 0.9), planted, thread: cut > 0 ? 0 : 1, flung, snip,
      rapt: b < OPEN, settled: ramp(s, 0.6, 1),
    },
  }
}

// The page has carried the title off by `gone`. When she has walked out of the picture after it, she
// comes down again on a fresh thread, to hang next to the numbers. They have no web behind them.
function numbers(L, gone, q = 0, goal = 1) {
  const before = hero(L, 1, gone), { plate } = before, far = b => max(-b.x, -b.y) > 0.2 * b.size
  const body = before.body && !far(before.body) ? before.body : null, down = lowered(L, count(L, q), body ? 0 : goal)
  return { before, body: down ?? (body && { ...body, ground: plate }), cut: down ? 0 : before.cut }
}
// Opened further down the page, she hangs there already.
const settled = L => { if (L.at('drop') == null) L.start('drop', 1) }

// Into the prices the camera comes down close to her as she crawls. The first volley of silk
// throws it back out, and while she writes, never leaving the web, it goes once round her.
// `close` is how near it is; below nought it has been thrown a little too far.
const DIVE = 0.42, VOLLEY = 0.08, NEAREST = 2.5
function plunge(L, t, now, stay) {
  const { begin, end } = L.bill, since = now - begin + VOLLEY
  const near = max(glide(clamp((t - 0.02) / DIVE)), stay ? smooth(clamp(now / 0.55)) : 0)
  const kick = since < 0 ? 1 : exp(-3 * since) * cos(4.7 * since), close = near * kick, round = 2 * PI * clamp((now - begin) / (end - begin))
  return {
    close: max(0, close),
    size: close > 0 ? 1 / lerp(1, 1 / NEAREST, close) : 1 + 0.5 * close,
    yaw: close * (0.35 - 0.95 * sin(PI * near)) + 0.32 * sin(round),
    pitch: -0.5 * Math.sign(close) * Math.abs(close) ** 0.8 + 0.12 * (cos(round) - 1),
  }
}

// She shoots the price lines out of silk on her way to the lower right, and settles there; then she
// crawls down off the screen (`out` = 1). The scroll starts it; from there it runs on its own clock,
// in seconds. `q` is how long the prices have been there, and from 1 on the questions;
// `last` is true once those are all there is.
const OVER = 1 // after the last line is written
function priced(L, t, out = 0, rate = 1, q = 0, last = false) {
  const { begin, end } = L.bill, stay = t > 0.3
  if (q >= 1 && L.at('bill') == null) { L.start('bill', end + OVER); L.start('slant', 2) } // coming in at the end of the page
  const now = L.follow('bill', stay ? end + OVER : 0, stay ? rate : 2)
  const view = plunge(L, t, now, stay), b = L.wideWeb, asked = clamp(q - 1), done = now > end
  const web = { x: b.x, y: b.y - 0.03 * L.H * q, size: b.size * (1 + 0.05 * q), alpha: lerp(lerp(b.alpha, FAINT.prices, ramp(t, 0.3, 0.9)), FAINT.questions, max(asked, out && leaving(L, 'slant', 1.2, 1.95))), spin: L.follow('laid', 1, 1.6) }
  const goal = lerp(MIDWAY, 1, 0.2 * ramp(t, 0, 0.3) + (stay ? 0.8 * clamp((now - 0.3) / (end - 0.3)) : 0)) + (done ? out : 0)
  const body = (done && L.at('slant') > 1.98 ? visit(L, web, last) : null) ?? crawling(L, web, goal, 0.5 * rate)
  if (body) {
    // Close to, everything grows about her, and she comes to the middle.
    const { x, y } = body, by = view.size
    Object.assign(body, {
      x: lerp(x, 0.5 * L.W, view.close), y: lerp(y, 0.48 * L.H, view.close), size: body.size * by, fine: view.close, rapt: body.rapt || (!done && t > 0),
      snip: 0.75 * ramp(now, begin - 0.3, begin) * (1 - ramp(now, end - 0.35, end)),
    })
    Object.assign(web, { x: body.x - (x - web.x) * by, y: body.y - (y - web.y) * by, size: web.size * by })
  }
  return { prices: now, web, body, yaw: view.yaw, pitch: view.pitch }
}

// The last screen is empty but for the name at its foot. When the page has come to it she climbs up over the
// name into that room, on a web of her own there, and stays, strolling about; both go with the page. Once
// they are out of sight again the web is back under the questions, and she visits those.
const REACH = 0.17 // from her middle to the tips of her legs, for each px of her size
function last(L, q) {
  const { top, room, high } = L.foot, y = top - L.page, size = min(L.resident, (0.42 * room) / REACH), home = { x: L.W / 2, y: y + 0.53 * room }, bob = 0.05 * room, seen = (L.H - y) / high
  const come = L.at('last') > 0 ? home.y - bob - REACH * size < L.H : seen > 0.6
  const picture = priced(L, 1, 1, 6, 1 + q, !come), there = L.follow('last', come && !picture.body ? 1 : 0, 2.4), { web } = picture
  if (there < 0.5) { L.start('climb', 0); L.start('lounge', 0); return { ...picture, web: { ...web, alpha: web.alpha * (1 - 2 * there) } } }
  const { s } = L.walk('climb', there === 1 && (seen > 0.7 || L.at('climb') > 0) ? 1 : 0, 0.17)
  const alpha = lerp(FAINT.questions, FAINT.foot, ramp(seen, 0.55, 0.86)) * (2 * there - 1) // no stronger than theirs as long as there are questions under it
  return { ...picture, web: { ...home, size: 0.8 * L.wideWeb.size, alpha, edge: EDGE, spin: 1 }, body: s > 0 ? climb(L, home, size, y + high, bob, s) : null }
}
function climb(L, home, size, foot, bob, s) {
  const wide = clamp(L.W / 2 - 0.95 * REACH * size, 0, 0.2 * L.W), low = min(0.17 * wide, bob), deep = foot - home.y + REACH * size, X = [-0.2 * L.W, -0.17 * L.W, -0.5 * wide, 0], Y = [deep, 0.35 * deep, low, 0]
  const at = t => [bezier(...X, t), bezier(...Y, t)], [x, y] = at(s), [ax, ay] = at(max(0, s - 0.03)), [bx, by] = at(min(1, s + 0.03))
  // From there on it is her round of the hero again, from the middle to the right.
  const up = ramp(s, 0.9, 0.995), time = L.run('lounge', up), u = 0.26 * (time - 0.86 * (PAUSE / (2 * PI)) * sin((2 * PI * time) / PAUSE))
  return {
    x: home.x + x + wide * sin(u), y: home.y + y - low * sin(2 * u), size, turn: s < 0.97 ? atan2(bx - ax, by - ay) : atan2(wide * cos(u), -2 * low * cos(2 * u)),
    on: 'web', phase: 0, weave: 1, spin: 1, planted: 1, thread: 0, rapt: s < 0.99, settled: 0,
  }
}

const transitions = [
  hero,
  // 2 → 3: the page carries the title and its web off, she walks out of frame, and comes back on a thread.
  (L, t) => {
    const e = glide(t), { before, body, cut } = numbers(L, t * L.gap, 0, ramp(t, 0.5, 0.92))
    return { ...before, body, cut, web: before.web && { ...before.web, alpha: FAINT.hero * (1 - ramp(t, 0.3, 0.75)) }, title: 1, yaw: before.yaw * (1 - e), pitch: before.pitch * (1 - e) }
  },
  // 3 → 4: on the same thread she swings over to the story.
  (L, t) => { settled(L); return { body: lowered(L, swinging(L, t)), yaw: 0.16 * (1 - t) + 0.7 * sin(PI * t) } },
  // 4 → 5: "ever since, she has continued to weave" — push in while the web bursts open.
  (L, t) => {
    const part = ([from, to]) => clamp((t - from) / (to - from)), { move, zoom, web } = L.into
    const m = glide(part(move)), e = glide(part(zoom)), a = myth(L, 1), b = L.nightWeb
    const at = { x: lerp(a.x, b.x, m), y: lerp(a.y, b.y, m), size: lerp(a.size, b.size, e) }
    const spin = part(web), body = night(L, at, 0, 2.4) // hurrying back, if she was off already
    return {
      web: { ...at, alpha: b.alpha, spin },
      body: body && { ...body, size: at.size * lerp(1, L.big, e), phase: body.phase + 0.18 * (1 - t), weave: min(body.weave, ramp(t, 0.02, 0.14)), spin },
      yaw: -0.5 * sin(PI * e), pitch: 0.24 * sin(PI * e), opacity: lerp(1, L.dim, ramp(t, 0.5, 0.95)),
    }
  },
  // 6 → 7: she walks off to the right and down past the corner; the web stays.
  (L, t) => {
    const e = glide(t), web = { ...between(dark(L, 1), pale(L, 0), e), spin: 1 }
    const body = night(L, web, clamp(t / 0.84))
    return { web: alone(L, web), opacity: lerp(L.dim, 1, ramp(t, 0.36, 0.7)), pitch: 0.1 * (1 - e) - 0.2 * sin(PI * e), body }
  },
  (L, t) => {
    const web = { ...pale(L, 1), spin: 1 - ramp(t, 0, 0.9) }, body = night(L, web, 1, 1.8), left = alone(L, web)
    return { web: { ...left, alpha: left.alpha * (1 - ramp(t, 0.55, 0.95)) }, body, yaw: 0.14 * (1 - t) }
  },
  (L, t) => { L.start('bill', 0); L.start('laid', 1); return emerge(L, t) },
  (L, t) => priced(L, t),
  // 9 → 10: she crawls on, off the bottom of the screen; the web stays under the questions.
  (L, t) => priced(L, 1, clamp(t / 0.4), 6, 1 + t),
]

/** The picture for beat `i`, `t` of the way to the next one (or resting at `q`). */
export function frame(L, i, t, q) {
  // Wherever the page has got to, and however fast: before the languages she has not walked out yet, after the specimens she has.
  if (i > 5) depart(L)
  else if (i < 3 || (i === 3 && !t)) L.start('night', 0)
  const s = t > 0 ? transitions[i](L, t) : rest(L, i, q)
  return { web: null, body: null, opacity: 1, yaw: 0, pitch: 0, title: i > 0 ? 1 : 0, prices: i < 8 ? 0 : 99, cut: 0, ...s }
}

/** Page colour for beat `i`: it turns once she is under way, never half-way for long. */
export const tone = (i, t) => tones[t > 0.4 ? i + 1 : i]
export const isNight = colour => colour === NIGHT
