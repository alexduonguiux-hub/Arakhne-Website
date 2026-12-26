import { abs, clamp, cos, max, min, sin, PI } from './math.js'

// What she sounds like, close to: claws on paper and on silk, silk running out and rubbing, the
// thread when it is bitten through, air, crickets where the page is dark. All of it is cut from
// real recordings (scripts/sounds.py) except the air, which is noise under a filter, as air is.
// Every sound has something on the screen that makes it. It is on unless it has been turned off,
// but browsers keep it back until the first click, tap or key.
const FILES = ['claws.wav', 'silk-1.mp3', 'silk-2.mp3', 'silk-3.mp3', 'rustle.mp3', 'snap.mp3', 'air.mp3', 'night.mp3']
const CLAWS = 12, CLAW = 0.04 // single ticks one after another in claws.wav, seconds each
const KEY = 'arakhne-sound', LOUD = 1
const any = (a, b) => a + (b - a) * Math.random()

export function createSound(folder) {
  let on = true, ctx = null, out = null, sounds = null, beds = null, loading = null, voices = 0, tight = 0, width = 1
  try { on = localStorage.getItem(KEY) !== 'off' } catch { /* no storage, no memory */ }
  const last = {}, watchers = []
  // First come the type and she herself; the recordings are fetched after that.
  let fetched = null
  const turn = new Promise(go => { fetched = go; setTimeout(go, 6000) })
  // Now and then, after a reload above all, a context says that it runs and its clock stands still: nothing is heard.
  let clock = -1, since = 0, deaf = false
  function check() {
    const now = performance.now(), time = ctx.currentTime
    if (time !== clock) { clock = time; since = now; if (deaf) { deaf = false; changed() } }
    else if (ctx.state !== 'running' || document.hidden) since = now
    else if (!deaf && now - since > 700) { deaf = true; changed(); ctx.suspend().then(() => ctx.resume()).catch(() => {}) } // that is often enough to start it
  }
  const live = () => on && beds && ctx.state === 'running'
  const changed = () => watchers.forEach(tell => tell())
  /** At most one sound of a kind in `gap` seconds. */
  const due = (kind, gap) => { const now = ctx.currentTime; if (now - (last[kind] ?? -9) < gap) return false; last[kind] = now; return true }

  /** So that it goes round without a seam: the end is blended into the beginning. */
  function loop(sound, blend) {
    const from = sound.getChannelData(0), b = Math.floor(blend * sound.sampleRate), n = from.length - b, made = ctx.createBuffer(1, n, sound.sampleRate), to = made.getChannelData(0)
    for (let i = 0; i < n; i++) to[i] = i < b ? from[i] * sin((i / b) * PI / 2) + from[n + i] * cos((i / b) * PI / 2) : from[i]
    return made
  }
  function noise(seconds) {
    const made = ctx.createBuffer(1, seconds * ctx.sampleRate, ctx.sampleRate), to = made.getChannelData(0)
    for (let i = 0, a = 0, b = 0; i < to.length; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + 0.03 * w; b = 0.96 * b + 0.08 * w; to[i] = a + b * 0.6 + w * 0.05 }
    return made
  }
  /** Something that goes on all the time and is only turned up and down. */
  function bed(sound, type, hz, q = 0.5) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
    Object.assign(source, { buffer: sound, loop: true }); Object.assign(filter, { type }); filter.frequency.value = hz; filter.Q.value = q; gain.gain.value = 0
    source.connect(filter).connect(gain).connect(out); source.start(0, Math.random() * sound.duration)
    return { source, filter, set: (level, soft = 0.08) => gain.gain.setTargetAtTime(level, ctx.currentTime, soft) }
  }

  async function load() {
    const mine = ctx
    const got = await Promise.all(FILES.map(async f => {
      for (let go = 1; ; go++) try {
        const r = await fetch(folder + f, { priority: 'low' })
        if (!r.ok) throw Error(`Sound ${f} ${r.status}`)
        return await mine.decodeAudioData(await r.arrayBuffer())
      } catch (error) {
        if (go > 3 || mine !== ctx) throw error
        await new Promise(again => setTimeout(again, go * 700))
      }
    }))
    if (mine !== ctx) return // given up for another in the meantime
    sounds = Object.fromEntries(FILES.map((f, i) => [f.split('.')[0], got[i]]))
    beds = { air: bed(loop(noise(7), 1), 'lowpass', 500), silk: bed(loop(sounds.rustle, 0.3), 'highpass', 1800), line: bed(loop(sounds.rustle, 0.3), 'bandpass', 5200, 0.9), night: bed(loop(sounds.night, 0.8), 'lowpass', 7000) }
    changed()
  }

  function begin() {
    const Context = window.AudioContext ?? window.webkitAudioContext
    if (ctx || !Context) return
    ctx = new Context({ latencyHint: 'interactive' })
    out = ctx.createGain(); out.gain.value = on ? LOUD : 0
    const limit = ctx.createDynamicsCompressor()
    Object.assign(limit.threshold, { value: -14 }); Object.assign(limit.ratio, { value: 6 }); limit.attack.value = 0.002; limit.release.value = 0.18
    out.connect(limit).connect(ctx.destination)
    ctx.onstatechange = changed
    loading = turn.then(load).catch(error => console.warn('No sound:', error.message))
  }

  /** One sound, `x` px across the page; `high` and `low` are filters in Hz, `from` and `long` a part of the recording. */
  function play(sound, { x = width / 2, gain = 0.1, rate = 1, high = 0, low = 0, from = 0, long = sound.duration, after = 0, rise = 0.003 }) {
    if (voices > 40) return
    const source = ctx.createBufferSource(), level = ctx.createGain(), time = ctx.currentTime + after, end = time + long / rate
    source.buffer = sound; source.playbackRate.value = rate
    let node = source
    for (const [type, hz] of [['highpass', high], ['lowpass', low]]) if (hz) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; node = node.connect(f) }
    level.gain.setValueAtTime(0, time); level.gain.linearRampToValueAtTime(gain, time + rise); level.gain.setValueAtTime(gain, max(time + rise, end - 0.02)); level.gain.linearRampToValueAtTime(0, end)
    node = node.connect(level)
    if (ctx.createStereoPanner) { const pan = ctx.createStereoPanner(); pan.pan.value = clamp((x / width) * 2 - 1, -1, 1) * 0.65; node = node.connect(pan) }
    node.connect(out)
    voices++; source.onended = () => { voices-- }
    source.start(time, from, long)
  }
  const claw = (x, gain, more) => play(sounds.claws, { x, gain, from: Math.floor(Math.random() * CLAWS) * CLAW, long: CLAW, rise: 0.001, ...more })
  const silk = () => sounds[`silk-${1 + Math.floor(Math.random() * 3)}`]

  // Whatever may count as leave to make a sound, until it does.
  const signs = ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown']
  let woken = -1e9
  const wake = () => {
    if (!on) return
    // One that has gone deaf for good is given up; only a hand on the page may start another.
    if (deaf) { ctx.close().catch(() => {}); ctx = beds = sounds = null; deaf = false; clock = -1; voices = 0 }
    begin()
    if (ctx && ctx.state !== 'running' && !document.hidden) { if (woken < 0) woken = performance.now(); ctx.resume().then(changed, () => { woken = -1e9 }) }
  }
  for (const s of signs) addEventListener(s, wake, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume() })
  // The context of a page that is left for good would live on for a while and be in the way of the next.
  addEventListener('pagehide', e => { if (!e.persisted) ctx?.close().catch(() => {}) })
  if (on) begin()

  return {
    get on() { return on },
    /** Wanted, but not let out by the browser yet. */
    get waiting() { return on && (deaf || ctx?.state !== 'running') },
    get levels() { return { voices, state: ctx?.state, ready: Boolean(beds) } },
    loaded: () => loading,
    fetch: () => fetched(),
    watch(tell) { watchers.push(tell); tell() },
    toggle() {
      // The click that lets it out is not meant to turn it off.
      if (on && performance.now() - woken < 800) { woken = -1e9 + 1; return }
      this.turn(!on)
    },
    turn(want) {
      on = want
      try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* it will ask again */ }
      if (on) { begin(); ctx?.resume() }
      out?.gain.setTargetAtTime(on ? LOUD : 0, ctx.currentTime, on ? 0.06 : 0.02)
      changed()
    },
    resize(w) { width = w },

    /** Once a frame: how fast the page rushes by and she falls through the air (0–1), silk is laid or stirred (0–1), thread runs out (m/s), and how dark it is. */
    frame({ rush, spin, slide, night }) {
      if (on && ctx) check()
      if (!live()) return
      const t = ctx.currentTime, gust = 0.5 + 0.3 * sin(t * 0.43) + 0.2 * sin(t * 1.17 + 2)
      beds.air.set(0.007 + 0.011 * gust + 0.022 * rush, rush > 0.1 ? 0.07 : 0.3)
      beds.air.filter.frequency.setTargetAtTime(260 + 160 * gust + 800 * rush, t, 0.1)
      beds.silk.set(min(1.3, 1.3 * spin + 0.02 * rush), 0.05)
      beds.line.set(min(1.6, 2.2 * max(0, abs(slide) - 0.01)), 0.04)
      beds.line.source.playbackRate.setTargetAtTime(0.8 + min(0.8, abs(slide)), t, 0.05)
      beds.night.set(0.17 * night, 0.7)
    },
    /** A foot comes down: on silk hardly a tick, on paper something dry. `near` is how large she is, 1 as in the hero. */
    step(x, near, paper) {
      if (!live() || !due('step', 0.016)) return
      claw(x, any(0.15, 0.32) * near * (paper ? 1.5 : 1), paper ? { rate: any(0.75, 1.2), high: 300 } : { rate: any(1.1, 1.7), low: 7500 })
      if (Math.random() < 0.5) claw(x, any(0.05, 0.13) * near, { rate: any(1.2, 1.9), after: any(0.012, 0.035) })
    },
    /** A strand is shot across the page. */
    shot(x) {
      if (!live() || !due('shot', 0.03)) return
      play(silk(), { x, gain: any(0.26, 0.46), rate: any(1.7, 2.6), high: 1500, rise: 0.012 })
      if (Math.random() < 0.6) claw(x, any(0.07, 0.16), { rate: any(1.4, 2), after: any(0.12, 0.2) }) // it takes hold
    },
    /** A web flies open. */
    burst(x) {
      if (!live() || !due('burst', 1)) return
      play(sounds.air, { x, gain: 0.3, rate: 0.9, high: 250, low: 3800, rise: 0.35 })
      play(silk(), { x, gain: 0.3, rate: 0.9, rise: 0.08 })
    },
    /** She bites through the thread, and it whips away. */
    snap(x) {
      if (!live() || !due('snap', 0.3)) return
      play(sounds.snap, { x, gain: 0.55, rate: 1.25, rise: 0.001 })
      play(silk(), { x, gain: 0.3, rate: 1.5, after: 0.02, rise: 0.01 })
    },
    /** All eight feet at once. */
    fright(x) {
      if (!live() || !due('fright', 0.5)) return
      for (let i = 0; i < 14; i++) claw(x + any(-40, 40), any(0.08, 0.2), { rate: any(0.9, 1.7), after: i * 0.028 + any(0, 0.02) })
      play(silk(), { x, gain: 0.16, rate: 1.3 })
    },
    /** Silk in the hand: taken, pulled to `far` px, brushed past, let go. */
    take(x) { tight = 0; if (live()) play(silk(), { x, gain: 0.12, rate: any(1.5, 1.9), high: 1200 }) },
    pull(x, far) {
      if (!live()) return
      // Fibres give one by one, the more the further it is stretched.
      const more = far - tight; tight = far
      if (abs(more) > 0.5 && due('pull', 0.09 - 0.06 * clamp(far / 260))) claw(x, (0.03 + 0.09 * clamp(far / 260)) * any(0.6, 1.2), { rate: any(1.2, 2.1), high: 900 })
    },
    release(x) {
      if (!live() || tight < 8) return
      const far = clamp(tight / 260)
      play(silk(), { x, gain: 0.12 + 0.34 * far, rate: 1.35 - 0.3 * far, rise: 0.004 })
      for (let i = 0; i < 5; i++) play(sounds.rustle, { x, gain: (0.1 + 0.2 * far) * 0.62 ** i, from: any(0, 2.8), long: 0.17, rate: 1.1, after: 0.1 + i * 0.2, rise: 0.05 }) // it swings to and fro
      tight = 0
    },
    brush(x) { if (live() && due('brush', 0.07)) play(silk(), { x, gain: any(0.05, 0.1), rate: any(1.9, 2.5), high: 1800, rise: 0.01 }) },
  }
}
