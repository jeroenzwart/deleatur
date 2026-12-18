import ConfigLoader from '@/Config/ConfigLoader'
import ConfigWriter from '@/Config/ConfigWriter'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const SOURCE: string = Bun.resolveSync('@/index', import.meta.dir)

describe('@/Config/ConfigWriter', (): void => {
  let directory: TemporaryDirectory

  /**
   * Write the configuration of the temporary project and return its content.
   */
  function written(): string {
    ConfigWriter.create(directory.path).write()

    return readFileSync(join(directory.path, 'deleatur.config.mjs'), 'utf-8')
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should write a configuration that loads for a project it knows nothing of', async (): Promise<void> => {
    directory.write('src/i18n/nl.json', '{}')
    directory.write('src/i18n/en.json', '{}')
    directory.write('src/a.ts', '')

    expect(ConfigWriter.create(directory.path).write()).toEqual([
      'Wrote deleatur.config.mjs. Check it, then run "deleatur".',
      'No i18n library recognised: only keys written out as strings are found. Set "parsers" when the code names keys otherwise.',
    ])
    expect((await ConfigLoader.load(directory.path)).config).toEqual({
      locales: 'src/i18n',
      source: 'en.json',
      include: ['src'],
    })
  })

  it('should take the language directory as source and the parsers of i18next', (): void => {
    directory.write('package.json', '{ "dependencies": { "react-i18next": "^15.0.0" } }')
    directory.write('public/locales/en/common.json', '{}')
    directory.write('public/locales/en/home.json', '{}')
    directory.write('app/a.ts', '')

    expect(written()).toBe(
      [
        "import { CallParser, LiteralParser, PluralParser } from '@jeroenzwart/deleatur'",
        '',
        '// Written by "deleatur init" for i18next.',
        'export default {',
        "  locales: 'public/locales',",
        "  source: 'en',",
        "  include: ['app'],",
        '  parsers: [',
        '    LiteralParser.create(),',
        '    PluralParser.create(),',
        "    CallParser.create({ functions: ['t'], hooks: ['useTranslation'] }),",
        '  ],',
        '}',
        '',
      ].join('\n'),
    )
  })

  it('should know the i18n libraries of the examples', async (): Promise<void> => {
    const cases: [string, string, string][] = [
      ['next-intl', 'messages/en.json', "scopes: ['useTranslations', 'getTranslations']"],
      ['vue-i18n', 'src/locales/en.json', "functions: ['$t', 't']"],
      ['intl-t', 'src/i18n/en.json', "PropertyParser.create({ accessors: ['t', 't.value'] })"],
      [
        'typesafe-i18n',
        'src/i18n/en/index.ts',
        "source: 'en/index.ts',\n  include: ['src'],\n  parsers: [PropertyParser.create({ accessors: ['LL', '$LL'] })]",
      ],
      ['@inlang/paraglide-js', 'messages/en.json', "PropertyParser.create({ accessors: ['m'] })"],
      ['react-intl', 'lang/en.json', '"deleatur init" for react-intl.'],
      ['@ngx-translate/core', 'src/assets/i18n/en.json', '"deleatur init" for ngx-translate.'],
      ['i18n-js', 'config/locales/en.yml', '"deleatur init" for i18n-js.'],
      [
        '@lingui/core',
        'src/locales/en/messages.po',
        "source: 'en/messages.po',\n  include: ['src'],\n  sentences: true",
      ],
    ]

    for (const [dependency, locale, expected] of cases) {
      const project: TemporaryDirectory = TemporaryDirectory.create()
      project.write('package.json', JSON.stringify({ devDependencies: { [dependency]: '1.0.0' } }))
      project.write(locale, '')
      project.write('src/a.ts', '')
      ConfigWriter.create(project.path).write()
      const content: string = readFileSync(join(project.path, 'deleatur.config.mjs'), 'utf-8')

      expect(content).toContain(expected)

      // Load it from the source, so every name the configuration uses must be imported and exist.
      project.write(
        'deleatur.config.mjs',
        content.replace("'@jeroenzwart/deleatur'", `'${SOURCE}'`),
      )
      await expect(ConfigLoader.load(project.path)).resolves.toBeDefined()
      project.remove()
    }
  })

  it('should say so when it finds no locale files', (): void => {
    directory.write('package.json', '{ "dependencies": { "vue-i18n": "^11.0.0" } }')

    expect(ConfigWriter.create(directory.path).write()).toEqual([
      'Wrote deleatur.config.mjs for vue-i18n. Check it, then run "deleatur".',
      'No locale files found: set "locales" and "source" yourself.',
    ])
    expect(written.bind(undefined)).toThrow(expect.objectContaining({ code: 'CONFIG_EXISTS' }))
  })
})
