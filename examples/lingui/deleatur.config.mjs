// Lingui keeps one catalogue per language: `src/locales/<language>/messages.po`. This project
// gives every message an explicit id, and that id is the msgid that deleatur reads as the key.
export default {
  locales: 'src/locales',
  source: 'en/messages.po',
  include: ['src'],
}
