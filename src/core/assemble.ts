import { safeHref } from './href.js'
import { anyText, textIn } from './text.js'
import type { Menu, MenuDefinition, MenuEntry, MenuItem, PageRef } from './types.js'

/** A page as visitors see it now. */
export interface FoundPage extends PageRef { title: string; href?: string }
/** What a menu refers to, as far as visitors can see it: pages by `refKey`, folders by id. */
export interface Found {
  pages: Readonly<Record<string, FoundPage>>
  folders: Readonly<Record<string, { name: string; pages: readonly FoundPage[] }>>
}
export const refKey = ({ collection, id }: PageRef) => `${collection}:${id}`
export const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(record, key) ? record[key] : undefined)
/** The pages of a folder that a menu can show. */
export const showable = (pages: readonly FoundPage[]) => pages.filter(({ title, href }) => title && href)

/** The menu visitors see. What they can't open isn't in it, and neither is what would be empty without. */
export function assemble({ layout, collapseAt, items }: MenuDefinition, found: Found, { key, locale, fallback }: { key: string; locale?: string; fallback?: string }): Menu {
  const one = (entry: MenuEntry): MenuItem[] => {
    const { id, type } = entry
    const page = entry.page && own(found.pages, refKey(entry.page))
    const folder = entry.folder === undefined ? undefined : own(found.folders, String(entry.folder))
    // The page's own name in this language says more than a label nobody translated.
    const name = type === 'page' ? page?.title : type === 'folder' ? folder?.name : undefined
    const label = (name ? textIn(entry.label, locale) || name : anyText(entry.label, locale, fallback)).trim()
    const href = type === 'link' ? safeHref(anyText(entry.url, locale, fallback)) : page?.href
    const children = type === 'folder'
      // The page that the name itself links to is often in the folder too.
      ? showable(folder?.pages ?? []).filter((inside) => !page || refKey(inside) !== refKey(page)).map((inside): MenuItem => ({ id: `${id}:${inside.collection}-${inside.id}`, label: inside.title, href: inside.href }))
      : (entry.items ?? []).flatMap(one)
    const description = anyText(entry.description, locale, fallback).trim()
    if (!label || ((type === 'page' || type === 'link') && !href) || (!href && !children.length)) return []
    return [{
      id, label, ...(href && { href }), ...(description && { description }), ...(entry.newTab && href && { newTab: true as const }), ...(entry.button && { button: true as const }),
      ...(entry.showOn && { showOn: entry.showOn }), ...(children.length && { items: children }),
    }]
  }
  return { key, layout, collapseAt, ...(locale && { locale }), items: items.flatMap(one) }
}
