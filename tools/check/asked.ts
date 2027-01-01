interface Asked {
  shots: boolean
  names: string[]
  part: number
  parts: number
}

export function asked(words: readonly string[], known: readonly string[]): Asked {
  const rest = words.filter(a => a !== '--shots'),
    shares = rest.filter(a => a.includes('/')),
    [part = 0, parts = 0] = (/^(\d+)\/(\d+)$/.exec(shares[0] ?? '1/1') ?? []).slice(1).map(Number),
    names = rest.filter(a => !a.includes('/'))
  if (shares.length > 1) throw new Error(`one part at a time, not ${shares.join(' and ')}`)
  if (part < 1 || part > parts) throw new Error('a part is written like 2/3, from 1/3 to 3/3')
  for (const name of names)
    if (!known.includes(name)) throw new Error(`no check is called ${name}. There are ${known.join(', ')}`)
  if (parts > 1 && (!names.length || names.some(name => name !== 'light')))
    throw new Error('only the check called light comes in parts, so it has to be asked for alone')
  return { shots: words.includes('--shots'), names, part, parts }
}
