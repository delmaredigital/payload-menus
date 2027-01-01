import { Forbidden, type CollectionSlug, type Payload, type PayloadRequest, type Where } from 'payload'
import { assemble, refKey, type Found, type FoundLanguage, type FoundPage } from '../core/assemble.js'
import { safeHref } from '../core/href.js'
import { readDefinition } from '../core/read.js'
import { isRecord } from '../core/text.js'
import type { Menu, MenuEntry, PageRef } from '../core/types.js'
import type { HrefArgs, MenusContext } from './options.js'

type Id = string | number
type Doc = Record<string, unknown> & { id: Id }

/** Who is asking. A visitor sees what is published, whoever sends the request. */
export type Reader = 'visitor' | PayloadRequest

interface PageTree { collections: string[]; folderSlug: string }
/** The page tree of @delmaredigital/payload-page-tree, if the site has one. */
export function pageTreeOf(payload: Payload): PageTree | undefined {
  const { pageTree } = (payload.config.custom ?? {}) as { pageTree?: Partial<PageTree> }
  return pageTree?.collections && payload.collections[pageTree.folderSlug as CollectionSlug] ? { collections: pageTree.collections, folderSlug: pageTree.folderSlug! } : undefined
}

/** Stored ids can be anything. Postgres fails on a word where it expects a number, and one bad entry would take the whole menu with it. */
export function readableIds(payload: Payload, collection: string, ids: readonly Id[]): Id[] {
  const type = payload.collections[collection as CollectionSlug]?.customIDType ?? payload.db.defaultIDType
  const objects = payload.db.name === 'mongoose' && !payload.collections[collection as CollectionSlug]?.customIDType
  return [...new Set(ids.flatMap((id): Id[] => {
    if (type === 'number') { const number = typeof id === 'number' ? id : /^\d+$/.test(id) ? Number(id) : NaN; return Number.isSafeInteger(number) && number <= 2_147_483_647 ? [number] : [] }
    const text = String(id)
    return objects ? (/^[a-f0-9]{24}$/i.test(text) ? [text] : []) : payload.db.name === 'postgres' && (payload.db as { idType?: string }).idType === 'uuid' && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text) ? [] : [text]
  }))]
}

/** `/` for the home page, and `/` with the slug for all others. In a page tree, the slug has the folders too. */
export function defaultHref({ doc }: HrefArgs): string | undefined {
  if (doc.isHomepage === true || doc.slug === 'home') return '/'
  return typeof doc.slug === 'string' && doc.slug ? `/${doc.slug.replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/')}` : undefined
}

const titleField = (context: MenusContext, payload: Payload, collection: string) => {
  const field = context.collections[collection]?.title ?? payload.collections[collection as CollectionSlug]?.config.admin.useAsTitle
  return field && field !== 'id' ? field : 'title'
}

/** Documents of one collection, as menus show them. */
export async function findPages(context: MenusContext, payload: Payload, collection: string, where: Where, { locale, reader, more = [], limit = 0, sort }: { locale?: string; reader: Reader; more?: readonly string[]; limit?: number; sort?: string }): Promise<{ page: FoundPage; doc: Doc }[]> {
  const config = payload.collections[collection as CollectionSlug]?.config
  const linked = context.collections[collection]
  if (!config || !linked) return []
  const title = titleField(context, payload, collection)
  const has = new Set(config.flattenedFields.map(({ name }) => name))
  const fields = [title, 'slug', 'isHomepage', ...(linked.fields ?? []), ...more].filter((name) => has.has(name.split('.')[0]!))
  const visitor = reader === 'visitor'
  const drafts = Boolean(config.versions?.drafts)
  try {
    const { docs } = await payload.find({
      collection: collection as CollectionSlug, where: visitor && drafts ? { and: [where, { _status: { equals: 'published' } }] } : where,
      select: Object.fromEntries(fields.map((name) => [name, true])) as never, depth: 0, limit, pagination: false, ...(sort && { sort }), ...(locale && { locale: locale as never }),
      // As a visitor, also for someone who is signed in: what a menu shows to one, it may show to all.
      ...(visitor ? { overrideAccess: false, user: null } : { overrideAccess: false, user: reader.user, req: reader, draft: drafts }),
    })
    return (docs as unknown as Doc[]).map((doc) => {
      const name = doc[title]
      return { doc, page: { collection, id: doc.id, title: typeof name === 'string' ? name : '', href: safeHref((linked.href ?? defaultHref)({ doc, collection, locale })) } }
    })
  } catch (error) {
    // They may not read this collection at all.
    if (error instanceof Forbidden) return []
    throw error
  }
}

/**
 * The names of folders. Visitors can't read folders, so without a request this
 * looks past the access rules: only for a menu that someone has published, whose
 * folders were checked then. See `hiddenFolder`.
 */
export async function folderNames(payload: Payload, { folderSlug }: PageTree, ids: readonly Id[], req?: PayloadRequest): Promise<Map<string, string>> {
  const readable = readableIds(payload, folderSlug, ids)
  if (!readable.length) return new Map()
  const { docs } = await payload.find({
    collection: folderSlug as CollectionSlug, where: { id: { in: readable } }, depth: 0, limit: 0, pagination: false,
    ...(req ? { overrideAccess: false, user: req.user, req } : { overrideAccess: true }),
  }).catch((error: unknown) => { if (error instanceof Forbidden) return { docs: [] }; throw error })
  // Someone can be allowed to see a folder but not its name. Payload then leaves the field out.
  return new Map((docs as unknown as Doc[]).filter(({ name }) => !req || name !== undefined).map(({ id, name }) => [String(id), typeof name === 'string' ? name : '']))
}

