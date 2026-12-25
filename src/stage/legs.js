import { add, atan2, cos, cross, dot, hypot, lerp, max, min, mul, qinv, qmul, sin, sub, unit } from './math.js'

// Her legs: where they are hung, how long each segment is, and how their joints may bend.
// The figures are the model's own (gait.mjs), 5000 units to the metre, legs from hind to front,
// right side first. A spider's knee is the hinge between femur and patella; the one between
// tibia and metatarsus does the rest. Both have a muscle to bend them but none to stretch them,
// so neither ever opens past straight; patella and tibia hardly move against each other.
const UNITS = 5000
const sockets = [[49, 93, -6], [68, 57, -4], [65, 16, -3], [45, -19, -2]]
const spans = [871, 606, 630, 957]
const ratios = [[0.315, 0.067, 0.294, 0.226, 0.098], [0.326, 0.052, 0.267, 0.225, 0.13], [0.34, 0.047, 0.268, 0.24, 0.105], [0.303, 0.052, 0.319, 0.212, 0.114]]
/** Which way the knees point. */
const poles = [[1, 0.54, 0.69], [0.06, 0.53, 1.13], [0.35, 0.55, 1.24], [1, -0.3, 1.1]]
/** Slope of each segment against the line from hip to foot: the shape of the legs as designed. */
const shapes = [[1.13, 0.35, 0.28, -0.95, -1.24], [1.14, 0.3, 0.19, -0.94, -1.16], [1.3, 0.18, 0.06, -0.87, -1.09], [1.24, 0.24, 0.18, -0.91, -1.07]]
const odd = [0.99, 0.16, -0.54, -0.26, -0.57] // the front right leg reaches out, drawn a touch past straight
/** The feet as designed, hanging from her thread and standing on a web: right and left of each pair. */
const hanging = [[[0, 774, 0], [0, 613, 0]], [[529, 101, -64], [-392, -140, -41]], [[492, -318, -104], [-428, -324, -93]], [[281, -845, -13], [-132, -625, -21]]]
const standing = [[[394, 717, -182], [-356, 625, -185]], [[564, 172, -205], [-533, 177, -204]], [[565, -179, -173], [-522, -157, -174]], [[390, -691, -173], [-341, -644, -174]]]

// Past the designed shape a leg folds at these rates (knee, patella, second hinge, foot), up to these angles.
const FOLD = [1, 0.06, 0.62, 0.22], MOST = [1.95, 0.75, 1.85, 0.8]

function basis(X, Y, Z) {
  const [a, d, g] = X, [b, e, h] = Y, [c, f, i] = Z
  if (a + e + i > 0) return unit([h - f, c - g, d - b, 1 + a + e + i])
  if (a > e && a > i) return unit([1 + a - e - i, b + d, c + g, h - f])
  if (e > i) return unit([b + d, 1 - a + e - i, f + h, c - g])
  return unit([c + g, f + h, 1 - a - e + i, d - b])
}

/** Hip to foot for a leg folded like this, in the plane it bends in. */
function span(lengths, folds) {
  let x = lengths[0], y = 0, a = 0
  for (let i = 0; i < 4; i++) { a -= folds[i]; x += lengths[i + 1] * cos(a); y += lengths[i + 1] * sin(a) }
  return [x, y]
}
const halve = (a, b, over) => { for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (over(m)) a = m; else b = m } return (a + b) / 2 }

export const LEGS = []
for (const s of [1, -1]) {
  for (let j = 0; j < 4; j++) {
    const k = s > 0 ? 0 : 1, lengths = ratios[j].map(t => t * spans[j]), root = [s * sockets[j][0], sockets[j][1], sockets[j][2]]
    const shape = j === 3 && s > 0 ? odd : shapes[j], slopes = shape.slice(0, 4).map((v, i) => v - shape[i + 1])
    // How far each joint is folded in the design, for the leg just to reach the foot.
    const folds = foot => { const d = hypot(...sub(foot, root)), t = halve(0, 1.95, t => hypot(...span(lengths, slopes.map(v => v * t))) > d); return slopes.map(v => v * t) }
    const leg = {
      j, s, root, lengths, first: 3 + LEGS.length * 5, pole: [s * poles[j][0], j === 1 && s > 0 ? 0.61 : poles[j][1], poles[j][2]],
      hang: mul(hanging[j][k], 1 / UNITS), stand: mul(standing[j][k], 1 / UNITS), hip: mul(root, 1 / UNITS), reach: spans[j] / UNITS,
      folded: [folds(hanging[j][k]), folds(standing[j][k])],
    }
    leg.zero = frames(leg, hanging[j][k], 0, 0, 0)
    LEGS.push(leg)
  }
}

/** Directions of the five bones when the foot is at `goal`; see `bend`. */
function frames({ root, lengths, pole, folded }, goal, stand, knee, curl) {
  const v = sub(goal, root), axis = unit(v), full = lengths.reduce((a, b) => a + b), distance = min(full * 0.995, hypot(...v))
  const up = [pole[0], pole[1] + 0.3 * knee, pole[2] + knee], across = unit(sub(up, mul(axis, dot(axis, up)))), z = unit(cross(axis, across))
  const rest = folded[0].map((a, i) => lerp(a, folded[1][i], stand) + (i === 2 ? 0.4 : i === 3 ? 0.34 : 0) * curl)
  // More bent than designed, she folds at the hinges; less, every joint opens towards straight.
  const at = x => rest.map((a, i) => (x > 0 ? min(a + FOLD[i] * x, max(a, MOST[i])) : a * (1 + x)))
  const long = x => hypot(...span(lengths, at(x))) > distance
  const folds = at(long(0) ? halve(0, 2.4, long) : halve(-1, 0, long)), [x, y] = span(lengths, folds)
  let a = -atan2(y, x)
  return lengths.map((_, i) => {
    if (i) a -= folds[i - 1]
    const d = add(mul(axis, cos(a)), mul(across, sin(a)))
    return basis(cross(d, z), d, z)
  })
}

/**
 * Bends a leg so that its foot is at `goal`, in metres from her middle. `stand` goes from the
 * hanging shape to the standing one, `knee` lifts the knee, `curl` folds the outer half of the
 * leg in. Writes the leg's five joint rotations into `joints`.
 */
export function bend(leg, goal, { stand = 0, knee = 0, curl = 0 }, joints) {
  let before = [0, 0, 0, 1]
  frames(leg, mul(goal, UNITS), stand, knee, curl).forEach((q, k) => {
    const world = qmul(q, qinv(leg.zero[k]))
    joints[leg.first + k] = qmul(qinv(before), world)
    before = world
  })
}
