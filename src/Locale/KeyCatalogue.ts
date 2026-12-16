import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'

type Tree = Record<string, unknown>

const ORDINARY_CHARACTER: RegExp = /[A-Za-z0-9\s'"`]/
const UNRECOGNISABLE_CHARACTER: RegExp = /[\s'"`]/
const CLASS_SPECIAL_CHARACTER: RegExp = /[\\\]^-]/g

export default class KeyCatalogue implements Deleatur.Catalogue {
  public readonly keys: ReadonlySet<string>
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
   * Whether a locale tree is nested: at least one top-level value is a plain object.
   *
   * @param {Tree} tree Parsed content of a locale file.
   *
   * @public
   */
  public static isNested(tree: Tree): boolean {
    return Object.values(tree).some((value: unknown): boolean => KeyCatalogue.isPlainObject(value))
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
    // A key with whitespace or a quote can never be recognised in code: leave it alone.
    const keys: string[] = trees
      .flatMap((tree: unknown): string[] => this.keysOf(tree))
      .filter((key: string): boolean => UNRECOGNISABLE_CHARACTER.test(key) === false)
    const separators: string[] = [...new Set(keys.join(''))].filter(
      (character: string): boolean => ORDINARY_CHARACTER.test(character) === false,
    )

    this.keys = new Set(keys)
    this.separators = new Set(separators)
    this.keyCharacterClass = `A-Za-z0-9${separators.join('').replace(CLASS_SPECIAL_CHARACTER, '\\$&')}`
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
