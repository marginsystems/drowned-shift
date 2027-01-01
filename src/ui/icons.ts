// Small drawings, all made for this game. 24 by 24, drawn with the colour of the text around them.
const icon = (inner: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`
const line = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'
export const ICONS = {
  // A brass token with a square hole, so that it can hang on a wire.
  token: icon(
    '<circle cx="12" cy="12" r="10.4" fill="currentColor"/><circle cx="12" cy="12" r="8" fill="none" stroke="#0007" stroke-width="1"/><path d="m12 8.4 3.6 3.6-3.6 3.6L8.4 12Z" fill="#071013"/>',
  ),
  ironbelly: icon(
    `<g ${line}><path d="M12 7v13M5 13c.4 4.2 3 7 7 7s6.6-2.8 7-7M8.5 10h7"/><circle cx="12" cy="4.8" r="2.2"/></g>`,
  ),
  quickhands: icon(
    `<g ${line}><path d="M7.5 13V7a1.5 1.5 0 0 1 3 0V5a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v7c0 4-2 6.5-5 6.5-2.6 0-4-1.3-5.2-3.6L4.5 13.5a1.4 1.4 0 0 1 2.3-1.5Z"/><path d="M19.5 5.5v5M21.8 7v2"/></g>`,
  ),
  sealegs: icon(
    `<g ${line}><path d="M8 3.5h6V12l5 2.7c1.2.7 1.5 1.8 1.5 4.3H8Z"/><path d="M3 9h2.5M2 13h3.5M3 17h2.5"/></g>`,
  ),
  secondwind: icon(`<g ${line}><path d="M3 9.5h10.5a3 3 0 1 0-2.8-4M3 14h15a2.8 2.8 0 1 1-2.6 3.8M3 18.5h7"/></g>`),
  doublescrip: icon(
    '<circle cx="9" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13.5 6.2a6.5 6.5 0 1 1 0 11.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="m9 10 2 2-2 2-2-2Z" fill="currentColor"/>',
  ),
  fullcrate: icon(`<g ${line}><path d="M4 7.5h16v11H4ZM4 7.5l2-3h12l2 3M4 13h16"/></g>`),
  deadcalm: icon(`<g ${line}><path d="M3 10h18M3 14.5h18M7 19h10M9 5.5h6"/></g>`),
  boards: icon(`<g ${line}><path d="M3 6.5 21 5v4L3 10.5ZM3 14l18 1v4L3 18Z"/></g>`),
  fire: icon(
    `<path d="M8.5 15.5V11c0-3.5 1.5-6.5 3.5-8.5 2 2 3.5 5 3.5 8.5v4.5Z" fill="currentColor"/><path d="M8.5 17.5h7M7.5 20.8h9" ${line}/>`,
  ),
  aim: icon(`<g ${line}><circle cx="12" cy="12" r="7"/><path d="M12 2v5.5M12 16.5V22M2 12h5.5M16.5 12H22"/></g>`),
  reload: icon(
    `<g ${line}><path d="M8 3.5h6l1 5v9H7v-9Z"/><path d="M7 9h8M7 13h8M19 20v-9M16.8 13.2 19 11l2.2 2.2"/></g>`,
  ),
  swap: icon(`<g ${line}><path d="M4 8.5h15M15.5 5 19 8.5 15.5 12M20 15.5H5M8.5 12 5 15.5 8.5 19"/></g>`),
  knife: icon(
    `<path d="M20.5 3.5C14 5 10 8.5 7.8 13.4l3 2.8C15.5 13.5 19 9.5 20.5 3.5Z" fill="currentColor"/><g ${line}><path d="m6.6 12.6 5.2 4.8M8 15.8 4 20.3" stroke-width="2.6"/></g>`,
  ),
  hand: icon(
    `<g ${line}><path d="M7.5 13V6.5a1.5 1.5 0 0 1 3 0V4.8a1.5 1.5 0 0 1 3 0v1.7a1.5 1.5 0 0 1 3 0V9a1.4 1.4 0 0 1 2.8 0v5.5c0 3.7-2.4 6-5.6 6-2.9 0-4.5-1.3-5.9-3.7l-2.6-4.4a1.4 1.4 0 0 1 2.3-1.6Z"/></g>`,
  ),
  pause: icon(`<path d="M9 6v12M15 6v12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`),
  sound: icon(
    `<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4Z" fill="currentColor"/><path class="wave" d="M15.5 9.2a4 4 0 0 1 0 5.6M18 6.8a7.5 7.5 0 0 1 0 10.4" ${line}/><path class="cross-out" d="m16 9.5 5 5m0-5-5 5" ${line}/>`,
  ),
  phone: icon(
    `<g ${line}><rect x="2.5" y="8" width="19" height="10" rx="2"/><path d="M8 4.5a9 9 0 0 1 8 0M16 4.5l.4-2.3M16 4.5l-2.3.4"/></g>`,
  ),
} as const
