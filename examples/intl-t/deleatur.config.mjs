import { LiteralParser, PropertyParser } from '@jeroenzwart/deleatur'

// intl-t reads a message as a property chain (t.homepage.title) or by its path
// (t('tasks.count')), so this project runs both parsers.
export default {
  locales: 'src/locales',
  source: 'en.json',
  include: ['src'],
  parsers: [PropertyParser.create({ accessors: ['t'] }), LiteralParser.create()],
}
