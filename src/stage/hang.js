import { clamp, cos, exp, lerp, max, qaxis, qmul, ramp, sin, smooth, PI } from './math.js'
import { LEGS } from './legs.js'
import { gesture } from './whims.js'

// What her legs do while she has no ground under them: hanging from her thread, letting
// herself down, drawing silk, and sitting still on a web. Everything is said in places for the
// feet, in metres from her middle (y towards the abdomen, z towards her back); legs.js bends
// the legs to them. The designed poses are home, and every movement starts and ends there.

const SPINNERET = 0.0842, STROKE = 0.052 // metres of thread that pass through one hind foot at a time
export const STARTLE = 1.7 // seconds
/** Turn in the order of steps, from hind to front: the diagonal legs together, a little after one another. */
export const TURN = [0, 0.52, 0.1, 0.62]
export const turnOf = ({ j, s }) => TURN[j] + (s > 0 ? 0 : 0.5)
const wrap = u => u - Math.floor(u)

// Legs off the ground go on stepping: a slow pull, then a quick reach. By pair, hind to front: how
// far the foot goes along its step, and which way it swings out on the way back; x is outwards.
// Around these places, further apart than where the legs hang when she is still.
const STEP = [[0.1, 0.034], [0.12, 0.034], [0.15, 0.036], [-0.2, 0.054]]
const ROUND = [[0.028, 0], [-0.016, 0.002], [-0.016, 0.008], [0.022, 0.01]]
const APART = [[0.066, 0.14, -0.03], [0.102, 0.018, -0.03], [0.096, -0.047, -0.03], [0.058, -0.137, -0.02]]
// Flung out as far as they go, when she drops on something with all eight at once.
const FLUNG = [[0.12, 0.105, 0.03], [0.17, 0.03, -0.025], [0.165, -0.07, -0.045], [0.1, -0.155, -0.02]]

