import { defineMessages, FormattedMessage, useIntl } from 'react-intl'

type Props = { name: string; count: number; filter: 'all' | 'starred' }

const messages = defineMessages({
  title: { id: 'app.title', defaultMessage: 'Inbox' },
  empty: { id: 'inbox.empty', defaultMessage: 'Nothing new' },
})

export function Inbox({ name, count, filter }: Props) {
  const intl = useIntl()

  return (
    <section aria-label={intl.formatMessage(messages.title)}>
      <FormattedMessage id="app.greeting" values={{ name }} />
      <FormattedMessage id="inbox.unread" values={{ count }} />
      <button>{intl.formatMessage({ id: `inbox.filter.${filter}` })}</button>
      {count === 0 && <p>{intl.formatMessage(messages.empty)}</p>}
    </section>
  )
}
