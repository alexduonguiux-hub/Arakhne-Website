// The markings of a garden cross spider (Araneus diadematus), drawn in the model's own ink
// dots: on her back a dark leaf with a scalloped edge and a pale rim, a cross of pale drops
// towards the front and rows of small spots behind it; three bands on the carapace; under the
// abdomen a dark field between two pale brackets.
// All in millimetres in the frame of a joint: x across, y from head to tail, z towards the back.
const { abs, atan2, cos, hypot, max, min, sin, sqrt, PI } = Math
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => max(a, min(b, v))
const ramp = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const NONE = { dark: 0, pale: 0 } // `fine` asks for smaller dots, along an edge

/** The cross-section of a part, slice by slice: half its width and height, and where its middle is. */
function measure(vertices) {
  const from = min(...vertices.map(v => v[1])), step = (max(...vertices.map(v => v[1])) - from) / 14
  const slices = Array.from({ length: 14 }, (_, k) => {
    const near = vertices.filter(v => v[1] >= from + step * (k - 0.02) && v[1] <= from + step * (k + 1.02)), z = near.map(v => v[2]), low = min(...z), high = max(...z)
    return [max(...near.map(v => abs(v[0]))), (high - low) / 2, (high + low) / 2]
  })
  return y => { const t = clamp((y - from) / step - 0.5, 0, 12.999), k = t | 0; return slices[k].map((v, j) => mix(v, slices[k + 1][j], t - k)) }
}

/** Pale drops: [across, along, half its length, half its width, how far it is turned from the long axis]. */
const DROPS = [
  [0, 9, 5.4, 2.3, 0], [0, 25, 6.6, 2.3, 0], [7.2, 16.4, 5.2, 1.9, 1.5], // the cross
  [0, 35, 2.4, 1.6, 0], [0, 42, 1.9, 1.3, 0], [0, 48, 1.4, 1.1, 0],
  [7.6, 29, 2, 1.5, 0.5], [6.6, 37, 1.8, 1.3, 0.4], [5, 44, 1.5, 1.1, 0.3],
]
/** How far outside the nearest drop a place is, in mm; negative inside. */
const toDrop = (across, along) => min(...DROPS.map(([x, y, long, wide, turn]) => {
  const u = abs(across) - x, v = along - y, a = u * cos(turn) - v * sin(turn), b = u * sin(turn) + v * cos(turn)
  return (hypot(a / wide, b / long) - 1) * wide
}))

function back(across, along) {
  const t = (along - 3) / 54.5
  if (t < 0 || t > 1.03) return NONE
  const lobe = t > 0.2 ? abs(sin(((t - 0.2) / 0.8) * 5 * PI)) ** 0.6 : 1
  const wide = (t < 0.28 ? 18 * sqrt(max(0, 1 - ((0.28 - t) / 0.3) ** 2)) : mix(18, 4.6, ((t - 0.28) / 0.75) ** 1.1)) * mix(0.8, 1.04, lobe)
  const inside = wide - abs(across), drop = toDrop(across, along)
  if (drop < 0 || (inside < -0.3 && inside > -2.1)) return { dark: 0, pale: 1 }
  if (inside < 0) return { dark: inside < -2 && inside > -3.3 ? 0.8 : 0, pale: 0, fine: true } // the rim is drawn round once more
  // Black along the edge, browner in the middle, with a bar across it at every lobe.
  const heart = 0.5 + 0.3 * lobe * ramp(t, 0.3, 0.5)
  return { dark: max(mix(1, heart, ramp(inside, 2.6, 7)), drop < 1.5 ? 1 : 0), pale: 0, fine: drop < 1.5 || inside < 1.8 }
}

function belly(across, along) {
  const x = abs(across), bracket = 10.4 - 3 * ((along - 32) / 11) ** 2, wide = mix(1.9, 1.2, clamp((along - 21) / 22))
  if (along > 21 && along < 43 && abs(x - bracket) < wide) return { dark: 0, pale: 1 }
  if (abs(along - 14.5 - 0.02 * across * across) < 0.8 && x < 13) return { dark: 0.9, pale: 0, fine: true } // the furrow
  if (hypot(across / 3.2, (along - 10.5) / 2.6) < 1) return { dark: 0.9, pale: 0, fine: true }
  return { dark: 0.85 * ramp(9.2 - x, 0, 1.6) * ramp(along, 16.5, 19) * (1 - ramp(along, 50, 56)), pale: 0, fine: x > 6.5 }
}

