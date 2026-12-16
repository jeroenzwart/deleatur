import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import PluralParser from '@/Parser/PluralParser'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/PluralParser', (): void => {
  const catalogue: KeyCatalogue = KeyCatalogue.create({
    'item_one': '1',
    'item_other': '2',
    'cart.place_ordinal_few': '3',
    'title': '4',
  })

  /**
   * Parse a piece of source code.
   *
   * @param {string} content The source code.
   */
  function parse(content: string): Deleatur.Usage[] {
    return PluralParser.create().parse({ path: 'a.ts', content }, catalogue)
  }

  it('should be named plural', (): void => {
    expect(PluralParser.create().name).toBe('plural')
  })

  it('should return every plural form of a key that the code names without its suffix', (): void => {
    expect(parse("t('item', { count })")).toEqual([{ key: 'item_one' }, { key: 'item_other' }])
    expect(parse("t('cart.place', { ordinal: true })")).toEqual([{ key: 'cart.place_ordinal_few' }])
  })

  it('should return nothing for a key without plural forms, or a longer key', (): void => {
    expect(parse("t('title')")).toEqual([])
    expect(parse("t('item_count')")).toEqual([])
  })

  it('should tell the key without its suffix and whether it has forms', (): void => {
    expect(PluralParser.base('item_one')).toBe('item')
    expect(PluralParser.base('title')).toBeUndefined()
    expect(PluralParser.hasForms('item', catalogue)).toBe(true)
    expect(PluralParser.hasForms('title', catalogue)).toBe(false)
  })
})
