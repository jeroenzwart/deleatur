import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import KeyCatalogue from '@/Locale/KeyCatalogue'

const FIRST_PROPERTY_INDENTATION: RegExp = /^\s*\{[\r\n]*([ \t]+)"/
const DEFAULT_INDENTATION: string = '  '
const HINT: string =
  'Format the file as JSON.stringify does: one property per line, LF line endings, no duplicate keys. Keys that look like numbers must come first in their object, in ascending order.'

/**
 * A JSON locale file. It is written back with JSON.stringify, so it can only be rewritten when
 * that reproduces the file as it was read.
 */
export default class JsonDocument implements Locale.Document {
  public readonly tree: Locale.Tree
  private readonly nested: boolean
  private readonly indentation: string
  private readonly finalNewline: string
  private readonly reproducible: boolean

  /**
   * Parse the text of a JSON locale file.
   *
   * @param {string} text The file content, without a byte order mark.
   *
   * @throws {SyntaxError} Will throw when the text is not JSON.
   * @throws {DeleaturError} LOCALE_INVALID when the content is not a JSON object.
   *
   * @public
   */
  public static create(text: string): JsonDocument {
    return new JsonDocument(text)
  }

  /**
   * Parse the text and detect whether its layout can be reproduced exactly.
   *
   * @param {string} text The file content, without a byte order mark.
   *
   * @throws {SyntaxError} Will throw when the text is not JSON.
   * @throws {DeleaturError} LOCALE_INVALID when the content is not a JSON object.
   *
   * @public
   */
  public constructor(text: string) {
    const tree: unknown = JSON.parse(text)
    if (KeyCatalogue.isPlainObject(tree) === false) {
      throw new DeleaturError('LOCALE_INVALID', 'must contain a JSON object.')
    }

    this.tree = tree
    this.nested = KeyCatalogue.isNested(tree)
    this.indentation = FIRST_PROPERTY_INDENTATION.exec(text)?.[1] ?? DEFAULT_INDENTATION
    this.finalNewline = text.endsWith('\n') ? '\n' : ''
    this.reproducible = this.serialise() === text
  }

  /**
   * @inheritDoc
   *
   * In a nested file a parent that ends up empty is removed too.
   *
   * @public
   */
  public remove(keys: Iterable<string>): number {
    let removed: number = 0
    for (const key of keys) {
      // A nested file can still hold a top-level key with dots: try the key as written first.
      const asWritten: boolean = this.removePath(this.tree, [key])
      if (asWritten === true || (this.nested && this.removePath(this.tree, key.split('.')))) {
        removed++
      }
    }

    return removed
  }

  /**
   * @inheritDoc
   *
   * @public
   */
  public serialise(): string {
    return `${JSON.stringify(this.tree, null, this.indentation)}${this.finalNewline}`
  }

  /**
   * @inheritDoc
   *
   * @public
   */
  public obstacle(): string | undefined {
    return this.reproducible ? undefined : HINT
  }

  /**
   * Remove the value at a path; only a value that is not itself a parent is removed.
   *
   * @param {Locale.Tree} node The object the path starts in.
   * @param {string[]} segments The remaining path.
   *
   * @private
   */
  private removePath(node: Locale.Tree, segments: string[]): boolean {
    const segment: string = segments[0] as string
    if (Object.hasOwn(node, segment) === false) {
      return false
    }

    const value: unknown = node[segment]
    const isParent: boolean = this.nested && KeyCatalogue.isPlainObject(value)
    if (segments.length === 1) {
      if (isParent === true) {
        return false
      }
      delete node[segment]

      return true
    }
    if (isParent === false) {
      return false
    }

    const removed: boolean = this.removePath(value as Locale.Tree, segments.slice(1))
    if (removed === true && Object.keys(value as Locale.Tree).length === 0) {
      delete node[segment]
    }

    return removed
  }
}
