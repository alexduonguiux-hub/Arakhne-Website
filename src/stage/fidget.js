import { qaxis, qmul, sin } from './math.js'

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
