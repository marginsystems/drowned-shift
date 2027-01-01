import type { Bench } from './bench.ts'

export async function still({ open, same }: Bench): Promise<void> {
  for (const screen of ['menu', 'play', 'over']) {
    const page = await open(screen, { reducedMotion: 'reduce' })
    if (screen === 'play') await page.evaluate(() => window.fake.busy())
    await page.waitForTimeout(700)
    same(
      'what still moves in ' + screen,
      await page.evaluate(() =>
        document
          .getAnimations()
          .filter(a => a.playState === 'running')
          .map(
            a =>
              `${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty} ${(a.effect as KeyframeEffect).target!.className}`,
          ),
      ),
      [],
    )
    if (screen === 'play')
      same(
        'a refused press without motion',
        await page.evaluate(() => {
          const { ctx, run } = window.fake
          ctx.rules.scrip = 10
          ctx.rules.prompt = {
            id: 'c',
            kind: 'crate',
            label: 'Work the salvage crane',
            cost: 900,
            can: false,
            hold: 0,
          }
          run(0.05)
          ctx.bus.emit('buy:refused', { reason: 'scrip', at: window.fake.v(0, 0, 0) })
          run(0.05)
          const n = document.querySelector<HTMLElement>('.prompt')!
          return [
            n.style.getPropertyValue('--no') !== '0.0px',
            getComputedStyle(n).getPropertyValue('--no').trim(),
            document.querySelector('.purse')!.classList.contains('no'),
          ]
        }),
        [true, '0px', true],
      )
    await page.close()
  }
}
