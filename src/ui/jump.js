/**
 * The sheet of glyphs is long. While it fills the screen a button floats over its corner: on the
 * way down it leads on to the prices, on the way up back to the tester.
 */
export function setupJump(nav, section) {
  let was = scrollY, queued = 0
  function update() {
    queued = 0
    const { top, bottom } = section.getBoundingClientRect(), on = top < innerHeight * 0.5 && bottom > innerHeight * 0.75
    if (Math.abs(scrollY - was) > 4) { nav.classList.toggle('is-back', scrollY < was); was = scrollY }
    nav.classList.toggle('is-on', on)
  }
  const refresh = () => { queued ||= requestAnimationFrame(update) }
  addEventListener('scroll', refresh, { passive: true })
  addEventListener('resize', refresh)
  update()
  /** The page has been moved, but not by whoever reads it: that is no turning back. */
  return () => { was = scrollY }
}
