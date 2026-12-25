import groups from '../data/glyphs.json'

export function setupGlyphs(section) {
  const sheet = section.querySelector('.glyphs__sheet'), ghost = section.querySelector('.glyphs__ghost span')
  const word = ghost.textContent
  for (const [name, glyphs] of groups) {
    const title = document.createElement('h3'), list = document.createElement('ul')
    title.className = 'label'
    title.textContent = `${name} ${glyphs.length}`
    for (const glyph of glyphs) {
      const item = document.createElement('li'), button = document.createElement('button')
      button.type = 'button'
      button.textContent = glyph
      item.append(button)
      list.append(item)
    }
    sheet.append(title, list)
  }
  const show = glyph => {
    ghost.textContent = glyph || word
    ghost.classList.toggle('big', Boolean(glyph))
  }
  const pick = e => show(e.target.closest('button')?.textContent)
  sheet.addEventListener('pointerover', pick)
  sheet.addEventListener('focusin', pick)
  sheet.addEventListener('pointerleave', () => show())
  sheet.addEventListener('focusout', () => show())
}
