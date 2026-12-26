import { glide } from './glide.js'

/** The menu dialog. Once the stage is up it plays its part: dark first, then the links in silk. */
export function setupMenu(dialog, opener, stage) {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const leave = go => {
    if (dialog.classList.contains('spinning')) return stage().closeMenu(go)
    dialog.close()
    go?.()
  }
  opener.addEventListener('click', () => {
    if (stage() && !still.matches) return stage().openMenu(dialog)
    dialog.showModal()
    stage()?.menuShown()
  })
  dialog.querySelector('button').addEventListener('click', () => leave())
  dialog.addEventListener('cancel', e => { e.preventDefault(); leave() })
  dialog.addEventListener('close', () => stage()?.menuClosed())
  // The page behind keeps its place.
  for (const type of ['wheel', 'touchmove']) dialog.addEventListener(type, e => { if (!(e.touches?.length > 1)) e.preventDefault() }, { passive: false })

  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]')
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return
    const target = document.querySelector(link.hash)
    // Between the tester, the glyphs and what follows them there is nothing but glyphs; and the mark takes the page all the way back.
    if (link.closest('.jump') || link.hash === '#top') { e.preventDefault(); return glide(target, () => history.pushState(null, '', link.hash)) }
    const far = Math.abs(target.getBoundingClientRect().top) > innerHeight * 3
    if (!far && !dialog.open) return
    // A long way off, cut there: gliding would flash through every scene on the way.
    e.preventDefault()
    const go = () => {
      target.scrollIntoView({ behavior: 'instant' })
      history.pushState(null, '', link.hash)
    }
    if (dialog.open) leave(go)
    else go()
  })
}
