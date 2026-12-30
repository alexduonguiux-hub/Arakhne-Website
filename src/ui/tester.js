const KEY = 75, BACK = 26, REST = 6000 // ms: one letter written, one taken back, and how long the whole line stands

/** The invitation writes itself while nobody has written anything, again and again, so that it is seen to be a place to write in. */
function invite(field) {
  const text = field.dataset.placeholder, still = matchMedia('(prefers-reduced-motion: reduce)')
  let written = 0, back = false, timer = 0, seen = false
  function show(n) {
    written = n
    field.dataset.written = text.slice(0, n); field.dataset.rest = text.slice(n)
    field.classList.toggle('written', n === text.length)
  }
  const next = (wait, waiting) => { field.classList.toggle('waiting', waiting); timer = setTimeout(tick, wait) }
  function tick() {
    show(written + (back ? -1 : 1))
    if (written === text.length) { back = true; return next(REST, true) }
    if (!written) { back = false; return next(700, true) }
    // A hand is quick within a word and stops for a moment before the next.
    next(back ? BACK : (text[written - 1] === ' ' ? 2.2 : 0.6 + 0.8 * Math.random()) * KEY, false)
  }
  /** From the start if it can be seen and is needed; otherwise it stands still. */
  function set() {
    clearTimeout(timer)
    const idle = document.activeElement !== field && !field.textContent
    field.classList.remove('waiting', 'written')
    field.classList.toggle('writing', idle && !still.matches)
    if (!idle || still.matches) return
    back = false
    show(0)
    if (seen) next(500, true)
  }
  new IntersectionObserver(all => {
    const { isIntersecting, intersectionRatio } = all.at(-1), now = isIntersecting && (seen || intersectionRatio > 0.4)
    if (now !== seen) { seen = now; set() }
  }, { threshold: [0, 0.45] }).observe(field)
  for (const on of ['focus', 'blur']) field.addEventListener(on, set)
  still.addEventListener('change', set)
  set()
  /** The whole line, for as long as its weight or size is being tried out. */
  return () => { if (!field.classList.contains('writing')) return; clearTimeout(timer); show(text.length); back = true; next(REST, true) }
}

export function setupTester(section) {
  const field = section.querySelector('.tester__field'), form = section.querySelector('form')
  if (field.contentEditable !== 'plaintext-only') field.contentEditable = 'true'
  const pressed = name => form.elements[name].getAttribute('aria-pressed') === 'true'

  function apply() {
    const { weight, size } = form.elements
    for (const input of [weight, size]) input.nextElementSibling.value = input.value
    field.style.fontWeight = weight.value
    field.style.fontSize = `calc(${size.value / 150} * var(--display))`
    field.style.fontStyle = pressed('italic') ? 'italic' : ''
    field.style.textTransform = pressed('caps') ? '' : 'none'
    field.style.fontFeatureSettings = pressed('alternates') ? '' : "'rclt' 0, 'liga' 0, 'calt' 0"
  }
  form.addEventListener('input', apply)
  form.addEventListener('submit', e => e.preventDefault())
  form.addEventListener('click', e => {
    const button = e.target.closest('button')
    if (!button) return
    button.setAttribute('aria-pressed', String(!pressed(button.name)))
    apply()
  })
  field.addEventListener('paste', e => {
    e.preventDefault()
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
  })
  // A lone line break left behind by the browser would hide the placeholder.
  field.addEventListener('input', () => {
    if (!field.textContent.trim()) field.textContent = ''
    // Chrome sets only the letters round the caret again, and an arrow typed as --> can reach further back. A setting
    // that nothing here depends on, turned over, has the whole line set anew.
    field.style.fontSynthesis = field.style.fontSynthesis ? '' : 'none'
  })
  section.addEventListener('click', e => { if (e.target === section) field.focus() })
  apply()
  const stand = invite(field)
  form.addEventListener('input', stand)
  form.addEventListener('click', stand)
}
