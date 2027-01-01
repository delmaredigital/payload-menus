import { safeHref } from './href.js'
import { canHold, heightOf, MAX_DEPTH, MAX_ENTRIES, readDefinition } from './read.js'
import { isRecord } from './text.js'
import type { MenuDefinition, MenuEntry } from './types.js'

/** Something that has to be fixed before a menu can go live. The text is English and the key of its translation. */
export interface Problem { /** The entry it is about. */ id?: string; text: string }

export const NO_NAME = 'This entry needs a name.'
export const NO_ADDRESS = 'This link needs an address.'
export const BAD_ADDRESS = 'This address can’t be used. Start it with https://, /, #, mailto: or tel:.'
export const NO_PAGE = 'Choose a page for this entry.'
export const NO_FOLDER = 'Choose a folder for this entry.'
export const TOO_DEEP = 'This entry is too deep. A menu has up to three levels.'
export const TOO_MANY = 'A menu can have up to 300 entries.'
export const TOO_LARGE = 'A menu can have up to 300 entries, on up to three levels.'
export const HIDDEN_FOLDER = 'This menu has a folder that was deleted or that you may not open. Remove it, give it a name of its own, or ask someone who may open it to publish the menu.'
export const PLACE_FORBIDDEN = 'Another menu has this place, and you may not change that one. Choose another place in the menu settings.'
export const PLACE_BUSY = 'Another menu just got this place. Publish again to replace it.'
export const BROKEN = 'This menu can’t be read.'

const count = (items: unknown): number => (Array.isArray(items) ? items.reduce<number>((sum, one) => sum + 1 + (isRecord(one) ? count(one.items) : 0), 0) : 0)

/** Whether reading it would leave something out: what is too deep, too much, or makes no sense. */
export const losesEntries = (value: unknown): boolean => isRecord(value) && count(value.items) !== count(readDefinition(value).items)

export function validateDefinition(value: unknown): Problem[] {
  if (!isRecord(value) || !Array.isArray(value.items)) return [{ text: BROKEN }]
  const definition = readDefinition(value)
  const [given, read] = [count(value.items), count(definition.items)]
  if (given > MAX_ENTRIES) return [{ text: TOO_MANY }]
  // Reading leaves out what makes no sense. Then the menu would go live without it, and nobody would know.
  if (given !== read) return [{ text: BROKEN }]
  return problemsIn(definition)
}

export function problemsIn({ items }: MenuDefinition): Problem[] {
  const look = (entry: MenuEntry, depth: number): Problem[] => {
    const { id, type } = entry
    const found: Problem[] = []
    if ((type === 'link' || type === 'heading') && !entry.label) found.push({ id, text: NO_NAME })
    if (type === 'link') {
      const urls = typeof entry.url === 'object' ? Object.values(entry.url) : [entry.url ?? '']
      if (urls.every((url) => !url.trim())) found.push({ id, text: NO_ADDRESS })
      else if (urls.some((url) => url.trim() && !safeHref(url))) found.push({ id, text: BAD_ADDRESS })
    }
    if (type === 'page' && !entry.page) found.push({ id, text: NO_PAGE })
    if (type === 'folder' && entry.folder === undefined) found.push({ id, text: NO_FOLDER })
    if ((type === 'folder' || type === 'languages') && depth - 1 + heightOf(entry) > MAX_DEPTH) found.push({ id, text: TOO_DEEP })
    return [...found, ...(canHold(entry) ? entry.items ?? [] : []).flatMap((child) => look(child, depth + 1))]
  }
  return items.flatMap((entry) => look(entry, 1))
}
