import type { CollectionSlug, Payload } from 'payload'
import type { Menu, PageRef } from '../core/types.js'
import type { MenusContext } from './options.js'
import { readableIds, resolveDefinition } from './resolve.js'

export async function findMenu(context: MenusContext, payload: Payload, which: { key: string } | { id: string | number }, locale?: string, page?: PageRef): Promise<Menu | null> {
  const ids = 'id' in which ? readableIds(payload, context.slug, [which.id]) : []
  if ('id' in which && !ids.length) return null
  const { docs } = await payload.find({
    collection: context.slug as CollectionSlug, where: { and: ['id' in which ? { id: { in: ids } } : { key: { equals: which.key } }, { _status: { equals: 'published' } }] },
    // Only the team may read the collection. A published menu is for everyone, and what its pages may show is checked below.
    depth: 0, limit: 1, pagination: false, overrideAccess: true, select: { key: true, definition: true } as never,
  })
  const doc = docs[0] as unknown as { key?: string; definition?: unknown } | undefined
  return doc ? resolveDefinition(context, payload, doc.definition, { key: doc.key ?? '', locale, page }) : null
}
