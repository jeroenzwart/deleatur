import type { Deleatur } from '@@types/Deleatur'
import BlockFile from '@/Locale/BlockFile'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import ParserRunner from '@/Parser/ParserRunner'
import PluralParser from '@/Parser/PluralParser'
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
      .filter((file: BlockFile): boolean => file.hasBlocks())
    for (const file of this.files) {
      this.catalogues.set(file.name, KeyCatalogue.create(...file.messages(this.language)))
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
