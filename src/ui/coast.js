const SLOW = 0.1 // px a millisecond: from here on a page hardly seems to move
const REST = 200 // ms

/**
 * A page that was flicked creeps on for a good second after it seems to have stopped, and as long as it does an
 * iPhone keeps every touch to itself: the first tap only holds the page, and no button hears of it. So there the
 * last bit of the way is taken over from the phone and brought to a soft, quick end.
 */
export function setupCoast() {
  if (!CSS.supports('-webkit-touch-callout', 'none')) return // only these phones have it, and only they do this
  let from = 0, loose = false, trail = [], raf = 0
  const down = () => { loose = false; cancelAnimationFrame(raf) }
  addEventListener('touchstart', e => { down(); if (e.touches.length === 1) from = scrollY }, { passive: true, capture: true })
  for (const type of ['touchend', 'touchcancel']) addEventListener(type, e => { trail = []; loose = !e.touches.length && Math.abs(scrollY - from) > 2 }, { passive: true, capture: true })
  addEventListener('wheel', down, { passive: true })
  addEventListener('scroll', () => {
    if (!loose) return
    const now = performance.now(), y = scrollY
    if (trail.length && now - trail.at(-1)[0] > 250) return void (loose = false) // it had come to rest long ago
    trail.push([now, y])
    while (trail.length > 2 && now - trail[1][0] >= 80) trail.shift()
    const [when, was] = trail[0], speed = (y - was) / (now - when)
    // Not at the ends, where the page springs back by itself, nor while it is magnified.
    if (now - when < 80 || !speed || Math.abs(speed) > SLOW || y < 2 || y > document.documentElement.scrollHeight - innerHeight - 2 || visualViewport?.scale > 1.01) return
    loose = false
    const way = (speed * REST) / 3, to = top => scrollTo({ top, behavior: 'instant' })
    to(y + Math.sign(speed)) // this alone makes the phone let go
    raf = requestAnimationFrame(function ease(at) {
      const t = Math.min(1, Math.max(0, at - now) / REST), next = y + way * (1 - (1 - t) ** 3)
      if ((next - scrollY) * speed > 0) to(next)
      if (t < 1) raf = requestAnimationFrame(ease)
    })
  }, { passive: true })
}
