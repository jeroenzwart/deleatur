import { useLingui } from '@lingui/react'
import type { ReactNode } from 'react'

export default function Navigation(): ReactNode {
  const { i18n } = useLingui()

  return (
    <nav>
      <a href="/">{i18n._('nav.home')}</a>
      <a href="/settings">{i18n._('nav.settings')}</a>
    </nav>
  )
}
