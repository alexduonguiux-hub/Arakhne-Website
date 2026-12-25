import { clamp, cross, dot, exp, lerp, max, min, qaxis, qmul, qrot, ramp, sin, smooth, unit } from './math.js'

const { acos } = Math

export const THRASH = 2.8
/** How hard she is fighting `s` seconds after being poked: hard bursts that die away. */
export const fury = s => (s > 0 && s < THRASH ? min(1, s / 0.05) * exp(-max(0, s - 1.2) * 2.3) * (0.6 + 0.4 * max(0, sin(s * 10))) : 0)

/**
 * Folds a leg up under her (1) or drives it out straight (-1). `at` gives that for each joint
 * from the hip outwards, so a kick can run down the leg like a whip. Each joint bends in the
 * plane it is already bent in, and never past straight.
 */
function flex(joints, bones, first, at) {
  const up = qrot(joints[first], bones[first + 1].at), c = at(0)
  joints[first] = qmul(turnTo(up, [0, 0, 1], c > 0 ? 0.62 * c : 0.12 * c), joints[first])
  FOLD.forEach((fold, k) => {
    const j = first + 1 + k, c = at(k + 1), along = bones[j].at, out = qrot(joints[j], bones[j + 1].at)
    const bend = acos(clamp(dot(unit(along), unit(out)), -1, 1))
    joints[j] = qmul(turnTo(out, along.map(v => -v), c > 0 ? fold * c : bend * 0.86 * c), joints[j])
  })
}
const FOLD = [0.75, 0.85, 0.6] // radians at the knee, below it, and at the ankle
const turnTo = (from, to, angle) => qaxis(...unit(cross(from, to)), angle)

/** One kick, u from 0 to 1: drawn in, shot out, held there shaking, let go. */
const kick = u => (u < 0.5 ? lerp(-0.25, 1, smooth(u / 0.5)) : u < 0.62 ? lerp(1, -1, smooth((u - 0.5) / 0.12)) : u < 0.72 ? -1 + 0.2 * sin(u * 90) : lerp(-1, -0.25, smooth((u - 0.72) / 0.28)))

/** She clenches, then kicks: every leg pulls in and lashes out in its own time, wrenching the body with it. */
export function thrash(pose, s, bones) {
  const a = fury(s), { joints, offset } = pose
  if (a <= 0) return pose
  const force = min(1, s / 0.06) * exp(-max(0, s - 1.5) * 1.5) * (1 - ramp(s, THRASH - 0.5, THRASH)), clench = 1 - ramp(s, 0.16, 0.34)
  for (let i = 0; i < 8; i++) {
    // The outer pairs, the longest legs, fight hardest.
    const first = 3 + i * 5, side = i < 4 ? 1 : -1, w = 16 + ((i * 2.7) % 7), p = i * 1.9, outer = i % 4 === 0 || i % 4 === 3
    // Neighbours and opposite legs take turns.
    const beat = max(0, s - 0.16) * ((outer ? 2.9 : 2.3) + 0.5 * ((i * 0.37) % 1)) + 0.5 * ((i + (i > 3)) % 2) + 0.11 * i + 1
    flex(joints, bones, first, k => force * (lerp(kick((beat - 0.05 * k) % 1), 0.95, clench) + (k ? 0.16 * sin(w * 1.3 * s + p - 1.3 * k) : 0)))
    joints[first] = qmul(qaxis(0, 0, 1, side * force * ((outer ? 0.34 : 0.2) * sin(w * 0.5 * s + p) + 0.06 * sin(w * 1.6 * s + p))), joints[first])
  }
  for (const j of [43, 44, 45, 46]) joints[j] = qmul(joints[j], qaxis(1, 0, 0, 0.5 * a * sin(41 * s + j)))
  joints[0] = qmul(joints[0], qmul(qaxis(0, 0, 1, 0.2 * a * sin(26 * s)), qaxis(0, 1, 0, 0.22 * a * sin(19 * s))))
  joints[1] = qmul(joints[1], qmul(qaxis(1, 0, 0, 0.28 * a * sin(31 * s)), qaxis(0, 0, 1, 0.24 * a * sin(22 * s + 1))))
  offset[0] += 0.011 * a * sin(33 * s); offset[1] += 0.013 * a * sin(28 * s + 2)
  return pose
}

/**
 * Busy legs, for swinging down and for shooting silk: the hind pair reel it out of the
 * spinneret hand over hand, the others paddle, stretch and curl, no two in step.
 */
export function fidget(pose, s, a) {
  if (!(a > 0)) return pose
  const { joints } = pose
  for (let i = 0; i < 8; i++) {
    const first = 3 + i * 5, j = i % 4, side = i < 4 ? 1 : -1, hind = j === 0
    const w = hind ? 10 : 6.2 + ((i * 1.37) % 3), p = hind ? (side > 0 ? 0 : 3.1416) : i * 2.1
    // Every leg rests and hurries in its own time.
    const k = a * (hind ? 1.4 : 1.4 + 0.45 * sin(s * 1.3 + i * 1.7)), beat = sin(w * s + p), late = sin(w * s + p - 1.1), slow = sin(w * 0.43 * s + p * 1.7)
    joints[first] = qmul(qaxis(0, 0, 1, side * k * (hind ? 0.2 * beat : 0.17 * beat + 0.13 * slow)), qmul(qaxis(1, 0, 0, k * (hind ? 0.26 * late : 0.2 * late)), joints[first]))
    joints[first + 1] = qmul(joints[first + 1], qaxis(1, 0, 0, k * (hind ? 0.34 * beat : 0.24 * late + 0.12 * slow)))
    joints[first + 2] = qmul(joints[first + 2], qaxis(1, 0, 0, k * (hind ? 0.46 * late : 0.34 * beat)))
    joints[first + 3] = qmul(joints[first + 3], qaxis(1, 0, 0, k * 0.26 * sin(w * s + p - 2)))
  }
  for (const j of [43, 45]) joints[j] = qmul(joints[j], qaxis(1, 0, 0, 0.32 * a * sin(11 * s + j)))
  joints[1] = qmul(joints[1], qmul(qaxis(1, 0, 0, 0.09 * a * sin(8.6 * s)), qaxis(0, 0, 1, 0.07 * a * sin(4.3 * s + 1))))
  joints[0] = qmul(joints[0], qaxis(0, 0, 1, 0.045 * a * sin(4.3 * s)))
  return pose
}
