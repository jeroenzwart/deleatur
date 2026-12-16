import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import CallParser from '@/Parser/CallParser'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/CallParser', (): void => {
  const catalogue: KeyCatalogue = KeyCatalogue.create({
    nav: { home: 'Home', old: 'Old' },
    item_one: '1',
    item_other: '2',
  })

  /**
   * Parse a piece of source code.
   *
   * @param {string} content The source code.
   */
  function parse(content: string): Deleatur.Usage[] {
    return CallParser.create({ functions: ['t', '$t'] }).parse({ path: 'a.ts', content }, catalogue)
  }

  it('should be named call', (): void => {
    expect(CallParser.create({ functions: ['t'] }).name).toBe('call')
  })

  it('should return the key a translate function is called with, in any quote', (): void => {
    expect(parse('t(\'nav.home\')\n$t("nav.old", { a: 1 })\ni18n.t(`nav.home`)')).toEqual([
      { key: 'nav.home', line: 1 },
      { key: 'nav.old', line: 2 },
      { key: 'nav.home', line: 3 },
    ])
  })

  it('should return a key that does not exist, so that it is reported as missing', (): void => {
    expect(parse("t('nav.fresh')")).toEqual([{ key: 'nav.fresh', line: 1 }])
  })

  it('should read the key behind a namespace', (): void => {
    expect(parse("t('common:nav.home')")).toEqual([{ key: 'nav.home', line: 1 }])
  })

  it('should return nothing for a parent, a key with only plural forms, a sentence or a template', (): void => {
    const content: string = [
      "t('nav')",
      "t('item', { count })",
      "t('Hello world')",
      't(`nav.${name}`)',
      "t(key + '.suffix')",
    ].join('\n')

    expect(parse(content)).toEqual([])
  })

  it('should leave a function alone whose name only ends in a translate function', (): void => {
    expect(parse("format('nav.fresh')\nsplit$t('nav.fresh')")).toEqual([])
  })

  it('should refuse to be created without function names', (): void => {
    expect((): CallParser => CallParser.create({ functions: [] })).toThrow(
      expect.objectContaining({ code: 'CONFIG_INVALID' }),
    )
  })
})
