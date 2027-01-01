import { beforeAll, describe, expect, it, vi } from 'vitest'
import { getMenu } from '../../src/index.js'
import { pageTreePlugin } from '@delmaredigital/payload-page-tree'
import { createSite, type Id } from './fixture.js'

type Site = Awaited<ReturnType<typeof createSite>>
const ref = (id: Id, collection = 'pages') => ({ collection, id })
const labels = (menu: Awaited<ReturnType<typeof getMenu>>) => menu?.items.map(({ label }) => label)

describe('getMenu', () => {
  let site: Site
  beforeAll(async () => { site = await createSite({ collections: { pages: true, secrets: true, posts: { fields: ['year'], href: ({ doc, locale }) => (doc.year ? `/${locale}/blog/${doc.year}/${doc.slug}` : null) } } }) })

  it('follows its pages: names, addresses, and whether they are published', async () => {
    const { payload, page, menu } = site
    const [home, about, draft] = [await page('Welcome', 'start', { isHomepage: true }), await page('About', 'about us/team'), await page('Plans', 'plans', { _status: 'draft' })]
    await menu('main', [{ id: 'h', type: 'page', page: ref(home.id) }, { id: 'a', type: 'page', page: ref(about.id) }, { id: 'd', type: 'page', page: ref(draft.id), label: 'Hush' }])
    expect((await getMenu(payload, 'main'))!.items).toEqual([{ id: 'h', label: 'Welcome', href: '/' }, { id: 'a', label: 'About', href: '/about%20us/team' }])
    await payload.update({ collection: 'pages', id: about.id, data: { title: 'Who we are', slug: 'who' }, overrideAccess: true } as never)
    await payload.update({ collection: 'pages', id: draft.id, data: { _status: 'published' }, overrideAccess: true } as never)
    expect((await getMenu(payload, 'main'))!.items.slice(1)).toEqual([{ id: 'a', label: 'Who we are', href: '/who' }, { id: 'd', label: 'Hush', href: '/plans' }])
    // A newer draft of a published page stays between the editors.
    await payload.update({ collection: 'pages', id: about.id, data: { title: 'Secret rename' }, draft: true, overrideAccess: true } as never)
    expect(labels(await getMenu(payload, 'main'))![1]).toBe('Who we are')
    await payload.delete({ collection: 'pages', id: about.id, overrideAccess: true } as never)
    expect(labels(await getMenu(payload, 'main'))).toEqual(['Welcome', 'Hush'])
  })
  it('speaks each language of the site', async () => {
    const { payload, page, menu } = site
    const team = await page('Team', 'team')
    await payload.update({ collection: 'pages', id: team.id, data: { title: 'Mannschaft', _status: 'published' }, locale: 'de', overrideAccess: true } as never)
    await menu('two', [{ id: 'a', type: 'page', page: ref(team.id) }, { id: 'b', type: 'link', label: { en: 'Shop', de: 'Laden' }, url: '/shop' }])
    expect(labels(await getMenu(payload, 'two', { locale: 'de' }))).toEqual(['Mannschaft', 'Laden'])
    // Anything else could be a word like `all`, with which Payload gives every language at once.
    for (const locale of [undefined, 'fr', 'all', '*']) expect(await getMenu(payload, 'two', { locale })).toMatchObject({ locale: 'en', items: [{ label: 'Team' }, { label: 'Shop' }] })
  })
  it('links to other collections the way the site says, and to nothing visitors may not read', async () => {
    const { payload, create, menu } = site
    const [post, undated, secret] = [await create('posts', { name: 'Hello', slug: 'hello', year: 2026 }), await create('posts', { name: 'Undated', slug: 'x' }), await create('secrets', { title: 'Secret', slug: 's' })]
    await menu('posts', [{ id: 'a', type: 'page', page: ref(post.id, 'posts') }, { id: 'b', type: 'page', page: ref(undated.id, 'posts') }, { id: 'c', type: 'page', page: ref(secret.id, 'secrets') }, { id: 'd', type: 'page', page: ref(1, 'users') }])
    expect((await getMenu(payload, 'posts'))!.items).toEqual([{ id: 'a', label: 'Hello', href: '/en/blog/2026/hello' }])
  })
  it('survives ids that no database can read', async () => {
    const { payload, page, menu } = site
    const good = await page('Good', 'good')
    await menu('ids', ['x', '1; drop table', 1.5, 99999999999999, '', { a: 1 }].map((id, index) => ({ id: `n${index}`, type: 'page', page: { collection: 'pages', id } })).filter(({ page }) => typeof page.id !== 'object' && page.id !== '').concat({ id: 'g', type: 'page', page: ref(String(good.id)) as never }))
    expect(labels(await getMenu(payload, 'ids'))).toEqual(['Good'])
  })
  it('gives nothing for a menu that isn’t there or isn’t published, and the published version of one that changed', async () => {
    const { payload, menu, request } = site
    const made = await menu('later', [{ id: 'a', type: 'link', label: 'Old', url: '/' }], { _status: 'draft' })
    expect([await getMenu(payload, 'later'), await getMenu(payload, 'nothing')]).toEqual([null, null])
    expect((await request('GET', '/menus/live/later')).status).toBe(404)
    await payload.update({ collection: 'menus', id: made.id, data: { _status: 'published' }, overrideAccess: true } as never)
    await payload.update({ collection: 'menus', id: made.id, draft: true, data: { definition: { layout: 'bar', collapseAt: 1, items: [{ id: 'a', type: 'link', label: 'New', url: '/' }] } }, overrideAccess: true } as never)
    expect(labels(await getMenu(payload, 'later'))).toEqual(['Old'])
    expect((await request('GET', '/menus/live/later')).body.menu.items[0].label).toBe('Old')
    expect((await request('GET', `/menus/live/${made.id}?by=id`)).body.menu.key).toBe('later')
    expect((await request('GET', '/menus/live/x%27y?by=id')).status).toBe(404)
  })
})

