import { ValidationError, type Access, type CollectionSlug, type PayloadRequest, type Where } from 'payload'
import { freeKey, toKey } from '../core/key.js'
import { PLACE_BUSY, PLACE_FORBIDDEN } from '../core/validate.js'
import type { MenusContext, MenusPluginOptions } from './options.js'

/*
 * A place, such as the header, is where the site's code shows a menu. A menu is in
 * a place when it has its key, so there is only one in each. What visitors see goes
 * by the menu itself and not by its newest draft, so choosing a place for a draft
 * changes nothing for them. Publishing does: the menu that was there gets a key of
 * its own.
 */

type Id = string | number
interface Row { id: Id; key?: string; title?: string; _status?: string }

/** The keys of the places that the site's code shows. */
export const placesOf = (menus: MenusPluginOptions['menus']): ReadonlySet<string> => new Set(menus?.map(({ key }) => toKey(key)))

/** What the builder says about the menu that has a place now. */
export interface PlaceHolder { id: Id; /** Only for someone who may change it. */ title?: string; /** Whether this person may put another menu there. */ free: boolean; published: boolean }
export interface Places { /** By key. A place without a menu isn't here. */ places: Record<string, PlaceHolder>; /** The keys in use, as far as this person may see them. */ keys: string[] }

async function keysIn({ slug }: MenusContext, req: PayloadRequest, overrideAccess: boolean): Promise<string[]> {
  const { docs } = await req.payload.find({ collection: slug as CollectionSlug, select: { key: true } as never, depth: 0, limit: 0, pagination: false, trash: true, req, user: req.user, overrideAccess })
  return (docs as unknown as Row[]).flatMap(({ key }) => key ?? [])
}
/**
 * A key for a menu without a place. Its name alone never puts a menu in one. All
 * menus count, also those this person may not see: the database doesn't take a key twice.
 */
export const ownKey = async (context: MenusContext, text: string, req: PayloadRequest): Promise<string> => freeKey(text, new Set([...context.places, ...await keysIn(context, req, true)]))

const rowOf = ({ slug }: MenusContext, where: Where, req: PayloadRequest) => req.payload.db.findOne({ collection: slug as CollectionSlug, where, req }) as unknown as Promise<Row | null>
/** The menu itself, and not its newest draft. */
export const liveRow = (context: MenusContext, id: Id, req: PayloadRequest) => rowOf(context, { id: { equals: id } }, req)
/** Another menu that has this key. */
export const holderOf = (context: MenusContext, key: string, id: Id | undefined, req: PayloadRequest) => rowOf(context, { and: [{ key: { equals: key } }, ...(id === undefined ? [] : [{ id: { not_equals: id } }])] }, req)

/** Whether this person may see and change a menu. */
async function mayChange({ slug }: MenusContext, id: Id, req: PayloadRequest): Promise<boolean> {
  const { access } = req.payload.collections[slug as CollectionSlug]!.config
  const args = { req, id, slug } as Parameters<Access>[0]
  const rules = [await access.read(args), await access.update(args)]
  if (rules.some((rule) => !rule)) return false
  const where = rules.filter((rule) => typeof rule === 'object') as Where[]
  return !where.length || (await req.payload.count({ collection: slug as CollectionSlug, where: { and: [{ id: { equals: id } }, ...where] }, trash: true, req, overrideAccess: true })).totalDocs > 0
}
const refusePlace = ({ slug }: MenusContext, message: string, req: PayloadRequest) => new ValidationError({ collection: slug, errors: [{ message, path: 'key' }] }, req.t)
/** Who takes a place changes the menu that has it. */
export async function mayTake(context: MenusContext, holder: Id, req: PayloadRequest): Promise<void> {
  if (!(await mayChange(context, holder, req))) throw refusePlace(context, PLACE_FORBIDDEN, req)
}

