import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'
import BlindCallReader from '@/Parser/BlindCallReader'
import ContextReader from '@/Parser/ContextReader'
import NamespaceReader from '@/Parser/NamespaceReader'
import ScopeReader from '@/Parser/ScopeReader'
import LineLocator from '@/Source/LineLocator'
import Pattern from '@/Usage/Pattern'

// Both follow the name of the function, which is the first group.
// A complete string as the first argument: `('key')` or `('key', …)`, with any kind of quote.
const FIRST_ARGUMENT: string = String.raw`\s*\(\s*(['"\x60])((?:(?!\2)[^\\\n])+)\2\s*[,)]`
// The start of a call, with its first argument when that is a complete string.
const ANY_ARGUMENT: string = String.raw`\s*\(\s*(?:(['"\x60])((?:(?!\2)[^\\\n])+)\2\s*[,)]|(?![\s'"\x60)]))`
const NAMESPACE_SEPARATOR: string = ':'

type FileScope = ReturnType<ScopeReader['ofFile']>
type Scope = FileScope['file']
type Call = { key: string; line: number; namespaces: string[] | undefined }
type KeysByNamespace = ReadonlyMap<string, ReadonlySet<string>>

/**
 * Reads the keys that the code passes to a translate function, such as `t('menu.home')`. Unlike
 * the literal parser it knows that a string is meant as a key, so it also returns keys that do
 * not exist: those are reported as missing. In a project with one locale file per namespace it
 * also tells which namespace a key is read from, when the code shows that.
 */
export default class CallParser implements Deleatur.Parser {
  public readonly name: string = 'call'
  private readonly call: RegExp
  private readonly anyCall: RegExp
  private readonly reader: NamespaceReader
  private readonly scopes: ScopeReader
  private readonly blindCalls: BlindCallReader

  /**
   * Create a call parser for the given translate functions.
   *
   * @param {Deleatur.CallOptions} options The names of the translate functions, such as `t` and
   * `$t`, and of the hooks that name a namespace, such as `useTranslation`.
   *
   * @throws {DeleaturError} CONFIG_INVALID when no function name is given, or an option is invalid.
   *
   * @public
   */
  public static create(options: Deleatur.CallOptions): CallParser {
    return new CallParser(options)
  }

  /**
   * Compile the function names into one expression.
   *
   * @param {Deleatur.CallOptions} options The names of the translate functions and the hooks.
   *
   * @throws {DeleaturError} CONFIG_INVALID when no function name is given, or an option is invalid.
   *
   * @public
   */
  public constructor(options: Deleatur.CallOptions) {
    const names: unknown = options?.functions
    if (this.areNames(names) === false || names.length === 0) {
      throw new DeleaturError(
        'CONFIG_INVALID',
        'CallParser needs "functions": a non-empty array of function names.',
      )
    }

    const hooks: unknown = options.hooks ?? []
    const scopes: unknown = options.scopes ?? []
    const defaultNamespace: unknown = options.defaultNamespace
    if (
      this.areNames(hooks) === false ||
      this.areNames(scopes) === false ||
      (defaultNamespace !== undefined && this.areNames([defaultNamespace]) === false)
    ) {
      throw new DeleaturError(
        'CONFIG_INVALID',
        'CallParser needs "hooks" and "scopes" to be arrays of function names and "defaultNamespace" to be a name.',
      )
    }

    const alternatives: string = names.map((name: string): string => Pattern.escape(name)).join('|')
    this.call = new RegExp(String.raw`(?<![\w$])(${alternatives})${FIRST_ARGUMENT}`, 'g')
    this.anyCall = new RegExp(String.raw`(?<![\w$])(${alternatives})${ANY_ARGUMENT}`, 'g')
    this.reader = NamespaceReader.create(hooks, options.defaultNamespace)
    this.scopes = ScopeReader.create(scopes, hooks)
    this.blindCalls = BlindCallReader.create(names)
  }

  /**
   * Find the keys a file passes to a translate function.
   *
   * @param {Deleatur.SourceFile} file The source file.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public parse(file: Deleatur.SourceFile, catalogue: Deleatur.Catalogue): Deleatur.Usage[] {
    const scopes: FileScope = this.scopes.ofFile(file.content)
    const calls: Call[] = this.calls(file.content, catalogue, scopes)
    const unsure: Set<string> = this.keysOfUnknownNamespace(calls, file.content)

    return [
      ...calls.flatMap((call: Call): Deleatur.Usage[] =>
        call.namespaces === undefined || unsure.has(call.key) === true
          ? [{ key: call.key, line: call.line }]
          : call.namespaces.map((namespace: string): Deleatur.Usage => ({
              key: call.key,
              namespace,
              line: call.line,
            })),
      ),
      ...this.patterns(file.content, catalogue, scopes),
    ]
  }

  /**
   * The calls of a translate function that name no key and no part of one, such as
   * `t(item.label)`. A call behind a prefix is left out: everything beneath that prefix is kept
   * by a pattern.
   *
   * @param {Deleatur.SourceFile} file The source file.
   *
   * @public
   */
  public blind(file: Deleatur.SourceFile): Deleatur.Blind[] {
    const scopes: FileScope = this.scopes.ofFile(file.content)

    return this.blindCalls.ofFile(
      file.content,
      (name: string): boolean => this.scopes.of(scopes, name).prefixes.length > 0,
    )
  }

