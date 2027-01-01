import { describe, expect, it } from 'vitest'
import type { Plugin } from 'payload'
import { getMenu, type MenusPluginOptions } from '../../src/index.js'
import { createSite, type Id } from './fixture.js'

interface Integration { resolve(data: object, context: object): Promise<any> }
const pages: MenusPluginOptions['collections'] = { pages: { href: ({ doc, locale }) => `/${locale}/${String(doc.slug)}` }, secrets: true }
const localization = { locales: [{ code: 'en', label: 'English' }, { code: 'de', label: { en: 'German', de: 'Deutsch' } }, { code: 'fr', label: 'fr' }], defaultLocale: 'en', fallback: true }
/** Published in every language: Payload 4 keeps a status for each language, as `localizeStatus` does in Payload 3. */
const everywhere = async ({ payload, page }: Awaited<ReturnType<typeof createSite>>, title: string, slug: string) => {
  const made = await page(title, slug)
  for (const locale of ['de', 'fr']) await payload.update({ collection: 'pages', id: made.id, data: { _status: 'published' }, locale, overrideAccess: true } as never)
  return made
}
const switchOf = async (payload: Awaited<ReturnType<typeof createSite>>['payload'], key: string, options: Parameters<typeof getMenu>[2]) => (await getMenu(payload, key, options))?.items.find(({ id }) => id === 'l')

describe('a language switch', () => {
  it('links to the open page in each language, named in that language', async () => {
    const site = await createSite({ collections: pages }, { config: { localization } })
    const { payload, page, menu, create } = site
    const team = await everywhere(site, 'Team', 'team')
    await menu('main', [{ id: 'a', type: 'link', label: 'Shop', url: '/shop' }, { id: 'l', type: 'languages' }])
    const open = { collection: 'pages', id: team.id }
    expect(await switchOf(payload, 'main', { locale: 'de', page: open })).toEqual({ id: 'l', label: 'Deutsch', items: [
      { id: 'l:en', label: 'English', href: '/en/team', lang: 'en' }, { id: 'l:de', label: 'Deutsch', href: '/de/team', lang: 'de' }, { id: 'l:fr', label: 'Français', href: '/fr/team', lang: 'fr' },
    ] })
    // Without the page, or with one visitors can't open, there is nothing to switch to.
    const [draft, secret] = [await page('Plans', 'plans', { _status: 'draft' }), await create('secrets', { title: 'Secret', slug: 's' })]
    for (const other of [undefined, { collection: 'pages', id: draft.id }, { collection: 'secrets', id: secret.id }, { collection: 'users', id: 1 }, { collection: 'pages', id: 'x; drop' as Id }]) expect(await switchOf(payload, 'main', { page: other })).toBeUndefined()
    expect((await getMenu(payload, 'main', { page: undefined }))!.items.map(({ id }) => id)).toEqual(['a'])
  })

  it('leaves out the languages a page isn’t published in, with Payload’s localizeStatus', async () => {
    // Payload 4 does this by itself, and has no `experimental`.
    const localized: Plugin = (config) => ({
      ...config, ...({ experimental: { ...(config as { experimental?: object }).experimental, localizeStatus: true } } as object),
      collections: config.collections!.map((collection) => (collection.slug === 'pages' ? { ...collection, versions: { drafts: { localizeStatus: true } } as never } : collection)),
    })
    const { payload, create, menu } = await createSite({ collections: pages }, { before: [localized], config: { localization: { ...localization, locales: localization.locales.slice(0, 2) } } })
    const both = await create('pages', { title: 'Team', slug: 'team', _status: 'published' }, { locale: 'en' })
    await payload.update({ collection: 'pages', id: both.id, data: { title: 'Mannschaft', _status: 'published' }, locale: 'de', overrideAccess: true } as never)
    const english = await create('pages', { title: 'News', slug: 'news', _status: 'published' }, { locale: 'en' })
    await menu('main', [{ id: 'l', type: 'languages' }])
    expect((await switchOf(payload, 'main', { page: { collection: 'pages', id: both.id } }))!.items!.map(({ href }) => href)).toEqual(['/en/team', '/de/team'])
    // In English only, so there is no choice to make.
    expect(await switchOf(payload, 'main', { page: { collection: 'pages', id: english.id } })).toBeUndefined()
  })

  it('is empty on a site with one language, and in a Puck page gets the page from payload-puck', async () => {
    const one = await createSite({ collections: pages }, { config: { localization: false as never } })
    const lone = await one.page('Team', 'team')
    await one.menu('main', [{ id: 'l', type: 'languages' }])
    expect((await getMenu(one.payload, 'main', { page: { collection: 'pages', id: lone.id } }))!.items).toEqual([])

    const site = await createSite({ collections: pages }, { config: { localization } })
    const { payload, menu } = site
    const team = await everywhere(site, 'Team', 'team')
    const { id } = await menu('main', [{ id: 'l', type: 'languages' }])
    const [integration] = payload.config.custom!.puckServerIntegrations as Integration[]
    const data = { root: {}, content: [{ type: 'Menu', props: { id: 'x', menu: { id } } }] }
    const { content } = await integration!.resolve(data, { payload, locale: 'en', page: { collection: 'pages', id: team.id } })
    expect(content[0].props.loaded.items[0].items.map(({ lang }: { lang: string }) => lang)).toEqual(['en', 'de', 'fr'])
  })
})
