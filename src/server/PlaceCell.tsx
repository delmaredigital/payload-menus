import type { DefaultServerCellComponentProps, Payload } from 'payload'
import { cache } from 'react'
import { createT, type Texts } from '../builder/createT.js'
import { toKey } from '../core/key.js'
import { DICTIONARIES } from './labels.js'
import { liveHolders } from './places.js'
import { contextOf } from './plugin.js'

/** Once for the whole list. */
const holders = cache(async (payload: Payload) => liveHolders(contextOf(payload), { payload }))

/** In the list of menus: where each one shows, for visitors or once it is published. */
export async function PlaceCell({ rowData, payload, i18n }: Partial<Pick<DefaultServerCellComponentProps, 'rowData'>> & Pick<DefaultServerCellComponentProps, 'payload' | 'i18n'>) {
  // Payload also renders it while it prepares the edit view, where there is no row.
  if (!rowData) return null
  const own = (i18n.translations as { payloadMenus?: Texts } | undefined)?.payloadMenus
  const t = createT(i18n.language, own, DICTIONARIES[i18n.language])
  const nameOf = (key: unknown) => { const menu = contextOf(payload).options.menus?.find((menu) => toKey(menu.key) === key); return menu && t(menu.title) }
  const live = (await holders(payload)).find(({ id, _status }) => String(id) === String(rowData.id) && _status === 'published')
  const [now, next] = [nameOf(live?.key), nameOf(rowData.key)]
  if (now && now === next) return now
  if (next) return t('{place}, once you publish it', { place: next })
  return now ? t('{place}, until you publish your changes', { place: now }) : t('Only where you add it')
}
