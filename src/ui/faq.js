/**
 * The questions unfold and fold up again, one open at a time. Without this they simply open and shut.
 * What is folding up stays open to the browser until it is shut, or its answer would be gone at once.
 */
export function setupFaq(faq) {
  const items = [...faq.querySelectorAll('details')]
  const isOpen = item => item.classList.contains('is-open')

  function fold(item) {
    item.classList.remove('is-open')
    const moving = item.querySelector('.faq__a').getAnimations().map(animation => animation.finished)
    Promise.all(moving).then(() => { if (!isOpen(item)) item.open = false }, () => {}) // it was opened again half-way
  }
  function unfold(item) {
    for (const other of items) if (other !== item && isOpen(other)) fold(other)
    item.open = true
    item.querySelector('.faq__a').getBoundingClientRect() // shut first, so that there is something to open
    item.classList.add('is-open')
  }

  for (const item of items) {
    item.removeAttribute('name') // that would shut the last one with a bang
    // Its question is there in both styles, one over the other, so that the one fades into the other and no line breaks anew.
    const question = item.querySelector('.faq__q'), text = document.createElement('span')
    question.dataset.text = text.textContent = question.textContent
    question.replaceChildren(text)
    item.querySelector('summary').addEventListener('click', event => {
      event.preventDefault()
      isOpen(item) ? fold(item) : unfold(item)
    })
  }
  // The browser opens one itself when it finds a word in it.
  faq.addEventListener('toggle', ({ target }) => { if (target.open && !isOpen(target) && !target.querySelector('.faq__a').getAnimations().length) unfold(target) }, true)
  faq.classList.add('folds')
}
