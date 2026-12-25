import { exp, max, min, qaxis, qmul, sin } from './math.js'

export const THRASH = 2.8
/** How hard she is fighting `s` seconds after being poked: hard bursts that die away. */
export const fury = s => (s > 0 && s < THRASH ? min(1, s / 0.05) * exp(-max(0, s - 1.2) * 2.3) * (0.6 + 0.4 * max(0, sin(s * 10))) : 0)

/** Throws every leg about, each at its own rate, and wrenches the body with them. */
export function thrash(pose, s) {
  const a = fury(s), { joints, offset } = pose
  if (a <= 0) return pose
  for (let i = 0; i < 8; i++) {
    const first = 3 + i * 5, side = i < 4 ? 1 : -1, w = 23 + ((i * 2.7) % 8), p = i * 1.9
    joints[first] = qmul(qaxis(0, 0, 1, side * 0.46 * a * sin(w * s + p)), qmul(qaxis(1, 0, 0, 0.3 * a * sin(w * 0.8 * s + p * 2)), joints[first]))
    joints[first + 1] = qmul(joints[first + 1], qaxis(1, 0, 0, 0.42 * a * sin(w * 1.25 * s + p * 1.4)))
    joints[first + 2] = qmul(joints[first + 2], qaxis(1, 0, 0, 0.5 * a * sin(w * 1.1 * s + p * 2.3)))
  }
  for (const j of [43, 44, 45, 46]) joints[j] = qmul(joints[j], qaxis(1, 0, 0, 0.5 * a * sin(41 * s + j)))
  joints[0] = qmul(joints[0], qmul(qaxis(0, 0, 1, 0.2 * a * sin(26 * s)), qaxis(0, 1, 0, 0.22 * a * sin(19 * s))))
  joints[1] = qmul(joints[1], qmul(qaxis(1, 0, 0, 0.28 * a * sin(31 * s)), qaxis(0, 0, 1, 0.24 * a * sin(22 * s + 1))))
  offset[0] += 0.011 * a * sin(33 * s); offset[1] += 0.013 * a * sin(28 * s + 2)
  return pose
}
