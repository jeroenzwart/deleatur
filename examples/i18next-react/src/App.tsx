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
      {/* i18next adds _one or _other to this key, depending on the count. i18n-keep: cart.item_* */}
      <p>{t('cart.item', { count })}</p>
    </main>
  )
}
