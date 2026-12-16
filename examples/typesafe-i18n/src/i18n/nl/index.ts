import type { Translation } from '../i18n-types'

const nl = {
  greeting: 'Hallo {name}!',
  nav: {
    home: 'Start',
    profile: 'Profiel',
    legacy: 'Oud profiel',
  },
  cart: {
    items: '{count} artikel{{en}}',
    empty: 'Je winkelwagen is leeg',
  },
  footer: {
    imprint: 'Colofon',
  },
} satisfies Translation

export default nl
