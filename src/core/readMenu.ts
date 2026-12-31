import { safeHref } from './href.js'
import { COLLAPSE_AT, LAYOUTS, MAX_DEPTH } from './read.js'
import { isRecord } from './text.js'
import type { Layout, Menu, MenuItem } from './types.js'

/** A finished menu that came by way of a page or the network, or null if it isn't one. A page can have anything stored in it. */
export function readMenu(value: unknown): Menu | null {
  if (!isRecord(value) || !Array.isArray(value.items)) return null
  const read = (list: unknown, depth: number): MenuItem[] => (!Array.isArray(list) || depth > MAX_DEPTH ? [] : list.flatMap((one): MenuItem[] => {
    if (!isRecord(one) || typeof one.id !== 'string' || typeof one.label !== 'string' || !one.label) return []
    const [href, items] = [safeHref(one.href), read(one.items, depth + 1)]
    if (!href && !items.length) return []
    return [{
      id: one.id, label: one.label, ...(href && { href }), ...(typeof one.description === 'string' && one.description && { description: one.description }), ...(one.newTab === true && { newTab: true as const }), ...(one.button === true && { button: true as const }),
      ...((one.showOn === 'phone' || one.showOn === 'larger') && { showOn: one.showOn }), ...(items.length && { items }),
    }]
  }))
  const { key, layout, collapseAt, locale } = value
  return { key: typeof key === 'string' ? key : '', layout: LAYOUTS.includes(layout as Layout) ? layout as Layout : 'bar', collapseAt: typeof collapseAt === 'number' && collapseAt >= 0 ? collapseAt : COLLAPSE_AT, ...(typeof locale === 'string' && { locale }), items: read(value.items, 1) }
}
