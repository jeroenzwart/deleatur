import type { Deleatur } from '@@types/Deleatur'
import LineLocator from '@/Source/LineLocator'

const DIRECTIVE: RegExp = /i18n-keep:(.*)/g
const COMMENT_END: RegExp = /\*\/|-->/
const ENTRY_SEPARATOR: RegExp = /[\s,]+/

/**
 * Reads the keys a project declares as used in an `i18n-keep:` comment, for keys that leave no
 * trace in the code, such as keys the backend sends.
 */
export default class DirectiveParser implements Deleatur.Parser {
  public readonly name: string = 'directive'

  /**
   * Create the directive parser.
   *
   * @public
   */
  public static create(): DirectiveParser {
    return new DirectiveParser()
  }

  /**
   * Read every `i18n-keep:` list in a file; a list runs to the end of the line or the comment.
   *
   * @param {Deleatur.SourceFile} file The source file.
   *
   * @public
   */
  public parse(file: Deleatur.SourceFile): Deleatur.Usage[] {
    const usages: Deleatur.Usage[] = []

    for (const match of file.content.matchAll(DIRECTIVE)) {
      const line: number = LineLocator.lineAt(file.content, match.index)
      const list: string = (match[1] as string).split(COMMENT_END)[0] as string
      for (const entry of list.split(ENTRY_SEPARATOR)) {
        if (entry.length > 0) {
          usages.push(entry.includes('*') ? { pattern: entry, line } : { key: entry, line })
        }
      }
    }

    return usages
  }
}