describe('the page tree', () => {
  it('lists a folder’s published pages in its order, and names it', async () => {
    const { payload, create, page, menu, request, tokens } = await createSite({}, { folders: true })
    const folder = await create('payload-folders', { name: 'Services' })
    const inner = await create('payload-folders', { name: 'Print', folder: folder.id })
    await page('Zebra', 'services/z', { folder: folder.id, sortOrder: 1 })
    await page('Beta', 'services/b', { folder: folder.id, sortOrder: 2 })
    await page('Alpha', 'services/a', { folder: folder.id, sortOrder: 2 })
    await page('Hidden', 'services/h', { folder: folder.id, _status: 'draft' })
    await page('Elsewhere', 'services/print/e', { folder: inner.id })
    await menu('main', [{ id: 'f', type: 'folder', folder: folder.id }, { id: 'g', type: 'folder', folder: 987654 }])
    expect((await getMenu(payload, 'main'))!.items.map(({ label, items }) => [label, items!.map(({ label }) => label)])).toEqual([['Services', ['Zebra', 'Alpha', 'Beta']]])
    expect((await request('GET', '/menus/folders', undefined, tokens.editor)).body.folders).toEqual([{ id: inner.id, name: 'Print', path: 'Services', pages: 1 }, { id: folder.id, name: 'Services', path: '', pages: 3 }])
  })
  it('keeps the name of a folder from an editor who may not read it, and from the site', async () => {
    const { payload, create, page, menu, request, login } = await createSite({}, { folders: true })
    const [folder, start] = [await create('payload-folders', { name: 'Project Falcon' }), await page('Start', 'start')]
    const token = await login('users', { folders: false }, 'junior')
    const definition = { layout: 'bar', collapseAt: 768, items: [{ id: 'f', type: 'folder', folder: folder.id, page: ref(start.id) }] }
    expect(JSON.stringify((await request('POST', '/menus/look', { definition }, token)).body)).not.toContain('Falcon')
    const refused = await request('POST', '/menus', { title: 'Main', key: 'main', definition, _status: 'published' }, token)
    expect([refused.status, refused.body.errors[0].data.errors[0].path]).toEqual([400, 'definition'])
    // Once someone who may has published it, it stays, whoever works on the menu.
    const { id } = await menu('shown', definition.items)
    expect((await request('PATCH', `/menus/${id}`, { title: 'New name', definition, _status: 'published' }, token)).status).toBe(200)
    expect(labels(await getMenu(payload, 'shown'))).toEqual(['Project Falcon'])
  })
  it('doesn’t let such an editor bring the name out by changing what is live', async () => {
    const { payload, create, page, menu, request, login } = await createSite({}, { folders: true })
    const [folder, start] = [await create('payload-folders', { name: 'Project Falcon' }), await page('Start', 'start')]
    const tokens = [await login('users', { folders: false }, 'junior'), await login('users', { nameless: true }, 'nameless')]
    const entry = { id: 'f', type: 'folder', folder: folder.id }
    const to = ref(start.id)
    const publish = async (key: string, before: object, after: object, token: string) => {
      const { id } = await menu(key, [before])
      return (await request('PATCH', `/menus/${id}`, { definition: { layout: 'bar', collapseAt: 768, items: [after] }, _status: 'published' }, token)).status
    }
    for (const [index, token] of tokens.entries()) {
      const key = (name: string) => `${name}-${index}`
      expect(await publish(key('label'), { ...entry, page: to, label: 'Services' }, { ...entry, page: to }, token)).toBe(400)
      expect(await publish(key('language'), { ...entry, page: to, label: { en: 'Services', de: 'Angebot' } }, { ...entry, page: to, label: { en: 'Services' } }, token)).toBe(400)
      expect(await publish(key('empty'), entry, { ...entry, page: to }, token)).toBe(400)
      const draft = await page('Plans', `plans-${index}`, { _status: 'draft' })
      const under = (id: Id, ...items: object[]) => ({ id: 'p', type: 'page', page: ref(id), items })
      expect(await publish(key('parent'), under(draft.id, { ...entry, page: to }), { ...entry, page: to }, token)).toBe(400)
      expect(await publish(key('parents'), under(draft.id, { ...entry, page: to }), { ...under(start.id, { ...entry, page: to }) }, token)).toBe(400)
      expect(await publish(key('deeper'), { ...entry, page: to }, under(start.id, { ...entry, page: to }), token)).toBe(200)
      // It could get its id or its name later.
      expect(await publish(key('later'), { id: 'l', type: 'link', label: 'L', url: '/' }, { ...entry, folder: 987654, page: to }, token)).toBe(400)
      expect(await publish(key('own'), { ...entry, page: to, label: 'Services' }, { ...entry, page: to, label: 'What we do' }, token)).toBe(200)
      expect(await publish(key('same'), { ...entry, page: to }, { ...entry, page: to, description: 'New' }, token)).toBe(200)
      expect((await request('POST', '/menus', { title: 'New', definition: { layout: 'bar', collapseAt: 768, items: [{ ...entry, page: to }] }, _status: 'published' }, token)).status).toBe(400)
      for (const name of ['label', 'language', 'empty', 'own', 'parent', 'later']) for (const locale of ['en', 'de']) expect(JSON.stringify(await getMenu(payload, key(name), { locale }))).not.toContain('Falcon')
    }
  })
  it('isn’t needed', async () => {
    const { payload, menu, request, tokens } = await createSite()
    await menu('main', [{ id: 'f', type: 'folder', folder: 1 }, { id: 'l', type: 'link', label: 'Shop', url: '/shop' }])
    expect(labels(await getMenu(payload, 'main'))).toEqual(['Shop'])
    expect((await request('GET', '/menus/folders', undefined, tokens.editor)).body).toEqual({ folders: null })
  })
})

