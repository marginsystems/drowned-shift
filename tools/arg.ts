export function arg<T extends string | number | undefined = undefined>(name: string, or?: T): string | T {
  const i = process.argv.indexOf('--' + name)
  return (i < 0 ? or : process.argv[i + 1]) as string | T
}
