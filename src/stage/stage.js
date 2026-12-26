import { parseModel } from './model.js'
import { createRenderer } from './renderer.js'
import { createWeb } from './silk.js'
import { createThread } from './thread.js'
import { createWalker } from './walk.js'
import { createIntro } from './intro.js'
import { createMenu } from './menu.js'
import { createPoster } from './poster.js'
import { createDrapes } from './drapes.js'
import { createTitle } from './title.js'
import { createStrip } from './strands.js'
import { createScript } from './script.js'
import { priceStrokes } from './letters.js'
import { createHang, STARTLE } from './hang.js'
import { createWhims, gesture } from './whims.js'
import { LEGS, bend } from './legs.js'
import { SLIP } from '../ui/tap.js'
import { BURST, CUTTING, CYCLE, frame, isNight, layout, tone } from './story.js'
import { clamp, cos, easeOut, exp, hypot, lerp, max, min, qaxis, qinv, qmix, qmul, qrot, ramp, sin, sub } from './math.js'

const FIT = [0.65, 1.07] // the design gathers the outer web sideways into a near circle
const CLOSE = 0.58 // a spider smaller than this, next to her web, sits so much closer to it: from higher up her short legs would not reach
const NONE = 'a, button, input, select, textarea, label, dialog, summary, [contenteditable]'

async function download(url, bytes, onLoad) {
  const response = await fetch(url)
  if (!response.ok) throw Error(`Model ${response.status}`)
  if (!response.body) return response.arrayBuffer()
  const reader = response.body.getReader(), parts = []
  let got = 0
  for (let part; !(part = await reader.read()).done;) { parts.push(part.value); got += part.value.length; onLoad(min(1, got / bytes)) }
  const all = new Uint8Array(got)
  let at = 0
  for (const part of parts) { all.set(part, at); at += part.length }
  return all.buffer
}

// The page is not to stand still for all of it at once.
const breath = () => new Promise(go => setTimeout(go))

