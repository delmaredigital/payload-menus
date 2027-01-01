import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { refKey } from '../core/assemble.js'
import { completeURL, safeHref } from '../core/href.js'
import { withText } from '../core/text.js'
import type { MenuEntry } from '../core/types.js'
import { BAD_ADDRESS, NO_ADDRESS, NO_NAME } from '../core/validate.js'
import type { FolderChoice, Offered, PageState } from '../server/endpoints.js'
import { nameOf, useEditor } from './editor.js'
import * as ops from './ops.js'
import { useT } from './translate.js'
import { IconButton, Segments, TextRow, Waiting } from './ui.js'

type Loaded<T> = T | 'loading' | 'failed'
const everyEntry = (items: readonly MenuEntry[]): MenuEntry[] => items.flatMap((entry) => [entry, ...everyEntry(entry.items ?? [])])

/** A row of a list to choose from: with a checkbox where several can be chosen, and a button where a click is the choice. */
function Choice({ name, detail, mark, checked, onPick }: { name: string; detail?: string; mark?: string; checked?: boolean; onPick: () => void }) {
  const inside = <><span className="pmb-choice__text"><span className="pmb-choice__name">{name}</span>{detail && <span className="pmb-choice__detail">{detail}</span>}</span>{mark && <span className="pmb-choice__mark">{mark}</span>}</>
  return <li>{checked === undefined ? <button type="button" className="pmb-choice" onClick={onPick}>{inside}</button> : <label className="pmb-choice" data-on={checked}><input type="checkbox" checked={checked} onChange={onPick} />{inside}</label>}</li>
}

function Listing<T>({ found, empty, onRetry, children }: { found: Loaded<T>; empty?: string; onRetry: () => void; children: (found: T) => ReactNode }) {
  const t = useT()
  if (found === 'loading') return <Waiting rows={6} />
  if (found === 'failed') return <p role="alert" className="pmb-problem">{t('The list couldn’t be loaded.')} <button type="button" className="pmb-link" onClick={onRetry}>{t('Try again')}</button></p>
  return empty ? <p className="pmb-none" role="status">{empty}</p> : children(found as T)
}

/** The pages of the site, with a search. */
function Pages({ chosen, onPick }: { /** Without it, a click chooses one. */ chosen?: ReadonlyMap<string, PageState>; onPick: (page: PageState) => void }) {
  const t = useT()
  const { search, collections, definition } = useEditor()
  const [text, setText] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [found, setFound] = useState<Loaded<Offered>>('loading')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    let here = true
    const timer = setTimeout(() => void search(text.trim()).then((result) => { if (here) setFound(result ?? 'failed') }), text ? 250 : 0)
    return () => { here = false; clearTimeout(timer) }
  }, [search, text, attempt])
  const used = useMemo(() => new Set(everyEntry(definition.items).flatMap(({ page }) => (page ? [refKey(page)] : []))), [definition.items])
  const groups = typeof found === 'string' ? [] : collections.map(({ slug, label }) => ({ slug, label, pages: found.pages.filter(({ collection }) => collection === slug) })).filter(({ pages }) => pages.length)
  return (
    <>
      <input ref={input} type="search" className="pmb-input" aria-label={t('Search pages')} placeholder={t('Search pages')} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="pmb-choices">
        <Listing found={found} empty={groups.length ? undefined : text.trim() ? t('Nothing matches “{text}”.', { text: text.trim() }) : t('There are no pages yet.')} onRetry={() => { setFound('loading'); setAttempt((count) => count + 1) }}>
          {({ more }) => (
            <>
              {groups.map(({ slug, label, pages }) => (
                <section key={slug}>
                  {collections.length > 1 && <h3>{label}</h3>}
                  <ul>
                    {pages.map((page) => <Choice key={refKey(page)} name={page.title || t('Untitled')} detail={page.href} mark={page.state === 'draft' ? t('Not published') : used.has(refKey(page)) ? t('In the menu') : undefined} checked={chosen?.has(refKey(page))} onPick={() => onPick(page)} />)}
                  </ul>
                </section>
              ))}
              {more && <p className="pmb-none">{t('There are more. Search to find them.')}</p>}
            </>
          )}
        </Listing>
      </div>
    </>
  )
}

