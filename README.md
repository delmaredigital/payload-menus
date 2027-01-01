# @delmaredigital/payload-menus

A visual menu builder plugin for [Payload CMS](https://payloadcms.com). Editors put together the header, footer and sidebar of a site in the admin panel, and see the real menu while they do. Entries follow your pages: rename, move or unpublish one, and every menu is right.

![The menu builder in the Payload admin: the entries on the left, the menu with an open dropdown in the middle, and the settings of the selected entry on the right](https://plugins.delmaredigital.com/images/menus/builder.png)

**Documentation:** [plugins.delmaredigital.com/docs/menus](https://plugins.delmaredigital.com/docs/menus) · [Overview](https://plugins.delmaredigital.com/menus)

[![npm version](https://img.shields.io/npm/v/@delmaredigital/payload-menus)](https://www.npmjs.com/package/@delmaredigital/payload-menus) [![MIT license](https://img.shields.io/npm/l/@delmaredigital/payload-menus)](LICENSE) [![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/delmaredigital/payload-menus)

> **Prerelease.** Expect API changes and database migrations before 1.0. Read the [known limitations](https://plugins.delmaredigital.com/docs/menus/known-limitations) first.

## Features

- **Visual builder** with drag and drop, arrow keys, undo and a live preview for desktop, tablet and phone, in light and dark
- **Entries that follow your pages:** names and addresses are looked up, and pages that aren't published stay out
- **Folders** of [payload-page-tree](https://github.com/delmaredigital/payload-page-tree) as entries that fill themselves
- **A finished menu for visitors:** dropdowns, a phone menu, footer columns and sidebars, usable by keyboard and screen reader
- **Your look:** colors follow the page, and CSS variables change the rest
- **Several languages** for your visitors and for the builder, with a language switch that links to the open page in each language it is published in
- **A block for Puck**, and an API route for sites that don't use React

## Install

```bash
pnpm add @delmaredigital/payload-menus
```

| Dependency | Version |
|------------|---------|
| `payload` and `@payloadcms/ui` | 3.97.0 or later 3.x, or 4.0.0-beta.15 or later 4.x |
| `next` | >= 15.2.9 and < 17 |
| `react` and `react-dom` | 19 |
| `node` | >= 22.23.5 |
| Database | Postgres, SQLite or MongoDB |

## Quick Start

### 1. Add the plugin

```ts
// src/payload.config.ts
import { buildConfig } from 'payload'
import { menusPlugin } from '@delmaredigital/payload-menus'

export default buildConfig({
  // ...
  plugins: [
    // After the plugins that add your pages and the page tree.
    menusPlugin({
      collections: ['pages'],
      menus: [{ key: 'header', title: 'Header' }, { key: 'footer', title: 'Footer', layout: 'columns' }],
    }),
  ],
})
```

### 2. Update the import map and the database

```bash
npx payload generate:importmap
```

On Postgres or SQLite in production, also create and run a migration:

```bash
npx payload migrate:create
npx payload migrate
```

### 3. Show a menu

```tsx
// app/(frontend)/layout.tsx
import config from '@payload-config'
import { getPayload } from 'payload'
import { getMenu } from '@delmaredigital/payload-menus'
import { Menu } from '@delmaredigital/payload-menus/next'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const payload = await getPayload({ config })
  return (
    <html lang="en">
      <body>
        <header>
          <Menu menu={await getMenu(payload, 'header')} label="Main" />
        </header>
        {children}
      </body>
    </html>
  )
}
```

Then open **Menus** in the admin, create the header, add your pages and publish it.

## Development

```bash
pnpm install
pnpm dev            # a test site at http://localhost:3220, signed in at /admin
pnpm test           # on SQLite
pnpm test:postgres  # on a Postgres of its own
pnpm typecheck
```

For Payload 4, install `compat/payload-4` with `pnpm install --ignore-workspace` and run `pnpm test:payload-4`.

## Thanks

To [Lorin Muehlebach](https://github.com/LorinMuehlebach), whose [menu for payload-puck](https://github.com/delmaredigital/payload-puck/issues/97) showed us what a good one needs.

## License

MIT