describe('the builder’s side', () => {
  let site: Site
  beforeAll(async () => { site = await createSite({ collections: { pages: true, posts: true } }) })

  it('is only for those who may sign in to the admin', async () => {
    const { request, tokens, menu } = site
    const { id } = await menu('locked', [])
    for (const [method, path, body] of [['POST', '/menus/look', {}], ['GET', '/menus/pages'], ['GET', '/menus/folders'], ['GET', '/menus'], ['GET', `/menus/${id}`], ['PATCH', `/menus/${id}`, { title: 'x' }], ['DELETE', `/menus/${id}`], ['POST', '/menus', { title: 'x' }], ['GET', '/menus/versions']] as const) {
      expect([path, (await request(method, path, body)).status]).toEqual([path, expect.toSatisfy((status) => status === 401 || status === 403)])
      expect([path, (await request(method, path, body, tokens.customer)).status]).toEqual([path, 403])
    }
  })
  it('is not for a customer whom the site keeps out of the admin', async () => {
    const token = await site.login('users', { customer: true }, 'shopper')
    expect([(await site.request('GET', '/menus/pages', undefined, token)).status, (await site.request('POST', '/menus', { title: 'x' }, token)).status]).toEqual([403, 403])
  })
  it('says which pages visitors can open', async () => {
    const { request, tokens, page, payload } = site
    const [live, draft] = [await page('Live', 'live'), await page('Draft', 'draft', { _status: 'draft' })]
    await payload.update({ collection: 'pages', id: live.id, data: { title: 'Newer' }, draft: true, overrideAccess: true } as never)
    const items = [live.id, draft.id, 987654].map((id, index) => ({ id: `n${index}`, type: 'page', page: ref(id) }))
    const { body } = await request('POST', '/menus/look', { definition: { items } }, tokens.editor)
    expect(Object.values(body.pages).map((page: any) => [page.title, page.state])).toEqual([['Live', 'live'], ['Draft', 'draft'], ['', 'gone']])
  })
  it('finds pages by name and address', async () => {
    const { request, tokens, page, create } = site
    await page('Opening hours', 'visit/hours'), await create('posts', { name: 'Our hours changed', slug: 'news' })
    const find = async (q: string) => (await request('GET', `/menus/pages?q=${encodeURIComponent(q)}`, undefined, tokens.editor)).body.pages.map((page: any) => `${page.collection} ${page.title} ${page.href} ${page.state}`)
    expect((await find('hours')).sort()).toEqual(['pages Opening hours /visit/hours live', 'posts Our hours changed /news live'])
    expect(await find('visit/')).toEqual(['pages Opening hours /visit/hours live'])
    expect(await find('nothing like it')).toEqual([])
  })
  it('makes a key of the name, and another one where it is taken', async () => {
    const { create, payload, request, tokens } = site
    expect([(await create('menus', { title: 'Über uns!' })).key, (await create('menus', { title: 'Über uns' })).key, (await create('menus', { title: '???' })).key]).toEqual(['uber-uns', 'uber-uns-2', 'menu'])
    const { docs } = await payload.find({ collection: 'menus', where: { key: { equals: 'uber-uns' } }, overrideAccess: true } as never) as unknown as { docs: { id: Id }[] }
    const copy = await request('POST', `/menus/${docs[0]!.id}/duplicate?draft=true`, {}, tokens.editor)
    expect(copy.body.doc.key).toBe('uber-uns-3')
    const clash = await request('PATCH', `/menus/${docs[0]!.id}?draft=true`, { key: 'menu' }, tokens.editor)
    expect([clash.status, clash.body.errors[0].data.errors[0].path]).toEqual([400, 'key'])
  })
  it('saves half a menu, but doesn’t publish it', async () => {
    const { request, tokens } = site
    const half = { layout: 'bar', collapseAt: 768, items: [{ id: 'a', type: 'link' }] }
    const { body: { doc } } = await request('POST', '/menus?draft=true', { title: 'Half', definition: half, _status: 'draft' }, tokens.editor)
    expect((await request('PATCH', `/menus/${doc.id}?draft=true`, { definition: half }, tokens.editor)).status).toBe(200)
    const refused = await request('PATCH', `/menus/${doc.id}`, { definition: half, _status: 'published' }, tokens.editor)
    expect([refused.status, refused.body.errors[0].data.errors[0].message]).toEqual([400, 'This entry needs a name. This link needs an address.'])
  })
  it('lets one of two saves through that started from the same version', async () => {
    const { request, tokens, menu } = site
    for (let round = 0; round < 4; round++) {
      const { id, updatedAt } = await menu(`race-${round}`, [])
      const save = (title: string, seen = updatedAt) => request('PATCH', `/menus/${id}?${round % 2 ? 'draft=true&' : ''}seen=${encodeURIComponent(seen)}`, { title }, tokens.editor)
      const both = await Promise.all([save('One'), save('Two')])
      expect(both.map(({ status }) => status).sort()).toEqual([200, 409])
      const { body } = await request('GET', `/menus/${id}?draft=true`, undefined, tokens.editor)
      expect(body.title).toBe(both.find(({ status }) => status === 200)!.body.doc.title)
      expect((await save('Three', body.updatedAt)).status).toBe(200)
    }
  })
  it('lets no save through that started from an older version, however late it comes', async () => {
    let hold: (() => Promise<void>) | undefined
    const { request, tokens, menu } = await createSite({ overrides: (collection) => ({ ...collection, hooks: { ...collection.hooks, beforeChange: [async ({ data }) => { if (data.title === 'Late') await hold?.(); return data }, ...(collection.hooks?.beforeChange ?? [])] } }) })
    const { id, updatedAt } = await menu('late', [])
    const save = (title: string, seen: string) => request('PATCH', `/menus/${id}?draft=true&seen=${encodeURIComponent(seen)}`, { title }, tokens.editor)
    let go = () => {}
    const there = new Promise<void>((arrived) => { hold = () => { arrived(); return new Promise<void>((next) => { go = next }) } })
    const late = save('Late', updatedAt)
    await there
    const first = await save('First', updatedAt)
    const second = await save('Second', first.body.doc.updatedAt)
    go()
    expect([first.status, second.status, (await late).status]).toEqual([200, 200, 409])
    expect((await request('GET', `/menus/${id}?draft=true`, undefined, tokens.editor)).body.title).toBe('Second')
  })
  it('keeps its notes about saves to itself', async () => {
    const { request, tokens, menu } = site
    const { id } = await menu('notes', [])
    for (const query of ['', '?draft=true']) expect((await request('PATCH', `/menus/${id}${query}`, { title: 'x', turn: 9e15, turnAt: 9e15 }, tokens.editor)).status).toBe(200)
    const made = await request('POST', '/menus', { title: 'Notes 2', turn: 9e15, turnAt: 9e15 }, tokens.editor)
    for (const doc of [(await request('GET', `/menus/${id}?draft=true`, undefined, tokens.editor)).body, made.body.doc]) {
      expect([doc.turn, doc.turnAt]).toEqual([undefined, undefined])
      expect((await request('PATCH', `/menus/${doc.id}?draft=true&seen=${encodeURIComponent(doc.updatedAt)}`, { title: 'y' }, tokens.editor)).status).toBe(200)
    }
  })
  it('goes on after a server stopped in the middle of a save', async () => {
    const { request, tokens, menu, payload } = site
    const { id, updatedAt } = await menu('crash', [])
    const save = () => request('PATCH', `/menus/${id}?draft=true&seen=${encodeURIComponent(updatedAt)}`, { title: 'Next' }, tokens.editor)
    const stopped = (ago: number) => payload.db.updateOne({ collection: 'menus' as never, where: { id: { equals: id } }, data: { turn: Date.parse(updatedAt), turnAt: Date.now() - ago } })
    await stopped(5_000)
    expect((await save()).status).toBe(409)
    await stopped(61_000)
    expect((await save()).status).toBe(200)
  })
  it('lets someone try again after a save that failed', async () => {
    const { request, tokens, menu } = site
    const { id, updatedAt } = await menu('again', [])
    const save = (data: object) => request('PATCH', `/menus/${id}?seen=${encodeURIComponent(updatedAt)}`, data, tokens.editor)
    expect((await save({ title: '', _status: 'published' })).status).toBe(400)
    expect((await save({ title: 'Better' })).status).toBe(200)
  })
  it('takes a menu offline while its newest draft is half finished, and keeps that', async () => {
    const { request, tokens, menu, payload } = site
    const { id } = await menu('offline', [{ id: 'a', type: 'link', label: 'A', url: '/' }])
    const half = { layout: 'bar', collapseAt: 768, items: [{ id: 'b', type: 'link' }] }
    expect((await request('PATCH', `/menus/${id}?draft=true`, { title: '', definition: half }, tokens.editor)).status).toBe(200)
    expect((await request('PATCH', `/menus/${id}?draft=false`, { _status: 'draft' }, tokens.editor)).status).toBe(200)
    expect(await getMenu(payload, 'offline')).toBeNull()
    expect((await request('GET', `/menus/${id}?draft=true`, undefined, tokens.editor)).body.definition).toEqual(half)
  })
  it('refuses a draft that would lose entries when it is read', async () => {
    const link = (id: string, items?: object[]) => ({ id, type: 'link', label: id, url: '/', ...(items && { items }) })
    for (const items of [Array.from({ length: 301 }, (_, index) => link(`n${index}`)), [link('a', [link('b', [link('c', [link('d')])])])]]) {
      const { status, body } = await site.request('POST', '/menus?draft=true', { title: 'Large', definition: { layout: 'bar', collapseAt: 768, items }, _status: 'draft' }, site.tokens.editor)
      expect([status, body.errors[0].data.errors[0].message]).toEqual([400, 'A menu can have up to 300 entries, on up to three levels.'])
    }
  })
  it('stops two people from undoing each other’s work', async () => {
    const { request, tokens, menu } = site
    const { id, updatedAt } = await menu('both', [])
    const save = (title: string, seen: string) => request('PATCH', `/menus/${id}?draft=true&seen=${encodeURIComponent(seen)}`, { title }, tokens.editor)
    await new Promise((done) => setTimeout(done, 5))
    const first = await save('First', updatedAt)
    expect([first.status, (await save('Second', updatedAt)).status, (await save('Third', first.body.doc.updatedAt)).status]).toEqual([200, 409, 200])
  })
})

