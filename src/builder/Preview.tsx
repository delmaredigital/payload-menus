import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Menu } from '../core/types.js'
import { MenuView } from '../react/Menu.js'
import { menuStyles, widthStyles } from '../react/styles.js'
import type { BuilderSettings } from '../server/options.js'
import { useT } from './translate.js'
import { isNarrow, Segments } from './ui.js'

/** The widths are those of common screens, and the heights leave room for an open dropdown. */
const SIZES = { desktop: [1024, 620], tablet: [820, 620], phone: [390, 700] } as const
type Size = keyof typeof SIZES

const frameStyles = `
html{color-scheme:light}html[data-theme=dark]{color-scheme:dark}
html,body{margin:0;min-height:100%;background:Canvas;color:CanvasText}
body{font:16px/1.5 system-ui,sans-serif}
.pmp-bar{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:18px 28px;border-bottom:1px solid color-mix(in srgb,CanvasText 12%,Canvas)}
.pmp-logo{flex:none;width:96px;height:22px;border-radius:5px;background:color-mix(in srgb,CanvasText 14%,Canvas)}
.pmp-page{padding:36px 28px}
.pmp-columns{padding:40px 28px;border-top:1px solid color-mix(in srgb,CanvasText 12%,Canvas)}
.pmp-list{width:260px;max-width:100%;box-sizing:border-box;padding:28px}
.pm [data-marked=true]{outline:2px solid #1f8ac0!important;outline-offset:1px;border-radius:6px}
.pm .pm__drawer [data-marked=true]{outline-offset:-3px}
`

/** The menu itself in a page of its own, so that the width of the screen counts as it does for visitors. */
export function Preview({ menu, settings, reveal, onPick, empty }: { menu: Menu; settings?: BuilderSettings['preview']; reveal?: string; onPick: (id: string) => void; empty: boolean }) {
  const t = useT()
  const [size, setSize] = useState<Size>('desktop')
  const [dark, setDark] = useState(false)
  const [body, setBody] = useState<HTMLElement>()
  const [room, setRoom] = useState(0)
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [least, height] = SIZES[size]
  // As wide as there is room for, so that it is as large as it can be. A menu that needs more to show its bar gets it.
  const width = size === 'desktop' ? Math.max(least, Math.floor(room), Math.min(menu.collapseAt, 1600)) : least
  const scale = room ? Math.min(1, room / width) : 1

  useLayoutEffect(() => {
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(([entry]) => setRoom(Math.max(0, entry!.contentRect.width - 2)))
    observer.observe(stage.current!)
    return () => observer.disconnect()
  }, [])
  const start = () => { const inside = frame.current?.contentDocument; if (inside?.body && inside.URL !== 'about:blank') setBody(inside.body) }
  // The frame can be ready before React listens to it. On a phone, a phone is what there is room for.
  useEffect(() => { if (isNarrow()) setSize('phone'); if (frame.current?.contentDocument?.readyState === 'complete') start() }, [])
  const sheets = settings?.stylesheets?.join('\n') ?? ''
  useEffect(() => {
    if (!body) return
    const { head, documentElement } = body.ownerDocument
    head.replaceChildren(...sheets.split('\n').filter(Boolean).map((href) => Object.assign(body.ownerDocument.createElement('link'), { rel: 'stylesheet', href })))
    documentElement.lang = menu.locale ?? ''
    body.className = settings?.className ?? ''
  }, [body, sheets, settings?.className, menu.locale])
  useEffect(() => {
    if (!body) return
    const { documentElement } = body.ownerDocument
    // Sites say it in one of these ways.
    documentElement.dataset.theme = dark ? 'dark' : 'light'
    documentElement.classList.toggle('dark', dark)
  }, [body, dark])

  const click = (event: React.MouseEvent) => {
    const entry = (event.target as Element).closest?.('[data-entry]')
    if ((event.target as Element).closest?.('a')) event.preventDefault()
    // The pages of a folder belong to its entry.
    if (entry) onPick(entry.getAttribute('data-entry')!.split(':')[0]!)
  }
  const nothing = <p className="pmp-page">{empty ? t('Your menu appears here once it has entries.') : t('Visitors can’t see any of these entries yet.')}</p>
  const shown = menu.items.length ? <MenuView key={size} menu={menu} current="" reveal={reveal} marked={reveal} still /> : nothing
  return (
    <>
      <div className="pmb-stage__tools">
        <Segments label={t('Screen size')} value={size} options={[{ value: 'desktop', label: t('Desktop') }, { value: 'tablet', label: t('Tablet') }, { value: 'phone', label: t('Phone') }]} onChange={(value) => setSize(value as Size)} />
        <Segments label={t('Colors')} value={dark ? 'dark' : 'light'} options={[{ value: 'light', label: t('Light') }, { value: 'dark', label: t('Dark') }]} onChange={(value) => setDark(value === 'dark')} />
      </div>
      <div ref={stage} className="pmb-room" style={{ height: height * scale + 2 }}>
        <div className="pmb-screen" style={{ width: width * scale + 2, height: height * scale + 2 }}>
          <iframe ref={frame} title={t('Preview')} srcDoc="<!doctype html><html><head></head><body></body></html>" onLoad={start} style={{ width, height, transform: `scale(${scale})` }} />
        </div>
      </div>
      {body && createPortal(
        <div onClickCapture={click}>
          <style>{frameStyles + menuStyles + widthStyles(menu.collapseAt)}</style>
          {menu.layout === 'bar' && menu.items.length > 0 ? <div className="pmp-bar"><span className="pmp-logo" aria-hidden="true" />{shown}</div> : <div className={menu.items.length ? `pmp-${menu.layout}` : undefined}>{shown}</div>}
        </div>, body,
      )}
    </>
  )
}
