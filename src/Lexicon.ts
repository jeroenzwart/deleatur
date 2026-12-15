import type { Lexicon as LexiconTypes } from '@@types/Lexicon'
import LexiconError from '@/Errors/LexiconError'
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

export default class Lexicon {
  private readonly config: LexiconTypes.Config
  private readonly root: string

  /**
   * Create a lexicon for one project.
   *
   * @param {LexiconTypes.Config} config The project's configuration.
   * @param {string} root Directory that the paths in the configuration are relative to.
   *
   * @public
   */
  public static create(config: LexiconTypes.Config, root: string): Lexicon {
    return new Lexicon(config, root)
  }

  /**
   * Store the configuration and the root.
   *
   * @param {LexiconTypes.Config} config The project's configuration.
   * @param {string} root Directory that the paths in the configuration are relative to.
   *
   * @throws {LexiconError} CONFIG_INVALID when a parser takes the name of the directive parser.
   *
   * @public
   */
  public constructor(config: LexiconTypes.Config, root: string) {
    const names: string[] = (config.parsers ?? []).map(
      (parser: LexiconTypes.Parser): string => parser.name,
    )
    if (names.includes(DIRECTIVE_PARSER) === true) {
      throw new LexiconError(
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
   * @throws {LexiconError} LOCALE_UNREADABLE, LOCALE_INVALID, SOURCE_UNREADABLE, PARSER_FAILED
   *
   * @public
   */
  public analyse(): LexiconTypes.Report {
    const source: LocaleFile = LocaleFile.read(join(this.localesPath(), this.config.source))
    const catalogue: KeyCatalogue = KeyCatalogue.create(source.tree)
    const parsers: LexiconTypes.Parser[] = [
      ...(this.config.parsers ?? [LiteralParser.create()]),
      DirectiveParser.create(),
    ]
    const files: LexiconTypes.SourceFile[] = SourceFileFinder.find(this.root, this.config)
    if (files.length === 0) {
      throw new LexiconError(
        'SOURCE_UNREADABLE',
        'No source files found, so every key would count as unused.',
        'Check the "include" and "exclude" entries of the configuration.',
      )
    }

    const findings: LexiconTypes.Finding[] = files.flatMap(
      (file: LexiconTypes.SourceFile): LexiconTypes.Finding[] =>
        parsers.flatMap((parser: LexiconTypes.Parser): LexiconTypes.Finding[] =>
          this.findings(parser, file, catalogue),
        ),
    )

    return UsageResolver.resolve(findings, catalogue)
  }

  /**
   * Remove keys from every locale file: all files are written, or none. A dry run does everything
   * but the writing, so it fails where a real run would fail.
   *
   * @param {string[]} unused The keys to remove, as reported by `analyse()`.
   * @param {boolean} dryRun Only count what would be removed.
   *
   * @throws {LexiconError} LOCALE_UNREADABLE, LOCALE_INVALID, LOCALE_LAYOUT_UNSUPPORTED, LOCALE_UNWRITABLE
   *
   * @public
   */
  public prune(unused: string[], dryRun: boolean = false): LexiconTypes.PruneResult[] {
    const files: LocaleFile[] = this.localeFiles()
    const results: LexiconTypes.PruneResult[] = files.map(
      (file: LocaleFile): LexiconTypes.PruneResult => ({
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
   * @throws {LexiconError} LOCALE_UNREADABLE when the directory or a file cannot be read.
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
      throw new LexiconError('LOCALE_UNREADABLE', `Cannot read the locale directory ${directory}.`)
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
   * Run one parser on one file and label what it finds with the parser and the origin.
   *
   * @param {LexiconTypes.Parser} parser The parser to run.
   * @param {LexiconTypes.SourceFile} file The source file.
   * @param {LexiconTypes.Catalogue} catalogue The keys that exist.
   *
   * @throws {LexiconError} PARSER_FAILED when the parser throws or returns something else than usages.
   *
   * @private
   */
  private findings(
    parser: LexiconTypes.Parser,
    file: LexiconTypes.SourceFile,
    catalogue: LexiconTypes.Catalogue,
  ): LexiconTypes.Finding[] {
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

    return usages.map((usage: LexiconTypes.Usage): LexiconTypes.Finding => ({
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
  private areUsages(value: unknown): value is LexiconTypes.Usage[] {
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
   * @param {LexiconTypes.Parser} parser The parser that failed.
   * @param {LexiconTypes.SourceFile} file The file it failed on.
   * @param {string} reason What went wrong.
   *
   * @private
   */
  private parserFailed(
    parser: LexiconTypes.Parser,
    file: LexiconTypes.SourceFile,
    reason: string,
  ): LexiconError {
    return new LexiconError(
      'PARSER_FAILED',
      `The parser "${parser.name}" failed on ${file.path}: ${reason}`,
    )
  }
}