describe('options', () => {
  it('tells when something changed that visitors may see', async () => {
    const onChange = vi.fn()
    const { page, payload, menu, create } = await createSite({ onChange }, { folders: true })
    const count = async (work: () => Promise<unknown>) => { onChange.mockClear(); await work(); return onChange.mock.calls.length }
    const update = (collection: string, id: Id, data: object, more: object = {}) => payload.update({ collection, id, data, overrideAccess: true, ...more } as never)
    let made: { id: Id } = { id: 0 }
    expect(await count(async () => { made = await page('A', 'a', { _status: 'draft' }) })).toBe(0)
    expect(await count(() => update('pages', made.id, { title: 'B' }, { draft: true }))).toBe(0)
    expect(await count(() => update('pages', made.id, { _status: 'published' }))).toBe(1)
    expect(await count(() => update('pages', made.id, { _status: 'draft' }))).toBe(1)
    // Offline while there is a newer draft: then the hooks see a draft before and after.
    for (const [collection, id] of [['pages', made.id], ['menus', (await menu('n', [])).id]] as const) {
      await update(collection, id, { _status: 'published' })
      expect(await count(() => update(collection, id, { title: 'C' }, { draft: true }))).toBe(0)
      expect(await count(() => update(collection, id, { _status: 'draft' }))).toBe(1)
    }
    expect(await count(() => menu('m', []))).toBe(1)
    expect(await count(() => create('payload-folders', { name: 'F' }))).toBe(1)
    expect(await count(() => create('posts', { name: 'P' }))).toBe(0)
    expect(await count(() => payload.delete({ collection: 'pages', id: made.id, overrideAccess: true } as never))).toBe(1)
  })
  it('hears about the folders of the real page tree', async () => {
    const [onChange, warn] = [vi.fn(), vi.fn()]
    const { payload, create } = await createSite({ onChange }, { before: [pageTreePlugin({ collections: ['pages'] })], config: { onInit: ({ logger }) => { logger.warn = warn } } })
    const { id } = await create('payload-folders', { name: 'Services', pathSegment: 'services' })
    expect(onChange).toHaveBeenCalledTimes(1)
    await payload.update({ collection: 'payload-folders', id, data: { name: 'What we do' }, overrideAccess: true } as never)
    expect(onChange).toHaveBeenCalledTimes(2)
    await payload.delete({ collection: 'payload-folders', id, overrideAccess: true } as never)
    expect(onChange).toHaveBeenCalledTimes(3)
    expect(warn.mock.calls.filter(([entry]) => JSON.stringify(entry).includes('payload-menus'))).toEqual([])
  })
  it('lets a site rename, extend and protect the collection', async () => {
    const { payload, tokens, request } = await createSite({ slug: 'navigation', access: { manage: ({ req }) => req.user?.collection === 'customers' }, overrides: (collection) => ({ ...collection, fields: [...collection.fields, { name: 'note', type: 'text' }] }) })
    const { config } = payload.collections['navigation' as never] as unknown as { config: { admin: { components: { views: { edit: Record<string, unknown> } } } } }
    expect(Object.keys(config.admin.components.views.edit)).toEqual(expect.arrayContaining(['default', 'details']))
    expect([(await request('GET', '/navigation/pages', undefined, tokens.customer)).status, (await request('GET', '/navigation/pages', undefined, tokens.editor)).status]).toEqual([200, 403])
  })
  it('refuses a second collection of the same name', async () => {
    await expect(createSite({ slug: 'pages' })).rejects.toThrow('already a collection called "pages"')
  })
})
