import '../src/core/hatch.ts'

declare global {
  interface Window {
    __beat?: number
  }
}
