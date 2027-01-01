# Changelog

Notable changes to `@delmaredigital/payload-menus`. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.1] - 2026-12-31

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
