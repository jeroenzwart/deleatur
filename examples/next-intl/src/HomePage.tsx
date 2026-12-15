import { useTranslations } from 'next-intl'

export default function HomePage() {
  const t = useTranslations('HomePage')
  const common = useTranslations()

  return (
    <>
      <h1>{t('title')}</h1>
      <a href="/about">{t('about')}</a>
      <p>{common('Common.loading')}</p>
    </>
  )
}
