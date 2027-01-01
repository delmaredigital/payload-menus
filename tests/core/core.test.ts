import { describe, expect, it } from 'vitest'
import { assemble, type Found } from '../../src/core/assemble.js'
import { completeURL, pathOf, readDefinition, safeHref, textIn, toKey, validateDefinition, withText, type MenuDefinition, type MenuEntry } from '../../src/core/index.js'

const menu = (items: MenuEntry[]): MenuDefinition => ({ layout: 'bar', collapseAt: 768, items })
const found: Found = {
  pages: { 'pages:1': { collection: 'pages', id: 1, title: 'About', href: '/about' }, 'pages:2': { collection: 'pages', id: 2, title: 'Team', href: '/about/team' }, 'pages:3': { collection: 'pages', id: 3, title: 'No address' } },
  folders: { 7: { name: 'Services', pages: [{ collection: 'pages', id: 1, title: 'About', href: '/about' }, { collection: 'pages', id: 2, title: 'Team', href: '/about/team' }, { collection: 'pages', id: 4, title: '', href: '/x' }] }, 8: { name: 'Nothing here', pages: [] } },
}
const show = (items: MenuEntry[], options: { locale?: string; fallback?: string } = {}) => assemble(menu(items), found, { key: 'main', ...options }).items
const page = (id: string, ref: number, more: Partial<MenuEntry> = {}): MenuEntry => ({ id, type: 'page', page: { collection: 'pages', id: ref }, ...more })

describe('assemble', () => {
  it('takes the name and address of a page, unless the entry has its own name', () => {
    expect(show([page('a', 1), page('b', 2, { label: 'People' })])).toEqual([{ id: 'a', label: 'About', href: '/about' }, { id: 'b', label: 'People', href: '/about/team' }])
  })
  it('leaves out what visitors can’t open, with everything under it', () => {
    expect(show([page('a', 99, { label: 'Secret', items: [page('b', 1)] }), page('c', 3)])).toEqual([])
  })
  it('leaves out a heading once nothing is left under it', () => {
    expect(show([{ id: 'h', type: 'heading', label: 'More', items: [page('a', 99)] }])).toEqual([])
    expect(show([{ id: 'h', type: 'heading', label: 'More', items: [page('a', 1)] }])[0]!.items).toHaveLength(1)
  })
  it('lists the pages of a folder, without the one its name links to', () => {
    expect(show([{ id: 'f', type: 'folder', folder: 7 }])).toEqual([{ id: 'f', label: 'Services', items: [{ id: 'f:pages-1', label: 'About', href: '/about' }, { id: 'f:pages-2', label: 'Team', href: '/about/team' }] }])
    expect(show([{ id: 'f', type: 'folder', folder: 7, page: { collection: 'pages', id: 1 } }])).toEqual([{ id: 'f', label: 'Services', href: '/about', items: [{ id: 'f:pages-2', label: 'Team', href: '/about/team' }] }])
    expect(show([{ id: 'f', type: 'folder', folder: 8 }, { id: 'g', type: 'folder', folder: 9 }])).toEqual([])
  })
  it('prefers the page’s own name to a label in another language', () => {
    const entry = page('a', 1, { label: { en: 'Who we are' } })
    expect(show([entry], { locale: 'en', fallback: 'en' })[0]!.label).toBe('Who we are')
    expect(show([entry], { locale: 'de', fallback: 'en' })[0]!.label).toBe('About')
    expect(show([{ id: 'l', type: 'link', label: { en: 'Shop' }, url: { en: '/shop' } }], { locale: 'de', fallback: 'en' })).toEqual([{ id: 'l', label: 'Shop', href: '/shop' }])
  })
  it('never links to a script, whatever is stored', () => {
    expect(show([{ id: 'l', type: 'link', label: 'Click', url: 'java\nscript:alert(1)' }])).toEqual([])
  })
  it('switches the language of the open page, where there is a choice', () => {
    const languages = [{ code: 'en', name: 'English', href: '/en/team' }, { code: 'de', name: 'Deutsch', href: '/de/team' }, { code: 'fr', name: 'Français' }]
    const switches = (entry: Partial<MenuEntry>, locale: string, list: Found['languages'] = languages) => assemble(menu([{ id: 'l', type: 'languages', ...entry }]), { ...found, languages: list }, { key: 'main', locale, fallback: 'en' }).items
    // The page isn't published in French, so French isn't there.
    expect(switches({}, 'de')).toEqual([{ id: 'l', label: 'Deutsch', items: [{ id: 'l:en', label: 'English', href: '/en/team', lang: 'en' }, { id: 'l:de', label: 'Deutsch', href: '/de/team', lang: 'de' }] }])
    expect(switches({ label: { en: 'Language' }, button: true }, 'en')[0]).toMatchObject({ label: 'Language', button: true })
    expect(switches({ label: { en: 'Language' } }, 'de')[0]!.label).toBe('Deutsch')
    // One language is no choice, and neither is a page nobody told it about.
    expect([switches({}, 'en', languages.slice(1)), show([{ id: 'l', type: 'languages' }]), switches({}, 'en', [...languages.slice(0, 1), { code: 'x', name: 'Bad', href: 'javascript:alert(1)' }])]).toEqual([[], [], []])
  })
})

