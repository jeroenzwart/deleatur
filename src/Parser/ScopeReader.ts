import type { Deleatur } from '@@types/Deleatur'
import NamespaceReader from '@/Parser/NamespaceReader'
import PluralParser from '@/Parser/PluralParser'
import Pattern from '@/Usage/Pattern'

/** What the hooks of a file say about its keys. */
type Scope = {
  /** The prefixes that the hooks write out. */
  prefixes: string[]
  /** Whether a key can also be meant as it is written: a hook without a prefix, or no hook. */
  bare: boolean
  /** Whether a hook has a prefix that is not written out. */
  unknown: boolean
}

const UNRECOGNISABLE_CHARACTER: RegExp = /[\s'"`]/
const INTERPOLATION_START: string = '${'
const NAMESPACE_SEPARATOR: string = ':'
// What a scope is called with: a prefix, or nothing.
const SCOPE_ARGUMENT: RegExp = /\s*(?:(['"])([^'"\n]+)\1|(\)))/y
// The `keyPrefix` option of a hook, with the prefix when it is written out.
const KEY_PREFIX: RegExp = /\bkeyPrefix\s*:\s*(?:(['"])([^'"\n]+)\1)?/

/**
 * Reads from a source file which prefix its hooks put before every key, as `HomePage` in
 * `useTranslations('HomePage')` or `hero` in `useTranslation('home', { keyPrefix: 'hero' })`,
 * and tells which keys a string names behind those prefixes. Every key of the file can be meant
 * with every prefix of the file: which hook a translate function comes from is not followed.
 */
export default class ScopeReader {
  private readonly scope: RegExp | undefined
  private readonly hook: RegExp | undefined

  /**
   * Create a reader for the given scopes and hooks.
   *
   * @param {string[]} scopes The functions that are called with a prefix, such as `useTranslations`.
   * @param {string[]} hooks The functions that take a `keyPrefix` option, such as `useTranslation`.
   *
   * @public
   */
  public static create(scopes: string[], hooks: string[]): ScopeReader {
    return new ScopeReader(scopes, hooks)
  }

  /**
   * Compile the function names into expressions.
   *
   * @param {string[]} scopes The functions that are called with a prefix.
   * @param {string[]} hooks The functions that take a `keyPrefix` option.
   *
   * @public
   */
  public constructor(scopes: string[], hooks: string[]) {
    this.scope = this.call(scopes)
    this.hook = this.call(hooks)
  }

  /**
   * What the hooks of a file say about its keys.
   *
   * @param {string} content The file content.
   *
   * @public
   */
  public ofFile(content: string): Scope {
    const scope: Scope = { prefixes: [], bare: false, unknown: false }
    for (const match of this.scope === undefined ? [] : content.matchAll(this.scope)) {
      SCOPE_ARGUMENT.lastIndex = match.index + match[0].length
      const argument: RegExpExecArray | null = SCOPE_ARGUMENT.exec(content)
      this.add(scope, argument?.[2], argument === null)
    }
    for (const match of this.hook === undefined ? [] : content.matchAll(this.hook)) {
      const option: RegExpExecArray | null = KEY_PREFIX.exec(
        NamespaceReader.argumentsIn(content.slice(match.index + match[0].length)),
      )
      this.add(scope, option?.[2], option !== null && option[2] === undefined)
    }

    return {
      prefixes: [...new Set(scope.prefixes)],
      bare: scope.bare || (scope.prefixes.length === 0 && scope.unknown === false),
      unknown: scope.unknown,
    }
  }

  /**
   * The keys a string names: itself or, behind a namespace as in `common:save`, its last part,
   * and the string behind every prefix of the file. A string that names no key is returned as
   * a key too, so that it is reported as missing. Nothing when the string is no key, names
   * something that exists without being a key (a parent, or a key that has only plural forms),
   * or can stand behind a prefix that is not written out.
   *
   * @param {string} text The string as written.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   * @param {Scope} scope What the hooks of the file say.
   *
   * @public
   */
  public keys(text: string, catalogue: Deleatur.Catalogue, scope: Scope): string[] {
    if (this.isKeyLike(text) === false) {
      return []
    }

    const bare: string[] = [text, text.slice(text.lastIndexOf(NAMESPACE_SEPARATOR) + 1)]
    const prefixed: string[] = this.prefixed(text, scope)
    const existing: string[] = [
      bare.find((form: string): boolean => catalogue.has(form)),
      ...prefixed,
    ].filter(
      (form: string | undefined): form is string => form !== undefined && catalogue.has(form),
    )
    if (existing.length > 0) {
      return existing
    }

    const known: boolean = [...bare, ...prefixed].some(
      (form: string): boolean => catalogue.isParent(form) || PluralParser.hasForms(form, catalogue),
    )
    if (known === true || scope.unknown === true) {
      return []
    }

    return [scope.bare === false && prefixed.length === 1 ? (prefixed[0] as string) : text]
  }

  /**
   * The patterns a call keeps on top of its keys: the plural forms of a key behind a prefix,
   * everything beneath the prefixes for a call without a written key, and the key under any
   * prefix when a prefix is not written out.
   *
   * @param {string | undefined} text The string as written, if the call has one.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   * @param {Scope} scope What the hooks of the file say.
   *
   * @public
   */
  public patterns(text: string | undefined, catalogue: Deleatur.Catalogue, scope: Scope): string[] {
    if (text === undefined) {
      return scope.prefixes.map((prefix: string): string => `${prefix}.*`)
    }
    if (this.isKeyLike(text) === false) {
      return []
    }

    const prefixed: string[] = this.prefixed(text, scope)
    const exists: boolean = [text, ...prefixed].some((form: string): boolean => catalogue.has(form))

    return [
      ...prefixed
        .filter(
          (form: string): boolean =>
            catalogue.has(form) === false && PluralParser.hasForms(form, catalogue),
        )
        .map((form: string): string => `${form}_*`),
      ...(scope.unknown === true && exists === false ? [`*.${text}`] : []),
    ]
  }

  /**
   * Note what one hook call says: its prefix, that it has none, or that it is not written out.
   *
   * @param {Scope} scope The scope to add to.
   * @param {string | undefined} prefix The prefix, when it is written out.
   * @param {boolean} unknown Whether the call has a prefix that is not written out.
   *
   * @private
   */
  private add(scope: Scope, prefix: string | undefined, unknown: boolean): void {
    if (prefix !== undefined) {
      scope.prefixes.push(prefix)

      return
    }

    scope.unknown ||= unknown
    scope.bare ||= unknown === false
  }

  /**
   * A string behind every prefix of the file.
   *
   * @param {string} text The string as written.
   * @param {Scope} scope What the hooks of the file say.
   *
   * @private
   */
  private prefixed(text: string, scope: Scope): string[] {
    return scope.prefixes.map((prefix: string): string => `${prefix}.${text}`)
  }

  /**
   * Whether a string can be a key: no whitespace, no quote and no interpolation.
   *
   * @param {string} text The string as written.
   *
   * @private
   */
  private isKeyLike(text: string): boolean {
    return (
      UNRECOGNISABLE_CHARACTER.test(text) === false && text.includes(INTERPOLATION_START) === false
    )
  }

  /**
   * An expression that finds the calls of the given functions; undefined without functions.
   *
   * @param {string[]} names The function names.
   *
   * @private
   */
  private call(names: string[]): RegExp | undefined {
    if (names.length === 0) {
      return undefined
    }

    const alternatives: string = names.map((name: string): string => Pattern.escape(name)).join('|')

    return new RegExp(String.raw`(?<![\w$])(?:${alternatives})\s*\(`, 'g')
  }
}
