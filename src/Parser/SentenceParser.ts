import type { Deleatur } from '@@types/Deleatur'
import LineLocator from '@/Source/LineLocator'
import Pattern from '@/Usage/Pattern'

type Matcher = { key: string; anchor: string; expression: RegExp }

const SENTENCE_CHARACTER: RegExp = /[\s'"]/
// The parts of a sentence: whitespace, a placeholder, a tag, a quote, and plain text.
const PART: RegExp = /(\s+)|(\{[^{}]*\})|(<[^<>]*>)|(['"])|([^\s{<'"]+|[{<])/g

/**
 * Finds the keys that are whole sentences, such as the `msgid` of a gettext entry: a sentence is
 * used when the code writes its text out. Whitespace may differ, a quote may be escaped, and a
 * placeholder or a tag in the key stands for any placeholder or tag in the code, because a
 * library such as Lingui writes `Hello ${user.name}` as `Hello {0}`.
 */
export default class SentenceParser implements Deleatur.Parser {
  public readonly name: string = 'sentence'
  private readonly matchers: WeakMap<Deleatur.Catalogue, Matcher[]> = new WeakMap()

  /**
   * Create the sentence parser.
   *
   * @public
   */
  public static create(): SentenceParser {
    return new SentenceParser()
  }

  /**
   * Find the sentences a file writes out.
   *
   * @param {Deleatur.SourceFile} file The source file.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public parse(file: Deleatur.SourceFile, catalogue: Deleatur.Catalogue): Deleatur.Usage[] {
    const usages: Deleatur.Usage[] = []
    for (const matcher of this.matchersOf(catalogue)) {
      // Most sentences are in no file: look for their longest word before the whole of them.
      const match: RegExpExecArray | null =
        file.content.includes(matcher.anchor) === true
          ? matcher.expression.exec(file.content)
          : null
      if (match !== null) {
        usages.push({ key: matcher.key, line: LineLocator.lineAt(file.content, match.index) })
      }
    }

    return usages
  }

  /**
   * A matcher for every sentence in a catalogue. Made once per catalogue.
   *
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private matchersOf(catalogue: Deleatur.Catalogue): Matcher[] {
    const known: Matcher[] | undefined = this.matchers.get(catalogue)
    if (known !== undefined) {
      return known
    }

    const matchers: Matcher[] = [...catalogue.keys]
      .filter((key: string): boolean => SENTENCE_CHARACTER.test(key))
      .map((key: string): Matcher => this.matcher(key))
    this.matchers.set(catalogue, matchers)

    return matchers
  }

  /**
   * The expression that finds a sentence in code, and its longest piece of plain text.
   *
   * @param {string} key A key that is a sentence.
   *
   * @private
   */
  private matcher(key: string): Matcher {
    let anchor: string = ''
    let source: string = ''
    for (const [, space, placeholder, tag, quote, text] of key.matchAll(PART)) {
      if (space !== undefined) {
        source += String.raw`\s+`
      } else if (placeholder !== undefined) {
        source += String.raw`\$?\{[^{}]*\}`
      } else if (tag !== undefined) {
        source += '<[^<>]*>'
      } else if (quote !== undefined) {
        source += String.raw`\\?${quote}`
      } else {
        source += Pattern.escape(text as string)
        anchor = (text as string).length > anchor.length ? (text as string) : anchor
      }
    }

    return { key, anchor, expression: new RegExp(source) }
  }
}
