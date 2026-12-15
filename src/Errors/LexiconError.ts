import type { Lexicon } from '@@types/Lexicon'

export default class LexiconError extends Error {
  public override readonly name: string = 'LexiconError'
  public readonly code: Lexicon.ErrorCode
  public readonly hint: string | undefined

  /**
   * Create a lexicon error.
   *
   * @param {Lexicon.ErrorCode} code Machine-readable error code.
   * @param {string} message Human-readable description.
   * @param {string} hint Optional hint on how to resolve the error.
   *
   * @public
   */
  public constructor(code: Lexicon.ErrorCode, message: string, hint?: string) {
    super(message)
    this.code = code
    this.hint = hint
  }
}
