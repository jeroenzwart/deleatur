import KeyCatalogue from '@/Locale/KeyCatalogue'
import { describe, expect, it } from 'bun:test'

describe('@/Locale/KeyCatalogue', (): void => {
  it('should take the keys of a flat tree as written', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      'MENU.HOME': 'Home',
      'MENU.ABOUT': 'About',
    })

    expect([...catalogue.keys]).toEqual(['MENU.HOME', 'MENU.ABOUT'])
    expect(catalogue.has('MENU.HOME')).toBe(true)
    expect(catalogue.has('MENU')).toBe(false)
  })

  it('should take the ids of a file in the FormatJS extraction format as keys', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      'inbox.title': { defaultMessage: 'Inbox', description: 'Heading of the inbox' },
      'inbox.empty': { defaultMessage: 'No mail' },
    })

    expect([...catalogue.keys]).toEqual(['inbox.title', 'inbox.empty'])
    expect(
      KeyCatalogue.isNested({ a: { defaultMessage: 'A' }, b: { title: 'A parent, no message' } }),
    ).toBe(true)
  })

  it('should join the paths of a nested tree with a dot', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      menu: { home: 'Home', sub: { a: 'A' } },
    })

    expect([...catalogue.keys]).toEqual(['menu.home', 'menu.sub.a'])
    expect(catalogue.isParent('menu')).toBe(true)
    expect(catalogue.isParent('menu.sub')).toBe(true)
    expect(catalogue.isParent('menu.home')).toBe(false)
  })

  it('should know a flat key that is also the prefix of other keys as key and as parent', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      'HOURS.BREAK': 'x',
      'HOURS.BREAK.CLOCKED': 'y',
    })

    expect(catalogue.has('HOURS.BREAK')).toBe(true)
    expect(catalogue.isParent('HOURS.BREAK')).toBe(true)
  })

  it('should treat arrays, null and numbers as values, not as nesting', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      a: { list: ['x'], none: null, count: 3 },
    })

    expect([...catalogue.keys]).toEqual(['a.list', 'a.none', 'a.count'])
  })

  it('should derive the separators from the keys', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({ 'A.B_C': '1', 'A.#D': '2', 'X-Y:Z': '3' })

    expect([...catalogue.separators].sort()).toEqual(['#', '-', '.', ':', '_'])
  })

  it('should build a character class that matches key characters literally', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      'PRICE(EUR).LABEL': '1',
      'A+B': '2',
      'LIST[0]': '3',
      'say hi': '4',
    })
    const run: RegExp = new RegExp(`^[${catalogue.keyCharacterClass}]+$`)

    expect(run.test('PRICE(EUR).LABEL')).toBe(true)
    expect(run.test('LIST[0]')).toBe(true)
    expect(run.test('lower9')).toBe(true)
    expect(run.test('say hi')).toBe(false)
    expect(run.test("it's")).toBe(false)
  })

  it('should leave out keys with whitespace or quotes, which it cannot recognise in code', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      'Hello world': '1',
      "Don't": '2',
      'A.B': '3',
    })

    expect([...catalogue.keys]).toEqual(['A.B'])
  })

  it('should accept an empty tree', (): void => {
    expect(KeyCatalogue.create({}).keys.size).toBe(0)
  })

  it('should refuse a tree that is not an object', (): void => {
    expect((): KeyCatalogue => KeyCatalogue.create(['a'])).toThrow(
      expect.objectContaining({ code: 'LOCALE_INVALID' }),
    )
  })

  it('should keep keys that are sentences apart, and count them as keys once asked', (): void => {
    const catalogue: KeyCatalogue = KeyCatalogue.create({
      'MENU.HOME': '1',
      'Mark all as read': '2',
      "Don't ask again": '3',
      'Hello {name}': '4',
      'Line\nbreak': '5',
      '{count, plural, one {# item} other {# items}}': '6',
    })

    expect([...catalogue.keys]).toEqual(['MENU.HOME'])
    expect([...catalogue.withSentences().keys]).toEqual([
      'MENU.HOME',
      'Mark all as read',
      "Don't ask again",
      'Hello {name}',
    ])
    expect(catalogue.has('Mark all as read')).toBe(true)
    expect([...catalogue.separators]).toEqual(['.'])
  })
})
