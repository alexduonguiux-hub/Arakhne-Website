/**
 * A finger acts as it leaves, if it has not moved away: a tap on a page that is still coasting only stops
 * it in the browser and never becomes a click, and one that slips a little may be taken for a pull at the silk.
 */
export function onTap(element, act) {
  let down = null
  element.addEventListener('touchstart', ({ touches: [touch, more] }) => { down = more ? null : [touch.clientX, touch.clientY] }, { passive: true })
  element.addEventListener('touchcancel', () => { down = null })
  element.addEventListener('touchend', event => {
    const [touch] = event.changedTouches, near = down && Math.hypot(touch.clientX - down[0], touch.clientY - down[1]) < 12
    down = null
    if (!near) return
    if (event.cancelable) event.preventDefault() // and no click after it
    act(event)
  })
}
