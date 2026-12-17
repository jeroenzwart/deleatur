import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import type BlockFile from '@/Locale/BlockFile'
import ComponentBlocks from '@/Locale/ComponentBlocks'
import DuplicateFinder from '@/Locale/DuplicateFinder'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import KeyLocator from '@/Locale/KeyLocator'
import LinkedMessages from '@/Locale/LinkedMessages'
import LocaleComparer from '@/Locale/LocaleComparer'
import type LocaleFile from '@/Locale/LocaleFile'
import LocaleFinder from '@/Locale/LocaleFinder'
import TextComparer from '@/Locale/TextComparer'
import DirectiveParser from '@/Parser/DirectiveParser'
import LiteralParser from '@/Parser/LiteralParser'
import ParserRunner from '@/Parser/ParserRunner'
import SentenceParser from '@/Parser/SentenceParser'
import GitHistory from '@/Source/GitHistory'
import SourceFileFinder from '@/Source/SourceFileFinder'
import Namespaces from '@/Usage/Namespaces'
import UsageResolver from '@/Usage/UsageResolver'
import { resolve } from 'node:path'

const DIRECTIVE_PARSER: string = DirectiveParser.create().name

type KeysByNamespace = ReadonlyMap<string, ReadonlySet<string>>
type Target = { file: Locale.Removable; name: string; namespace: string | undefined }

export default class Deleatur {
  /** The origin of a finding that the configuration holds, instead of a source file. */
  public static readonly CONFIGURATION_ORIGIN: string = 'configuration'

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
    const found: DeleaturTypes.SourceFile[] = SourceFileFinder.find(this.root, this.config)
    if (found.length === 0) {
      throw new DeleaturError(
        'SOURCE_UNREADABLE',
        'No source files found, so every key would count as unused.',
        'Check the "include" and "exclude" entries of the configuration.',
      )
    }

    const blocks: ComponentBlocks | undefined = this.blocks(found)
    const files: DeleaturTypes.SourceFile[] = blocks?.strip(found) ?? found
    const keysByNamespace: KeysByNamespace = this.keysByNamespace(groups)
    const ofLocales: DeleaturTypes.UsageReport = this.usage(
      [
        ...ParserRunner.run(
          parsers,
          files,
          keysByNamespace.size === 0 ? catalogue : catalogue.withNamespaces(keysByNamespace),
        ),
        ...LinkedMessages.usages(groups, catalogue),
        ...this.ignored(),
      ],
      catalogue,
    )
    const usage: DeleaturTypes.UsageReport = blocks?.merge(ofLocales, parsers, files) ?? ofLocales

    const comparer: LocaleComparer = LocaleComparer.create(
      this.namingDirectory(),
      (tree: Locale.Tree): KeyCatalogue => this.catalogue(tree),
    )

    const ofBlocks: Pick<DeleaturTypes.Report, 'untranslated' | 'orphans'> | undefined =
      blocks?.compare(comparer, usage.unused)

