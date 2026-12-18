import ConfigLoader from '@/Config/ConfigLoader'
import DeleaturError from '@/Errors/DeleaturError'
import LocaleFile from '@/Locale/LocaleFile'
import { existsSync, readdirSync, readFileSync, writeFileSync, type Dirent } from 'node:fs'
import { join } from 'node:path'

/** What deleatur needs to know of one i18n library. */
type Preset = {
  name: string
  /** The packages that tell the project uses the library. */
  packages: string[]
  /** What the configuration imports from deleatur. */
  imports: string[]
  /** The lines of the configuration behind `include`. */
  lines: string[]
  /** Whether the library keeps one locale file per namespace in a language directory. */
  namespaces?: boolean
}
type Locales = { locales: string; source: string }

const FILE_NAME: string = 'deleatur.config.mjs'
const PACKAGE: string = '@jeroenzwart/deleatur'
// The first preset that the project depends on wins, so a library without parsers comes last.
const PRESETS: Preset[] = [
  {
    name: 'next-intl',
    packages: ['next-intl'],
    imports: ['CallParser', 'LiteralParser'],
    lines: [
      '  parsers: [',
      '    LiteralParser.create(),',
      "    CallParser.create({ functions: ['t'], scopes: ['useTranslations', 'getTranslations'] }),",
      '  ],',
    ],
  },
  {
    name: 'i18next',
    packages: ['i18next', 'react-i18next', 'next-i18next'],
    imports: ['CallParser', 'LiteralParser', 'PluralParser'],
    lines: [
      '  parsers: [',
      '    LiteralParser.create(),',
      '    PluralParser.create(),',
      "    CallParser.create({ functions: ['t'], hooks: ['useTranslation'] }),",
      '  ],',
    ],
    namespaces: true,
  },
  {
    name: 'vue-i18n',
    packages: ['vue-i18n'],
    imports: ['CallParser', 'LiteralParser'],
    lines: ["  parsers: [LiteralParser.create(), CallParser.create({ functions: ['$t', 't'] })],"],
  },
  {
    // intl-t reads a message as a property chain, also behind a Vue ref, or by its path.
    name: 'intl-t',
    packages: ['intl-t'],
    imports: ['LiteralParser', 'PropertyParser'],
    lines: [
      "  parsers: [LiteralParser.create(), PropertyParser.create({ accessors: ['t', 't.value'] })],",
    ],
  },
  {
    // typesafe-i18n reads a message as a property chain: LL.nav.home().
    name: 'typesafe-i18n',
    packages: ['typesafe-i18n'],
    imports: ['PropertyParser'],
    lines: ["  parsers: [PropertyParser.create({ accessors: ['LL', '$LL'] })],"],
  },
  {
    // Paraglide compiles every message into a function: m.hello_world().
    name: 'Paraglide',
    packages: ['@inlang/paraglide-js'],
    imports: ['PropertyParser'],
    lines: ["  parsers: [PropertyParser.create({ accessors: ['m'] })],"],
  },
  { name: 'Lingui', packages: ['@lingui/core'], imports: [], lines: ['  sentences: true,'] },
  // These name their keys as strings, which deleatur reads without a parser.
  { name: 'react-intl', packages: ['react-intl'], imports: [], lines: [] },
  { name: 'ngx-translate', packages: ['@ngx-translate/core'], imports: [], lines: [] },
  { name: 'i18n-js', packages: ['i18n-js'], imports: [], lines: [] },
]
// Where projects keep their locale files, most telling first.
const LOCALE_DIRECTORIES: string[] = [
  'public/locales',
  'src/locales',
  'locales',
  'src/i18n',
  'i18n',
  'messages',
  'src/assets/i18n',
  'src/lang',
  'lang',
  'config/locales',
  'src/translations',
  'translations',
]
const SOURCE_DIRECTORIES: string[] = ['src', 'app', 'lib']
const ENGLISH: RegExp = /^en(?:[._-]|$)/
const NOT_FOUND: Locales = { locales: 'src/locales', source: 'en.json' }

/**
 * Writes a first configuration file for a project: it looks for the i18n library in
 * `package.json` and for the locale files in the usual places. The result is a start to check,
 * not a promise that it fits.
 */
export default class ConfigWriter {
  private readonly directory: string

  /**
   * Create a writer for one project.
   *
   * @param {string} directory Absolute path of the project.
   *
   * @public
   */
  public static create(directory: string): ConfigWriter {
    return new ConfigWriter(directory)
  }

