import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AppFooter from '../AppFooter.vue'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

describe('Application footer', () => {
  it.each(['fi', 'en'])(
    'shows copyright, MIT license and all service credits in %s',
    async (locale) => {
      const i18n = createI18n({ legacy: false, locale, messages: { fi, en } })
      const wrapper = mount(AppFooter, { global: { plugins: [i18n] } })
      try {
        const labels = locale === 'fi' ? fi : en
        expect(wrapper.element.tagName).toBe('FOOTER')
        expect(wrapper.text()).toContain(`© ${new Date().getFullYear()} Juha Karjalainen.`)
        const license = wrapper.get('a[href="https://opensource.org/license/mit"]')
        expect(license.text()).toBe(labels.footer.license)
        expect(license.attributes('target')).toBe('_blank')
        expect(license.attributes('rel')).toContain('noopener')
        expect(wrapper.get('h2').text()).toBe(labels.footer.sources)
        expect(wrapper.findAll('.service-credit').map((link) => link.attributes('href'))).toEqual([
          'https://www.themoviedb.org',
          'https://www.igdb.com',
          'https://boardgamegeek.com',
          'https://www.discogs.com',
          'https://books.google.com/',
        ])
        expect(wrapper.findAll('.service-credit-logo')).toHaveLength(5)
        expect(wrapper.findAll('.service-credit-logo')[4]!.attributes('src')).toBe('/google.svg')
        expect(wrapper.text()).toContain(labels.books.attribution)
        for (const source of ['tmdb', 'igdb', 'bgg', 'discogs'] as const)
          expect(wrapper.text()).toContain(labels[source].attribution)
        for (const service of ['TMDB', 'IGDB', 'BGG', 'Discogs'])
          expect(wrapper.text()).toContain(
            `This product uses the ${service} API but is not endorsed or certified by ${service}.`,
          )
        expect(wrapper.text()).toContain(labels.footer.thirdPartyNotice)
        i18n.global.locale.value = locale === 'fi' ? 'en' : 'fi'
        await wrapper.vm.$nextTick()
        expect(wrapper.get('h2').text()).toBe((locale === 'fi' ? en : fi).footer.sources)
      } finally {
        wrapper.unmount()
      }
    },
  )
})
