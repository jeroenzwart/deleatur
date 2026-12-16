// `blocks` also judges the messages in the <i18n> block of a component, such as Greeting.vue:
// the language that defines which keys a block has.
export default {
  locales: 'src/locales',
  source: 'en.json',
  include: ['src'],
  blocks: 'en',
}