  /**
   * Store the project directory.
   *
   * @param {string} directory Absolute path of the project.
   *
   * @public
   */
  public constructor(directory: string) {
    this.directory = directory
  }

  /**
   * Write `deleatur.config.mjs` and return what to tell the user, one line each.
   *
   * @throws {DeleaturError} CONFIG_EXISTS when the project has a configuration file.
   *
   * @public
   */
  public write(): string[] {
    const existing: string | undefined = ConfigLoader.fileNames.find((name: string): boolean =>
      existsSync(join(this.directory, name)),
    )
    if (existing !== undefined) {
      throw new DeleaturError(
        'CONFIG_EXISTS',
        `The project already has ${existing}.`,
        'Remove it to have a new one written.',
      )
    }

    const preset: Preset | undefined = this.preset()
    const locales: Locales | undefined = this.locales(preset?.namespaces === true)
    writeFileSync(join(this.directory, FILE_NAME), this.content(preset, locales ?? NOT_FOUND))

    return [
      `Wrote ${FILE_NAME}${preset === undefined ? '' : ` for ${preset.name}`}. Check it, then run "deleatur".`,
      ...(preset === undefined
        ? [
            'No i18n library recognised: only keys written out as strings are found. Set "parsers" when the code names keys otherwise.',
          ]
        : []),
      ...(locales === undefined
        ? ['No locale files found: set "locales" and "source" yourself.']
        : []),
    ]
  }

  /**
   * The i18n library of the project, when `package.json` names one that deleatur knows.
   *
   * @private
   */
  private preset(): Preset | undefined {
    let manifest: Record<string, Record<string, string> | undefined>
    try {
      manifest = JSON.parse(readFileSync(join(this.directory, 'package.json'), 'utf-8'))
    } catch {
      return undefined
    }

    const dependencies: Record<string, string> = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
    }

    return PRESETS.find((preset: Preset): boolean =>
      preset.packages.some((name: string): boolean => Object.hasOwn(dependencies, name)),
    )
  }

  /**
   * The first usual locale directory that holds a locale file or a language directory, with
   * its source: the English one when there is one.
   *
   * @param {boolean} namespaces Whether a language directory holds one file per namespace.
   *
   * @private
   */
  private locales(namespaces: boolean): Locales | undefined {
    for (const locales of LOCALE_DIRECTORIES) {
      const entries: Dirent[] = this.entries(locales).filter(
        (entry: Dirent): boolean => entry.isDirectory() || LocaleFile.supports(entry.name),
      )
      const source: Dirent | undefined =
        entries.find((entry: Dirent): boolean => ENGLISH.test(entry.name)) ?? entries[0]
      if (source === undefined) {
        continue
      }

      const files: Dirent[] = source.isDirectory()
        ? this.entries(join(locales, source.name)).filter((entry: Dirent): boolean =>
            LocaleFile.supports(entry.name),
          )
        : []

      return {
        locales,
        // One file in a language directory is the source itself; more are namespaces.
        source:
          files.length === 1 && namespaces === false
            ? `${source.name}/${(files[0] as Dirent).name}`
            : source.name,
      }
    }

    return undefined
  }

  /**
   * The entries of a directory of the project, sorted by name; none when it does not exist.
   *
   * @param {string} path Path of the directory in the project.
   *
   * @private
   */
  private entries(path: string): Dirent[] {
    try {
      return readdirSync(join(this.directory, path), { withFileTypes: true }).sort(
        (left: Dirent, right: Dirent): number => (left.name < right.name ? -1 : 1),
      )
    } catch {
      return []
    }
  }

  /**
   * The text of the configuration file.
   *
   * @param {Preset | undefined} preset The i18n library of the project, if it is known.
   * @param {Locales} locales The locale directory and its source.
   *
   * @private
   */
  private content(preset: Preset | undefined, locales: Locales): string {
    const include: string =
      SOURCE_DIRECTORIES.find((name: string): boolean => existsSync(join(this.directory, name))) ??
      (SOURCE_DIRECTORIES[0] as string)
    const imports: string[] = preset?.imports ?? []

    return [
      ...(imports.length === 0 ? [] : [`import { ${imports.join(', ')} } from '${PACKAGE}'`, '']),
      `// Written by "deleatur init"${preset === undefined ? '' : ` for ${preset.name}`}.`,
      'export default {',
      `  locales: '${locales.locales}',`,
      `  source: '${locales.source}',`,
      `  include: ['${include}'],`,
      ...(preset?.lines ?? []),
      '}',
      '',
    ].join('\n')
  }
}
