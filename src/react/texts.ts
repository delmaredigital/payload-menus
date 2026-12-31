/** What the menu itself says to visitors. Everything else comes from the menu. */
export interface MenuTexts {
  /** On the button that opens the menu on phones, and the name of the menu for screen readers. */
  menu: string
  close: string
  /** For screen readers, on the arrow beside a link: what it opens. `{name}` is the entry. */
  more: string
}
const TEXTS: Readonly<Record<string, MenuTexts>> = {
  en: { menu: 'Menu', close: 'Close', more: 'More under {name}' },
  de: { menu: 'Menü', close: 'Schließen', more: 'Mehr unter {name}' },
  es: { menu: 'Menú', close: 'Cerrar', more: 'Más en {name}' },
  fr: { menu: 'Menu', close: 'Fermer', more: 'Plus dans {name}' },
  it: { menu: 'Menu', close: 'Chiudi', more: 'Altro in {name}' },
  nl: { menu: 'Menu', close: 'Sluiten', more: 'Meer onder {name}' },
  pt: { menu: 'Menu', close: 'Fechar', more: 'Mais em {name}' },
}
export const textsFor = (locale: string | undefined, own?: Partial<MenuTexts>): MenuTexts => ({ ...(TEXTS[locale?.split(/[-_]/)[0]?.toLowerCase() ?? 'en'] ?? TEXTS.en!), ...own })
