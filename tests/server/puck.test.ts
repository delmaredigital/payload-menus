import { expect, it } from 'vitest'
import { createSite } from './fixture.js'

interface Integration { name: string; blocks: string[]; resolve(data: object, context: object): Promise<any> }

it('brings the menus of a Puck page along, in its language and never from the page itself', async () => {
  const { payload, page, menu } = await createSite()
  const about = await page('About', 'about')
  await payload.update({ collection: 'pages', id: about.id, data: { title: 'Über uns', _status: 'published' }, locale: 'de', overrideAccess: true } as never)
  const { id } = await menu('main', [{ id: 'a', type: 'page', page: { collection: 'pages', id: about.id } }])
  const [integration] = payload.config.custom!.puckServerIntegrations as Integration[]
  expect([integration!.name, integration!.blocks]).toEqual(['payload-menus', ['Menu']])
  const block = (props: object) => ({ type: 'Menu', props: { id: 'x', ...props } })
  const data = { root: {}, content: [block({ menu: { id } }), block({ menu: { id: 987654 }, loaded: { items: ['fake'] } }), block({ menu: null, loaded: { items: ['fake'] } }), { type: 'Box', props: { content: [block({ menu: { id: String(id) } })] } }] }
  const before = structuredClone(data)
  const seen: string[] = []
  const { content } = await integration!.resolve(data, { payload, locale: 'de', dependsOn: (...collections: string[]) => seen.push(...collections) })
  expect(content[0].props.loaded.items).toEqual([{ id: 'a', label: 'Über uns', href: '/about' }])
  expect([content[1].props.loaded, 'loaded' in content[2].props, content[3].props.content[0].props.loaded.key]).toEqual([null, false, 'main'])
  expect(seen).toEqual(['menus', 'pages'])
  expect(data).toEqual(before)
})
it('stays out of a site that doesn’t use the block', async () => {
  const { payload } = await createSite({ puckBlock: false })
  expect(payload.config.custom!.puckServerIntegrations).toBeUndefined()
})
