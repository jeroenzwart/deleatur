import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import JsonDocument from '@/Locale/JsonDocument'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import SpanDocument from '@/Locale/SpanDocument'
import YamlScanner from '@/Locale/YamlScanner'
import LineLocator from '@/Source/LineLocator'
import { accessSync, constants, writeFileSync } from 'node:fs'

/**
 * One block: where its messages stand in the component, and the one language they are in when
 * the block names it. Without that, the block holds one object per language.
 */
type Block = { start: number; end: number; document: Locale.Document; language?: string }

// An i18n block with its attributes and its content.
const BLOCK: RegExp = /<i18n\b([^>]*)>([\s\S]*?)<\/i18n>/g
const CLOSING_TAG: string = '</i18n>'
// A block whose messages are in another file is not read.
const EXTERNAL: RegExp = /\bsrc\s*=/
const FORMAT: RegExp = /\blang\s*=\s*["']?([\w-]+)/
const LANGUAGE: RegExp = /\blocale\s*=\s*["']?([\w-]+)/
const YAML: string[] = ['yaml', 'yml']
const SURROUNDING_SPACE: RegExp = /^(\s*)([\s\S]*?)(\s*)$/
const NOT_A_LINE_BREAK: RegExp = /[^\n\r]/g

/**
 * A Vue component with messages of its own in `<i18n>` blocks, in JSON or YAML: one block with
 * an object per language, or a block per language. Removing a key takes it out of every
 * language; the rest of the component stays as it was written.
 */
export default class BlockFile implements Locale.Removable {
  public readonly path: string
  public readonly name: string
  private readonly content: string
  private readonly blocks: Block[]
  private removed: number = 0

  /**
   * Read the i18n blocks of a component.
   *
   * @param {string} path Absolute path of the component.
   * @param {string} name Path of the component in the project, as reports name it.
   * @param {string} content The content of the component.
   *
   * @throws {DeleaturError} LOCALE_INVALID when a block cannot be read.
   *
   * @public
   */
  public static create(path: string, name: string, content: string): BlockFile {
    return new BlockFile(path, name, content)
  }

  /**
   * Parse every block that holds its messages in JSON or YAML.
   *
   * @param {string} path Absolute path of the component.
   * @param {string} name Path of the component in the project, as reports name it.
   * @param {string} content The content of the component.
   *
   * @throws {DeleaturError} LOCALE_INVALID when a block cannot be read.
   *
   * @public
   */
  public constructor(path: string, name: string, content: string) {
    this.path = path
    this.name = name
    this.content = content
    this.blocks = [...content.matchAll(BLOCK)].flatMap((match: RegExpExecArray): Block[] =>
      this.block(match),
    )
  }

  /**
   * The languages the blocks have messages in.
   *
   * @public
   */
  public languages(): string[] {
    return [...new Set(this.blocks.flatMap((block: Block): string[] => this.languagesOf(block)))]
  }

  /**
   * The messages of one language, per block that has that language.
   *
   * @param {string} language The language, as the blocks name it.
   *
   * @public
   */
  public messages(language: string): Locale.Tree[] {
    return this.blocks.flatMap((block: Block): Locale.Tree[] => {
      if (block.language !== undefined) {
        return block.language === language ? [block.document.tree] : []
      }

      const messages: unknown = block.document.tree[language]
      if (KeyCatalogue.isPlainObject(messages) === true) {
        return [messages]
      }

      // A document that is edited as text knows its keys by their path only.
      const prefix: string = `${language}.`
      const keys: string[] = Object.keys(block.document.tree).filter((key: string): boolean =>
        key.startsWith(prefix),
      )

      return keys.length === 0
        ? []
        : [
            Object.fromEntries(
              keys.map((key: string): [string, boolean] => [key.slice(prefix.length), true]),
            ),
          ]
    })
  }

  /**
   * The 1-based line a key stands on in the component, for one language; undefined without it.
   *
   * @param {string} key A complete key.
   * @param {string} language The language to look in.
   *
   * @public
   */
  public lineOf(key: string, language: string): number | undefined {
    for (const block of this.blocks) {
      const line: number | undefined = block.document.lineOf(this.pathOf(block, key, language))
      if (line !== undefined && (block.language ?? language) === language) {
        return LineLocator.lineAt(this.content, block.start) + line - 1
      }
    }

    return undefined
  }

  /**
   * The content of the component with its blocks blanked, line for line: a message is not a
   * use of its own key.
   *
   * @public
   */
  public withoutBlocks(): string {
    return this.blocks.reduce(
      (content: string, block: Block): string =>
        `${content.slice(0, block.start)}${content
          .slice(block.start, block.end)
          .replace(NOT_A_LINE_BREAK, ' ')}${content.slice(block.end)}`,
      this.content,
    )
  }

  /**
   * Remove the keys from every language of every block and return how many keys were removed.
   *
   * @param {Iterable<string>} keys Keys to remove.
   *
   * @public
   */
  public remove(keys: Iterable<string>): number {
    let removed: number = 0
    for (const key of keys) {
      const counts: number[] = this.blocks.map((block: Block): number =>
        block.document.remove(
          this.languagesOf(block).map((language: string): string =>
            this.pathOf(block, key, language),
          ),
        ),
      )
      if (counts.some((count: number): boolean => count > 0) === true) {
        removed++
      }
    }
    this.removed += removed

    return removed
  }

  /**
   * Make sure the component can be written back without changing anything but the removed keys.
   *
   * @throws {DeleaturError} LOCALE_LAYOUT_UNSUPPORTED when the layout of a block cannot be reproduced.
   * @throws {DeleaturError} LOCALE_UNWRITABLE when the file may not be written to.
   *
   * @public
   */
  public assertWritable(): void {
    try {
      accessSync(this.path, constants.W_OK)
    } catch {
      throw new DeleaturError('LOCALE_UNWRITABLE', `Cannot write to the component ${this.path}.`)
    }

    const obstacle: string | undefined = this.blocks
      .map((block: Block): string | undefined => block.document.obstacle())
      .find((hint: string | undefined): boolean => hint !== undefined)
    if (obstacle !== undefined) {
      throw new DeleaturError(
        'LOCALE_LAYOUT_UNSUPPORTED',
        `Cannot rewrite an i18n block of ${this.path} without changing its layout.`,
        `Start the messages of the block at the beginning of a line. ${obstacle}`,
      )
    }
  }

  /**
   * Write the component back when something was removed; returns whether it wrote.
   *
   * @throws {DeleaturError} LOCALE_LAYOUT_UNSUPPORTED when the layout of a block cannot be reproduced.
   *
   * @public
   */
  public write(): boolean {
    if (this.removed === 0) {
      return false
    }

    this.assertWritable()
    writeFileSync(
      this.path,
      this.blocks.reduceRight(
        (content: string, block: Block): string =>
          `${content.slice(0, block.start)}${block.document.serialise()}${content.slice(block.end)}`,
        this.content,
      ),
    )

    return true
  }

  /**
   * The languages one block has messages in.
   *
   * @param {Block} block A block of the component.
   *
   * @private
   */
  private languagesOf(block: Block): string[] {
    if (block.language !== undefined) {
      return [block.language]
    }

    return [
      ...new Set(
        Object.entries(block.document.tree).map(([key, value]: [string, unknown]): string =>
          KeyCatalogue.isPlainObject(value) === true ? key : (key.split('.')[0] as string),
        ),
      ),
    ]
  }

  /**
   * How the document of a block names a key of one language.
   *
   * @param {Block} block A block of the component.
   * @param {string} key A complete key.
   * @param {string} language The language of the key.
   *
   * @private
   */
  private pathOf(block: Block, key: string, language: string): string {
    return block.language === undefined ? `${language}.${key}` : key
  }

  /**
   * The messages of one block, with where they stand in the component. Nothing for a block
   * that loads its messages from a file or holds them in a format deleatur does not read.
   *
   * @param {RegExpExecArray} match A block as found in the component.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the block cannot be read.
   *
   * @private
   */
  private block(match: RegExpExecArray): Block[] {
    const attributes: string = match[1] as string
    const format: string = FORMAT.exec(attributes)?.[1]?.toLowerCase() ?? 'json'
    const isYaml: boolean = YAML.includes(format)
    if (EXTERNAL.test(attributes) === true || (isYaml === false && format !== 'json')) {
      return []
    }

    // JSON is written back as a whole, without the space around it; YAML is cut line by line.
    const parts: RegExpExecArray = SURROUNDING_SPACE.exec(match[2] as string) as RegExpExecArray
    const margin: number = isYaml ? 0 : (parts[3] as string).length
    const text: string = isYaml ? (match[2] as string) : (parts[2] as string)
    const end: number = match.index + match[0].length - CLOSING_TAG.length - margin
    const language: string | undefined = LANGUAGE.exec(attributes)?.[1]
    try {
      return [
        {
          start: end - text.length,
          end,
          document: isYaml
            ? SpanDocument.create(text, this.path, YamlScanner)
            : JsonDocument.create(text),
          ...(language === undefined ? {} : { language }),
        },
      ]
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw new DeleaturError(
        'LOCALE_INVALID',
        `The i18n block of ${this.path} cannot be read: ${reason}`,
        'Write the block as JSON or YAML, with one object per language or a locale attribute.',
      )
    }
  }
}
