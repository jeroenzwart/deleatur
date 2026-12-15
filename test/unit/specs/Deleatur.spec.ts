import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import Deleatur from '@/Deleatur'
import LiteralParser from '@/Parser/LiteralParser'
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
})
