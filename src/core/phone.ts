import type { Assets } from '../contract.ts'

export function isPhone(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
}

export function forPhone(path: string, files: Readonly<Record<string, number>>): string {
  const light = path.replace(/[^/]*$/, 'phone/$&')
  return path.endsWith('.glb') && light in files && isPhone() ? light : path
}

export function releaseBytes(assets: Assets, path: string): void {
  ;(assets as Assets & { release?(path: string): void }).release?.(path)
}
