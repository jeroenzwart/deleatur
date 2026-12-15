import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export default function Layout({ children }: { children: ReactNode }): ReactNode {
  const { t } = useTranslation('common')

  return (
    <div>
      <header>
        <h1>{t('title')}</h1>
        <nav>
          <a href="/">{t('nav.home')}</a>
          <a href="/account">{t('nav.account')}</a>
        </nav>
      </header>
      {children}
      <button type="submit">{t('actions.save')}</button>
    </div>
  )
}
