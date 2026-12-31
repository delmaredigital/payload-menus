// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMenuBlock } from '../../src/puck/index.js'

vi.mock('next/navigation.js', () => ({ usePathname: () => '/' }))
vi.mock('next/link.js', () => ({ default: 'a' }))
const menuOf = (label: string) => ({ key: 'k', layout: 'list', collapseAt: 768, items: [{ id: 'a', label, href: '/' }] })
const { render: Block } = createMenuBlock()
const fetched = vi.fn(async (url: string) => Response.json({ menu: menuOf(`From ${/live\/(\d+)/.exec(url)![1]}`) }))
beforeEach(() => { fetched.mockClear(); vi.stubGlobal('fetch', fetched) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const link = (name: string) => screen.findByRole('link', { name })

it('shows the menu that came with the page, and asks nobody', async () => {
  render(<Block menu={{ id: 1 }} loaded={menuOf('Here')} />)
  await link('Here')
  expect(fetched).not.toHaveBeenCalled()
})
it('shows nothing where the server says there is nothing, and survives what a page has stored', () => {
  for (const loaded of [null, { items: [null] }, { layout: 'bar', collapseAt: 768, items: [null, { id: 'x' }, { id: 'y', label: 'Y', href: 'javascript:x', items: 7 }] }, 'x', 7]) {
    const { container } = render(<Block menu={{ id: 1 }} loaded={loaded} />)
    expect(container.innerHTML).toBe('')
  }
  expect(fetched).not.toHaveBeenCalled()
})
it('goes by the chosen menu in the editor, whatever is stored', async () => {
  const editing = { isEditing: true }
  const { rerender } = render(<Block menu={{ id: 1 }} loaded={{ items: [null] }} puck={editing} />)
  await screen.findByText('From 1')
  rerender(<Block menu={{ id: 2 }} loaded={menuOf('From 1')} puck={editing} />)
  await screen.findByText('From 2')
  expect(screen.queryByText('From 1')).toBeNull()
})
it('forgets a menu it loaded once the server says there is none', async () => {
  const { container, rerender } = render(<Block menu={{ id: 1 }} />)
  await link('From 1')
  rerender(<Block menu={{ id: 2 }} loaded={null} />)
  expect(container.innerHTML).toBe('')
})
