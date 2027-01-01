// The time card: one line per tide, punched when it comes in and when it has gone out. The same card slides in while you
// play and is your result at the end.
import type { Row } from './model.ts'
import { el } from './dom.ts'
import { clock } from './words.ts'

export function createCard(lines: number) {
  const body = el('div', 'rows'),
    who = el('b'),
    stamp = el('div', 'stamp', el('span', '', 'Drowned'))
  const root = el(
    'div',
    'card',
    el('div', 'head', el('span', '', 'Time card'), who),
    el('div', 'cols', el('span', '', 'Tide'), el('span', '', 'In'), el('span', '', 'Out'), el('span', '', 'Down')),
    body,
    stamp,
  )
  const row = Array.from({ length: lines }, () => {
    const cells = [el('span'), el('i'), el('i'), el('em')] as const
    const line = el('div', 'row', ...cells)
    body.append(line)
    return { line, cells }
  })
  return {
    root,
    /** `lost`: the last tide was not held. */
    draw(rows: readonly Row[], lost = false) {
      const first = Math.max(0, rows.length - lines)
      who.textContent = 'Night shift'
      root.classList.toggle('lost', lost)
      // The stamp goes on the first free lines, or over the last ones of a full card.
      root.style.setProperty('--n', String(Math.min(rows.length, lines - 3)))
      for (let i = 0; i < lines; i++) {
        const r = rows[first + i],
          { line, cells } = row[i]
        line.classList.toggle('blank', !r)
        line.classList.toggle('last', !!r && first + i === rows.length - 1)
        cells[0].textContent = r ? String(r.tide) : ''
        cells[1].textContent = r ? clock(r.in) : ''
        cells[2].textContent = r && r.out !== null ? clock(r.out) : ''
        cells[3].textContent = r ? String(r.kills) : ''
        line.style.setProperty('--i', String(i))
      }
    },
  }
}
export type Card = ReturnType<typeof createCard>
