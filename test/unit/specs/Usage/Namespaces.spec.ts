import type { Deleatur } from '@@types/Deleatur'
import Namespaces from '@/Usage/Namespaces'
import { describe, expect, it } from 'bun:test'

describe('@/Usage/Namespaces', (): void => {
  const namespaces: Namespaces = Namespaces.create(
    new Map([
      ['common', new Set(['title', 'nav.home', 'nav.old'])],
      ['home', new Set(['title', 'heading'])],
    ]),
  )

  /**
   * The keys and patterns that findings become once they name their namespace.
   *
   * @param {Deleatur.Usage[]} usages The usages a parser found.
   */
  function qualify(usages: Deleatur.Usage[]): string[] {
    return namespaces
      .qualify(
        usages.map((usage: Deleatur.Usage): Deleatur.Finding => ({
          ...usage,
          parser: 'literal',
          origin: 'a.ts:1',
        })),
      )
      .map((finding: Deleatur.Finding): string =>
        'key' in finding ? finding.key : finding.pattern,
      )
  }

  it('should know every key with its namespace', (): void => {
    const catalogue: Deleatur.Catalogue = namespaces.catalogue()

    expect([...catalogue.keys]).toEqual([
      'common:title',
      'common:nav.home',
      'common:nav.old',
      'home:title',
      'home:heading',
    ])
    expect(catalogue.has('home:heading')).toBe(true)
    expect(catalogue.has('heading')).toBe(false)
  })

  it('should count a key without a namespace for every namespace that has it', (): void => {
    expect(qualify([{ key: 'title' }, { key: 'heading' }])).toEqual([
      'common:title',
      'home:title',
      'home:heading',
    ])
  })

  it('should count a key for its namespace only when the usage or the key names one', (): void => {
    expect(qualify([{ key: 'title', namespace: 'home' }, { key: 'common:nav.home' }])).toEqual([
      'home:title',
      'common:nav.home',
    ])
  })

  it('should leave a key alone that no namespace has, so that it is reported', (): void => {
    expect(qualify([{ key: 'gone' }])).toEqual(['gone'])
  })

  it('should let a pattern without a namespace match in every namespace', (): void => {
    expect(qualify([{ pattern: 'nav.*' }, { pattern: 'nav.*', namespace: 'common' }])).toEqual([
      '*:nav.*',
      'common:nav.*',
    ])
    expect(qualify([{ pattern: 'home:*' }, { pattern: 'gone.*' }])).toEqual(['home:*', 'gone.*'])
  })

  it('should tell which keys are of one namespace', (): void => {
    expect(Namespaces.own('home', ['common:title', 'home:title', 'home:heading'])).toEqual([
      'title',
      'heading',
    ])
    expect(Namespaces.own(undefined, ['title'])).toEqual(['title'])
  })
})
