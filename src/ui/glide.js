/**
 * Scrolls to `target` in one even move: slow off the mark, slow to arrive, and a long way takes hardly
 * longer than a short one. Whoever scrolls in the meantime has the page back at once.
 */
export function glide(target, arrived) {
  const land = () => { target.scrollIntoView({ behavior: 'instant' }); arrived?.() }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return land()
  const from = scrollY, way = target.getBoundingClientRect().top - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0)
  const long = Math.min(1700, 750 + 110 * Math.abs(way / innerHeight)), signs = ['wheel', 'touchstart', 'keydown']
  let begun = null, off = false
  const stop = () => { off = true; for (const s of signs) removeEventListener(s, stop) }
  for (const s of signs) addEventListener(s, stop, { passive: true })
  requestAnimationFrame(function move(now) {
    if (off) return
    begun ??= now
    const t = (now - begun) / long, e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2
    if (t >= 1) { stop(); return land() }
    scrollTo({ top: from + way * e, behavior: 'instant' })
    requestAnimationFrame(move)
  })
}
