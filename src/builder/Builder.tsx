import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { assemble, refKey } from '../core/assemble.js'
import type { Layout, MenuEntry, MenuItem } from '../core/types.js'
import { problemsIn } from '../core/validate.js'
import type { Looked } from '../server/endpoints.js'
import type { BuilderSettings } from '../server/options.js'
import { EditorContext, nameOf, type Editor, type Selection, type Task } from './editor.js'
import { Inspector } from './Inspector.js'
import * as ops from './ops.js'
import { Outline } from './Outline.js'
import { Adding, Choosing } from './Picker.js'
import { Preview } from './Preview.js'
import { builderStyles } from './styles.js'
import { mark, useT } from './translate.js'
import { Confirm, IconButton, Menu, NumberRow, Select, isNarrow } from './ui.js'
import { useAutosave, useDraft, type Draft } from './useDraft.js'
import { usePlaces, WhereItShows, type LookAtPlaces } from './WhereItShows.js'

export type SaveResult = { ok: true } | { ok: false; conflict?: boolean; /** The key is in use by another menu. */ taken?: boolean; /** What is wrong with the entries or the place, in English. */ message?: string; /** Nobody answered. */ offline?: boolean }

export interface BuilderProps extends Pick<Editor, 'loadFolders' | 'collections'> {
  search: (text: string, locale: string | undefined) => ReturnType<Editor['search']>
  /** Of the menu. */
  id?: string | number
  initial: Draft
  /** Whether visitors can see a version of this menu, and whether there are changes they can't see yet. */
  published: boolean
  changed: boolean
  save: (draft: Draft) => Promise<SaveResult>
  publish: (draft: Draft) => Promise<SaveResult>
  unpublish?: () => Promise<SaveResult>
  /** Asks what the entries refer to. Undefined when that can't be known right now. */
  look: (definition: Draft['definition'], locale: string | undefined) => Promise<Looked | undefined>
  lookAtPlaces?: LookAtPlaces
  /** Runs once everything is saved, because it copies what is stored. */
  onDuplicate?: () => void | Promise<void>
  onDelete?: () => void
  onTitle?: (title: string) => void
  readOnly?: boolean
  locales?: { code: string; label: string }[]
  defaultLocale?: string
  /** The language chosen in the admin. The builder starts with it, and follows it. */
  adminLocale?: string
  settings?: BuilderSettings
}

const LAYOUT_CHOICES: { value: Layout; label: string; hint: string; art: string }[] = [
  { value: 'bar', label: mark('Bar'), hint: mark('For a header. It has dropdowns, and becomes a menu button on phones.'), art: 'M3 5h34v5H3zM8 13h12v11H8z' },
  { value: 'columns', label: mark('Columns'), hint: mark('For a footer. Entries stand side by side, with what is under them below.'), art: 'M4 5h8M16 5h8M28 5h8M4 11h6M16 11h6M28 11h6M4 16h7M16 16h7M28 16h7M4 21h5M16 21h5' },
  { value: 'list', label: mark('List'), hint: mark('For a sidebar. Everything stands in one column.'), art: 'M4 5h12M8 10h12M8 15h10M4 20h14' },
]
const NOTHING: Looked = { pages: {}, folders: {} }
const idsIn = (items: readonly MenuItem[]): string[] => items.flatMap(({ id, items }) => [id, ...idsIn(items ?? [])])
const refsIn = (items: readonly MenuEntry[]): string[] => items.flatMap(({ page, folder, items }) => [...(page ? [refKey(page)] : []), ...(folder === undefined ? [] : [`/${folder}`]), ...refsIn(items ?? [])])

