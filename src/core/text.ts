import type { LocalizedText } from './types.js'

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const own = (text: Record<string, string>, code: string | undefined) => (code !== undefined && Object.hasOwn(text, code) ? text[code] : undefined)

/** `de-AT` or `de_AT`, then `de`. */
const codesFor = (locale: string | undefined): string[] => {
  const parts = locale?.split(/[-_]/) ?? []
  return locale ? [locale, ...parts.map((_, index) => parts.slice(0, parts.length - index).join('-'))] : []
}

/** The text in this language, or nothing. A text without languages is in every language. */
export function textIn(text: LocalizedText | undefined, locale?: string): string {
  if (text === undefined || typeof text === 'string') return text ?? ''
  for (const code of codesFor(locale)) { const found = own(text, code); if (found) return found }
  return ''
}
/** The same, then in the site's own language, then in any. */
export function anyText(text: LocalizedText | undefined, locale?: string, fallback?: string): string {
  return textIn(text, locale) || textIn(text, fallback) || (isRecord(text) ? Object.values(text).find(Boolean) ?? '' : '')
}

/** The text with another value for one language. On a site without languages it stays a plain text. Nothing when nothing is left. */
export function withText(text: LocalizedText | undefined, value: string, locale?: string, fallback?: string): LocalizedText | undefined {
  if (locale === undefined) return value || undefined
  const all = typeof text === 'string' ? { [fallback ?? locale]: text } : { ...text }
  if (value) all[locale] = value
  else delete all[locale]
  return Object.keys(all).length ? all : undefined
}
