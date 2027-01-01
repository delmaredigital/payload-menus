import { safeHref } from './href.js'
import { anyText, textIn } from './text.js'
import type { Menu, MenuDefinition, MenuEntry, MenuItem, PageRef } from './types.js'

/** A page as visitors see it now. */
export interface FoundPage extends PageRef { title: string; href?: string }
/** One of the site's languages, named in itself, with the address of the open page in it, if it is published there. */
export interface FoundLanguage { code: string; name: string; href?: string }
/** What a menu refers to, as far as visitors can see it: pages by `refKey`, folders by id, and the languages of the open page. */
export interface Found {
  pages: Readonly<Record<string, FoundPage>>
  folders: Readonly<Record<string, { name: string; pages: readonly FoundPage[] }>>
  languages?: readonly FoundLanguage[]
}
export const refKey = ({ collection, id }: PageRef) => `${collection}:${id}`
export const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined => (Object.hasOwn(record, key) ? record[key] : undefined)
/** The pages of a folder that a menu can show. */
export const showable = (pages: readonly FoundPage[]) => pages.filter(({ title, href }) => title && href)

/** The menu visitors see. What they can't open isn't in it, and neither is what would be empty without. */
export function assemble({ layout, collapseAt, items }: MenuDefinition, found: Found, { key, locale, fallback }: { key: string; locale?: string; fallback?: string }): Menu {
  const one = (entry: MenuEntry): MenuItem[] => {
    const { id, type } = entry
    if (type === 'languages') return languagesOf(entry, found, locale)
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

/**
 * The languages the open page is published in, under the name of the one being
 * read. Nothing where there is no choice: on a site with one language, or a page
 * in only one.
 */
function languagesOf(entry: MenuEntry, found: Found, locale: string | undefined): MenuItem[] {
  const links = (found.languages ?? []).flatMap(({ code, name, href }) => { const safe = safeHref(href); return safe && name ? [{ code, name, href: safe }] : [] })
  if (links.length < 2) return []
  const reading = found.languages?.find(({ code }) => code === locale)?.name
  const label = (textIn(entry.label, locale) || reading || '').trim()
  const description = textIn(entry.description, locale).trim()
  if (!label) return []
  return [{
    id: entry.id, label, ...(description && { description }), ...(entry.button && { button: true as const }), ...(entry.showOn && { showOn: entry.showOn }),
    items: links.map(({ code, name, href }): MenuItem => ({ id: `${entry.id}:${code}`, label: name, href, lang: code })),
  }]
}
