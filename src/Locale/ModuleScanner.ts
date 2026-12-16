import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'

type Level = { nodes: Locale.Node[]; open: boolean; end: number }
type Key = { name: string; end: number }

const DEFAULT_OBJECT: RegExp = /(?:export\s+default|module\.exports\s*=)\s*\{/
const DEFAULT_NAME: RegExp = /export\s+default\s+([A-Za-z_$][\w$]*)/
const KEY: RegExp = /(?:(['"])((?:(?!\1)[^\\\n]|\\.)*)\1|([A-Za-z_$][\w$]*|\d+))/y
const IGNORED: RegExp = /(?:\s+|,|\/\/.*|\/\*[\s\S]*?\*\/)*/y
const COMMENT: RegExp = /\/\/.*|\/\*[\s\S]*?\*\//y
const LITERAL: RegExp = /(?:['"`\d[(-]|(?:function|async|true|false|null)\b|[A-Za-z_$][\w$]*\s*=>)/y
const OPENING: string = '([{'
const CLOSING: string = ')]}'
const ENDING: string = ',}'
const QUOTES: string = '\'"`'

/**
 * Finds the keys of a locale file that is a JavaScript or TypeScript module with an object
 * literal as its default export. A property whose value is a string, a number, a list or a
 * function is a key; a property whose value is an object literal holds more keys. Anything
 * else in an object (a spread, a variable, a call) is left alone, and so is that object.
 */
class ModuleScanner implements Locale.Scanner {
  public readonly hint: string =
    'Write the translations as one object literal that is the default export, and every property as `key: value`.'

  /**
   * @inheritDoc
   *
   * @throws {DeleaturError} LOCALE_INVALID when the default export is not an object literal.
   *
   * @public
   */
  public scan(text: string): Locale.Node[] {
    const start: number | undefined = this.objectStart(text)
    if (start === undefined) {
      throw new DeleaturError(
        'LOCALE_INVALID',
        'must export an object literal as its default.',
        this.hint,
      )
    }

    return this.level(text, start).nodes
  }

  /**
   * The position behind the opening brace of the exported object: the object that is exported
   * itself, or the one a default-exported constant is declared with.
   *
   * @param {string} text The module.
   *
   * @private
   */
  private objectStart(text: string): number | undefined {
    const direct: RegExpExecArray | null = DEFAULT_OBJECT.exec(text)
    if (direct !== null) {
      return direct.index + direct[0].length
    }

    const name: string | undefined = DEFAULT_NAME.exec(text)?.[1]
    if (name === undefined) {
      return undefined
    }

    const declaration: RegExpExecArray | null = new RegExp(
      String.raw`(?:const|let|var)\s+${name.replaceAll('$', String.raw`\$`)}\b[^=]*=\s*\{`,
    ).exec(text)

    return declaration === null ? undefined : declaration.index + declaration[0].length
  }

  /**
   * The properties of one object literal.
   *
   * @param {string} text The module.
   * @param {number} start Position behind the opening brace.
   *
   * @private
   */
  private level(text: string, start: number): Level {
    const level: Level = { nodes: [], open: false, end: text.length }
    let position: number = this.skipIgnored(text, start)

    while (position < text.length && text[position] !== '}') {
      const key: Key | undefined = this.key(text, position)
      const valueStart: number = key === undefined ? position : this.skipIgnored(text, key.end + 1)
      const child: Level | undefined =
        key !== undefined && text[valueStart] === '{' ? this.level(text, valueStart + 1) : undefined
      const valueEnd: number = this.expressionEnd(text, child?.end ?? valueStart)
      const node: Locale.Node | undefined = this.node(text, position, key, valueStart, valueEnd)
      if (node === undefined) {
        level.open = true
      } else {
        level.nodes.push({
          ...node,
          ...(child === undefined ? {} : { children: child.nodes, open: child.open }),
        })
      }
      position = this.skipIgnored(text, valueEnd)
    }
    level.end = Math.min(position + 1, text.length)

    return level
  }

  /**
   * The node of a property, from its key to the comma behind its value; undefined when the
   * property is not `key: value` with a value that deleatur can tell apart.
   *
   * @param {string} text The module.
   * @param {number} start Position of the key.
   * @param {Key | undefined} key The key, when the property starts with one and a colon.
   * @param {number} valueStart Position of the value.
   * @param {number} valueEnd Position of the comma or closing brace behind the value.
   *
   * @private
   */
  private node(
    text: string,
    start: number,
    key: Key | undefined,
    valueStart: number,
    valueEnd: number,
  ): Locale.Node | undefined {
    LITERAL.lastIndex = valueStart
    if (key === undefined || (text[valueStart] !== '{' && LITERAL.test(text) === false)) {
      return undefined
    }

    const end: number =
      text[valueEnd] === ',' ? valueEnd + 1 : text.slice(0, valueEnd).trimEnd().length

    return { key: key.name, start, end }
  }

  /**
   * The key at a position, when a colon follows it.
   *
   * @param {string} text The module.
   * @param {number} position Position where a property starts.
   *
   * @private
   */
  private key(text: string, position: number): Key | undefined {
    KEY.lastIndex = position
    const match: RegExpExecArray | null = KEY.exec(text)
    if (match === null) {
      return undefined
    }

    const end: number = this.skipIgnored(text, position + match[0].length)
    if (text[end] !== ':') {
      return undefined
    }

    return { name: match[3] ?? (match[2] as string).replace(/\\(.)/g, '$1'), end }
  }

  /**
   * The position of the comma or the closing brace that ends the expression at a position.
   *
   * @param {string} text The module.
   * @param {number} start Position inside the expression.
   *
   * @private
   */
  private expressionEnd(text: string, start: number): number {
    let depth: number = 0
    let position: number = start
    while (position < text.length) {
      const character: string = text[position] as string
      if (depth === 0 && ENDING.includes(character) === true) {
        return position
      }
      if (OPENING.includes(character) === true) {
        depth++
      } else if (CLOSING.includes(character) === true) {
        depth = Math.max(depth - 1, 0)
      }
      position = this.skipToken(text, position)
    }

    return position
  }

  /**
   * The position behind the string, the comment or the single character at a position.
   *
   * @param {string} text The module.
   * @param {number} position Position of the token.
   *
   * @private
   */
  private skipToken(text: string, position: number): number {
    const character: string = text[position] as string
    if (QUOTES.includes(character) === true) {
      return this.stringEnd(text, position)
    }
    COMMENT.lastIndex = position

    return position + (COMMENT.exec(text)?.[0].length ?? 1)
  }

  /**
   * The position behind a string or template literal; an expression in a template is skipped.
   *
   * @param {string} text The module.
   * @param {number} start Position of the opening quote.
   *
   * @private
   */
  private stringEnd(text: string, start: number): number {
    const quote: string = text[start] as string
    let position: number = start + 1
    while (position < text.length && text[position] !== quote) {
      if (text[position] === '\\') {
        position += 2
      } else if (quote === '`' && text.startsWith('${', position) === true) {
        position = this.expressionEnd(text, position + 2) + 1
      } else {
        position++
      }
    }

    return position + 1
  }

  /**
   * The position behind the whitespace, commas and comments at a position.
   *
   * @param {string} text The module.
   * @param {number} position Position to start at.
   *
   * @private
   */
  private skipIgnored(text: string, position: number): number {
    IGNORED.lastIndex = position

    return position + (IGNORED.exec(text)?.[0].length ?? 0)
  }
}

const moduleScanner: ModuleScanner = new ModuleScanner()

export default moduleScanner
