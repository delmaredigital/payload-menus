// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import axe from 'axe-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Builder, type BuilderProps, type SaveResult } from '../../src/builder/Builder.js'
import type { Draft } from '../../src/builder/useDraft.js'
import type { MenuEntry } from '../../src/core/types.js'
import type { Looked, PageState } from '../../src/server/endpoints.js'

const page = (id: number, title: string, state: PageState['state'] = 'live'): PageState => ({ collection: 'pages', id, title, href: `/${title.toLowerCase()}`, state })
const all = [page(1, 'About'), page(2, 'Team'), page(3, 'Plans', 'draft'), page(4, 'Contact')]
const known: Looked = { pages: Object.fromEntries(all.map((one) => [`pages:${one.id}`, one])), folders: { 7: { name: 'Services', pages: [page(1, 'About')] } } }
const items: MenuEntry[] = [
  { id: 'about', type: 'page', page: { collection: 'pages', id: 1 }, items: [{ id: 'team', type: 'page', page: { collection: 'pages', id: 2 } }] },
  { id: 'plans', type: 'page', page: { collection: 'pages', id: 3 } },
  { id: 'shop', type: 'link', label: 'Shop', url: '/shop' },
]
const draft = (items: MenuEntry[]): Draft => ({ title: 'Main', key: 'main', definition: { layout: 'bar', collapseAt: 768, items } })
const ok = async (): Promise<SaveResult> => ({ ok: true })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const nav = () => within(screen.getByRole('navigation', { name: 'Entries' }))
const names = () => nav().getAllByRole('listitem').map((row) => row.querySelector('.pmb-item__name')!.textContent)
let user = userEvent.setup()
beforeEach(() => { user = userEvent.setup(); Element.prototype.scrollIntoView = () => {}; HTMLDialogElement.prototype.showModal = function () { this.open = true } })
afterEach(cleanup)

async function open(props: Partial<BuilderProps> = {}, entries = items) {
  const save = vi.fn<BuilderProps['save']>(props.save ?? ok)
  const publish = vi.fn<BuilderProps['publish']>(props.publish ?? ok)
  const look = vi.fn<BuilderProps['look']>(props.look ?? (async () => known))
  await act(async () => { render(<Builder initial={draft(entries)} published={false} changed search={async (text) => ({ pages: all.filter(({ title }) => title.toLowerCase().includes(text.toLowerCase())), more: false })} loadFolders={async () => [{ id: 7, name: 'Services', path: '', pages: 1 }]} collections={[{ slug: 'pages', label: 'Pages' }]} {...props} save={save} publish={publish} look={look} />) })
  return { save, publish, look }
}
const last = (save: Awaited<ReturnType<typeof open>>['save']) => save.mock.lastCall![0].definition.items

