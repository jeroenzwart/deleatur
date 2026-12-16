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
})
