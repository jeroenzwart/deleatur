import type { Deleatur } from '@@types/Deleatur'
import LineLocator from '@/Source/LineLocator'
import Pattern from '@/Usage/Pattern'

type Call = { first: string; end: number }

const QUOTE: RegExp = /['"\x60]/
// A template that holds nothing but interpolations, as in `${section}${name}`.
const ONLY_INTERPOLATIONS: RegExp = /^\x60(?:\$\{[^}]*\})+\x60$/
// A parameter with its type, as in `t(key: string)`: a declaration, not a call.
const TYPED_PARAMETER: RegExp = /^[\w$]+\??\s*:/
// What follows the parameters of a function that is defined: a body or an arrow, behind an
// optional return type.
const DEFINITION: RegExp = /^\s*(?::[^;,(){}=]*)?\s*(?:\{|=>)/
const DIRECTIVE: string = 'i18n-keep:'
const COMMENT_LINE: RegExp = /^\s*(?:\/\/|\/?\*|<!--|\{\/\*|#)/
const OPENING: string = '([{'
const CLOSING: string = ')]}'
// How far a call is read, and how much of it a report shows.
const LONGEST_CALL: number = 500
const LONGEST_SHOWN: number = 60

/**
 * Finds the calls of a translate function that name no key and no part of one, such as
 * `t(item.label)`: the keys they use leave no trace in the code.
 */
export default class BlindCallReader {
  private readonly call: RegExp

  /**
   * Create a reader for the given translate functions.
   *
   * @param {string[]} functions The names of the translate functions, such as `t` and `$t`.
   *
   * @public
   */
  public static create(functions: string[]): BlindCallReader {
    return new BlindCallReader(functions)
  }

  /**
   * Compile the function names into one expression.
   *
   * @param {string[]} functions The names of the translate functions.
   *
   * @public
   */
  public constructor(functions: string[]) {
    const alternatives: string = functions
      .map((name: string): string => Pattern.escape(name))
      .join('|')
    this.call = new RegExp(String.raw`(?<![\w$])(${alternatives})\s*\(`, 'g')
  }

  /**
   * The blind calls of a file. A call with an `i18n-keep` entry on its line or in a comment on the
   * line above is left out: its keys are declared there.
   *
   * @param {string} content The file content.
   * @param {(name: string) => boolean} isCovered Whether the calls of a function are kept in
   * another way, by its name.
   *
   * @public
   */
  public ofFile(content: string, isCovered: (name: string) => boolean): Deleatur.Blind[] {
    const lines: string[] = content.split('\n')

    return [...content.matchAll(this.call)].flatMap((match: RegExpExecArray): Deleatur.Blind[] => {
      const call: Call | undefined = this.read(content, match.index + match[0].length)
      const line: number = LineLocator.lineAt(content, match.index)
      if (
        call === undefined ||
        isCovered(match[1] as string) === true ||
        this.isBlind(call.first) === false ||
        DEFINITION.test(content.slice(call.end + 1, call.end + LONGEST_SHOWN)) === true ||
        this.isDeclared(lines[line - 1], lines[line - 2]) === true
      ) {
        return []
      }

      return [{ call: this.shorten(content.slice(match.index, call.end + 1)), line }]
    })
  }

  /**
   * Whether an `i18n-keep` entry stands with a call: behind it on its line, or in a comment
   * that has the line above for itself.
   *
   * @param {string | undefined} own The line of the call.
   * @param {string | undefined} above The line above it.
   *
   * @private
   */
  private isDeclared(own: string | undefined, above: string | undefined): boolean {
    return (
      own?.includes(DIRECTIVE) === true ||
      (above?.includes(DIRECTIVE) === true && COMMENT_LINE.test(above) === true)
    )
  }

  /**
   * The first argument of a call and where the call ends; undefined when it does not end soon.
   *
   * @param {string} content The file content.
   * @param {number} start The index behind the opening parenthesis.
   *
   * @private
   */
  private read(content: string, start: number): Call | undefined {
    let depth: number = 0
    let firstEnd: number | undefined
    for (let index: number = start; index < start + LONGEST_CALL; index++) {
      const character: string = content.charAt(index)
      if (character === ')' && depth === 0) {
        return { first: content.slice(start, firstEnd ?? index).trim(), end: index }
      }
      if (character === ',' && depth === 0) {
        firstEnd ??= index
      }

      depth += Number(OPENING.includes(character)) - Number(CLOSING.includes(character))
    }

    return undefined
  }

  /**
   * Whether an argument names no key and no part of one: it holds no text, or only a template
   * of interpolations.
   *
   * @param {string} argument The first argument of a call.
   *
   * @private
   */
  private isBlind(argument: string): boolean {
    if (argument.length === 0 || TYPED_PARAMETER.test(argument) === true) {
      return false
    }

    return QUOTE.test(argument) === false || ONLY_INTERPOLATIONS.test(argument) === true
  }

  /**
   * A call on one line, cut off when it is long.
   *
   * @param {string} call The call as written.
   *
   * @private
   */
  private shorten(call: string): string {
    const line: string = call.replace(/\s+/g, ' ')

    return line.length > LONGEST_SHOWN ? `${line.slice(0, LONGEST_SHOWN - 1)}…` : line
  }
}
