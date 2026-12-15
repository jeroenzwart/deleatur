import type { Deleatur } from '@@types/Deleatur'
import LineLocator from '@/Source/LineLocator'

const TWO_LETTERS: RegExp = /[A-Za-z]{2}/
const INTERPOLATION_END: string = '}'
const INTERPOLATION_START: string = '${'
const ESCAPED_BACKSLASH: string = '\\\\'

/**
 * Detects keys that the code names as strings, whatever the translate function is called:
 * keys that are written out, and keys that are composed from a string with an open end.
 */
export default class LiteralParser implements Deleatur.Parser {
  public readonly name: string = 'literal'

  /**
   * Create the literal parser.
   *
   * @public
   */
  public static create(): LiteralParser {
    return new LiteralParser()
  }

  /**
   * Find the keys a file writes out and the patterns it composes.
   *
   * @param {Deleatur.SourceFile} file The source file.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public parse(file: Deleatur.SourceFile, catalogue: Deleatur.Catalogue): Deleatur.Usage[] {
    return [...this.writtenOut(file.content, catalogue), ...this.composed(file.content, catalogue)]
  }

  /**
   * Every maximal run of key characters that equals a key, as written or once its surrounding
   * separator characters are stripped.
   *
   * @param {string} content The file content.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private writtenOut(content: string, catalogue: Deleatur.Catalogue): Deleatur.KeyUsage[] {
    const keys: Set<string> = new Set()
    const run: RegExp = new RegExp(`[${catalogue.keyCharacterClass}]+`, 'g')

    for (const [text] of content.matchAll(run)) {
      // Code writes a backslash in a key as two.
      const unescaped: string = text.replaceAll(ESCAPED_BACKSLASH, '\\')
      for (const candidate of [text, unescaped].flatMap((form: string): string[] => [
        form,
        this.strip(form, catalogue.separators),
      ])) {
        if (catalogue.has(candidate) === true) {
          keys.add(candidate)
        }
      }
    }

    return [...keys].map((key: string): Deleatur.KeyUsage => ({ key }))
  }

  /**
   * Every run inside a string that is open on at least one side, as a pattern. A run is open
   * where an interpolation bounds it or where it starts or ends with a separator character.
   *
   * @param {string} content The file content.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private composed(content: string, catalogue: Deleatur.Catalogue): Deleatur.PatternUsage[] {
    const usages: Deleatur.PatternUsage[] = []
    const bounded: RegExp = new RegExp(
      // A run stops before `${`, also when `$` and `{` occur in keys.
      `(['"\`]|\\})((?:(?!\\$\\{)[${catalogue.keyCharacterClass}])+)(?=(['"\`]|\\$\\{))`,
      'g',
    )

    for (const match of content.matchAll(bounded)) {
      const left: string = match[1] as string
      const run: string = match[2] as string
      const right: string = match[3] as string
      if (TWO_LETTERS.test(run) === false) {
        continue
      }

      const leftOpen: boolean = left === INTERPOLATION_END || this.isSeparator(run.at(0), catalogue)
      const rightOpen: boolean =
        right === INTERPOLATION_START || this.isSeparator(run.at(-1), catalogue)
      if (leftOpen === false && rightOpen === false) {
        continue
      }

      usages.push({
        pattern: `${leftOpen ? '*' : ''}${run}${rightOpen ? '*' : ''}`,
        line: LineLocator.lineAt(content, match.index),
      })
    }

    return usages
  }

  /**
   * Whether a character is one of the catalogue's separator characters.
   *
   * @param {string | undefined} character A single character.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private isSeparator(character: string | undefined, catalogue: Deleatur.Catalogue): boolean {
    return character !== undefined && catalogue.separators.has(character)
  }

  /**
   * Remove the leading and trailing separator characters of a run.
   *
   * @param {string} run A run of key characters.
   * @param {ReadonlySet<string>} separators The separator characters.
   *
   * @private
   */
  private strip(run: string, separators: ReadonlySet<string>): string {
    let start: number = 0
    let end: number = run.length
    while (start < end && separators.has(run[start] as string) === true) {
      start++
    }
    while (end > start && separators.has(run[end - 1] as string) === true) {
      end--
    }

    return run.slice(start, end)
  }
}