describe('addresses', () => {
  it.each(['https://example.com', '/about', '#team', '?q=1', 'mailto:a@example.com', 'tel:+123', 'about/us', '//cdn.example.com'])('takes %s', (url) => expect(safeHref(url)).toBe(url))
  it.each(['javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,x', 'vbscript:x', '', '  ', undefined, 7])('refuses %s', (url) => expect(safeHref(url)).toBeUndefined())
  it('completes what someone probably meant', () => {
    expect(['example.com', 'www.example.xyz/a', 'me@example.com', '/about', 'about.html', 'https://a.b'].map(completeURL)).toEqual(['https://example.com', 'https://www.example.xyz/a', 'mailto:me@example.com', '/about', 'about.html', 'https://a.b'])
  })
  it('compares pages, not spellings', () => {
    expect(['/about/', '/about?x=1#y', '/', '/%C3%BCber', 'https://a.b/about', '//a.b', undefined].map(pathOf)).toEqual(['/about', '/about', '/', '/über', undefined, undefined, undefined])
  })
})

describe('readDefinition', () => {
  it('keeps a language switch, with nothing under it', () => {
    expect(readDefinition(menu([{ id: 'l', type: 'languages', label: 'Lang', url: '/x', items: [{ id: 'x', type: 'link', label: 'X', url: '/x' }] } as MenuEntry])).items).toEqual([{ id: 'l', type: 'languages', label: 'Lang' }])
    expect(validateDefinition(menu([{ id: 'h', type: 'heading', label: 'H', items: [{ id: 'g', type: 'heading', label: 'G', items: [{ id: 'l', type: 'languages' }] }] }])).map(({ id }) => id)).toEqual(['l'])
  })
  it('makes a menu of anything', () => {
    for (const junk of [undefined, null, 'x', 7, [], {}, { items: 'x' }, { items: [null, 7, {}, { id: 'a' }, { id: 'a', type: 'nothing' }, { id: '<b>', type: 'link' }] }]) expect(readDefinition(junk)).toEqual({ layout: 'bar', collapseAt: 768, items: [] })
    expect(readDefinition({ layout: 'zigzag', collapseAt: -4, items: [] })).toEqual({ layout: 'bar', collapseAt: 768, items: [] })
  })
  it('keeps the first of two entries with one id, and nothing below three levels', () => {
    const deep = { id: 'a', type: 'heading', label: 'a', items: [{ id: 'b', type: 'heading', label: 'b', items: [{ id: 'c', type: 'heading', label: 'c', items: [{ id: 'd', type: 'link' }] }] }] }
    expect(readDefinition({ items: [deep, { id: 'b', type: 'link' }] }).items).toEqual([{ id: 'a', type: 'heading', label: 'a', items: [{ id: 'b', type: 'heading', label: 'b', items: [{ id: 'c', type: 'heading', label: 'c' }] }] }])
  })
  it('gives back what the builder saves', () => {
    const definition = menu([{ id: 'a', type: 'folder', folder: 7, page: { collection: 'pages', id: 'x1' }, showOn: 'phone' }, { id: 'b', type: 'link', label: { en: 'A', de: 'B' }, url: '/a', newTab: true, button: true, description: 'C', items: [page('c', 1)] }])
    expect(readDefinition(JSON.parse(JSON.stringify(definition)))).toEqual(definition)
    expect(validateDefinition(definition)).toEqual([])
  })
})

describe('validateDefinition', () => {
  const problems = (items: unknown[]) => validateDefinition({ layout: 'bar', collapseAt: 768, items }).map(({ id, text }) => [id, text])
  it('says what is missing, and where', () => {
    expect(problems([{ id: 'a', type: 'link' }, { id: 'b', type: 'link', label: 'B', url: 'javascript:x' }, { id: 'c', type: 'page' }, { id: 'd', type: 'folder' }, { id: 'e', type: 'heading' }])).toEqual([
      ['a', 'This entry needs a name.'], ['a', 'This link needs an address.'], ['b', 'This address can’t be used. Start it with https://, /, #, mailto: or tel:.'], ['c', 'Choose a page for this entry.'], ['d', 'Choose a folder for this entry.'], ['e', 'This entry needs a name.'],
    ])
  })
  it('refuses what would be lost, and too much of it', () => {
    expect(problems([{ id: 'a', type: 'unknown' }])).toEqual([[undefined, 'This menu can’t be read.']])
    expect(validateDefinition(null)).toHaveLength(1)
    expect(problems(Array.from({ length: 301 }, (_, index) => ({ id: `n${index}`, type: 'link', label: 'x', url: '/' })))).toEqual([[undefined, 'A menu can have up to 300 entries.']])
  })
})

describe('texts', () => {
  it('keeps a text plain on a site with one language', () => {
    expect([withText('A', 'B'), withText('A', ''), textIn('A', 'de')]).toEqual(['B', undefined, 'A'])
  })
  it('puts a plain text into the site’s language once there are several', () => {
    expect(withText('Shop', 'Laden', 'de', 'en')).toEqual({ en: 'Shop', de: 'Laden' })
    expect(withText({ en: 'Shop', de: 'Laden' }, '', 'de', 'en')).toEqual({ en: 'Shop' })
    expect(withText({ de: 'Laden' }, '', 'de', 'en')).toBeUndefined()
    expect(textIn({ de: 'Laden' }, 'de-AT')).toBe('Laden')
  })
  it('makes keys', () => expect(['Main menu', 'Fußzeile & Über uns', '  --  ', 'Menü 2'].map(toKey)).toEqual(['main-menu', 'fusszeile-uber-uns', '', 'menu-2']))
})