export function Builder(props: BuilderProps) {
  const t = useT()
  const { initial, save, publish, unpublish, look, search, loadFolders, collections, locales, defaultLocale, settings, readOnly = false } = props
  const { draft, change, undo, redo, canUndo, canRedo } = useDraft(initial)
  const { definition } = draft
  const [selected, setSelected] = useState<Selection>('settings')
  const [task, setTask] = useState<Task | undefined>(() => (initial.definition.items.length || readOnly ? undefined : { kind: 'add' }))
  const wanted = locales?.some(({ code }) => code === props.adminLocale) ? props.adminLocale : defaultLocale
  const [locale, setLocale] = useState(wanted)
  useEffect(() => setLocale(wanted), [wanted])
  const [notice, setNotice] = useState<{ text: string; undo?: true }>()
  const [status, setStatus] = useState({ published: props.published, changed: props.changed })
  const [publishing, setPublishing] = useState(false)
  const [problems, setProblems] = useState<{ text: string; id?: string }[]>([])
  const [asking, setAsking] = useState<'unpublish' | 'delete'>()
  const [full, setFull] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  // On a narrow screen the settings are below the outline, and could be out of sight.
  const toPanel = () => { if (isNarrow()) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' })) }
  const select = useCallback((id: Selection) => { setSelected(id); setTask(undefined); toPanel() }, [])
  const startTask = useCallback((next: Task | undefined) => { setTask(next); if (next) toPanel() }, [])

  /* What the entries refer to */
  const [looked, setLooked] = useState<{ found: Looked; /** What was asked for. */ for?: string; failed?: true }>({ found: NOTHING })
  const asked = `${locale ?? ''}|${[...new Set(refsIn(definition.items))].sort().join()}`
  const [round, setRound] = useState(0)
  const newest = useRef(definition)
  newest.current = definition
  useEffect(() => {
    let here = true
    void look(newest.current, locale).then((found) => { if (here) setLooked((before) => (found ? { found, for: asked } : { ...before, failed: true })) })
    return () => { here = false }
  }, [asked, look, round])
  // Someone may have published a page in another tab.
  useEffect(() => { const again = () => setRound((count) => count + 1); window.addEventListener('focus', again); return () => window.removeEventListener('focus', again) }, [])
  const known = looked.found
  const settled = looked.for === asked
  const remember = useCallback((pages: Looked['pages']) => setLooked((before) => ({ ...before, found: { ...before.found, pages: { ...before.found.pages, ...pages } } })), [])
  const menu = useMemo(() => assemble(definition, { pages: Object.fromEntries(Object.entries(known.pages).filter(([, { state }]) => state === 'live')), folders: known.folders, ...(known.languages && { languages: known.languages }) }, { key: draft.key, locale, fallback: defaultLocale }), [definition, known, draft.key, locale, defaultLocale])
  const shown = useMemo(() => new Set(idsIn(menu.items)), [menu])

  /* Saving */
  const refused = useRef<SaveResult & { ok: false }>(undefined)
  const autosave = useAutosave(useCallback(async (next: Draft) => {
    const result = await save(next)
    refused.current = result.ok ? undefined : result
    return result.ok ? 'ok' : result.conflict ? 'conflict' : 'failed'
  }, [save]))
  const last = useRef(draft)
  const { schedule, isWaiting, flush } = autosave
  useEffect(() => {
    if (last.current === draft || readOnly) return
    last.current = draft
    setStatus((status) => ({ ...status, changed: true }))
    schedule(draft)
  }, [draft, schedule, readOnly])
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (isWaiting()) event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    // Leaving through a link inside the admin doesn't unload the page, so save what's left.
    return () => { window.removeEventListener('beforeunload', warn); if (isWaiting()) void flush() }
  }, [])
  const { onTitle } = props
  useEffect(() => onTitle?.(draft.title), [draft.title, onTitle])

  /* Editing */
  const edit = useCallback<Editor['edit']>((update, tag) => {
    const items = readOnly ? undefined : update(newest.current.items)
    if (!items) return false
    const why = ops.tooMuch(items)
    if (why) { setNotice({ text: why === 'many' ? t('Nothing was changed, because a menu can have up to 300 entries.') : t('Nothing was changed, because a menu has up to three levels.') }); return false }
    // Newer than `definition` while several changes come before the next render.
    newest.current = { ...newest.current, items }
    change((draft) => ({ definition: { ...draft.definition, items } }), tag)
    return true
  }, [change, readOnly, t])
  const find = useCallback<Editor['search']>((text) => search(text, locale), [search, locale])
  const editor = useMemo<Editor>(() => ({ definition, readOnly, locale, fallback: defaultLocale, selected, select, task, startTask, edit, known, settled, shown, remember, search: find, loadFolders, collections }), [definition, readOnly, locale, defaultLocale, selected, select, task, startTask, edit, known, settled, shown, remember, find, loadFolders, collections])
  const found = ops.find(definition.items, selected)
  const ofTask = task && (task.kind === 'add' ? task.parent : task.id)
  // After undo, what was open may be gone.
  useEffect(() => { if (selected !== 'settings' && !found) setSelected('settings'); if (ofTask !== undefined && !ops.find(definition.items, ofTask)) setTask(undefined) }, [definition])
  const removeEntry = () => {
    if (!found) return
    const count = ops.countIn(found.entry)
    const name = nameOf(found.entry, editor, t)
    edit((items) => ops.remove(items, found.entry.id))
    const next = found.siblings[found.index + 1] ?? found.siblings[found.index - 1]
    setSelected(next?.id ?? found.parent ?? 'settings')
    setNotice({ text: count ? t({ one: 'Removed “{name}” and {count} entry under it.', other: 'Removed “{name}” and {count} entries under it.' }, { name, count }) : t('Removed “{name}”.', { name }), undo: true })
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return
      const at = event.target as HTMLElement
      if (at !== document.body && !root.current?.contains(at)) return
      // Undo inside a field would be the browser's own, which knows nothing about the menu.
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const failed = (result: SaveResult & { ok: false }) => (result.taken ? t('Another menu already has this key. Choose another one in the menu settings.')  : result.message ? t(result.message) : result.offline ? t('That didn’t work, because the server couldn’t be reached. Try again.') : t('That didn’t work, because the server refused it. Reload the page, or ask your developer to look at the server’s log.'))
  const [places, lookAgain] = usePlaces(props.lookAtPlaces, settings)
  const onPublish = async () => {
    const issues = [...(draft.title.trim() ? [] : [{ text: t('Give the menu a name first. Only your team sees it.') }]), ...problemsIn(definition).map(({ id, text }) => ({ id, text: t(text) }))]
    setProblems(issues)
    if (issues.length) return
    setPublishing(true)
    setNotice(undefined)
    try {
      // Exactly what was checked above, also when someone goes on typing.
      const result = await autosave.exclusive(async () => {
        const result = await publish(draft)
        // Newer changes may have been saved before, but what was just published replaced them.
        if (result.ok && last.current !== draft) schedule(last.current)
        return result
      })
      if (!result) return
      lookAgain()
      if (result.ok) {
        setStatus({ published: true, changed: last.current !== draft })
        setNotice({ text: status.published ? t('Your changes are live.') : t('Your menu is live.') })
      } else setProblems([{ text: failed(result) }])
    } finally { setPublishing(false) }
  }
  const saveTexts: Record<typeof autosave.state, string> = { saved: t('Saved'), waiting: t('Saving…'), saving: t('Saving…'), failed: refused.current?.taken ? t('Not saved. Another menu already has this key.') : refused.current?.offline ? t('Not saved. The server couldn’t be reached.') : t('Not saved. The server refused it.'), conflict: '' }
  const { published, changed } = status

  return (
    <EditorContext value={editor}>
      <style href="payload-menus-builder" precedence="medium">{builderStyles}</style>
      <div ref={root} className={`pmb${full ? ' pmb--full' : ''}`}>
        <div className="pmb-bar">
          <input className="pmb-bar__title" aria-label={t('Name of the menu')} title={t('Only your team sees this name')} placeholder={t('Name this menu')} value={draft.title} readOnly={readOnly} onChange={(event) => change({ title: event.target.value }, 'title')} />
          <span role="status" className={`pmb-status${autosave.state === 'failed' ? ' pmb-status--bad' : ''}`}>
            {readOnly ? t('You can look, but not change this menu.') : saveTexts[autosave.state]}
            {autosave.state === 'failed' && <> <button type="button" className="pmb-link" onClick={() => void flush()}>{t('Try again')}</button></>}
          </span>
          {locales && locales.length > 1 && <div className="pmb-bar__language"><Select aria-label={t('Language you’re editing')} value={locale ?? ''} options={locales.map(({ code, label }) => ({ value: code, label }))} onChange={setLocale} /></div>}
          {!readOnly && <div className="pmb-bar__pair">
            <IconButton className="pmb-iconbutton--line" icon="undo" label={t('Undo')} disabled={!canUndo} onClick={undo} />
            <IconButton className="pmb-iconbutton--line" icon="redo" label={t('Redo')} disabled={!canRedo} onClick={redo} />
          </div>}
          <IconButton className="pmb-iconbutton--line" icon={full ? 'shrink' : 'expand'} label={full ? t('Leave full screen') : t('Full screen')} onClick={() => setFull(!full)} />
          {!readOnly && <Menu
            label={t('More')} icon="more" items={[
              ...(props.onDuplicate ? [{ label: t('Duplicate this menu'), onClick: () => void autosave.exclusive(async () => props.onDuplicate!()) }] : []),
              ...(unpublish && published ? [{ label: t('Take it offline'), onClick: () => setAsking('unpublish') }] : []),
              ...(props.onDelete ? [{ label: t('Delete this menu'), danger: true, onClick: () => setAsking('delete') }] : []),
            ]}
          />}
          {!readOnly && <button type="button" className="pmb-button pmb-button--main" disabled={publishing || (published && !changed)} onClick={() => void onPublish()}>{publishing ? t('Publishing…') : !published ? t('Publish') : changed ? t('Publish changes') : t('Published')}</button>}
        </div>
        {autosave.state === 'conflict' && <div role="alert" className="pmb-note pmb-note--bad"><span>{t('Someone else changed this menu, so your last changes weren’t saved. Reload to see theirs.')}</span><button type="button" className="pmb-link" onClick={() => location.reload()}>{t('Reload')}</button></div>}
        {looked.failed && !settled && <div role="alert" className="pmb-note pmb-note--bad"><span>{t('The pages in this menu couldn’t be looked up, so the preview may be out of date. Your changes are still saved.')}</span><button type="button" className="pmb-link" onClick={() => setRound(round + 1)}>{t('Try again')}</button></div>}
        {notice && <div role="status" className="pmb-note"><span>{notice.text}</span><span className="pmb-note__links">{notice.undo && <button type="button" className="pmb-link" onClick={() => { undo(); setNotice(undefined) }}>{t('Undo')}</button>}<button type="button" className="pmb-link" onClick={() => setNotice(undefined)}>{t('Dismiss')}</button></span></div>}
        {problems.length > 0 && (
          <div role="alert"><ul className="pmb-problems" aria-label={t('Fix these before publishing')}>
            {problems.map(({ text, id }, index) => {
              const place = ops.find(definition.items, id)
              return <li key={index}><span>{text}</span>{place && <button type="button" className="pmb-link" onClick={() => select(place.entry.id)}>{nameOf(place.entry, editor, t)}</button>}</li>
            })}
          </ul></div>
        )}
        <div className="pmb-body">
          <aside className="pmb-side" aria-label={t('Outline')}><Outline /></aside>
          <main className="pmb-stage"><Preview menu={menu} settings={settings?.preview} reveal={found?.entry.id} onPick={select} empty={!definition.items.length} /></main>
          <aside ref={panel} className="pmb-panel" aria-label={t('Settings')}>
            {task?.kind === 'add' ? <Adding key={task.parent ?? ''} parent={task.parent} /> : task ? <Choosing key={task.id + task.kind} id={task.id} kind={task.kind} /> : found ? <Inspector key={found.entry.id} found={found} onRemove={removeEntry} /> : (
              <fieldset className="pmb-fieldset" disabled={readOnly}>
                <div className="pmb-panel__head"><h2>{t('Menu settings')}</h2></div>
                <div className="pmb-stack">
                  <WhereItShows id={props.id} title={draft.title} draftKey={draft.key} settings={settings} places={places} published={published} onChange={(key) => change({ key })} />
                  <div role="group" aria-label={t('Layout')}>
                    <span className="pmb-label">{t('Layout')}</span>
                    <div className="pmb-layouts">{LAYOUT_CHOICES.map(({ value, label, art }) => <button key={value} type="button" aria-pressed={definition.layout === value} onClick={() => change((draft) => ({ definition: { ...draft.definition, layout: value } }))}><svg viewBox="0 0 40 28" aria-hidden="true"><path d={art} /></svg>{t(label)}</button>)}</div>
                    <p className="pmb-hint">{t(LAYOUT_CHOICES.find(({ value }) => value === definition.layout)!.hint)}</p>
                  </div>
                  {definition.layout === 'bar' && <NumberRow label={t('Menu button on screens under (pixels)')} min={0} max={4000} value={definition.collapseAt} hint={t('Visitors with a narrower screen get a button that opens the menu. 768 is about the width of a tablet.')} onChange={(width) => { if (width >= 0 && width <= 4000) change((draft) => ({ definition: { ...draft.definition, collapseAt: Math.round(width) } }), 'collapseAt') }} />}
                </div>
              </fieldset>
            )}
          </aside>
        </div>
        {asking === 'unpublish' && (
          <Confirm title={t('Take this menu offline?')} action={t('Take it offline')} onClose={() => setAsking(undefined)} onConfirm={async () => {
            const result = await autosave.exclusive(unpublish!)
            if (!result) return
            if (result.ok) { lookAgain(); setStatus({ published: false, changed: true }); setNotice({ text: t('The menu is offline. You can publish it again.') }) } else setProblems([{ text: failed(result) }])
          }}>{t('It disappears from every page that shows it. Nothing is deleted, and you can publish it again.')}</Confirm>
        )}
        {asking === 'delete' && <Confirm title={t('Delete this menu?')} action={t('Delete')} onClose={() => setAsking(undefined)} onConfirm={props.onDelete!}>{published ? t('It disappears from every page that shows it. This can’t be undone. The pages in it stay.') : t('This can’t be undone. The pages in it stay.')}</Confirm>}
      </div>
    </EditorContext>
  )
}
