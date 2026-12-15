import type { Lexicon } from '@@types/Lexicon'
import LexiconError from '@/Errors/LexiconError'
import LineLocator from '@/Source/LineLocator'

const REGULAR_EXPRESSION_SPECIAL_CHARACTER: RegExp = /[.*+?^${}()|[\]\\]/g
const STEP: string = String.raw`\s*!?\s*\??\.\s*([A-Za-z_$][\w$]*)`
// Not inside a longer name or chain; the dots of a spread (`...t.menu`) do not make a chain.
const NOT_IN_CHAIN: string = String.raw`(?<![\w$]|(?<!\.\.)\.)`

/**
 * Detects keys that the code names as property chains on the translation object, such as
 * `t.common.save`. It only sees chains that start at one of the configured accessors.
 */
export default class PropertyParser implements Lexicon.Parser {
  public readonly name: string = 'property'
  private readonly accessor: RegExp

  /**
   * Create the property parser.
   *
   * @param {Lexicon.PropertyOptions} options The accessor expressions, such as `t` and `t.value`.
   *
   * @throws {LexiconError} CONFIG_INVALID when no accessor is given.
   *
   * @public
   */
  public static create(options: Lexicon.PropertyOptions): PropertyParser {
    return new PropertyParser(options)
  }

  /**
   * Compile the accessors into one expression in which the longest accessor wins.
   *
   * @param {Lexicon.PropertyOptions} options The accessor expressions.
   *
   * @throws {LexiconError} CONFIG_INVALID when no accessor is given.
   *
   * @public
   */
  public constructor(options: Lexicon.PropertyOptions) {
    if (options.accessors.length === 0) {
      throw new LexiconError(
        'CONFIG_INVALID',
        'The property parser needs at least one accessor.',
        "Pass the names the translation object has in your code: { accessors: ['t'] }.",
      )
    }

    const alternatives: string = [...options.accessors]
      .sort((left: string, right: string): number => right.length - left.length)
      .map((accessor: string): string =>
        accessor.replace(REGULAR_EXPRESSION_SPECIAL_CHARACTER, '\\$&'),
      )
      .join('|')

    this.accessor = new RegExp(`${NOT_IN_CHAIN}(?:${alternatives})(?![\\w$])`, 'g')
  }

  /**
   * Follow the chain behind every accessor in a file.
   *
   * @param {Lexicon.SourceFile} file The source file.
   * @param {Lexicon.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public parse(file: Lexicon.SourceFile, catalogue: Lexicon.Catalogue): Lexicon.Usage[] {
    const usages: Lexicon.Usage[] = []

    for (const match of file.content.matchAll(this.accessor)) {
      const usage: Lexicon.Usage | undefined = this.walk(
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
   * it go on, anything else ends it. A walk that ends on a parent protects everything beneath it.
   *
   * @param {string} content The file content.
   * @param {number} start Position of the accessor.
   * @param {number} end Position right after the accessor.
   * @param {Lexicon.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private walk(
    content: string,
    start: number,
    end: number,
    catalogue: Lexicon.Catalogue,
  ): Lexicon.Usage | undefined {
    const step: RegExp = new RegExp(STEP, 'y')
    let path: string | undefined = undefined
    step.lastIndex = end

    for (let next: RegExpExecArray | null = step.exec(content); next !== null;) {
      const extended: string = path === undefined ? (next[1] as string) : `${path}.${next[1]}`
      if (catalogue.has(extended) === true) {
        return { key: extended }
      }
      if (catalogue.isParent(extended) === false) {
        break
      }
      path = extended
      next = step.exec(content)
    }

    if (path === undefined) {
      return undefined
    }

    return { pattern: `${path}.*`, line: LineLocator.lineAt(content, start) }
  }
}