const walk = (items: readonly MenuEntry[], visit: (entry: MenuEntry) => void) => { for (const entry of items) { visit(entry); walk(entry.items ?? [], visit) } }

/** What a language is called in itself: Payload's label in that language, or the name the browser and Node know for it. */
function nameIn(code: string, label: unknown): string {
  const given = isRecord(label) ? label[code] ?? label[code.split(/[-_]/)[0]!] : label
  if (typeof given === 'string' && given.trim() && given !== code) return given.trim()
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code)
    if (name && name !== code) return name.charAt(0).toLocaleUpperCase(code) + name.slice(1)
  } catch {
    // Not a code Intl knows.
  }
  return code.toUpperCase()
}

/** The site's languages, each named in itself. Empty on a site with one. */
export function siteLanguages({ config: { localization } }: Payload): { code: string; name: string }[] {
  if (!localization || localization.locales.length < 2) return []
  return localization.locales.map((locale) => (typeof locale === 'string' ? { code: locale, name: nameIn(locale, undefined) } : { code: locale.code, name: nameIn(locale.code, locale.label) }))
}

/** The open page in each of the site's languages, where visitors can read it there. */
export async function languagesOf(context: MenusContext, payload: Payload, page: PageRef | undefined, reader: Reader): Promise<FoundLanguage[]> {
  const all = siteLanguages(payload)
  const [id] = page && context.collections[page.collection] ? readableIds(payload, page.collection, [page.id]) : []
  if (!all.length || id === undefined) return []
  // With a status for each language (Payload 4, or `localizeStatus` in Payload 3), a page can be published in one and a draft in another.
  return Promise.all(all.map(async ({ code, name }) => {
    const [found] = await findPages(context, payload, page!.collection, { id: { equals: id } }, { locale: code, reader, limit: 1 })
    return { code, name, ...(found?.page.href && { href: found.page.href }) }
  }))
}

/** Looks up everything a menu refers to, with one query for each collection. */
export async function lookUp(context: MenusContext, payload: Payload, items: readonly MenuEntry[], options: { locale?: string; reader: Reader; /** The page the menu is on, for a language switch. */ page?: PageRef }): Promise<Found> {
  const ids = new Map<string, Id[]>()
  const folderIds: Id[] = []
  let switches = false
  walk(items, ({ page, folder, type }) => {
    if (page && context.collections[page.collection]) ids.set(page.collection, [...(ids.get(page.collection) ?? []), page.id])
    if (folder !== undefined) folderIds.push(folder)
    if (type === 'languages') switches = true
  })
  const languages = switches ? languagesOf(context, payload, options.page, options.reader) : undefined
  const tree = pageTreeOf(payload)
  const folders = tree ? readableIds(payload, tree.folderSlug, folderIds) : []
  const pages: Record<string, FoundPage> = {}
  const inside = new Map<string, FoundPage[]>(folders.map((id) => [String(id), []]))
  const names = new Map<string, string>()

  await Promise.all([
    ...[...ids].map(async ([collection, list]) => {
      const readable = readableIds(payload, collection, list)
      if (readable.length) for (const { page } of await findPages(context, payload, collection, { id: { in: readable } }, options)) pages[refKey(page)] = page
    }),
    ...(folders.length ? [
      (async () => {
        const each = await Promise.all(tree!.collections.map((collection) => findPages(context, payload, collection, { folder: { in: folders } }, { ...options, more: ['folder', 'sortOrder'] })))
        // The order of the page tree: by number, then by name.
        for (const { page, doc } of each.flat().sort((a, b) => Number(a.doc.sortOrder ?? 0) - Number(b.doc.sortOrder ?? 0) || a.page.title.localeCompare(b.page.title))) {
          const folder = doc.folder && typeof doc.folder === 'object' ? (doc.folder as Doc).id : doc.folder
          inside.get(String(folder))?.push(page)
        }
      })(),
      folderNames(payload, tree!, folders, options.reader === 'visitor' ? undefined : options.reader).then((found) => { for (const [id, name] of found) names.set(id, name) }),
    ] : []),
  ])
  // A folder without a name here is gone, and its pages with it.
  return { pages, folders: Object.fromEntries([...names].map(([id, name]) => [id, { name, pages: inside.get(id) ?? [] }])), ...(languages && { languages: await languages }) }
}

/** The site's own language, and the one asked for if the site has it. `all` would give names in every language at once. */
export function languages({ config: { localization } }: Payload, asked?: string): { locale?: string; fallback?: string } {
  if (!localization) return {}
  const { defaultLocale, localeCodes } = localization
  return { locale: asked && localeCodes.includes(asked) ? asked : defaultLocale, fallback: defaultLocale }
}

export async function resolveDefinition(context: MenusContext, payload: Payload, value: unknown, { key, locale: asked, page }: { key: string; locale?: string; page?: PageRef }): Promise<Menu> {
  const definition = readDefinition(value)
  const { locale, fallback } = languages(payload, asked)
  return assemble(definition, await lookUp(context, payload, definition.items, { locale, reader: 'visitor', page }), { key, locale, fallback })
}
