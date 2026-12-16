import type { Deleatur } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import type LocaleFile from '@/Locale/LocaleFile'
import PluralParser from '@/Parser/PluralParser'

type Row = { file: string; keys: string[] }

/**
 * Compares every translation with its source locale file: which keys it lacks, and which keys
 * only it has.
 */
export default class LocaleComparer {
  private readonly directory: string

  /**
   * Create a comparer for the locale files of one project.
   *
   * @param {string} directory Absolute path of the locale directory.
   *
   * @public
   */
  public static create(directory: string): LocaleComparer {
    return new LocaleComparer(directory)
  }

  /**
   * Store the locale directory.
   *
   * @param {string} directory Absolute path of the locale directory.
   *
   * @public
   */
  public constructor(directory: string) {
    this.directory = directory
  }

  /**
   * Per translation, the keys of its source file that it lacks. A key that is unused does not
   * count.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {string[]} unused The keys no code uses.
   *
   * @public
   */
  public untranslated(groups: Locale.Group[], unused: string[]): Deleatur.Untranslated[] {
    const skipped: Set<string> = new Set(unused)

    return this.rows(groups, (source: Deleatur.Catalogue, other: Deleatur.Catalogue): string[] =>
      this.lacking(source, other).filter((key: string): boolean => skipped.has(key) === false),
    )
  }

  /**
   * Per translation, the keys that it has and its source file lacks.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   *
   * @public
   */
  public orphans(groups: Locale.Group[]): Deleatur.Orphaned[] {
    return this.rows(groups, (source: Deleatur.Catalogue, other: Deleatur.Catalogue): string[] =>
      this.lacking(other, source),
    )
  }

  /**
   * One row per translation that has keys to report, sorted by file.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {(source: Deleatur.Catalogue, other: Deleatur.Catalogue) => string[]} keys The keys
   * to report for a translation.
   *
   * @private
   */
  private rows(
    groups: Locale.Group[],
    keys: (source: Deleatur.Catalogue, other: Deleatur.Catalogue) => string[],
  ): Row[] {
    return groups
      .flatMap((group: Locale.Group): Row[] => {
        const source: Deleatur.Catalogue = KeyCatalogue.create(group.source.tree)

        return group.others.map((other: LocaleFile): Row => ({
          file: other.nameIn(this.directory),
          keys: keys(source, KeyCatalogue.create(other.tree)),
        }))
      })
      .filter((row: Row): boolean => row.keys.length > 0)
      .sort((left: Row, right: Row): number => (left.file < right.file ? -1 : 1))
  }

  /**
   * The keys of one catalogue that another lacks. A plural form does not count when the other
   * has another form of that key: not every language has the same forms.
   *
   * @param {Deleatur.Catalogue} from The catalogue whose keys are looked for.
   * @param {Deleatur.Catalogue} other The catalogue they are looked for in.
   *
   * @private
   */
  private lacking(from: Deleatur.Catalogue, other: Deleatur.Catalogue): string[] {
    return [...from.keys].filter(
      (key: string): boolean =>
        other.has(key) === false &&
        PluralParser.hasForms(PluralParser.base(key) ?? '', other) === false,
    )
  }
}
