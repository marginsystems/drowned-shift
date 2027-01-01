import type { Assets } from '../contract.ts'

export function isPhone(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
}

export function releaseBytes(assets: Assets, path: string): void {
  ;(assets as Assets & { release?(path: string): void }).release?.(path)
}
