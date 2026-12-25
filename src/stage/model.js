import { add, clamp, floor, min, qmul, qrot, sub } from './math.js'

const arrays = { Int16Array, Int8Array, Uint16Array, Uint8Array, Float32Array }

/** Reads public/model/vespera.bin, which scripts/pack-model.mjs builds from the GLB. */
export function parseModel(buffer) {
  const length = new DataView(buffer).getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)))
  const base = 4 + length
  const data = {}
  for (const [name, [type, offset, count]] of Object.entries(header.layout)) data[name] = new arrays[type](buffer, base + offset, count)
  const count = header.joints.length

  /** Opening of the twelve web groups while she spins them out, `t` of the way through. */
  const webOpening = (t, out) => {
    const { groups } = header, last = data.opening.length / groups - 1, at = clamp(t) * last, i = min(last - 1, floor(at)), f = at - i
    for (let g = 0; g < groups; g++) out[g] = data.opening[i * groups + g] * (1 - f) + data.opening[(i + 1) * groups + g] * f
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

  return { header, data, count, webOpening, solve }
}
