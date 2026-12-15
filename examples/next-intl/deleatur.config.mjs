import { LiteralParser } from '@jeroenzwart/deleatur'

// next-intl splits a key over two places: useTranslations('HomePage') and then t('title').
// No built-in parser can join those, so this project brings its own.
const namespaceParser = {
  name: 'next-intl',
  parse(file) {
    const usages = []
    const hooks = /(\w+) = (?:await )?(?:useTranslations|getTranslations)\('([^']+)'\)/g
    for (const [, translate, namespace] of file.content.matchAll(hooks)) {
      const calls = new RegExp(String.raw`\b${translate}(?:\.\w+)?\(\s*(?:'([^']+)'|"([^"]+)")?`, 'g')
      for (const [, single, double] of file.content.matchAll(calls)) {
        const key = single ?? double
        // A call without a plain string can name any key of the namespace.
        usages.push(key === undefined ? { pattern: `${namespace}.*` } : { key: `${namespace}.${key}` })
      }
    }

    return usages
  },
}

export default {
  locales: 'messages',
  source: 'en.json',
  include: ['src'],
  parsers: [LiteralParser.create(), namespaceParser],
}
