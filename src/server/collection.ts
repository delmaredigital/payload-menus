import { APIError, ValidationError, type CollectionConfig, type CollectionSlug, type Field, type PayloadRequest } from 'payload'
import { toKey } from '../core/key.js'
import { newDefinition } from '../core/read.js'
import { validateDefinition } from '../core/validate.js'
import { createEndpoints } from './endpoints.js'
import type { Labels } from './labels.js'
import type { BuilderSettings, MenusContext } from './options.js'

const ADMIN = '@delmaredigital/payload-menus/admin'
const FIELDS = new Set(['title', 'key', 'definition', 'id', 'createdAt', 'updatedAt', '_status', 'deletedAt'])

/** The first of `main`, `main-2`, `main-3` … that no menu has yet. */
async function freeKey(slug: string, wanted: string, req: PayloadRequest): Promise<string> {
  // All of them count, also those this person may not see: the database doesn't take a key twice.
  const { docs } = await req.payload.find({ collection: slug as CollectionSlug, where: { key: { like: wanted } }, select: { key: true } as never, depth: 0, limit: 0, pagination: false, trash: true, req, overrideAccess: true })
  const taken = new Set((docs as unknown as { key?: string }[]).map(({ key }) => key))
  for (let number = 1; ; number++) { const key = number === 1 ? wanted : `${wanted}-${number}`; if (!taken.has(key)) return key }
}

export function createCollection(context: MenusContext, { label, tab }: Labels): CollectionConfig {
  const { slug, options, manage } = context
  const settings: BuilderSettings = { collections: Object.keys(context.collections), ...(options.menus && { menus: options.menus }), ...(options.preview && { preview: options.preview }) }
  const fields: Field[] = [
    { name: 'title', label: label('Name'), type: 'text', required: true },
    {
      name: 'key', label: label('Key'), type: 'text', required: true, unique: true, index: true,
      admin: { description: label('The name your site’s code uses for this menu.') },
      hooks: {
        beforeValidate: [async ({ value, data, operation, req }) => {
          const key = toKey(typeof value === 'string' ? value : '')
          if (operation === 'create') return freeKey(slug, key || toKey(String(data?.title ?? '')) || 'menu', req)
          return typeof value === 'string' ? key || undefined : value
        }],
        // A copy gets a key of its own.
        beforeDuplicate: [() => undefined],
      },
    },
    {
      name: 'definition', label: label('Entries'), type: 'json', required: true, defaultValue: newDefinition,
      // Payload skips this for drafts, so half a menu can be saved but not published.
      validate: (value: unknown) => [...new Set(validateDefinition(value).slice(0, 5).map(({ text }) => text))].join(' ') || true,
    },
  ]
  const collection: CollectionConfig = {
    slug, labels: { singular: label('Menu'), plural: label('Menus') },
    admin: { useAsTitle: 'title', defaultColumns: ['title', 'key', '_status', 'updatedAt'], custom: { payloadMenus: settings } },
    access: { create: manage, read: manage, readVersions: manage, update: manage, delete: manage },
    // The builder saves by itself, so there are many.
    versions: { drafts: true, maxPerDoc: 50 },
    fields, endpoints: createEndpoints(context),
    hooks: {
      beforeChange: [async ({ data, originalDoc, operation, req }) => {
        // The builder says which version it started from, so two people can't undo each other's work unseen.
        const seen = req.query?.seen
        if (operation === 'update' && typeof seen === 'string' && originalDoc?.updatedAt && Date.parse(seen) !== Date.parse(originalDoc.updatedAt as string)) throw new APIError('Someone else changed this menu.', 409, null, true)
        // The database only refuses this once the menu is published. By then, nobody remembers changing the key.
        if (operation === 'update' && typeof data.key === 'string' && data.key !== originalDoc?.key) {
          const { totalDocs } = await req.payload.count({ collection: slug as CollectionSlug, where: { and: [{ key: { equals: data.key } }, { id: { not_equals: originalDoc?.id } }] }, trash: true, req, overrideAccess: true })
          if (totalDocs) throw new ValidationError({ collection: slug, errors: [{ message: 'Another menu already has this key.', path: 'key' }] }, req.t)
        }
        return data
      }],
    },
  }
  const own = options.overrides?.(collection) ?? collection
  const added = own.fields.some((field) => !('name' in field) || !FIELDS.has(field.name))
  return {
    ...own,
    admin: { ...own.admin, components: { ...own.admin?.components, views: { ...own.admin?.components?.views, edit: {
      default: { Component: `${ADMIN}#MenuBuilder` },
      // Payload's own fields, for those a site adds.
      ...(added && { details: { Component: `${ADMIN}#MenuDetails`, path: '/details' as const, tab: { label: tab('Details'), href: '/details' as const, order: 50 } } }),
      ...own.admin?.components?.views?.edit,
    } } } as NonNullable<CollectionConfig['admin']>['components'] },
  }
}
