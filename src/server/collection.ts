import { APIError, ValidationError, type CollectionConfig, type CollectionSlug, type Field, type PayloadRequest } from 'payload'
import { toKey } from '../core/key.js'
import { newDefinition, readDefinition } from '../core/read.js'
import type { MenuEntry } from '../core/types.js'
import { HIDDEN_FOLDER, losesEntries, TOO_LARGE, validateDefinition } from '../core/validate.js'
import { createEndpoints } from './endpoints.js'
import type { Labels } from './labels.js'
import type { BuilderSettings, MenusContext } from './options.js'
import { folderNames, pageTreeOf } from './resolve.js'

const ADMIN = '@delmaredigital/payload-menus/admin'
const FIELDS = new Set(['title', 'key', 'definition', 'turn', 'id', 'createdAt', 'updatedAt', '_status', 'deletedAt'])

/** The first of `main`, `main-2`, `main-3` … that no menu has yet. */
async function freeKey(slug: string, wanted: string, req: PayloadRequest): Promise<string> {
  // All of them count, also those this person may not see: the database doesn't take a key twice.
  const { docs } = await req.payload.find({ collection: slug as CollectionSlug, where: { key: { like: wanted } }, select: { key: true } as never, depth: 0, limit: 0, pagination: false, trash: true, req, overrideAccess: true })
  const taken = new Set((docs as unknown as { key?: string }[]).map(({ key }) => key))
  for (let number = 1; ; number++) { const key = number === 1 ? wanted : `${wanted}-${number}`; if (!taken.has(key)) return key }
}

/** Someone who takes a menu offline must not be stopped because the newest draft is half finished. */
const isDraft = (data: unknown) => (data as { _status?: string } | undefined)?._status === 'draft'
const refuse = (slug: string, path: string, message: string, req: PayloadRequest) => new ValidationError({ collection: slug, errors: [{ message, path }] }, req.t)
const changedMeanwhile = () => new APIError('Someone else changed this menu.', 409, null, true)
/** In a transaction on MongoDB, the second of two changes to one document fails like this. */
const isConflict = (error: unknown) => (error as { code?: unknown } | undefined)?.code === 112

/**
 * Of several saves that started from the same version, one gets through. The
 * database looks and writes in one step, so that also holds with several servers.
 */
async function claimTurn(slug: string, id: number | string, turn: string, req: PayloadRequest): Promise<boolean> {
  const { db } = req.payload
  try {
    return Boolean(await db.updateOne({
      collection: slug as CollectionSlug, where: { and: [{ id: { equals: id } }, { or: [{ turn: { exists: false } }, { turn: { not_equals: turn } }] }] }, data: { turn }, req,
      ...(db.name !== 'mongoose' && { options: { atomic: true } }),
    }))
  } catch (error) { if (isConflict(error)) return false; throw error }
}

const foldersIn = (items: readonly MenuEntry[]): (string | number)[] => items.flatMap(({ folder, items }) => [...(folder === undefined ? [] : [folder]), ...foldersIn(items ?? [])])
/** Visitors see the name of a folder. So whoever publishes it has to be allowed to, unless it is live already. */
async function hiddenFolder(context: MenusContext, definition: unknown, id: number | string | undefined, req: PayloadRequest): Promise<boolean> {
  const tree = pageTreeOf(req.payload)
  const folders = [...new Set(foldersIn(readDefinition(definition).items))]
  if (!tree || !folders.length) return false
  const live = id === undefined ? undefined : await req.payload.findByID({ collection: context.slug as CollectionSlug, id, depth: 0, disableErrors: true, select: { definition: true, _status: true } as never, req, overrideAccess: true }) as { definition?: unknown; _status?: string } | null
  const shown = new Set(live?._status === 'published' ? foldersIn(readDefinition(live.definition).items).map(String) : [])
  const added = folders.filter((folder) => !shown.has(String(folder)))
  if (!added.length) return false
  const [exist, names] = [await folderNames(req.payload, tree, added), await folderNames(req.payload, tree, added, req)]
  return [...exist.keys()].some((folder) => !names.has(folder))
}

