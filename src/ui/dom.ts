type Kid = Node | string
type Write<T> = (value: T) => void

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  e.append(...kids)
  return e
}

export function svg(markup: string): SVGSVGElement {
  const t = document.createElement('template')
  t.innerHTML = markup
  return t.content.firstElementChild as SVGSVGElement
}

export function writer(node: Node): Write<string> {
  let last = node.textContent ?? ''
  return (v: string) => {
    if (v !== last) node.textContent = last = v
  }
}

export function counter(node: Node, say: (n: number) => string = String): Write<number> {
  let last = NaN
  return (n: number) => {
    if (n !== last) {
      last = n
      node.textContent = say(n)
    }
  }
}

export function toggler(node: Element, cls: string): Write<boolean> {
  let last: boolean | null = null
  return (on: boolean) => {
    if (on !== last) {
      last = on
      node.classList.toggle(cls, on)
    }
  }
}

export function styler(
  node: HTMLElement | SVGElement,
  prop: string,
  step: number,
  say: (n: number) => string,
): Write<number> {
  let last = NaN
  return (n: number) => {
    if (!(Math.abs(n - last) < step)) {
      last = n
      node.style.setProperty(prop, say(n))
    }
  }
}