function Folders({ chosen, onPick }: { chosen?: ReadonlyMap<string, FolderChoice>; onPick: (folder: FolderChoice) => void }) {
  const t = useT()
  const { loadFolders } = useEditor()
  const [attempt, setAttempt] = useState(0)
  const [found, setFound] = useState<Loaded<FolderChoice[] | null>>('loading')
  useEffect(() => { let here = true; void loadFolders().then((folders) => { if (here) setFound(folders === undefined ? 'failed' : folders) }); return () => { here = false } }, [loadFolders, attempt])
  return (
    <div className="pmb-choices">
      <p className="pmb-hint">{t('Lists the published pages of a folder in the page tree, in its order. New pages appear by themselves.')}</p>
      <Listing found={found} empty={found === null ? t('This site has no page tree, so there are no folders.') : Array.isArray(found) && !found.length ? t('There are no folders yet.') : undefined} onRetry={() => { setFound('loading'); setAttempt((count) => count + 1) }}>
        {(folders) => <ul>{folders?.map((folder) => <Choice key={folder.id} name={folder.name || t('Untitled')} detail={folder.path || undefined} mark={t({ one: '{count} page', other: '{count} pages' }, { count: folder.pages })} checked={chosen?.has(String(folder.id))} onPick={() => onPick(folder)} />)}</ul>}
      </Listing>
    </div>
  )
}

function Head({ title, onClose }: { title: string; onClose: () => void }) {
  const t = useT()
  return <div className="pmb-panel__head"><h2>{title}</h2><IconButton icon="close" label={t('Close')} onClick={onClose} /></div>
}
const toggled = <T,>(map: ReadonlyMap<string, T>, key: string, value: T): Map<string, T> => { const next = new Map(map); if (!next.delete(key)) next.set(key, value); return next }

type Kind = 'pages' | 'folders' | 'link' | 'heading' | 'languages'
export function Adding({ parent }: { parent?: string }) {
  const t = useT()
  const editor = useEditor()
  const { definition, edit, select, startTask, remember, locale, fallback } = editor
  const [kind, setKind] = useState<Kind>('pages')
  const [pages, setPages] = useState<ReadonlyMap<string, PageState>>(new Map())
  const [folders, setFolders] = useState<ReadonlyMap<string, FolderChoice>>(new Map())
  const above = ops.find(definition.items, parent)
  const add = (entries: Omit<MenuEntry, 'id'>[]) => {
    const added = entries.map((entry): MenuEntry => ({ ...entry, id: ops.newId() }))
    if (edit((items) => ops.insert(items, added, { parent, index: parent === undefined ? items.length : ops.find(items, parent)?.entry.items?.length ?? 0 }))) select(added[0]!.id)
  }
  const room = !above || above.depth < 2
  // Only on a site with several languages: the builder edits one of them.
  const kinds = [{ value: 'pages', label: t('Pages') }, ...(room ? [{ value: 'folders', label: t('Folder') }] : []), { value: 'link', label: t('Link') }, ...(room ? [{ value: 'heading', label: t('Heading') }] : []), ...(room && locale !== undefined ? [{ value: 'languages', label: t('Languages') }] : [])]
  return (
    <div className="pmb-picker">
      <Head title={above ? t('Add under “{name}”', { name: nameOf(above.entry, editor, t) }) : t('Add entries')} onClose={() => startTask(undefined)} />
      <Segments wide label={t('Kind of entry')} value={kind} options={kinds} onChange={(value) => setKind(value as Kind)} />
      {kind === 'pages' && <Pages chosen={pages} onPick={(page) => setPages((now) => toggled(now, refKey(page), page))} />}
      {kind === 'folders' && <Folders chosen={folders} onPick={(folder) => setFolders((now) => toggled(now, String(folder.id), folder))} />}
      {kind === 'link' && <LinkForm onAdd={(label, url) => add([{ type: 'link', label: withText(undefined, label, locale, fallback), url: withText(undefined, url, locale, fallback) }])} />}
      {kind === 'heading' && <HeadingForm onAdd={(label) => add([{ type: 'heading', label: withText(undefined, label, locale, fallback) }])} />}
      {kind === 'languages' && (
        <div className="pmb-stack">
          <p className="pmb-hint">{t('Lists the languages the open page is published in, each linking to that page. Pages in only one language don’t show it.')}</p>
          <div><button type="button" className="pmb-button pmb-button--main" onClick={() => add([{ type: 'languages' }])}>{t('Add language switch')}</button></div>
        </div>
      )}
      {(kind === 'pages' || kind === 'folders') && (
        <div className="pmb-picker__foot">
          {kind === 'pages'
            ? <button type="button" className="pmb-button pmb-button--main" disabled={!pages.size} onClick={() => { remember(Object.fromEntries(pages)); add([...pages.values()].map(({ collection, id }) => ({ type: 'page', page: { collection, id } }))) }}>{pages.size ? t({ one: 'Add {count} page', other: 'Add {count} pages' }, { count: pages.size }) : t('Add pages')}</button>
            : <button type="button" className="pmb-button pmb-button--main" disabled={!folders.size} onClick={() => add([...folders.values()].map(({ id }) => ({ type: 'folder', folder: id })))}>{folders.size ? t({ one: 'Add {count} folder', other: 'Add {count} folders' }, { count: folders.size }) : t('Add folders')}</button>}
        </div>
      )}
    </div>
  )
}

