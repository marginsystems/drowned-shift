// Small drawings, all made for this game. 24 by 24, drawn with the colour of the text around them.
const icon = (inner: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`
const line = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
export const ICONS = {
  // A brass token with a square hole, so that it can hang on a wire.
  token: icon('<circle cx="12" cy="12" r="10.4" fill="currentColor"/><circle cx="12" cy="12" r="8" fill="none" stroke="#0007" stroke-width="1"/><path d="m12 8.4 3.6 3.6-3.6 3.6L8.4 12Z" fill="#071013"/>'),
  ironbelly: icon(`<g ${line}><path d="M12 7v13M5 13c.4 4.2 3 7 7 7s6.6-2.8 7-7M8.5 10h7"/><circle cx="12" cy="4.8" r="2.2"/></g>`),
  quickhands: icon(`<g ${line}><path d="M7.5 13V7a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v7c0 4-2 6.5-5 6.5-2.6 0-4-1.3-5.2-3.6L4.5 13.5a1.4 1.4 0 0 1 2.3-1.5Z"/><path d="M19.5 5.5v5M21.8 7v2"/></g>`),
  sealegs: icon(`<g ${line}><path d="M8 3.5h6V12l5 2.7c1.2.7 1.5 1.8 1.5 4.3H8Z"/><path d="M3 9h2.5M2 13h3.5M3 17h2.5"/></g>`),
  secondwind: icon(`<g ${line}><path d="M3 9.5h10.5a3 3 0 1 0-2.8-4M3 14h15a2.8 2.8 0 1 1-2.6 3.8M3 18.5h7"/></g>`),
  doublescrip: icon('<circle cx="9" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13.5 6.2a6.5 6.5 0 1 1 0 11.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="m9 10 2 2-2 2-2-2Z" fill="currentColor"/>'),
  fullcrate: icon(`<g ${line}><path d="M4 7.5h16v11H4ZM4 7.5l2-3h12l2 3M4 13h16"/></g>`),
  deadcalm: icon(`<g ${line}><path d="M3 10h18M3 14.5h18M7 19h10M9 5.5h6"/></g>`),
  boards: icon(`<g ${line}><path d="M3 6.5 21 5v4L3 10.5ZM3 14l18 1v4L3 18Z"/></g>`),
} as const
