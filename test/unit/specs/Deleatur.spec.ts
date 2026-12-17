import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import Deleatur from '@/Deleatur'
import CallParser from '@/Parser/CallParser'
import LiteralParser from '@/Parser/LiteralParser'
import PluralParser from '@/Parser/PluralParser'
import PropertyParser from '@/Parser/PropertyParser'
import { fixturePath } from '#test/helpers/Fixtures'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { chmodSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('@/Deleatur', (): void => {
  const flat: DeleaturTypes.Config = { locales: 'app/i18n', source: 'en.json', include: ['app'] }
  let directory: TemporaryDirectory

  /**
   * The content of a file in the temporary project.
   *
   * @param {string} path Path relative to the project.
   */
  function read(path: string): string {
    return readFileSync(join(directory.path, path), 'utf-8')
  }

  /**
   * A deleatur for the nested fixture, which names its keys as property chains.
   */
  function nested(): Deleatur {
    return Deleatur.create(
      {
        locales: 'src/i18n',
        source: 'en.json',
        include: ['src'],
        parsers: [PropertyParser.create({ accessors: ['t', 't.value'] })],
      },
      directory.path,
    )
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  describe('with string keys', (): void => {
    beforeEach((): void => {
      directory.copyFrom(fixturePath('flat-project'))
    })

    it('should report the unused keys and the patterns of a project with string keys', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(flat, directory.path).analyse()

      expect(report.keys).toBe(7)
      expect(report.unused).toEqual(['HOURS.OLD', 'DEAD.KEY'])
      expect(report.patterns).toEqual([
        { pattern: 'MENU.ITEM.*', protects: 2, origin: 'app/src/menu.ts:1' },
        { pattern: '*.ERROR.#*', protects: 1, origin: 'app/src/errors.ts:2' },
        { pattern: 'RULES.#*', protects: 1, origin: 'app/src/errors.ts:1' },
      ])
      expect(report.stale).toEqual([])
    })

    it('should let a custom parser that is a plain object protect a key', (): void => {
      const own: DeleaturTypes.Parser = {
        name: 'own',
        parse: (): DeleaturTypes.Usage[] => [{ key: 'DEAD.KEY' }],
      }
      const report: DeleaturTypes.Report = Deleatur.create(
        { ...flat, parsers: [LiteralParser.create(), own] },
        directory.path,
      ).analyse()

      expect(report.unused).toEqual(['HOURS.OLD'])
    })

    it('should give a usage without a line the file as origin', (): void => {
      const own: DeleaturTypes.Parser = {
        name: 'own',
        parse: (file: DeleaturTypes.SourceFile): DeleaturTypes.Usage[] =>
          file.path === 'app/src/menu.ts' ? [{ pattern: 'DEAD.*' }] : [],
      }
      const report: DeleaturTypes.Report = Deleatur.create(
        { ...flat, parsers: [own] },
        directory.path,
      ).analyse()

      expect(report.patterns).toContainEqual({
        pattern: 'DEAD.*',
        protects: 1,
        origin: 'app/src/menu.ts',
      })
    })

    it('should report a directive entry that matches no key as stale', (): void => {
      directory.write('app/src/stale.ts', '// i18n-keep: GONE.*')
      const report: DeleaturTypes.Report = Deleatur.create(flat, directory.path).analyse()

      expect(report.stale).toEqual([{ entry: 'GONE.*', origin: 'app/src/stale.ts:1' }])
    })

    it('should keep the keys and patterns that the configuration ignores', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(
        { ...flat, ignore: ['DEAD.KEY', 'HOURS.O*'] },
        directory.path,
      ).analyse()

      expect(report.unused).toEqual([])
      expect(report.patterns).toContainEqual({
        pattern: 'HOURS.O*',
        protects: 1,
        origin: 'configuration',
      })
    })

    it('should report an ignore entry that matches no key as stale', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(
        { ...flat, ignore: ['GONE.KEY', 'GONE.*'] },
        directory.path,
      ).analyse()

      expect(report.stale).toEqual([
        { entry: 'GONE.KEY', origin: 'configuration' },
        { entry: 'GONE.*', origin: 'configuration' },
      ])
    })

    it('should stop when a custom parser throws or returns something that is not a usage', (): void => {
      const parsers: DeleaturTypes.Parser[] = [
        {
          name: 'own',
          parse: (): DeleaturTypes.Usage[] => {
            throw new Error('boom')
          },
        },
        { name: 'own', parse: (): DeleaturTypes.Usage[] => [{ nope: true }] as never },
        { name: 'own', parse: (): DeleaturTypes.Usage[] => 'nope' as never },
      ]

      for (const parser of parsers) {
        const deleatur: Deleatur = Deleatur.create({ ...flat, parsers: [parser] }, directory.path)

        expect((): DeleaturTypes.Report => deleatur.analyse()).toThrow(
          expect.objectContaining({
            code: 'PARSER_FAILED',
            message: expect.stringMatching(/own.*app\/src\/errors\.ts/),
          }),
        )
      }
    })

    it('should refuse a source locale that does not exist', (): void => {
      const deleatur: Deleatur = Deleatur.create({ ...flat, source: 'de.json' }, directory.path)

      expect((): DeleaturTypes.Report => deleatur.analyse()).toThrow(
        expect.objectContaining({ code: 'LOCALE_UNREADABLE' }),
      )
    })

    it('should remove the unused keys from every locale file', (): void => {
      const results: DeleaturTypes.PruneResult[] = Deleatur.create(flat, directory.path).prune([
        'HOURS.OLD',
        'DEAD.KEY',
      ])

      expect(results).toEqual([
        { file: 'en.json', removed: 2 },
        { file: 'nl.json', removed: 1 },
      ])
      expect(Object.keys(JSON.parse(read('app/i18n/en.json')))).toEqual([
        'MENU.ITEM.HOME',
        'MENU.ITEM.SETTINGS',
        'HOURS.TITLE',
        'SHIFT.ERROR.#CLOSED',
        'RULES.#MAX_HOURS',
      ])
    })

    it('should count what a dry run would remove without writing', (): void => {
      const before: string = read('app/i18n/en.json')
      const results: DeleaturTypes.PruneResult[] = Deleatur.create(flat, directory.path).prune(
        ['HOURS.OLD', 'DEAD.KEY'],
        true,
      )

      expect(results).toEqual([
        { file: 'en.json', removed: 2 },
        { file: 'nl.json', removed: 1 },
      ])
      expect(read('app/i18n/en.json')).toBe(before)
    })

    it('should report a locale file that loses nothing with a zero count and leave it alone', (): void => {
      directory.write('app/i18n/de.json', '{"HOURS.TITLE":"Stunden"}')
      const results: DeleaturTypes.PruneResult[] = Deleatur.create(flat, directory.path).prune([
        'DEAD.KEY',
      ])

      expect(results[0]).toEqual({ file: 'de.json', removed: 0 })
      expect(read('app/i18n/de.json')).toBe('{"HOURS.TITLE":"Stunden"}')
    })

    it('should change no file when one locale file cannot be rewritten', (): void => {
      const before: string = read('app/i18n/en.json')
      directory.write('app/i18n/nl.json', '{"DEAD.KEY":"x"}')
      const deleatur: Deleatur = Deleatur.create(flat, directory.path)

      expect((): DeleaturTypes.PruneResult[] => deleatur.prune(['DEAD.KEY'])).toThrow(
        expect.objectContaining({ code: 'LOCALE_LAYOUT_UNSUPPORTED' }),
      )
      expect(read('app/i18n/en.json')).toBe(before)
      expect(read('app/i18n/nl.json')).toBe('{"DEAD.KEY":"x"}')
    })

    it('should report and remove the keys that only another locale file has', (): void => {
      directory.write('app/i18n/nl.json', '{\n  "HOURS.TITLE": "Uren",\n  "GONE.KEY": "Weg"\n}\n')
      const deleatur: Deleatur = Deleatur.create(flat, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.orphans).toEqual([{ file: 'nl.json', keys: ['GONE.KEY'] }])
      expect(deleatur.prune([], false, report.orphans)).toEqual([
        { file: 'en.json', removed: 0 },
        { file: 'nl.json', removed: 1 },
      ])
      expect(read('app/i18n/nl.json')).toBe('{\n  "HOURS.TITLE": "Uren"\n}\n')
    })

    it('should refuse to analyse when no source file is found', (): void => {
      const deleatur: Deleatur = Deleatur.create({ ...flat, include: ['app/i18n'] }, directory.path)

      expect((): DeleaturTypes.Report => deleatur.analyse()).toThrow(
        expect.objectContaining({ code: 'SOURCE_UNREADABLE' }),
      )
    })

    // Root may write to a read-only file, so there is nothing to refuse.
    it.skipIf(process.getuid?.() === 0)(
      'should change no file when one locale file may not be written to',
      (): void => {
        const before: string = read('app/i18n/en.json')
        chmodSync(join(directory.path, 'app/i18n/nl.json'), 0o444)
        const deleatur: Deleatur = Deleatur.create(flat, directory.path)

        expect((): DeleaturTypes.PruneResult[] => deleatur.prune(['DEAD.KEY'])).toThrow(
          expect.objectContaining({ code: 'LOCALE_UNWRITABLE' }),
        )
        expect(read('app/i18n/en.json')).toBe(before)
      },
    )

    it('should refuse a custom parser that takes the name of the directive parser', (): void => {
      const own: DeleaturTypes.Parser = {
        name: 'directive',
        parse: (): DeleaturTypes.Usage[] => [],
      }

      expect((): Deleatur => Deleatur.create({ ...flat, parsers: [own] }, directory.path)).toThrow(
        expect.objectContaining({ code: 'CONFIG_INVALID' }),
      )
    })

    it('should stop when a custom parser returns a line that is not a line number', (): void => {
      const own: DeleaturTypes.Parser = {
        name: 'own',
        parse: (): DeleaturTypes.Usage[] => [{ pattern: 'DEAD.*', line: 'x' }] as never,
      }
      const deleatur: Deleatur = Deleatur.create({ ...flat, parsers: [own] }, directory.path)

      expect((): DeleaturTypes.Report => deleatur.analyse()).toThrow(
        expect.objectContaining({ code: 'PARSER_FAILED' }),
      )
    })

    it('should ignore a directory in the locale directory whose name ends in .json', (): void => {
      mkdirSync(join(directory.path, 'app/i18n/archive.json'))
      const results: DeleaturTypes.PruneResult[] = Deleatur.create(flat, directory.path).prune([
        'DEAD.KEY',
      ])

      expect(results.map((result: DeleaturTypes.PruneResult): string => result.file)).toEqual([
        'en.json',
        'nl.json',
      ])
    })

    it('should change no file when one locale file cannot be read', (): void => {
      const before: string = read('app/i18n/en.json')
      directory.write('app/i18n/broken.json', '{ nope')
      const deleatur: Deleatur = Deleatur.create(flat, directory.path)

      expect((): DeleaturTypes.PruneResult[] => deleatur.prune(['DEAD.KEY'])).toThrow(
        expect.objectContaining({ code: 'LOCALE_UNREADABLE' }),
      )
      expect(read('app/i18n/en.json')).toBe(before)
    })
  })

  describe('with a directory per language', (): void => {
    const config: DeleaturTypes.Config = {
      locales: 'locales',
      source: 'en/common.json',
      include: ['src'],
    }
    const home: string = '{\n  "old": "Still used on the home page"\n}\n'
    const other: string = '{\n  "old": "Not a locale file"\n}\n'

    beforeEach((): void => {
      directory.write('locales/en/common.json', '{\n  "title": "Title",\n  "old": "Old"\n}\n')
      directory.write('locales/nl/common.json', '{\n  "title": "Titel",\n  "old": "Oud"\n}\n')
      directory.write('locales/en/home.json', home)
      directory.write('locales/nl/home.json', home)
      directory.write('locales/de/home.json', home)
      directory.write('locales/languages.json', other)
      directory.write('src/a.ts', "t('title')")
    })

    it('should say where the unused keys and the keys without a source stand', (): void => {
      directory.write('locales/nl/common.json', '{\n  "title": "Titel",\n  "extra": "Extra"\n}\n')
      const deleatur: Deleatur = Deleatur.create(config, directory.path)

      expect(deleatur.places(deleatur.analyse())).toEqual([
        { kind: 'unused', key: 'old', file: 'locales/en/common.json', line: 3 },
        { kind: 'orphan', key: 'extra', file: 'locales/nl/common.json', line: 3 },
      ])
      expect(
        Deleatur.create({ ...config, source: 'en' }, directory.path).places({
          ...deleatur.analyse(),
          unused: ['home:old'],
          orphans: [],
        }),
      ).toEqual([{ kind: 'unused', key: 'home:old', file: 'locales/en/home.json', line: 2 }])
    })

    it('should report every used key of a file that a language lacks altogether', (): void => {
      directory.write('locales/empty/notes.txt', 'not a language')
      const report: DeleaturTypes.Report = Deleatur.create(
        { ...config, source: 'en' },
        directory.path,
      ).analyse()

      expect(report.unused).toEqual(['common:old', 'home:old'])
      expect(report.untranslated).toEqual([{ file: 'de/common.json', keys: ['title'] }])
      expect(report.orphans).toEqual([])
    })

    it('should read the keys of the source file only', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(config, directory.path).analyse()

      expect(report.keys).toBe(2)
      expect(report.unused).toEqual(['old'])
    })

    it('should clean the file with the same name in every language directory, and no other', (): void => {
      const results: DeleaturTypes.PruneResult[] = Deleatur.create(config, directory.path).prune([
        'old',
      ])

      expect(results).toEqual([
        { file: 'en/common.json', removed: 1 },
        { file: 'nl/common.json', removed: 1 },
      ])
      expect(read('locales/nl/common.json')).toBe('{\n  "title": "Titel"\n}\n')
      expect(read('locales/en/home.json')).toBe(home)
      expect(read('locales/nl/home.json')).toBe(home)
      expect(read('locales/languages.json')).toBe(other)
    })

    it('should read and clean every file of a language directory that is the source', (): void => {
      directory.write('locales/en/home.json', '{\n  "heading": "Heading",\n  "old": "Old"\n}\n')
      directory.write('locales/en/notes.txt', 'not a locale file')
      directory.write('src/b.ts', "t('home:heading')")
      const deleatur: Deleatur = Deleatur.create({ ...config, source: 'en' }, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.keys).toBe(4)
      expect(report.unused).toEqual(['common:old', 'home:old'])
      expect(report.untranslated).toEqual([
        { file: 'de/common.json', keys: ['title'] },
        { file: 'de/home.json', keys: ['heading'] },
        { file: 'nl/home.json', keys: ['heading'] },
      ])
      expect(deleatur.prune(report.unused)).toEqual([
        { file: 'de/home.json', removed: 1 },
        { file: 'en/common.json', removed: 1 },
        { file: 'en/home.json', removed: 1 },
        { file: 'nl/common.json', removed: 1 },
        { file: 'nl/home.json', removed: 1 },
      ])
      expect(read('locales/en/home.json')).toBe('{\n  "heading": "Heading"\n}\n')
      expect(read('locales/languages.json')).toBe(other)
    })

    it('should judge a key per namespace when a parser tells which namespace the code reads', (): void => {
      directory.write('src/c.tsx', "const { t } = useTranslation('home')\nt('old')\nt('title')")
      const deleatur: Deleatur = Deleatur.create(
        {
          ...config,
          source: 'en',
          parsers: [
            LiteralParser.create(),
            CallParser.create({ functions: ['t'], hooks: ['useTranslation'] }),
          ],
        },
        directory.path,
      )
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.unused).toEqual(['common:old'])
      expect(deleatur.prune(report.unused)).toEqual([
        { file: 'de/home.json', removed: 0 },
        { file: 'en/common.json', removed: 1 },
        { file: 'en/home.json', removed: 0 },
        { file: 'nl/common.json', removed: 1 },
        { file: 'nl/home.json', removed: 0 },
      ])
      expect(read('locales/nl/home.json')).toBe(home)
    })

    it('should also read the locale files in directories beneath the language directory', (): void => {
      directory.write('locales/en/pages/cart.json', '{\n  "old": "Old",\n  "total": "Total"\n}\n')
      directory.write('locales/nl/pages/cart.json', '{\n  "old": "Oud",\n  "total": "Totaal"\n}\n')
      const results: DeleaturTypes.PruneResult[] = Deleatur.create(
        { ...config, source: 'en' },
        directory.path,
      ).prune(['common:old', 'home:old', 'pages/cart:old'])

      expect(results.map((result: DeleaturTypes.PruneResult): string => result.file)).toEqual([
        'de/home.json',
        'en/common.json',
        'en/home.json',
        'en/pages/cart.json',
        'nl/common.json',
        'nl/home.json',
        'nl/pages/cart.json',
      ])
      expect(read('locales/nl/pages/cart.json')).toBe('{\n  "total": "Totaal"\n}\n')
    })

    it('should refuse a language directory without locale files as the source', (): void => {
      directory.write('locales/empty/notes.txt', 'not a locale file')
      const deleatur: Deleatur = Deleatur.create({ ...config, source: 'empty' }, directory.path)

      expect((): DeleaturTypes.Report => deleatur.analyse()).toThrow(
        expect.objectContaining({ code: 'LOCALE_UNREADABLE' }),
      )
    })
  })

  describe('with i18n blocks in Vue components', (): void => {
    const config: DeleaturTypes.Config = {
      locales: 'locales',
      source: 'en.json',
      include: ['src'],
      blocks: 'en',
      parsers: [LiteralParser.create(), CallParser.create({ functions: ['$t'] })],
    }
    const template: string =
      "<template>\n  <p>{{ $t('greeting') }} {{ $t('app.name') }}</p>\n</template>\n\n"

    /**
     * A component with one i18n block.
     *
     * @param {Record<string, unknown>} messages The content of the block.
     */
    function component(messages: Record<string, unknown>): string {
      return `${template}<i18n>\n${JSON.stringify(messages, null, 2)}\n</i18n>\n`
    }

    beforeEach((): void => {
      directory.write('locales/en.json', '{\n  "app.name": "App",\n  "app.old": "Old"\n}\n')
      directory.write(
        'src/Hello.vue',
        component({
          en: { greeting: 'Hello', unused: 'Bye', title: 'Not the title of the app' },
          nl: { greeting: 'Hallo', unused: 'Doei' },
        }),
      )
      directory.write('src/Other.vue', "<template>{{ $t('title') }}</template>\n")
    })

    it('should judge the keys of a block by the code of its own component', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(config, directory.path).analyse()

      expect(report.keys).toBe(5)
      expect(report.unused).toEqual(['app.old', 'src/Hello.vue:unused', 'src/Hello.vue:title'])
      expect(report.missing).toEqual([{ key: 'title', origin: 'src/Other.vue:1' }])
    })

    it('should leave the blocks alone unless the configuration names their language', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(
        { ...config, blocks: undefined },
        directory.path,
      ).analyse()

      expect(report.keys).toBe(2)
      expect(report.unused).toEqual(['app.old'])
    })

    it('should remove a key from every language of its block, and leave the component as it was', (): void => {
      const deleatur: Deleatur = Deleatur.create(config, directory.path)

      expect(deleatur.prune(deleatur.analyse().unused)).toEqual([
        { file: 'en.json', removed: 1 },
        { file: 'src/Hello.vue', removed: 2 },
      ])
      expect(read('src/Hello.vue')).toBe(
        component({ en: { greeting: 'Hello' }, nl: { greeting: 'Hallo' } }),
      )
    })

    it('should refuse to rewrite a block whose layout it cannot reproduce', (): void => {
      directory.write(
        'src/Hello.vue',
        `${template}<i18n>\n  { "en": { "greeting": "Hello", "unused": "Bye" } }\n</i18n>\n`,
      )
      const deleatur: Deleatur = Deleatur.create(config, directory.path)

      expect((): unknown => deleatur.prune(deleatur.analyse().unused)).toThrow(
        expect.objectContaining({ code: 'LOCALE_LAYOUT_UNSUPPORTED' }),
      )
      expect(read('locales/en.json')).toContain('app.old')
    })

    it('should skip a block that loads a file or is written in a format it cannot read', (): void => {
      directory.write(
        'src/Hello.vue',
        `${template}<i18n src="./hello.json"></i18n>\n<i18n lang="json5">\n{ en: { unused: 'Bye' } }\n</i18n>\n`,
      )

      expect(Deleatur.create(config, directory.path).analyse().keys).toBe(2)
    })

    it('should compare the languages of a block', (): void => {
      directory.write(
        'src/Hello.vue',
        component({
          en: { greeting: 'Hello', unused: 'Bye' },
          nl: { greeting: 'Hallo', extra: 'Extra' },
          fr: { unused: 'Salut' },
        }),
      )
      const deleatur: Deleatur = Deleatur.create(config, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.untranslated).toEqual([{ file: 'src/Hello.vue', keys: ['greeting'] }])
      expect(report.orphans).toEqual([{ file: 'src/Hello.vue', keys: ['extra'] }])
      expect(deleatur.places(report)).toEqual([
        { kind: 'unused', key: 'app.old', file: 'locales/en.json', line: 3 },
        { kind: 'unused', key: 'src/Hello.vue:unused', file: 'src/Hello.vue', line: 9 },
        { kind: 'orphan', key: 'extra', file: 'src/Hello.vue', line: 13 },
      ])

      deleatur.prune(report.unused, false, report.orphans)

      expect(read('src/Hello.vue')).toBe(
        component({ en: { greeting: 'Hello' }, nl: { greeting: 'Hallo' } }),
      )
    })

    it('should read a block per language', (): void => {
      const blocks: (unused: string) => string = (unused: string): string =>
        `${template}<i18n locale="en">\n{\n  "greeting": "Hello"${unused}\n}\n</i18n>\n<i18n locale="nl">\n{\n  "greeting": "Hallo"${unused}\n}\n</i18n>\n`
      directory.write('src/Hello.vue', blocks(',\n  "unused": "Bye"'))
      const deleatur: Deleatur = Deleatur.create(config, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.unused).toEqual(['app.old', 'src/Hello.vue:unused'])

      deleatur.prune(report.unused)

      expect(read('src/Hello.vue')).toBe(blocks(''))
    })

    it('should read a block in YAML', (): void => {
      const block: (unused: string) => string = (unused: string): string =>
        `${template}<i18n lang="yaml">\nen:\n  greeting: Hello\n${unused}nl:\n  greeting: Hallo\n${unused}</i18n>\n`
      directory.write('src/Hello.vue', block('  unused: Bye\n'))
      const deleatur: Deleatur = Deleatur.create(config, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.keys).toBe(4)
      expect(report.unused).toEqual(['app.old', 'src/Hello.vue:unused'])

      deleatur.prune(report.unused)

      expect(read('src/Hello.vue')).toBe(block(''))
    })

    it('should read a block that says it is JSON', (): void => {
      directory.write(
        'src/Hello.vue',
        `${template}<i18n lang="json">\n{ "en": { "greeting": "Hello" } }\n</i18n>\n`,
      )

      expect(Deleatur.create(config, directory.path).analyse().keys).toBe(3)
    })
  })

  describe('with texts that occur more than once', (): void => {
    it('should tell which used keys of the source locale have the same text', (): void => {
      directory.write(
        'i18n/en.json',
        JSON.stringify({
          form: { save: 'Save', cancel: 'Cancel', title: '' },
          menu: { save: 'Save', close: 'Cancel', old: 'Save', empty: '' },
          page: { save: 'Save', only: 'Once', list: ['Save'] },
        }),
      )
      directory.write(
        'src/a.ts',
        'form.save form.cancel form.title menu.save menu.close menu.empty page.save page.only page.list',
      )
      const deleatur: Deleatur = Deleatur.create(
        { locales: 'i18n', source: 'en.json', include: ['src'] },
        directory.path,
      )

      expect(deleatur.duplicates(deleatur.analyse())).toEqual([
        { text: 'Save', keys: ['form.save', 'menu.save', 'page.save'] },
        { text: 'Cancel', keys: ['form.cancel', 'menu.close'] },
      ])
    })

    it('should name a key with its namespace', (): void => {
      directory.write('locales/en/common.json', '{\n  "save": "Save"\n}\n')
      directory.write('locales/en/home.json', '{\n  "store": "Save"\n}\n')
      directory.write('src/a.ts', 'save store')
      const deleatur: Deleatur = Deleatur.create(
        { locales: 'locales', source: 'en', include: ['src'] },
        directory.path,
      )

      expect(deleatur.duplicates(deleatur.analyse())).toEqual([
        { text: 'Save', keys: ['common:save', 'home:store'] },
      ])
    })
  })

  describe('with texts that link to another key', (): void => {
    it('should count a key that a text links to as used', (): void => {
      directory.write(
        'i18n/en.json',
        JSON.stringify({
          'common.save': 'Save',
          'common.cancel': 'Cancel',
          'common.close': 'Close',
          'common.done': 'Done',
          'common.old': 'Old',
          'form.submit': '@:common.save now',
          'form.reset': "@.lower:{'common.cancel'} all",
          'form.done': '@:common.done!',
        }),
      )
      directory.write('i18n/nl.json', JSON.stringify({ 'form.submit': '@:(common.close)' }))
      directory.write('src/a.ts', "t('form.submit')\nt('form.reset')\nt('form.done')")
      const report: DeleaturTypes.Report = Deleatur.create(
        { locales: 'i18n', source: 'en.json', include: ['src'] },
        directory.path,
      ).analyse()

      expect(report.unused).toEqual(['common.old'])
    })

    it('should count a key that a text nests as used, in its namespace', (): void => {
      directory.write('locales/en/common.json', JSON.stringify({ ok: 'OK', old: 'Old' }))
      directory.write(
        'locales/en/home.json',
        JSON.stringify({
          confirm: 'Press $t(common:ok)',
          ok: 'Fine',
          again: '$t(ok, {"count": 2})',
        }),
      )
      directory.write('src/a.ts', "t('home:confirm')\nt('home:again')")
      const report: DeleaturTypes.Report = Deleatur.create(
        { locales: 'locales', source: 'en', include: ['src'] },
        directory.path,
      ).analyse()

      expect(report.unused).toEqual(['common:old'])
    })

    it('should not report a link to a key that does not exist', (): void => {
      directory.write('i18n/en.json', JSON.stringify({ title: '@:gone and $t(home:lost)' }))
      directory.write('src/a.ts', "t('title')")
      const report: DeleaturTypes.Report = Deleatur.create(
        {
          locales: 'i18n',
          source: 'en.json',
          include: ['src'],
          parsers: [CallParser.create({ functions: ['t'] })],
        },
        directory.path,
      ).analyse()

      expect(report.unused).toEqual([])
      expect(report.missing).toEqual([])
    })
  })

  describe('with keys that have context variants', (): void => {
    it('should count the variants as used and not report the key as missing', (): void => {
      directory.write(
        'locales/en/common.json',
        JSON.stringify({ friend_male: 'A boyfriend', friend_female: 'A girlfriend', old: 'Old' }),
      )
      directory.write(
        'src/a.tsx',
        "const { t } = useTranslation('common')\nt('friend', { context: 'male' })",
      )
      const report: DeleaturTypes.Report = Deleatur.create(
        {
          locales: 'locales',
          source: 'en',
          include: ['src'],
          parsers: [CallParser.create({ functions: ['t'], hooks: ['useTranslation'] })],
        },
        directory.path,
      ).analyse()

      expect(report.unused).toEqual(['common:old'])
      expect(report.missing).toEqual([])
    })
  })

  describe('with several locale directories', (): void => {
    const config: DeleaturTypes.Config = {
      locales: ['cart/i18n', 'shop/i18n'],
      source: 'en.json',
      include: ['cart', 'shop'],
    }

    beforeEach((): void => {
      directory.write('cart/i18n/en.json', '{\n  "CART.TOTAL": "Total",\n  "CART.OLD": "Old"\n}\n')
      directory.write('cart/i18n/nl.json', '{\n  "CART.TOTAL": "Totaal",\n  "CART.OLD": "Oud"\n}\n')
      directory.write('shop/i18n/en.json', '{\n  "SHOP.TITLE": "Shop",\n  "SHOP.OLD": "Old"\n}\n')
      directory.write(
        'shop/i18n/nl.json',
        '{\n  "SHOP.TITLE": "Winkel",\n  "SHOP.NEW": "Nieuw"\n}\n',
      )
      directory.write('cart/Cart.ts', "t('CART.TOTAL')")
      directory.write('shop/Shop.ts', "t('SHOP.TITLE')")
    })

    it('should judge the keys of every locale directory, and name a file from the project root', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(config, directory.path).analyse()

      expect(report.keys).toBe(4)
      expect(report.unused).toEqual(['CART.OLD', 'SHOP.OLD'])
      expect(report.orphans).toEqual([{ file: 'shop/i18n/nl.json', keys: ['SHOP.NEW'] }])
    })

    it('should clean the locale files of every locale directory', (): void => {
      const deleatur: Deleatur = Deleatur.create(config, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(deleatur.prune(report.unused, false, report.orphans)).toEqual([
        { file: 'cart/i18n/en.json', removed: 1 },
        { file: 'cart/i18n/nl.json', removed: 1 },
        { file: 'shop/i18n/en.json', removed: 1 },
        { file: 'shop/i18n/nl.json', removed: 1 },
      ])
      expect(read('shop/i18n/nl.json')).toBe('{\n  "SHOP.TITLE": "Winkel"\n}\n')
    })
  })

  describe('with YAML locale files', (): void => {
    const config: DeleaturTypes.Config = {
      locales: 'locales',
      source: 'en.yml',
      include: ['src'],
      parsers: [
        LiteralParser.create(),
        PluralParser.create(),
        CallParser.create({ functions: ['t'] }),
      ],
    }
    const notes: string = '{\n  "old": "Another format, so not a translation of en.yml"\n}\n'

    beforeEach((): void => {
      directory.write(
        'locales/en.yml',
        'en:\n  title: Title\n  old: Old\n  item_one: One item\n  item_other: Items\n',
      )
      directory.write('locales/ja.yml', 'ja:\n  title: T\n  old: O\n  item_many: I\n')
      directory.write('locales/nl.yml', 'nl:\n  old: Oud\n')
      directory.write('locales/notes.json', notes)
      directory.write('src/a.ts', "t('title')\nt('item', { count })\nt('fresh')")
    })

    it('should keep plural forms, and report missing keys and incomplete translations', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(config, directory.path).analyse()

      expect(report.unused).toEqual(['old'])
      expect(report.missing).toEqual([{ key: 'fresh', origin: 'src/a.ts:3' }])
      expect(report.untranslated).toEqual([
        { file: 'nl.yml', keys: ['title', 'item_one', 'item_other'] },
      ])
      expect(report.orphans).toEqual([])
    })

    it('should clean the files of the format of the source, and no other', (): void => {
      const results: DeleaturTypes.PruneResult[] = Deleatur.create(config, directory.path).prune([
        'old',
      ])

      expect(results).toEqual([
        { file: 'en.yml', removed: 1 },
        { file: 'ja.yml', removed: 1 },
        { file: 'nl.yml', removed: 1 },
      ])
      expect(read('locales/ja.yml')).toBe('ja:\n  title: T\n  item_many: I\n')
      expect(read('locales/nl.yml')).toBe('nl:\n')
      expect(read('locales/notes.json')).toBe(notes)
    })
  })

  describe('with sentences as keys', (): void => {
    const config: DeleaturTypes.Config = { locales: 'locales', source: 'en.json', include: ['src'] }

    beforeEach((): void => {
      directory.write(
        'locales/en.json',
        '{\n  "menu.home": "Home",\n  "Mark all as read": "Mark all as read",\n  "Delete forever": "Delete forever"\n}\n',
      )
      directory.write(
        'locales/nl.json',
        '{\n  "menu.home": "Start",\n  "Delete forever": "Voorgoed verwijderen",\n  "No longer here": "Weg"\n}\n',
      )
      directory.write('src/a.tsx', "t('menu.home')\n<Trans>Mark all as read</Trans>")
    })

    it('should leave sentences alone unless the configuration asks to judge them', (): void => {
      const report: DeleaturTypes.Report = Deleatur.create(config, directory.path).analyse()

      expect(report.keys).toBe(1)
      expect(report.unused).toEqual([])
      expect(report.orphans).toEqual([])
    })

    it('should judge sentences by whether the code writes them out', (): void => {
      const deleatur: Deleatur = Deleatur.create({ ...config, sentences: true }, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.keys).toBe(3)
      expect(report.unused).toEqual(['Delete forever'])
      expect(report.untranslated).toEqual([{ file: 'nl.json', keys: ['Mark all as read'] }])
      expect(report.orphans).toEqual([{ file: 'nl.json', keys: ['No longer here'] }])
      expect(deleatur.prune(report.unused, false, report.orphans)).toEqual([
        { file: 'en.json', removed: 1 },
        { file: 'nl.json', removed: 2 },
      ])
      expect(read('locales/nl.json')).toBe('{\n  "menu.home": "Start"\n}\n')
    })
  })

  describe('with modules as locale files', (): void => {
    const config: DeleaturTypes.Config = { locales: 'src/i18n', source: 'en.ts', include: ['src'] }
    const loader: string =
      "import en from './en'\nimport nl from './nl'\n\nexport default { en, nl }\n"
    const helper: string = "export const fallback = 'en'\n"

    beforeEach((): void => {
      directory.write('src/i18n/en.ts', "export default {\n  title: 'Title',\n  old: 'Old',\n}\n")
      directory.write('src/i18n/nl.ts', "export default {\n  title: 'Titel',\n  old: 'Oud',\n}\n")
      directory.write('src/i18n/index.ts', loader)
      directory.write('src/i18n/settings.ts', helper)
      directory.write('src/a.ts', "t('title')")
    })

    it('should leave the modules next to the locale files alone that hold no translations', (): void => {
      const deleatur: Deleatur = Deleatur.create(config, directory.path)
      const report: DeleaturTypes.Report = deleatur.analyse()

      expect(report.unused).toEqual(['old'])
      expect(report.untranslated).toEqual([])
      expect(deleatur.prune(report.unused)).toEqual([
        { file: 'en.ts', removed: 1 },
        { file: 'nl.ts', removed: 1 },
      ])
      expect(read('src/i18n/nl.ts')).toBe("export default {\n  title: 'Titel',\n}\n")
      expect(read('src/i18n/index.ts')).toBe(loader)
      expect(read('src/i18n/settings.ts')).toBe(helper)
    })
  })

  describe('with property chains', (): void => {
    beforeEach((): void => {
      directory.copyFrom(fixturePath('nested-project'))
    })

    it('should report the unused keys of a project with property chains', (): void => {
      const report: DeleaturTypes.Report = nested().analyse()

      expect(report.unused).toEqual(['common.unused', 'legacy.only'])
      expect(report.patterns).toEqual([{ pattern: 'menu.*', protects: 2, origin: 'src/App.vue:3' }])
    })

    it('should remove emptied parents from every nested locale file', (): void => {
      nested().prune(['common.unused', 'legacy.only'])

      expect(JSON.parse(read('src/i18n/nl.json'))).not.toHaveProperty('legacy')
      expect(JSON.parse(read('src/i18n/nl.json')).common).toEqual({
        save: 'Opslaan',
        cancel: 'Annuleren',
      })
    })
  })

  describe('calls whose key cannot be read', (): void => {
    beforeEach((): void => {
      directory.write('i18n/en.json', '{ "A": "a" }')
      directory.write('src/a.ts', "t('A')\nt(key)\n")
      directory.write('src/b.ts', 'format(key)\n$t(other)\n')
    })

    it('should name the blind calls that the parsers of the configuration find', (): void => {
      const deleatur: Deleatur = Deleatur.create(
        {
          locales: 'i18n',
          source: 'en.json',
          include: ['src'],
          parsers: [LiteralParser.create(), CallParser.create({ functions: ['t', '$t'] })],
        },
        directory.path,
      )

      expect(deleatur.blind()).toEqual([
        { call: 't(key)', origin: 'src/a.ts:2' },
        { call: '$t(other)', origin: 'src/b.ts:2' },
      ])
    })

    it('should name none when no parser knows the translate functions', (): void => {
      const deleatur: Deleatur = Deleatur.create(
        { locales: 'i18n', source: 'en.json', include: ['src'] },
        directory.path,
      )

      expect(deleatur.blind()).toEqual([])
    })
  })
})
