import { useTranslations } from 'next-intl'

export default function Pricing() {
  const t = useTranslations('Pricing.plans')

  return (
    <ul>
      <li>{t('free')}</li>
      <li>{t("pro")}</li>
    </ul>
  )
}
