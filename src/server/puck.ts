import type { Payload } from 'payload'
import { isRecord } from '../core/text.js'
import type { Menu } from '../core/types.js'
import { findMenu } from './menu.js'
import type { MenusContext } from './options.js'
import { pageTreeOf } from './resolve.js'

/** What payload-puck gives an integration. Written out here, so this package works without it. */
interface PuckMenus {
  name: string
  blocks: string[]
  resolve(data: object, context: { payload: Payload; locale?: string; page?: { collection: string; id: string | number }; dependsOn?(...collections: string[]): void }): Promise<object>
}
const idOf = (props: Record<string, unknown>) => { const id = isRecord(props.menu) ? props.menu.id : props.menu; return typeof id === 'string' || typeof id === 'number' ? id : undefined }

/** Puts the menus of a Puck page into their blocks, so they arrive with the page. payload-puck 0.20 runs it for the site and for its Preview. */
export const puckMenus = (context: MenusContext, block: string): PuckMenus => ({
  name: 'payload-menus',
  blocks: [block],
  async resolve(data, { payload, locale, page, dependsOn }) {
    const tree = pageTreeOf(payload)
    dependsOn?.(context.slug, ...Object.keys(context.collections), ...(tree ? [tree.folderSlug] : []))
    const menus = new Map<string, Promise<Menu | null>>()
    const isMenu = (value: Record<string, unknown>): value is { type: string; props: Record<string, unknown> } => value.type === block && isRecord(value.props)
    const find = (id: string | number) => { const key = String(id); if (!menus.has(key) && menus.size < 20) menus.set(key, findMenu(context, payload, { id }, locale, page)); return menus.get(key) ?? null }
    const fill = async (value: unknown, depth: number): Promise<unknown> => {
      // Page data is written by editors and can be anything.
      if (depth > 60) return value
      if (Array.isArray(value)) return Promise.all(value.map((item) => fill(item, depth + 1)))
      if (!isRecord(value)) return value
      const copy = Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await fill(item, depth + 1)] as const)))
      if (!isMenu(copy)) return copy
      // Whatever the page has stored there is not from here.
      const { loaded: _, ...props } = copy.props
      const id = idOf(props)
      return { ...copy, props: id === undefined ? props : { ...props, loaded: await find(id) } }
    }
    return (await fill(data, 0)) as object
  },
})
