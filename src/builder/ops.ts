import { canHold, heightOf, MAX_DEPTH, MAX_ENTRIES } from '../core/read.js'
import type { MenuEntry } from '../core/types.js'

/* Changes to the entries of a menu. None of them touches what it is given. */

type Items = readonly MenuEntry[]
/** Where an entry is, or where it could go. Without a parent, it is at the top. */
export interface Place { parent?: string; index: number }
export interface Found extends Place { entry: MenuEntry; depth: number; siblings: Items }
export interface Row extends Place { entry: MenuEntry; depth: number }

export const newId = (): string => Math.random().toString(36).slice(2, 10).padEnd(8, '0')

export function find(items: Items, id: string | undefined, parent?: string, depth = 1): Found | undefined {
  for (const [index, entry] of items.entries()) {
    if (entry.id === id) return { entry, parent, index, depth, siblings: items }
    const below = find(entry.items ?? [], id, entry.id, depth + 1)
    if (below) return below
  }
}
const withItems = (entry: MenuEntry, items: Items): MenuEntry => { const { items: _, ...rest } = entry; return items.length ? { ...rest, items: [...items] } : rest }

/** `undefined` takes a setting away. */
export function update(items: Items, id: string, changes: Partial<MenuEntry>): MenuEntry[] {
  return items.map((entry) => {
    if (entry.id !== id) return entry.items ? { ...entry, items: update(entry.items, id, changes) } : entry
    return Object.fromEntries(Object.entries({ ...entry, ...changes }).filter(([, value]) => value !== undefined)) as unknown as MenuEntry
  })
}
export const remove = (items: Items, id: string): MenuEntry[] => items.filter((entry) => entry.id !== id).map((entry) => (entry.items ? withItems(entry, remove(entry.items, id)) : entry))
export function insert(items: Items, added: Items, { parent, index }: Place): MenuEntry[] {
  if (parent === undefined) return [...items.slice(0, index), ...added, ...items.slice(index)]
  return items.map((entry) => (entry.id === parent ? withItems(entry, insert(entry.items ?? [], added, { index })) : entry.items ? { ...entry, items: insert(entry.items, added, { parent, index }) } : entry))
}

/** Why a change can't be made: a menu that is too large or too deep would lose entries the next time it is read. */
export function tooMuch(items: Items): 'many' | 'deep' | undefined {
  if (items.reduce((sum, entry) => sum + 1 + countIn(entry), 0) > MAX_ENTRIES) return 'many'
  if (items.some((entry) => heightOf(entry) > MAX_DEPTH)) return 'deep'
}
export const countIn = (entry: MenuEntry): number => (entry.items ?? []).reduce((sum, one) => sum + 1 + countIn(one), 0)
const fits = (entry: MenuEntry, depth: number) => depth - 1 + heightOf(entry) <= MAX_DEPTH

/** `index` counts without the entry itself. Undefined when it can't go there, or is there already. */
export function moveTo(items: Items, id: string, to: Place): MenuEntry[] | undefined {
  const found = find(items, id)
  if (!found || (found.parent === to.parent && found.index === to.index)) return
  const rest = remove(items, id)
  const parent = to.parent === undefined ? undefined : find(rest, to.parent)
  if (to.parent !== undefined && (!parent || !canHold(parent.entry))) return
  if (!fits(found.entry, (parent?.depth ?? 0) + 1)) return
  return insert(rest, [found.entry], to)
}

export type Step = 'up' | 'down' | 'in' | 'out'
/** Where a press of an arrow takes an entry. At the end of a list, up and down go on outside of it. */
export function placeFor(items: Items, id: string, step: Step): Place | undefined {
  const found = find(items, id)
  if (!found) return
  const { parent, index, siblings } = found
  const above = parent === undefined ? undefined : find(items, parent)!
  if (step === 'up') return index > 0 ? { parent, index: index - 1 } : above && { parent: above.parent, index: above.index }
  if (step === 'down') return index < siblings.length - 1 ? { parent, index: index + 1 } : above && { parent: above.parent, index: above.index + 1 }
  if (step === 'out') return above && { parent: above.parent, index: above.index + 1 }
  const before = siblings[index - 1]
  return before && canHold(before) && fits(found.entry, found.depth + 1) ? { parent: before.id, index: before.items?.length ?? 0 } : undefined
}
export const step = (items: Items, id: string, way: Step): MenuEntry[] | undefined => { const to = placeFor(items, id, way); return to && moveTo(items, id, to) }

const renew = (entry: MenuEntry): MenuEntry => ({ ...entry, id: newId(), ...(entry.items && { items: entry.items.map(renew) }) })
export function duplicate(items: Items, id: string): { items: MenuEntry[]; id: string } | undefined {
  const found = find(items, id)
  if (!found) return
  const copy = renew(found.entry)
  return { items: insert(items, [copy], { parent: found.parent, index: found.index + 1 }), id: copy.id }
}

/** One row for each entry in sight, from top to bottom. */
export function rowsOf(items: Items, closed: ReadonlySet<string>, parent?: string, depth = 1): Row[] {
  return items.flatMap((entry, index) => [{ entry, parent, index, depth }, ...(closed.has(entry.id) ? [] : rowsOf(entry.items ?? [], closed, entry.id, depth + 1))])
}

/**
 * Where an entry lands when it is dropped at a row, moved sideways by some levels.
 * The rows around it say how deep it can be: not deeper than one below the row
 * above, and not less deep than the row that comes after it.
 */
export function project(rows: readonly Row[], active: string, over: string, levels: number): (Place & { depth: number }) | undefined {
  const from = rows.findIndex(({ entry }) => entry.id === active)
  const to = rows.findIndex(({ entry }) => entry.id === over)
  if (from < 0 || to < 0) return
  const moved = rows[from]!
  const rest = rows.filter((_, index) => index !== from)
  const [above, after] = [rest[to - 1], rest[to]]
  const most = Math.min(above ? above.depth + (canHold(above.entry) ? 1 : 0) : 1, MAX_DEPTH + 1 - heightOf(moved.entry))
  const least = after?.depth ?? 1
  if (most < least) return
  const depth = Math.min(most, Math.max(least, moved.depth + levels))
  // The nearest row above that is one level up holds it.
  const before = rest.slice(0, to)
  const holder = depth === 1 ? undefined : before.findLast((row) => row.depth === depth - 1)
  const start = holder ? before.lastIndexOf(holder) + 1 : 0
  return { parent: holder?.entry.id, index: before.slice(start).filter((row) => row.depth === depth && row.parent === holder?.entry.id).length, depth }
}
