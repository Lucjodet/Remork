// Who took the photographs behind the carvings, one key press away.
import people from './credits.json'

export function credits(root: HTMLElement) {
  const list = root.querySelector('div')!
  const link = (href: string, text: string) => Object.assign(document.createElement('a'), { href, textContent: text, target: '_blank', rel: 'noreferrer' })
  const fill = () => {
    for (const { author, works } of people) {
      const name = document.createElement('h3'), items = document.createElement('ul')
      name.textContent = author
      for (const w of works) {
        const li = document.createElement('li')
        li.append(link(w.page, w.title), ', ', link(w.terms, w.license))
        items.append(li)
      }
      list.append(name, items)
    }
  }
  let from: HTMLElement | null = null
  const toggle = () => {
    if (!list.childElementCount) fill()
    root.hidden = !root.hidden
    if (root.hidden) return from?.focus()
    from = document.activeElement as HTMLElement | null
    root.querySelector('button')!.focus()
  }
  root.querySelector('button')!.addEventListener('click', toggle)
  return toggle
}