    return {
      ...usage,
      untranslated: [
        ...comparer.untranslated(groups, usage.unused),
        ...(ofBlocks?.untranslated ?? []),
      ],
      orphans: [...comparer.orphans(groups), ...(ofBlocks?.orphans ?? [])],
    }
  }

  /**
   * Where the keys of a report stand that `prune()` removes: an unused key in its source locale
   * file, a key without a source in its translation. Changes nothing.
   *
   * @param {DeleaturTypes.Report} report The report, as returned by `analyse()`.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID
   *
   * @public
   */
  public places(report: DeleaturTypes.Report): DeleaturTypes.Place[] {
    return [
      ...KeyLocator.locate(this.groups(), report, this.root, this.namingDirectory()),
      ...(this.projectBlocks()?.places(report) ?? []),
    ]
  }

  /**
   * The texts that more than one used key of the source locale has: keys that could be one.
   * Changes nothing. Only JSON locale files take part.
   *
   * @param {DeleaturTypes.Report} report The report, as returned by `analyse()`.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID
   *
   * @public
   */
  public duplicates(report: DeleaturTypes.Report): DeleaturTypes.Duplicate[] {
    return DuplicateFinder.find(this.groups(), report.unused)
  }

  /**
   * The calls of a translate function that name no key and no part of one, such as
   * `t(item.label)`: a key that only such a call uses is reported as unused. Changes nothing.
   * Empty unless a parser of the configuration knows the translate functions, as the call
   * parser does.
   *
   * @throws {DeleaturError} SOURCE_UNREADABLE
   *
   * @public
   */
  public blind(): DeleaturTypes.BlindSpot[] {
    const parsers: DeleaturTypes.Parser[] = (this.config.parsers ?? []).filter(
      (parser: DeleaturTypes.Parser): boolean => parser.blind !== undefined,
    )
    if (parsers.length === 0) {
      return []
    }

    return SourceFileFinder.find(this.root, this.config).flatMap(
      (file: DeleaturTypes.SourceFile): DeleaturTypes.BlindSpot[] =>
        parsers.flatMap((parser: DeleaturTypes.Parser): DeleaturTypes.BlindSpot[] =>
          (parser.blind?.(file) ?? []).map(
            (found: DeleaturTypes.Blind): DeleaturTypes.BlindSpot => ({
              call: found.call,
              origin: `${file.path}:${found.line}`,
            }),
          ),
        ),
    )
  }

  /**
   * The translations of used keys whose placeholders, such as `{count}` or `<b>`, are not those
   * of the source text. Changes nothing. Only JSON locale files take part.
   *
   * @param {DeleaturTypes.Report} report The report, as returned by `analyse()`.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID
   *
   * @public
   */
  public mismatched(report: DeleaturTypes.Report): DeleaturTypes.Mismatch[] {
    return TextComparer.mismatched(this.groups(), report.unused, this.root)
  }

  /**
   * Per translation, the used keys whose text is empty or the same as that of the source.
   * Changes nothing. Only JSON locale files take part.
   *
   * @param {DeleaturTypes.Report} report The report, as returned by `analyse()`.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID
   *
   * @public
   */
  public untouched(report: DeleaturTypes.Report): DeleaturTypes.Untouched[] {
    return TextComparer.untouched(this.groups(), report.unused, this.root)
  }

  /**
   * The day the code last named each of the keys, as `2025-03-05`, according to git: for an
   * unused key, the day its last use went. A key that the code never wrote out is left out.
   * Changes nothing. Reads the git history once, whatever the number of keys.
   *
   * @param {string[]} keys Keys, as reported by `analyse()`.
   *
   * @throws {DeleaturError} GIT_FAILED when the project is not in a git repository.
   *
   * @public
   */
  public async lastUsed(keys: string[]): Promise<Map<string, string>> {
    // The code writes a key without its namespace or component.
    const texts: Map<string, string> = new Map(
      keys.map((key: string): [string, string] => [key, key.slice(key.lastIndexOf(':') + 1)]),
    )
    const changes: Map<string, string> = await GitHistory.create(
      this.root,
      this.config.include,
      [this.config.locales].flat(),
    ).lastChanges([...texts.values()])
    const days: Map<string, string> = new Map()
    for (const [key, text] of texts) {
      const day: string | undefined = changes.get(text)
      if (day !== undefined) {
        days.set(key, day)
      }
    }

    return days
  }

  /**
   * Remove keys from every locale file: all files are written, or none. A dry run does everything
   * but the writing, so it fails where a real run would fail.
   *
   * @param {string[]} unused The keys to remove, as reported by `analyse()`: written as
   * `namespace:key` when the source is a language directory.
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
    const targets: Target[] = this.targets()
    const results: DeleaturTypes.PruneResult[] = targets.map(
      (target: Target): DeleaturTypes.PruneResult => ({
        file: target.name,
        removed: target.file.remove([
          ...Namespaces.own(target.namespace, unused),
          ...(own.get(target.name) ?? []),
        ]),
      }),
    )

    targets.forEach((target: Target, index: number): void => {
      if (results[index]?.removed !== 0) {
        target.file.assertWritable()
      }
    })
    if (dryRun === true) {
      return results
    }

    targets.forEach((target: Target): void => {
      target.file.write()
    })

    return results
  }

  /**
   * Every file that keys are removed from, sorted by path, with its name in reports and the
   * namespace of its keys: the locale files, and the components with an i18n block when the
   * configuration asks to judge those.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID, SOURCE_UNREADABLE
   *
   * @private
   */
  private targets(): Target[] {
    const directory: string = this.namingDirectory()
    const blocks: ComponentBlocks | undefined = this.projectBlocks()

    return [
      ...this.groups().flatMap((group: Locale.Group): Target[] =>
        [group.source, ...group.others].map((file: LocaleFile): Target => ({
          file,
          name: file.nameIn(directory),
          namespace: group.namespace,
        })),
      ),
      ...(blocks?.files ?? []).map((file: BlockFile): Target => ({
        file,
        name: file.name,
        namespace: file.name,
      })),
    ].sort((left: Target, right: Target): number => (left.file.path < right.file.path ? -1 : 1))
  }

  /**
   * The i18n blocks of the components of the project, when the configuration asks to judge
   * those. Reads the source files.
   *
   * @throws {DeleaturError} LOCALE_INVALID, SOURCE_UNREADABLE
   *
   * @private
   */
  private projectBlocks(): ComponentBlocks | undefined {
    return this.blocks(
      this.config.blocks === undefined ? [] : SourceFileFinder.find(this.root, this.config),
    )
  }

  /**
   * The i18n blocks of the components among the source files, when the configuration asks to
   * judge those.
   *
   * @param {DeleaturTypes.SourceFile[]} files The source files of the project.
   *
   * @throws {DeleaturError} LOCALE_INVALID when a block does not hold a JSON object.
   *
   * @private
   */
  private blocks(files: DeleaturTypes.SourceFile[]): ComponentBlocks | undefined {
    return this.config.blocks === undefined
      ? undefined
      : ComponentBlocks.create(files, this.root, this.config.blocks)
  }

  /**
   * The absolute paths of the locale directories.
   *
   * @private
   */
  private localesPaths(): string[] {
    return [this.config.locales]
      .flat()
      .map((directory: string): string => resolve(this.root, directory))
  }

  /**
   * The directory that reports name a locale file from: the locale directory, or the project
   * root when there are several.
   *
   * @private
   */
  private namingDirectory(): string {
    const paths: string[] = this.localesPaths()

    return paths.length === 1 ? (paths[0] as string) : this.root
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
   * The keys of every namespace, by its name: empty unless the source is a language directory.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   *
   * @private
   */
  private keysByNamespace(groups: Locale.Group[]): KeysByNamespace {
    const keys: Map<string, ReadonlySet<string>> = new Map()
    for (const group of groups) {
      if (group.namespace !== undefined) {
        // Two locale directories can hold a namespace of the same name: its keys are those of both.
        keys.set(
          group.namespace,
          new Set([
            ...(keys.get(group.namespace) ?? []),
            ...this.catalogue(group.source.tree).keys,
          ]),
        )
      }
    }

    return keys
  }

  /**
   * Which keys the findings leave unused. In a project with namespaces every key is judged in
   * its own namespace, and named as `namespace:key`.
   *
   * @param {DeleaturTypes.Finding[]} findings Every usage found.
   * @param {KeyCatalogue} catalogue The keys that exist.
   *
   * @private
   */
  private usage(
    findings: DeleaturTypes.Finding[],
    catalogue: KeyCatalogue,
  ): DeleaturTypes.UsageReport {
    if (catalogue.namespaces === undefined) {
      return UsageResolver.resolve(findings, catalogue)
    }

    const namespaces: Namespaces = Namespaces.create(catalogue.namespaces)

    return UsageResolver.resolve(namespaces.qualify(findings), namespaces.catalogue())
  }

  /**
   * The source locale files with their translations.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE, LOCALE_INVALID
   *
   * @private
   */
  private groups(): Locale.Group[] {
    return this.localesPaths().flatMap((directory: string): Locale.Group[] =>
      LocaleFinder.find(directory, this.config.source),
    )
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
      origin: Deleatur.CONFIGURATION_ORIGIN,
    }))
  }
}
