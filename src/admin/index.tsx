'use client'

import { DefaultEditView, SetStepNav, useConfig, useDocumentDrawerContext, useDocumentInfo, useLocale, useTranslation } from '@payloadcms/ui'
import { useRouter } from 'next/navigation.js'
import type { ClientCollectionConfig, Data } from 'payload'
import { formatAdminURL } from 'payload/shared'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { Builder, type SaveResult } from '../builder/Builder.js'
import { builderStyles } from '../builder/styles.js'
import { Language, useT, type Texts } from '../builder/translate.js'
import type { Draft } from '../builder/useDraft.js'
import { toKey } from '../core/key.js'
import { newDefinition, readDefinition } from '../core/read.js'
import type { FolderChoice, Looked, Offered } from '../server/endpoints.js'
import type { BuilderSettings, ExpectedMenu } from '../server/options.js'
import { createRequest, type Request, type Result } from './request.js'
import { useTitle } from './useTitle.js'

type MenuDoc = Data & { id: number | string; title?: string; key?: string; definition?: unknown; updatedAt: string; _status?: string }

/** In the language someone chose in Payload, with what the site says differently in `i18n.translations.de.payloadMenus`. */
function AdminLanguage({ children }: { children: ReactNode }) {
  const { i18n: { language, translations } } = useTranslation()
  return <Language language={language} own={(translations as { payloadMenus?: Texts }).payloadMenus}>{children}</Language>
}
const labelIn = (label: unknown, language: string, otherwise: string): string => (typeof label === 'string' ? label : typeof label === 'object' && label !== null ? (label as Record<string, string>)[language] ?? (label as Record<string, string>).en ?? otherwise : otherwise)

/** The builder, as the edit view of the menus collection. */
export const MenuBuilder = () => <AdminLanguage><BuilderTab /></AdminLanguage>
function BuilderTab() {
  const { config, getEntityConfig } = useConfig()
  const { id, data, collectionSlug, hasSavePermission, hasDeletePermission, hasPublishedDoc, isTrashed } = useDocumentInfo()
  const { setDocumentTitle } = useTitle()
  const drawer = useDocumentDrawerContext()
  const router = useRouter()
  const slug = collectionSlug!
  const settings = ((getEntityConfig({ collectionSlug: slug }) as ClientCollectionConfig | null)?.admin?.custom?.payloadMenus ?? {}) as BuilderSettings
  const { serverURL, routes } = config
  const request = useMemo(() => createRequest(formatAdminURL({ apiRoute: routes.api, path: `/${slug}`, serverURL })), [routes.api, slug, serverURL])
  const [created, setCreated] = useState<MenuDoc>()
  const doc = created ?? (id === undefined ? undefined : (data as MenuDoc | undefined))
  const open = useCallback((menu: MenuDoc) => router.push(formatAdminURL({ adminRoute: routes.admin, path: `/collections/${slug}/${menu.id}` })), [router, routes.admin, slug])
  if (!doc) return (
    <Start
      slug={slug} request={request} settings={settings}
      // In a drawer there's no page to go to, so the builder opens in place.
      onCreated={(menu) => { if (drawer?.drawerSlug) { setCreated(menu); void drawer.onSave?.({ doc: menu, operation: 'create', result: menu }) } else open(menu) }}
    />
  )
  return (
    <Edit
      key={doc.id} doc={doc} slug={slug} request={request} settings={settings} readOnly={!hasSavePermission || isTrashed === true} published={!created && hasPublishedDoc} open={open} onTitle={setDocumentTitle}
      onSaved={(menu) => void drawer?.onSave?.({ doc: menu, operation: 'update', result: menu })} canDelete={hasDeletePermission === true && !drawer?.drawerSlug}
      onDeleted={() => router.push(formatAdminURL({ adminRoute: routes.admin, path: `/collections/${slug}` }))}
    />
  )
}

function Start({ slug, request, settings, onCreated }: { slug: string; request: Request; settings: BuilderSettings; onCreated: (menu: MenuDoc) => void }) {
  const t = useT()
  const id = useId()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [keys, setKeys] = useState<ReadonlySet<string>>()
  useEffect(() => {
    if (!settings.menus?.length) return
    let here = true
    void request<{ docs: MenuDoc[] }>('?draft=true&depth=0&limit=200&select[key]=true').then((result) => { if (here && result.ok) setKeys(new Set(result.data.docs.map(({ key }) => key ?? ''))) })
    return () => { here = false }
  }, [request, settings.menus])
  const missing = keys ? settings.menus?.filter(({ key }) => !keys.has(toKey(key))) ?? [] : []
  const create = async (title: string, { key, layout }: Partial<ExpectedMenu> = {}) => {
    setBusy(true)
    setError('')
    const result = await request<{ doc: MenuDoc }>('?draft=true&depth=0', 'POST', { title, ...(key && { key }), definition: { ...newDefinition(), ...(layout && { layout }) }, _status: 'draft' })
    if (result.ok) return onCreated(result.data.doc)
    setError(result.status === 403 ? t('You may not create menus. Ask whoever manages this site.') : t('The menu couldn’t be created. Try again.'))
    setBusy(false)
  }
  const send = (event: FormEvent) => { event.preventDefault(); if (name.trim()) void create(name.trim()); else setError(t('Give the menu a name first. Only your team sees it.')) }
  return (
    <>
      <SetStepNav nav={[{ label: t('Menus'), url: `/collections/${slug}` }, { label: t('New menu') }]} />
      <style href="payload-menus-builder" precedence="medium">{builderStyles}</style>
      <div className="pmb pmb-start"><div>
        <h2>{t('New menu')}</h2>
        <form className="pmb-stack" onSubmit={send}>
          <div>
            <label className="pmb-label" htmlFor={id}>{t('Name')}</label>
            <input id={id} className="pmb-input" value={name} autoFocus aria-describedby={`${id}-hint`} aria-invalid={error && !name.trim() ? true : undefined} onChange={(event) => setName(event.target.value)} />
            <p id={`${id}-hint`} className="pmb-hint">{t('Only your team sees it.')}</p>
            {error && <p role="alert" className="pmb-problem">{error}</p>}
          </div>
          <div><button type="submit" className="pmb-button pmb-button--main" disabled={busy}>{t('Create menu')}</button></div>
        </form>
        {missing.length > 0 && (
          <section>
            <h3>{t('Your site has a place for these')}</h3>
            <ul>{missing.map(({ title, ...menu }) => <li key={menu.key}><button type="button" className="pmb-choice" disabled={busy} onClick={() => void create(t(title), menu)}><span className="pmb-choice__text"><span className="pmb-choice__name">{t(title)}</span></span></button></li>)}</ul>
          </section>
        )}
      </div></div>
    </>
  )
}

