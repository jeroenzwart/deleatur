import Pattern from '@/Usage/Pattern'
import { describe, expect, it } from 'bun:test'

describe('@/Usage/Pattern', (): void => {
  it('should let * stand for one or more characters', (): void => {
    expect(Pattern.create('MENU.ITEM.*').matches('MENU.ITEM.HOME')).toBe(true)
    expect(Pattern.create('MENU.ITEM.*').matches('MENU.ITEM.')).toBe(false)
    expect(Pattern.create('*.ERROR.#*').matches('SHIFT.ERROR.#CLOSED')).toBe(true)
    expect(Pattern.create('*.ERROR.#*').matches('.ERROR.#CLOSED')).toBe(false)
    expect(Pattern.create('*.LONG').matches('DAYS.MONDAY.LONG')).toBe(true)
  })

  it('should escape text for use in a regular expression', (): void => {
    expect(Pattern.escape('a.b*c(d)[e]$')).toBe('a\\.b\\*c\\(d\\)\\[e\\]\\$')
    expect(new RegExp(`^${Pattern.escape('PRICE(EUR).+')}$`).test('PRICE(EUR).+')).toBe(true)
  })

  it('should match a pattern without * exactly', (): void => {
    expect(Pattern.create('HOURS.TITLE').matches('HOURS.TITLE')).toBe(true)
    expect(Pattern.create('HOURS.TITLE').matches('HOURS.TITLE.SHORT')).toBe(false)
  })

  it('should take every other character literally', (): void => {
    expect(Pattern.create('A+B.*').matches('A+B.C')).toBe(true)
    expect(Pattern.create('A+B.*').matches('AAB.C')).toBe(false)
    expect(Pattern.create('PRICE(EUR).*').matches('PRICE(EUR).LABEL')).toBe(true)
    expect(Pattern.create('LIST[0].*').matches('LIST[0].NAME')).toBe(true)
  })
})
