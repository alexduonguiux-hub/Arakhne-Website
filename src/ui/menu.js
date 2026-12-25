export function setupMenu(dialog, opener) {
  opener.addEventListener('click', () => dialog.showModal())
  dialog.querySelector('button').addEventListener('click', () => dialog.close())

  document.addEventListener('click', e => {
    const link = e.target.closest('a[href^="#"]')
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return
    const target = document.querySelector(link.hash)
    const far = Math.abs(target.getBoundingClientRect().top) > innerHeight * 3
    if (!far && !dialog.open) return
    // A long way off, cut there: gliding would flash through every scene on the way.
    e.preventDefault()
    dialog.close()
    target.scrollIntoView({ behavior: 'instant' })
    history.pushState(null, '', link.hash)
  })
}
