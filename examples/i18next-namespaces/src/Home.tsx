import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export default function Home(): ReactNode {
  const { t } = useTranslation('home')

  return (
    <main>
      <h2>{t('heading')}</h2>
      <a href="/books">{t('hero.cta')}</a>
      <button type="reset">{t('common:actions.discard')}</button>
    </main>
  )
}
