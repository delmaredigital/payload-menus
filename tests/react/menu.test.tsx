// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import axe from 'axe-core'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Menu as MenuData } from '../../src/core/types.js'
import { Menu } from '../../src/react/index.js'

const menu: MenuData = { key: 'main', layout: 'bar', collapseAt: 768, items: [
  { id: 'home', label: 'Home', href: '/', showOn: 'phone' },
  { id: 'services', label: 'Services', href: '/services', items: [{ id: 'design', label: 'Design', href: '/services/design', description: 'Logos and more' }, { id: 'web', label: 'Web', href: '/services/web' }] },
  { id: 'about', label: 'About', items: [{ id: 'team', label: 'Team', href: '/team' }, { id: 'more', label: 'More', items: [{ id: 'jobs', label: 'Jobs', href: '/jobs' }] }] },
  { id: 'shop', label: 'Shop', href: 'https://example.com', newTab: true, button: true },
] }
const button = (name: string) => screen.getByRole('button', { name })
/** jsdom knows no screen widths, so the button for phones is hidden there, and has no name. */
const phoneButton = (name = 'Menu') => [...document.querySelectorAll<HTMLElement>('.pm__open')].find(({ textContent }) => textContent === name)!
let user = userEvent.setup()
beforeEach(() => {
  user = userEvent.setup()
  // jsdom has no dialogs that open.
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')) }
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('Menu', () => {
  it('has every link in the page from the server, also those in dropdowns', () => {
    const html = renderToString(<Menu menu={menu} />)
    for (const href of ['/services', '/services/design', '/team', '/jobs', 'https://example.com']) expect(html).toContain(`href="${href}"`)
    expect(html).toContain('target="_blank" rel="noopener noreferrer"')
  })
  it('names the language of each link to the page in another language', () => {
    const languages: MenuData = { key: 'main', layout: 'bar', collapseAt: 768, items: [{ id: 'l', label: 'English', items: [{ id: 'l:en', label: 'English', href: '/team', lang: 'en' }, { id: 'l:de', label: 'Deutsch', href: '/de/team', lang: 'de' }] }] }
    const html = renderToString(<Menu menu={languages} current="/de/team" />)
    expect(html).toContain('href="/de/team" class="pm__link" data-entry="l:de" aria-current="page" hrefLang="de" lang="de"')
    expect(html).toContain('hrefLang="en" lang="en"')
  })
  it('shows nothing without a menu', () => {
    const { container } = render(<><Menu menu={null} /><Menu menu={{ ...menu, items: [] }} /></>)
    expect(container.innerHTML).toBe('')
  })
  it('opens one dropdown at a time, and closes with Escape, a click elsewhere, and leaving', async () => {
    render(<><Menu menu={menu} label="Main" /><p>Page</p></>)
    const [services, about] = [button('More under Services'), button('About')]
    await user.click(services)
    expect(services.getAttribute('aria-expanded')).toBe('true')
    await user.click(about)
    expect([services, about].map((one) => one.getAttribute('aria-expanded'))).toEqual(['false', 'true'])
    screen.getByRole('link', { name: 'Team' }).focus()
    await user.keyboard('{Escape}')
    expect(about.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(about)
    await user.click(about)
    await user.click(screen.getByText('Page'))
    expect(about.getAttribute('aria-expanded')).toBe('false')
    await user.click(about)
    screen.getByRole('link', { name: 'Jobs' }).focus()
    await user.tab()
    expect(about.getAttribute('aria-expanded')).toBe('false')
  })
  it('opens under the mouse, and a click then keeps it open', async () => {
    render(<Menu menu={menu} />)
    const about = button('About')
    const entry = about.closest('li')!
    fireEvent.pointerEnter(entry, { pointerType: 'mouse' })
    expect(about.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(about)
    fireEvent.pointerLeave(entry, { pointerType: 'mouse' })
    await new Promise((done) => setTimeout(done, 250))
    expect(about.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(about)
    expect(about.getAttribute('aria-expanded')).toBe('false')
    fireEvent.pointerEnter(entry, { pointerType: 'mouse' })
    fireEvent.pointerLeave(entry, { pointerType: 'mouse' })
    await waitFor(() => expect(about.getAttribute('aria-expanded')).toBe('false'))
  })
  it('marks the open page and what it is under, also in the phone menu', async () => {
    render(<Menu menu={menu} current="/services/design/?from=mail" />)
    expect(document.querySelectorAll('[aria-current=page]')).toHaveLength(1)
    expect(button('More under Services').closest('li')!.dataset.inside).toBe('true')
    await user.click(phoneButton())
    const drawer = within(screen.getByRole('dialog'))
    expect(drawer.getByRole('link', { name: /Design/ }).getAttribute('aria-current')).toBe('page')
    expect(drawer.getByRole('button', { name: 'More under Services' }).getAttribute('aria-expanded')).toBe('true')
    expect(drawer.getByRole('button', { name: 'About' }).getAttribute('aria-expanded')).toBe('false')
  })
  it('has entries for phones in the phone menu only, and closes it on the way to a page', async () => {
    render(<Menu menu={menu} current="/x" />)
    expect(screen.queryByRole('link', { name: 'Home' })).toBeNull()
    await user.click(phoneButton())
    document.addEventListener('click', (event) => event.preventDefault(), { once: true })
    await user.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Home' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('closes the phone menu on the way to a place on the same page, and gives the focus back', async () => {
    // Like a router: it goes there itself, and the path stays the same.
    const Link = ({ href, ...rest }: { href: string }) => <a href={href} {...rest} onClick={(event) => event.preventDefault()} />
    render(<Menu menu={{ ...menu, items: [{ id: 'x', label: 'Prices', href: '/a#prices' }, { id: 'y', label: 'Other', href: '/b', newTab: true }] }} current="/a" Link={Link} />)
    const closed = vi.spyOn(HTMLDialogElement.prototype, 'close')
    await user.click(phoneButton())
    await user.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Other' }))
    expect(screen.getByRole('dialog')).toBeTruthy()
    await user.click(within(screen.getByRole('dialog')).getByRole('link', { name: 'Prices' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(phoneButton())
    await user.click(button('Close'))
    expect(screen.queryByRole('dialog')).toBeNull()
    // The browser gives the focus back when a dialog closes, but not when it is just removed.
    expect(closed).toHaveBeenCalledTimes(2)
  })
  it('keeps a dropdown inside the screen on both sides', async () => {
    render(<Menu menu={menu} />)
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 820, configurable: true })
    const panel = button('About').closest('li')!.querySelector<HTMLElement>('.pm__panel')!
    panel.getBoundingClientRect = () => ({ left: 400, right: 1146 }) as DOMRect
    await user.click(button('About'))
    expect(panel.style.translate).toBe('-334px')
    await user.click(button('About'))
    panel.getBoundingClientRect = () => ({ left: 100, right: 950 }) as DOMRect
    await user.click(button('About'))
    expect(panel.style.translate).toBe('-92px')
  })
  it('closes everything when the page changes', async () => {
    const { rerender } = render(<Menu menu={menu} current="/a" />)
    await user.click(button('About'))
    act(() => rerender(<Menu menu={menu} current="/b" />))
    expect(button('About').getAttribute('aria-expanded')).toBe('false')
  })
  it('never makes a link of a script', () => {
    render(<Menu menu={{ ...menu, items: [{ id: 'x', label: 'Bad', href: 'javascript:alert(1)' }] }} />)
    expect(screen.queryByRole('link')).toBeNull()
  })
  it('speaks the language of the menu, and yours', () => {
    render(<><Menu menu={{ ...menu, locale: 'de-AT' }} /><Menu menu={menu} texts={{ menu: 'Browse' }} /></>)
    expect([phoneButton('Menü'), phoneButton('Browse')].map(Boolean)).toEqual([true, true])
  })
  it.each(['bar', 'columns', 'list'] as const)('has no accessibility problems as a %s', async (layout) => {
    render(<Menu menu={{ ...menu, layout }} label="Main" />)
    if (layout === 'bar') await user.click(phoneButton())
    const { violations } = await axe.run(document.body, { rules: { region: { enabled: false }, 'color-contrast': { enabled: false } } })
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([])
  })
})
