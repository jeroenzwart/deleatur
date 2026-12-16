import type { Deleatur } from '@@types/Deleatur'
import BlockFile from '@/Locale/BlockFile'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import type LocaleComparer from '@/Locale/LocaleComparer'
import ParserRunner from '@/Parser/ParserRunner'
import PluralParser from '@/Parser/PluralParser'
import Namespaces from '@/Usage/Namespaces'
import Pattern from '@/Usage/Pattern'
import UsageResolver from '@/Usage/UsageResolver'
import { join } from 'node:path'

const COMPONENT: RegExp = /\.vue$/
// An origin is a path, with the line behind it when the parser gave one.
const ORIGIN_LINE: RegExp = /:\d+$/

/**
 * The `<i18n>` blocks of the Vue components of a project. The keys of a block belong to its
 * component: only the code of that component can use them, and a report names such a key as
 * `path/of/Component.vue:key`.
 */
export default class ComponentBlocks {
  public readonly files: BlockFile[]
  private readonly language: string
  private readonly catalogues: Map<string, KeyCatalogue> = new Map()

  /**
   * Read the blocks of the components among the source files.
   *
   * @param {Deleatur.SourceFile[]} files The source files of the project.
   * @param {string} root Absolute path of the project root.
   * @param {string} language The language that defines which keys a block has.
   *
   * @throws {DeleaturError} LOCALE_INVALID when a block does not hold a JSON object.
   *
   * @public
   */
  public static create(
    files: Deleatur.SourceFile[],
    root: string,
    language: string,
  ): ComponentBlocks {
    return new ComponentBlocks(files, root, language)
  }

  /**
   * Read the blocks and the keys of the given language.
   *
   * @param {Deleatur.SourceFile[]} files The source files of the project.
   * @param {string} root Absolute path of the project root.
   * @param {string} language The language that defines which keys a block has.
   *
   * @throws {DeleaturError} LOCALE_INVALID when a block does not hold a JSON object.
   *
   * @public
   */
  public constructor(files: Deleatur.SourceFile[], root: string, language: string) {
    this.language = language
    this.files = files
      .filter((file: Deleatur.SourceFile): boolean => COMPONENT.test(file.path))
      .map((file: Deleatur.SourceFile): BlockFile =>
        BlockFile.create(join(root, file.path), file.path, file.content),
      )
      .filter((file: BlockFile): boolean => file.languages().length > 0)
    for (const file of this.files) {
      this.catalogues.set(file.name, this.catalogue(file, this.language))
    }
  }

  /**
   * The source files with the blocks blanked, so that a message does not count as a use of a key.
   *
   * @param {Deleatur.SourceFile[]} files The source files of the project.
   *
   * @public
   */
  public strip(files: Deleatur.SourceFile[]): Deleatur.SourceFile[] {
    const stripped: Map<string, string> = new Map(
      this.files.map((file: BlockFile): [string, string] => [file.name, file.withoutBlocks()]),
    )

    return files.map((file: Deleatur.SourceFile): Deleatur.SourceFile => ({
      path: file.path,
      content: stripped.get(file.path) ?? file.content,
    }))
  }

  /**
   * Add the keys of the blocks to the report of the locale files. Every block is judged by the
   * code of its own component. A key that a component reads from its block is not missing from
   * the source locale, and an entry that keeps such a key is not stale.
   *
   * @param {Deleatur.UsageReport} usage The report of the locale files.
   * @param {Deleatur.Parser[]} parsers The parsers to run.
   * @param {Deleatur.SourceFile[]} files The source files, without their blocks.
   *
   * @throws {DeleaturError} PARSER_FAILED when a parser throws or returns something else than usages.
   *
   * @public
   */
  public merge(
    usage: Deleatur.UsageReport,
    parsers: Deleatur.Parser[],
    files: Deleatur.SourceFile[],
  ): Deleatur.UsageReport {
    const own: Deleatur.UsageReport[] = files.flatMap(
      (file: Deleatur.SourceFile): Deleatur.UsageReport[] => {
        const catalogue: KeyCatalogue | undefined = this.catalogues.get(file.path)

        return catalogue === undefined
          ? []
          : [UsageResolver.resolve(ParserRunner.run(parsers, [file], catalogue), catalogue)]
      },
    )
    const names: string[] = [...this.catalogues.keys()]

    return {
      keys: own.reduce(
        (total: number, report: Deleatur.UsageReport): number => total + report.keys,
        usage.keys,
      ),
      unused: [
        ...usage.unused,
        ...own.flatMap((report: Deleatur.UsageReport, index: number): string[] =>
          report.unused.map((key: string): string => `${names[index]}:${key}`),
        ),
      ],
      patterns: [
        ...usage.patterns,
        ...own.flatMap((report: Deleatur.UsageReport): Deleatur.PatternReport[] => report.patterns),
      ],
      stale: usage.stale.filter(
        (row: Deleatur.StaleEntry): boolean => this.keeps(row.entry, row.origin) === false,
      ),
      missing: usage.missing.filter(
        (row: Deleatur.MissingKey): boolean => this.has(row.key, row.origin) === false,
      ),
    }
  }

