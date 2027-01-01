import { own, refKey } from '../core/assemble.js'
import { completeURL, safeHref } from '../core/href.js'
import { canHold, MAX_DEPTH } from '../core/read.js'
import { withText } from '../core/text.js'
import { BAD_ADDRESS } from '../core/validate.js'
import type { MenuEntry } from '../core/types.js'
import { nameOf, ownName, pagesIn, readText, useEditor, whyHidden } from './editor.js'
import * as ops from './ops.js'
import { mark, useT } from './translate.js'
import { Check, IconButton, SelectRow, TextRow } from './ui.js'

const KINDS = { page: mark('Page'), folder: mark('Folder'), link: mark('Link'), heading: mark('Heading'), languages: mark('Language switch') }

/** The settings of the selected entry. */
export function Inspector({ found, onRemove }: { found: ops.Found; onRemove: () => void }) {
  const t = useT()
  const editor = useEditor()
  const { definition, edit, select, startTask, known, locale, fallback, readOnly } = editor
  const { entry, depth } = found
  const { id, type } = entry
  const change = (changes: Partial<MenuEntry>, tag?: string) => edit((items) => ops.update(items, id, changes), tag && `${id}:${tag}`)
  const text = (key: 'label' | 'description' | 'url') => ({ ...readText(entry[key], editor), write: (value: string) => change({ [key]: withText(entry[key], value, locale, fallback) }, `${key}:${locale ?? ''}`) })
  const [label, description, url] = [text('label'), text('description'), text('url')]
  const page = entry.page && own(known.pages, refKey(entry.page))
  const folder = type === 'folder' ? own(known.folders, String(entry.folder)) : undefined
  const itsName = ownName(entry, editor) || (type === 'languages' ? known.languages?.find(({ code }) => code === (locale ?? fallback))?.name ?? '' : '')
  const hidden = whyHidden(entry, editor, t)
  const steps = (['up', 'down', 'out', 'in'] as const).map((way) => ({ way, can: Boolean(ops.placeFor(definition.items, id, way)) }))
  const names = { up: t('Move up'), down: t('Move down'), out: t('Move out, one level up'), in: t('Move under the entry above') }
  const inside = type === 'folder' ? pagesIn(entry, known) : []
  const badAddress = Boolean(url.value.trim()) && !safeHref(url.value)

  return (
    <fieldset className="pmb-fieldset" disabled={readOnly}>
      <div className="pmb-panel__head">
        <h2>{t(KINDS[type])}</h2>
        {!readOnly && <div className="pmb-panel__actions">
          {steps.map(({ way, can }) => <IconButton key={way} icon={way} label={names[way]} disabled={!can} onClick={() => edit((items) => ops.step(items, id, way))} />)}
          <IconButton icon="copy" label={t('Duplicate')} onClick={() => { const copy = ops.duplicate(definition.items, id); if (copy && edit(() => copy.items)) select(copy.id) }} />
          <IconButton icon="bin" label={t('Remove from the menu')} onClick={onRemove} />
        </div>}
      </div>
      <div className="pmb-stack">
        {hidden && <p className="pmb-callout">{hidden.text}</p>}
        {type === 'page' && (
          <div className="pmb-target">
            <span className="pmb-label">{t('Goes to')}</span>
            <div><strong>{page?.title || (page ? t('Untitled') : '')}</strong>{page?.href && <span className="pmb-target__detail" dir="ltr">{page.href}</span>}</div>
            {!readOnly && <button type="button" className="pmb-link" onClick={() => startTask({ kind: 'page', id })}>{t('Change the page')}</button>}
          </div>
        )}
        {type === 'folder' && (
          <div className="pmb-target">
            <span className="pmb-label">{t('Lists the pages of')}</span>
            <div><strong>{folder?.name}</strong><span className="pmb-target__detail">{inside.length ? inside.slice(0, 6).map(({ title }) => title).join(', ') + (inside.length > 6 ? ` ${t('and {count} more', { count: inside.length - 6 })}` : '') : ''}</span></div>
            {!readOnly && <button type="button" className="pmb-link" onClick={() => startTask({ kind: 'folder', id })}>{t('Change the folder')}</button>}
          </div>
        )}
        {type === 'languages' && <p className="pmb-hint">{t('Lists the languages the open page is published in, each linking to that page. Pages in only one language don’t show it.')}</p>}
        {type === 'link' && <TextRow label={t('Address')} value={url.value} dir="ltr" placeholder={url.value ? undefined : url.hint} onChange={url.write} onLeave={() => { const full = completeURL(url.value); if (full !== url.value) url.write(full) }} error={badAddress ? t(BAD_ADDRESS) : undefined} hint={t('Such as https://example.com, /shop or #team.')} />}
        <TextRow label={t('Name')} value={label.value} placeholder={itsName || label.hint} onChange={label.write} hint={type === 'page' ? t('Leave it empty to follow the name of the page.') : type === 'folder' ? t('Leave it empty to follow the name of the folder.') : type === 'languages' ? t('Leave it empty to show the language visitors read in.') : undefined} />
        <TextRow label={t('Description')} value={description.value} placeholder={description.hint} onChange={description.write} hint={depth === 1 && definition.layout === 'bar' ? t('Optional. At the top level, only the phone menu shows it.') : t('Optional. A smaller line under the name.')} />
        {type === 'folder' && (
          <div className="pmb-target">
            <span className="pmb-label">{t('The name itself goes to')}</span>
            <div>{entry.page ? <strong>{page?.title || t('Untitled')}</strong> : <span className="pmb-target__detail">{t('Nowhere. It only opens the list.')}</span>}{page && page.state !== 'live' && <span className="pmb-problem">{t('This page isn’t published, so for now the name goes nowhere.')}</span>}</div>
            {!readOnly && <span className="pmb-target__links"><button type="button" className="pmb-link" onClick={() => startTask({ kind: 'page', id })}>{entry.page ? t('Change the page') : t('Choose a page')}</button>{entry.page && <button type="button" className="pmb-link" onClick={() => change({ page: undefined })}>{t('Remove the page')}</button>}</span>}
          </div>
        )}
        <SelectRow label={t('Show on')} value={entry.showOn ?? ''} options={[{ value: '', label: t('All screens') }, { value: 'phone', label: t('Phones only') }, { value: 'larger', label: t('Larger screens only') }]} onChange={(value) => change({ showOn: (value || undefined) as MenuEntry['showOn'] })} />
        {(type === 'link' || type === 'page') && <Check label={t('Open in a new tab')} checked={entry.newTab === true} onChange={(on) => change({ newTab: on || undefined })} />}
        {depth === 1 && definition.layout === 'bar' && <Check label={t('Stand out as a button')} checked={entry.button === true} onChange={(on) => change({ button: on || undefined })} />}
        {canHold(entry) && depth < MAX_DEPTH && !readOnly && <div><button type="button" className="pmb-button" onClick={() => startTask({ kind: 'add', parent: id })}>{t('Add entries under “{name}”', { name: nameOf(entry, editor, t) })}</button></div>}
      </div>
    </fieldset>
  )
}
