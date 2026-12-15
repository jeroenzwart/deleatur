import { createTranslation } from 'intl-t'
import en from './locales/en.json'
import nl from './locales/nl.json'

// The "values" node in a locale file holds defaults for variables, not messages. i18n-keep: values.*
export const { t } = createTranslation({ locales: { en, nl }, mainLocale: 'en' })
