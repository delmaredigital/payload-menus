'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ElementType, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { pathOf, safeHref } from '../core/href.js'
import type { Menu as MenuData, MenuItem } from '../core/types.js'
import { menuStyles, widthStyles } from './styles.js'
import { textsFor, type MenuTexts } from './texts.js'

export interface MenuProps {
  /** From `getMenu()`. Nothing is shown without one. */
  menu: MenuData | null | undefined
  /** What the menu is called for screen readers, such as `Main` or `Footer`. Give each menu on a page its own. */
  label?: string
  /** The address of the open page, to mark it. Default: the browser's, once the page has loaded. */
  current?: string
  /** What links are made with, such as Next.js' `Link`. Default: `a`. */
  Link?: ElementType
  texts?: Partial<MenuTexts>
  className?: string
}
/** For the preview in the builder. */
export interface ViewProps extends MenuProps {
  /** Opens what is needed to see this entry, without taking the focus. */
  reveal?: string
  marked?: string
  still?: boolean
}

/** Between a dropdown and the edge of the screen. */
const EDGE = 8

const Arrow = () => <svg className="pm__arrow" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
/** From the top to the entry, or nothing if it isn't there. */
function trail(items: readonly MenuItem[], fits: (item: MenuItem) => boolean): string[] {
  for (const item of items) {
    if (fits(item)) return [item.id]
    const below = trail(item.items ?? [], fits)
    if (below.length) return [item.id, ...below]
  }
  return []
}
const only = (items: readonly MenuItem[], hidden: 'phone' | 'larger'): MenuItem[] =>
  items.filter(({ showOn }) => showOn !== hidden).map((item) => (item.items ? { ...item, items: only(item.items, hidden) } : item)).filter((item) => item.href || item.items?.length)

interface Around {
  Link: ElementType
  path?: string
  texts: MenuTexts
  marked?: string
}

function Anchor({ item, className, around, children }: { item: MenuItem; className: string; around: Around; children?: ReactNode }) {
  const { Link, path, marked } = around
  // Checked here too: a page builder can hand over what someone stored in the page.
  const href = safeHref(item.href)
  const mark = marked === item.id || (marked !== undefined && item.id.startsWith(`${marked}:`)) ? true : undefined
  const inside = <>{item.label}{children}</>
  if (!href) return <span className={`${className} pm__name`} data-entry={item.id} data-marked={mark}>{inside}</span>
  const outside = /^[a-z][a-z0-9+.-]*:|^\/\//i.test(href)
  const Tag = outside ? 'a' : Link
  return <Tag href={href} className={className} data-entry={item.id} data-marked={mark} aria-current={path !== undefined && pathOf(href) === path ? 'page' : undefined} {...(item.newTab && { target: '_blank', rel: 'noopener noreferrer' })}>{inside}</Tag>
}
const Text = ({ item }: { item: MenuItem }) => (item.description ? <span className="pm__text">{item.description}</span> : null)

/** Entries that are all in sight: in a dropdown, a column or a list. */
function Plain({ items, around }: { items: readonly MenuItem[]; around: Around }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id} data-show={item.showOn}>
          <Anchor item={item} className="pm__link" around={around}><Text item={item} /></Anchor>
          {item.items?.length ? <Plain items={item.items} around={around} /> : null}
        </li>
      ))}
    </ul>
  )
}

