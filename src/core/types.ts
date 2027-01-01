/** A text in one language, or one for each of the site's languages: `{ en: 'About', de: 'Über uns' }`. */
export type LocalizedText = string | Record<string, string>

/** A document in one of the collections the plugin links to. */
export interface PageRef { collection: string; id: string | number }

export type EntryType = 'page' | 'folder' | 'link' | 'heading' | 'languages'
export interface MenuEntry {
  id: string
  /**
   * `page` links to a document and takes its name, `folder` lists the pages of a
   * page-tree folder, `link` goes to any address, and `heading` has only a name.
   * `languages` lists the languages the open page is published in, each linking
   * to it in that language.
   */
  type: EntryType
  /** Without one, visitors see the name of the page or folder, or of the language they read in. */
  label?: LocalizedText
  /** A second line, shown where there is room: in dropdowns, columns and on phones. */
  description?: LocalizedText
  /** Of a `page`. A `folder` can have one too, which its name then links to. */
  page?: PageRef
  /** Of a `folder`: its id in the page tree. */
  folder?: string | number
  /** Of a `link`. */
  url?: LocalizedText
  newTab?: boolean
  /** Stands out as a button. Only at the top of a bar. */
  button?: boolean
  /** Only on phones, or only on larger screens. */
  showOn?: 'phone' | 'larger'
  /** The entries under this one. */
  items?: MenuEntry[]
}

export type Layout = 'bar' | 'columns' | 'list'
export interface MenuDefinition {
  /** `bar` has dropdowns and becomes a button on phones. `columns` is for footers, `list` for sidebars. */
  layout: Layout
  /** Of a `bar`: on screens narrower than this many pixels, it becomes a button. */
  collapseAt: number
  items: MenuEntry[]
}

/** An entry as visitors get it: with the name and address its page has now. */
export interface MenuItem {
  id: string
  label: string
  /** Without one, it is a heading. */
  href?: string
  description?: string
  /** Of a link to the open page in another language: that language, such as `de`. */
  lang?: string
  newTab?: true
  button?: true
  showOn?: 'phone' | 'larger'
  items?: MenuItem[]
}
export interface Menu {
  key: string
  layout: Layout
  collapseAt: number
  /** The language of its names, if the site has several. */
  locale?: string
  items: MenuItem[]
}
