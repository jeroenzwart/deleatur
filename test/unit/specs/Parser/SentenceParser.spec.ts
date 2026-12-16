import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import SentenceParser from '@/Parser/SentenceParser'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/SentenceParser', (): void => {
  const catalogue: Deleatur.Catalogue = KeyCatalogue.create({
    'MENU.HOME': '1',
    'Mark all as read': '2',
    "Don't ask again": '3',
    'Hello {name}, welcome': '4',
    'Read the <0>documentation</0> first': '5',
    'Never used': '6',
  }).withSentences()

  /**
   * The keys the parser finds in a piece of source code.
   *
   * @param {string} content The source code.
   */
  function parse(content: string): Deleatur.Usage[] {
    return SentenceParser.create().parse({ path: 'a.tsx', content }, catalogue)
  }

  it('should be named sentence', (): void => {
    expect(SentenceParser.create().name).toBe('sentence')
  })

  it('should find a sentence that the code writes out, with its line', (): void => {
    expect(parse("const a = 1\nt('Mark all as read')")).toEqual([
      { key: 'Mark all as read', line: 2 },
    ])
  })

  it('should find a sentence that is wrapped over lines', (): void => {
    expect(parse('<Trans>\n  Mark all\n  as read\n</Trans>')).toEqual([
      { key: 'Mark all as read', line: 2 },
    ])
  })

  it('should find a sentence with a quote, escaped or not', (): void => {
    expect(parse("t('Don\\'t ask again')")).toEqual([{ key: "Don't ask again", line: 1 }])
    expect(parse('t("Don\'t ask again")')).toEqual([{ key: "Don't ask again", line: 1 }])
  })

  it('should take any placeholder and any tag for the ones in the key', (): void => {
    expect(parse('t`Hello ${user.name}, welcome`')).toEqual([
      { key: 'Hello {name}, welcome', line: 1 },
    ])
    expect(parse('<Trans>Read the <a href="/docs">documentation</a> first</Trans>')).toEqual([
      { key: 'Read the <0>documentation</0> first', line: 1 },
    ])
  })

  it('should find nothing for a sentence the code does not write, or a key that is no sentence', (): void => {
    expect(parse("t('MENU.HOME')\nt('Mark all as unread')\nt('Never ' + 'used')")).toEqual([])
  })
})