const setKey = ({ slug }: MenusContext, id: Id, key: string, req: PayloadRequest, where: Where[] = []) => req.payload.db.updateOne({ collection: slug as CollectionSlug, where: { and: [{ id: { equals: id } }, ...where] }, data: { key }, req })
/** Changes the key in the newest draft, which is what the builder opens. */
async function setDraftKey({ slug }: MenusContext, id: Id, key: string, req: PayloadRequest, { from, touch }: { /** Only if it has this one. */ from?: string; /** So that a builder that has it open doesn't put the old key back. */ touch?: true } = {}): Promise<void> {
  const collection = slug as CollectionSlug
  const { docs: [newest] } = await req.payload.db.findVersions({ collection, where: { and: [{ parent: { equals: id } }, { latest: { equals: true } }] }, sort: '-updatedAt', limit: 1, pagination: false, locale: 'all', req })
  const version = newest?.version as (Row & { updatedAt?: string }) | undefined
  if (!newest || !version || (from !== undefined && version.key !== from)) return
  const updatedAt = touch ? new Date().toISOString() : version.updatedAt
  await req.payload.db.updateVersion({ id: newest.id, collection, req, versionData: { createdAt: newest.createdAt, updatedAt: touch ? updatedAt : newest.updatedAt, latest: true, parent: id, version: { ...version, key, updatedAt } } as never })
}

/** A place that a menu gets once it is saved. Until then the other menu keeps it, so a save that fails leaves the site as it was. */
interface Move { place: string; /** For visitors too, or only in the draft. */ live: boolean; /** The menu that this person may replace, or `any`. */ holder: Id | 'any' }
const moves = (req: PayloadRequest) => (req.context.payloadMenusMoves ??= new Map<string, Move>()) as Map<string, Move>
/** `own` is the key the menu is saved with for now. */
export const planMove = (req: PayloadRequest, own: string, move: Move) => void moves(req).set(own, move)

/** Puts a menu that was just saved in its place. Gives the key it has then, if that changed. */
export async function finishMove(context: MenusContext, id: Id, req: PayloadRequest): Promise<string | undefined> {
  if (!moves(req).size) return
  const own = (await liveRow(context, id, req))?.key ?? ''
  const move = moves(req).get(own)
  if (!move) return
  moves(req).delete(own)
  const { place, live } = move
  if (live) {
    const holder = await holderOf(context, place, id, req)
    // Another menu may have got the place since this one was checked.
    if (holder && move.holder !== 'any' && String(move.holder) !== String(holder.id)) await mayTake(context, holder.id, req)
    const other = holder && await ownKey(context, holder.title ?? '', req)
    try {
      if (holder) await setKey(context, holder.id, other!, req, [{ key: { equals: place } }])
      await setKey(context, id, place, req)
    } catch (error) {
      // Someone else was faster. Without transactions, the other menu has to be put back here.
      if (holder) await setKey(context, holder.id, place, req).catch(() => undefined)
      if (error instanceof ValidationError || (error as { code?: unknown } | undefined)?.code === 112) throw refusePlace(context, PLACE_BUSY, req)
      throw error
    }
    if (holder) await setDraftKey(context, holder.id, other!, req, { from: place, touch: true })
  }
  await setDraftKey(context, id, place, req)
  return place
}

/** Which menu has each place now. */
export async function lookAtPlaces(context: MenusContext, req: PayloadRequest): Promise<Places> {
  const [keys, holders] = await Promise.all([keysIn(context, req, false), liveHolders(context, req)])
  const collection = context.slug as CollectionSlug
  const places = await Promise.all(holders.map(async ({ id, key, _status }): Promise<[string, PlaceHolder] | undefined> => {
    const draft = await req.payload.findByID({ collection, id, draft: true, depth: 0, disableErrors: true, select: { title: true, key: true } as never, req, overrideAccess: true }) as unknown as Row | null
    const published = _status === 'published'
    // Never published, and meant for somewhere else by now.
    if (!published && draft?.key !== key) return
    const free = await mayChange(context, id, req)
    return [key!, { id, ...(free && { title: draft?.title ?? '' }), free, published }]
  }))
  return { keys, places: Object.fromEntries(places.filter((one) => one !== undefined)) }
}
export async function liveHolders({ slug, places }: MenusContext, req: Pick<PayloadRequest, 'payload'>): Promise<Row[]> {
  if (!places.size) return []
  const { docs } = await req.payload.find({ collection: slug as CollectionSlug, where: { key: { in: [...places] } }, select: { key: true, _status: true } as never, depth: 0, limit: 0, pagination: false, overrideAccess: true, ...('context' in req && { req: req as PayloadRequest }) })
  return docs as unknown as Row[]
}
