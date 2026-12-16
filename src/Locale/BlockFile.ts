import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import JsonDocument from '@/Locale/JsonDocument'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import { accessSync, constants, writeFileSync } from 'node:fs'

type Block = { start: number; end: number; document: JsonDocument }

// An i18n block with its attributes and its content.
const BLOCK: RegExp = /<i18n\b([^>]*)>([\s\S]*?)<\/i18n>/g
// A block that deleatur does not read: its messages are in another file, it holds one language
// only, or it is written in another format than JSON.
const UNSUPPORTED: RegExp = /\b(?:src|locale)\s*=|\blang\s*=\s*(?!["']?json\b)/
const CLOSING_TAG: string = '</i18n>'
const SURROUNDING_SPACE: RegExp = /^(\s*)([\s\S]*?)(\s*)$/
const NOT_A_LINE_BREAK: RegExp = /[^\n\r]/g

/**
 * A Vue component with messages of its own in `<i18n>` blocks: JSON with one object per
 * language. Removing a key takes it out of every language of every block; the rest of the
 * component stays as it was written.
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
   * @throws {DeleaturError} LOCALE_INVALID when a block does not hold a JSON object.
   *
   * @public
   */
  public static create(path: string, name: string, content: string): BlockFile {
    return new BlockFile(path, name, content)
  }

  /**
   * Parse every block that holds JSON for all its languages.
   *
   * @param {string} path Absolute path of the component.
   * @param {string} name Path of the component in the project, as reports name it.
   * @param {string} content The content of the component.
   *
   * @throws {DeleaturError} LOCALE_INVALID when a block does not hold a JSON object.
   *
   * @public
   */
  public constructor(path: string, name: string, content: string) {
    this.path = path
    this.name = name
    this.content = content
    this.blocks = [...content.matchAll(BLOCK)]
      .filter((match: RegExpExecArray): boolean => UNSUPPORTED.test(match[1] as string) === false)
      .map((match: RegExpExecArray): Block => this.block(match))
  }

  /**
   * Whether the component has a block that deleatur reads.
   *
   * @public
   */
  public hasBlocks(): boolean {
    return this.blocks.length > 0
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
      const messages: unknown = block.document.tree[language]

      return KeyCatalogue.isPlainObject(messages) === true ? [messages] : []
    })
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
          Object.keys(block.document.tree).map((language: string): string => `${language}.${key}`),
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
        `Start the JSON of the block at the beginning of a line. ${obstacle}`,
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
   * The JSON of one block, with where it stands in the component, without the space around it.
   *
   * @param {RegExpExecArray} match A block as found in the component.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the block does not hold a JSON object.
   *
   * @private
   */
  private block(match: RegExpExecArray): Block {
    const parts: RegExpExecArray = SURROUNDING_SPACE.exec(match[2] as string) as RegExpExecArray
    const json: string = parts[2] as string
    const end: number =
      match.index + match[0].length - CLOSING_TAG.length - (parts[3] as string).length
    try {
      return { start: end - json.length, end, document: JsonDocument.create(json) }
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw new DeleaturError(
        'LOCALE_INVALID',
        `The i18n block of ${this.path} cannot be read: ${reason}`,
        'Write the block as JSON, with one object per language.',
      )
    }
  }
}
