import { PropertyParser } from '@jeroenzwart/deleatur'

// Paraglide compiles every message into a function: m.hello_world().
export default {
  locales: 'messages',
  source: 'en.json',
  include: ['src'],
  parsers: [PropertyParser.create({ accessors: ['m'] })],
}