export function createCollection(context: MenusContext, { label, tab }: Labels): CollectionConfig {
  const { slug, options, manage } = context
  const settings: BuilderSettings = { collections: Object.keys(context.collections), ...(options.menus && { menus: options.menus }), ...(options.preview && { preview: options.preview }) }
  const fields: Field[] = [
    { name: 'title', label: label('Name'), type: 'text', required: true, validate: (value: unknown, { data }: { data: unknown }) => isDraft(data) || (typeof value === 'string' && value.trim() !== '') || 'Give the menu a name first.' },
    {
      name: 'key', label: label('Key'), type: 'text', required: true, unique: true, index: true,
      validate: (value: unknown, { data }: { data: unknown }) => isDraft(data) || (typeof value === 'string' && value !== '') || 'This menu needs a key.',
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
      validate: (value: unknown, { data }: { data: unknown }) => isDraft(data) || [...new Set(validateDefinition(value).slice(0, 5).map(({ text }) => text))].join(' ') || true,
    },
    // The version that the last save started from. See `claimTurn`.
    { name: 'turn', type: 'text', hidden: true, admin: { hidden: true } },
  ]
  const collection: CollectionConfig = {
    slug, labels: { singular: label('Menu'), plural: label('Menus') },
    admin: { useAsTitle: 'title', defaultColumns: ['title', 'key', '_status', 'updatedAt'], custom: { payloadMenus: settings } },
    access: { create: manage, read: manage, readVersions: manage, update: manage, delete: manage },
    // The builder saves by itself, so there are many.
    versions: { drafts: true, maxPerDoc: 50 },
    fields, endpoints: createEndpoints(context),
    hooks: {
      beforeChange: [async ({ data, originalDoc, operation, overrideAccess, req }) => {
        const id = originalDoc?.id as number | string | undefined
        // Reading it would leave entries out, and the next save would make that permanent.
        if (data.definition && losesEntries(data.definition)) throw refuse(slug, 'definition', TOO_LARGE, req)
        // The database only refuses this once the menu is published. By then, nobody remembers changing the key.
        if (operation === 'update' && typeof data.key === 'string' && data.key !== originalDoc?.key) {
          const { totalDocs } = await req.payload.count({ collection: slug as CollectionSlug, where: { and: [{ key: { equals: data.key } }, { id: { not_equals: id } }] }, trash: true, req, overrideAccess: true })
          if (totalDocs) throw refuse(slug, 'key', 'Another menu already has this key.', req)
        }
        if (data._status === 'published' && req.user && !overrideAccess && await hiddenFolder(context, data.definition ?? originalDoc?.definition, id, req)) throw refuse(slug, 'definition', HIDDEN_FOLDER, req)
        // The builder says which version it started from, so two people can't undo each other's work unseen.
        const seen = req.query?.seen
        if (operation !== 'update' || typeof seen !== 'string' || id === undefined) return data
        if (Date.parse(seen) !== Date.parse(originalDoc?.updatedAt as string)) throw changedMeanwhile()
        const turn = `${Date.parse(seen)}`
        if (!(await claimTurn(slug, id, turn, req))) throw changedMeanwhile()
        req.context.payloadMenusTurn = { id, turn }
        return { ...data, turn }
      }],
      afterError: [async ({ req }) => {
        // A save that failed must not stand in the way of the next one. With transactions, it doesn't anyway.
        const mine = req.context.payloadMenusTurn as { id: number | string; turn: string } | undefined
        if (mine) await req.payload.db.updateOne({ collection: slug as CollectionSlug, where: { and: [{ id: { equals: mine.id } }, { turn: { equals: mine.turn } }] }, data: { turn: null } }).catch(() => undefined)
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
