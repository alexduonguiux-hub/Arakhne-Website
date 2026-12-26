import { titleStrokes } from './letters.js'
import { createScript } from './script.js'
import { clamp, cos, easeOut, max, ramp } from './math.js'
import { CYCLE } from './story.js'

// The opening: she drops in on her thread and shoots the hero title out of silk. As soon
// as a word is whole, the real text takes its place.
const DROP = 1.15

export function createIntro({ renderer, words, onEnd }) {
  let script = null, now = 0, rush = 1, on = true, aim = 0

  function finish() {
    if (!on) return
    on = false
    words.forEach(w => w.classList.add('spun'))
    onEnd()
  }

  return {
    get on() { return on },
    get now() { return now },
    get script() { return script },
    finish,
    /** Someone is in a hurry: play the rest quickly. A second click right after the one that let her in is not that. */
    hurry() { if (now > 0.5) rush = 5 },
    /** How much of a word's cobweb is there, and how far the word itself has filled in. */
    made(w) { return on && script ? { spun: clamp((now - script.making[w][0]) / (script.making[w][1] - script.making[w][0])), filled: ramp(now, script.done[w], script.done[w] + 0.5) } : null },
    /** Reads the title from the page as set, and decides when each contour is drawn; `trims` are the threads of its cobwebs. */
    layout(box, trims) {
      if (!on) return
      const strokes = titleStrokes(words, box, max(1.7, box.width / 700))
      if (!strokes.length) return finish()
      script = createScript(strokes, { begin: 1.15, span: 1.75, mess: 0.18, trims })
      renderer.setScript('title', script)
    },
    step(dt) {
      now += dt * rush
      words.forEach((w, i) => { if (now >= script.done[i]) w.classList.add('spun') })
      if (now > script.end + 0.9) finish()
    },
    /** Her part: a long swing down, then bracing against every shot. */
    act({ body, ...picture }, L) {
      const e = easeOut(now / DROP), fall = (1 - e) * (body.y - L.above), middle = script.middle(now)
      body.y -= fall
      body.phase -= fall / (CYCLE * body.size)
      aim += ((middle == null ? 0 : (middle / L.titleW - 0.5) * 0.34) - aim) * 0.07
      body.lean = (body.lean || 0) + 0.62 * (1 - e) * cos(now * 4.4) + aim
      body.weave = max(body.weave, ramp(now, 0.85, 1.15) * (1 - ramp(now, script.end - 0.3, script.end + 0.35)))
      body.spin = clamp((now - 1) / (script.end - 0.9))
      body.busy = ramp(now, 0, 0.25) * (1 - ramp(now, script.end - 0.1, script.end + 0.9))
      return { ...picture, body, yaw: picture.yaw + 1.7 * (1 - e) }
    },
  }
}
