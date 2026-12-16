import type { BaseTranslation } from '../i18n-types'

const en = {
  greeting: 'Hello {name:string}!',
  nav: {
    home: 'Home',
    profile: 'Profile',
    legacy: 'Old profile', // the page is gone
  },
  cart: {
    items: '{count:number} item{{s}}',
    empty: 'Your cart is empty',
  },
  footer: {
    imprint: 'Imprint',
  },
} satisfies BaseTranslation

export default en
