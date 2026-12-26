const wait = ms => new Promise(done => setTimeout(done, ms))

/**
 * Before the opening. Browsers keep a page silent until it is touched, so where they do, she waits
 * for one click and is heard from her first thread on. Resolves when she may come down; where sound
 * is allowed, or was turned off, that is at once.
 */
export async function greet(gate, sound) {
  if (!sound?.on) return
  await wait(300) // it takes the browser a moment to say
  if (sound.waiting) {
    gate.classList.add('open')
    await new Promise(go => {
      // Anywhere will do, except on the words that say otherwise.
      gate.addEventListener('click', e => { if (e.target.closest('.gate__quiet')) sound.turn(false); go() }, { once: true })
      // Scrolling is a way in too, but not one that lets the sound out.
      for (const type of ['wheel', 'touchmove']) addEventListener(type, go, { once: true, passive: true })
      addEventListener('keydown', function key(e) {
        if (!gate.classList.contains('open')) return removeEventListener('keydown', key)
        if (gate.contains(e.target) || ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return
        if (e.key === ' ') e.preventDefault() // it would scroll past the opening
        go()
      })
    })
    gate.classList.remove('open')
  }
  if (sound.on) await Promise.race([sound.loaded(), wait(2500)])
}
