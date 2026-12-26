import { createHang } from '../src/stage/hang.js'
import { LEGS, bend } from '../src/stage/legs.js'
import { qaxis, qinv, qmul, qrot, sub } from '../src/stage/math.js'
import { parseModel } from '../src/stage/model.js'
import { createRenderer } from '../src/stage/renderer.js'
import { createWeb } from '../src/stage/silk.js'
import { createWalker } from '../src/stage/walk.js'

// The spider of the site, drawn large for print: `drawSpider(shot)` answers with a PNG on nothing, how
// wide that is, and where her spinneret is, both in metres and from her middle.
const FIT = [0.65, 1.07]
const seeded = seed => () => (seed = (seed * 48271) % 2147483647) / 2147483647

const canvas = document.createElement('canvas')
const gl = canvas.getContext('webgl', { antialias: true, alpha: true, stencil: true, premultipliedAlpha: true, preserveDrawingBuffer: true })
const model = parseModel(await (await fetch('/model/vespera.bin')).arrayBuffer())
export const web = createWeb(model, FIT)
export const deep = model.header.center[2] // how far under her the web lies
const renderer = createRenderer(gl, model, web)

/** Hanging from her thread, or at work on it. */
function hanging({ at = 6, busy = 0, stand = 0, slide = 0, drawing = 0, act }) {
  const limbs = createHang()
  let pose
  for (let t = 0; t < 1.5; t += 1 / 60) pose = limbs.step(1 / 60, at + t, { stand, slide, restless: busy, drawing, flung: 0, startled: 0, act })
  return pose
}
/** On her feet: walking on bare ground for `at` seconds, or standing on the strands of a web, `x` and `y` metres from its hub. */
function walking({ at = 2, pace = 0.22, turn = 0, on, scale = 1, x = 0, y = 0, seed = 7 }) {
  const { random } = Math
  Math.random = seeded(seed)
  const walker = createWalker(on === 'web' ? web.footholds : [], { sway: () => [0, 0] })
  let pose
  for (let t = 0; t <= at; t += 1 / 60) pose = walker.update({ x: x + (pace * (t - at) * Math.sin(turn)), y: y - pace * (t - at) * Math.cos(turn), turn, size: scale }, 1 / 60, 3 + t, deep * Math.min(1, scale / 0.58))
  Math.random = random
  return pose
}

export function drawSpider({ size, night = 0, fine = 0, turn = 0, pitch = 0, yaw = 0, walk, hang, box = 0.36 }) {
  const pose = walk ? walking({ ...walk, turn }) : hanging(hang ?? {})
  const joints = Array.from({ length: model.count }, () => [0, 0, 0, 1]), level = qinv(pose.root)
  joints[0] = pose.root; joints[1] = pose.abdomen
  pose.palps.forEach((angle, i) => { joints[43 + 2 * i] = qaxis(1, 0, 0, angle); joints[44 + 2 * i] = qaxis(1, 0, 0, -0.4 * angle) })
  LEGS.forEach((leg, i) => bend(leg, qrot(level, sub(pose.feet[i], pose.shift)), { stand: pose.stand, knee: pose.knee[i], curl: pose.curl[i] }, joints))
  const view = qmul(qmul(qaxis(1, 0, 0, pitch), qaxis(0, 1, 0, yaw)), qaxis(0, 0, 1, turn)), rotations = [], translations = []
  const shift = qrot(view, pose.shift), tip = model.solve({ joints }, view, rotations, translations), focal = 1.72 * size
  for (const t of translations) for (const k of [0, 1, 2]) t[k] += shift[k]
  const side = Math.ceil(box * size), w = 1 - ((tip[2] + shift[2]) * size) / focal
  canvas.width = canvas.height = side
  renderer.render(side, side, 1, { night, body: { x: side / 2, y: side / 2, size, focal, fine, rotations, translations } })
  return { side: side / size, tip: [(tip[0] + shift[0]) / w, -(tip[1] + shift[1]) / w], url: canvas.toDataURL('image/png') }
}
