import { parseModel } from './model.js'
import { createRenderer } from './renderer.js'
import { createWalker } from './walk.js'
import { frame, isNight, layout, tone } from './story.js'
import { clamp, cos, exp, floor, hypot, lerp, max, min, qaxis, qmul, qrot, sin, easeOut } from './math.js'

const FIT = [0.65, 1.07] // the design gathers the outer web sideways into a near circle
const gather = (x, k) => (Math.abs(x) <= 0.155 ? x : Math.sign(x) * (0.155 + (Math.abs(x) - 0.155) * k))

export async function createStage({ canvas, poster, url, measure, onFrame }) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' })
  if (!gl) throw Error('WebGL is not available')
  const response = await fetch(url)
  if (!response.ok) throw Error(`Model ${response.status}`)
  const model = parseModel(await response.arrayBuffer())
  const renderer = createRenderer(gl, model)
  const { header, data } = model

  // Points a foot can hold: the strands, sampled every few millimetres.
  const footholds = []
  for (const [, first, count] of header.strands) {
    const p = Array.from({ length: count }, (_, i) => [0, 1, 2].map(k => data.strandPoints[(first + i) * 3 + k] * header.silkScale))
    for (let i = 1; i < count; i++) {
      const a = p[i - 1], b = p[i], n = max(1, Math.round(hypot(b[0] - a[0], b[1] - a[1]) / 0.008))
      for (let j = 0; j < n; j++) {
        const [x, y, z] = [0, 1, 2].map(k => lerp(a[k], b[k], j / n))
        footholds.push([gather(x, FIT[0]), gather(y, FIT[1]), z])
      }
    }
  }
  const walker = createWalker(footholds)

  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let view = { W: 0, H: 0, dpr: 1 }, L = null, scrollAt = null, clock = 0, last = 0, raf = 0, lastPhase = null, quiet = 1
  let intro = still.matches || scrollY > 40 ? 1 : 0
  let colour = null, night = 0
  let flare = 0, shown = null, posterVisible = false, blank = false, posterTick = 0
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 }
  const swing = { a: 0, v: 0, lag: 0 }
  const rotations = [], translations = []
  const open = new Float32Array(header.groups)

  function resize() {
    const m = measure()
    const dpr = min(devicePixelRatio || 1, 2, Math.sqrt(5.2e6 / (m.W * m.canvasH)))
    view = { ...m, dpr }
    canvas.width = Math.round(m.W * dpr)
    canvas.height = Math.round(m.canvasH * dpr)
    if (poster) {
      const r = poster.parentElement.getBoundingClientRect()
      poster.width = min(canvas.width, Math.round(r.width * dpr))
      poster.height = min(canvas.height, Math.round(r.height * dpr))
      view.poster = { w: r.width, h: r.height }
    }
    L = layout(m)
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

  function poseFor(body, dt, web, hold) {
    if (body.on === 'climb') {
      const pose = model.pose('Ascend', body.climb)
      // The clip rises 26 cm; stretch that so she clears the top of the screen.
      body.y -= (pose.offset[1] - model.clips.Ascend.offset[1]) * 1.55 * body.size
      pose.offset[1] = 0
      return model.overlay(pose, 'HoldWeb', hold, 1 - clamp(body.climb * 8))
    }
    const phase = body.phase - floor(body.phase + 1e-6)
    const thread = body.weave < 1 ? model.pose('Descend', clamp(phase)) : null
    const spin = body.spin ?? 1
    const weave = body.weave > 0 ? model.pose('Weave', spin) : null
    if (thread) thread.offset[1] = 0
    if (weave) weave.offset[1] += 0.022
    let pose = thread && weave ? model.mixPose(thread, weave, body.weave) : thread || weave
    model.overlay(pose, 'HoldThread', hold, (1 - body.weave) * quiet)
    model.overlay(pose, 'HoldWeb', hold, body.weave * clamp((spin - 0.9) * 10))
    if (body.planted > 0 && web) {
      const at = {
        x: (body.x - web.x) / web.size, y: (web.y - body.y) / web.size, turn: body.turn, size: body.size / web.size,
      }
      const joints = walker.update(at, dt, clock, header.center[2])
      const walk = { joints: pose.joints.slice(), offset: [0, 0, 0] }
      for (const j in joints) if (j >= 0) walk.joints[j] = joints[j]
      walk.joints[0] = joints.root
      walk.joints[1] = joints.abdomen
      pose = model.mixPose(pose, walk, body.planted)
    } else walker.reset()
    return pose
  }

  // The dragline: ink marks fixed to the thread, so she slides along it.
  function threadFrom(tip, size, alpha, slack) {
    const top = -24, length = max(0, tip.y - top)
    if (alpha <= 0.01 || length <= 0) return null
    const side = tip.x - tip.anchor, q = size * 0.6
    const x = t => tip.anchor + side * t + slack * 4 * t * (1 - t)
    const path = new Float32Array(17 * 4)
    for (let i = 0; i <= 16; i++) path.set([x(i / 16), top + (length * i) / 16, 0, 0.3 * alpha], i * 4)
    const source = data.lineDots, tile = 0.72 * size, out = []
    for (let base = 0; base < length; base += tile) {
      for (let i = 0; i < source.length; i += 4) {
        const d = base + source[i + 1] * tile
        if (d > length) break
        out.push(x(d / length) + source[i] * q, top + d, source[i + 2] * q, source[i + 3] * alpha)
      }
    }
    return { path, dots: Float32Array.from(out) }
  }

  function compose(picture, dt, hold, parallax) {
    const { web, body } = picture
    const lens = size => 1.72 * size // focal length the model was drawn for
    const tilt = qmul(qaxis(1, 0, 0, picture.pitch + parallax[1] * (body?.on === 'thread' || !web ? 1 : 0.45)),
      qaxis(0, 1, 0, picture.yaw + parallax[0] * (web ? 0.4 : 1)))
    const scene = { night: picture.night, web: null, body: null, line: null }
    if (web) {
      model.webOpening(web.spin, open)
      scene.web = { x: web.x, y: web.y, size: web.size, focal: lens(web.size), alpha: web.alpha, open, fit: FIT, turn: tilt }
    }
    if (body) {
      const pose = poseFor(body, dt, web, hold)
      model.flare(pose, flare, 1 - body.planted)
      let { x, y } = body, z = 0
      const loose = body.thread * (1 - body.weave)
      if (web && loose < 1) {
        // On the web she tips with it.
        const r = qrot(tilt, [x - web.x, web.y - y, 0]), w = 1 - r[2] / lens(web.size)
        x = lerp(x, web.x + r[0] / w, 1 - loose); y = lerp(y, web.y - r[1] / w, 1 - loose); z = r[2] * (1 - loose)
      }
      const anchor = x, reach = y + 24
      const lean = swing.a * min(1, (460 * L.k) / max(1, reach)) // a long thread swings through a smaller angle
      x += sin(lean) * reach * loose
      const spinQ = qaxis(0, 0, 1, body.turn + lean * loose)
      const turn = qmul(tilt, spinQ)
      const shift = qrot(turn, pose.offset)
      const tip = model.solve(pose, turn, rotations, translations)
      for (const t of translations) { t[0] += shift[0]; t[1] += shift[1]; t[2] += shift[2] + z / body.size }
      scene.body = { x, y, size: body.size, focal: lens(body.size), rotations, translations }
      const w = 1 - ((tip[2] + shift[2]) * body.size) / lens(body.size)
      scene.line = threadFrom({ x: x + ((tip[0] + shift[0]) * body.size) / w, y: y - ((tip[1] + shift[1]) * body.size) / w, anchor },
        body.size, body.thread, swing.lag * 26 * loose)
      shown = { x, y, size: body.size, loose }
    } else shown = null
    return scene
  }

  function drawPoster(hold) {
    const { w, h } = view.poster, c = w / 464
    const web = { x: w / 2 + 13.5 * c, y: h / 2 + 37.4 * c, size: 1980 * c, alpha: 1, spin: 1 }
    const before = shown
    const scene = compose({ web, body: { ...web, on: 'web', phase: 0, weave: 1, planted: 0, turn: 0, thread: 1 }, night: 1, yaw: 0, pitch: 0 },
      0, hold, [pointer.x * 0.9, pointer.y * 0.9])
    shown = before
    renderer.render(poster.width, poster.height, view.dpr, scene)
    const ctx = poster.getContext('2d')
    ctx.clearRect(0, 0, poster.width, poster.height)
    ctx.globalAlpha = 0.5
    ctx.drawImage(canvas, 0, 0, poster.width, poster.height, 0, 0, poster.width, poster.height)
  }

  function tick(now) {
    raf = requestAnimationFrame(tick)
    const dt = min(0.05, last ? (now - last) / 1000 : 0.016)
    last = now
    step(dt)
  }

  function step(dt) {
    const reduced = still.matches
    if (!reduced) clock += dt
    const target = clamp(scrollY, 0, view.end)
    const previous = scrollAt ?? target
    // Follow the page closely; jump when it moves by several screens at once.
    scrollAt = reduced || scrollAt == null || Math.abs(target - previous) > view.H * 6 ? target : previous + (target - previous) * (1 - exp(-dt * 11))
    if (Math.abs(target - scrollAt) < 0.05) scrollAt = target
    intro = reduced ? 1 : min(1, intro + dt / 2.6)

    const { i, t, q } = locate(scrollAt)
    const picture = frame(L, i, t, q)
    if (intro < 1 && picture.body && i === 0) {
      const fall = (1 - easeOut(intro)) * (L.heroBody.y - L.above)
      picture.body.y -= fall
      picture.body.phase -= fall / (0.257 * picture.body.size)
      picture.yaw += 1.6 * (1 - easeOut(intro))
    }

    const { body } = picture
    const travel = body && lastPhase != null && dt ? Math.abs(body.phase - lastPhase) / dt : 0
    lastPhase = body ? body.phase : null
    quiet += ((reduced ? 0 : 1 - clamp(travel * 3)) - quiet) * (1 - exp(-dt * 6))

    // A light pendulum, pushed by the pointer and by scrolling.
    if (reduced) swing.a = swing.v = swing.lag = 0
    else {
      const push = 0.03 * sin(clock * 0.7) + 0.02 * sin(clock * 1.13 + 1)
      swing.v += (-9 * swing.a - 1.5 * swing.v + push + clamp((scrollAt - previous) / view.H, -0.1, 0.1) * 5 * cos(clock * 1.9)) * dt
      swing.a = clamp(swing.a + swing.v * dt, -0.2, 0.2)
      swing.lag += (swing.v - swing.lag) * (1 - exp(-dt * 8))
      pointer.x += (pointer.tx - pointer.x) * (1 - exp(-dt * 4))
      pointer.y += (pointer.ty - pointer.y) * (1 - exp(-dt * 4))
      if (flare) { flare += dt; if (flare > model.clips.Flare.duration) flare = 0 }
    }

    // Colours turn in about half a second, whatever the scroll does.
    const goal = tone(i, t), ease = colour && !reduced ? 1 - exp(-dt * 8) : 1
    colour = goal.map((v, k) => (colour && Math.abs(v - colour[k]) > 0.4 ? lerp(colour[k], v, ease) : v))
    night += ((isNight(goal) ? 1 : 0) - night) * ease
    picture.night = night

    onFrame({ scroll: scrollAt, tone: colour, title: picture.title })

    const hold = clock / 6
    if (poster && posterVisible && (++posterTick % 2 || reduced)) { drawPoster(hold); blank = false }
    if (!picture.web && !picture.body) {
      if (!blank) { renderer.clear(); blank = true }
      shown = null
      return
    }
    blank = false
    const sway = body?.on === 'thread' ? 0.12 * sin(clock * 0.53) : 0
    const scene = compose(picture, dt, hold, [pointer.x + (reduced ? 0 : sway), pointer.y])
    renderer.render(canvas.width, canvas.height, view.dpr, scene)
    canvas.style.opacity = picture.opacity
  }

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || still.matches) return
    pointer.tx = (e.clientX / view.W - 0.5) * 0.62
    pointer.ty = (e.clientY / view.H - 0.5) * 0.3
    // Brushing past gives the thread a push.
    if (shown?.loose > 0.5 && hypot(e.clientX - shown.x, e.clientY - shown.y) < 0.09 * shown.size) swing.v += clamp(e.movementX / 900, -0.05, 0.05)
  }, { passive: true })
  addEventListener('click', e => {
    if (e.target.closest('a, button, input, [contenteditable]') || !shown || still.matches || flare) return
    if (hypot(e.clientX - shown.x, e.clientY - shown.y) < 0.1 * shown.size) flare = 0.0001
  })
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(raf)
    if (!document.hidden) { last = 0; raf = requestAnimationFrame(tick) }
  })
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf) })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  if (poster) new IntersectionObserver(([e]) => { posterVisible = e.isIntersecting }).observe(poster)

  resize()
  raf = requestAnimationFrame(tick)
  return {
    resize,
    get marks() { return view.marks },
    /** Stops the loop and draws one settled frame, for screenshots. */
    settle(seconds = 0) {
      cancelAnimationFrame(raf)
      scrollAt = colour = null; intro = 1; swing.a = swing.v = 0; pointer.x = pointer.y = 0
      for (let i = 0; i < max(1, seconds * 60); i++) step(1 / 60)
    },
  }
}
