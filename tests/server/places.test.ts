import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMenu } from '../../src/index.js'
import { PlaceCell } from '../../src/rsc/index.js'
import { createSite, type Id } from './fixture.js'

const link = (label: string) => ({ layout: 'bar', collapseAt: 768, items: [{ id: 'a', type: 'link', label, url: '/' }] })
const broken = { layout: 'bar', collapseAt: 768, items: [{ id: 'a', type: 'link' }] }
const places = [{ key: 'header', title: 'Header' }, { key: 'footer', title: 'Footer' }]

describe('places', () => {
  const onChange = vi.fn()
  let site: Awaited<ReturnType<typeof createSite>>
  beforeAll(async () => { site = await createSite({ menus: places, onChange }) })
  beforeEach(async () => { await site.payload.delete({ collection: 'menus', where: { id: { exists: true } }, overrideAccess: true } as never); onChange.mockClear() })

  const shown = async (place = 'header') => (await getMenu(site.payload, place))?.items[0]?.label
  const call = (method: string, path: string, body?: object) => site.request(method, `/menus${path}`, body, site.tokens.editor)
  const draftOf = async (id: Id) => (await call('GET', `/${id}?draft=true&depth=0`)).body
  const make = async (title: string, more: object = {}) => (await call('POST', '?draft=true&depth=0', { title, definition: link(title), _status: 'draft', ...more })).body.doc
  const save = (id: Id, data: object, seen?: string) => call('PATCH', `/${id}?draft=true&depth=0${seen ? `&seen=${encodeURIComponent(seen)}` : ''}`, { ...data, _status: 'draft' })
  const publish = (id: Id, data: object = {}, seen?: string) => call('PATCH', `/${id}?draft=false&depth=0${seen ? `&seen=${encodeURIComponent(seen)}` : ''}`, { ...data, _status: 'published' })
  const live = async (title: string, key: string) => { const { id } = await make(title, { key }); await publish(id); return id as Id }

  it('changes what visitors see only when the new menu is published', async () => {
    const old = await live('Old', 'header')
    const fresh = await make('Fresh')
    expect((await save(fresh.id, { key: 'header' })).status).toBe(200)
    expect([(await draftOf(fresh.id)).key, await shown()]).toEqual(['header', 'Old'])
    expect((await call('GET', '/places')).body.places).toEqual({ header: { id: old, title: 'Old', free: true, published: true } })
    onChange.mockClear()
    const done = await publish(fresh.id, { key: 'header' })
    expect([done.status, done.body.doc.key, await shown()]).toEqual([200, 'header', 'Fresh'])
    expect(onChange).toHaveBeenCalled()
    expect((await draftOf(fresh.id)).key).toBe('header')
    expect(await shown('old')).toBe('Old')
    expect(await draftOf(old)).toMatchObject({ key: 'old', title: 'Old', _status: 'published' })
    // And back again, from what the builder has after the last one.
    expect((await publish(old, { key: 'header' })).status).toBe(200)
    expect([await shown(), await shown('fresh')]).toEqual(['Old', 'Fresh'])
  })
  it('creates a menu for a place that another one has', async () => {
    await live('Old', 'header')
    const fresh = await make('Fresh', { key: 'header' })
    expect([fresh.key, (await draftOf(fresh.id)).key, await shown()]).toEqual(['header', 'header', 'Old'])
    await publish(fresh.id)
    expect(await shown()).toBe('Fresh')
    await call('POST', '?depth=0', { title: 'At once', key: 'header', definition: link('At once'), _status: 'published' })
    expect([await shown(), await shown('fresh')]).toEqual(['At once', 'Fresh'])
  })
  it('puts no menu in a place because of its name', async () => {
    expect([(await make('Header')).key, (await make('Header', { key: 'header' })).key]).toEqual(['header-2', 'header'])
  })
  it('leaves everything as it was when publishing fails', async () => {
    const old = await live('Old', 'header')
    const fresh = await make('Fresh', { key: 'header', definition: broken })
    expect((await publish(fresh.id)).status).toBe(400)
    expect([await shown(), (await draftOf(old)).key]).toEqual(['Old', 'header'])
    await expect(site.payload.update({ collection: 'menus', id: fresh.id, data: { _status: 'published' }, overrideAccess: true } as never)).rejects.toThrow()
    expect([await shown(), (await draftOf(old)).key]).toEqual(['Old', 'header'])
  })
  it('keeps the unpublished changes of the menu that was there', async () => {
    const old = await live('Old', 'header')
    await save(old, { title: 'Old, newer', definition: link('Not yet') })
    const fresh = await make('Fresh', { key: 'header' })
    await publish(fresh.id)
    expect(await draftOf(old)).toMatchObject({ title: 'Old, newer', definition: link('Not yet'), key: 'old', _status: 'draft' })
    expect(await shown('old')).toBe('Old')
  })
  it('tells a builder that has the other menu open, and lets this one go on', async () => {
    const old = await live('Old', 'header')
    const { updatedAt } = await draftOf(old)
    const fresh = await make('Fresh', { key: 'header' })
    await new Promise((done) => setTimeout(done, 5))
    const done = await publish(fresh.id, {}, fresh.updatedAt)
    expect(done.status).toBe(200)
    expect((await save(old, { key: 'header', title: 'x' }, updatedAt)).status).toBe(409)
    expect((await save(fresh.id, { title: 'Fresher' }, done.body.doc.updatedAt)).status).toBe(200)
  })
  it('moves from one place to another that is taken', async () => {
    await live('Top', 'header')
    const bottom = await live('Bottom', 'footer')
    await publish(bottom, { key: 'header' })
    expect([await shown(), await shown('footer'), await shown('top')]).toEqual(['Bottom', undefined, 'Top'])
  })
  it('takes nothing from another menu when one goes offline', async () => {
    const old = await live('Old', 'header')
    const other = await live('Other', 'other')
    await save(other, { key: 'header' })
    expect((await call('PATCH', `/${other}?draft=false`, { _status: 'draft' })).status).toBe(200)
    expect([await shown(), await shown('other')]).toEqual(['Old', undefined])
    // One that is offline still has its place, until another one is published there.
    expect((await call('PATCH', `/${old}?draft=false`, { _status: 'draft' })).status).toBe(200)
    expect((await call('GET', '/places')).body.places.header).toMatchObject({ id: old, published: false })
    await publish(other, { key: 'header' })
    expect(await shown()).toBe('Other')
  })
  it('brings back an older version that had the place', async () => {
    const old = await live('Old', 'header')
    await publish(old, { title: 'Old, newer' })
    await publish((await make('Fresh', { key: 'header' })).id)
    const { docs } = (await call('GET', `/versions?where[parent][equals]=${old}&limit=50`)).body
    const before = docs.find(({ version }: any) => version._status === 'published' && version.title === 'Old' && version.key === 'header')
    expect((await call('POST', `/versions/${before.id}`)).status).toBe(200)
    expect([await shown(), await shown('fresh')]).toEqual(['Old', 'Fresh'])
  })
  it('changes nothing for visitors when an older version comes back as a draft', async () => {
    const old = await live('Old', 'header')
    await publish(old, { title: 'Old, newer' })
    await publish((await make('Fresh', { key: 'header' })).id)
    const { docs } = (await call('GET', `/versions?where[parent][equals]=${old}&limit=50`)).body
    const before = docs.find(({ version }: any) => version._status === 'published' && version.key === 'header')
    expect((await call('POST', `/versions/${before.id}?draft=true`)).status).toBe(200)
    expect([await shown(), await shown('old-newer'), (await draftOf(old)).key]).toEqual(['Fresh', 'Old', 'header'])
  })
  it('says in the list where each menu shows', async () => {
    const say = (rowData?: object, language = 'en') => PlaceCell({ rowData, payload: site.payload, i18n: { language, translations: {} } } as never)
    const old = await live('Old', 'header')
    const fresh = await make('Fresh', { key: 'header' })
    expect(await Promise.all([say({ id: old, key: 'header' }), say(fresh), say({ id: old, key: 'old' }), say(await make('Else')), say(fresh, 'de'), say()]))
      .toEqual(['Header', 'Header, once you publish it', 'Header, until you publish your changes', 'Only where you add it', 'Header, sobald Sie es veröffentlichen', null])
  })
  it('still refuses a key that isn’t a place', async () => {
    await live('One', 'one')
    const two = await make('Two')
    for (const attempt of [save, publish]) expect((await attempt(two.id, { key: 'one' })).body.errors[0].data.errors[0]).toMatchObject({ path: 'key', message: 'Another menu already has this key.' })
  })
  it('ends with one menu in the place when two are published at once', async () => {
    for (let round = 0; round < 4; round++) {
      await live(`Old ${round}`, 'header')
      const [a, b] = [await make(`A ${round}`, { key: 'header' }), await make(`B ${round}`, { key: 'header' })]
      const both = await Promise.all([publish(a.id), publish(b.id)])
      expect(both.some(({ status }) => status === 200)).toBe(true)
      expect([`A ${round}`, `B ${round}`]).toContain(await shown())
      // Whoever was told it didn't work can try again.
      for (const [index, { status }] of both.entries()) if (status !== 200) expect((await publish([a, b][index].id, { key: 'header' })).status).toBe(200)
      expect([`A ${round}`, `B ${round}`]).toContain(await shown())
    }
  })
})

