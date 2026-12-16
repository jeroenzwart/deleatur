import Pattern from '@/Usage/Pattern'

const STRING: string = String.raw`(['"])([^'"\n]+)\1`
// What a hook is called with: one name, a list of names, or nothing.
const HOOK_ARGUMENT: RegExp = new RegExp(String.raw`\s*(?:${STRING}|\[([^\]]*)\]|(\)))`, 'y')
const LIST_ITEM: RegExp = new RegExp(STRING, 'g')
const ONLY_STRINGS: RegExp = new RegExp(String.raw`^\s*(?:${STRING}\s*,?\s*)*$`)
// The `ns` option of a translate call, with the name when it is written out.
const OPTION: RegExp = new RegExp(String.raw`\bns\s*:\s*(?:${STRING})?`)

/**
 * Reads from a source file which namespaces it takes its keys from: the namespaces its hooks
 * name, as in `useTranslation('home')`, or the one a call names, as in `t('title', { ns: 'home' })`.
 */
export default class NamespaceReader {
  private readonly hook: RegExp | undefined
  private readonly defaultNamespace: string | undefined

  /**
   * Create a reader for the given hooks.
   *
   * @param {string[]} hooks The functions that are called with a namespace, such as `useTranslation`.
   * @param {string | undefined} defaultNamespace The namespace of a hook that names none.
   *
   * @public
   */
  public static create(hooks: string[], defaultNamespace: string | undefined): NamespaceReader {
    return new NamespaceReader(hooks, defaultNamespace)
  }

  /**
   * The text up to the parenthesis that closes a call.
   *
   * @param {string} rest The file content from inside the call.
   *
   * @public
   */
  public static argumentsIn(rest: string): string {
    let depth: number = 1
    let end: number = 0
    while (end < rest.length && depth > 0) {
      depth += rest[end] === '(' ? 1 : 0
      depth -= rest[end] === ')' ? 1 : 0
      end++
    }

    return rest.slice(0, end)
  }

  /**
   * Compile the hook names into one expression.
   *
   * @param {string[]} hooks The functions that are called with a namespace.
   * @param {string | undefined} defaultNamespace The namespace of a hook that names none.
   *
   * @public
   */
  public constructor(hooks: string[], defaultNamespace: string | undefined) {
    const names: string = hooks.map((hook: string): string => Pattern.escape(hook)).join('|')
    this.hook =
      hooks.length === 0 ? undefined : new RegExp(String.raw`(?<![\w$])(?:${names})\s*\(`, 'g')
    this.defaultNamespace = defaultNamespace
  }

  /**
   * The namespaces the hooks of a file name; undefined when the file has no hook, or one whose
   * namespace is not written out.
   *
   * @param {string} content The file content.
   *
   * @public
   */
  public ofFile(content: string): string[] | undefined {
    const namespaces: string[] = []
    for (const match of this.hook === undefined ? [] : content.matchAll(this.hook)) {
      const named: string[] | undefined = this.ofHook(content, match.index + match[0].length)
      if (named === undefined) {
        return undefined
      }
      namespaces.push(...named)
    }

    return namespaces.length === 0 ? undefined : [...new Set(namespaces)]
  }

  /**
   * The namespaces a translate call can read from: the one its `ns` option names, or those of
   * its file. Undefined when the option is there and its value is not written out.
   *
   * @param {string} rest The file content behind the key of the call.
   * @param {string[] | undefined} ofFile The namespaces of the file.
   *
   * @public
   */
  public ofCall(rest: string, ofFile: string[] | undefined): string[] | undefined {
    const option: RegExpExecArray | null = OPTION.exec(NamespaceReader.argumentsIn(rest))
    if (option === null) {
      return ofFile
    }

    return option[2] === undefined ? undefined : [option[2]]
  }

  /**
   * The namespaces one hook call names.
   *
   * @param {string} content The file content.
   * @param {number} position Position behind the opening parenthesis of the call.
   *
   * @private
   */
  private ofHook(content: string, position: number): string[] | undefined {
    HOOK_ARGUMENT.lastIndex = position
    const match: RegExpExecArray | null = HOOK_ARGUMENT.exec(content)
    if (match === null) {
      return undefined
    }
    if (match[2] !== undefined) {
      return [match[2]]
    }
    if (match[3] !== undefined) {
      return ONLY_STRINGS.test(match[3]) === true
        ? [...match[3].matchAll(LIST_ITEM)].map(
            (item: RegExpExecArray): string => item[2] as string,
          )
        : undefined
    }

    return this.defaultNamespace === undefined ? undefined : [this.defaultNamespace]
  }
}
