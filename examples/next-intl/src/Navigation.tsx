import { useTranslations } from 'next-intl'

export default function Navigation() {
  const t = useTranslations('Navigation')

  return (
    <nav>
      {['home', 'pricing'].map(link => (
        <a key={link} href={`/${link}`}>
          {t(link)}
        </a>
      ))}
    </nav>
  )
}
