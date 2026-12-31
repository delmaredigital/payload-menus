import type { CSSProperties } from 'react'
import type { MenuTexts } from '../react/texts.js'
import { MenuLoader } from './MenuLoader.js'
import { MenuName } from './MenuName.js'

/** What the block itself says to editors. Visitors see none of it. */
export interface MenuBlockEditorTexts {
  /** Names the field, and stands for a menu whose name can't be read. */
  menu: string
  choose: string
  untitled: string
  /** On the page, as long as no menu is chosen. */
  empty: string
  /** On the page, in place of a menu that visitors don't see. */
  unavailable: string
  none: string
  loadFailed: string
}
const english: MenuBlockEditorTexts = {
  menu: 'Menu', choose: 'Choose a menu', untitled: 'Untitled menu', empty: 'Choose a menu in the settings of this block.',
  unavailable: 'This menu isn’t published, or it has nothing to show yet. Visitors see nothing here.', none: 'No published menus found.', loadFailed: 'The menus couldn’t be loaded. Search again to retry.',
}

export interface MenuBlockOptions {
  /** The name of the block in the editor. */
  label?: string
  /** What the block says to editors, in another language. What you leave out is in English. */
  editorTexts?: Partial<MenuBlockEditorTexts>
  /** What the menu says to visitors, such as the word on its phone button. */
  texts?: Partial<MenuTexts>
  className?: string
  /** The language of menus that are loaded in the browser, such as in the editor. */
  locale?: string
  /** Where Payload runs, if that is another address. */
  serverURL?: string
  /** Default: `/api/menus`. */
  path?: string
}
type Picked = { id: string | number } | null | undefined
export interface MenuBlockProps {
  menu?: Picked
  /** The menu itself. The server adds it before the page is rendered. It is never saved. */
  loaded?: unknown
}
const note: CSSProperties = { padding: 16, border: '1px dashed currentColor', borderRadius: 6, textAlign: 'center' }

/**
 * A Puck block that shows a published menu. Add it to the config of your editor
 * and to the one that renders pages:
 *
 * ```ts
 * components: { Menu: createMenuBlock() }
 * ```
 *
 * Pages keep only which menu it is, so a change to the menu shows everywhere.
 */
export function createMenuBlock({ label = 'Menu', editorTexts, texts, className, locale, serverURL = '', path = '/api/menus' }: MenuBlockOptions = {}) {
  const words = { ...english, ...editorTexts }
  const url = `${serverURL}${path}`
  /** Puck has no way of its own to say that a list couldn't be loaded. */
  let list: 'loading' | 'loaded' | 'failed' = 'loading'
  return {
    label,
    defaultProps: { menu: null } as MenuBlockProps,
    fields: {
      menu: {
        type: 'external' as const, label: words.menu, placeholder: words.choose, showSearch: true,
        fetchList: async ({ query }: { query?: string } = {}) => {
          const where = new URLSearchParams({ depth: '0', limit: '50', sort: 'title', 'where[and][0][_status][equals]': 'published' })
          if (query?.trim()) where.set('where[and][1][title][like]', query.trim())
          list = 'loading'
          try {
            const response = await fetch(`${url}?${where}`, { credentials: 'include' })
            const { docs } = (await response.json()) as { docs?: { id: string | number; title?: string }[] }
            if (!response.ok || !Array.isArray(docs)) throw new Error('No list of menus.')
            list = 'loaded'
            return docs
          } catch {
            // Puck would go on loading forever.
            list = 'failed'
            return []
          }
        },
        // It would keep the empty list of a search that failed.
        cache: { enabled: false },
        renderFooter: ({ items }: { items: unknown[] }) => <span role="status">{list === 'failed' ? words.loadFailed : list === 'loaded' && !items.length ? words.none : ''}</span>,
        mapRow: ({ title }: { title?: string }) => ({ [words.menu]: title || words.untitled }),
        // Only which menu it is. Everyone can read what a published page keeps, and its name is only for the team.
        mapProp: ({ id }: { id: string | number }) => ({ id }),
        getItemSummary: (item: Picked) => (item?.id === undefined ? words.menu : <MenuName key={item.id} id={item.id} url={url} unknown={words.menu} />),
      },
    },
    render: ({ menu, loaded, puck }: MenuBlockProps & { puck?: { isEditing?: boolean } }) => {
      const id = menu && typeof menu === 'object' ? menu.id : undefined
      if (typeof id !== 'string' && typeof id !== 'number') return puck?.isEditing ? <div style={note}>{words.empty}</div> : <></>
      // In the editor, whatever is stored there belongs to the menu that was chosen before, if to any.
      const shown = <MenuLoader id={id} loaded={puck?.isEditing ? undefined : loaded} url={url} locale={locale} texts={texts} className={className} missing={puck?.isEditing ? <div style={note}>{words.unavailable}</div> : undefined} />
      // Clicks in the editor select the block instead of following a link.
      return puck?.isEditing ? <div inert>{shown}</div> : shown
    },
  }
}
