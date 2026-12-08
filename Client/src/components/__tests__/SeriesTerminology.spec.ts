import { expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { manualGroupTextKey } from '../../models/catalogGroups'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

it('contains no franchise terminology in Finnish UI strings', () => {
  function strings(value: unknown): string[] {
    if (typeof value === 'string') return [value]
    return value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []
  }
  expect(strings(fi).filter((value) => /franchi/i.test(value))).toEqual([])
})

it.each([
  [1, 'Elokuvasarja'],
  [2, 'TV-sarjakokonaisuus'],
  [3, 'Videopelisarja'],
  ['', 'Sarja tai kokonaisuus'],
] as const)(
  'uses the Finnish category term for filter %s and preserves its English text',
  (type, expected) => {
    const i18n = createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })
    expect(i18n.global.t(manualGroupTextKey(type, 'filter'))).toBe(expected)
    i18n.global.locale.value = 'en'
    expect(i18n.global.t(manualGroupTextKey(type, 'filter'))).toBe(en.catalogGroups.filter)
  },
)

it.each([1, 3])(
  'uses category-specific Finnish linking messages and unchanged English wording (%s)',
  (type) => {
    const i18n = createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })
    const term = type === 1 ? 'elokuvasarjaan' : 'videopelisarjaan'
    expect(i18n.global.t(manualGroupTextKey(type, 'linked'), { name: 'Example' })).toBe(
      `Example liitettiin ${term}.`,
    )
    i18n.global.locale.value = 'en'
    for (const key of [
      'linked',
      'linkTitle',
      'link',
      'linkError',
      'loadError',
      'nameRequired',
      'local',
    ])
      expect(i18n.global.t(manualGroupTextKey(type, key), { name: 'Example' })).toBe(
        i18n.global.t(`manualFranchises.${key}`, { name: 'Example' }),
      )
  },
)
