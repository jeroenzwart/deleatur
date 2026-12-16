import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import ParserRunner from '@/Parser/ParserRunner'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/ParserRunner', (): void => {
  const catalogue: KeyCatalogue = KeyCatalogue.create({ title: '1', heading: '2' })
  const files: Deleatur.SourceFile[] = [
    { path: 'a.ts', content: '' },
    { path: 'b.ts', content: '' },
  ]

  /**
   * A parser that returns the same usages for every file.
   *
   * @param {string} name Name of the parser.
   * @param {Deleatur.Usage[]} usages What it returns.
   */
  function parser(name: string, usages: Deleatur.Usage[]): Deleatur.Parser {
    return { name, parse: (): Deleatur.Usage[] => usages }
  }

  it('should label every usage with its parser and its origin', (): void => {
    const findings: Deleatur.Finding[] = ParserRunner.run(
      [parser('own', [{ key: 'title', line: 3 }, { pattern: 'head*' }])],
      [files[0] as Deleatur.SourceFile],
      catalogue,
    )

    expect(findings).toEqual([
      { key: 'title', line: 3, parser: 'own', origin: 'a.ts:3' },
      { pattern: 'head*', parser: 'own', origin: 'a.ts' },
    ])
  })

  it('should let a usage with a namespace replace the usages of that key in the same file', (): void => {
    const literal: Deleatur.Parser = parser('literal', [{ key: 'title' }, { key: 'heading' }])
    const call: Deleatur.Parser = {
      name: 'call',
      parse: (file: Deleatur.SourceFile): Deleatur.Usage[] =>
        file.path === 'a.ts' ? [{ key: 'title', namespace: 'home', line: 2 }] : [],
    }
    const findings: Deleatur.Finding[] = ParserRunner.run([literal, call], files, catalogue)

    expect(
      findings.map((finding: Deleatur.Finding): string =>
        'key' in finding ? `${finding.origin} ${finding.namespace ?? '-'} ${finding.key}` : '',
      ),
    ).toEqual(['a.ts - heading', 'a.ts:2 home title', 'b.ts - title', 'b.ts - heading'])
  })

  it('should refuse a usage whose namespace is not a name', (): void => {
    const broken: Deleatur.Parser = {
      name: 'broken',
      parse: (): Deleatur.Usage[] =>
        [{ key: 'title', namespace: 3 }] as unknown as Deleatur.Usage[],
    }

    expect((): Deleatur.Finding[] => ParserRunner.run([broken], files, catalogue)).toThrow(
      expect.objectContaining({ code: 'PARSER_FAILED' }),
    )
  })
})
