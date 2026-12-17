import Placeholders from '@/Locale/Placeholders'
import { describe, expect, it } from 'bun:test'

describe('@/Locale/Placeholders', (): void => {
  it('should find nothing in a text without placeholders', (): void => {
    expect(Placeholders.of('Save 50% today, { or not')).toEqual([])
  })

  it('should find the names between single and double braces', (): void => {
    expect(Placeholders.of('Hello { name }, you have {{count}} of {{- total, number}}')).toEqual([
      '{name}',
      '{{count}}',
      '{{total}}',
    ])
  })

  it('should name an ICU argument once, and not take a branch for one', (): void => {
    expect(
      Placeholders.of('{count, plural, one {# item of {owner}} other {{count} items}}'),
    ).toEqual(['{count}', '{owner}'])
    expect(Placeholders.of('{gender, select, male {he} female {she} other {they}}')).toEqual([
      '{gender}',
    ])
  })

  it('should find printf placeholders, tags and nested keys', (): void => {
    expect(Placeholders.of('%s of %1$d by %(name)s')).toEqual(['%(name)s', '%1$d', '%s'])
    expect(Placeholders.of('<b>Bold</b>, <0>first</0><br/> $t(common.save)')).toEqual([
      '$t(common.save)',
      '<0>',
      '<b>',
      '<br>',
    ])
  })
})
