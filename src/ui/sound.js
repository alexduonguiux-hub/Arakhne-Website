/** The switch for the sound. While the browser still holds it back the word breathes, and any click lets it out. */
export function setupSound(button, sound) {
  const state = button.querySelector('span')
  button.addEventListener('click', () => sound.toggle())
  sound.watch(() => {
    button.setAttribute('aria-pressed', sound.on)
    state.textContent = sound.on ? 'on' : 'off'
    button.classList.toggle('waiting', sound.waiting)
    button.title = sound.waiting ? 'Click anywhere to hear her' : ''
  })
}
