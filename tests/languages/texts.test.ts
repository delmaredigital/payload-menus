import { describe, expect, it } from 'vitest'
import { de } from '../../src/builder/languages/de.js'
import { es } from '../../src/builder/languages/es.js'
import { fr } from '../../src/builder/languages/fr.js'
import { createT, type Plural, type Texts } from '../../src/builder/translate.js'
import * as problems from '../../src/core/validate.js'
import { filesIn, textsUsed, untranslated } from './source.js'

const used = textsUsed(filesIn('builder', 'admin', 'server'))
for (const text of Object.values(problems)) if (typeof text === 'string') used.set(text, 'core/validate')
const holes = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort()
const forms = (text: string | Plural) => (typeof text === 'string' ? [text] : Object.values(text))

describe.each(Object.entries({ de, es, fr } satisfies Record<string, Texts>))('the dictionary %s', (language, texts) => {
  it('has every text that the screens use, and no other', () => {
    expect([...used].filter(([text]) => !Object.hasOwn(texts, text)).map(([text, where]) => `${where}: ${text}`)).toEqual([])
    expect(Object.keys(texts).filter((text) => !used.has(text))).toEqual([])
  })
  it('fills the same places', () => {
    for (const [text, translation] of Object.entries(texts)) for (const form of forms(translation)) expect([text, holes(form)]).toEqual([text, holes(text)])
  })
  it('has each form of a plural that the language needs', () => {
    const { pluralCategories } = new Intl.PluralRules(language).resolvedOptions()
    // `many` is for a million and more, where `other` does.
    for (const translation of Object.values(texts)) if (typeof translation === 'object') expect(Object.keys(translation).sort()).toEqual(pluralCategories.filter((category) => category !== 'many').sort())
  })
})

describe('the screens', () => {
  it('show no English that nobody can translate', () => {
    expect(filesIn('builder', 'admin').flatMap((file) => untranslated(file))).toEqual([])
  })
  it('pick the right plural, and let a site say things differently', () => {
    const t = createT('de', { Publish: 'Freigeben' }, de)
    const pages = { one: '{count} page', other: '{count} pages' }
    expect([t(pages, { count: 1 }), t(pages, { count: 2 }), t('Publish'), createT()(pages, { count: 1 })]).toEqual(['1 Seite', '2 Seiten', 'Freigeben', '1 page'])
    expect(createT('xx-invalid-locale-name')('Moved “{name}”.', { name: '{count}' })).toBe('Moved “{count}”.')
  })
})
