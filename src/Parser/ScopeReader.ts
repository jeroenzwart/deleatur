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
/** What the hooks of a file say: about the file, and about every function taken from a hook. */
type FileScope = { file: Scope; functions: Map<string, Scope> }

// What a hook call is assigned to, right before the call: one name, or the names between braces.
const ASSIGNMENT: RegExp = /\b(?:const|let|var)\s+(?:([\w$]+)|\{([^{}]*)\})\s*=\s*(?:await\s+)?$/
const ASSIGNMENT_REACH: number = 200
// A name between braces: the last name of `t`, `t: translate` or `t = fallback`.
const DESTRUCTURED_NAME: RegExp = /(?:[\w$]+\s*:\s*)?([\w$]+)\s*(?:=[^,]*)?(?:,|$)/g
// What a scope is called with: a prefix, or nothing.
const SCOPE_ARGUMENT: RegExp = /\s*(?:(['"])([^'"\n]+)\1|(\)))/y
// The `keyPrefix` option of a hook, with the prefix when it is written out.
const KEY_PREFIX: RegExp = /\bkeyPrefix\s*:\s*(?:(['"])([^'"\n]+)\1)?/

/**
 * Reads from a source file which prefix its hooks put before every key, as `HomePage` in
 * `useTranslations('HomePage')` or `hero` in `useTranslation('home', { keyPrefix: 'hero' })`,
 * and tells which keys a string names behind those prefixes. A function that is taken from a
 * hook, as `t` in `const t = useTranslations('HomePage')`, has the prefix of that hook. For any
 * other function, a key can be meant with every prefix of the file.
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
   * What the hooks of a file say about its keys: for the file as a whole, and for every
   * function that the file takes from a hook, as `t` in `const t = useTranslations('HomePage')`.
   *
   * @param {string} content The file content.
   *
   * @public
   */
  public ofFile(content: string): FileScope {
    const scopes: FileScope = { file: this.empty(), functions: new Map() }
    for (const match of this.scope === undefined ? [] : content.matchAll(this.scope)) {
      SCOPE_ARGUMENT.lastIndex = match.index + match[0].length
      const argument: RegExpExecArray | null = SCOPE_ARGUMENT.exec(content)
      this.add(scopes, content, match.index, argument?.[2], argument === null)
    }
    for (const match of this.hook === undefined ? [] : content.matchAll(this.hook)) {
      const option: RegExpExecArray | null = KEY_PREFIX.exec(
        NamespaceReader.argumentsIn(content.slice(match.index + match[0].length)),
      )
      this.add(
        scopes,
        content,
        match.index,
        option?.[2],
        option !== null && option[2] === undefined,
      )
    }

    // Without a hook, a key is meant as it is written.
    scopes.file.bare ||= scopes.file.prefixes.length === 0 && scopes.file.unknown === false

    return scopes
  }

  /**
   * What the hooks say about the keys of one function: what the hooks it comes from say, or
   * else what all hooks of the file say.
   *
   * @param {FileScope} scopes What the hooks of the file say.
   * @param {string} name The name of the translate function.
   *
   * @public
   */
  public of(scopes: FileScope, name: string): Scope {
    return scopes.functions.get(name) ?? scopes.file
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
   * Note what one hook call says, for the file and for the functions that are taken from it:
   * its prefix, that it has none, or that it is not written out.
   *
   * @param {FileScope} scopes The scopes to add to.
   * @param {string} content The file content.
   * @param {number} index Where the hook call starts.
   * @param {string | undefined} prefix The prefix, when it is written out.
   * @param {boolean} unknown Whether the call has a prefix that is not written out.
   *
   * @private
   */
  private add(
    scopes: FileScope,
    content: string,
    index: number,
    prefix: string | undefined,
    unknown: boolean,
  ): void {
    const targets: Scope[] = [
      scopes.file,
      ...this.boundNames(content, index).map((name: string): Scope => {
        const scope: Scope = scopes.functions.get(name) ?? this.empty()
        scopes.functions.set(name, scope)

        return scope
      }),
    ]
    for (const scope of targets) {
      if (prefix !== undefined && scope.prefixes.includes(prefix) === false) {
        scope.prefixes.push(prefix)
      }
      scope.unknown ||= prefix === undefined && unknown
      scope.bare ||= prefix === undefined && unknown === false
    }
  }

  /**
   * The names a hook call is assigned to: `t` in `const t = hook()`, and `t` and `i18n` in
   * `const { t, i18n } = hook()`; a renamed one by its new name.
   *
   * @param {string} content The file content.
   * @param {number} index Where the hook call starts.
   *
   * @private
   */
  private boundNames(content: string, index: number): string[] {
    const assignment: RegExpExecArray | null = ASSIGNMENT.exec(
      content.slice(Math.max(0, index - ASSIGNMENT_REACH), index),
    )
    if (assignment === null) {
      return []
    }

    return assignment[1] === undefined
      ? [...(assignment[2] as string).matchAll(DESTRUCTURED_NAME)].map(
          (name: RegExpExecArray): string => name[1] as string,
        )
      : [assignment[1]]
  }

  /**
   * A scope that no hook has said anything about yet.
   *
   * @private
   */
  private empty(): Scope {
    return { prefixes: [], bare: false, unknown: false }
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
