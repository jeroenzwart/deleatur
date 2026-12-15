import DeleaturError from '@/Errors/DeleaturError'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import { accessSync, constants, readFileSync, writeFileSync } from 'node:fs'

type Tree = Record<string, unknown>

const FIRST_PROPERTY_INDENTATION: RegExp = /^\uFEFF?\s*\{[\r\n]*([ \t]+)"/
const DEFAULT_INDENTATION: string = '  '
const BYTE_ORDER_MARK: string = '\uFEFF'

export default class LocaleFile {
  public readonly path: string
  public readonly tree: Tree
  private readonly nested: boolean
  private readonly indentation: string
  private readonly finalNewline: string
  private readonly byteOrderMark: string
  private readonly reproducible: boolean
  private removed: number = 0

  /**
   * Read and parse a locale file.
   *
   * @param {string} path Absolute path of the file.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE for a missing file or invalid JSON.
   * @throws {DeleaturError} LOCALE_INVALID when the file does not contain a JSON object.
   *
   * @public
   */
  public static read(path: string): LocaleFile {
    let text: string
    let tree: unknown
    try {
      text = readFileSync(path, 'utf-8')
      tree = JSON.parse(text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text)
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw new DeleaturError('LOCALE_UNREADABLE', `Cannot read the locale file ${path}: ${reason}`)
    }

    return new LocaleFile(path, text, tree)
  }

  /**
   * Detect the layout of the file and whether it can be reproduced exactly.
   *
   * @param {string} path Absolute path of the file.
   * @param {string} text The file content as read.
   * @param {unknown} tree The parsed content.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the content is not a JSON object.
   *
   * @public
   */
  public constructor(path: string, text: string, tree: unknown) {
    if (KeyCatalogue.isPlainObject(tree) === false) {
      throw new DeleaturError(
        'LOCALE_INVALID',
        `The locale file ${path} must contain a JSON object.`,
      )
    }

    this.path = path
    this.tree = tree
    this.nested = KeyCatalogue.isNested(tree)
    this.indentation = FIRST_PROPERTY_INDENTATION.exec(text)?.[1] ?? DEFAULT_INDENTATION
    this.byteOrderMark = text.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : ''
    this.finalNewline = text.endsWith('\n') ? '\n' : ''
    this.reproducible = this.serialise() === text
  }

  /**
   * Remove the keys this file has and return how many were removed. In a nested file a parent
   * that ends up empty is removed too.
   *
   * @param {Iterable<string>} keys Keys to remove.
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
    this.removed += removed

    return removed
  }

  /**
   * Make sure the file can be written back without changing anything but the removed keys.
   *
   * @throws {DeleaturError} LOCALE_LAYOUT_UNSUPPORTED when the layout cannot be reproduced.
   * @throws {DeleaturError} LOCALE_UNWRITABLE when the file may not be written to.
   *
   * @public
   */
  public assertWritable(): void {
    try {
      accessSync(this.path, constants.W_OK)
    } catch {
      throw new DeleaturError('LOCALE_UNWRITABLE', `Cannot write to the locale file ${this.path}.`)
    }

    if (this.reproducible === false) {
      throw new DeleaturError(
        'LOCALE_LAYOUT_UNSUPPORTED',
        `Cannot rewrite the locale file ${this.path} without changing its layout.`,
        'Format the file as JSON.stringify does: one property per line, LF line endings, no duplicate keys. Keys that look like numbers must come first in their object, in ascending order.',
      )
    }
  }

  /**
   * Write the file back when something was removed; returns whether it wrote.
   *
   * @throws {DeleaturError} LOCALE_LAYOUT_UNSUPPORTED when the layout cannot be reproduced.
   *
   * @public
   */
  public write(): boolean {
    if (this.removed === 0) {
      return false
    }

    this.assertWritable()
    writeFileSync(this.path, this.serialise())

    return true
  }

  /**
   * The tree as text, in the layout the file was read with.
   *
   * @private
   */
  private serialise(): string {
    const json: string = JSON.stringify(this.tree, null, this.indentation)

    return `${this.byteOrderMark}${json}${this.finalNewline}`
  }

  /**
   * Remove the value at a path; only a value that is not itself a parent is removed.
   *
   * @param {Tree} node The object the path starts in.
   * @param {string[]} segments The remaining path.
   *
   * @private
   */
  private removePath(node: Tree, segments: string[]): boolean {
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

    const removed: boolean = this.removePath(value as Tree, segments.slice(1))
    if (removed === true && Object.keys(value as Tree).length === 0) {
      delete node[segment]
    }

    return removed
  }
}
