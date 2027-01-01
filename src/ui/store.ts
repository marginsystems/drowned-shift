const NAME = 'drowned-shift:ui:'

export function load(key: string): unknown {
  try {
    const kept = localStorage.getItem(NAME + key)
    return kept ? JSON.parse(kept) : null
  } catch {
    return null
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(NAME + key, JSON.stringify(value))
  } catch {
    return
  }
}