  /**
   * What the other languages of every block lack, and what they have that the language that
   * defines the keys lacks: one row per component.
   *
   * @param {LocaleComparer} comparer Tells which keys one language has and another lacks.
   * @param {string[]} unused The keys no code uses, as the report names them.
   *
   * @public
   */
  public compare(
    comparer: LocaleComparer,
    unused: string[],
  ): Pick<Deleatur.Report, 'untranslated' | 'orphans'> {
    const untranslated: Deleatur.Untranslated[] = []
    const orphans: Deleatur.Orphaned[] = []
    for (const file of this.files) {
      const source: KeyCatalogue = this.catalogues.get(file.name) as KeyCatalogue
      const skipped: Set<string> = new Set(Namespaces.own(file.name, unused))
      const others: KeyCatalogue[] = this.others(file).map((language: string): KeyCatalogue =>
        this.catalogue(file, language),
      )
      untranslated.push({
        file: file.name,
        keys: this.distinct(others, (other: KeyCatalogue): string[] =>
          comparer
            .lacking(source, other)
            .filter((key: string): boolean => skipped.has(key) === false),
        ),
      })
      orphans.push({
        file: file.name,
        keys: this.distinct(others, (other: KeyCatalogue): string[] =>
          comparer.lacking(other, source),
        ),
      })
    }

    return {
      untranslated: untranslated.filter(
        (row: Deleatur.Untranslated): boolean => row.keys.length > 0,
      ),
      orphans: orphans.filter((row: Deleatur.Orphaned): boolean => row.keys.length > 0),
    }
  }

  /**
   * Where the keys of the blocks stand that can be removed: an unused key in the language that
   * defines the keys, a key without a source in the first language that has it.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   *
   * @public
   */
  public places(report: Deleatur.Report): Deleatur.Place[] {
    return this.files.flatMap((file: BlockFile): Deleatur.Place[] => {
      const orphans: string[] =
        report.orphans.find((row: Deleatur.Orphaned): boolean => row.file === file.name)?.keys ?? []

      return [
        ...Namespaces.own(file.name, report.unused).flatMap((key: string): Deleatur.Place[] =>
          this.place('unused', file, `${file.name}:${key}`, file.lineOf(key, this.language)),
        ),
        ...orphans.flatMap((key: string): Deleatur.Place[] =>
          this.place(
            'orphan',
            file,
            key,
            this.others(file)
              .map((language: string): number | undefined => file.lineOf(key, language))
              .find((line: number | undefined): boolean => line !== undefined),
          ),
        ),
      ]
    })
  }

  /**
   * The place of a key, when its line is known.
   *
   * @param {Deleatur.Place['kind']} kind Why the key can be removed.
   * @param {BlockFile} file The component that has the key.
   * @param {string} key The key, as the report names it.
   * @param {number | undefined} line The line the key stands on, if the component has it.
   *
   * @private
   */
  private place(
    kind: Deleatur.Place['kind'],
    file: BlockFile,
    key: string,
    line: number | undefined,
  ): Deleatur.Place[] {
    return line === undefined ? [] : [{ kind, key, file: file.name, line }]
  }

  /**
   * The languages of a component besides the one that defines the keys.
   *
   * @param {BlockFile} file A component with blocks.
   *
   * @private
   */
  private others(file: BlockFile): string[] {
    return file.languages().filter((language: string): boolean => language !== this.language)
  }

  /**
   * The keys of one language of a component.
   *
   * @param {BlockFile} file A component with blocks.
   * @param {string} language The language, as the blocks name it.
   *
   * @private
   */
  private catalogue(file: BlockFile, language: string): KeyCatalogue {
    return KeyCatalogue.create(...file.messages(language))
  }

  /**
   * The keys that a function gives for the catalogues, each key once.
   *
   * @param {KeyCatalogue[]} catalogues The catalogues to ask.
   * @param {(catalogue: KeyCatalogue) => string[]} keys The keys for one catalogue.
   *
   * @private
   */
  private distinct(
    catalogues: KeyCatalogue[],
    keys: (catalogue: KeyCatalogue) => string[],
  ): string[] {
    return [...new Set(catalogues.flatMap(keys))]
  }

  /**
   * Whether the block of the component that an origin names knows a key: as a key, as a parent
   * or as a key with only plural forms.
   *
   * @param {string} key A key that the code names.
   * @param {string} origin Where the code names it: `path` or `path:line`.
   *
   * @private
   */
  private has(key: string, origin: string): boolean {
    const catalogue: KeyCatalogue | undefined = this.catalogues.get(origin.replace(ORIGIN_LINE, ''))

    return (
      catalogue !== undefined &&
      (catalogue.has(key) || catalogue.isParent(key) || PluralParser.hasForms(key, catalogue))
    )
  }

  /**
   * Whether an entry keeps a key of the block of the component that an origin names.
   *
   * @param {string} entry A key or a pattern.
   * @param {string} origin Where the entry stands: `path` or `path:line`.
   *
   * @private
   */
  private keeps(entry: string, origin: string): boolean {
    const catalogue: KeyCatalogue | undefined = this.catalogues.get(origin.replace(ORIGIN_LINE, ''))
    const matcher: Pattern = Pattern.create(entry)

    return (
      catalogue !== undefined &&
      [...catalogue.keys].some((key: string): boolean => key === entry || matcher.matches(key))
    )
  }
}
