// ONLY FOR MEASURING, never on main: ?cheap=shadow,need,two takes some of the savings, ?cheap=none none of them, and without it all are on.
const list = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('cheap')
export const cheap = (what: string) => list === null || list.split(',').includes(what)
