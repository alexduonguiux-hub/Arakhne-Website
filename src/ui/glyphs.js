import { metrics, names, groups } from '../data/glyphs.json'
import { createOutline } from './outline.js'

const lines = ['Ascender', 'Cap height', 'X-height', 'Baseline', 'Descender']
const pairs = new Set(groups.find(([group]) => group === 'Contextual pairs')[1])
const title = glyph => [...glyph].map(c => names[c] || '').join(' + ') + (pairs.has(glyph) ? ' contextual pair' : [...glyph].length > 1 ? ' ligature' : '')
const code = glyph => [...glyph].map(c => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ')

/** Puts text on the clipboard, the old way where a page in a frame may not use the new one. */
async function write(text) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const give = e => { e.clipboardData.setData('text/plain', text); e.preventDefault() }
    document.addEventListener('copy', give, { once: true })
    const done = document.execCommand('copy')
    document.removeEventListener('copy', give)
    return done
  }
}

/** The glyph sheet: the chosen glyph large on the left against its metrics, every glyph on the right. */
export function setupGlyphs(section) {
  const $ = s => section.querySelector(s), sheet = $('.glyphs__sheet'), stage = $('.glyphs__large'), large = $('.glyphs__large span')
  const [name, points, toast] = [$('.glyphs__name b'), $('.glyphs__name span'), $('.glyphs__toast')]
  const pen = document.createElement('canvas').getContext('2d')
  const outline = createOutline(stage, groups.flatMap(([, glyphs]) => glyphs))
  let chosen = null // the glyph picked; another may be on show while the pointer passes over it

  // The em box is 1; every line sits at its height above the baseline.
  for (const line of lines) {
    const rule = document.createElement('div')
    rule.className = 'glyphs__line label'
    if (line === 'Baseline') rule.dataset.base = ''
    rule.style.setProperty('--at', metrics[line] / metrics.unitsPerEm)
    rule.innerHTML = `<span>${line}</span><span>${metrics[line]}</span>`
    stage.append(rule)
  }
  for (const [group, glyphs] of groups) {
    const heading = document.createElement('h3'), list = document.createElement('div')
    heading.className = 'label'
    heading.innerHTML = `${group} <span>${glyphs.length}</span>`
    list.className = 'glyphs__grid'
    for (const glyph of glyphs) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = glyph
      button.setAttribute('aria-label', title(glyph).toLowerCase())
      list.append(button)
    }
    sheet.append(heading, list)
  }

  function choose(button) {
    if (!button) return
    chosen?.removeAttribute('aria-current')
    chosen = button
    chosen.setAttribute('aria-current', 'true')
    show(button)
  }
  function show(button) {
    if (!button || button.textContent === large.textContent) return
    large.textContent = button.textContent
    name.textContent = title(button.textContent)
    points.textContent = code(button.textContent)
    fit()
  }
  // The lines never move, and every glyph stands on them at the same size, one that leaves room
  // for the widest pair. Only the centring differs; labels a pair runs into step aside.
  function fit() {
    const [left, right] = [0, 1].map(side => Math.max(...[...stage.querySelectorAll('.glyphs__line')].map(l => l.children[side].offsetWidth)) + 14)
    const { fontSize, fontStyle, fontWeight, fontFamily } = getComputedStyle(large), em = parseFloat(fontSize), wide = stage.clientWidth
    // Centre what is inked, not the advance width: italics lean out of theirs.
    pen.font = `${fontStyle} ${fontWeight} 1000px ${fontFamily}`
    const { width, actualBoundingBoxLeft: from, actualBoundingBoxRight: to } = pen.measureText(large.textContent)
    const half = ((from + to) / 2000) * em, middle = Math.max(half, Math.min(wide - half, (left + wide - right) / 2))
    stage.style.setProperty('--middle', `${middle + ((width - to + from) / 2000) * em}px`)
    stage.classList.toggle('is-over-names', middle - half < left - 8)
    stage.classList.toggle('is-over-heights', middle + half > wide - right + 8)
    stage.classList.toggle('is-tight', em < 250) // no room for the ascender next to the cap height
    stage.classList.toggle('is-tiny', em < 96)
    outline.draw(large, { glyph: large.textContent, style: fontStyle, weight: +fontWeight, scale: em / metrics.unitsPerEm })
  }

  // The pointer only tries glyphs on: leaving the sheet brings back the one that was clicked.
  sheet.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') show(e.target.closest('.glyphs__grid button')) })
  sheet.addEventListener('pointerleave', () => show(chosen))
  sheet.addEventListener('click', e => {
    const button = e.target.closest('.glyphs__grid button')
    if (button) { choose(button); copy() }
  })
  // Arrow keys walk the grid, and choose as they go.
  sheet.addEventListener('keydown', e => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 0, ArrowUp: 0 }[e.key]
    const from = e.target.closest('.glyphs__grid button')
    if (step === undefined || !from) return
    e.preventDefault()
    const all = [...sheet.querySelectorAll('button')], columns = getComputedStyle(from.parentElement).gridTemplateColumns.split(' ').length
    const next = all[all.indexOf(from) + (step || (e.key === 'ArrowDown' ? columns : -columns))]
    next?.focus()
    choose(next)
  })
  $('.glyphs__tabs').addEventListener('click', e => {
    const tab = e.target.closest('button')
    if (!tab) return
    const kind = tab.dataset.weight ? 'weight' : 'style'
    for (const other of section.querySelectorAll(`[data-${kind}]`)) other.setAttribute('aria-pressed', String(other === tab))
    section.style.setProperty(`--${kind}`, tab.dataset[kind])
    fit()
  })
  // Clicking a glyph copies it, and says so.
  let told = 0
  async function copy() {
    const glyph = chosen.textContent, done = await write(glyph)
    toast.innerHTML = `${done ? 'Copied' : 'Not copied'} <b></b>`
    toast.lastChild.textContent = glyph
    toast.classList.add('is-on')
    clearTimeout(told)
    told = setTimeout(() => toast.classList.remove('is-on'), 1400)
  }
  $('.glyphs__name button').addEventListener('click', copy)
  new ResizeObserver(fit).observe(stage)
  document.fonts.ready.then(fit)
  choose(sheet.querySelector('button'))
}
