import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'
import LineLocator from '@/Source/LineLocator'
import Pattern from '@/Usage/Pattern'

// Whitespace and an optional `!`. Written so that each whitespace character can match in one
// place only; `\s*!?\s*` makes the search time grow with the cube of a run of whitespace.
const LEAD: string = String.raw`\s*(?:!\s*)?`
// A dot between two names, as the code may write it: `.`, `?.` or `!.`, with whitespace.
const JOINT: string = String.raw`${LEAD}\??\.\s*`
// One step of a chain: `.name`, or `['name']` with either kind of quote.
const STEP: string = String.raw`${LEAD}(?:\??\.\s*([A-Za-z_$][\w$]*)|(?:\?\.\s*)?\[\s*(['"])((?:(?!\2).)+)\2\s*\])`
// Bracket access with something that can name a key: not a number, as in `t[0]`.
const BRACKET: string = String.raw`${LEAD}(?:\?\.\s*)?\[(?!\s*\d+\s*\])`
const EVERY_KEY: string = '*'
// Not inside a longer name or chain; the dots of a spread (`...t.menu`) do not make a chain.
const NOT_IN_CHAIN: string = String.raw`(?<![\w$]|(?<!\.\.)\.)`

/**
 * Detects keys that the code names as property chains on the translation object, such as
 * `t.common.save`. It only sees chains that start at one of the configured accessors.
 */
export default class PropertyParser implements Deleatur.Parser {
  public readonly name: string = 'property'
  private readonly accessor: RegExp

  /**
   * Create the property parser.
   *
   * @param {Deleatur.PropertyOptions} options The accessor expressions, such as `t` and `t.value`.
   *
   * @throws {DeleaturError} CONFIG_INVALID when no accessor is given.
   *
   * @public
   */
  public static create(options: Deleatur.PropertyOptions): PropertyParser {
    return new PropertyParser(options)
  }

  /**
   * Compile the accessors into one expression in which the longest accessor wins.
   *
   * @param {Deleatur.PropertyOptions} options The accessor expressions.
   *
   * @throws {DeleaturError} CONFIG_INVALID when no accessor is given.
   *
   * @public
   */
  public constructor(options: Deleatur.PropertyOptions) {
    if (options.accessors.length === 0) {
      throw new DeleaturError(
        'CONFIG_INVALID',
        'The property parser needs at least one accessor.',
        "Pass the names the translation object has in your code: { accessors: ['t'] }.",
      )
    }

    const alternatives: string = [...options.accessors]
      .sort((left: string, right: string): number => right.length - left.length)
      .map((accessor: string): string =>
        accessor
          .split('.')
          .map((name: string): string => Pattern.escape(name))
          .join(JOINT),
      )
      .join('|')

    this.accessor = new RegExp(`${NOT_IN_CHAIN}(?:${alternatives})(?![\\w$])`, 'g')
  }

  /**
   * Follow the chain behind every accessor in a file.
   *
   * @param {Deleatur.SourceFile} file The source file.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public parse(file: Deleatur.SourceFile, catalogue: Deleatur.Catalogue): Deleatur.Usage[] {
    const usages: Deleatur.Usage[] = []

    for (const match of file.content.matchAll(this.accessor)) {
      const usage: Deleatur.Usage | undefined = this.walk(
        file.content,
        match.index,
        match.index + match[0].length,
        catalogue,
      )
      if (usage !== undefined) {
        usages.push(usage)
      }
    }

    return usages
  }

  /**
   * Extend the path one step at a time: a key ends the walk as a key usage, a parent path lets
   * it go on, anything else ends it. A walk that ends on a parent protects everything beneath it,
   * and bracket access on the accessor itself can name any key, so it protects every key.
   *
   * @param {string} content The file content.
   * @param {number} start Position of the accessor.
   * @param {number} end Position right after the accessor.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private walk(
    content: string,
    start: number,
    end: number,
    catalogue: Deleatur.Catalogue,
  ): Deleatur.Usage | undefined {
    const step: RegExp = new RegExp(STEP, 'y')
    const first: RegExpExecArray | null = this.execAt(step, content, end)
    let path: string | undefined = undefined

    for (let next: RegExpExecArray | null = first; next !== null;) {
      const name: string = (next[1] ?? next[3]) as string
      const extended: string = path === undefined ? name : `${path}.${name}`
      if (catalogue.has(extended) === true) {
        return { key: extended }
      }
      if (catalogue.isParent(extended) === false) {
        break
      }
      path = extended
      next = step.exec(content)
    }

    if (path !== undefined) {
      return { pattern: `${path}.*`, line: LineLocator.lineAt(content, start) }
    }
    if (first === null && this.execAt(new RegExp(BRACKET, 'y'), content, end) !== null) {
      return { pattern: EVERY_KEY, line: LineLocator.lineAt(content, start) }
    }

    return undefined
  }

  /**
   * Match a sticky expression at one position.
   *
   * @param {RegExp} expression A sticky expression.
   * @param {string} content The file content.
   * @param {number} position Where the match must start.
   *
   * @private
   */
  private execAt(expression: RegExp, content: string, position: number): RegExpExecArray | null {
    expression.lastIndex = position

    return expression.exec(content)
  }
}
