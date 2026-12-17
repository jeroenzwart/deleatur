import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import CallParser from '@/Parser/CallParser'
import { describe, expect, it } from 'bun:test'

describe('@/Parser/CallParser', (): void => {
  const catalogue: KeyCatalogue = KeyCatalogue.create({
    nav: { home: 'Home', old: 'Old' },
    item_one: '1',
    item_other: '2',
  })

  /**
   * Parse a piece of source code.
   *
   * @param {string} content The source code.
   */
  function parse(content: string): Deleatur.Usage[] {
    return CallParser.create({ functions: ['t', '$t'] }).parse({ path: 'a.ts', content }, catalogue)
  }

  it('should be named call', (): void => {
    expect(CallParser.create({ functions: ['t'] }).name).toBe('call')
  })

  it('should return the key a translate function is called with, in any quote', (): void => {
    expect(parse('t(\'nav.home\')\n$t("nav.old", { a: 1 })\ni18n.t(`nav.home`)')).toEqual([
      { key: 'nav.home', line: 1 },
      { key: 'nav.old', line: 2 },
      { key: 'nav.home', line: 3 },
    ])
  })

  it('should return a key that does not exist, so that it is reported as missing', (): void => {
    expect(parse("t('nav.fresh')")).toEqual([{ key: 'nav.fresh', line: 1 }])
  })

  it('should read the key behind a namespace', (): void => {
    expect(parse("t('common:nav.home')")).toEqual([{ key: 'nav.home', line: 1 }])
  })

  it('should return nothing for a parent, a key with only plural forms, a sentence or a template', (): void => {
    const content: string = [
      "t('nav')",
      "t('item', { count })",
      "t('Hello world')",
      't(`nav.${name}`)',
      "t(key + '.suffix')",
    ].join('\n')

    expect(parse(content)).toEqual([])
  })

  it('should keep the variants of a key that is called with a context', (): void => {
    const variants: KeyCatalogue = KeyCatalogue.create({
      friend: 'A friend',
      friend_male: 'A boyfriend',
      friend_female_one: 'A girlfriend',
      pet_dog: 'A dog',
      hero: { guest_new: 'Welcome' },
    })
    const content: string = [
      "const { t } = useTranslation('home', { keyPrefix: 'hero' })",
      "t('friend', { context: gender })",
      "t('common:pet', { count, context })",
      "t('guest', {\n  context: 'new',\n})",
      "t('friend')",
      "t('pet', { count: context.length })",
      "t('fresh', { context: 'none' })",
    ].join('\n')

    expect(
      CallParser.create({ functions: ['t'], hooks: ['useTranslation'] }).parse(
        { path: 'a.ts', content },
        variants,
      ),
    ).toEqual([
      { key: 'friend', line: 2 },
      { key: 'friend', line: 7 },
      { key: 'hero.pet', line: 8 },
      { key: 'hero.fresh', line: 9 },
      { pattern: 'friend_*', line: 2 },
      { pattern: 'pet_*', line: 3 },
      { pattern: 'hero.guest_*', line: 4 },
    ])
  })

  it('should leave a function alone whose name only ends in a translate function', (): void => {
    expect(parse("format('nav.fresh')\nsplit$t('nav.fresh')")).toEqual([])
  })

  it('should refuse to be created without function names', (): void => {
    expect((): CallParser => CallParser.create({ functions: [] })).toThrow(
      expect.objectContaining({ code: 'CONFIG_INVALID' }),
    )
  })

  it('should refuse hooks or a default namespace that are no names', (): void => {
    expect((): CallParser => CallParser.create({ functions: ['t'], hooks: [''] })).toThrow(
      expect.objectContaining({ code: 'CONFIG_INVALID' }),
    )
    expect((): CallParser => CallParser.create({ functions: ['t'], defaultNamespace: '' })).toThrow(
      expect.objectContaining({ code: 'CONFIG_INVALID' }),
    )
  })

  describe('with a hook that scopes the keys', (): void => {
    const scoped: KeyCatalogue = KeyCatalogue.create({
      HomePage: { title: '1', about: '2', items_one: '3', items_other: '4' },
      Navigation: { home: '5', blog: '6' },
      Common: { loading: '7' },
    })

    /**
     * Parse a piece of source code in which hooks give the keys a prefix.
     *
     * @param {string} content The source code.
     */
    function parseScoped(content: string): Deleatur.Usage[] {
      return CallParser.create({
        functions: ['t'],
        scopes: ['useTranslations'],
        hooks: ['useTranslation'],
      }).parse({ path: 'a.tsx', content }, scoped)
    }

    it('should put the prefix of the hook in its file before a key', (): void => {
      expect(parseScoped("const t = useTranslations('HomePage')\nt('title')")).toEqual([
        { key: 'HomePage.title', line: 2 },
      ])
      expect(
        parseScoped("useTranslation('common', { keyPrefix: 'HomePage' })\nt('about')"),
      ).toEqual([{ key: 'HomePage.about', line: 2 }])
    })

    it('should give a function the prefix of the hook it comes from', (): void => {
      const content: string = [
        "const t = useTranslations('HomePage')",
        "const nav = await useTranslations('Navigation')",
        "const { t: plain, i18n } = useTranslation('common')",
        "t('home')",
        "nav('home')",
        "plain('Common.loading')",
        "plain('title')",
      ].join('\n')

      expect(
        CallParser.create({
          functions: ['t', 'nav', 'plain'],
          scopes: ['useTranslations'],
          hooks: ['useTranslation'],
        }).parse({ path: 'a.tsx', content }, scoped),
      ).toEqual([
        { key: 'HomePage.home', line: 4 },
        { key: 'Navigation.home', line: 5 },
        { key: 'Common.loading', line: 6 },
        { key: 'title', line: 7 },
      ])
    })

    it('should also read a key as written when a hook names no prefix', (): void => {
      const content: string = "useTranslations('HomePage')\nuseTranslations()\nt('Common.loading')"

      expect(parseScoped(content)).toEqual([{ key: 'Common.loading', line: 3 }])
    })

    it('should report a missing key with the one prefix of its file', (): void => {
      expect(parseScoped("useTranslations('HomePage')\nt('fresh')")).toEqual([
        { key: 'HomePage.fresh', line: 2 },
      ])
    })

    it('should keep every key beneath the prefix for a call without a written key', (): void => {
      expect(parseScoped("useTranslations('Navigation')\nt(link)")).toEqual([
        { pattern: 'Navigation.*', line: 2 },
      ])
    })

    it('should keep the plural forms of a key behind a prefix', (): void => {
      expect(parseScoped("useTranslations('HomePage')\nt('items', { count })")).toEqual([
        { pattern: 'HomePage.items_*', line: 2 },
      ])
    })

    it('should keep a key under any prefix when the hook does not write its prefix out', (): void => {
      expect(parseScoped("useTranslations(scope)\nt('title')\nt('fresh')")).toEqual([
        { pattern: '*.title', line: 2 },
        { pattern: '*.fresh', line: 3 },
      ])
    })
  })

  describe('with namespaces', (): void => {
    const namespaced: KeyCatalogue = KeyCatalogue.create({
      title: '1',
      heading: '2',
      save: '3',
    }).withNamespaces(
      new Map([
        ['common', new Set(['title', 'save'])],
        ['home', new Set(['title', 'heading'])],
      ]),
    )

    /**
     * Parse a piece of source code against the keys of two namespaces.
     *
     * @param {string} content The source code.
     * @param {string} defaultNamespace The namespace of a hook that names none.
     */
    function parseNamespaced(content: string, defaultNamespace?: string): Deleatur.Usage[] {
      return CallParser.create({
        functions: ['t'],
        hooks: ['useTranslation'],
        defaultNamespace,
      }).parse({ path: 'a.tsx', content }, namespaced)
    }

    it('should give a key the namespace of the hook in its file', (): void => {
      expect(parseNamespaced("const { t } = useTranslation('home')\nt('title')")).toEqual([
        { key: 'title', namespace: 'home', line: 2 },
      ])
    })

    it('should give a key the namespace that the key or the call names', (): void => {
      const content: string = [
        "const { t } = useTranslation('home')",
        "t('common:save')",
        "t('title', { ns: 'common' })",
      ].join('\n')

      expect(parseNamespaced(content)).toEqual([
        { key: 'save', namespace: 'common', line: 2 },
        { key: 'title', namespace: 'common', line: 3 },
      ])
    })

    it('should give a key every namespace of its file that has it', (): void => {
      expect(parseNamespaced("useTranslation(['home', 'common'])\nt('title')\nt('save')")).toEqual([
        { key: 'title', namespace: 'home', line: 2 },
        { key: 'title', namespace: 'common', line: 2 },
        { key: 'save', namespace: 'common', line: 3 },
      ])
    })

    it('should take the default namespace for a hook that names none', (): void => {
      expect(parseNamespaced("useTranslation()\nt('title')", 'common')).toEqual([
        { key: 'title', namespace: 'common', line: 2 },
      ])
      expect(parseNamespaced("useTranslation()\nt('title')")).toEqual([{ key: 'title', line: 2 }])
    })

    it('should name no namespace when it cannot tell which one a key is read from', (): void => {
      const cases: string[] = [
        "t('title')",
        "useTranslation(namespace)\nt('title')",
        "useTranslation('home')\nt('title', { ns: namespace })",
        "useTranslation('home')\nt('save')",
        "useTranslation('home')\nt('title')\nconst keys = ['title']",
      ]

      for (const content of cases) {
        expect(
          parseNamespaced(content).every(
            (usage: Deleatur.Usage): boolean => usage.namespace === undefined,
          ),
        ).toBe(true)
      }
    })
  })

  describe('calls whose key cannot be read', (): void => {
    /**
     * The blind calls of a piece of source code.
     *
     * @param {string} content The source code.
     */
    function blind(content: string): Deleatur.Blind[] {
      return CallParser.create({ functions: ['t', '$t'] }).blind({ path: 'a.ts', content })
    }

    it('should return a call whose first argument holds no text', (): void => {
      expect(
        blind(
          [
            't(key)',
            "label($t(item.label, { fallback: 'x' }))",
            'i18n.t(`${section}${name}`)',
            't(keys[index](now))',
          ].join('\n'),
        ),
      ).toEqual([
        { call: 't(key)', line: 1 },
        { call: "$t(item.label, { fallback: 'x' })", line: 2 },
        { call: 't(`${section}${name}`)', line: 3 },
        { call: 't(keys[index](now))', line: 4 },
      ])
    })

    it('should leave out a call that writes a key or a part of one', (): void => {
      expect(
        blind(
          [
            "t('nav.home')",
            't(`nav.${name}`)',
            "t(short ? 'nav.home' : 'nav.old')",
            "t('nav.' + name)",
            't()',
            'format(key)',
          ].join('\n'),
        ),
      ).toEqual([])
    })

    it('should leave out the definition of a function with that name', (): void => {
      expect(
        blind(
          [
            'function t(key) { return key }',
            'const api = { t(key: string): string { return key } }',
            'type Api = { t(key: string): string }',
            'const $t = (key) => key',
            'done ? t(first) : t(second)',
          ].join('\n'),
        ),
      ).toEqual([
        { call: 't(first)', line: 5 },
        { call: 't(second)', line: 5 },
      ])
    })

    it('should leave out a call with an i18n-keep entry on its line or in a comment above it', (): void => {
      expect(
        blind(
          [
            '// i18n-keep: RULES.*',
            't(rule.key)',
            't(state) // i18n-keep: STATE.*',
            't(other)',
          ].join('\n'),
        ),
      ).toEqual([{ call: 't(other)', line: 4 }])
    })

    it('should leave out a call behind a prefix, which becomes a pattern', (): void => {
      const parser: CallParser = CallParser.create({ functions: ['t'], scopes: ['useScope'] })
      const content: string = "const t = useScope('nav')\nt(link)\n"

      expect(parser.blind({ path: 'a.ts', content })).toEqual([])
      expect(parser.blind({ path: 'a.ts', content: 'const t = useScope()\nt(link)\n' })).toEqual([
        { call: 't(link)', line: 2 },
      ])
    })

    it('should shorten a long call', (): void => {
      expect(blind(`t(${'a'.repeat(80)})`)[0]?.call).toBe(`t(${'a'.repeat(57)}…`)
    })
  })
})
