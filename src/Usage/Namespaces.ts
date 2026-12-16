import type { Deleatur } from '@@types/Deleatur'
import Pattern from '@/Usage/Pattern'

type KeysByNamespace = ReadonlyMap<string, ReadonlySet<string>>

const SEPARATOR: string = ':'
const EVERY_NAMESPACE: string = '*'

/**
 * The namespaces of a project that has one locale file per namespace. A key belongs to its
 * namespace and is written as `namespace:key`. What a parser finds without a namespace counts
 * for every namespace, because the code does not say which one it reads from.
 */
export default class Namespaces {
  private readonly keys: KeysByNamespace
  private readonly qualified: Set<string> = new Set()
  private readonly bare: Set<string> = new Set()
  private readonly matching: Map<string, boolean> = new Map()

  /**
   * Create the namespaces of a project.
   *
   * @param {KeysByNamespace} keys The keys of every namespace, by its name.
   *
   * @public
   */
  public static create(keys: KeysByNamespace): Namespaces {
    return new Namespaces(keys)
  }

  /**
   * The keys of one namespace among keys that name their namespace, without that name. Without
   * a namespace the keys are returned as they are.
   *
   * @param {string | undefined} namespace Name of the namespace, if the project has namespaces.
   * @param {string[]} keys Keys, written as `namespace:key` when the project has namespaces.
   *
   * @public
   */
  public static own(namespace: string | undefined, keys: string[]): string[] {
    if (namespace === undefined) {
      return keys
    }

    const prefix: string = `${namespace}${SEPARATOR}`

    return keys
      .filter((key: string): boolean => key.startsWith(prefix))
      .map((key: string): string => key.slice(prefix.length))
  }

  /**
   * Index the keys with and without their namespace.
   *
   * @param {KeysByNamespace} keys The keys of every namespace, by its name.
   *
   * @public
   */
  public constructor(keys: KeysByNamespace) {
    this.keys = keys
    for (const [namespace, own] of keys) {
      for (const key of own) {
        this.qualified.add(`${namespace}${SEPARATOR}${key}`)
        this.bare.add(key)
      }
    }
  }

  /**
   * The catalogue of every key with its namespace, to resolve usages against.
   *
   * @public
   */
  public catalogue(): Deleatur.Catalogue {
    const keys: Set<string> = this.qualified

    return {
      keys,
      separators: new Set(),
      keyCharacterClass: '',
      has: (key: string): boolean => keys.has(key),
      isParent: (): boolean => false,
    }
  }

  /**
   * Make every finding name its namespace. A key without one becomes a finding for every
   * namespace that has the key; a pattern without one matches in every namespace. What matches
   * nothing stays as it was written, so that it is reported that way.
   *
   * @param {Deleatur.Finding[]} findings What the parsers found.
   *
   * @public
   */
  public qualify(findings: Deleatur.Finding[]): Deleatur.Finding[] {
    return findings.flatMap((finding: Deleatur.Finding): Deleatur.Finding[] =>
      'key' in finding ? this.qualifyKey(finding) : [this.qualifyPattern(finding)],
    )
  }

  /**
   * A key usage, once for every namespace it counts for.
   *
   * @param {Deleatur.Finding & Deleatur.KeyUsage} finding A key usage.
   *
   * @private
   */
  private qualifyKey(finding: Deleatur.Finding & Deleatur.KeyUsage): Deleatur.Finding[] {
    if (this.namesNamespace(finding.key) === true) {
      return [finding]
    }

    const namespaces: string[] =
      finding.namespace === undefined
        ? [...this.keys.keys()].filter(
            (namespace: string): boolean => this.keys.get(namespace)?.has(finding.key) === true,
          )
        : [finding.namespace]
    if (namespaces.length === 0) {
      return [finding]
    }

    return namespaces.map((namespace: string): Deleatur.Finding => ({
      ...finding,
      key: `${namespace}${SEPARATOR}${finding.key}`,
    }))
  }

  /**
   * A pattern usage that matches in its namespace, or in every namespace.
   *
   * @param {Deleatur.Finding & Deleatur.PatternUsage} finding A pattern usage.
   *
   * @private
   */
  private qualifyPattern(finding: Deleatur.Finding & Deleatur.PatternUsage): Deleatur.Finding {
    if (finding.namespace !== undefined) {
      return { ...finding, pattern: `${finding.namespace}${SEPARATOR}${finding.pattern}` }
    }
    if (this.namesNamespace(finding.pattern) === true || this.matches(finding.pattern) === false) {
      return finding
    }

    return { ...finding, pattern: `${EVERY_NAMESPACE}${SEPARATOR}${finding.pattern}` }
  }

  /**
   * Whether a key or pattern starts with the name of a namespace, as in `common:menu.*`.
   *
   * @param {string} text A key or a pattern.
   *
   * @private
   */
  private namesNamespace(text: string): boolean {
    const end: number = text.indexOf(SEPARATOR)

    return end !== -1 && this.keys.has(text.slice(0, end))
  }

  /**
   * Whether a pattern matches a key of any namespace. Asked once per pattern.
   *
   * @param {string} pattern A pattern without a namespace.
   *
   * @private
   */
  private matches(pattern: string): boolean {
    const known: boolean | undefined = this.matching.get(pattern)
    if (known !== undefined) {
      return known
    }

    const matcher: Pattern = Pattern.create(pattern)
    const matches: boolean = [...this.bare].some((key: string): boolean => matcher.matches(key))
    this.matching.set(pattern, matches)

    return matches
  }
}
