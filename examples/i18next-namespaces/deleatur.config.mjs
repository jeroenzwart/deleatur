import { CallParser, LiteralParser } from '@jeroenzwart/deleatur'

// One directory per language, one file per namespace. The source names the language directory,
// so every namespace is read and cleaned. `source: 'en/common.json'` would clean that one only.
// The call parser reads from `useTranslation('home')` which namespace a `t('title')` is about,
// so the `title` of `home` is unused although `Layout.tsx` uses the `title` of `common`.
export default {
  locales: 'public/locales',
  source: 'en',
  include: ['src'],
  parsers: [
    LiteralParser.create(),
    CallParser.create({ functions: ['t'], hooks: ['useTranslation'] }),
  ],
}
