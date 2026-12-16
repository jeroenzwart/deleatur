// Lingui keeps one catalogue per language: `src/locales/<language>/messages.po`. Most messages
// of this project have an explicit id, and that id is the msgid that deleatur reads as the key.
// A message without an id has its text as msgid: `sentences` makes deleatur judge those too.
export default {
  locales: 'src/locales',
  source: 'en/messages.po',
  include: ['src'],
  sentences: true,
}
