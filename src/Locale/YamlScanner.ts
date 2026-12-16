import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import { basename, dirname } from 'node:path'

type Open = { node: Locale.Node; indent: number; leaf: boolean; sequence: boolean }

// A key, double-quoted, single-quoted or plain, and the value behind it on the same line.
const KEY: RegExp =
  /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^\s"'#&*!|>{}[\],%@`?-](?:(?<!\s)#|[^#])*?))\s*:(?:\s+(.*))?$/
// An anchor, an alias, a tag, or an object on one line: its keys would go unseen.
const UNSUPPORTED_VALUE: RegExp = /^[&*!{]/
const DOCUMENT_START: string = '---'
const COMMENT: string = '#'
const SEQUENCE_ITEM: RegExp = /^-(?:\s|$)/

/**
 * Finds the keys of a YAML locale file that is written in block style: one key per line, nested
 * by indentation. A value may span several lines; a list is one value.
 */
class YamlScanner implements Locale.Scanner {
  public readonly hint: string =
    'Write the file in block style: one key per line, indented with spaces, without anchors, aliases, tags or objects between braces.'

  /**
   * @inheritDoc
   *
   * A single top-level key that names the language of the file, as in `en:`, is not part of the
   * keys.
   *
   * @throws {DeleaturError} LOCALE_INVALID for YAML outside the supported subset.
   *
   * @public
   */
  public scan(text: string, path: string): Locale.Node[] {
    const roots: Locale.Node[] = []
    const open: Open[] = []
    let offset: number = 0
    let number: number = 0

    for (const raw of text.split('\n')) {
      const start: number = offset
      offset += raw.length + 1
      number++
      const content: string = raw.trimEnd()
      const trimmed: string = content.trimStart()
      const indent: number = content.length - trimmed.length
      const top: Open | undefined = open.at(-1)
      if (this.continues(trimmed, indent, top) === true) {
        this.extend(open, Math.min(offset, text.length))
        continue
      }
      if (this.isSkipped(trimmed, roots) === true) {
        continue
      }

      const key: RegExpExecArray | null = KEY.exec(trimmed)
      const value: string = this.value(key)
      if (
        key === null ||
        content.slice(0, indent).includes('\t') ||
        UNSUPPORTED_VALUE.test(value)
      ) {
        throw new DeleaturError(
          'LOCALE_INVALID',
          `has YAML on line ${number} that deleatur cannot read.`,
          this.hint,
        )
      }

      while (open.length > 0 && (open.at(-1) as Open).indent >= indent) {
        open.pop()
      }
      const node: Locale.Node = { key: this.name(key), start, end: 0 }
      const parent: Locale.Node | undefined = open.at(-1)?.node
      if (parent === undefined) {
        roots.push(node)
      } else {
        parent.children = [...(parent.children ?? []), node]
      }
      open.push({ node, indent, leaf: value !== '', sequence: false })
      this.extend(open, Math.min(offset, text.length))
    }

    return this.withoutLanguage(roots, path)
  }

  /**
   * Whether a line belongs to the value of the key that is open: a deeper line behind a key with
   * a value, or an item of a list. A list or a text that starts on the line after its key turns
   * that key into a value.
   *
   * @param {string} trimmed The line without indentation.
   * @param {number} indent The indentation of the line.
   * @param {Open | undefined} top The innermost open key.
   *
   * @private
   */
  private continues(trimmed: string, indent: number, top: Open | undefined): boolean {
    if (top === undefined || trimmed === '') {
      return false
    }

    const isItem: boolean = SEQUENCE_ITEM.test(trimmed)
    const isText: boolean = trimmed.startsWith(COMMENT) === false && KEY.test(trimmed) === false
    const startsValue: boolean = (isItem && indent >= top.indent) || (isText && indent > top.indent)
    if (top.leaf === false && top.node.children === undefined && startsValue === true) {
      top.leaf = true
      top.sequence = isItem
    }
    if (top.leaf === false) {
      return false
    }

    return indent > top.indent || (top.sequence && isItem && indent === top.indent)
  }

  /**
   * Whether a line holds nothing to read: empty, a comment, or the start of the first document.
   *
   * @param {string} trimmed The line without indentation.
   * @param {Locale.Node[]} roots The top-level keys found so far.
   *
   * @private
   */
  private isSkipped(trimmed: string, roots: Locale.Node[]): boolean {
    return (
      trimmed === '' ||
      trimmed.startsWith(COMMENT) ||
      (trimmed === DOCUMENT_START && roots.length === 0)
    )
  }

  /**
   * The value behind a key on its own line, without a comment; empty when there is none.
   *
   * @param {RegExpExecArray | null} key The match of a key line.
   *
   * @private
   */
  private value(key: RegExpExecArray | null): string {
    const value: string = (key?.[4] ?? '').trim()

    return value.startsWith(COMMENT) ? '' : value
  }

  /**
   * The key of a matched line, without its quotes and escapes.
   *
   * @param {RegExpExecArray} key The match of a key line.
   *
   * @private
   */
  private name(key: RegExpExecArray): string {
    if (key[1] !== undefined) {
      return key[1].replace(/\\(.)/g, '$1')
    }
    if (key[2] !== undefined) {
      return key[2].replaceAll("''", "'")
    }

    return (key[3] as string).trim()
  }

  /**
   * Let every open key end where this line ends.
   *
   * @param {Open[]} open The open keys, outermost first.
   * @param {number} end Position behind the line.
   *
   * @private
   */
  private extend(open: Open[], end: number): void {
    for (const entry of open) {
      entry.node.end = end
    }
  }

  /**
   * The keys beneath the language key, when the file has one: a single top-level key that is
   * also a part of the file name (`en.yml`, `models.en.yml`) or the name of its directory.
   *
   * @param {Locale.Node[]} roots The top-level keys.
   * @param {string} path Path of the file.
   *
   * @private
   */
  private withoutLanguage(roots: Locale.Node[], path: string): Locale.Node[] {
    const names: string[] = [basename(dirname(path)), ...basename(path).split('.')]
    const root: Locale.Node | undefined = roots[0]
    if (roots.length === 1 && root !== undefined && names.includes(root.key) === true) {
      return root.children ?? []
    }

    return roots
  }
}

const yamlScanner: YamlScanner = new YamlScanner()

export default yamlScanner
