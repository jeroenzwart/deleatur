import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'
import PluralParser from '@/Parser/PluralParser'
import LineLocator from '@/Source/LineLocator'
import Pattern from '@/Usage/Pattern'

// A complete string as the first argument: `('key')` or `('key', …)`, with any kind of quote.
const FIRST_ARGUMENT: string = String.raw`\s*\(\s*(['"\x60])((?:(?!\1)[^\\\n])+)\1\s*[,)]`
const UNRECOGNISABLE_CHARACTER: RegExp = /[\s'"`]/
const INTERPOLATION_START: string = '${'
const NAMESPACE_SEPARATOR: string = ':'

/**
 * Reads the keys that the code passes to a translate function, such as `t('menu.home')`. Unlike
 * the literal parser it knows that a string is meant as a key, so it also returns keys that do
 * not exist: those are reported as missing.
 */
export default class CallParser implements Deleatur.Parser {
  public readonly name: string = 'call'
  private readonly call: RegExp

  /**
   * Create a call parser for the given translate functions.
   *
   * @param {Deleatur.CallOptions} options The names of the translate functions, such as `t` and `$t`.
   *
   * @throws {DeleaturError} CONFIG_INVALID when no function name is given.
   *
   * @public
   */
  public static create(options: Deleatur.CallOptions): CallParser {
    return new CallParser(options)
  }

  /**
   * Compile the function names into one expression.
   *
   * @param {Deleatur.CallOptions} options The names of the translate functions.
   *
   * @throws {DeleaturError} CONFIG_INVALID when no function name is given.
   *
   * @public
   */
  public constructor(options: Deleatur.CallOptions) {
    const names: unknown = options?.functions
    if (
      Array.isArray(names) === false ||
      names.length === 0 ||
      names.some((name: unknown): boolean => typeof name !== 'string' || name.length === 0)
    ) {
      throw new DeleaturError(
        'CONFIG_INVALID',
        'CallParser needs "functions": a non-empty array of function names.',
      )
    }

    const alternatives: string = (names as string[])
      .map((name: string): string => Pattern.escape(name))
      .join('|')
    this.call = new RegExp(String.raw`(?<![\w$])(?:${alternatives})${FIRST_ARGUMENT}`, 'g')
  }

  /**
   * Find the keys a file passes to a translate function.
   *
   * @param {Deleatur.SourceFile} file The source file.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public parse(file: Deleatur.SourceFile, catalogue: Deleatur.Catalogue): Deleatur.Usage[] {
    const usages: Deleatur.Usage[] = []
    for (const match of file.content.matchAll(this.call)) {
      const key: string | undefined = this.key(match[2] as string, catalogue)
      if (key !== undefined) {
        usages.push({ key, line: LineLocator.lineAt(file.content, match.index) })
      }
    }

    return usages
  }

  /**
   * The key a string names: itself or, behind a namespace as in `common:save`, its last part.
   * Undefined when the string is no key, or names something that exists without being a key: a
   * parent, or a key that has only plural forms.
   *
   * @param {string} text The string as written.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private key(text: string, catalogue: Deleatur.Catalogue): string | undefined {
    if (UNRECOGNISABLE_CHARACTER.test(text) === true || text.includes(INTERPOLATION_START)) {
      return undefined
    }

    const candidates: string[] = [text, text.slice(text.lastIndexOf(NAMESPACE_SEPARATOR) + 1)]
    const existing: string | undefined = candidates.find((candidate: string): boolean =>
      catalogue.has(candidate),
    )
    if (existing !== undefined) {
      return existing
    }

    const known: boolean = candidates.some(
      (candidate: string): boolean =>
        catalogue.isParent(candidate) || PluralParser.hasForms(candidate, catalogue),
    )

    return known ? undefined : text
  }
}
