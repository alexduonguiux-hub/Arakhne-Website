import { qinv, qmix, qmul, qrot, add, sub, clamp } from './math.js'

const arrays = { Int16Array, Int8Array, Uint16Array, Uint8Array, Float32Array }

/** Reads public/model/vespera.bin, which scripts/pack-model.mjs builds from the GLB. */
export function parseModel(buffer) {
  const length = new DataView(buffer).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  const base = 4 + length
  const data = {}
  for (const [name, [type, offset, count]] of Object.entries(header.layout)) data[name] = new arrays[type](buffer, base + offset, count)
  const count = header.joints.length
  const clips = {}
  for (const { name, duration, frames } of header.clips) {
    clips[name] = { duration, last: frames - 1, rotation: data[name + '.rotation'], offset: data[name + '.offset'], web: data[name + '.web'] }
  }

  // Position of a clip in frames for a progress of 0 to 1.
  const cursor = (clip, t) => clamp(t, 0, 1) * clip.last
  const sampleQuat = (clip, at, joint) => {
    const i = Math.min(clip.last - 1, Math.floor(at)), f = at - i
    const a = (i * count + joint) * 4, b = a + count * 4, r = clip.rotation
    return qmix([r[a] / 32767, r[a + 1] / 32767, r[a + 2] / 32767, r[a + 3] / 32767],
      [r[b] / 32767, r[b + 1] / 32767, r[b + 2] / 32767, r[b + 3] / 32767], Math.max(f, 1e-9))
  }
  const sampleLane = (clip, array, lanes, at, k) => {
    const i = Math.min(clip.last - 1, Math.floor(at)), f = at - i
    return array[i * lanes + k] * (1 - f) + array[(i + 1) * lanes + k] * f
  }

  /** Joint rotations and root offset (metres) of a clip at progress t. */
  function pose(name, t) {
    const clip = clips[name], at = cursor(clip, t)
    return {
      joints: Array.from({ length: count }, (_, j) => sampleQuat(clip, at, j)),
      offset: [0, 1, 2].map(k => sampleLane(clip, clip.offset, 3, at, k)),
    }
  }

  /** Adds the movement of a looping hold clip, relative to its own first frame. */
  function overlay(target, name, t, weight = 1) {
    if (weight <= 0) return target
    const clip = clips[name], at = cursor(clip, t % 1)
    for (let j = 0; j < count; j++) {
      const delta = qmul(qinv(sampleQuat(clip, 0, j)), sampleQuat(clip, at, j))
      target.joints[j] = qmul(target.joints[j], qmix([0, 0, 0, 1], delta, weight))
    }
    for (let k = 0; k < 3; k++) target.offset[k] += (sampleLane(clip, clip.offset, 3, at, k) - clip.offset[k]) * weight
    return target
  }

  function flare(target, seconds, weight = 1) {
    const clip = clips.Flare
    if (!(seconds > 0) || seconds >= clip.duration) return target
    const at = cursor(clip, seconds / clip.duration)
    for (let j = 0; j < count; j++) target.joints[j] = qmul(target.joints[j], qmix([0, 0, 0, 1], sampleQuat(clip, at, j), weight))
    return target
  }

  const mixPose = (a, b, t) => t <= 0 ? a : t >= 1 ? b : {
    joints: a.joints.map((q, j) => qmix(q, b.joints[j], t)),
    offset: a.offset.map((x, k) => x + (b.offset[k] - x) * t),
  }

  /** Opening of the twelve web groups while the Weave clip spins them out. */
  const webOpening = (t, out) => {
    const clip = clips.Weave, at = cursor(clip, t)
    for (let g = 0; g < header.groups; g++) out[g] = sampleLane(clip, clip.web, header.groups, at, g)
    return out
  }

  // World transform of every joint under a root rotation. Also returns the
  // spinneret (where the thread leaves the abdomen) and the eight foot tips.
  const spinneret = sub(header.attach, header.joints[1].at)
  function solve(current, view, rotations, translations) {
    let tip = null
    const visit = (j, parentQ, parentT) => {
      const at = add(parentT, j ? qrot(parentQ, header.joints[j].at) : [0, 0, 0])
      const q = qmul(parentQ, current.joints[j])
      rotations[j] = q
      translations[j] = at
      if (j === 1) tip = add(at, qrot(q, spinneret))
      for (const c of header.joints[j].children) visit(c, q, at)
    }
    visit(0, view, [0, 0, 0])
    return tip
  }

  return { header, data, clips, count, pose, overlay, flare, mixPose, webOpening, solve }
}
