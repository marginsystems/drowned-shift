// Touch devices (phones and tablets) get smaller textures, compressed light maps and lazy weapon loading so Safari stays within its memory limits.
// Always decided by touch (pointer: coarse), so desktop files and pictures stay untouched.
import type { Assets } from '../contract.ts'

export function isPhone(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
}

/** Drops cached raw bytes for a one-shot binary asset once its owner has parsed it, when supported by the Assets implementation. */
export function releaseBytes(assets: Assets, path: string): void {
  ;(assets as Assets & { release?(path: string): void }).release?.(path)
}
