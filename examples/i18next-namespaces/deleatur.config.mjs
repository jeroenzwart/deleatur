// One directory per language, one file per namespace. The source names the language directory,
// so every namespace is read and cleaned. `source: 'en/common.json'` would clean that one only.
export default {
  locales: 'public/locales',
  source: 'en',
  include: ['src'],
}
