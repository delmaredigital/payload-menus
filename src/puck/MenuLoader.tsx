'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { Menu as MenuData } from '../core/types.js'
import { Menu, type MenuProps } from '../next/index.js'

const isMenu = (value: unknown): value is MenuData => typeof value === 'object' && value !== null && Array.isArray((value as MenuData).items) && typeof (value as MenuData).collapseAt === 'number'

/** The menu that came with the page. In the editor, and on a page that brought none, it is loaded here. */
export function MenuLoader({ id, loaded, url, locale, missing, ...rest }: Omit<MenuProps, 'menu'> & { id: string | number; loaded?: unknown; url: string; locale?: string; missing?: ReactNode }) {
  const [found, setFound] = useState<MenuData | null>()
  const ready = isMenu(loaded) ? loaded : undefined
  const waits = loaded === undefined
  useEffect(() => {
    if (!waits) return
    let here = true
    setFound(undefined)
    fetch(`${url}/live/${encodeURIComponent(id)}?by=id${locale ? `&locale=${encodeURIComponent(locale)}` : ''}`)
      .then(async (response) => (response.ok ? ((await response.json()) as { menu?: unknown }).menu : null))
      .then((menu) => { if (here) setFound(isMenu(menu) ? menu : null) })
      .catch(() => { if (here) setFound(null) })
    return () => { here = false }
  }, [id, url, locale, waits])
  const menu = ready ?? found
  return menu?.items.length ? <Menu {...rest} menu={menu} /> : menu === undefined && waits ? null : missing
}
