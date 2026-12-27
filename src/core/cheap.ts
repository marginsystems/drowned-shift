// ONLY FOR MEASURING, never on main: ?cheap=shadow,need,two takes some of the savings, ?cheap=none none of them, and without it all are on.
const list = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('cheap')
export const cheap = (what: string) => list === null || list.split(',').includes(what)
/** ONLY FOR MEASURING: ?cut=noise,shine leaves these out of every shader, which looks wrong and says what they cost. */
const cuts = (typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('cut') ?? '').split(',')
export const cut = (what: string) => cuts.includes(what)
