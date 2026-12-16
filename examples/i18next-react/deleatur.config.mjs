import { LiteralParser, PluralParser } from '@jeroenzwart/deleatur'

// i18next adds _one or _other to `cart.item`, depending on the count: the plural parser keeps
// those forms for as long as the code names the key without its suffix.
export default {
  locales: 'src/locales',
  source: 'en.json',
  include: ['src'],
  parsers: [LiteralParser.create(), PluralParser.create()],
}
