import type { Locale } from '@@types/Locale'
import LineLocator from '@/Source/LineLocator'

type Span = [start: number, end: number]

const LINE_COMMENT: RegExp = /^[ \t]*(?:\/\/.*)?$/
const INLINE_SPACE: RegExp = /[ \t]*/y
const TEXT: RegExp = /\S/g

/**
 * A locale file in a format that is edited as text: a scanner finds where every key stands, and
 * removing a key cuts its text out. Everything else stays as it was written. Before the file is
 * written, the result is scanned again to prove that exactly the removed keys are gone.
 */
export default class SpanDocument implements Locale.Document {
  public readonly tree: Locale.Tree
  private readonly text: string
  private readonly path: string
  private readonly scanner: Locale.Scanner
  private readonly roots: Locale.Node[]
  private readonly leaves: Map<string, Locale.Node[]>
  private readonly gone: Set<Locale.Node> = new Set()

  /**
   * Scan the text of a locale file.
   *
   * @param {string} text The file content, without a byte order mark.
   * @param {string} path Path of the file.
   * @param {Locale.Scanner} scanner The scanner for the format of the file.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the scanner cannot read the text.
   *
   * @public
   */
  public static create(text: string, path: string, scanner: Locale.Scanner): SpanDocument {
    return new SpanDocument(text, path, scanner)
  }

  /**
   * Scan the text and index its keys.
   *
   * @param {string} text The file content, without a byte order mark.
   * @param {string} path Path of the file.
   * @param {Locale.Scanner} scanner The scanner for the format of the file.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the scanner cannot read the text.
   *
   * @public
   */
  public constructor(text: string, path: string, scanner: Locale.Scanner) {
    this.text = text
    this.path = path
    this.scanner = scanner
    this.roots = scanner.scan(text, path)
    this.leaves = this.index(this.roots)
    this.tree = Object.fromEntries(
      [...this.leaves.keys()].map((key: string): [string, boolean] => [key, true]),
    )
  }

  /**
   * @inheritDoc
   *
   * @public
   */
  public lineOf(key: string): number | undefined {
    const node: Locale.Node | undefined = this.leaves.get(key)?.[0]
    if (node === undefined) {
      return undefined
    }

    // A node can start with the space before its text.
    TEXT.lastIndex = node.start

    return LineLocator.lineAt(this.text, TEXT.exec(this.text)?.index ?? node.start)
  }

  /**
   * @inheritDoc
   *
   * @public
   */
  public remove(keys: Iterable<string>): number {
    let removed: number = 0
    for (const key of keys) {
      const present: Locale.Node[] = (this.leaves.get(key) ?? []).filter(
        (node: Locale.Node): boolean => this.gone.has(node) === false,
      )
      for (const node of present) {
        this.gone.add(node)
      }
      if (present.length > 0) {
        removed++
      }
    }

    return removed
  }

  /**
   * @inheritDoc
   *
   * @public
   */
  public serialise(): string {
    let text: string = this.text
    for (const [start, end] of this.spans(this.roots).reverse()) {
      text = `${text.slice(0, start)}${text.slice(end)}`
    }

    return text
  }

  /**
   * @inheritDoc
   *
   * @public
   */
  public obstacle(): string | undefined {
    const expected: string[] = [...this.leaves]
      .filter(([, nodes]: [string, Locale.Node[]]): boolean =>
        nodes.some((node: Locale.Node): boolean => this.gone.has(node) === false),
      )
      .map(([key]: [string, Locale.Node[]]): string => key)
    let left: string[]
    try {
      left = [...this.index(this.scanner.scan(this.serialise(), this.path)).keys()]
    } catch {
      return this.scanner.hint
    }

    return left.join('\n') === expected.join('\n') ? undefined : this.scanner.hint
  }

  /**
   * The nodes that are keys, by their dot-joined path, in the order of the file.
   *
   * @param {Locale.Node[]} nodes The nodes of one level.
   * @param {string} prefix Path of the level, with a trailing dot unless it is the root.
   * @param {Map<string, Locale.Node[]>} leaves The index to fill.
   *
   * @private
   */
  private index(
    nodes: Locale.Node[],
    prefix: string = '',
    leaves: Map<string, Locale.Node[]> = new Map(),
  ): Map<string, Locale.Node[]> {
    for (const node of nodes) {
      const path: string = `${prefix}${node.key}`
      if (node.children === undefined) {
        leaves.set(path, [...(leaves.get(path) ?? []), node])
      } else {
        this.index(node.children, `${path}.`, leaves)
      }
    }

    return leaves
  }

  /**
   * The text to cut, in the order of the file: every removed key, and every parent that lost
   * all it had.
   *
   * @param {Locale.Node[]} nodes The nodes of one level.
   *
   * @private
   */
  private spans(nodes: Locale.Node[]): Span[] {
    return nodes.flatMap((node: Locale.Node): Span[] => {
      if (this.isGone(node) === true) {
        return [this.span(node)]
      }

      return node.children === undefined ? [] : this.spans(node.children)
    })
  }

  /**
   * Whether a node is removed: a key that was removed, or a parent whose children all are.
   *
   * @param {Locale.Node} node The node.
   *
   * @private
   */
  private isGone(node: Locale.Node): boolean {
    if (node.children === undefined) {
      return this.gone.has(node)
    }

    return (
      node.open !== true &&
      node.children.length > 0 &&
      node.children.every((child: Locale.Node): boolean => this.isGone(child))
    )
  }

  /**
   * The text to cut for a node. A node that stands alone on its lines takes those lines with it;
   * a node that shares its line takes the space behind it.
   *
   * @param {Locale.Node} node The node to cut.
   *
   * @private
   */
  private span(node: Locale.Node): Span {
    if (this.text[node.end - 1] === '\n') {
      return [node.start, node.end]
    }

    const lineStart: number = this.text.lastIndexOf('\n', node.start - 1) + 1
    const nextBreak: number = this.text.indexOf('\n', node.end)
    const lineEnd: number = nextBreak === -1 ? this.text.length : nextBreak + 1
    const before: string = this.text.slice(lineStart, node.start)
    const after: string = this.text.slice(node.end, nextBreak === -1 ? this.text.length : nextBreak)
    if (before.trim() === '' && LINE_COMMENT.test(after) === true) {
      return [lineStart, lineEnd]
    }

    INLINE_SPACE.lastIndex = node.end

    return [node.start, node.end + (INLINE_SPACE.exec(this.text)?.[0].length ?? 0)]
  }
}
