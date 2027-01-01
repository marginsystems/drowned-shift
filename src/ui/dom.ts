// The few helpers the interface needs. Every writer remembers what it wrote and leaves the DOM alone while that is the same.
type Kid = Node | string
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  e.append(...kids)
  return e
}
/** From markup written in this repository, never from anything else. */
export function svg(markup: string): SVGSVGElement {
  const t = document.createElement('template')
  t.innerHTML = markup
  return t.content.firstElementChild as SVGSVGElement
}
export function writer(node: Node) {
  let last = node.textContent ?? ''
  return (v: string) => {
    if (v !== last) node.textContent = last = v
  }
}
export function counter(node: Node, say: (n: number) => string = String) {
  let last = NaN
  return (n: number) => {
    if (n !== last) {
      last = n
      node.textContent = say(n)
    }
  }
}
export function toggler(node: Element, cls: string) {
  let last: boolean | null = null
  return (on: boolean) => {
    if (on !== last) {
      last = on
      node.classList.toggle(cls, on)
    }
  }
}
/** A style property driven by a number. Smaller changes than `step` are not worth a write. */
export function styler(node: HTMLElement | SVGElement, prop: string, step: number, say: (n: number) => string) {
  let last = NaN
  return (n: number) => {
    if (!(Math.abs(n - last) < step)) {
      last = n
      node.style.setProperty(prop, say(n))
    }
  }
}
