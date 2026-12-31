import { createContext, Suspense, use, useContext, useMemo, type ReactNode } from 'react'

/*
 * The builder in the language of the person who uses it. The English in the code
 * is the key, so a text nobody translated shows in English.
 */

/** One text for each plural category a language has. `Intl.PluralRules` picks one by the value `count`. */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }
/** Translations by the English text. For a plural, that is its `other`. */
export type Texts = Readonly<Record<string, string | Plural>>

/** Loaded only for those who use them. */
const LANGUAGES: Readonly<Record<string, () => Promise<Texts>>> = {
  de: () => import('./languages/de.js').then(({ de }) => de),
  es: () => import('./languages/es.js').then(({ es }) => es),
  fr: () => import('./languages/fr.js').then(({ fr }) => fr),
}

export interface Translate {
  /** `t('Remove {name}', { name })`, or `t({ one: '{count} page', other: '{count} pages' }, { count })`. Always a whole sentence: other languages have another order. */
  (text: string | Plural, values?: Readonly<Record<string, string | number>>): string
  language: string
}
/** Marks a text that is translated later, where it is shown. */
export const mark = <Text extends string>(text: Text): Text => text

const isLocale = (language: string) => { try { return Intl.PluralRules.supportedLocalesOf(language).length > 0 } catch { return false } }
export function createT(language = 'en', ...layers: readonly (Texts | undefined)[]): Translate {
  const locale = isLocale(language) ? language : 'en'
  const t = (text: string | Plural, values: Readonly<Record<string, string | number>> = {}): string => {
    const english = typeof text === 'string' ? text : text.other
    const found = layers.find((texts) => texts && Object.hasOwn(texts, english))?.[english]
    const words = found ?? text
    const chosen = typeof words === 'string' ? words : (typeof values.count === 'number' && words[new Intl.PluralRules(found === undefined ? 'en' : locale).select(values.count)]) || words.other
    // In one go, so that nothing in a value is taken for another place to fill.
    return chosen.replace(/\{(\w+)\}/g, (hole, name: string) => { const value = Object.hasOwn(values, name) ? values[name]! : hole; return typeof value === 'number' ? value.toLocaleString(locale) : value })
  }
  return Object.assign(t, { language })
}

const loaded = new Map<string, Promise<Texts | undefined>>()
/** Undefined when there is nothing to load. Without its file, such as after an update of the site, English is still there. */
function load(language: string) {
  const start = LANGUAGES[language] ?? LANGUAGES[language.split(/[-_]/)[0]!]
  if (start && !loaded.has(language)) loaded.set(language, start().catch(() => undefined))
  return loaded.get(language)
}

export const TranslateContext = createContext(createT())
export const useT = () => useContext(TranslateContext)

function Translated({ language, own, children }: { language: string; own?: Texts; children: ReactNode }) {
  const loading = load(language)
  const dictionary = loading && use(loading)
  const t = useMemo(() => createT(language, own, dictionary), [language, own, dictionary])
  return <TranslateContext value={t}>{children}</TranslateContext>
}
/** Everything inside speaks this language. It waits for the texts, so nobody sees English first. */
export const Language = ({ language, own, children }: { language: string; /** What the site says differently. */ own?: Texts; children: ReactNode }) =>
  <Suspense fallback={null}><Translated language={language} own={own}>{children}</Translated></Suspense>
