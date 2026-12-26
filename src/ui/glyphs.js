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

// Of a long group only the first rows are there until the rest is asked for, unless that would hide hardly anything.
const ROWS = 3, SPARE = 2

/**
 * The glyph sheet: the chosen glyph large on the left against its metrics, every glyph on the right.
 * `moved` is told by how much the page has been scrolled where a group has folded up above the reader.
 */
export function setupGlyphs(section, moved) {
  const $ = s => section.querySelector(s), sheet = $('.glyphs__sheet'), stage = $('.glyphs__large'), large = $('.glyphs__large span')
  const [name, points, toast] = [$('.glyphs__name b'), $('.glyphs__name span'), $('.glyphs__toast')]
  const pen = document.createElement('canvas').getContext('2d')
  const outline = createOutline(stage, groups.flatMap(([, glyphs]) => glyphs))
  const folds = [], still = matchMedia('(prefers-reduced-motion: reduce)')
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
    const heading = document.createElement('h3'), rows = document.createElement('div'), list = document.createElement('div'), more = document.createElement('button')
    heading.className = 'label'
    heading.innerHTML = `${group} <span>${glyphs.length}</span>`
    rows.className = 'glyphs__rows'
    list.className = 'glyphs__grid'
    list.id = `glyphs-${folds.length}`
    for (const glyph of glyphs) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = glyph
      button.setAttribute('aria-label', title(glyph).toLowerCase())
      list.append(button)
    }
    more.className = 'glyphs__more label'
    more.type = 'button'
    more.setAttribute('aria-controls', list.id)
    more.innerHTML = `<span></span><span class="sr"> ${group.toLowerCase()}</span>`
    rows.append(list)
    sheet.append(heading, rows, more)
    const fold = { rows, list, more, open: false }
    more.addEventListener('click', () => (fold.open ? foldUp(fold) : unfold(fold)))
    folds.push(fold)
  }

  let columns = 0
  function lay({ list, more, open }) {
    const glyphs = [...list.children], long = glyphs.length > (ROWS + SPARE) * columns
    glyphs.forEach((button, i) => { button.hidden = long && !open && i >= ROWS * columns })
    more.hidden = !long
    more.setAttribute('aria-expanded', String(open))
    more.firstChild.textContent = open ? 'Show fewer' : `Show all ${glyphs.length}`
  }
  /** Whole rows, however many go into one. */
  function trim() {
    const now = getComputedStyle(folds[0].list).gridTemplateColumns.split(' ').length
    if (now !== columns) { columns = now; folds.forEach(lay) }
  }
  function unfold(fold) {
    const { rows } = fold, from = rows.offsetHeight
    fold.open = true
    lay(fold)
    // What comes to lie below the screen need not be seen to move.
    if (!still.matches) rows.animate({ height: [`${from}px`, `${Math.min(rows.offsetHeight, from + innerHeight)}px`] }, { duration: 700, easing: 'cubic-bezier(.3, 0, .1, 1)' })
  }
  // The end of a long group may be many screens from its beginning: the button stays under the hand, and the page is moved instead.
  function foldUp(fold) {
    const { rows, list, more } = fold, root = document.documentElement, at = more.getBoundingClientRect().top, was = scrollY
    for (const animation of rows.getAnimations()) animation.cancel()
    root.style.overflowAnchor = 'none' // some browsers would do the same once more
    fold.open = false
    lay(fold)
    scrollBy({ top: more.getBoundingClientRect().top - at, behavior: 'instant' })
    moved?.(scrollY - was)
    if (!still.matches) list.animate({ opacity: [0, 1] }, { duration: 450, easing: 'ease-out' })
    requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = '' }))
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
    const half = ((from + to) / 2000) * em, middle = wide / 2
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
    const all = [...sheet.querySelectorAll('.glyphs__grid button:not([hidden])')]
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
  new ResizeObserver(trim).observe(sheet)
  trim()
  document.fonts.ready.then(fit)
  choose(sheet.querySelector('button'))
}
