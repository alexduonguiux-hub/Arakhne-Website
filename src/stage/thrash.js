import { exp, max, min, qaxis, qmul, sin } from './math.js'

export const THRASH = 2.8
/** How hard she is fighting `s` seconds after being poked: hard bursts that die away. */
export const fury = s => (s > 0 && s < THRASH ? min(1, s / 0.05) * exp(-max(0, s - 1.2) * 2.3) * (0.6 + 0.4 * max(0, sin(s * 10))) : 0)

/** Throws every leg about, each at its own rate, and wrenches the body with them. */
export function thrash(pose, s) {
  const a = fury(s), { joints, offset } = pose
  if (a <= 0) return pose
  for (let i = 0; i < 8; i++) {
    const first = 3 + i * 5, side = i < 4 ? 1 : -1, w = 16 + ((i * 2.7) % 7), p = i * 1.9
    joints[first] = qmul(qaxis(0, 0, 1, side * 0.58 * a * sin(w * s + p)), qmul(qaxis(1, 0, 0, 0.38 * a * sin(w * 0.8 * s + p * 2)), joints[first]))
    joints[first + 1] = qmul(joints[first + 1], qaxis(1, 0, 0, 0.54 * a * sin(w * 1.25 * s + p * 1.4)))
    joints[first + 2] = qmul(joints[first + 2], qaxis(1, 0, 0, 0.62 * a * sin(w * 1.1 * s + p * 2.3)))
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
