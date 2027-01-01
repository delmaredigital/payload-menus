# Changelog

Notable changes to `@delmaredigital/payload-menus`. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- **A language switch.** A new kind of entry lists the languages the open page is published in, each linking to that page in it, under the name of the language visitors read in. With a status for each language (Payload 4, or `localizeStatus` in Payload 3), a language the page is a draft in stays out. On a page in only one language, and on a site with one, visitors don't see it. It needs to know which page is open: pass it to `getMenu(payload, key, { locale, page: { collection, id } })`. In a Puck page, payload-puck gives it. Your `href` has to put the language into the address, such as `/de/about`.

## [0.1.1] - 2026-12-31

After updating, run `payload generate:importmap`: the list of menus has a new column.

### Added

- **Where it shows.** Each menu now has a setting for its place on the site, such as the header or footer, when you create it and at any time after. There is one menu in each place. Choosing a place that is taken replaces the other menu once you publish, and the builder says so before. The other menu is kept. The list of menus shows the place of each one.

### Changed

- **Only the setting puts a menu in a place.** Before, a menu got the key `header` when someone named it “Header”. Now its name alone doesn't do that.
- **Publishing a menu with the key of a place replaces the one that is there,** through the API too. Before, a new menu got another key, such as `header-2`, and a change was refused. It takes the right to see and change both menus. Keys that aren't in the `menus` option work as before.
- The key only shows for menus without a place.

### Fixed

- **`onChange` hears about folders on Payload 3.** With payload-page-tree, renaming a folder left the old name in menus that your site keeps in a cache, until a page or menu changed. The server's log also asked to move `menusPlugin()`, which didn't help. Payload 4 wasn't affected.

## [0.1.0] - 2026-12-31

The first release: a menu builder for the Payload admin, and the menus it makes.

### Added

- **The builder.** The entries of a menu on the left, the menu itself in the middle, and the settings of the selected entry on the right. Entries move by mouse, touch and arrow keys, and go up to three levels deep. It saves by itself, has undo, and shows the menu on a desktop, a tablet and a phone, in light and dark.
- **Entries that follow your pages.** An entry takes the name and address of its page. It disappears while the page isn't published, and the builder says so.
- **Folders of the page tree.** With `@delmaredigital/payload-page-tree`, one entry lists the published pages of a folder in the order of the tree.
- **Three layouts.** A bar with dropdowns that becomes a menu button on phones, columns for a footer, and a list for a sidebar.
- **`getMenu()` and `<Menu>`** for Next.js and any other React site, an API route for everything else, and a block for Puck. With payload-puck 0.20, the menu arrives with the page.
- **Several languages** for the menu, and a builder in English, German, Spanish and French.
- **Payload 3 and 4**, on Postgres, SQLite and MongoDB.
