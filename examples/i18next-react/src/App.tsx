import { Trans, useTranslation } from 'react-i18next'

type Props = { name: string; state: 'open' | 'closed'; count: number }

export function App({ name, state, count }: Props) {
  const { t } = useTranslation()

  return (
    <main>
      <nav>
        <a href="/">{t('nav.home')}</a>
        <a href="/settings">{t('nav.settings')}</a>
      </nav>
      <h1>
        <Trans i18nKey="welcome.title" values={{ name }} components={{ 1: <strong /> }} />
      </h1>
      <p>{t(`status.${state}`)}</p>
      <p>{t('cart.item', { count })}</p>
    </main>
  )
}
