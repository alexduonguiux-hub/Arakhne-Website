export const SLIP = 14 // px a finger may move and still have tapped

/**
 * A finger acts as it leaves, if it has not moved away: a tap on a page that is still coasting only stops
 * it in the browser and never becomes a click, and one that slips a little may be taken for a pull at the silk.
 */
export function onTap(element, act) {
  let down = null
  element.addEventListener('touchstart', ({ touches: [touch, more] }) => { down = more ? null : [touch.clientX, touch.clientY] }, { passive: true })
  element.addEventListener('touchcancel', () => { down = null })
  element.addEventListener('touchend', event => {
    const [touch] = event.changedTouches, start = down
    down = null
    if (!start || Math.hypot(touch.clientX - start[0], touch.clientY - start[1]) >= SLIP) return
    // Something else has answered this one already, or does it itself.
    if (event.defaultPrevented || act(event, ...start) === false) return
    if (event.cancelable) event.preventDefault() // and no click after it
  }, { passive: false })
}

/**
 * The buttons that stay where they are while the page moves answer to the first touch, whatever it is doing.
 * They are looked up afresh where the finger came down: on a coasting page a phone may still think that
 * what was there a moment ago has been touched.
 */
export function answerAtOnce(selector) {
  let last = null, when = 0
  onTap(document, (event, x, y) => {
    const button = document.elementFromPoint(x, y)?.closest(selector)
    if (!button) return false
    button.click()
    last = button; when = performance.now()
  })
  // Should the browser send its own click all the same, once was enough.
  document.addEventListener('click', event => {
    if (event.isTrusted && performance.now() - when < 500 && last?.contains(event.target)) { event.preventDefault(); event.stopImmediatePropagation() }
  }, true)
}
