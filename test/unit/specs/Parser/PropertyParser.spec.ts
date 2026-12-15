import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import PropertyParser from '@/Parser/PropertyParser'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/PropertyParser', (): void => {
  const catalogue: KeyCatalogue = KeyCatalogue.create({
    common: { save: 'Save', cancel: 'Cancel' },
    menu: { home: 'Home', sub: { a: 'A' } },
  })
  const parser: PropertyParser = PropertyParser.create({ accessors: ['t', 't.value'] })

  /**
   * Parse a piece of source code against the shared catalogue.
   *
   * @param {string} content The source code.
   */
  function parse(content: string): Deleatur.Usage[] {
    return parser.parse({ path: 'a.vue', content }, catalogue)
  }

  it('should be named property', (): void => {
    expect(parser.name).toBe('property')
  })

  it('should mark the key a chain ends on', (): void => {
    expect(parse('t.common.save')).toEqual([{ key: 'common.save' }])
  })

  it('should let the longest accessor win', (): void => {
    expect(parse('t.value.common.save')).toEqual([{ key: 'common.save' }])
  })

  it('should follow optional chaining', (): void => {
    expect(parse('t?.common?.cancel')).toEqual([{ key: 'common.cancel' }])
  })

  it('should follow a chain across lines', (): void => {
    expect(parse('t.value\n  .common\n  .save')).toEqual([{ key: 'common.save' }])
  })

  it('should stop at the key when the chain goes on', (): void => {
    expect(parse('t.common.save.toUpperCase()')).toEqual([{ key: 'common.save' }])
  })

  it('should protect a subtree on bracket access', (): void => {
    expect(parse('t.value.menu[name]')).toEqual([{ pattern: 'menu.*', line: 1 }])
  })

  it('should protect a subtree that is handed on', (): void => {
    expect(parse('Object.keys(t.value.menu.sub)')).toEqual([{ pattern: 'menu.sub.*', line: 1 }])
  })

  it('should report the line of a pattern', (): void => {
    expect(parse('\nconst menu = t.value.menu')).toEqual([{ pattern: 'menu.*', line: 2 }])
  })

  it('should follow a chain behind a spread', (): void => {
    expect(parse('const labels = { ...t.menu }')).toEqual([{ pattern: 'menu.*', line: 1 }])
    expect(parse('call(...t.common.save)')).toEqual([{ key: 'common.save' }])
  })

  it('should follow a chain through a non-null assertion', (): void => {
    expect(parse('t.value!.common.save')).toEqual([{ key: 'common.save' }])
    expect(parse('t!.menu!.home')).toEqual([{ key: 'menu.home' }])
  })

  it('should recognise an accessor written with optional chaining or a non-null assertion', (): void => {
    expect(parse('t?.value.common.save')).toEqual([{ key: 'common.save' }])
    expect(parse('t!.value?.common.cancel')).toEqual([{ key: 'common.cancel' }])
  })

  it('should follow a step written as a quoted bracket', (): void => {
    expect(parse("t['common'].save")).toEqual([{ key: 'common.save' }])
    expect(parse('t.value.menu?.["home"]')).toEqual([{ key: 'menu.home' }])
    expect(parse("t['unknown']")).toEqual([])
  })

  it('should protect every key on bracket access at the root', (): void => {
    expect(parse('t.value[group].title')).toEqual([{ pattern: '*', line: 1 }])
  })

  it('should ignore a number as index on the accessor, which cannot name a key', (): void => {
    expect(parse('const firsts = rows.map(t => t[0])')).toEqual([])
    expect(parse('t.value[ 12 ]')).toEqual([])
  })

  it('should not slow down on a long run of whitespace behind an accessor', (): void => {
    const started: number = performance.now()

    expect(parse(`t${' '.repeat(50_000)}x t.value${'\n'.repeat(50_000)}x`)).toEqual([])
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('should ignore a chain outside the catalogue', (): void => {
    expect(parse('t.unknown.thing')).toEqual([])
  })

  it('should ignore an accessor inside a longer chain or name', (): void => {
    expect(parse('item.t.common.save + st.common.save + t2.common.save')).toEqual([])
  })

  it('should ignore the t of a contraction in a comment', (): void => {
    expect(parse("// it isn't\nconst x = 1")).toEqual([])
  })

  it('should accept an accessor with characters that are special in a regular expression', (): void => {
    const usages: Deleatur.Usage[] = PropertyParser.create({ accessors: ['$t'] }).parse(
      { path: 'a.vue', content: '$t.common.save' },
      catalogue,
    )

    expect(usages).toEqual([{ key: 'common.save' }])
  })

  it('should refuse an empty list of accessors', (): void => {
    expect((): PropertyParser => PropertyParser.create({ accessors: [] })).toThrow(
      expect.objectContaining({ code: 'CONFIG_INVALID' }),
    )
  })
})
