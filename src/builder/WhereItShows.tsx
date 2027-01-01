import { useCallback, useEffect, useState } from 'react'
import { freeKey, toKey } from '../core/key.js'
import { PLACE_FORBIDDEN } from '../core/validate.js'
import type { BuilderSettings } from '../server/options.js'
import type { Places } from '../server/places.js'
import { mark, useT, type Translate } from './translate.js'
import { Row, Select, TextRow } from './ui.js'

/** Undefined while loading, null when nobody knows. */
export type KnownPlaces = Places | null | undefined
export type LookAtPlaces = () => Promise<Places | undefined>
const ONLY_BLOCK = mark('Only where you add it (Menu block or code)')
const ONLY_CODE = mark('Only where you add it (in code)')
export const elsewhere = (settings: BuilderSettings | undefined) => (settings?.block ? ONLY_BLOCK : ONLY_CODE)
export const isPlace = (settings: BuilderSettings | undefined, key: string) => settings?.menus?.some((menu) => toKey(menu.key) === key) ?? false
/** A key for a menu that isn't in a place. */
export const keyOutside = (settings: BuilderSettings | undefined, places: KnownPlaces, title: string) => freeKey(title, new Set([...(settings?.menus ?? []).map(({ key }) => toKey(key)), ...(places?.keys ?? [])]))

/** Who has which place now. Looked up again when someone comes back, because it may have changed in another tab. */
export function usePlaces(look: LookAtPlaces | undefined, settings: BuilderSettings | undefined): [KnownPlaces, () => void] {
  const [places, setPlaces] = useState<KnownPlaces>()
  const [round, setRound] = useState(0)
  const wanted = Boolean(settings?.menus?.length)
  useEffect(() => {
    if (!look || !wanted) return
    let here = true
    void look().then((found) => { if (here) setPlaces(found ?? null) })
    return () => { here = false }
  }, [look, wanted, round])
  const again = useCallback(() => setRound((count) => count + 1), [])
  useEffect(() => { window.addEventListener('focus', again); return () => window.removeEventListener('focus', again) }, [again])
  return [places, again]
}

/** What publishing would change for the place, as far as people can't see it. */
function consequence({ id, draftKey, settings, places, t }: { id: string | number | undefined; draftKey: string; settings: BuilderSettings | undefined; places: KnownPlaces; t: Translate }): string | undefined {
  if (places === undefined) return
  const place = isPlace(settings, draftKey)
  if (places === null) return place ? t('Whether another menu is there now couldn’t be looked up. If there is one, yours replaces it when you publish.') : undefined
  const holder = place && Object.hasOwn(places.places, draftKey) ? places.places[draftKey] : undefined
  if (holder && String(holder.id) !== String(id)) return holder.free ? t('Replaces “{name}” when you publish. “{name}” is kept, and then only shows where you add it.', { name: holder.title || t('Untitled menu') }) : t(PLACE_FORBIDDEN)
  const left = Object.entries(places.places).find(([key, one]) => String(one.id) === String(id) && one.published && key !== draftKey)
  const menu = left && settings?.menus?.find(({ key }) => toKey(key) === left[0])
  return menu && t('When you publish, the place “{place}” is empty until you choose another menu for it.', { place: t(menu.title) })
}

export function WhereItShows({ id, title, draftKey, settings, places, published, onChange }: {
  id?: string | number; title: string; draftKey: string; settings?: BuilderSettings; places: KnownPlaces; published: boolean; onChange: (key: string) => void
}) {
  const t = useT()
  const place = isPlace(settings, draftKey)
  // What someone types counts once they are done: on the way to `header-2`, it is `header`.
  const [typed, setTyped] = useState<string>()
  const [before, setBefore] = useState<string>()
  const choose = (key: string) => { if (!place) setBefore(draftKey); onChange(key || before || keyOutside(settings, places, title)) }
  return (
    <>
      {settings?.menus?.length ? (
        <Row label={t('Where it shows')} hint={consequence({ id, draftKey, settings, places, t })}>
          {(field, describedBy) => <Select id={field} aria-describedby={describedBy} value={place ? draftKey : ''} options={[...settings.menus!.map((menu) => ({ value: toKey(menu.key), label: t(menu.title) })), { value: '', label: t(elsewhere(settings)) }]} onChange={choose} />}
        </Row>
      ) : null}
      {!place && <TextRow
        label={t('Key')} value={typed ?? draftKey} dir="ltr" onChange={setTyped}
        onLeave={() => { if (typed === undefined) return; setTyped(undefined); const key = toKey(typed) || keyOutside(settings, places, title); if (key !== draftKey) onChange(key) }}
        // On its way out of a place, it has a key that no code can use yet.
        hint={published && (!places || places.keys.includes(draftKey)) ? t('Your site’s code finds the menu by this name. If you change it, the menu disappears from the site until the code is changed too.') : t('Your site’s code finds the menu by this name.')}
      />}
    </>
  )
}