function carapace(across, along, angle) {
  const middle = mix(1.3, 2.9, ramp(-along, -15, 0)) - abs(across), fade = ramp(along, -9, -5) * (1 - ramp(along, 13, 16))
  return { dark: max(0.8 * ramp(middle, -0.2, 0.5), 0.6 * ramp(abs(angle), 0.86, 0.95) * (1 - ramp(abs(angle), 1.2, 1.35))) * fade, pale: 0 }
}

/**
 * `dots` and `triangles` are those of one part: [{ p, n, r, tone }] and [[a, b, c] of { p, n }], in mm.
 * Gives the dots with the markings drawn in. `when` is 0 for a dot that is always there, 1 for
 * one by day, 2 for one by night, when dots are light and it is the pale marks that are drawn;
 * `free` is how far a copy of the dot may be moved over the skin, in mm, without blurring an edge.
 */
export function mark(part, dots, triangles) {
  let seed = 4711
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const section = measure(triangles.flat().map(v => v.p))
  const at = ([x, y, z]) => {
    const [wide, high, middle] = section(y), angle = atan2(x / wide, (z - middle) / high)
    if (part === 'Carapace') return abs(angle) < PI / 2 ? carapace(angle * wide, y, angle) : NONE
    if (abs(angle) < PI / 2) return back(angle * wide, y)
    return belly((angle > 0 ? PI - angle : -PI - angle) * wide, y)
  }
  const out = dots.map(dot => {
    const { dark, pale } = at(dot.p), rim = pale || [0, 1, 2, 3].some(k => at([dot.p[0] + cos(k * PI / 2) * dot.r, dot.p[1] + sin(k * PI / 2) * dot.r, dot.p[2]]).pale)
    return { ...dot, when: rim ? 2 : dark > 0.3 && random() < 0.7 * dark ? 1 : 0 }
  })

  // New dots are strewn over the skin, never closer together than the tone asks for.
  const area = triangles.map(([a, b, c]) => { const u = b.p.map((v, k) => v - a.p[k]), w = c.p.map((v, k) => v - a.p[k]); return hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2 })
  const sums = []; area.reduce((sum, v, i) => (sums[i] = sum + v), 0)
  const pick = v => { let a = 0, b = sums.length - 1; while (a < b) { const m = (a + b) >> 1; if (sums[m] < v) a = m + 1; else b = m } return a }
  for (let i = 0; i < 90000; i++) {
    const [a, b, c] = triangles[pick(random() * sums.at(-1))], s = sqrt(random()), t = random(), w = [1 - s, s * (1 - t), s * t]
    const p = [0, 1, 2].map(k => w[0] * a.p[k] + w[1] * b.p[k] + w[2] * c.p[k]), { dark, pale, fine } = at(p)
    if (!pale && dark < 0.1) continue
    const gap = pale ? 0.8 : mix(2.6, fine ? 0.72 : 0.95, dark ** 0.8), when = pale ? 2 : 1, r = pale || fine ? mix(0.28, 0.46, random()) : mix(0.36, 0.64, random())
    if (out.some(o => (o.when === when || !o.when) && hypot(o.p[0] - p[0], o.p[1] - p[1], o.p[2] - p[2]) < gap * (o.when ? 1 : 0.85))) continue
    const n = [0, 1, 2].map(k => w[0] * a.n[k] + w[1] * b.n[k] + w[2] * c.n[k]), long = hypot(...n)
    out.push({ p, n: n.map(v => v / long), r, tone: mix(23, pale ? 30 : 48, random() ** 1.5), when })
  }
  for (const dot of out) {
    const here = at(dot.p), clear = d => [0, 1, 2, 3, 4, 5, 6, 7].every(k => { const q = at([dot.p[0] + d * cos(k * PI / 4), dot.p[1] + d * sin(k * PI / 4), dot.p[2]]); return q.pale === here.pale && abs(q.dark - here.dark) < 0.5 })
    dot.free = [1.6, 1.1, 0.7, 0.4].find(clear) ?? 0.15
  }
  return out
}
