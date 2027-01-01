import type { Access, CollectionConfig, CollectionSlug, Payload, PayloadRequest, Plugin } from 'payload'
import type { Menu, PageRef } from '../core/types.js'
import { createCollection } from './collection.js'
import { labelsOf } from './labels.js'
import { findMenu } from './menu.js'
import type { LinkedCollection, MenusContext, MenusPluginOptions } from './options.js'
import { placesOf } from './places.js'
import { puckMenus } from './puck.js'

const MARK = '@delmaredigital/payload-menus'
const CONTEXTS = Symbol.for(`${MARK}/contexts`)
// On globalThis, because Next.js can load this file more than once while all copies share one Payload.
const shared = globalThis as { [CONTEXTS]?: WeakMap<object, MenusContext> }
const contexts = (shared[CONTEXTS] ??= new WeakMap())

/** Sites often have customer logins too, so being signed in is not enough. */
const isAdminUser: Access = async (args) => {
  const { user, payload } = args.req
  if (!user || user.collection !== payload.config.admin.user) return false
  // Some sites keep customers and staff in one collection, and say here who gets into the admin.
  const enter = payload.collections[user.collection as CollectionSlug]?.config.access.admin
  return enter ? Boolean(await enter(args as never)) : true
}
const linked = (given: NonNullable<MenusPluginOptions['collections']>): Record<string, LinkedCollection> =>
  (Array.isArray(given) ? Object.fromEntries((given as readonly string[]).map((slug) => [slug, {}])) : Object.fromEntries(Object.entries(given).map(([slug, how]) => [slug, how === true ? {} : how])))

export const menusPlugin = (options: MenusPluginOptions = {}): Plugin => (config) => {
  const slug = options.slug ?? 'menus'
  if (config.collections?.some((collection) => collection.slug === slug)) throw new Error(`[payload-menus] There is already a collection called "${slug}". Choose another name with the \`slug\` option.`)
  const context: MenusContext = { slug, options, collections: linked(options.collections ?? ['pages']), manage: options.access?.manage ?? isAdminUser, places: placesOf(options.menus) }
  const mark = {}
  contexts.set(mark, context)
  const labels = labelsOf(config.i18n)
  const { pageTree } = (config.custom ?? {}) as { pageTree?: { folderSlug?: string } }
  const watched = new Set([slug, ...Object.keys(context.collections), ...(pageTree?.folderSlug ? [pageTree.folderSlug] : [])])
  const told = new Set<string>()
  const watch = (collection: CollectionConfig) => {
    if (!options.onChange || !watched.has(collection.slug)) return collection
    told.add(collection.slug)
    return tellChanges(collection, options.onChange)
  }
  const collections = [...(config.collections ?? []), createCollection(context, labels)].map(watch)
  // Payload 3 adds the folders after all plugins ran, and offers them here before it does.
  const { folders } = config as { folders?: false | { collectionOverrides?: ((args: { collection: CollectionConfig }) => CollectionConfig | Promise<CollectionConfig>)[] } }
  const lateFolders = folders && folders.collectionOverrides && options.onChange && !told.has(pageTree?.folderSlug ?? '')
  return {
    ...config, ...(labels.i18n && { i18n: labels.i18n }),
    collections,
    ...(lateFolders && { folders: { ...folders, collectionOverrides: [...folders.collectionOverrides!, ({ collection }: { collection: CollectionConfig }) => watch(collection)] } }),
    custom: {
      ...config.custom, [MARK]: mark,
      ...(options.puckBlock !== false && { puckServerIntegrations: [...((config.custom?.puckServerIntegrations as unknown[] | undefined) ?? []), puckMenus(context, options.puckBlock ?? 'Menu')] }),
    },
    onInit: async (payload) => {
      await config.onInit?.(payload)
      const missing = Object.keys(context.collections).filter((name) => !payload.collections[name as CollectionSlug])
      if (missing.length) payload.logger.warn({ msg: `[payload-menus] There is no collection ${missing.map((name) => `"${name}"`).join(', ')}. Name the collections that menus link to with the \`collections\` option.` })
      const late = options.onChange && [...watched].filter((name) => payload.collections[name as CollectionSlug] && !told.has(name))
      if (late?.length) payload.logger.warn({ msg: `[payload-menus] \`onChange\` doesn’t hear about ${late.map((name) => `"${name}"`).join(', ')}. Add menusPlugin() after the plugin that adds it.` })
    },
  }
}

/**
 * Visitors see nothing of a draft, so saving one doesn't count. Taking something
 * offline does. There, Payload's hooks can show a draft before and after, because
 * the newest version was one. So it goes by what was asked for.
 */
function tellChanges(collection: CollectionConfig, onChange: NonNullable<MenusPluginOptions['onChange']>): CollectionConfig {
  const isLive = (doc: { _status?: string } | undefined) => Boolean(doc) && doc?._status !== 'draft'
  const tell = (req: PayloadRequest) => onChange({ req })
  const keyOf = (id: unknown) => `payloadMenusDraft:${collection.slug}:${String(id)}`
  return { ...collection, hooks: {
    ...collection.hooks,
    beforeOperation: [...(collection.hooks?.beforeOperation ?? []), ({ args, operation, req }) => {
      const { id, draft } = args as { id?: number | string; draft?: boolean }
      if (id !== undefined && (operation === 'update' || operation === 'updateByID')) req.context[keyOf(id)] = draft === true
      return args
    }],
    afterChange: [...(collection.hooks?.afterChange ?? []), async ({ doc, operation, req }) => { if (isLive(doc) || (operation === 'update' && req.context[keyOf(doc.id)] !== true)) await tell(req); return doc }],
    afterDelete: [...(collection.hooks?.afterDelete ?? []), async ({ doc, req }) => { await tell(req); return doc }],
  } }
}

export function contextOf(payload: Payload): MenusContext {
  const context = contexts.get((payload.config.custom?.[MARK] as object | undefined) ?? {})
  if (!context) throw new Error('[payload-menus] Add menusPlugin() to your Payload config first.')
  return context
}

/**
 * A published menu as visitors see it: with the names and addresses its pages
 * have now, and without those that aren't published. Null when there is no such
 * menu, or it isn't published yet.
 *
 * ```tsx
 * <Menu menu={await getMenu(payload, 'main')} />
 * ```
 *
 * A language switch needs to know which page is open: pass it as `page`.
 */
export const getMenu = (payload: Payload, key: string, { locale, page }: {
  /** One of your site's languages. Default: its own. */
  locale?: string
  /** The page the menu is shown on, such as `{ collection: 'pages', id: page.id }`. A language switch links to it in the other languages it is published in, and without it shows nothing. */
  page?: PageRef
} = {}): Promise<Menu | null> => findMenu(contextOf(payload), payload, { key }, locale, page)
