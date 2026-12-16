import { PropertyParser } from '@jeroenzwart/deleatur'

// typesafe-i18n keeps every language in a TypeScript module, `src/i18n/<language>/index.ts`, and
// the code reads a message as a property chain: LL.nav.home().
export default {
  locales: 'src/i18n',
  source: 'en/index.ts',
  include: ['src'],
  parsers: [PropertyParser.create({ accessors: ['LL', '$LL'] })],
}
