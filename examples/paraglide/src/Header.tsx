// The message files start with a "$schema" entry that is not a message. i18n-keep: $schema
import { m } from './paraglide/messages.js'

type Props = { name: string; signedIn: boolean }

export function Header({ name, signedIn }: Props) {
  return (
    <header>
      <h1>{m.hello_world({ name })}</h1>
      <button>{signedIn ? m.logout_button() : m.login_button()}</button>
    </header>
  )
}
