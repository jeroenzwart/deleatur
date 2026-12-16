import type { Locale } from '@@types/Locale'
import SpanDocument from '@/Locale/SpanDocument'
import { describe, expect, it } from 'bun:test'

describe('@/Locale/SpanDocument', (): void => {
  const text: string = 'a=1 b=2\nc=3\n'

  /**
   * A scanner for `key=value` words: every word is a key.
   *
   * @param {(key: string) => string} rename What the scanner calls a key.
   */
  function scanner(rename: (key: string) => string): Locale.Scanner {
    return {
      hint: 'Write key=value.',
      scan: (content: string): Locale.Node[] =>
        [...content.matchAll(/(\w+)=\w+/g)].map((match: RegExpExecArray): Locale.Node => ({
          key: rename(match[1] as string),
          start: match.index,
          end: match.index + match[0].length,
        })),
    }
  }

  it('should cut a removed key with the space behind it, or with its line', (): void => {
    const document: SpanDocument = SpanDocument.create(
      text,
      'en.txt',
      scanner((key: string): string => key),
    )

    expect(document.remove(['a', 'c', 'missing'])).toBe(2)
    expect(document.remove(['a'])).toBe(0)
    expect(document.serialise()).toBe('b=2\n')
    expect(document.obstacle()).toBeUndefined()
  })

  it('should name the obstacle when the text that is left does not hold the keys that are left', (): void => {
    let scans: number = 0
    const document: SpanDocument = SpanDocument.create(
      text,
      'en.txt',
      scanner((key: string): string => (scans++ < 3 ? key : `${key}!`)),
    )
    document.remove(['a'])

    expect(document.obstacle()).toBe('Write key=value.')
  })
})
