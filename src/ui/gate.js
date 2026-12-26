const wait = ms => new Promise(done => setTimeout(done, ms))

/**
 * Before the opening. Browsers keep a page silent until it is touched, after a reload as well, so where
 * they do, she waits for one click and is heard from her first thread on. Whoever turned the sound off the
 * last time is asked again too. Resolves when she may come down; where sound is allowed, that is at once.
 */
export async function greet(gate, sound) {
  if (!sound) return
  await wait(300) // it takes the browser a moment to say
  if (sound.waiting || !sound.on) {
    gate.classList.add('open')
    await new Promise(go => {
      // Anywhere will do, except on the words that say otherwise.
      gate.addEventListener('click', e => { sound.turn(!e.target.closest('.gate__quiet')); go() }, { once: true })
      // Scrolling does not let the sound out, and past this point she would be silent. It points to the button instead.
      const button = gate.querySelector('.gate__in')
      const nudge = e => { e.preventDefault(); if (!button.getAnimations().length) button.animate({ scale: [1, 1.07, 1] }, { duration: 420, easing: 'ease-out' }) }
      for (const type of ['wheel', 'touchmove']) gate.addEventListener(type, nudge, { passive: false })
      addEventListener('keydown', function key(e) {
        if (!gate.classList.contains('open')) return removeEventListener('keydown', key)
        if (gate.contains(e.target) || ['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return
        if (e.key === ' ') e.preventDefault() // it would scroll past the opening
        sound.turn(true)
        go()
      })
    })
    gate.classList.remove('open')
  }
  if (sound.on) await Promise.race([sound.loaded(), wait(2500)])
}
