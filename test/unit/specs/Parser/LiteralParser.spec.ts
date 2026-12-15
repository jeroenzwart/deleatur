import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import LiteralParser from '@/Parser/LiteralParser'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/LiteralParser', (): void => {
  const catalogue: KeyCatalogue = KeyCatalogue.create({
    'HOURS.TITLE': '1',
    'PAGE.HOURS.TITLE': '2',
    'MENU.ITEM.HOME': '3',
    'STATE.#OPEN': '4',
    'A_B': '5',
  })

  /**
   * Parse a piece of source code against the shared catalogue.
   *
   * @param {string} content The source code.
   */
  function parse(content: string): Deleatur.Usage[] {
    return LiteralParser.create().parse({ path: 'a.ts', content }, catalogue)
  }

  /**
   * The pattern usages among the usages.
   *
   * @param {Deleatur.Usage[]} usages All usages.
   */
  function patterns(usages: Deleatur.Usage[]): Deleatur.Usage[] {
    return usages.filter((usage: Deleatur.Usage): boolean => 'pattern' in usage)
  }

  it('should be named literal', (): void => {
    expect(LiteralParser.create().name).toBe('literal')
  })

  it('should mark a key that is written out', (): void => {
    expect(parse("translate('HOURS.TITLE')")).toContainEqual({ key: 'HOURS.TITLE' })
  })

  it('should not mark a key that only occurs inside a longer key', (): void => {
    const usages: Deleatur.Usage[] = parse("translate('PAGE.HOURS.TITLE')")

    expect(usages).toContainEqual({ key: 'PAGE.HOURS.TITLE' })
    expect(usages).not.toContainEqual({ key: 'HOURS.TITLE' })
  })

  it('should strip surrounding separators before comparing', (): void => {
    expect(parse('// see HOURS.TITLE.')).toContainEqual({ key: 'HOURS.TITLE' })
  })

  it('should turn a prefix before a concatenation into a pattern', (): void => {
    expect(parse("translate('MENU.ITEM.' + item.key)")).toContainEqual({
      pattern: 'MENU.ITEM.*',
      line: 1,
    })
  })

  it('should turn a prefix before an interpolation into a pattern', (): void => {
    expect(parse('translate(`HOURS.STATE.${state}`)')).toContainEqual({
      pattern: 'HOURS.STATE.*',
      line: 1,
    })
  })

  it('should turn text between two interpolations into a pattern', (): void => {
    expect(parse('translate(`${prefix}.ERROR.#${code}`)')).toContainEqual({
      pattern: '*.ERROR.#*',
      line: 1,
    })
  })

  it('should turn a suffix into a pattern', (): void => {
    const usages: Deleatur.Usage[] = parse("translate('DAYS.' + day + '.LONG')")

    expect(usages).toContainEqual({ pattern: 'DAYS.*', line: 1 })
    expect(usages).toContainEqual({ pattern: '*.LONG', line: 1 })
  })

  it('should treat a join marker as a separator', (): void => {
    expect(parse("translate('STATE.#' + value)")).toContainEqual({ pattern: 'STATE.#*', line: 1 })
  })

  it('should not turn a closed literal into a pattern', (): void => {
    expect(patterns(parse("translate('MENU')"))).toEqual([])
  })

  it('should ignore runs without two consecutive letters', (): void => {
    expect(patterns(parse("key.split('.') + '_' + 'A.'"))).toEqual([])
  })

  it('should ignore a run that is not bounded by a quote', (): void => {
    expect(patterns(parse("'Total HOURS.'"))).toEqual([])
  })

  it('should report the line of a pattern', (): void => {
    expect(parse("\n\ntranslate('MENU.ITEM.' + key)")).toContainEqual({
      pattern: 'MENU.ITEM.*',
      line: 3,
    })
  })

  it('should work with lowercase keys from a nested tree', (): void => {
    const nested: KeyCatalogue = KeyCatalogue.create({ export: { columns: { place: 'Place' } } })
    const usages: Deleatur.Usage[] = LiteralParser.create().parse(
      { path: 'a.ts', content: 'translate(`export.columns.${column}`)' },
      nested,
    )

    expect(usages).toContainEqual({ pattern: 'export.columns.*', line: 1 })
  })

  it('should find keys with characters that are special in a regular expression', (): void => {
    const special: KeyCatalogue = KeyCatalogue.create({ 'PRICE(EUR).LABEL': '1', 'LIST[0]': '2' })
    const usages: Deleatur.Usage[] = LiteralParser.create().parse(
      { path: 'a.ts', content: "t('PRICE(EUR).LABEL') + t('LIST[0]')" },
      special,
    )

    expect(usages).toContainEqual({ key: 'PRICE(EUR).LABEL' })
    expect(usages).toContainEqual({ key: 'LIST[0]' })
  })
  it('should still see an interpolation when keys contain its characters', (): void => {
    const odd: KeyCatalogue = KeyCatalogue.create({ 'PRICE.${x}': '1', 'HOURS.STATE.OPEN': '2' })
    const usages: Deleatur.Usage[] = LiteralParser.create().parse(
      { path: 'a.ts', content: 'translate(`HOURS.STATE.${state}`)' },
      odd,
    )

    expect(usages).toContainEqual({ pattern: 'HOURS.STATE.*', line: 1 })
  })

  it('should find a key with a backslash that the code writes escaped', (): void => {
    const odd: KeyCatalogue = KeyCatalogue.create({ 'B\\C': '1' })
    const usages: Deleatur.Usage[] = LiteralParser.create().parse(
      { path: 'a.ts', content: "translate('B\\\\C')" },
      odd,
    )

    expect(usages).toContainEqual({ key: 'B\\C' })
  })
})
