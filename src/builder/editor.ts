import { createContext, useContext } from 'react'
import { own, refKey, showable, type FoundPage } from '../core/assemble.js'
import { anyText, textIn } from '../core/text.js'
import type { LocalizedText, MenuDefinition, MenuEntry } from '../core/types.js'
import type { FolderChoice, Looked, Offered } from '../server/endpoints.js'
import type { Translate } from './translate.js'

/** `settings` of the menu, or the id of an entry. */
export type Selection = 'settings' | (string & {})
/** What the panel on the right is for right now, instead of the selected entry. */
export type Task = { kind: 'add'; parent?: string } | { kind: 'page'; id: string } | { kind: 'folder'; id: string }

export interface Editor {
  definition: MenuDefinition
  readOnly: boolean
  /** The language being edited. Undefined on a site with one. */
  locale?: string
  fallback?: string
  selected: Selection
  select: (id: Selection) => void
  task?: Task
  startTask: (task: Task | undefined) => void
  /** Makes a change, or says why it can't be made. Returns whether it was. */
  edit: (change: (items: readonly MenuEntry[]) => MenuEntry[] | undefined, tag?: string) => boolean
  /** What the entries refer to. Nothing for what hasn't been looked up yet. */
  known: Looked
  /** Whether everything has been looked up, so that what isn't there is gone. */
  settled: boolean
  /** The entries visitors see, by id. */
  shown: ReadonlySet<string>
  remember: (pages: Looked['pages']) => void
  search: (text: string) => Promise<Offered | undefined>
  /** Null on a site without a page tree, and undefined when they couldn't be loaded. */
  loadFolders: () => Promise<FolderChoice[] | null | undefined>
  collections: readonly { slug: string; label: string }[]
}
export const EditorContext = createContext<Editor | undefined>(undefined)
export function useEditor(): Editor {
  const editor = useContext(EditorContext)
  if (!editor) throw new Error('This part belongs inside the menu builder.')
  return editor
}

type Knows = Pick<Editor, 'known' | 'locale' | 'fallback'>
/** The name visitors see if the entry has none of its own. */
export function ownName({ type, page, folder }: MenuEntry, { known }: Knows): string {
  if (type === 'page') return (page && own(known.pages, refKey(page))?.title) ?? ''
  return (type === 'folder' && own(known.folders, String(folder))?.name) || ''
}
export function nameOf(entry: MenuEntry, knows: Knows, t: Translate): string {
  const name = ownName(entry, knows)
  return (name ? textIn(entry.label, knows.locale) || name : anyText(entry.label, knows.locale, knows.fallback)) || (entry.type === 'languages' ? t('Language switch') : t('Untitled'))
}

/** Why visitors don't see an entry, in a word for the outline and in a sentence for its settings. */
export function whyHidden(entry: MenuEntry, { known, settled, shown }: Pick<Editor, 'known' | 'settled' | 'shown'>, t: Translate): { mark: string; text: string } | undefined {
  const { type, page, folder, items } = entry
  if (type === 'link') {
    if (!entry.url) return { mark: t('No address'), text: t('Visitors see this entry once it has an address.') }
    if (!entry.label) return { mark: t('No name'), text: t('Visitors see this entry once it has a name.') }
  }
  if (type === 'heading' && !entry.label) return { mark: t('No name'), text: t('Visitors see this entry once it has a name.') }
  if (type === 'languages' && settled && (known.languages?.length ?? 0) < 2) return { mark: t('One language'), text: t('This site has only one language, so visitors don’t see a language switch.') }
  if (type === 'page') {
    const state = page && own(known.pages, refKey(page))?.state
    if (state === 'draft') return { mark: t('Not published'), text: items?.length ? t('This page isn’t published. Visitors don’t see this entry or what is under it.') : t('This page isn’t published. Visitors see this entry as soon as it is.') }
    if (state === 'gone') return { mark: t('Not found'), text: items?.length ? t('This page was deleted, or you may not open it. Visitors don’t see this entry or what is under it.') : t('This page was deleted, or you may not open it. Visitors don’t see this entry.') }
  }
  if (!settled || shown.has(entry.id)) return
  if (type === 'folder') {
    const found = own(known.folders, String(folder))
    return found ? { mark: t('Empty'), text: t('This folder has no published pages. Visitors see this entry as soon as it has one.') } : { mark: t('Not found'), text: t('This folder was deleted, or you may not open it.') }
  }
  if (type === 'heading') return { mark: t('Empty'), text: items?.length ? t('Visitors can’t see anything under this heading yet, so they don’t see the heading either.') : t('A heading shows once there is something under it.') }
}
export const pagesIn = (entry: MenuEntry, known: Looked): readonly FoundPage[] => {
  const page = entry.page && refKey(entry.page)
  return showable(own(known.folders, String(entry.folder))?.pages ?? []).filter((inside) => refKey(inside) !== page)
}

/** The text in the language being edited, and what visitors read there without one. */
export const readText = (text: LocalizedText | undefined, { locale, fallback }: Pick<Editor, 'locale' | 'fallback'>) =>
  ({ value: typeof text === 'object' ? (locale !== undefined && Object.hasOwn(text, locale) ? text[locale]! : '') : locale === undefined || locale === fallback ? text ?? '' : '', hint: anyText(text, locale, fallback) })
