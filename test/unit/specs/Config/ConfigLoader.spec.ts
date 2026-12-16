import type { Deleatur } from '@@types/Deleatur'
import ConfigLoader from '@/Config/ConfigLoader'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { join } from 'node:path'

describe('@/Config/ConfigLoader', (): void => {
  let directory: TemporaryDirectory

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should load the default export of deleatur.config.mjs', async (): Promise<void> => {
    directory.write(
      'deleatur.config.mjs',
      "export default { locales: 'i18n', source: 'en.json', include: ['src'] }",
    )
    const loaded: Deleatur.LoadedConfig = await ConfigLoader.load(directory.path)

    expect(loaded.root).toBe(directory.path)
    expect(loaded.config).toEqual({ locales: 'i18n', source: 'en.json', include: ['src'] })
  })

  it('should load module.exports of deleatur.config.cjs', async (): Promise<void> => {
    directory.write(
      'deleatur.config.cjs',
      "module.exports = { locales: 'i18n', source: 'en.json', include: ['src'] }",
    )

    expect((await ConfigLoader.load(directory.path)).config.source).toBe('en.json')
  })

  it('should load an explicit path and take its directory as root', async (): Promise<void> => {
    directory.write(
      'tools/custom.mjs',
      "export default { locales: 'i18n', source: 'en.json', include: ['src'] }",
    )
    const loaded: Deleatur.LoadedConfig = await ConfigLoader.load(
      directory.path,
      'tools/custom.mjs',
    )

    expect(loaded.root).toBe(join(directory.path, 'tools'))
  })

  it('should keep a custom parser that is a plain object', async (): Promise<void> => {
    directory.write(
      'deleatur.config.mjs',
      "export default { locales: 'i18n', source: 'en.json', include: ['src'], parsers: [{ name: 'own', parse: () => [] }] }",
    )

    expect((await ConfigLoader.load(directory.path)).config.parsers?.[0]?.name).toBe('own')
  })

  it('should refuse when no config file exists', async (): Promise<void> => {
    await expect(ConfigLoader.load(directory.path)).rejects.toMatchObject({
      code: 'CONFIG_NOT_FOUND',
    })
    await expect(ConfigLoader.load(directory.path, 'none.mjs')).rejects.toMatchObject({
      code: 'CONFIG_NOT_FOUND',
    })
  })

  it('should refuse a config file that cannot be loaded', async (): Promise<void> => {
    directory.write('broken.mjs', 'export default {')

    await expect(ConfigLoader.load(directory.path, 'broken.mjs')).rejects.toMatchObject({
      code: 'CONFIG_INVALID',
    })
  })

  it('should name the field that is invalid', async (): Promise<void> => {
    const cases: [string, string][] = [
      ['locales', "{ source: 'en.json', include: ['src'] }"],
      ['locales', "{ locales: [], source: 'en.json', include: ['src'] }"],
      ['locales', "{ locales: ['i18n', ''], source: 'en.json', include: ['src'] }"],
      ['source', "{ locales: 'i18n', source: '', include: ['src'] }"],
      ['include', "{ locales: 'i18n', source: 'en.json', include: [] }"],
      ['exclude', "{ locales: 'i18n', source: 'en.json', include: ['src'], exclude: 'x' }"],
      ['ignore', "{ locales: 'i18n', source: 'en.json', include: ['src'], ignore: [''] }"],
      ['sentences', "{ locales: 'i18n', source: 'en.json', include: ['src'], sentences: 'yes' }"],
      ['blocks', "{ locales: 'i18n', source: 'en.json', include: ['src'], blocks: '' }"],
      ['extensions', "{ locales: 'i18n', source: 'en.json', include: ['src'], extensions: [''] }"],
      [
        'parsers',
        "{ locales: 'i18n', source: 'en.json', include: ['src'], parsers: [{ name: 'x' }] }",
      ],
    ]

    for (const [index, [field, config]] of cases.entries()) {
      directory.write(`${index}.mjs`, `export default ${config}`)

      await expect(ConfigLoader.load(directory.path, `${index}.mjs`)).rejects.toMatchObject({
        code: 'CONFIG_INVALID',
        message: expect.stringContaining(field),
      })
    }
  })
  it('should refuse an empty exclude entry, which would exclude every file', async (): Promise<void> => {
    directory.write(
      'empty.mjs',
      "export default { locales: 'i18n', source: 'en.json', include: ['src'], exclude: [''] }",
    )

    await expect(ConfigLoader.load(directory.path, 'empty.mjs')).rejects.toMatchObject({
      code: 'CONFIG_INVALID',
      message: expect.stringContaining('exclude'),
    })
  })
})
