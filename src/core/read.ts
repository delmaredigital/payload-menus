import { isRecord } from './text.js'
import type { EntryType, Layout, LocalizedText, MenuDefinition, MenuEntry, PageRef } from './types.js'

/** Three levels: the bar, a dropdown, and the groups in it. More than that, visitors can't find their way through. */
export const MAX_DEPTH = 3
export const MAX_ENTRIES = 300
export const COLLAPSE_AT = 768
export const LAYOUTS: readonly Layout[] = ['bar', 'columns', 'list']
const TYPES: readonly EntryType[] = ['page', 'folder', 'link', 'heading', 'languages']

export const newDefinition = (): MenuDefinition => ({ layout: 'bar', collapseAt: COLLAPSE_AT, items: [] })
/** What is in a folder comes from the page tree, and the languages from the site, so nothing can be put there by hand. */
export const canHold = ({ type }: Pick<MenuEntry, 'type'>) => type !== 'folder' && type !== 'languages'
/** How many levels an entry takes, with what is under it. */
export const heightOf = (entry: MenuEntry): number => 1 + (entry.type === 'folder' || entry.type === 'languages' ? 1 : Math.max(0, ...(entry.items ?? []).map(heightOf)))

const isId = (value: unknown): value is string | number => (typeof value === 'string' && value !== '' && value.length <= 200) || (typeof value === 'number' && Number.isFinite(value))
function readText(value: unknown): LocalizedText | undefined {
  if (typeof value === 'string') return value || undefined
  if (!isRecord(value)) return
  const texts = Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== '' && entry[0] !== '__proto__')
  return texts.length ? Object.fromEntries(texts) : undefined
}
const readRef = (value: unknown): PageRef | undefined => (isRecord(value) && typeof value.collection === 'string' && isId(value.id) ? { collection: value.collection, id: value.id } : undefined)

/**
 * Makes a menu out of whatever is stored. Drafts are saved without being checked,
 * and the API takes any JSON, so everything that shows or changes a menu goes
 * through here first. What makes no sense is left out.
 */
export function readDefinition(value: unknown): MenuDefinition {
  const given = isRecord(value) ? value : {}
  const ids = new Set<string>()
  const read = (list: unknown, depth: number): MenuEntry[] => (!Array.isArray(list) || depth > MAX_DEPTH ? [] : list.flatMap((one): MenuEntry[] => {
    if (!isRecord(one) || !TYPES.includes(one.type as EntryType) || typeof one.id !== 'string' || !/^[\w-]{1,100}$/.test(one.id) || ids.has(one.id) || ids.size >= MAX_ENTRIES) return []
    ids.add(one.id)
    const type = one.type as EntryType
    const items = canHold({ type }) ? read(one.items, depth + 1) : []
    const [label, description, url, page] = [readText(one.label), readText(one.description), readText(one.url), readRef(one.page)]
    return [{
      id: one.id, type,
      ...(label !== undefined && { label }), ...(description !== undefined && { description }),
      ...(page && (type === 'page' || type === 'folder') && { page }), ...(type === 'folder' && isId(one.folder) && { folder: one.folder }), ...(type === 'link' && url !== undefined && { url }),
      ...(one.newTab === true && { newTab: true }), ...(one.button === true && { button: true }), ...((one.showOn === 'phone' || one.showOn === 'larger') && { showOn: one.showOn }),
      ...(items.length && { items }),
    }]
  }))
  const { layout, collapseAt } = given
  return {
    layout: LAYOUTS.includes(layout as Layout) ? layout as Layout : 'bar',
    collapseAt: typeof collapseAt === 'number' && collapseAt >= 0 && collapseAt <= 4000 ? Math.round(collapseAt) : COLLAPSE_AT,
    items: read(given.items, 1),
  }
}
