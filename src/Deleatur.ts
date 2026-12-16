import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import LocaleComparer from '@/Locale/LocaleComparer'
import type LocaleFile from '@/Locale/LocaleFile'
import LocaleFinder from '@/Locale/LocaleFinder'
import DirectiveParser from '@/Parser/DirectiveParser'
import LiteralParser from '@/Parser/LiteralParser'
import SentenceParser from '@/Parser/SentenceParser'
import SourceFileFinder from '@/Source/SourceFileFinder'
import UsageResolver from '@/Usage/UsageResolver'
import { resolve } from 'node:path'

const DIRECTIVE_PARSER: string = DirectiveParser.create().name
const IGNORE_ORIGIN: string = 'configuration'

export default class Deleatur {
  private readonly config: DeleaturTypes.Config
  private readonly root: string

  /**
   * Create a deleatur for one project.
   *
   * @param {DeleaturTypes.Config} config The project's configuration.
   * @param {string} root Directory that the paths in the configuration are relative to.
   *
   * @public
   */
  public static create(config: DeleaturTypes.Config, root: string): Deleatur {
    return new Deleatur(config, root)
  }

  /**
   * Store the configuration and the root.
   *
   * @param {DeleaturTypes.Config} config The project's configuration.
   * @param {string} root Directory that the paths in the configuration are relative to.
   *
   * @throws {DeleaturError} CONFIG_INVALID when a parser takes the name of the directive parser.
   *
   * @public
   */
  public constructor(config: DeleaturTypes.Config, root: string) {
    const names: string[] = (config.parsers ?? []).map(
      (parser: DeleaturTypes.Parser): string => parser.name,
    )
    if (names.includes(DIRECTIVE_PARSER) === true) {
      throw new DeleaturError(
        'CONFIG_INVALID',
        `"parsers" must not contain a parser named "${DIRECTIVE_PARSER}": the i18n-keep parser has that name.`,
      )
    }

    this.config = config
    this.root = resolve(root)
  }

  /**
   * Find out which keys of the source locale no code uses, which keys the code uses that the
   * source locale lacks, and which keys the other locale files lack or have alone. Changes
   * nothing.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID, SOURCE_UNREADABLE, PARSER_FAILED
   *
   * @public
   */
  public analyse(): DeleaturTypes.Report {
    const groups: Locale.Group[] = this.groups()
    const catalogue: KeyCatalogue = this.catalogue(
      ...groups.map((group: Locale.Group): Locale.Tree => group.source.tree),
    )
    const parsers: DeleaturTypes.Parser[] = [
      ...(this.config.parsers ?? [LiteralParser.create()]),
      ...(this.config.sentences === true ? [SentenceParser.create()] : []),
      DirectiveParser.create(),
    ]
    const files: DeleaturTypes.SourceFile[] = SourceFileFinder.find(this.root, this.config)
    if (files.length === 0) {
      throw new DeleaturError(
        'SOURCE_UNREADABLE',
        'No source files found, so every key would count as unused.',
        'Check the "include" and "exclude" entries of the configuration.',
      )
    }

    const findings: DeleaturTypes.Finding[] = files.flatMap(
      (file: DeleaturTypes.SourceFile): DeleaturTypes.Finding[] =>
        parsers.flatMap((parser: DeleaturTypes.Parser): DeleaturTypes.Finding[] =>
          this.findings(parser, file, catalogue),
        ),
    )

    const usage: DeleaturTypes.UsageReport = UsageResolver.resolve(
      [...findings, ...this.ignored()],
      catalogue,
    )

    const comparer: LocaleComparer = LocaleComparer.create(
      this.localesPath(),
      (tree: Locale.Tree): KeyCatalogue => this.catalogue(tree),
    )

    return {
      ...usage,
      untranslated: comparer.untranslated(groups, usage.unused),
      orphans: comparer.orphans(groups),
    }
  }

  /**
   * Remove keys from every locale file: all files are written, or none. A dry run does everything
   * but the writing, so it fails where a real run would fail.
   *
   * @param {string[]} unused The keys to remove, as reported by `analyse()`.
   * @param {boolean} dryRun Only count what would be removed.
   * @param {DeleaturTypes.Orphaned[]} orphans The keys to remove from one locale file only, as
   * reported by `analyse()`.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID, LOCALE_LAYOUT_UNSUPPORTED, LOCALE_UNWRITABLE
   *
   * @public
   */
  public prune(
    unused: string[],
    dryRun: boolean = false,
    orphans: DeleaturTypes.Orphaned[] = [],
  ): DeleaturTypes.PruneResult[] {
    const own: Map<string, string[]> = new Map(
      orphans.map((row: DeleaturTypes.Orphaned): [string, string[]] => [row.file, row.keys]),
    )
    const files: LocaleFile[] = this.groups()
      .flatMap((group: Locale.Group): LocaleFile[] => [group.source, ...group.others])
      .sort((left: LocaleFile, right: LocaleFile): number => (left.path < right.path ? -1 : 1))
    const results: DeleaturTypes.PruneResult[] = files.map(
      (file: LocaleFile): DeleaturTypes.PruneResult => {
        const name: string = file.nameIn(this.localesPath())

        return { file: name, removed: file.remove([...unused, ...(own.get(name) ?? [])]) }
      },
    )

    files.forEach((file: LocaleFile, index: number): void => {
      if (results[index]?.removed !== 0) {
        file.assertWritable()
      }
    })
    if (dryRun === true) {
      return results
    }

    files.forEach((file: LocaleFile): void => {
      file.write()
    })

    return results
  }