export function createHang() {
  const feet = LEGS.map(leg => leg.hang.slice()), knee = Array(8).fill(0), curl = Array(8).fill(0)
  let air = 0, hand = 0, draw = 0, busy = 0, hold = 0, reel = 0, fresh = true

  /**
   * `stand` goes from the hanging pose to the one on a web; `slide` is the thread let out, m/s
   * (less than nothing when she goes up); `restless` 0–1 is how busy she is, `drawing` 0–1
   * whether she is pulling silk, `flung` 0–1 whether she throws her legs wide; `startled` seconds since a fright, or 0;
   * `act` is what her legs are at of their own accord (whims.js), if anything.
   */
  function step(dt, clock, { stand, slide, restless, drawing, flung, startled, act }) {
    const soft = rate => (fresh ? 1 : 1 - exp(-dt * rate))
    busy += (restless - busy) * soft(9)
    reel += (drawing - reel) * soft(8)
    // Her hind feet go hand over hand along the thread, and let it run when it runs fast.
    const fast = Math.abs(slide) / STROKE, rate = max(clamp(fast, 0, 3.4), 3.4 * busy)
    hold += (clamp(max(fast * 0.7, busy)) * (1 - reel) - hold) * soft(rate > 0.1 ? 10 : 3)
    hand += dt * rate * (slide < -0.02 ? -1 : 1)
    draw += dt * 3.8 * reel
    air += dt * (1.2 + 1.9 * busy)

    const breath = sin(clock * 2.1), beat = 2 * PI * air, pull = 2 * PI * draw
    const fright = startled > 0 ? ramp(startled, 0, 0.09) * (1 - ramp(startled, 0.36, 0.66)) : 0
    const shiver = startled > 0.4 ? sin((startled - 0.4) * 2 * PI * 7.5) * exp(-(startled - 0.4) * 3.4) : 0

    LEGS.forEach((leg, i) => {
      const { j, s, hip } = leg, turn = turnOf(leg), apart = j ? 0.85 * busy : 0, out = [0, 1, 2].map(k => lerp(lerp(leg.hang[k], leg.stand[k], stand), (k ? 1 : s) * APART[j][k], apart))
      let up = 0, fold = 0
      const move = (x, y, z = 0) => { out[0] += s * x; out[1] += y; out[2] += z }

      // ── Still: she hardly stirs, but her front legs keep feeling about, one at a time.
      const calm = 1 - busy, feel = ramp(sin(clock * 0.62 + i * 2.6), 0.62, 1) * calm * (j === 3 ? 1 : j === 2 ? 0.55 : 0.25)
      move(0.004 * sin(clock * 0.83 + i * 1.9) * calm + 0.014 * feel * cos(clock * 2.7 + i), 0.004 * sin(clock * 0.61 + i * 2.7) * calm - 0.02 * feel + 0.007 * feel * sin(clock * 5.2), 0.014 * feel)
      up += 0.3 * feel

      // ── Restless: every leg steps on the air, in the order she walks in, each with its own zeal.
      const zeal = busy * (0.86 + 0.24 * sin(clock * 0.9 + i * 1.7)) * (j ? 1 : 1 - max(hold, reel) * 0.95)
      if (zeal > 0.002) {
        const u = wrap(air - turn), back = u < 0.58 ? 0 : (u - 0.58) / 0.42, lift = sin(PI * back)
        const along = (u < 0.58 ? 2 * smooth(u / 0.58) - 1 : 1 - 2 * smooth(back)) * STEP[j][1] * zeal
        move(along * STEP[j][0] + ROUND[j][0] * lift * zeal, along + ROUND[j][1] * lift * zeal, 0.02 * lift * zeal)
        up += (0.6 + 0.4 * lift) * zeal; fold += 0.85 * lift * zeal
      }

      // ── Something she has thought of herself; not with the legs that hold the thread.
      if (act && (j || act.kind !== 'gather')) { const [u, f] = gesture(leg, out, act); up += u; fold += f }

      // ── Dropping on something: all legs wide, trembling a little with the speed.
      if (flung > 0.002) {
        const [x, y, z] = FLUNG[j], shake = 0.004 * sin(clock * 31 + i * 1.7)
        out[0] = lerp(out[0], s * (x + 0.012 * sin(clock * 5 + i * 2.1)), flung); out[1] = lerp(out[1], y + 0.012 * sin(clock * 4.3 + i * 1.3) + shake, flung); out[2] = lerp(out[2], z + shake, flung)
        up = lerp(up, 0.55, flung); fold *= 1 - flung
      }

      if (!j) {
        // ── On the thread: one hind foot holds while the other lets go and reaches for the next length.
        if (hold > 0.002) {
          const u = wrap(hand + (s > 0 ? 0 : 0.5)), low = SPINNERET + 0.026, free = u < 0.62 ? 0 : (u - 0.62) / 0.38, off = sin(PI * free)
          const y = u < 0.62 ? lerp(low, low + STROKE, u / 0.62) : lerp(low + STROKE, low, smooth(free))
          const w = hold * (1 - stand) * (1 - flung)
          out[0] = lerp(out[0], s * (0.0015 + 0.044 * off), w); out[1] = lerp(out[1], y, w); out[2] = lerp(out[2], 0.016 * off, w)
          up += 0.35 * off * w; fold += 0.6 * off * w
        }
        // ── Drawing silk: the feet take turns to hook it at the spinnerets, pull it out and let it fly.
        if (reel > 0.002) {
          const u = wrap(draw + (s > 0 ? 0 : 0.5)), away = u < 0.55 ? smooth(u / 0.55) : 1 - smooth((u - 0.55) / 0.45), round = u < 0.55 ? 0 : sin(PI * (u - 0.55) / 0.45)
          const to = [s * (0.004 + 0.046 * away + 0.02 * round), SPINNERET + 0.008 + 0.066 * away, -0.006 - 0.026 * away + 0.026 * round]
          for (const k of [0, 1, 2]) out[k] = lerp(out[k], to[k], reel)
          up += 0.4 * round * reel; fold += 0.5 * (1 - away) * reel
        }
      }

      // ── Startled: all eight legs snap in, then spring out again and shiver.
      if (startled > 0) {
        const near = [hip[0] + (s * APART[j][0] - hip[0]) * 0.5, hip[1] + (APART[j][1] - hip[1]) * 0.46, -0.03]
        for (const k of [0, 1, 2]) out[k] = lerp(out[k], near[k], fright) + (out[k] - hip[k]) * 0.11 * shiver
        fold += 0.9 * fright; up += 0.8 * fright
      }

      const w = soft(fright > 0.02 ? 60 : 38)
      for (const k of [0, 1, 2]) feet[i][k] += (out[k] - feet[i][k]) * w
      knee[i] += (up - knee[i]) * w; curl[i] += (fold - curl[i]) * w
    })
    fresh = false

    // Her body answers: it rocks a little with the legs, and the heavy abdomen comes after.
    const root = qmul(qaxis(0, 0, 1, 0.022 * busy * sin(beat) + 0.02 * reel * sin(pull)), qaxis(1, 0, 0, 0.052 * stand + 0.014 * busy * sin(2 * beat + 0.6) + 0.05 * shiver))
    const abdomen = qmul(qaxis(1, 0, 0, -0.062 * stand + 0.016 * breath + 0.035 * busy * sin(2 * beat - 0.7) + 0.05 * reel * sin(2 * pull) + 0.16 * fright),
      qaxis(0, 0, 1, 0.04 * busy * sin(beat - 1) + 0.045 * reel * sin(pull - 0.9)))
    const palps = [0, 1].map(i => (0.05 + 0.22 * busy) * sin(clock * (3 + 6 * busy) + i * 2.4))
    return { feet, knee, curl, stand, root, shift: [0, 0, 0], abdomen, palps }
  }
  return { step, reset() { fresh = true } }
}
