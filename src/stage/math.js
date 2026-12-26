export const { sin, cos, PI, min, max, atan2, abs, exp, sign, floor } = Math
/** Of up to four, as quaternions are; the one of the browser is many times slower, for it guards against numbers there are none of here. */
export const hypot = (x, y = 0, z = 0, w = 0) => Math.sqrt(x * x + y * y + z * z + w * w)
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = x => ((x = clamp(x)), x * x * (3 - 2 * x))
export const ramp = (x, a, b) => smooth((x - a) / (b - a))
/** Eased at both ends, but moving from the first pixel of scroll. */
export const glide = x => ((x = clamp(x)), 0.55 * x + 0.45 * smooth(x))
export const easeOut = x => 1 - (1 - clamp(x)) ** 3

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = a => {
  const k = 1 / (hypot(...a) || 1)
  return a.map(x => x * k)
}

// Quaternions are [x, y, z, w].
export const qmul = ([x, y, z, w], [a, b, c, d]) => [
  w * a + x * d + y * c - z * b,
  w * b - x * c + y * d + z * a,
  w * c + x * b - y * a + z * d,
  w * d - x * a - y * b - z * c,
]
export const qinv = q => [-q[0], -q[1], -q[2], q[3]]
export const qaxis = (x, y, z, angle) => [x * sin(angle / 2), y * sin(angle / 2), z * sin(angle / 2), cos(angle / 2)]
export const qrot = (q, v) => {
  const [x, y, z, w] = q
  const a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]
}
export const qmix = (a, b, t) => {
  if (t <= 0) return a
  if (t >= 1) return b
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t
  return unit([a[0] * (1 - t) + b[0] * s, a[1] * (1 - t) + b[1] * s, a[2] * (1 - t) + b[2] * s, a[3] * (1 - t) + b[3] * s])
}
