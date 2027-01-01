import { createContext, Suspense, use, useContext, useMemo, type ReactNode } from 'react'
import { createT, type Texts } from './createT.js'

export { createT, mark, type Plural, type Texts, type Translate } from './createT.js'

/*
 * The builder in the language of the person who uses it. The English in the code
 * is the key, so a text nobody translated shows in English.
 */

/** Loaded only for those who use them. */
const LANGUAGES: Readonly<Record<string, () => Promise<Texts>>> = {
  de: () => import('./languages/de.js').then(({ de }) => de),
  es: () => import('./languages/es.js').then(({ es }) => es),
  fr: () => import('./languages/fr.js').then(({ fr }) => fr),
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