export async function createStage({ canvas, poster: sheet, words, prices, guides, url, bytes, opening, measure, onLoad, onFrame, onTitle, onOpen, ready, sound }) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, stencil: true, premultipliedAlpha: true, powerPreference: 'high-performance' })
  if (!gl) throw Error('WebGL is not available')
  const model = parseModel(await download(url, bytes, onLoad))
  sound?.fetch()
  await breath()
  const { header } = model
  const web = createWeb(model, FIT), silk = web.createMotion(), dragline = createThread()
  await breath()
  const renderer = createRenderer(gl, model, web)
  const limbs = createHang(), whims = createWhims()
  const walker = createWalker(web.footholds, {
    sway: p => silk.at(p),
    // Every footfall is felt in the strand.
    onStep: (p, vx, vy) => {
      silk.kick(p[0], p[1], vx * 0.16 + (Math.random() - 0.5) * 0.05, vy * 0.16 - 0.05, 0.028)
      sound?.step(under.x + p[0] * under.size, under.near, false)
    },
  })
  const under = { x: 0, size: 1, near: 1 } // the web below her feet, for the ear
  await breath()
  const title = createTitle({ renderer, web, words, full: !/[?&]title=outline\b/.test(location.search) })
  const intro = opening ? createIntro({ title, onEnd: onOpen }) : null
  let waiting = Boolean(intro) // for leave to begin
  const menu = createMenu({ renderer, canvas, hang: nav => { drapes.layout(view.soft, nav); return drapes.trims(nav) } })
  const poster = createPoster(sheet, {
    canvas,
    onStep: x => { if (!menu.on) sound?.step(x, 0.45, true) },
    paint(picture, width, height, dt) {
      const before = shown
      const scene = compose(picture, dt, [0, 0])
      shown = before
      renderer.render(width, height, view.soft, scene)
    },
  })

  await breath()
  const drapes = createDrapes(words)
  await breath()

  const still = matchMedia('(prefers-reduced-motion: reduce)'), finger = matchMedia('(hover: none)')
  let view = { W: 0, H: 0, dpr: 1, soft: 1 }, L = null, scrollAt = null, page = 0, clock = 0, last = 0, raf = 0, lastPhase = null, lastSpin = null, eager = 0
  let gone = false, tail = null, colour = null, night = 0, flare = 0, shown = null, sway = 0, going = 0, webNow = null, blank = false, held = null, hover = null, bill = null, aim = 0
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const swing = { a: 0, v: 0, lag: 0, by: null }
  const heard = { spin: 0, size: 0, cut: 0, burst: false }
  const rotations = [], translations = []

  // ── Time. The scroll says where things should be; these say how fast they may get there.
  const tempo = { dt: 0, instant: false }
  let paces = {}
  /** A clock that runs towards its goal at `rate`, and winds back faster. */
  function follow(key, goal, rate) {
    const p = (paces[key] ??= { s: 0 })
    return (p.s = tempo.instant ? goal : p.s + clamp(goal - p.s, -4 * rate * tempo.dt, rate * tempo.dt))
  }
  /** A clock that only runs on; without motion it stands still. */
  const run = (key, rate) => ((paces[key] ??= { s: 0 }).s += tempo.instant ? 0 : rate * tempo.dt)
  /** A walk along a path: her own pace, faster when the page has run ahead; she turns to walk back. */
  function walk(key, goal, rate, hurry = 0) {
    const p = (paces[key] ??= { s: goal, v: 0, back: 0, idle: 0 })
    if (tempo.instant || hurry >= 1) { p.s = goal; p.v = 0; p.back *= exp(-tempo.dt * 9); if (tempo.instant) p.back = 0 } else {
      const gap = goal - p.s, limit = rate * (1 + 2.6 * min(1, Math.abs(gap)))
      p.v += (clamp(gap * 8, -limit, limit) - p.v) * (1 - exp(-tempo.dt * 14))
      p.s += p.v * tempo.dt
      p.idle = Math.abs(p.v) < 0.03 ? p.idle + tempo.dt : 0
      const away = p.v < -0.03 && p.s > 0.22 ? 1 : p.v > 0.03 || p.s <= 0.22 || p.idle > 0.9 ? 0 : p.back > 0.5 ? 1 : 0
      p.back += clamp(away - p.back, -tempo.dt * 3.6, tempo.dt * 3.6)
    }
    return { s: p.s, flip: p.back * p.back * (3 - 2 * p.back) }
  }

  /** How far a clock or a walk has got, if it was begun; and a place for it to begin. */
  const at = key => paces[key]?.s
  const start = (key, s) => { paces[key] = { s, v: 0, back: 0, idle: 0 } }

  // On a phone only the title is worth all of its pixels; past it they are better spent on keeping up with the finger.
  let slow = false, late = 0, titled = true
  const fineness = () => (slow || (finger.matches && !titled) ? view.soft : view.sharp)
  function sharpen(dpr) {
    view.dpr = dpr
    canvas.width = Math.round(view.W * dpr)
    canvas.height = Math.round(view.canvasH * dpr)
  }

  function resize() {
    const m = measure()
    sound?.resize(m.W)
    // The title is type, and has to be as sharp as the rest of the page: a pixel for every one of the
    // screen, and on a coarse one two each way for every one, or its hairlines come out thick and stepped.
    // Cobwebs and the poster, and a card that falls behind, make do with fewer.
    const real = devicePixelRatio || 1, among = m.W * m.canvasH, soft = min(real, 2, Math.sqrt(5.2e6 / among))
    view = { ...m, soft, sharp: max(soft, min(real < 1.25 ? 2 * real : real, 3, Math.sqrt(9.2e6 / among))) }
    sharpen(fineness())
    poster.resize(soft)
    drapes.layout(soft)
    menu.layout()
    // The prices, three lines of them, for her to write.
    const strokes = priceStrokes(prices, m.priceBox, max(1.7, m.titleSize / 88))
    bill = strokes.length ? createScript(strokes, { begin: 0.75, span: 1.9, mess: 0.4 }) : null
    if (bill) renderer.setScript('prices', bill.threads(clamp(m.titleSize / 100, 0.9, 1.3)))
    L = Object.assign(layout(m), { follow, run, walk, at, start, titleW: m.titleBox.width, guides, bill: bill ?? { begin: 0, end: 0.1 } })
    title.layout(m.titleBox, m.heroTop, L.plate, m.titleSize, intro?.on ? drapes.trims() : [])
    if (!title.on) intro?.finish()
    blank = false
  }

  // Which beat the page is on, and how far it is towards the next one.
  function locate(s) {
    const { marks } = view
    for (let i = 0; i < marks.length; i++) {
      const [a, b] = marks[i]
      if (s <= b || i === marks.length - 1) {
        if (s >= a) return { i, t: 0, q: b > a ? clamp((s - a) / (b - a)) : 0 }
        const from = marks[i - 1][1]
        return { i: i - 1, t: clamp((s - from) / max(1, a - from)), q: 0 }
      }
    }
    return { i: 0, t: 0, q: 0 }
  }

  // On her feet she can only turn so fast.
  let heading = null
  function steer(body, dt) {
    if (!(body.planted > 0.5)) { heading = null; return }
    if (heading == null || tempo.instant) heading = body.turn
    else if (dt) heading += clamp((body.turn - heading) * (1 - exp(-dt * 16)), -3.3 * dt, 3.3 * dt)
    body.turn = lerp(body.turn, heading, clamp(body.planted * 2 - 1))
  }

  /**
   * Her pose, joint by joint. Off the ground hang.js moves her feet, on it the walker; between
   * the two the feet change over, so the legs never pass through each other.
   */
  function poseFor(body, dt, web, motion, fright) {
    const { planted } = body, ground = body.ground ?? web, feet = body.walker ?? walker // she walks on the web, unless she has ground of her own
    let pose = null
    // Feet that draw silk are not to walk on.
    const drawing = body.drawing || 0, down = LEGS.map(leg => planted * (leg.j ? 1 : 1 - clamp(drawing * 1.6)))
    if (planted < 1 || drawing > 0.01) {
      const spin = body.spin ?? 1, stand = body.weave * ramp(spin, 0.18, 0.72)
      pose = limbs.step(dt, clock, { stand, slide: body.slide || 0, restless: body.busy || 0, drawing, flung: body.flung || 0, startled: fright, act: body.act })
      if (web && motion.awake && stand > 0) {
        // Sitting on the web, she keeps hold of it where it moves.
        const k = body.size / web.size, x = (body.x - web.x) / web.size, y = (web.y - body.y) / web.size, [bx, by] = motion.at([x, y])
        pose = { ...pose, feet: pose.feet.map(f => { const [u, v] = motion.at([x + f[0] * k, y + f[1] * k]); return [f[0] + ((u - 0.85 * bx) / k) * stand, f[1] + ((v - 0.85 * by) / k) * stand, f[2]] }) }
      }
    } else limbs.reset()
    if (planted > 0 && ground) {
      if (tempo.instant) { feet.reset(); dt = 0 } // she just stands there, wherever she is
      const scale = body.size / ground.size
      const walk = feet.update({
        x: (body.x - ground.x) / ground.size, y: (ground.y - body.y) / ground.size, turn: body.turn, size: scale,
      }, dt, clock, header.center[2] * min(1, scale / CLOSE), fright)
      // Her front legs, and now and then another, have time for other things.
      if (body.act && body.act.kind !== 'gather') LEGS.forEach((leg, i) => { if (leg.j) { const [up, fold] = gesture(leg, walk.feet[i], body.act); walk.knee[i] += up; walk.curl[i] += fold } })
      const mix = (a, b) => a.map((v, i) => lerp(v, b[i], planted)), legs = (a, b) => a.map((v, i) => lerp(v, b[i], down[i]))
      pose = !pose ? walk : {
        feet: pose.feet.map((f, i) => f.map((v, k) => lerp(v, walk.feet[i][k], down[i]))), knee: legs(pose.knee, walk.knee), curl: legs(pose.curl, walk.curl), palps: mix(pose.palps, walk.palps),
        stand: lerp(pose.stand, walk.stand, planted), shift: mix(pose.shift, walk.shift), root: qmix(pose.root, walk.root, planted), abdomen: qmix(pose.abdomen, walk.abdomen, planted),
      }
    } else if (dt) feet.reset()
    const joints = Array.from({ length: model.count }, () => [0, 0, 0, 1]), level = qinv(pose.root)
    joints[0] = pose.root; joints[1] = pose.abdomen
    pose.palps.forEach((angle, i) => { joints[43 + 2 * i] = qaxis(1, 0, 0, angle); joints[44 + 2 * i] = qaxis(1, 0, 0, -0.4 * angle) })
    LEGS.forEach((leg, i) => bend(leg, qrot(level, sub(pose.feet[i], pose.shift)), { stand: pose.stand, knee: pose.knee[i], curl: pose.curl[i] }, joints))
    return { joints, offset: pose.shift }
  }

  // The dragline: ink marks fixed to the thread, so she slides along it.
  function threadFrom(tip, size, alpha, slack, elastic, grown = 1) {
    const top = -24, length = tip.y - top, side = tip.x - tip.anchor
    return drawn(t => {
      const r = elastic ? dragline.at(t) : [0, 0]
      return [tip.anchor + side * t + slack * 4 * t * (1 - t) + r[0], top + length * t + r[1]]
    }, length, size, alpha, 1 - grown)
  }

  /** The thread `t` seconds after she has cut it: let go, it springs up out of the picture, its free end lashing. */
  function recoil(tip, size, t) {
    const top = -24, length = tip.y - top, side = tip.x - tip.anchor, left = (1 - clamp(t / 1.15)) ** 2.2
    const lash = 0.05 * size * (1 - exp(-t * 14)) * (0.35 + 0.65 * left)
    return drawn(u => [tip.anchor + side * u * left + lash * u * u * sin(t * 13 - u * 8), top + length * left * u - 0.6 * lash * u ** 3 * (1 - cos(t * 13 - u * 8))], length, size, 1 - ramp(t, 0.55, 1.1))
  }

  /** A thread along `at`, from the share `from` of its `length` on: a stout one, and a finer one that winds about it. */
  function drawn(at, length, size, alpha, from = 0) {
    if (alpha <= 0.01 || length <= 0 || from >= 1) return null
    const strip = createStrip(), wide = clamp(size / 1500, 0.8, 1.5), n = 48
    for (const [stray, much, width] of [[0, 0.8, 1.2], [1.5, 0.42, 0.5]]) strip.add(Array.from({ length: n + 1 }, (_, i) => { const u = lerp(from, 1, i / n), [x, y] = at(u); return [x + stray * wide * sin(u * length * 0.021) * sin(u * length * 0.0047 + 1), y, much * alpha] }), width * wide)
    return strip
  }

  const lens = size => 1.72 * size // focal length the model was drawn for

  function compose(picture, dt, parallax) {
    const { web, body, motion } = picture, main = motion === silk // not the poster's
    const airy = body?.on === 'page' ? 1 - body.planted : 1 // on the page itself nothing tips
    const held = web ? web.hold ?? 1 : 0
    const tilt = qmul(qaxis(1, 0, 0, picture.pitch + parallax[1] * airy * lerp(1, 0.45, held * (body ? body.planted : 1))),
      qaxis(0, 1, 0, picture.yaw + parallax[0] * airy * lerp(1, 0.4, held)))
    const scene = { night: picture.night, web: null, body: null, line: null }, focal = body && lens(body.size)
    const spun = (web, motion) => web && { x: web.x, y: web.y, size: web.size, focal: lens(web.size), alpha: web.alpha, open: model.webOpening(web.spin, new Float32Array(header.groups)), fit: FIT, turn: tilt, motion, clip: web.clip, soft: web.soft, edge: web.edge, laid: 0 }
    scene.web = spun(web, motion)
    if (picture.plate && title.on) {
      // Part of the web, as soon as there is one.
      const { x, y, size } = picture.plate, on = { x, y, size, focal: lens(size), turn: qmix([0, 0, 0, 1], tilt, picture.tied), edge: web?.edge }
      title.ride(silk)
      scene.title = title.scene(on, picture.inked ?? 1, picture.tied)
      if (scene.web) scene.web.laid = 1
      scene.laid = title.transform(on, header.center[2], max(0, page - view.marks[1][1]))
    }
    if (body) {
      if (web && motion.awake) {
        // She rides whatever the silk under her does.
        const [dx, dy] = motion.at([(body.x - web.x) / web.size, (web.y - body.y) / web.size]), k = web.size * 0.85 * clamp(web.spin * 2 - 1)
        body.x += dx * k; body.y -= dy * k
      }
      if (main) steer(body, dt)
      const pose = poseFor(body, dt, web, motion, main ? flare : 0)
      let { x, y } = body, z = 0
      const loose = body.thread * (1 - body.weave * held) * airy
      if (web && loose < 1) {
        // On the web she tips with it.
        const r = qrot(tilt, [x - web.x, web.y - y, 0]), w = 1 - r[2] / lens(web.size)
        x = lerp(x, web.x + r[0] / w, 1 - loose); y = lerp(y, web.y - r[1] / w, 1 - loose); z = r[2] * (1 - loose)
      }
      const anchor = x, reach = y + 24
      const lean = (swing.a + (body.lean || 0) * L.sway) * min(1, (460 * L.k) / max(1, reach)) // a long thread swings through a smaller angle
      x += sin(lean) * reach * loose
      if (main) { x += dragline.bob.x * loose; y += dragline.bob.y * loose }
      const spinQ = qaxis(0, 0, 1, body.turn + (lean + (main ? clamp(dragline.bob.x / max(120, reach), -0.7, 0.7) : 0)) * loose)
      const turn = qmul(qmul(tilt, spinQ), qaxis(0, 1, 0, body.twist || 0))
      const shift = qrot(turn, pose.offset)
      const tip = model.solve(pose, turn, rotations, translations)
      for (const t of translations) { t[0] += shift[0]; t[1] += shift[1]; t[2] += shift[2] + z / body.size }
      scene.body = { x, y, size: body.size, focal, fine: body.fine, rotations, translations }
      const w = 1 - ((tip[2] + shift[2]) * body.size) / focal
      scene.tip = { x: x + ((tip[0] + shift[0]) * body.size) / w, y: y - ((tip[1] + shift[1]) * body.size) / w, anchor }
      if (body.thread > 0.5 || body.line) tail = scene.tip
      scene.line = picture.cut > 0 ? recoil(tail ?? scene.tip, body.size, picture.cut) : threadFrom(scene.tip, body.size, body.line == null ? body.thread : 1, swing.lag * 26 * loose, main, body.line)
      shown = { x, y, size: body.size, loose, tip: scene.tip, thread: body.thread, line: !scene.line ? 0 : picture.cut > 0 ? -1 : body.line ?? body.thread }
    } else shown = null
    return scene
  }

  function tick(now) {
    raf = requestAnimationFrame(tick)
    const took = last ? now - last : 16, dt = min(0.05, took / 1000)
    last = now
    // Slow for a second or so, not just once: fewer pixels from here on.
    late = took > 24 ? late + min(took, 300) : max(0, late - took)
    if (late > 1000) slow = true
    step(dt)
  }

  /** What there is to hear of this picture. */
  function listen(dt, { web, body, cut, dark }, slide, quiet) {
    if (!sound || !dt) return
    const spin = web ? web.spin : 0, laid = web && heard.web && !quiet ? Math.abs(spin - heard.spin) / dt : 0, size = body?.size ?? 0
    const dive = size && heard.size && !quiet ? Math.abs(size / heard.size - 1) / dt : 0, x = body?.x ?? view.W / 2
    if (web) Object.assign(under, { x: web.x, size: web.size })
    if (size) under.near = clamp(size / 1513, 0.4, 1.6)
    // Only a web that opens faster than she could spin it makes a gust.
    if (laid > 0.75 && spin > heard.spin && spin < 0.6 && !heard.burst) { sound.burst(x); heard.burst = true }
    if (spin < 0.02 || spin > 0.98) heard.burst = false
    if (cut > 0 && cut < 0.25 && !heard.cut && !quiet) sound.snap(x)
    if (body?.line > 0 && !heard.line && !quiet) sound.shot(x)
    sound.frame({ rush: clamp(0.75 * going + 0.3 * dive + 0.5 * Math.abs(swing.v)), spin: clamp(0.7 * laid + 0.25 * (body?.drawing || 0)), slide: body ? slide : 0, night: max(night, dark ?? 0) * (menu.on ? 0.5 : 1) })
    Object.assign(heard, { spin, size, cut, web: Boolean(web), line: body?.line })
  }

  /** Left to herself she finds things to do. */
  function amuse(dt, { web, body }, calm) {
    if (!body) return
    const seated = web ? body.weave * (web.hold ?? 1) : 0, hanging = body.thread * (1 - seated) * (1 - body.planted) * (1 - (body.fine || 0)), standing = body.on === 'thread' ? 0 : body.planted * (body.settled ?? 1)
    // Half-way through a web she goes on with it.
    const weaving = web && body.on === 'thread' && body.weave > 0.5 && body.spin < 0.97 ? 1 : 0
    whims.step(dt, { calm: calm && !body.rapt && !(body.busy > 0.4) && !(body.flung > 0.05), hanging, standing })
    body.hanging = hanging
    body.y += whims.climb * body.size * hanging
    body.phase += (whims.climb * hanging) / CYCLE
    body.twist = whims.twist * hanging
    body.busy = max(body.busy || 0, whims.stir * max(hanging, weaving))
    body.act = calm || whims.act?.w > 0.01 ? whims.act : null
    if (standing) {
      const [x, y, turn] = whims.stance
      body.x += x * body.size * standing; body.y += y * body.size * standing; body.turn += turn * standing
    }
  }

  function step(dt) {
    const reduced = still.matches
    if (!reduced) clock += dt
    menu.step(dt)
    // Behind the menu everything stays as it was.
    // All that has to be asked of the page is asked here, before the frame changes anything on it: later it would cost the browser a layout.
    page = scrollY; drapes.look(); poster.look()
    const target = menu.on && scrollAt != null ? scrollAt : clamp(page, 0, view.end)
    const jump = scrollAt == null || Math.abs(target - scrollAt) > view.H * 6, previous = jump ? target : scrollAt
    // Follow the page closely, and a finger closer still, or the picture drags behind it; jump when it moves by several screens at once.
    if (jump) paces = {}
    scrollAt = reduced || jump ? target : previous + (target - previous) * (1 - exp(-dt * (finger.matches ? 34 : 13)))
    if (Math.abs(target - scrollAt) < 0.05) scrollAt = target
    Object.assign(tempo, { dt: menu.on ? 0 : dt, instant: reduced || tempo.settling })

    // How much the page is on the move.
    const pace = reduced || jump ? 0 : clamp((Math.abs(scrollAt - previous) / max(dt, 1 / 240) / view.H) * 4)
    going += (pace - going) * (1 - exp(-dt * (pace > going ? 12 : 1.6)))
    Object.assign(L, { going, page: menu.on ? scrollAt : clamp(page, 0, view.end), foot: view.foot })
    const { i, t, q } = locate(scrollAt)
    // In the opening the web of the hero waits for the title.
    const early = i === 0 || (i === 1 && t < 0.25) // the title is still to be seen
    if (intro?.on && !reduced && early && !menu.on) start('burst', max(0, intro.now - title.script.end - BURST))
    let picture = frame(L, i, t, q), opening = intro?.on
    if (opening) {
      if (reduced || !early || !picture.body) intro.finish()
      else {
        if (scrollAt > 4 && !waiting) intro.hurry()
        intro.step(waiting ? 0 : dt)
        picture = intro.act(picture, L)
      }
    }
    title.step(menu.on ? 0 : dt, intro?.on ? intro.now : null)
    // A thread that was flying off when the menu opened has long gone when it closes.
    gone = picture.cut > 0 && (gone || menu.on)
    if (menu.on) picture = menu.act(picture, L)
    else if (gone) picture.cut = max(picture.cut, CUTTING)
    silk.step(dt)
    dragline.step(dt)

    const { body } = picture
    amuse(dt, picture, !reduced && !jump && pace < 0.04 && !(opening && intro.on))
    const rolled = body && lastPhase != null && dt ? clamp((body.phase - lastPhase) / dt, -6, 6) : 0, travel = Math.abs(rolled)
    const spinning = body && lastSpin != null && dt ? clamp(Math.abs((body.spin ?? 1) - lastSpin) / dt * 2.5) : 0
    lastPhase = body ? body.phase : null; lastSpin = body ? body.spin ?? 1 : null
    // Sliding along her thread sets her legs going, the faster the busier; they calm down after her.
    const rush = jump ? 0 : clamp(travel * 1.6)
    eager += (rush - eager) * (1 - exp(-dt * (rush > eager ? 9 : 1.8)))
    if (body) {
      body.busy = reduced ? 0 : max(body.busy || 0, eager * (1 - body.planted) * (1 - 0.35 * body.weave), 0.6 * spinning * (1 - body.planted))
      body.slide = reduced || jump ? 0 : rolled * CYCLE
      // Silk for a web, or for a line of text.
      body.drawing = reduced || jump ? 0 : max(body.weave * body.busy, spinning * (1 - body.planted), body.snip || 0)
    }

    // A light pendulum, pushed by the pointer and by scrolling.
    if (reduced || jump) Object.assign(swing, { a: 0, v: 0, lag: 0 })
    else {
      // Where the scroll swings her she goes; once it stops, she swings on and comes to rest.
      if (body) swing.a += ((body.swung || 0) - (swing.by ?? 0)) * L.sway
      swing.v += 0.055 * whims.push * (body?.hanging || 0)
      if (whims.push && body?.hanging > 0.5) dragline.nudge(0, 14 * whims.push)
      const push = 0.03 * sin(clock * 0.7) + 0.02 * sin(clock * 1.13 + 1)
      swing.v += (-9 * swing.a - 1.5 * swing.v + push + clamp((scrollAt - previous) / view.H, -0.1, 0.1) * 5 * cos(clock * 1.9)) * dt
      swing.a = clamp(swing.a + swing.v * dt, -0.45, 0.45)
      swing.lag += (swing.v - swing.lag) * (1 - exp(-dt * 8))
      pointer.x += (pointer.tx - pointer.x) * (1 - exp(-dt * 4))
      pointer.y += (pointer.ty - pointer.y) * (1 - exp(-dt * 4))
      if (flare) { flare += dt; if (flare > STARTLE) flare = 0 }
    }

    swing.by = body ? body.swung || 0 : null

    // Colours turn in about half a second, whatever the scroll does. Flying over the page they hardly
    // turn at all, or the dark part would be a flash.
    const flying = dt && !jump ? ramp(Math.abs(scrollAt - previous) / view.H / dt, 6, 15) : 0 // screens a second
    const goal = tone(i, t), ease = colour && !reduced ? 1 - exp(-dt * (8 - 7 * flying)) : 1
    colour = goal.map((v, k) => (colour && Math.abs(v - colour[k]) > 0.4 ? lerp(colour[k], v, ease) : v))
    night += ((isNight(goal) ? 1 : 0) - night) * ease
    picture.night = lerp(night, 1, picture.dark ?? 0)
    picture.motion = silk

    // Each price line is set in type as soon as its silk is whole.
    const writing = !menu.on && bill && picture.prices > 0 && picture.prices < bill.end + 1 ? bill : null
    const ground = onFrame({ scroll: scrollAt, tone: colour, title: picture.title, prices: prices.map((_, n) => (bill ? ramp(picture.prices, bill.done[n], bill.done[n] + 0.45) : 1)), rules: prices.map((_, n) => (bill ? easeOut((picture.prices - bill.making[n][0] + 0.3) / 0.5) : 1)) })
    if (writing && body && !reduced) {
      const middle = writing.middle(picture.prices)
      aim += ((middle == null ? 0 : (middle / view.W - 0.5) * 0.4) - aim) * (1 - exp(-dt * 5))
      body.lean = (body.lean || 0) + aim
    } else aim = 0

    drapes.step(dt, { moved: scrollAt - previous, still: reduced, made: intro?.on ? intro.made : null, linked: menu.made, ...ground })
    if (poster.step(dt, { still: reduced, high: view.canvasH, light: finger.matches })) blank = false
    webNow = picture.web && picture.web.alpha > 0.03 && picture.web.spin > 0.97 ? picture.web : null
    if (webNow) webNow.titled = Boolean(picture.plate)
    titled = Boolean(picture.plate)
    if (view.dpr !== fineness()) sharpen(fineness())
    if (!picture.web && !picture.body) {
      if (!blank) { renderer.clear(); blank = true }
      shown = null
      listen(dt, picture, 0, true)
    } else {
      blank = false
      sway += ((body ? (body.on === 'web' ? 1 - body.planted : 1) : 0) - sway) * (1 - exp(-dt * 2))
      listen(dt, picture, body?.slide ?? 0, reduced || jump || tempo.settling)
      const scene = compose(picture, dt, [pointer.x + (reduced ? 0 : 0.12 * sway * sin(clock * 0.53)), pointer.y])
      const spray = (name, script, now, x, y) => {
        if (name !== 'title') scene.script = { name, x, y, now, size: 1, focal: 1e6, deep: 0 }
        // Every shot kicks her back a little.
        scene.strands = script.air(scene.tip, x, y, now, way => {
          dragline.nudge(clamp(-way * 0.03, -20, 20), -16)
          if (scene.web && body.on === 'web') silk.kick((body.x - picture.web.x) / picture.web.size, (picture.web.y - body.y) / picture.web.size, clamp(-way * 0.0004, -0.22, 0.22), 0.1, 0.05)
          sound?.shot(scene.tip.x + way)
        })
      }
      if (opening && intro.on && scene.tip) spray('title', title.script, intro.now, view.titleBox.left, view.heroTop - picture.title * view.rise)
      if (writing && scene.tip) spray('prices', writing, picture.prices, 0, view.priceTop - page)
      if (menu.on && menu.script && scene.tip) spray('menu', menu.script, menu.now, 0, 0)
      if (webNow) webNow.turn = scene.web.turn
      if (scene.laid) onTitle(scene.laid)
      renderer.render(canvas.width, canvas.height, view.dpr, scene)
      canvas.style.opacity = picture.opacity
    }
    if (hover) { point(hover.x, hover.y); hover = null }
  }

  // ── Hands. Any strand can be taken hold of, pulled and let go; so can the spider.
  /** A point of the screen on the plane of the web, in web metres. */
  function onWeb(x, y) {
    const { x: cx, y: cy, size, turn } = webNow, hub = qrot(turn, [0, 0, header.center[2]])
    const a = qrot(turn, [1, 0, 0]), b = qrot(turn, [0, 1, 0]), px = (x - cx) / size - hub[0], py = (cy - y) / size - hub[1], det = a[0] * b[1] - b[0] * a[1]
    let u = 0, v = 0
    for (let i = 0; i < 3; i++) {
      const w = 1 - (u * a[2] + v * b[2]) / 1.72, qx = px * w, qy = py * w
      u = (qx * b[1] - qy * b[0]) / det; v = (qy * a[0] - qx * a[1]) / det
    }
    return [u, v]
  }

  /** Whether the web can be seen there: behind the glyph viewer it is not let out. */
  const within = (x, y) => !webNow.clip || (x < webNow.clip[2] && y < webNow.clip[3])

  function pick(x, y, reach, take) {
    if (drapes.nav.closest('dialog').open) return drapes.pick(x, y, reach, take, drapes.nav)
    const found = poster.pick(x, y, reach, take) ?? drapes.pick(x, y, reach, take)
    if (found) return found
    if (poster.covers(x, y)) return null
    if (shown) {
      const near = hypot(x - shown.x, y - shown.y) < 0.085 * shown.size, startle = () => { if (!flare) { flare = 0.0001; sound?.fright(shown.x) } }
      const { tip } = shown, length = tip.y + 24, t = (y + 24) / length
      const hanging = shown.loose > 0.5 && shown.thread > 0.5
      const line = hanging && t > 0.02 && t < 0.98 && Math.abs(x - lerp(tip.anchor, tip.x, t) - dragline.at(t)[0]) < reach
      if (hanging && (near || line)) {
        if (take) dragline.take(near ? 'spider' : 'thread', t, length)
        return { on: near ? 'spider' : 'silk', tap: near ? startle : null, pull: dragline.pull, release: dragline.release }
      }
      if (near) return { on: 'spider', tap: startle, pull() {}, release() {} }
    }
    if (!webNow || !within(x, y)) return null
    // Whoever takes hold of a letter of the title has the strands around it in hand.
    const at = onWeb(x, y), hit = web.nearest(...at, reach / webNow.size) ?? (webNow.titled && title.near(...at, (0.7 * reach) / webNow.size) ? web.nearest(...at, 0.1) : null)
    if (!hit) return null
    const { size } = webNow
    if (take) silk.take(hit)
    return { on: 'silk', pull: (dx, dy) => silk.pull(dx / size, -dy / size), release: silk.release }
  }

  const cursor = name => { if (document.documentElement.dataset.hand !== name) document.documentElement.dataset.hand = name }
  const point = (x, y) => { if (!held) cursor(pick(x, y, 12, false) ? 'open' : '') }
  // Silk on the menu can be pulled too, even where it lies on a link.
  const free = (e, links) => {
    const busy = e.target instanceof Element && e.target.closest(NONE)
    return !still.matches && (!busy || busy.contains(drapes.nav) || (links && drapes.nav.contains(busy)))
  }
  let pulled = 0

  addEventListener('pointerdown', e => {
    if (e.button || held || !free(e, true) || intro?.on) return
    const found = pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 24, true)
    if (!found) return
    held = { ...found, id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }
    if (found.on === 'silk') sound?.take(e.clientX)
    if (free(e)) cursor('closed') // on a link, not before it is pulled: it may be a click
  })
  // No text selection while a strand is in hand.
  addEventListener('mousedown', e => { if (held) e.preventDefault() })
  addEventListener('pointermove', e => {
    if (held?.id === e.pointerId) {
      const dx = e.clientX - held.x, dy = e.clientY - held.y
      held.moved = max(held.moved, hypot(dx, dy))
      if (held.moved >= 5) cursor('closed')
      held.pull(dx, dy)
      if (held.on === 'silk') sound?.pull(e.clientX, hypot(dx, dy))
      return
    }
    if (e.pointerType !== 'mouse' || still.matches) return
    pointer.tx = (e.clientX / view.W - 0.5) * 0.62
    pointer.ty = (e.clientY / view.H - 0.5) * 0.3
    hover = free(e) ? { x: e.clientX, y: e.clientY } : null
    if (!hover) cursor('')
    // Brushing past gives the thread, or a strand, a push.
    if (shown?.loose > 0.5 && hypot(e.clientX - shown.x, e.clientY - shown.y) < 0.09 * shown.size) swing.v += clamp(e.movementX / 900, -0.05, 0.05)
    else if (webNow && hover && within(e.clientX, e.clientY) && hypot(e.movementX, e.movementY) > 6) {
      const p = onWeb(e.clientX, e.clientY)
      if (web.nearest(...p, 10 / webNow.size)) { sound?.brush(e.clientX); silk.kick(...p, clamp(e.movementX / 60, -0.5, 0.5), clamp(-e.movementY / 60, -0.5, 0.5), 0.022) }
    }
  }, { passive: true })
  const letGo = e => {
    if (held?.id !== e.pointerId) return
    held.release()
    if (held.on === 'silk') sound?.release(e.clientX)
    const slip = e.pointerType === 'mouse' ? 5 : SLIP
    if (e.type === 'pointerup' && held.moved < slip) held.tap?.()
    if (held.moved >= slip) pulled = e.timeStamp
    held = null
    cursor('')
  }
  addEventListener('pointerup', letGo)
  addEventListener('pointercancel', letGo)
  // Whoever has pulled at the silk on a link did not mean the link.
  addEventListener('click', e => { if (pulled && e.timeStamp - pulled < 60) { e.preventDefault(); e.stopPropagation() } pulled = 0 }, true)
  for (const type of ['wheel', 'keydown', 'pointerdown', 'touchmove']) addEventListener(type, () => { if (intro?.on && !waiting) intro.hurry(); if (menu.on) menu.hurry() }, { passive: true })

  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf)
    if (!document.hidden) { last = 0; raf = requestAnimationFrame(tick) }
  })
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf) })
  canvas.addEventListener('webglcontextrestored', () => location.reload())

  resize()
  raf = requestAnimationFrame(tick)
  // The veils further down the page fall into place in between.
  const later = window.requestIdleCallback ?? (go => setTimeout(go, 40))
  later(function spare() { if (!drapes.settle(50) || !poster.settle(50)) later(spare) })
  if (intro) Promise.resolve(ready?.()).then(() => { waiting = false })
  return {
    resize,
    /** Only the end of the page has moved, or what comes after the glyphs, and the page with it `by` so much. */
    stretch({ marks, end, priceTop, foot }, by = 0) { Object.assign(view, { marks, end, priceTop, foot }); if (scrollAt != null) scrollAt += by },
    openMenu(dialog) {
      menu.open(dialog, shown, view)
      step(0) // the canvas has just moved in the page
    },
    /** With `go` (which moves the page) the dark lifts on the new place. */
    closeMenu(go) { menu.close(go && (() => { go(); scrollAt = colour = null })) },
    menuClosed: menu.end,
    /** The menu was opened without her part in it; it still has its cobwebs. */
    menuShown() { drapes.layout(view.soft, drapes.nav) },
    get marks() { return view.marks },
    get state() { return { held: held?.on, shown, web: webNow, silk: silk.awake, intro: intro?.on ? intro.now : null, menu: menu.on ? menu.now : null, paces } },
    /** Stops the loop and draws one settled frame, for screenshots. */
    settle(seconds = 0) {
      cancelAnimationFrame(raf)
      intro?.finish()
      scrollAt = colour = null; swing.a = swing.v = 0; pointer.x = pointer.y = 0
      silk.rest(); dragline.rest()
      tempo.settling = true
      step(1 / 60)
      tempo.settling = false
      for (let i = 1; i < seconds * 60; i++) step(1 / 60)
    },
    /** Moves the picture on by hand, frame by frame. */
    advance(seconds) { cancelAnimationFrame(raf); for (let i = 0; i < Math.round(seconds * 60); i++) step(1 / 60) },
  }
}
