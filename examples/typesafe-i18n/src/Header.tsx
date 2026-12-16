import type { ReactNode } from 'react'
import { useI18nContext } from './i18n/i18n-react'

type Props = { name: string; count: number }

export default function Header({ name, count }: Props): ReactNode {
  const { LL } = useI18nContext()

  return (
    <header>
      <h1>{LL.greeting({ name })}</h1>
      <nav>
        <a href="/">{LL.nav.home()}</a>
        <a href="/profile">{LL.nav.profile()}</a>
      </nav>
      <p>{count === 0 ? LL.cart.empty() : LL.cart.items({ count })}</p>
    </header>
  )
}
