import type { Deleatur } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import type LocaleFile from '@/Locale/LocaleFile'
import PluralParser from '@/Parser/PluralParser'
import Namespaces from '@/Usage/Namespaces'
import { relative, sep } from 'node:path'

type Row = { file: string; keys: string[] }
type CatalogueOf = (tree: Locale.Tree) => Deleatur.Catalogue
type KeysOf = (
  source: Deleatur.Catalogue,
  other: Deleatur.Catalogue,
  namespace?: string,
) => string[]

/**
 * Compares every translation with its source locale file: which keys it lacks, and which keys
 * only it has.
 */
export default class LocaleComparer {
  private readonly directory: string
  private readonly catalogueOf: CatalogueOf

  /**
   * Create a comparer for the locale files of one project.
   *
   * @param {string} directory Absolute path of the locale directory.
   * @param {CatalogueOf} catalogueOf Reads the keys of a locale file from its content.
   *
   * @public
   */
  public static create(directory: string, catalogueOf: CatalogueOf): LocaleComparer {
    return new LocaleComparer(directory, catalogueOf)
  }

  /**
   * Store the locale directory and how to read keys.
   *
   * @param {string} directory Absolute path of the locale directory.
   * @param {CatalogueOf} catalogueOf Reads the keys of a locale file from its content.
   *
   * @public
   */
  public constructor(directory: string, catalogueOf: CatalogueOf) {
    this.directory = directory
    this.catalogueOf = catalogueOf
  }

  /**
   * Per translation, the keys of its source file that it lacks. A key that is unused does not
   * count.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {string[]} unused The keys no code uses, with their namespace if the project has those.
   *
   * @public
   */
  public untranslated(groups: Locale.Group[], unused: string[]): Deleatur.Untranslated[] {
    return this.rows(
      groups,
      (source: Deleatur.Catalogue, other: Deleatur.Catalogue, namespace?: string): string[] => {
        const skipped: Set<string> = new Set(Namespaces.own(namespace, unused))

        return this.lacking(source, other).filter(
          (key: string): boolean => skipped.has(key) === false,
        )
      },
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
   * The keys of one catalogue that another lacks. A plural form does not count when the other
   * has another form of that key: not every language has the same forms.
   *
   * @param {Deleatur.Catalogue} from The catalogue whose keys are looked for.
   * @param {Deleatur.Catalogue} other The catalogue they are looked for in.
   *
   * @public
   */
  public lacking(from: Deleatur.Catalogue, other: Deleatur.Catalogue): string[] {
    return [...from.keys].filter(
      (key: string): boolean =>
        other.has(key) === false &&
        PluralParser.hasForms(PluralParser.base(key) ?? '', other) === false,
    )
  }

  /**
   * One row per translation that has keys to report, sorted by file. A translation that is
   * absent counts as a file without keys.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {KeysOf} keys The keys to report for a translation.
   *
   * @private
   */
  private rows(groups: Locale.Group[], keys: KeysOf): Row[] {
    return groups
      .flatMap((group: Locale.Group): Row[] => {
        const source: Deleatur.Catalogue = this.catalogueOf(group.source.tree)

        return [
          ...group.others.map((other: LocaleFile): Row => ({
            file: other.nameIn(this.directory),
            keys: keys(source, this.catalogueOf(other.tree), group.namespace),
          })),
          // A file that a language lacks altogether lacks every key.
          ...(group.absent ?? []).map((path: string): Row => ({
            file: relative(this.directory, path).split(sep).join('/'),
            keys: keys(source, this.catalogueOf({}), group.namespace),
          })),
        ]
      })
      .filter((row: Row): boolean => row.keys.length > 0)
      .sort((left: Row, right: Row): number => (left.file < right.file ? -1 : 1))
  }
}
