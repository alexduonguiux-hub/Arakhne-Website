export const SLIP = 14 // px a finger may move and still have tapped

/**
 * A finger acts as it leaves, if it has not moved away: a tap on a page that is still coasting only stops
 * it in the browser and never becomes a click, and one that slips a little may be taken for a pull at the silk.
 */
export function onTap(element, act, { slip = SLIP, press, lift } = {}) {
  let down = null
  element.addEventListener('touchstart', event => {
    const { touches: [{ clientX: x, clientY: y, screenX, screenY }, more] } = event
    lift?.()
    down = more ? null : { x, y, screenX, screenY }
    if (down) press?.(event, x, y)
  }, { passive: true })
  element.addEventListener('touchcancel', () => { down = null; lift?.() })
  element.addEventListener('touchend', event => {
    const [touch] = event.changedTouches, start = down
    down = null
    lift?.()
    // On the glass: on the page a finger that keeps still has moved when the page has.
    if (!start || Math.hypot(touch.screenX - start.screenX, touch.screenY - start.screenY) >= slip) return
    // Something else has answered this one already, or does it itself.
    if (event.defaultPrevented || act(event, start.x, start.y) === false) return
    if (event.cancelable) event.preventDefault() // and no click after it
  }, { passive: false })
}

/**
 * The buttons that stay where they are while the page moves answer to the first touch, whatever it is doing.
 * They are looked up afresh where the finger came down: on a coasting page a phone may still think that
 * what was there a moment ago has been touched.
 */
export function answerAtOnce(selector) {
  let button = null, last = [0, 0], when = -1e9
  onTap(document, (event, x, y) => {
    if (!button) return false
    button.click()
    last = [x, y]; when = performance.now()
  }, {
    slip: 24, // they are small, and nothing else is meant by a finger that comes down on one and goes up again beside it
    press(event, x, y) { button = (document.elementFromPoint(x, y) ?? event.target).closest?.(selector); button?.setAttribute('data-pressed', '') },
    lift() { button?.removeAttribute('data-pressed') },
  })
  // Should the browser send its own click all the same, once was enough: by now something else may be in that place,
  // as “Close” is where “Menu” was.
  document.addEventListener('click', event => {
    if (event.isTrusted && performance.now() - when < 600 && Math.hypot(event.clientX - last[0], event.clientY - last[1]) < 40) { event.preventDefault(); event.stopImmediatePropagation() }
  }, true)
}