function Edit({ doc, slug, request, settings, readOnly, published, canDelete, open, onTitle, onSaved, onDeleted }: {
  doc: MenuDoc; slug: string; request: Request; settings: BuilderSettings; readOnly: boolean; published: boolean; canDelete: boolean
  open: (menu: MenuDoc) => void; onTitle: (title: string) => void; onSaved: (menu: MenuDoc) => void; onDeleted: () => void
}) {
  const t = useT()
  const { config, getEntityConfig } = useConfig()
  const { localization } = config
  const adminLocale = (useLocale() as { code?: string } | undefined)?.code
  const { id } = doc
  const [problem, setProblem] = useState('')
  const initial = useRef<Draft>({ title: doc.title ?? '', key: doc.key ?? '', definition: readDefinition(doc.definition) }).current
  const updatedAt = useRef(doc.updatedAt)

  const send = useCallback(async (body: object, query: string): Promise<SaveResult> => {
    const result = await request<{ doc: MenuDoc }>(`/${id}?depth=0&${query}&seen=${encodeURIComponent(updatedAt.current)}`, 'PATCH', body)
    if (!result.ok) return { ok: false, conflict: result.status === 409, taken: result.refused?.key !== undefined, message: result.refused?.definition, offline: result.status === undefined }
    updatedAt.current = result.data.doc.updatedAt
    onSaved(result.data.doc)
    return { ok: true }
  }, [id, request, onSaved])
  const save = useCallback((draft: Draft) => send({ ...draft, _status: 'draft' }, 'draft=true'), [send])
  const publish = useCallback((draft: Draft) => send({ ...draft, _status: 'published' }, 'draft=false'), [send])
  const unpublish = useCallback(() => send({ _status: 'draft' }, 'draft=false'), [send])
  const dataOf = <T,>(result: Result<T>) => (result.ok ? result.data : undefined)
  const look = useCallback(async (definition: Draft['definition'], locale?: string) => dataOf(await request<Looked>('/look', 'POST', { definition, locale })), [request])
  const search = useCallback(async (text: string, locale?: string) => dataOf(await request<Offered>(`/pages?${new URLSearchParams({ q: text, ...(locale && { locale }) })}`)), [request])
  const loadFolders = useCallback(async () => dataOf(await request<{ folders: FolderChoice[] | null }>('/folders'))?.folders, [request])

  const duplicate = async () => {
    const result = await request<{ doc: MenuDoc }>(`/${id}/duplicate?draft=true&depth=0`, 'POST', { _status: 'draft' })
    if (result.ok) open(result.data.doc)
    else setProblem(t('The menu couldn’t be duplicated. Try again.'))
  }
  const remove = async () => {
    const result = await request(`/${id}`, 'DELETE')
    if (result.ok) onDeleted()
    else setProblem(t('The menu couldn’t be deleted. Try again.'))
  }
  const locales = localization ? localization.locales.map(({ code, label }) => ({ code, label: labelIn(label, t.language, code) })) : undefined
  const collections = useMemo(() => (settings.collections ?? []).map((slug) => ({ slug, label: labelIn((getEntityConfig({ collectionSlug: slug as never }) as ClientCollectionConfig | null)?.labels?.plural, t.language, slug) })), [settings.collections, getEntityConfig, t.language])
  return (
    <>
      <SetStepNav nav={[{ label: t('Menus'), url: `/collections/${slug}` }, { label: doc.title || t('Untitled menu') }]} />
      {problem && <p role="alert" style={{ padding: '0 24px 12px', color: 'var(--theme-error-600, var(--color-text-danger))' }}>{problem}</p>}
      <Builder
        initial={initial} published={published} changed={doc._status !== 'published'} readOnly={readOnly} settings={settings} collections={collections} locales={locales} defaultLocale={(localization && localization.defaultLocale) || undefined} adminLocale={adminLocale}
        save={save} publish={publish} unpublish={unpublish} look={look} search={search} loadFolders={loadFolders} onTitle={onTitle} onDuplicate={duplicate} onDelete={canDelete ? () => void remove() : undefined}
      />
    </>
  )
}

/** Payload's own edit view, as a second tab for fields a site adds to menus. */
export function MenuDetails(props: ComponentProps<typeof DefaultEditView>) {
  return <DefaultEditView {...props} />
}
