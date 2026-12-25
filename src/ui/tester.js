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
  field.addEventListener('input', () => { if (!field.textContent.trim()) field.textContent = '' })
  section.addEventListener('click', e => { if (e.target === section) field.focus() })
  apply()
}
