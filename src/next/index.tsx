'use client'

import NextLink from 'next/link.js'
import { usePathname } from 'next/navigation.js'
import type { ElementType } from 'react'
import { Menu as BaseMenu, type MenuProps } from '../react/Menu.js'

export type { MenuProps } from '../react/Menu.js'

// next/link is CommonJS. Bundlers and Node don't agree on where its default export is.
const Link = ((NextLink as unknown as { default?: ElementType }).default ?? NextLink) as ElementType

/** The same menu, with Next.js' links and the page that is open. */
export function Menu(props: MenuProps) {
  const path = usePathname()
  return <BaseMenu Link={Link} current={path ?? undefined} {...props} />
}
