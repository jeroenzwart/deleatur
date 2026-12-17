import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'

type Tree = Record<string, unknown>

const ORDINARY_CHARACTER: RegExp = /[A-Za-z0-9\s'"`]/
const UNRECOGNISABLE_CHARACTER: RegExp = /[\s'"`]/
// A sentence that code cannot write out as it is: a line break or a tab, a backslash, a
// backtick, or a placeholder inside a placeholder, as in an ICU plural.
const UNWRITABLE: RegExp = /[\n\r\t\\`]|\{[^{}]*\{/
const CLASS_SPECIAL_CHARACTER: RegExp = /[\\\]^-]/g

export default class KeyCatalogue implements Deleatur.Catalogue {
  public keys: ReadonlySet<string>
  public readonly sentences: ReadonlySet<string>
  public namespaces?: ReadonlyMap<string, ReadonlySet<string>>
  public readonly separators: ReadonlySet<string>
  public readonly keyCharacterClass: string

  /**
   * Read the catalogue from the parsed content of one or more locale files.
   *
   * @param {unknown[]} trees Parsed content of every source locale file.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the content of a file is not an object.
   *
   * @public
   */
  public static create(...trees: unknown[]): KeyCatalogue {
    return new KeyCatalogue(...trees)
  }

  /**
   * Whether a value is an object that can hold keys: not null and not an array.
   *
   * @param {unknown} value Any parsed JSON value.
   *
   * @public
   */
  public static isPlainObject(value: unknown): value is Tree {
    return typeof value === 'object' && value !== null && Array.isArray(value) === false
  }

  /**
   * Whether a locale tree is nested: at least one top-level value is a plain object. A file in
   * the FormatJS extraction format is not: each of its values is one message, an object with a
   * `defaultMessage`.
   *
   * @param {Tree} tree Parsed content of a locale file.
   *
   * @public
   */
  public static isNested(tree: Tree): boolean {
    const values: unknown[] = Object.values(tree)

    return (
      values.some((value: unknown): boolean => KeyCatalogue.isPlainObject(value)) &&
      values.every(
        (value: unknown): boolean =>
          KeyCatalogue.isPlainObject(value) && typeof value.defaultMessage === 'string',
      ) === false
    )
  }

  /**
   * Every key of a locale file whose value is a text, with that text. Only a locale file that
   * is read with its texts has those, which is a JSON file.
   *
   * @param {Tree} tree Parsed content of a locale file.
   * @param {boolean} nested Whether an object in the tree holds keys.
   * @param {string} prefix Path of the tree, with a trailing dot unless it is the root.
   *
   * @public
   */
  public static texts(
    tree: Tree,
    nested: boolean = KeyCatalogue.isNested(tree),
    prefix: string = '',
  ): [string, string][] {
    return Object.entries(tree).flatMap(
      ([segment, value]: [string, unknown]): [string, string][] => {
        if (nested === true && KeyCatalogue.isPlainObject(value) === true) {
          return KeyCatalogue.texts(value, nested, `${prefix}${segment}.`)
        }

        return typeof value === 'string' ? [[`${prefix}${segment}`, value]] : []
      },
    )
  }

  /**
   * Collect the keys and derive the key characters from them.
   *
   * @param {unknown[]} trees Parsed content of every source locale file.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the content of a file is not an object.
   *
   * @public
   */
  public constructor(...trees: unknown[]) {
    // A key with whitespace or a quote is not recognised in code as the others are: it is a
    // sentence, and it is left alone unless the sentences are asked for.
    const all: string[] = trees.flatMap((tree: unknown): string[] => this.keysOf(tree))
    const keys: string[] = all.filter(
      (key: string): boolean => UNRECOGNISABLE_CHARACTER.test(key) === false,
    )
    const sentences: string[] = all.filter(
      (key: string): boolean =>
        UNRECOGNISABLE_CHARACTER.test(key) === true && UNWRITABLE.test(key) === false,
    )
    const separators: string[] = [...new Set(keys.join(''))].filter(
      (character: string): boolean => ORDINARY_CHARACTER.test(character) === false,
    )

    this.keys = new Set(keys)
    this.sentences = new Set(sentences)
    this.separators = new Set(separators)
    this.keyCharacterClass = `A-Za-z0-9${separators.join('').replace(CLASS_SPECIAL_CHARACTER, '\\$&')}`
  }

  /**
   * Count the sentences as keys from now on. The key characters stay those of the other keys.
   *
   * @public
   */
  public withSentences(): this {
    this.keys = new Set([...this.keys, ...this.sentences])

    return this
  }

  /**
   * Tell the parsers which keys every namespace has.
   *
   * @param {ReadonlyMap<string, ReadonlySet<string>>} namespaces The keys of every namespace.
   *
   * @public
   */
  public withNamespaces(namespaces: ReadonlyMap<string, ReadonlySet<string>>): this {
    this.namespaces = namespaces

    return this
  }

  /**
   * Whether the catalogue has this exact key.
   *
   * @param {string} key A complete key.
   *
   * @public
   */
  public has(key: string): boolean {
    return this.keys.has(key)
  }

  /**
   * Whether at least one key lies beneath this path.
   *
   * @param {string} path A key or the start of one, without a trailing dot.
   *
   * @public
   */
  public isParent(path: string): boolean {
    const prefix: string = `${path}.`
    for (const key of this.keys) {
      if (key.startsWith(prefix) === true) {
        return true
      }
    }

    return false
  }

  /**
   * The keys of one locale file: its properties, or the paths to its values when it is nested.
   *
   * @param {unknown} tree Parsed content of a locale file.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the content is not an object.
   *
   * @private
   */
  private keysOf(tree: unknown): string[] {
    if (KeyCatalogue.isPlainObject(tree) === false) {
      throw new DeleaturError(
        'LOCALE_INVALID',
        'The source locale file must contain a JSON object.',
      )
    }

    return KeyCatalogue.isNested(tree) ? this.flatten(tree, '') : Object.keys(tree)
  }

  /**
   * The dot-joined paths to every value that is not a plain object.
   *
   * @param {Tree} node The object to walk.
   * @param {string} prefix Path of the object, with a trailing dot unless it is the root.
   *
   * @private
   */
  private flatten(node: Tree, prefix: string): string[] {
    return Object.entries(node).flatMap(([segment, value]: [string, unknown]): string[] => {
      if (KeyCatalogue.isPlainObject(value) === true) {
        return this.flatten(value, `${prefix}${segment}.`)
      }

      return [`${prefix}${segment}`]
    })
  }
}
