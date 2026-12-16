// i18n-js reads the locale files of a Rails application: YAML with the language as the top-level
// key. That key is not part of the keys, so the code names `nav.home`, not `en.nav.home`.
export default {
  locales: 'config/locales',
  source: 'en.yml',
  include: ['app'],
}
