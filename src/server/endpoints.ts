import type { CollectionSlug, Endpoint, PayloadHandler, PayloadRequest, Where } from 'payload'
import { own, refKey, showable, type FoundLanguage, type FoundPage } from '../core/assemble.js'
import { readDefinition } from '../core/read.js'
import { isRecord } from '../core/text.js'
import { readJson, reply } from './http.js'
import type { MenusContext } from './options.js'
import { findMenu } from './menu.js'
import { lookAtPlaces } from './places.js'
import { findPages, languages, lookUp, pageTreeOf, siteLanguages } from './resolve.js'

/** What the builder says about a page: visitors can open it, only the team can, or nobody. */
export interface PageState extends FoundPage { state: 'live' | 'draft' | 'gone' }
/** What the entries of a menu refer to. A folder that isn't here is gone. The languages are the site's, for the preview of a language switch. */
export interface Looked { pages: Record<string, PageState>; folders: Record<string, { name: string; pages: readonly FoundPage[] }>; languages?: FoundLanguage[] }
export interface Offered { pages: PageState[]; more: boolean }
export interface FolderChoice { id: string | number; name: string; path: string; pages: number }

const PER_COLLECTION = 30
const askedLocale = (req: PayloadRequest) => (typeof req.query?.locale === 'string' ? req.query.locale : undefined)

export function createEndpoints(context: MenusContext): Omit<Endpoint, 'root'>[] {
  const forTeam = (handler: PayloadHandler): PayloadHandler => async (req) => ((await context.manage({ req, slug: context.slug } as Parameters<typeof context.manage>[0])) ? handler(req) : reply(req, { errors: [{ message: 'You are not allowed to perform this action.' }] }, req.user ? 403 : 401))
  return [
    {
      // For visitors, so there is no check: it gives what the site shows everyone.
      path: '/live/:key', method: 'get', handler: async (req) => {
        const key = String(req.routeParams?.key ?? '')
        const menu = await findMenu(context, req.payload, req.query?.by === 'id' ? { id: key } : { key }, askedLocale(req))
        return reply(req, { menu }, menu ? 200 : 404)
      },
    },
    {
      // What a menu refers to, as visitors see it now, and what the builder says about the rest.
      path: '/look', method: 'post', handler: forTeam(async (req) => {
        const body = await readJson(req, 1_000_000)
        if (!isRecord(body)) return reply(req, { errors: [{ message: 'This menu can’t be read.' }] }, 400)
        const definition = readDefinition(body.definition)
        const { locale } = languages(req.payload, typeof body.locale === 'string' ? body.locale : undefined)
        const [live, team] = await Promise.all((['visitor', req] as const).map((reader) => lookUp(context, req.payload, definition.items, { locale, reader })))
        const pages: Looked['pages'] = {}
        const note = (entries: typeof definition.items) => {
          for (const { page, items } of entries) {
            if (page) {
              const key = refKey(page)
              const [shown, known] = [own(live!.pages, key), own(team!.pages, key)]
              pages[key] = shown?.href ? { ...shown, state: 'live' } : known ? { ...known, state: 'draft' } : { ...page, title: shown?.title ?? '', state: shown ? 'draft' : 'gone' }
            }
            note(items ?? [])
          }
        }
        note(definition.items)
        // The names are those this person may read, and the pages those that visitors see.
        const folders = Object.fromEntries(Object.entries(team!.folders).map(([id, { name }]) => [id, { name, pages: own(live!.folders, id)?.pages ?? [] }]))
        // The builder has no open page, so the preview links each language to nowhere.
        const switches = siteLanguages(req.payload).map(({ code, name }): FoundLanguage => ({ code, name, href: '#' }))
        return reply(req, { pages, folders, ...(switches.length && { languages: switches }) } satisfies Looked)
      }),
    },
    {
      path: '/pages', method: 'get', handler: forTeam(async (req) => {
        const { payload } = req
        const search = typeof req.query?.q === 'string' ? req.query.q.trim().slice(0, 100) : ''
        const { locale } = languages(payload, askedLocale(req))
        const each = await Promise.all(Object.keys(context.collections).filter((slug) => payload.collections[slug as CollectionSlug]).map(async (collection) => {
          const { config } = payload.collections[collection as CollectionSlug]!
          const title = context.collections[collection]!.title ?? (config.admin.useAsTitle !== 'id' ? config.admin.useAsTitle : undefined) ?? 'title'
          const names = [title, 'slug'].filter((name) => config.flattenedFields.some((field) => field.name === name && !('virtual' in field && field.virtual)))
          const where: Where = search && names.length ? { or: names.map((name) => ({ [name]: { like: search } })) } : {}
          const options = { locale, limit: PER_COLLECTION + 1, sort: names[0] }
          const team = await findPages(context, payload, collection, where, { ...options, reader: req })
          const live = team.length ? await findPages(context, payload, collection, { id: { in: team.map(({ page }) => page.id) } }, { locale, reader: 'visitor' }) : []
          const shown = new Map(live.map(({ page }) => [String(page.id), page]))
          return { more: team.length > PER_COLLECTION, pages: team.slice(0, PER_COLLECTION).map(({ page }): PageState => { const now = shown.get(String(page.id)); return now?.href ? { ...now, state: 'live' } : { ...page, state: 'draft' } }) }
        }))
        return reply(req, { pages: each.flatMap(({ pages }) => pages), more: each.some(({ more }) => more) } satisfies Offered)
      }),
    },
    { path: '/places', method: 'get', handler: forTeam(async (req) => reply(req, await lookAtPlaces(context, req))) },
    {
      path: '/folders', method: 'get', handler: forTeam(async (req) => {
        const { payload } = req
        const tree = pageTreeOf(payload)
        if (!tree) return reply(req, { folders: null })
        const { docs } = await payload.find({ collection: tree.folderSlug as CollectionSlug, depth: 0, limit: 500, pagination: false, sort: 'name', req, user: req.user, overrideAccess: false })
        const all = new Map((docs as unknown as { id: string | number; name?: string; folder?: unknown }[]).map((doc) => [String(doc.id), { id: doc.id, name: doc.name ?? '', parent: isRecord(doc.folder) ? doc.folder.id : doc.folder }]))
        const found = await lookUp(context, payload, [...all.values()].map(({ id }) => ({ id: String(id), type: 'folder' as const, folder: id })), { ...languages(payload, askedLocale(req)), reader: 'visitor' })
        const pathOf = (id: string, seen: readonly string[] = []): string[] => { const one = all.get(id); return !one || seen.includes(id) ? [] : [...(one.parent ? pathOf(String(one.parent), [...seen, id]) : []), one.name] }
        const folders = [...all].map(([key, { id, name }]): FolderChoice => ({ id, name, path: pathOf(key).slice(0, -1).join(' / '), pages: showable(own(found.folders, key)?.pages ?? []).length }))
        return reply(req, { folders })
      }),
    },
  ]
}
