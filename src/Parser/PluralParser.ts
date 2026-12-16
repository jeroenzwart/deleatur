import type { Deleatur } from '@@types/Deleatur'
import LiteralParser from '@/Parser/LiteralParser'

const PLURAL_FORM: RegExp = /^(.+?)_(?:ordinal_)?(?:zero|one|two|few|many|other)$/

/**
 * Keeps the plural forms of a key, such as `item_one` and `item_other`, when the code names the
 * key without its suffix (`item`), the way i18next does.
 */
export default class PluralParser implements Deleatur.Parser {
  public readonly name: string = 'plural'
  private readonly literalParser: LiteralParser = LiteralParser.create()
  private readonly forms: WeakMap<Deleatur.Catalogue, Map<string, string[]>> = new WeakMap()

  /**
   * Create the plural parser.
   *
   * @public
   */
  public static create(): PluralParser {
    return new PluralParser()
  }

  /**
   * The key without its plural suffix; undefined when it has none.
   *
   * @param {string} key A complete key.
   *
   * @public
   */
  public static base(key: string): string | undefined {
    return PLURAL_FORM.exec(key)?.[1]
  }

  /**
   * Whether the catalogue has at least one plural form of a key.
   *
   * @param {string} base A key without a plural suffix.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public static hasForms(base: string, catalogue: Deleatur.Catalogue): boolean {
    for (const key of catalogue.keys) {
      if (PluralParser.base(key) === base) {
        return true
      }
    }

    return false
  }

  /**
   * Find the keys without suffix that a file writes out, and return their plural forms.
   *
   * @param {Deleatur.SourceFile} file The source file.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public parse(file: Deleatur.SourceFile, catalogue: Deleatur.Catalogue): Deleatur.Usage[] {
    const forms: Map<string, string[]> = this.formsOf(catalogue)
    if (forms.size === 0) {
      return []
    }

    // The literal parser, on a catalogue of the keys without their suffix.
    const bases: Deleatur.Catalogue = {
      keys: new Set(forms.keys()),
      separators: catalogue.separators,
      keyCharacterClass: catalogue.keyCharacterClass,
      has: (key: string): boolean => forms.has(key),
      isParent: (): boolean => false,
    }

    return this.literalParser
      .parse(file, bases)
      .flatMap((usage: Deleatur.Usage): Deleatur.Usage[] =>
        'key' in usage
          ? (forms.get(usage.key) ?? []).map((key: string): Deleatur.Usage => ({ key }))
          : [],
      )
  }

  /**
   * The plural forms in a catalogue, by the key without suffix. Read once per catalogue.
   *
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private formsOf(catalogue: Deleatur.Catalogue): Map<string, string[]> {
    const known: Map<string, string[]> | undefined = this.forms.get(catalogue)
    if (known !== undefined) {
      return known
    }

    const forms: Map<string, string[]> = new Map()
    for (const key of catalogue.keys) {
      const base: string | undefined = PluralParser.base(key)
      if (base !== undefined) {
        forms.set(base, [...(forms.get(base) ?? []), key])
      }
    }
    this.forms.set(catalogue, forms)

    return forms
  }
}