describe('Builder', () => {
  it('says what visitors don’t see, and why', async () => {
    await open()
    expect(nav().getByRole('button', { name: 'Plans Not published' })).toBeTruthy()
    await user.click(nav().getByRole('button', { name: 'Plans Not published' }))
    expect(screen.getByText('This page isn’t published. Visitors see this entry as soon as it is.')).toBeTruthy()
  })
  it('renames, saves by itself and undoes typing in one step', async () => {
    const { save } = await open()
    await user.click(nav().getByRole('button', { name: 'About' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Who we are')
    expect(names()[0]).toBe('Who we are')
    await waitFor(() => expect(last(save)[0]!.label).toBe('Who we are'), { timeout: 3000 })
    await screen.findByText('Saved')
    await user.click(button('Undo'))
    expect(names()[0]).toBe('About')
    await user.click(button('Redo'))
    expect(names()[0]).toBe('Who we are')
  })
  it('adds several pages at once, also under an entry', async () => {
    const { save } = await open()
    await user.click(nav().getByRole('button', { name: 'Shop' }))
    await user.click(button('Add entries under “Shop”'))
    await user.click(await screen.findByRole('checkbox', { name: /Contact/ }))
    await user.type(screen.getByRole('searchbox'), 'tea')
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /Contact/ })).toBeNull())
    await user.click(screen.getByRole('checkbox', { name: /Team/ }))
    await user.click(button('Add 2 pages'))
    expect(names()).toEqual(['About', 'Team', 'Plans', 'Shop', 'Contact', 'Team'])
    await waitFor(() => expect(last(save)[2]!.items).toMatchObject([{ type: 'page', page: { id: 4 } }, { page: { id: 2 } }]), { timeout: 3000 })
  })
  it('adds a folder, a link and a heading, and completes an address', async () => {
    await open({}, [])
    await user.click(button('Folder'))
    await user.click(await screen.findByRole('checkbox', { name: /Services/ }))
    await user.click(button('Add 1 folder'))
    await user.click(button('Add entries'))
    await user.click(button('Link'))
    await user.click(button('Add link'))
    expect(screen.getByText('This link needs an address.')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: 'Address' }), 'example.com')
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Example{Enter}')
    expect((screen.getByRole('textbox', { name: 'Address' }) as HTMLInputElement).value).toBe('https://example.com')
    await user.click(button('Add entries'))
    await user.click(button('Heading'))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'More{Enter}')
    expect(names()).toEqual(['Services', 'Example', 'More'])
    expect(nav().getByRole('button', { name: 'More Empty' })).toBeTruthy()
  })
  it('moves with the arrow keys, says where to, and keeps the focus', async () => {
    const { save } = await open()
    const grip = () => button('Move “Shop”')
    grip().focus()
    await user.keyboard('{ArrowUp}{ArrowRight}')
    expect(names()).toEqual(['About', 'Team', 'Shop', 'Plans'])
    expect(screen.getByText('Moved “Shop”. It is under “About”.')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(grip()))
    await waitFor(() => expect(last(save)[0]!.items!.map(({ id }) => id)).toEqual(['team', 'shop']), { timeout: 3000 })
  })
  it('changes nothing that would make the menu too large or too deep, and says why', async () => {
    const { save } = await open({}, Array.from({ length: 300 }, (_, index) => ({ id: `n${index}`, type: 'link', label: `L${index}`, url: '/' })))
    await user.click(nav().getByRole('button', { name: 'L0' }))
    await user.click(button('Duplicate'))
    expect(screen.getByText('Nothing was changed, because a menu can have up to 300 entries.')).toBeTruthy()
    expect(names()).toHaveLength(300)
    expect(save).not.toHaveBeenCalled()
  })
  it('doesn’t add pages under an entry that has moved too deep meanwhile', async () => {
    const link = (id: string, items?: MenuEntry[]): MenuEntry => ({ id, type: 'link', label: id, url: '/', ...(items && { items }) })
    await open({}, [link('A', [link('B'), link('C')])])
    await user.click(nav().getByRole('button', { name: 'C' }))
    await user.click(button('Add entries under “C”'))
    await user.click(await screen.findByRole('checkbox', { name: /Contact/ }))
    button('Move “C”').focus()
    await user.keyboard('{ArrowRight}')
    await user.click(button('Add 1 page'))
    expect(screen.getByText('Nothing was changed, because a menu has up to three levels.')).toBeTruthy()
    expect(names()).toEqual(['A', 'B', 'C'])
  })
  it('saves before it duplicates, and doesn’t duplicate what it couldn’t save', async () => {
    const done: string[] = []
    let works = true
    await open({ save: async ({ title }) => { done.push(`save ${title}`); return works ? { ok: true } : { ok: false, offline: true } }, onDuplicate: () => { done.push('duplicate') } })
    const duplicate = async () => { await user.click(button('More')); await user.click(screen.getByRole('menuitem', { name: 'Duplicate this menu' })) }
    await user.type(screen.getByRole('textbox', { name: 'Name of the menu' }), '2')
    await duplicate()
    await waitFor(() => expect(done).toEqual(['save Main2', 'duplicate']))
    works = false
    await user.type(screen.getByRole('textbox', { name: 'Name of the menu' }), '3')
    await duplicate()
    await screen.findByText(/Not saved/)
    expect(done).toEqual(['save Main2', 'duplicate', 'save Main23'])
  })
  it('removes an entry with what is under it, and brings it back', async () => {
    await open()
    await user.click(nav().getByRole('button', { name: 'About' }))
    await user.click(button('Remove from the menu'))
    expect(names()).toEqual(['Plans', 'Shop'])
    await user.click(within(screen.getByText('Removed “About” and 1 entry under it.').parentElement!).getByRole('button', { name: 'Undo' }))
    expect(names()).toEqual(['About', 'Team', 'Plans', 'Shop'])
  })
  it('publishes only a menu that is complete, and shows the way to what is missing', async () => {
    const { publish } = await open({}, [{ id: 'x', type: 'link', label: 'Shop' }])
    await user.click(button('Publish'))
    expect(publish).not.toHaveBeenCalled()
    await user.click(within(screen.getByRole('list', { name: 'Fix these before publishing' })).getByRole('button', { name: 'Shop' }))
    await user.type(screen.getByRole('textbox', { name: 'Address' }), '/shop')
    await user.click(button('Publish'))
    await screen.findByText('Your menu is live.')
    expect(publish.mock.lastCall![0].definition.items).toEqual([{ id: 'x', type: 'link', label: 'Shop', url: '/shop' }])
    expect((button('Published') as HTMLButtonElement).disabled).toBe(true)
  })
  it('says why it couldn’t save', async () => {
    const results: SaveResult[] = [{ ok: false, taken: true }, { ok: false, offline: true }, { ok: false, conflict: true }]
    await open({ save: async () => results.shift()! })
    await user.type(screen.getByRole('textbox', { name: 'Key' }), '2')
    await user.tab()
    await screen.findByText(/Not saved\. Another menu already has this key\./, {}, { timeout: 3000 })
    await user.click(button('Try again'))
    await screen.findByText(/Not saved\. The server couldn’t be reached\./)
    await user.click(button('Try again'))
    await screen.findByText(/Someone else changed this menu/)
  })
  describe('where it shows', () => {
    const settings = { menus: [{ key: 'header', title: 'Header' }, { key: 'footer', title: 'Footer' }], block: true }
    const where = () => screen.getByRole('combobox', { name: 'Where it shows' }) as HTMLSelectElement
    const holder = { id: 9, title: 'Old one', free: true, published: true }
    it('says which menu it replaces, and hides the key of a place', async () => {
      const { save, publish } = await open({ id: 1, settings, lookAtPlaces: async () => ({ keys: ['main', 'header'], places: { header: holder } }) })
      expect([...where().options].map(({ text }) => text)).toEqual(['Header', 'Footer', 'Only where you add it (Menu block or code)'])
      expect(where().value).toBe('')
      await user.selectOptions(where(), 'header')
      screen.getByText('Replaces “Old one” when you publish. “Old one” is kept, and then only shows where you add it.')
      expect(screen.queryByRole('textbox', { name: 'Key' })).toBeNull()
      await waitFor(() => expect(save.mock.lastCall![0].key).toBe('header'), { timeout: 3000 })
      await user.selectOptions(where(), '')
      expect((screen.getByRole('textbox', { name: 'Key' }) as HTMLInputElement).value).toBe('main')
      await user.selectOptions(where(), 'footer')
      expect(screen.queryByText(/Replaces/)).toBeNull()
      await user.click(button('Publish'))
      await waitFor(() => expect(publish.mock.lastCall![0].key).toBe('footer'))
    })
    it('says that a place becomes empty, and finds a free key', async () => {
      const { save } = await open({ id: 9, settings, published: true, changed: false, initial: { ...draft(items), title: 'Header', key: 'header' }, lookAtPlaces: async () => ({ keys: ['header', 'header-2'], places: { header: holder } }) })
      await user.selectOptions(where(), '')
      screen.getByText('When you publish, the place “Header” is empty until you choose another menu for it.')
      await waitFor(() => expect(save.mock.lastCall![0].key).toBe('header-3'), { timeout: 3000 })
    })
    it('doesn’t take a half typed key for a place', async () => {
      const { save } = await open({ settings, lookAtPlaces: async () => ({ keys: [], places: {} }) })
      const key = screen.getByRole('textbox', { name: 'Key' })
      await user.clear(key)
      await user.type(key, 'Header')
      expect(where().value).toBe('')
      await user.type(key, ' 2')
      await user.tab()
      await waitFor(() => expect(save.mock.lastCall![0].key).toBe('header-2'), { timeout: 3000 })
    })
    it('says when it doesn’t know, or when someone may not replace a menu', async () => {
      await open({ settings, lookAtPlaces: async () => undefined })
      await user.selectOptions(where(), 'header')
      screen.getByText(/couldn’t be looked up\. If there is one/)
      cleanup()
      await open({ settings, lookAtPlaces: async () => ({ keys: [], places: { header: { id: 9, free: false, published: true } } }) })
      await user.selectOptions(where(), 'header')
      screen.getByText(/you may not change that one/)
    })
    it('asks nothing on a site without places', async () => {
      await open()
      expect(screen.queryByRole('combobox', { name: 'Where it shows' })).toBeNull()
      screen.getByRole('textbox', { name: 'Key' })
    })
  })
  it('edits each language, and shows what visitors read without a translation', async () => {
    const { save, look } = await open({ locales: [{ code: 'en', label: 'English' }, { code: 'de', label: 'Deutsch' }], defaultLocale: 'en' })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Language you’re editing' }), 'de')
    await waitFor(() => expect(look.mock.lastCall![1]).toBe('de'))
    await user.click(nav().getByRole('button', { name: 'Shop' }))
    const name = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement
    expect([name.value, name.placeholder]).toEqual(['', 'Shop'])
    await user.type(name, 'Laden')
    await waitFor(() => expect(last(save)[2]!.label).toEqual({ en: 'Shop', de: 'Laden' }), { timeout: 3000 })
  })
  it('adds a language switch on a site with several languages, and says when visitors can’t see one', async () => {
    const locales = { locales: [{ code: 'en', label: 'English' }, { code: 'de', label: 'Deutsch' }], defaultLocale: 'en' }
    const { save } = await open({ ...locales, look: async () => ({ ...known, languages: [{ code: 'en', name: 'English', href: '#' }, { code: 'de', name: 'Deutsch', href: '#' }] }) }, [])
    await user.click(button('Languages'))
    await user.click(button('Add language switch'))
    expect(names()).toEqual(['Language switch'])
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).placeholder).toBe('English')
    await waitFor(() => expect(last(save)).toMatchObject([{ type: 'languages' }]), { timeout: 3000 })
    cleanup()
    // One language: nothing to add, and one that is there already is marked.
    await open({}, [])
    expect(screen.queryByRole('button', { name: 'Languages' })).toBeNull()
    cleanup()
    await open({}, [{ id: 'l', type: 'languages' }])
    expect(nav().getByRole('button', { name: 'Language switch One language' })).toBeTruthy()
  })
  it('keeps the last known pages when they can’t be looked up, and says so', async () => {
    await open({ look: async () => undefined })
    expect(screen.getByText(/couldn’t be looked up/)).toBeTruthy()
    expect(nav().queryByText('Not found')).toBeNull()
  })
  it('lets someone without the right only look', async () => {
    const { save } = await open({ readOnly: true })
    await user.click(nav().getByRole('button', { name: 'Shop' }))
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).matches(':disabled')).toBe(true)
    expect([/^Move “/, 'Add entries', 'Publish', 'Undo'].map((name) => screen.queryAllByRole('button', { name }).length)).toEqual([0, 0, 0, 0])
    expect(save).not.toHaveBeenCalled()
  })
  it('has no accessibility problems', async () => {
    await open()
    const check = async () => (await axe.run(document.querySelector('.pmb')!, { iframes: false, rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })).violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html.slice(0, 200))])
    expect(await check()).toEqual([])
    await user.click(nav().getByRole('button', { name: 'About' }))
    expect(await check()).toEqual([])
    await user.click(button('Add entries'))
    await screen.findByRole('checkbox', { name: /Contact/ })
    expect(await check()).toEqual([])
  })
})
