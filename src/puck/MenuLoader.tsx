'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { readMenu } from '../core/readMenu.js'
import type { Menu as MenuData } from '../core/types.js'
import { Menu, type MenuProps } from '../next/index.js'

/** The menu that came with the page: nothing if that says there is none. Without word of it, such as in the editor, it is loaded here. */
export function MenuLoader({ id, loaded, url, locale, missing, ...rest }: Omit<MenuProps, 'menu'> & { id: string | number; loaded?: unknown; url: string; locale?: string; missing?: ReactNode }) {
  const [found, setFound] = useState<{ from: string; menu: MenuData | null }>()
  const waits = loaded === undefined
  const from = `${url}/live/${encodeURIComponent(id)}?by=id${locale ? `&locale=${encodeURIComponent(locale)}` : ''}`
  useEffect(() => {
    if (!waits) return
    let here = true
    fetch(from)
      .then(async (response) => (response.ok ? ((await response.json()) as { menu?: unknown }).menu : null))
      .then((menu) => { if (here) setFound({ from, menu: readMenu(menu) }) })
      .catch(() => { if (here) setFound({ from, menu: null }) })
    return () => { here = false }
  }, [from, waits])
  const menu = useMemo(() => (waits ? undefined : readMenu(loaded)), [waits, loaded]) ?? (waits && found?.from === from ? found.menu : undefined)
  if (menu?.items.length) return <Menu {...rest} menu={menu} />
  return waits && found?.from !== from ? null : missing
}
