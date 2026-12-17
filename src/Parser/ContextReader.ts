import type { Deleatur } from '@@types/Deleatur'
import NamespaceReader from '@/Parser/NamespaceReader'

// The `context` option of a translate call, also in its short form: `{ context }`.
const OPTION: RegExp = /\bcontext\s*[:,}]/
const NAMESPACE_SEPARATOR: string = ':'

/**
 * Reads whether a translate call names a context, as in `t('friend', { context: 'male' })`.
 * i18next reads such a call from a variant of the key: `friend_male`.
 */
class ContextReader {
  /**
   * The patterns that keep the variants of the key a call names, such as `friend_*`. None when
   * the call names no context, or no key is a variant.
   *
   * @param {string | undefined} text The string as written, if the call has one.
   * @param {string[]} prefixes The prefixes the key can stand behind.
   * @param {RegExpExecArray} call The call, from its function name to the end of its first argument.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public patterns(
    text: string | undefined,
    prefixes: string[],
    call: RegExpExecArray,
    catalogue: Deleatur.Catalogue,
  ): string[] {
    if (text === undefined || this.hasContext(call) === false) {
      return []
    }

    const bare: string = text.slice(text.lastIndexOf(NAMESPACE_SEPARATOR) + 1)

    return [bare, ...prefixes.map((prefix: string): string => `${prefix}.${bare}`)]
      .map((form: string): string => `${form}_`)
      .filter((start: string): boolean =>
        [...catalogue.keys].some((key: string): boolean => key.startsWith(start)),
      )
      .map((start: string): string => `${start}*`)
  }

  /**
   * Whether the arguments behind the first one name a context.
   *
   * @param {RegExpExecArray} call The call, from its function name to the end of its first argument.
   *
   * @private
   */
  private hasContext(call: RegExpExecArray): boolean {
    // Behind a closing parenthesis there are no more arguments to read.
    if (call[0].endsWith(')') === true) {
      return false
    }

    return OPTION.test(NamespaceReader.argumentsIn(call.input.slice(call.index + call[0].length)))
  }
}

const contextReader: ContextReader = new ContextReader()

export default contextReader
