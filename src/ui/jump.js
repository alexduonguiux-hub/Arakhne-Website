import { onTap } from './tap.js'

/**
 * The sheet of glyphs is long. While it fills the screen a button floats over its corner: on the
 * way down it leads on to the prices, on the way up back to the tester.
 */
export function setupJump(nav, section) {
  const links = [...nav.querySelectorAll('a')]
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
  for (const link of links) onTap(link, () => link.click())
  update()
}