function LinkForm({ onAdd }: { onAdd: (label: string, url: string) => void }) {
  const t = useT()
  const [label, setLabel] = useState('')
  const [url, setURL] = useState('')
  const [tried, setTried] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => first.current?.focus({ preventScroll: true }), [])
  const full = completeURL(url)
  const wrong = !full ? NO_ADDRESS : safeHref(full) ? undefined : BAD_ADDRESS
  const send = (event: FormEvent) => { event.preventDefault(); setTried(true); if (!wrong && label.trim()) onAdd(label.trim(), full) }
  return (
    <form className="pmb-stack" onSubmit={send}>
      <TextRow inputRef={first} label={t('Address')} value={url} onChange={setURL} dir="ltr" hint={t('Such as https://example.com, /shop or #team.')} error={tried && wrong ? t(wrong) : undefined} />
      <TextRow label={t('Name')} value={label} onChange={setLabel} error={tried && !label.trim() ? t(NO_NAME) : undefined} />
      <div><button type="submit" className="pmb-button pmb-button--main">{t('Add link')}</button></div>
    </form>
  )
}
function HeadingForm({ onAdd }: { onAdd: (label: string) => void }) {
  const t = useT()
  const [label, setLabel] = useState('')
  const [tried, setTried] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => first.current?.focus({ preventScroll: true }), [])
  return (
    <form className="pmb-stack" onSubmit={(event) => { event.preventDefault(); setTried(true); if (label.trim()) onAdd(label.trim()) }}>
      <TextRow inputRef={first} label={t('Name')} value={label} onChange={setLabel} hint={t('It opens what you put under it, and leads nowhere itself.')} error={tried && !label.trim() ? t(NO_NAME) : undefined} />
      <div><button type="submit" className="pmb-button pmb-button--main">{t('Add heading')}</button></div>
    </form>
  )
}

/** Another page or folder for an entry that is there already. */
export function Choosing({ id, kind }: { id: string; kind: 'page' | 'folder' }) {
  const t = useT()
  const { edit, startTask, remember } = useEditor()
  const done = (changes: Partial<MenuEntry>) => { edit((items) => ops.update(items, id, changes)); startTask(undefined) }
  return (
    <div className="pmb-picker">
      <Head title={kind === 'page' ? t('Choose a page') : t('Choose a folder')} onClose={() => startTask(undefined)} />
      {kind === 'page' ? <Pages onPick={(page) => { remember({ [refKey(page)]: page }); done({ page: { collection: page.collection, id: page.id } }) }} /> : <Folders onPick={(folder) => done({ folder: folder.id })} />}
    </div>
  )
}