function Bar({ items, around, reveal }: { items: readonly MenuItem[]; around: Around; reveal?: readonly string[] }) {
  const [open, setOpen] = useState<string>()
  /** Opened with a click, so it stays when the pointer leaves. */
  const pinned = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const root = useRef<HTMLUListElement>(null)
  const id = useId()
  const show = useCallback((next: string | undefined, pin = false) => { clearTimeout(timer.current); pinned.current = pin && next !== undefined; setOpen(next) }, [])
  const first = reveal?.[0]
  const inPanel = (reveal?.length ?? 0) > 1
  useEffect(() => { if (first !== undefined) { pinned.current = true; setOpen((now) => (inPanel || now === first ? first : undefined)) } }, [first, inPanel])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (open === undefined) return
    const { ownerDocument } = root.current!
    const away = (event: Event) => { if (!root.current?.contains(event.target as Node)) show(undefined) }
    ownerDocument.addEventListener('pointerdown', away)
    return () => ownerDocument.removeEventListener('pointerdown', away)
  }, [open, show])
  // After going to another page, whatever was open is in the way.
  const { path } = around
  useEffect(() => show(undefined), [path, show])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || open === undefined) return
    event.stopPropagation()
    const entry = root.current?.querySelector<HTMLElement>(`:scope>li[data-open=true]`)
    if (entry?.contains(entry.ownerDocument.activeElement)) entry.querySelector<HTMLElement>('[aria-expanded]')?.focus()
    show(undefined)
  }
  return (
    <ul className="pm__bar" ref={root} onKeyDown={onKeyDown}>
      {items.map((item) => {
        const { items: below, button } = item
        const isOpen = open === item.id
        const inside = path !== undefined && trail(below ?? [], ({ href }) => pathOf(href) === path).length > 0
        const look = button ? ' pm__button' : ''
        if (!below?.length) return <li key={item.id} className="pm__entry"><Anchor item={item} className={`pm__top${look}`} around={around} /></li>
        const toggle = { 'aria-expanded': isOpen, 'aria-controls': `${id}${item.id}`, onClick: () => (isOpen && pinned.current ? show(undefined) : show(item.id, true)) }
        const mark = around.marked === item.id ? true : undefined
        return (
          <li
            key={item.id} className="pm__entry" data-open={isOpen} data-inside={inside || undefined}
            onPointerEnter={(event: PointerEvent) => { if (event.pointerType === 'mouse') { if (!isOpen) show(item.id); else clearTimeout(timer.current) } }}
            onPointerLeave={(event: PointerEvent) => { if (event.pointerType === 'mouse' && !pinned.current) { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen((now) => (now === item.id ? undefined : now)), 180) } }}
            onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) show(undefined) }}
          >
            {item.href
              ? <><Anchor item={item} className={`pm__top pm__top--link${look}`} around={around} /><button type="button" className="pm__more" aria-label={around.texts.more.replace('{name}', item.label)} {...toggle}><Arrow /></button></>
              : <button type="button" className={`pm__top${look}`} data-entry={item.id} data-marked={mark} {...toggle}>{item.label}<Arrow /></button>}
            <Panel id={`${id}${item.id}`} items={below} open={isOpen} around={around} />
          </li>
        )
      })}
    </ul>
  )
}

/** Always there, so that search engines and visitors without JavaScript have its links in the page. */
function Panel({ id, items, open, around }: { id: string; items: readonly MenuItem[]; open: boolean; around: Around }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shift, setShift] = useState(0)
  useLayoutEffect(() => {
    if (!open) return setShift(0)
    const panel = ref.current!
    const { documentElement, defaultView } = panel.ownerDocument
    // Kept inside the screen on both sides, whichever side the page is read from.
    const place = () => setShift((now) => {
      const { left, right } = panel.getBoundingClientRect()
      const [from, to] = [left - now, right - now]
      return Math.max(EDGE - from, Math.min(0, documentElement.clientWidth - EDGE - to))
    })
    place()
    defaultView?.addEventListener('resize', place)
    return () => defaultView?.removeEventListener('resize', place)
  }, [open])
  const groups = items.filter(({ items }) => items?.length).length
  return (
    <div className="pm__panel" id={id} ref={ref} hidden={!open} data-groups={groups > 0 || undefined} style={{ ...(groups && { '--pm-columns': Math.min(4, items.length) }), ...(shift && { translate: `${shift}px` }) } as CSSProperties}>
      <Plain items={items} around={around} />
    </div>
  )
}

function Folds({ items, around, open, onToggle }: { items: readonly MenuItem[]; around: Around; open: ReadonlySet<string>; onToggle: (id: string) => void }) {
  const id = useId()
  return (
    <ul>
      {items.map((item) => {
        const { items: below, button } = item
        if (!below?.length) return <li key={item.id}><div className="pm__row"><Anchor item={item} className={button ? 'pm__button' : 'pm__link'} around={around}><Text item={item} /></Anchor></div></li>
        const isOpen = open.has(item.id)
        const toggle = { type: 'button' as const, 'aria-expanded': isOpen, 'aria-controls': `${id}${item.id}`, onClick: () => onToggle(item.id) }
        return (
          <li key={item.id}>
            <div className="pm__row">
              {item.href
                ? <><Anchor item={item} className="pm__link" around={around}><Text item={item} /></Anchor><button {...toggle} className="pm__more" aria-label={around.texts.more.replace('{name}', item.label)}><Arrow /></button></>
                : <button {...toggle} className="pm__toggle" data-entry={item.id} data-marked={around.marked === item.id ? true : undefined}><span>{item.label}<Text item={item} /></span><Arrow /></button>}
            </div>
            <div id={`${id}${item.id}`} hidden={!isOpen}><Folds items={below} around={around} open={open} onToggle={onToggle} /></div>
          </li>
        )
      })}
    </ul>
  )
}

