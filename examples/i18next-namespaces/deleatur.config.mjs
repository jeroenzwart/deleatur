// One directory per language, one file per namespace. The source names the namespace to clean:
// only `common.json` in every language directory is touched, `home.json` is left alone.
export default {
  locales: 'public/locales',
  source: 'en/common.json',
  include: ['src'],
}
