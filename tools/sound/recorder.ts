import type { Browser, Page } from 'playwright-core'
import type { BusId } from '../../src/sound/cues.ts'
import { watch } from '../browser.ts'
import type { Awake } from './browser.ts'
import { pack } from './wav.ts'

export const RATE = 48000
export const BUSES: BusId[] = ['gun', 'mark', 'dead', 'world', 'place', 'music', 'self']

declare global {
  interface Window {
    openCard: typeof openCard
    renderSteps: typeof renderSteps
  }
}

async function openCard(
  sound: Awake['sound'],
  seconds: number,
  rate: number,
  buses: readonly BusId[],
): Promise<OfflineAudioContext> {
  const card = new OfflineAudioContext(2 + buses.length, seconds * rate, rate)
  ;(window as { AudioContext: unknown }).AudioContext = function () {
    return card
  }
  sound.setVolume(1, 0.6, false)
  sound.wake()
  while (!sound.bank.done) await new Promise(r => setTimeout(r, 100))
  const all = card.createChannelMerger(2 + buses.length)
  card.destination.channelInterpretation = 'discrete'
  buses.forEach((id, i) => sound.mixer['dip'][id].connect(all, 0, 2 + i))
  all.connect(card.destination)
  return card
}

function renderSteps(card: OfflineAudioContext, seconds: number, step: () => void): Promise<string[]> {
  return new Promise((done, fail) => {
    let steps = 0
    const next = () => {
      try {
        step()
      } catch (e) {
        fail(e instanceof Error ? e : new Error(String(e)))
      }
      steps++
      if (steps / 60 < seconds - 0.01) void card.suspend(steps / 60).then(next)
      if (steps > 1) void card.resume()
    }
    next()
    card
      .startRendering()
      .then(out => Array.from({ length: out.numberOfChannels }, (_, i) => window.pack(out.getChannelData(i))))
      .then(done, fail)
  })
}

export async function openGame(browser: Browser, address: string, bad: string[]): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad)
  await page.addInitScript(() => {
    ;(window as { AudioContext: unknown }).AudioContext = undefined
  })
  for (const part of [pack, openCard, renderSteps]) await page.addInitScript(`window.${part.name} = ${part.toString()}`)
  await page.goto(address + '?check=blind')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu' && window.__shift, null, {
    timeout: 120000,
  })
  return page
}