/** Without a framework, nobody tells when the page changes. A router's own path is better: see `/next`. */
function useBrowserPath(given: string | undefined): string | undefined {
  const [path, setPath] = useState<string>()
  useEffect(() => {
    if (given !== undefined) return
    const read = () => setPath(pathOf(location.pathname))
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [given])
  return given === undefined ? path : pathOf(given)
}

export function MenuView({ menu, label, current, Link = 'a', texts: own, className, reveal, marked, still }: ViewProps) {
  const path = useBrowserPath(current)
  const texts = useMemo(() => textsFor(menu?.locale, own), [menu?.locale, own])
  const [drawer, setDrawer] = useState(false)
  const [folds, setFolds] = useState<ReadonlySet<string>>(new Set())
  const dialog = useRef<HTMLDialogElement>(null)
  const root = useRef<HTMLElement>(null)
  const items = menu?.items ?? []
  const width = menu?.collapseAt ?? 0
  const around: Around = { Link, path, texts, marked }

  const openDrawer = () => { setFolds(new Set(trail(items, ({ href }) => path !== undefined && pathOf(href) === path))); setDrawer(true) }
  useEffect(() => { if (drawer && !still && !dialog.current?.open) dialog.current?.showModal() }, [drawer, still])
  /** The browser's own way, which gives the focus back to the button. Without it, the focus would be gone. */
  const closeDrawer = useCallback(() => { if (still || !dialog.current?.open) setDrawer(false); else dialog.current.close() }, [still])
  useEffect(() => closeDrawer(), [path, closeDrawer])
  // On a screen that got wider, the page behind it would stay out of reach.
  useEffect(() => {
    const view = root.current?.ownerDocument.defaultView
    if (!drawer || !view?.matchMedia) return
    const wide = view.matchMedia(`(min-width:${width}px)`)
    const close = () => { if (wide.matches) closeDrawer() }
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [drawer, width, closeDrawer])

  const way = useMemo(() => (reveal === undefined ? undefined : trail(items, ({ id }) => id === reveal)), [reveal, items])
  const wayKey = way?.join()
  useEffect(() => {
    if (!way?.length) return
    setFolds((now) => new Set([...now, ...way.slice(0, -1)]))
    const view = root.current?.ownerDocument.defaultView
    if (view?.matchMedia && !view.matchMedia(`(min-width:${width}px)`).matches) setDrawer(true)
  }, [wayKey])

  if (!menu || !items.length) return null
  const { layout } = menu
  return (
    <nav ref={root} className={`pm${className ? ` ${className}` : ''}`} aria-label={label ?? texts.menu} data-width={width} data-layout={layout}>
      <style href="payload-menus" precedence="medium">{menuStyles}</style>
      <style href={`payload-menus-${width}`} precedence="medium">{widthStyles(width)}</style>
      {layout === 'columns' && <Columns items={items} around={around} />}
      {layout === 'list' && <div className="pm__list"><Plain items={items} around={around} /></div>}
      {layout === 'bar' && (
        <>
          <Bar items={only(items, 'phone')} around={around} reveal={way} />
          <button type="button" className="pm__open" aria-haspopup="dialog" aria-expanded={drawer} onClick={openDrawer}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" /></svg>{texts.menu}</button>
          {drawer && (
            <dialog
              ref={dialog} className="pm__drawer" aria-label={label ?? texts.menu} data-still={still || undefined} {...(still && { open: true })} onClose={() => setDrawer(false)}
              onClick={(event: MouseEvent) => {
                // Also for a place on the same page, where no other page comes to close it. A new tab leaves everything as it is.
                const link = still || event.metaKey || event.ctrlKey || event.shiftKey ? null : (event.target as Element).closest('a')
                if (event.target === dialog.current || (link && link.target !== '_blank')) closeDrawer()
              }}
            >
              <div className="pm__head"><button type="button" className="pm__close" onClick={closeDrawer}>{texts.close}</button></div>
              <Folds items={only(items, 'larger')} around={around} open={folds} onToggle={(id) => setFolds((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next })} />
            </dialog>
          )}
        </>
      )}
    </nav>
  )
}

function Columns({ items, around }: { items: readonly MenuItem[]; around: Around }) {
  return (
    <ul className="pm__columns" data-flat={items.every(({ items }) => !items?.length) || undefined}>
      {items.map((item) => (
        <li key={item.id} data-show={item.showOn}>
          <Anchor item={item} className={`pm__link${item.items?.length ? ' pm__name' : ''}`} around={around}><Text item={item} /></Anchor>
          {item.items?.length ? <Plain items={item.items} around={around} /> : null}
        </li>
      ))}
    </ul>
  )
}

/**
 * Shows a menu: a bar with dropdowns that becomes a button on phones, columns or
 * a list, as its editors chose. Its colors follow the page, and every `--pm-…`
 * variable can be changed in your own CSS.
 */
export const Menu = (props: MenuProps) => <MenuView menu={props.menu} label={props.label} current={props.current} Link={props.Link} texts={props.texts} className={props.className} />
