import { Plural, Trans } from '@lingui/react/macro'
import type { ReactNode } from 'react'

type Props = { count: number }

export default function Inbox({ count }: Props): ReactNode {
  return (
    <section>
      <h1>
        <Trans id="inbox.title">Inbox</Trans>
      </h1>
      <p>
        <Plural id="inbox.unread" value={count} one="# unread message" other="# unread messages" />
      </p>
      <button type="button">
        <Trans>Mark all as read</Trans>
      </button>
    </section>
  )
}
