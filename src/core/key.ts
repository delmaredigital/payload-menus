/** `Main menu` becomes `main-menu`: the name the site's code uses. */
export const toKey = (text: string): string =>
  text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '')

/** The first of `main`, `main-2`, `main-3` … that isn't taken. */
export function freeKey(text: string, taken: ReadonlySet<string>): string {
  const wanted = toKey(text) || 'menu'
  for (let number = 1; ; number++) { const key = number === 1 ? wanted : `${wanted}-${number}`; if (!taken.has(key)) return key }
}
