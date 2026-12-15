import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import LocaleFile from '@/Locale/LocaleFile'
import DirectiveParser from '@/Parser/DirectiveParser'
import LiteralParser from '@/Parser/LiteralParser'
import SourceFileFinder from '@/Source/SourceFileFinder'
import UsageResolver from '@/Usage/UsageResolver'
import { readdirSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

const LOCALE_EXTENSION: string = '.json'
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
   * Find out which keys of the source locale no code uses. Changes nothing.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID, SOURCE_UNREADABLE, PARSER_FAILED
   *
   * @public
   */
  public analyse(): DeleaturTypes.Report {
    const source: LocaleFile = LocaleFile.read(join(this.localesPath(), this.config.source))
    const catalogue: KeyCatalogue = KeyCatalogue.create(source.tree)
    const parsers: DeleaturTypes.Parser[] = [
      ...(this.config.parsers ?? [LiteralParser.create()]),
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

    return UsageResolver.resolve([...findings, ...this.ignored()], catalogue)
  }

  /**
   * Remove keys from every locale file: all files are written, or none. A dry run does everything
   * but the writing, so it fails where a real run would fail.
   *
   * @param {string[]} unused The keys to remove, as reported by `analyse()`.
   * @param {boolean} dryRun Only count what would be removed.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID, LOCALE_LAYOUT_UNSUPPORTED, LOCALE_UNWRITABLE
   *
   * @public
   */
  public prune(unused: string[], dryRun: boolean = false): DeleaturTypes.PruneResult[] {
    const files: LocaleFile[] = this.localeFiles()
    const results: DeleaturTypes.PruneResult[] = files.map(
      (file: LocaleFile): DeleaturTypes.PruneResult => ({
        file: relative(this.localesPath(), file.path).split(sep).join('/'),
        removed: file.remove(unused),
      }),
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
   * The locale files to clean, sorted by path. With a source such as `en.json`: every `.json`
   * file in the locale directory. With a source in a language directory, such as
   * `en/common.json`: the file with that name in every language directory, and no other file.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the directory or a file cannot be read.
   *
   * @private
   */
  private localeFiles(): LocaleFile[] {
    const directory: string = this.localesPath()
    const namespace: string[] = this.config.source.split(/[\\/]/).slice(1)
    let names: string[]
    try {
      names = readdirSync(directory)
    } catch {
      throw new DeleaturError('LOCALE_UNREADABLE', `Cannot read the locale directory ${directory}.`)
    }

    return names
      .filter((name: string): boolean => namespace.length > 0 || name.endsWith(LOCALE_EXTENSION))
      .map((name: string): string => join(directory, name, ...namespace))
      .filter((path: string): boolean => this.isFile(path))
      .sort((left: string, right: string): number => (left < right ? -1 : 1))
      .map((path: string): LocaleFile => LocaleFile.read(path))
  }

  /**
   * Whether a path is an existing file.
   *
   * @param {string} path Absolute path.
   *
   * @private
   */
  private isFile(path: string): boolean {
    try {
      return statSync(path).isFile()
    } catch {
      return false
    }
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