it('asks again when another menu got the place in the meantime', async () => {
  let meanwhile: (() => Promise<unknown>) | undefined
  const site = await createSite({ menus: places, overrides: (collection) => ({
    ...collection, fields: [...collection.fields, { name: 'locked', type: 'checkbox' }], access: { ...collection.access, update: ({ req }) => Boolean(req.user) && { locked: { not_equals: true } } },
    hooks: { ...collection.hooks, beforeChange: [...(collection.hooks?.beforeChange ?? []), async ({ data }) => { const work = meanwhile; if (data.title === 'Mine') { meanwhile = undefined; await work?.() } return data }] },
  }) })
  const { payload, create, menu, request, tokens } = site
  const open = await menu('header', link('Open').items)
  const { id } = await create('menus', { title: 'Mine', definition: link('Mine'), _status: 'draft' })
  // Between the check and the save, the place goes to a menu this person may not change.
  meanwhile = async () => {
    await payload.db.updateOne({ collection: 'menus' as never, where: { id: { equals: open.id } }, data: { key: 'open' } })
    await payload.db.create({ collection: 'menus' as never, data: { title: 'Boss', key: 'header', locked: true, definition: link('Boss'), _status: 'published' } as never })
  }
  const refused = await request('PATCH', `/menus/${id}`, { title: 'Mine', key: 'header', _status: 'published' }, tokens.editor)
  expect([refused.status, refused.body.errors[0].data.errors[0].path]).toEqual([400, 'key'])
  expect((await getMenu(payload, 'header'))!.items[0]!.label).toBe('Boss')
})
it('tells nobody about menus they may not see', async () => {
  const site = await createSite({ menus: places, overrides: (collection) => ({ ...collection, fields: [...collection.fields, { name: 'secret', type: 'checkbox' }], access: { ...collection.access, read: ({ req }) => Boolean(req.user) && { secret: { not_equals: true } } } }) })
  await site.menu('header', [], { secret: true, title: 'Project Falcon' })
  await site.menu('project-falcon', [], { secret: true, title: 'Another' })
  await site.menu('plain', [])
  const { body } = await site.request('GET', '/menus/places', undefined, site.tokens.editor)
  expect(body.keys).toEqual(['plain'])
  expect(body.places.header).toMatchObject({ free: false })
  expect(JSON.stringify(body)).not.toMatch(/falcon/i)
})
it('lets nobody replace a menu they may not change', async () => {
  const site = await createSite({ menus: places, overrides: (collection) => ({ ...collection, fields: [...collection.fields, { name: 'locked', type: 'checkbox' }], access: { ...collection.access, update: ({ req }) => Boolean(req.user) && { locked: { not_equals: true } } } }) })
  const { payload, menu, request, tokens } = site
  await menu('header', link('Boss').items, { locked: true, title: 'Secret plans' })
  const { body: { doc } } = await request('POST', '/menus?draft=true', { title: 'Mine', key: 'header', definition: link('Mine'), _status: 'draft' }, tokens.editor)
  const look = (await request('GET', '/menus/places', undefined, tokens.editor)).body
  expect(look.places.header).toMatchObject({ free: false })
  expect(JSON.stringify(look)).not.toContain('Secret plans')
  for (const [method, path] of [['PATCH', `/menus/${doc.id}`], ['POST', '/menus']] as const) {
    const refused = await request(method, path, { title: 'Mine', key: 'header', definition: link('Mine'), _status: 'published' }, tokens.editor)
    expect([refused.status, refused.body.errors[0].data.errors[0].path]).toEqual([400, 'key'])
  }
  expect((await getMenu(payload, 'header'))!.items[0]!.label).toBe('Boss')
  expect((await request('GET', '/menus/places')).status).toBe(401)
  expect((await request('GET', '/menus/places', undefined, tokens.customer)).status).toBe(403)
})
