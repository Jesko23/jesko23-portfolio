const tabs = [...document.querySelectorAll('[role="tab"]')]
const panels = [...document.querySelectorAll('[role="tabpanel"]')]

function activate(index, moveFocus = false) {
  const current = (index + tabs.length) % tabs.length
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', String(i === current))
    tab.tabIndex = i === current ? 0 : -1
    panels[i].hidden = i !== current
  })
  if (moveFocus) tabs[current].focus({ preventScroll: true })
}

if (tabs.length) {
  activate(0)
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(index))
    tab.addEventListener('keydown', event => {
      const moves = {
        ArrowLeft: index - 1, ArrowRight: index + 1,
        Home: 0, End: tabs.length - 1,
      }
      if (Object.hasOwn(moves, event.key)) {
        event.preventDefault()
        activate(moves[event.key], true)
      }
    })
  })
}

const filters = [...document.querySelectorAll('[data-filter]')]
const projects = [...document.querySelectorAll('[data-stage]')]
for (const button of filters) {
  button.addEventListener('click', () => {
    for (const other of filters) other.setAttribute('aria-pressed', String(other === button))
    for (const project of projects) {
      project.hidden = !!button.dataset.filter && project.dataset.stage !== button.dataset.filter
    }
  })
}

const nav = [...document.querySelectorAll('nav a[href^="#"]')]
if (nav.length && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      for (const link of nav) {
        if (link.hash === '#' + entry.target.id) link.setAttribute('aria-current', 'location')
        else link.removeAttribute('aria-current')
      }
    }
  }, { rootMargin: '-8% 0px -60% 0px' })
  document.querySelectorAll('main > section').forEach(section => observer.observe(section))
}
