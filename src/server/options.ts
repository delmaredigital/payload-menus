import type { Access, CollectionConfig, PayloadRequest } from 'payload'
import type { Layout } from '../core/types.js'

export interface HrefArgs {
  /** The document, with its name, `slug`, and what you list in `fields`. */
  doc: Record<string, unknown> & { id: string | number }
  collection: string
  locale?: string
}
/** How menus link to the documents of a collection. */
export interface LinkedCollection {
  /**
   * The address of a document on your site. Return nothing for one that has no
   * page. Default: `/` and the slug, and `/` alone for the home page.
   */
  href?: (args: HrefArgs) => string | null | undefined
  /** More fields that `href` needs, such as `['publishedAt']`. */
  fields?: readonly string[]
  /** The field with the name visitors see. Default: the collection's `admin.useAsTitle`. */
  title?: string
}

export interface ExpectedMenu {
  key: string
  title: string
  /** Default: `bar`. */
  layout?: Layout
}

export interface MenusPluginOptions {
  /**
   * What menus can link to. A list, or the collections with how to link to them:
   * `{ pages: true, posts: { href: ({ doc }) => `/blog/${doc.slug}` } }`. Default: `['pages']`.
   */
  collections?: readonly string[] | Readonly<Record<string, LinkedCollection | true>>
  /** The places where your site's code shows a menu, such as the header. Editors choose which menu is in each, and there is only one in each. */
  menus?: readonly ExpectedMenu[]
  access?: {
    /** Who may see and change menus in the admin. Default: everyone who can sign in to it. */
    manage?: Access
  }
  /**
   * Runs when something changed that menus may show: a menu, a page they can link
   * to, or a folder. For sites that cache them: `onChange: () => revalidateTag('menus', { expire: 0 })`.
   */
  onChange?: (args: { req: PayloadRequest }) => void | Promise<void>
  /** Makes the preview in the builder look like your site. */
  preview?: {
    /** Addresses of your site's stylesheets, such as `['/site.css']`. */
    stylesheets?: readonly string[]
    /** Classes for the body of the preview, such as the one that sets your font. */
    className?: string
  }
  /** The slug of the collection. Default: `menus`. */
  slug?: string
  /** Changes the collection, for example to add a field or hooks. */
  overrides?: (collection: CollectionConfig) => CollectionConfig
  /** The name the menu block has in your Puck config, or `false` if you don't use it. Default: `Menu`. */
  puckBlock?: string | false
}

/** What the builder has to know about the site. It is in the admin's config, which everyone who signs in can read. */
export interface BuilderSettings {
  /** The collections that menus link to, in the order of the picker. */
  collections?: readonly string[]
  menus?: readonly ExpectedMenu[]
  /** Whether pages can have a Menu block, as far as the plugin knows. */
  block?: boolean
  preview?: MenusPluginOptions['preview']
}

export interface MenusContext {
  slug: string
  collections: Readonly<Record<string, LinkedCollection>>
  options: MenusPluginOptions
  manage: Access
  /** The keys of `options.menus`. */
  places: ReadonlySet<string>
}
