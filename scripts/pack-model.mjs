// Turns model/Vespera-Ink.glb (5.6 MB) into public/model/vespera.bin.
// Every ink mark in the GLB is a seven-vertex fan. On the web each one is drawn
// as a single round point, so only its centre, radius and tone are kept.
// Layout: uint32 header length, JSON header, then the typed arrays it lists.
import fs from 'node:fs'
import zlib from 'node:zlib'

const glb = fs.readFileSync(new URL('../model/Vespera-Ink.glb', import.meta.url))
const jsonLength = glb.readUInt32LE(12)
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength))
const data = glb.buffer.slice(glb.byteOffset + 28 + jsonLength, glb.byteOffset + glb.length)
const lanes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const types = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }
const read = i => {
  const a = gltf.accessors[i]
  return new types[a.componentType](data, gltf.bufferViews[a.bufferView].byteOffset, a.count * lanes[a.type])
}

const chunks = []
let size = 0
const layout = {}
function put(name, array) {
  const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength)
  const pad = Buffer.alloc(-bytes.length & 3)
  layout[name] = [array.constructor.name, size, array.length]
  chunks.push(bytes, pad)
  size += bytes.length + pad.length
}

const joints = gltf.nodes.filter(n => !n.extras?.role)
const MM = 32767 / 0.12 // spider parts stay within 12 cm of their joint
const SILK = 32767 / 0.5 // web strands stay within 50 cm of the hub
const clamp8 = v => Math.max(0, Math.min(255, Math.round(v)))

// Spider: surface triangles plus one record per ink mark.
const pos = [], nrm = [], idx = [], dotPos = [], dotNrm = [], dotInk = []
const slots = []
joints.forEach((node, joint) => {
  if (node.mesh == null) return
  const slot = slots.push(joint) - 1
  for (const prim of gltf.meshes[node.mesh].primitives) {
    const p = read(prim.attributes.POSITION), n = read(prim.attributes.NORMAL), c = read(prim.attributes.COLOR_0)
    if (prim.material === 1) {
      for (let i = 0; i < p.length; i += 21) {
        let r = 0
        for (let j = 3; j < 21; j += 3) r += Math.hypot(p[i] - p[i + j], p[i + 1] - p[i + j + 1], p[i + 2] - p[i + j + 2])
        dotPos.push(p[i] * MM, p[i + 1] * MM, p[i + 2] * MM, (r / 7.25) * MM)
        dotNrm.push(n[i] * 127, n[i + 1] * 127, n[i + 2] * 127, 0)
        dotInk.push(clamp8(Math.sqrt(c[(i / 3) * 4] / 255) * 255), slot, 0, 0)
      }
    } else {
      const base = pos.length / 4
      for (let i = 0; i < p.length; i += 3) {
        pos.push(p[i] * MM, p[i + 1] * MM, p[i + 2] * MM, slot)
        nrm.push(n[i] * 127, n[i + 1] * 127, n[i + 2] * 127, Math.sqrt(c[(i / 3) * 4 + 1] / 255) * 127)
      }
      for (const i of read(prim.indices)) idx.push(base + i)
    }
  }
})
put('surfacePosition', Int16Array.from(pos, Math.round))
put('surfaceNormal', Int8Array.from(nrm, Math.round))
put('surfaceIndex', Uint16Array.from(idx))
put('dotPosition', Int16Array.from(dotPos, Math.round))
put('dotNormal', Int8Array.from(dotNrm, Math.round))
put('dotInk', Uint8Array.from(dotInk))

// Silk: the dragline and twelve web groups that open one after another.
const silkDots = [], silkInk = [], lineDots = [], strands = [], strandPoints = []
gltf.nodes.forEach(node => {
  if (!node.extras?.role) return
  const { role, id, lines } = node.extras
  const [base, marks] = gltf.meshes[node.mesh].primitives
  const p = read(marks.attributes.POSITION), c = read(marks.attributes.COLOR_0)
  const group = role === 'ray' ? id : 4 + id
  for (let j = 0; j < p.length; j += 21) {
    const r = Math.hypot(p[j + 3] - p[j], p[j + 4] - p[j + 1]), alpha = c[(j / 3) * 4 + 3]
    if (role === 'line') lineDots.push(p[j], -p[j + 1], r, alpha / 255)
    else {
      silkDots.push(p[j] * SILK, p[j + 1] * SILK, (p[j + 2] - r * 0.28) * SILK, r * SILK * 16)
      silkInk.push(alpha, group, 0, 0)
    }
  }
  if (role === 'line') return
  const q = read(base.attributes.POSITION)
  for (const [offset, count, sides] of lines) {
    strands.push([group, strandPoints.length / 3, count])
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        let sum = 0
        for (let j = 0; j < sides; j++) sum += q[3 * (offset + i * sides + j) + k]
        strandPoints.push((sum / sides) * SILK)
      }
    }
  }
})
put('silkPosition', Int16Array.from(silkDots, Math.round))
put('silkInk', Uint8Array.from(silkInk))
put('lineDots', Float32Array.from(lineDots))
put('strandPoints', Int16Array.from(strandPoints, Math.round))

// Clips: joint rotations as int16 quaternions, root offset and web opening as floats.
const keep = ['Flare', 'Descend', 'Weave', 'Ascend', 'HoldThread', 'HoldWeb', 'HoldHigh']
const webNodes = gltf.nodes.flatMap((n, i) => (n.extras?.role && n.extras.role !== 'line' ? [i] : []))
const clips = keep.map(name => {
  const clip = gltf.animations.find(a => a.name === name)
  const times = read(clip.samplers[0].input), frames = times.length
  const rotation = new Int16Array(frames * joints.length * 4)
  for (let f = 0; f < frames; f++) for (let j = 0; j < joints.length; j++) rotation[(f * joints.length + j) * 4 + 3] = 32767
  const offset = new Float32Array(frames * 3), web = new Float32Array(frames * webNodes.length)
  for (const { sampler, target } of clip.channels) {
    const out = read(clip.samplers[sampler].output)
    if (target.path === 'rotation' && target.node < joints.length) {
      for (let f = 0; f < frames; f++) for (let k = 0; k < 4; k++) rotation[(f * joints.length + target.node) * 4 + k] = Math.round(out[f * 4 + k] * 32767)
    } else if (target.path === 'translation' && target.node === 0) offset.set(out)
    else if (target.path === 'scale' && webNodes.includes(target.node)) {
      const g = webNodes.indexOf(target.node)
      for (let f = 0; f < frames; f++) web[f * webNodes.length + g] = out[f * 3]
    }
  }
  put(name + '.rotation', rotation)
  put(name + '.offset', offset)
  put(name + '.web', web)
  return { name, duration: times[frames - 1], frames }
})

const header = {
  scale: 1 / MM, silkScale: 1 / SILK, slots, strands, clips, groups: webNodes.length,
  joints: joints.map(n => ({ name: n.name, at: n.translation, children: n.children || [] })),
  attach: gltf.extras.silk.attach, center: gltf.extras.silk.center, layout,
}
let json = Buffer.from(JSON.stringify(header))
json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)])
const head = Buffer.alloc(4)
head.writeUInt32LE(json.length)
const file = Buffer.concat([head, json, ...chunks])
fs.writeFileSync(new URL('../public/model/vespera.bin', import.meta.url), file)
console.log(`${(file.length / 1024) | 0} KB, ${(zlib.gzipSync(file).length / 1024) | 0} KB gzipped`,
  { marks: dotInk.length / 4, silk: silkInk.length / 4, line: lineDots.length / 4, vertices: pos.length / 4, triangles: idx.length / 3 })
