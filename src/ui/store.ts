// What the interface keeps on this computer. A sandboxed page may refuse all of it, then it lasts as long as the page.
const NAME = 'drowned-shift:ui:'
export function load<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(NAME + key)
    return s ? (JSON.parse(s) as T) : fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(NAME + key, JSON.stringify(value))
  } catch {
    /* not allowed here */
  }
}