  /**
   * The patterns that the calls of a file keep because of the prefixes of its hooks, or because
   * they name a context.
   *
   * @param {string} content The file content.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   * @param {FileScope} scopes What the hooks of the file say about its keys.
   *
   * @private
   */
  private patterns(
    content: string,
    catalogue: Deleatur.Catalogue,
    scopes: FileScope,
  ): Deleatur.Usage[] {
    return [...content.matchAll(this.anyCall)].flatMap(
      (match: RegExpExecArray): Deleatur.Usage[] => {
        const scope: Scope = this.scopes.of(scopes, match[1] as string)

        return [
          ...this.scopes.patterns(match[3], catalogue, scope),
          ...ContextReader.patterns(match[3], scope.prefixes, match, catalogue),
        ].map((pattern: string): Deleatur.Usage => ({
          pattern,
          line: LineLocator.lineAt(content, match.index),
        }))
      },
    )
  }

  /**
   * Every call that names a key, with the namespaces it can read that key from.
   *
   * @param {string} content The file content.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   * @param {FileScope} scopes What the hooks of the file say about its keys.
   *
   * @private
   */
  private calls(content: string, catalogue: Deleatur.Catalogue, scopes: FileScope): Call[] {
    const keysByNamespace: KeysByNamespace | undefined = catalogue.namespaces
    const ofFile: string[] | undefined =
      keysByNamespace === undefined ? undefined : this.reader.ofFile(content)
    const calls: Call[] = []

    for (const match of content.matchAll(this.call)) {
      const text: string = match[3] as string
      const end: number = match.index + match[0].length
      const scope: Scope = this.scopes.of(scopes, match[1] as string)
      // With a context the call reads a variant of the key, so the key itself need not exist.
      const hasVariants: boolean =
        ContextReader.patterns(text, scope.prefixes, match, catalogue).length > 0
      for (const key of this.scopes.keys(text, catalogue, scope)) {
        if (hasVariants === true && catalogue.has(key) === false) {
          continue
        }

        calls.push({
          key,
          line: LineLocator.lineAt(content, match.index),
          namespaces:
            keysByNamespace === undefined
              ? undefined
              : this.namespaces(
                  text,
                  key,
                  keysByNamespace,
                  // Behind a closing parenthesis there are no more arguments to read.
                  this.reader.ofCall(match[0].endsWith(')') ? '' : content.slice(end), ofFile),
                ),
        })
      }
    }

    return calls
  }

  /**
   * The namespaces a call reads a key from: the one the string names, as in `common:save`, or
   * else those of the call or the file, as far as they have the key. Undefined when the code
   * does not show it.
   *
   * @param {string} text The string as written.
   * @param {string} key The key the string names.
   * @param {KeysByNamespace} keysByNamespace The keys of every namespace.
   * @param {string[] | undefined} ofCall The namespaces of the call or the file.
   *
   * @private
   */
  private namespaces(
    text: string,
    key: string,
    keysByNamespace: KeysByNamespace,
    ofCall: string[] | undefined,
  ): string[] | undefined {
    const candidates: string[] =
      text.endsWith(`${NAMESPACE_SEPARATOR}${key}`) === true
        ? [text.slice(0, text.length - key.length - 1)]
        : (ofCall ?? [])
    const having: string[] = candidates.filter(
      (namespace: string): boolean => keysByNamespace.get(namespace)?.has(key) === true,
    )

    return having.length === 0 ? undefined : having
  }

  /**
   * The keys whose namespace is not certain: a call does not show it, or the file names the
   * key somewhere else than in these calls, where it may be read from another namespace.
   *
   * @param {Call[]} calls The calls of the file.
   * @param {string} content The file content.
   *
   * @private
   */
  private keysOfUnknownNamespace(calls: Call[], content: string): Set<string> {
    const counts: Map<string, number> = new Map()
    const unsure: Set<string> = new Set()
    for (const call of calls) {
      counts.set(call.key, (counts.get(call.key) ?? 0) + 1)
      if (call.namespaces === undefined) {
        unsure.add(call.key)
      }
    }

    for (const [key, count] of counts) {
      if (unsure.has(key) === false && this.occurrences(key, content) !== count) {
        unsure.add(key)
      }
    }

    return unsure
  }

  /**
   * How often a file names a key, as a whole word.
   *
   * @param {string} key A key.
   * @param {string} content The file content.
   *
   * @private
   */
  private occurrences(key: string, content: string): number {
    const word: RegExp = new RegExp(
      String.raw`(?<![A-Za-z0-9])${Pattern.escape(key)}(?![A-Za-z0-9])`,
      'g',
    )

    return [...content.matchAll(word)].length
  }

  /**
   * Whether a value is an array of names.
   *
   * @param {unknown} value An option of the parser.
   *
   * @private
   */
  private areNames(value: unknown): value is string[] {
    return (
      Array.isArray(value) &&
      value.every((name: unknown): boolean => typeof name === 'string' && name.length > 0)
    )
  }
}
