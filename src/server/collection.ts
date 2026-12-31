import { APIError, ValidationError, type CollectionConfig, type CollectionSlug, type Field, type PayloadRequest, type Where } from 'payload'
import { refKey } from '../core/assemble.js'
import { toKey } from '../core/key.js'
import { newDefinition, readDefinition } from '../core/read.js'
import { textIn } from '../core/text.js'
import type { MenuEntry } from '../core/types.js'
import { HIDDEN_FOLDER, losesEntries, TOO_LARGE, validateDefinition } from '../core/validate.js'
import { createEndpoints } from './endpoints.js'
import type { Labels } from './labels.js'
import type { BuilderSettings, MenusContext } from './options.js'
import { folderNames, pageTreeOf } from './resolve.js'

const ADMIN = '@delmaredigital/payload-menus/admin'
const FIELDS = new Set(['title', 'key', 'definition', 'turn', 'turnAt', 'id', 'createdAt', 'updatedAt', '_status', 'deletedAt'])

/** The first of `main`, `main-2`, `main-3` … that no menu has yet. */
async function freeKey(slug: string, wanted: string, req: PayloadRequest): Promise<string> {
  // All of them count, also those this person may not see: the database doesn't take a key twice.
  const { docs } = await req.payload.find({ collection: slug as CollectionSlug, where: { key: { like: wanted } }, select: { key: true } as never, depth: 0, limit: 0, pagination: false, trash: true, req, overrideAccess: true })
  const taken = new Set((docs as unknown as { key?: string }[]).map(({ key }) => key))
  for (let number = 1; ; number++) { const key = number === 1 ? wanted : `${wanted}-${number}`; if (!taken.has(key)) return key }
}

/** Whoever could write these could keep everyone else from saving. */
const serverOnly = { create: () => false, update: () => false }
/** Someone who takes a menu offline must not be stopped because the newest draft is half finished. */
const isDraft = (data: unknown) => (data as { _status?: string } | undefined)?._status === 'draft'
const refuse = (slug: string, path: string, message: string, req: PayloadRequest) => new ValidationError({ collection: slug, errors: [{ message, path }] }, req.t)
const changedMeanwhile = () => new APIError('Someone else changed this menu.', 409, null, true)
/** In a transaction on MongoDB, the second of two changes to one document fails like this. */
const isConflict = (error: unknown) => (error as { code?: unknown } | undefined)?.code === 112

/** Nothing takes this long. Whoever has had their turn since then stopped halfway, such as in a crash. */
const TURN_MS = 60_000
/** Which version a save started from, and when it got its turn. Together they say whose turn it is. */
interface Turn { turn: number; turnAt: number }

/**
 * Of several saves that started from the same version, one gets through, and none
 * that started from an older one. The database looks and writes in one step, so
 * that also holds with several servers.
 */
async function claimTurn(slug: string, id: number | string, { turn, turnAt }: Turn, req: PayloadRequest): Promise<boolean> {
  const { db } = req.payload
  const free: Where = { or: [{ turn: { exists: false } }, { turn: { less_than: turn } }, { and: [{ turn: { equals: turn } }, { turnAt: { less_than: turnAt - TURN_MS } }] }] }
  try {
    return Boolean(await db.updateOne({ collection: slug as CollectionSlug, where: { and: [{ id: { equals: id } }, free] }, data: { turn, turnAt }, req, ...(db.name !== 'mongoose' && { options: { atomic: true } }) }))
  } catch (error) { if (isConflict(error)) return false; throw error }
}

/** An entry for a folder, and the pages it is under. It only shows while all of them are published. */
interface FolderEntry { entry: MenuEntry; under: readonly string[] }
const target = ({ page }: MenuEntry) => (page ? refKey(page) : '')
const foldersIn = (items: readonly MenuEntry[], under: readonly string[] = []): FolderEntry[] => items.flatMap((entry) => [
  ...(entry.type === 'folder' && entry.folder !== undefined ? [{ entry, under }] : []),
  ...foldersIn(entry.items ?? [], entry.type === 'page' ? [...under, target(entry)] : under),
])
/**
 * Whether this could show visitors the name of a folder that this person can't
 * read, now or later: a folder can get its name, or even its id, after the menu is
 * published. What someone else has published stays, as long as it doesn't show in
 * more cases than before: with a page to go to, without its own label, or out from
 * under a page that isn't published.
 */
async function hiddenFolder(context: MenusContext, definition: unknown, id: number | string | undefined, req: PayloadRequest): Promise<boolean> {
  const { payload } = req
  const tree = pageTreeOf(payload)
  if (!tree) return false
  const { localization } = payload.config
  const locales = localization ? localization.localeCodes : [undefined]
  /** The languages in which the entry has the folder's name. */
  const named = ({ label }: MenuEntry) => locales.filter((locale) => !textIn(label, locale))
  const entries = foldersIn(readDefinition(definition).items).filter(({ entry }) => named(entry).length)
  if (!entries.length) return false
  const readable = await folderNames(payload, tree, entries.map(({ entry }) => entry.folder!), req)
  const hidden = entries.filter(({ entry }) => !readable.has(String(entry.folder)))
  if (!hidden.length) return false
  const live = id === undefined ? undefined : await payload.findByID({ collection: context.slug as CollectionSlug, id, depth: 0, disableErrors: true, select: { definition: true, _status: true } as never, req, overrideAccess: true }) as { definition?: unknown; _status?: string } | null
  const before = live?._status === 'published' ? foldersIn(readDefinition(live.definition).items) : []
  return hidden.some(({ entry, under }) => !before.some((one) => String(one.entry.folder) === String(entry.folder) && target(one.entry) === target(entry)
    && named(entry).every((locale) => named(one.entry).includes(locale)) && one.under.every((page) => under.includes(page))))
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
    // Which version the last save started from, and when. See `claimTurn`.
    { name: 'turn', type: 'number', hidden: true, admin: { hidden: true }, access: serverOnly },
    { name: 'turnAt', type: 'number', hidden: true, admin: { hidden: true }, access: serverOnly },
  ]
  const collection: CollectionConfig = {
    slug, labels: { singular: label('Menu'), plural: label('Menus') },
    admin: { useAsTitle: 'title', defaultColumns: ['title', 'key', '_status', 'updatedAt'], custom: { payloadMenus: settings } },
    access: { create: manage, read: manage, readVersions: manage, update: manage, delete: manage },
    // The builder saves by itself, so there are many.
    versions: { drafts: true, maxPerDoc: 50 },
    fields, endpoints: createEndpoints(context),
    hooks: {
      beforeChange: [async ({ data: { turn: _, turnAt: __, ...data }, originalDoc, operation, overrideAccess, req }) => {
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
        const mine: Turn = { turn: Date.parse(seen), turnAt: Date.now() }
        if (!(await claimTurn(slug, id, mine, req))) throw changedMeanwhile()
        req.context.payloadMenusTurn = { id, ...mine }
        return { ...data, ...mine }
      }],
      afterError: [async ({ req }) => {
        // A save that failed must not stand in the way of the next one. With transactions, it doesn't anyway.
        const mine = req.context.payloadMenusTurn as (Turn & { id: number | string }) | undefined
        if (mine) await req.payload.db.updateOne({ collection: slug as CollectionSlug, where: { and: [{ id: { equals: mine.id } }, { turn: { equals: mine.turn } }, { turnAt: { equals: mine.turnAt } }] }, data: { turn: null, turnAt: null } }).catch(() => undefined)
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
