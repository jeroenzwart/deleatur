import { CallParser, LiteralParser } from '@jeroenzwart/deleatur'

// next-intl splits a key over two places: useTranslations('HomePage') and then t('title').
// The call parser joins them when it knows the hooks that give the keys a prefix. `common` is
// the second translate function of HomePage.tsx.
export default {
  locales: 'messages',
  source: 'en.json',
  include: ['src'],
  parsers: [
    LiteralParser.create(),
    CallParser.create({
      functions: ['t', 'common'],
      scopes: ['useTranslations', 'getTranslations'],
    }),
  ],
}
