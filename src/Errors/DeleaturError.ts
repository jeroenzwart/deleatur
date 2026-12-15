import type { Deleatur } from '@@types/Deleatur'

export default class DeleaturError extends Error {
  public override readonly name: string = 'DeleaturError'
  public readonly code: Deleatur.ErrorCode
  public readonly hint: string | undefined

  /**
   * Create a deleatur error.
   *
   * @param {Deleatur.ErrorCode} code Machine-readable error code.
   * @param {string} message Human-readable description.
   * @param {string} hint Optional hint on how to resolve the error.
   *
   * @public
   */
  public constructor(code: Deleatur.ErrorCode, message: string, hint?: string) {
    super(message)
    this.code = code
    this.hint = hint
  }
}