  /**
   * The absolute path of the locale directory.
   *
   * @private
   */
  private localesPath(): string {
    return resolve(this.root, this.config.locales)
  }

  /**
   * The keys of locale files, with the sentences among them when the configuration asks to
   * judge those.
   *
   * @param {Locale.Tree[]} trees The content of every locale file.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the content of a file is not an object.
   *
   * @private
   */
  private catalogue(...trees: Locale.Tree[]): KeyCatalogue {
    const catalogue: KeyCatalogue = KeyCatalogue.create(...trees)

    return this.config.sentences === true ? catalogue.withSentences() : catalogue
  }

  /**
   * The source locale files with their translations.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID
   *
   * @private
   */
  private groups(): Locale.Group[] {
    return LocaleFinder.find(this.localesPath(), this.config.source)
  }

  /**
   * The `ignore` entries of the configuration as findings. They count as declared, like an
   * `i18n-keep` entry, so one that no longer matches any key is reported as stale.
   *
   * @private
   */
  private ignored(): DeleaturTypes.Finding[] {
    return (this.config.ignore ?? []).map((entry: string): DeleaturTypes.Finding => ({
      ...(entry.includes('*') ? { pattern: entry } : { key: entry }),
      // Borrowed name: UsageResolver reports stale entries for the directive parser only.
      parser: DIRECTIVE_PARSER,
      origin: IGNORE_ORIGIN,
    }))
  }

  /**
   * Run one parser on one file and label what it finds with the parser and the origin.
   *
   * @param {DeleaturTypes.Parser} parser The parser to run.
   * @param {DeleaturTypes.SourceFile} file The source file.
   * @param {DeleaturTypes.Catalogue} catalogue The keys that exist.
   *
   * @throws {DeleaturError} PARSER_FAILED when the parser throws or returns something else than usages.
   *
   * @private
   */
  private findings(
    parser: DeleaturTypes.Parser,
    file: DeleaturTypes.SourceFile,
    catalogue: DeleaturTypes.Catalogue,
  ): DeleaturTypes.Finding[] {
    let usages: unknown
    try {
      usages = parser.parse(file, catalogue)
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw this.parserFailed(parser, file, reason)
    }
    if (this.areUsages(usages) === false) {
      throw this.parserFailed(
        parser,
        file,
        'it must return an array of { key } or { pattern }, with a line number or none',
      )
    }

    return usages.map((usage: DeleaturTypes.Usage): DeleaturTypes.Finding => ({
      ...usage,
      parser: parser.name,
      origin: usage.line === undefined ? file.path : `${file.path}:${usage.line}`,
    }))
  }

  /**
   * Whether a parser's return value is an array of usages.
   *
   * @param {unknown} value What the parser returned.
   *
   * @private
   */
  private areUsages(value: unknown): value is DeleaturTypes.Usage[] {
    return (
      Array.isArray(value) &&
      value.every((usage: unknown): boolean => {
        const candidate: Record<string, unknown> | null =
          typeof usage === 'object' ? (usage as Record<string, unknown> | null) : null

        const line: unknown = candidate?.line
        const hasLine: boolean =
          line === undefined || (Number.isInteger(line) && (line as number) > 0)

        return (
          hasLine && (typeof candidate?.key === 'string' || typeof candidate?.pattern === 'string')
        )
      })
    )
  }

  /**
   * A PARSER_FAILED error that names the parser and the file.
   *
   * @param {DeleaturTypes.Parser} parser The parser that failed.
   * @param {DeleaturTypes.SourceFile} file The file it failed on.
   * @param {string} reason What went wrong.
   *
   * @private
   */
  private parserFailed(
    parser: DeleaturTypes.Parser,
    file: DeleaturTypes.SourceFile,
    reason: string,
  ): DeleaturError {
    return new DeleaturError(
      'PARSER_FAILED',
      `The parser "${parser.name}" failed on ${file.path}: ${reason}`,
    )
  }
}
