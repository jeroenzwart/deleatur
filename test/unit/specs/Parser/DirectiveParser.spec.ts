import type { Deleatur } from '@@types/Deleatur'
import DirectiveParser from '@/Parser/DirectiveParser'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/DirectiveParser', (): void => {
  /**
   * Parse a piece of source code.
   *
   * @param {string} content The source code.
   */
  function parse(content: string): Deleatur.Usage[] {
    return DirectiveParser.create().parse({ path: 'a.ts', content })
  }

  it('should be named directive', (): void => {
    expect(DirectiveParser.create().name).toBe('directive')
  })

  it('should read patterns from a line comment', (): void => {
    expect(parse('// i18n-keep: RULES.#*, LIMITS.#*')).toEqual([
      { pattern: 'RULES.#*', line: 1 },
      { pattern: 'LIMITS.#*', line: 1 },
    ])
  })

  it('should read an entry without * as a key', (): void => {
    expect(parse('/* i18n-keep: HOURS.TITLE */')).toEqual([{ key: 'HOURS.TITLE', line: 1 }])
  })

  it('should stop at the end of an HTML comment', (): void => {
    expect(parse('<!-- i18n-keep: MENU.* -->')).toEqual([{ pattern: 'MENU.*', line: 1 }])
  })

  it('should accept entries separated by spaces', (): void => {
    expect(parse('// i18n-keep: A.* B.*')).toEqual([
      { pattern: 'A.*', line: 1 },
      { pattern: 'B.*', line: 1 },
    ])
  })

  it('should read every directive in a file', (): void => {
    expect(parse('// i18n-keep: A.*\nconst x = 1\n// i18n-keep: B.KEY')).toEqual([
      { pattern: 'A.*', line: 1 },
      { key: 'B.KEY', line: 3 },
    ])
  })

  it('should return nothing without a directive', (): void => {
    expect(parse("const keep = 'i18n'")).toEqual([])
  })
})
