/* Without React, so that the server can use it too. */

/** One text for each plural category a language has. `Intl.PluralRules` picks one by the value `count`. */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }
/** Translations by the English text. For a plural, that is its `other`. */
export type Texts = Readonly<Record<string, string | Plural>>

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
