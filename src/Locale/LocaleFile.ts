import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import JsonDocument from '@/Locale/JsonDocument'
import ModuleScanner from '@/Locale/ModuleScanner'
import PoScanner from '@/Locale/PoScanner'
import SpanDocument from '@/Locale/SpanDocument'
import XliffScanner from '@/Locale/XliffScanner'
import YamlScanner from '@/Locale/YamlScanner'
import { accessSync, constants, readFileSync, writeFileSync } from 'node:fs'
import { extname, relative, sep } from 'node:path'

const BYTE_ORDER_MARK: string = '﻿'
const JSON_EXTENSION: string = '.json'
const SCANNERS: Record<string, Locale.Scanner> = {
  '.yml': YamlScanner,
  '.yaml': YamlScanner,
  '.po': PoScanner,
  '.xlf': XliffScanner,
  '.xliff': XliffScanner,
  '.ts': ModuleScanner,
  '.mts': ModuleScanner,
  '.cts': ModuleScanner,
  '.js': ModuleScanner,
  '.mjs': ModuleScanner,
  '.cjs': ModuleScanner,
}

export default class LocaleFile {
  public readonly path: string
  public readonly tree: Locale.Tree
  private readonly document: Locale.Document
  private readonly byteOrderMark: string
  private removed: number = 0

  /**
   * Whether deleatur can read a locale file with this name.
   *
   * @param {string} name Name or path of a file.
   *
   * @public
   */
  public static supports(name: string): boolean {
    const extension: string = extname(name).toLowerCase()

    return extension === JSON_EXTENSION || Object.hasOwn(SCANNERS, extension)
  }

  /**
   * Read and parse a locale file.
   *
   * @param {string} path Absolute path of the file.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE for a missing file or content that cannot be parsed.
   * @throws {DeleaturError} LOCALE_INVALID when the file does not hold translations deleatur can read.
   *
   * @public
   */
  public static read(path: string): LocaleFile {
    let text: string
    try {
      text = readFileSync(path, 'utf-8')
    } catch (error) {
      throw LocaleFile.unreadable(path, error)
    }

    return new LocaleFile(path, text)
  }

  /**
   * An error that says why a locale file cannot be read.
   *
   * @param {string} path Absolute path of the file.
   * @param {unknown} error What went wrong.
   *
   * @private
   */
  private static unreadable(path: string, error: unknown): DeleaturError {
    const reason: string = error instanceof Error ? error.message : String(error)

    return new DeleaturError('LOCALE_UNREADABLE', `Cannot read the locale file ${path}: ${reason}`)
  }

  /**
   * Parse the content in the format the file name asks for.
   *
   * @param {string} path Absolute path of the file.
   * @param {string} text The file content as read.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the content cannot be parsed.
   * @throws {DeleaturError} LOCALE_INVALID when the file does not hold translations deleatur can read.
   *
   * @public
   */
  public constructor(path: string, text: string) {
    this.path = path
    this.byteOrderMark = text.startsWith(BYTE_ORDER_MARK) ? BYTE_ORDER_MARK : ''
    this.document = this.parse(text.slice(this.byteOrderMark.length))
    this.tree = this.document.tree
  }

  /**
   * The name of the file in reports: its path inside the locale directory, with `/` separators.
   *
   * @param {string} directory Absolute path of the locale directory.
   *
   * @public
   */
  public nameIn(directory: string): string {
    return relative(directory, this.path).split(sep).join('/')
  }

  /**
   * The 1-based line a key stands on, in the file as it was read; undefined without that key.
   *
   * @param {string} key A complete key.
   *
   * @public
   */
  public lineOf(key: string): number | undefined {
    return this.document.lineOf(key)
  }

  /**
   * Remove the keys this file has and return how many were removed. A parent that ends up empty
   * is removed too.
   *
   * @param {Iterable<string>} keys Keys to remove.
   *
   * @public
   */
  public remove(keys: Iterable<string>): number {
    const removed: number = this.document.remove(keys)
    this.removed += removed

    return removed
  }

  /**
   * Make sure the file can be written back without changing anything but the removed keys.
   *
   * @throws {DeleaturError} LOCALE_LAYOUT_UNSUPPORTED when the layout cannot be reproduced.
   * @throws {DeleaturError} LOCALE_UNWRITABLE when the file may not be written to.
   *
   * @public
   */
  public assertWritable(): void {
    try {
      accessSync(this.path, constants.W_OK)
    } catch {
      throw new DeleaturError('LOCALE_UNWRITABLE', `Cannot write to the locale file ${this.path}.`)
    }

    const obstacle: string | undefined = this.document.obstacle()
    if (obstacle !== undefined) {
      throw new DeleaturError(
        'LOCALE_LAYOUT_UNSUPPORTED',
        `Cannot rewrite the locale file ${this.path} without changing its layout.`,
        obstacle,
      )
    }
  }

  /**
   * Write the file back when something was removed; returns whether it wrote.
   *
   * @throws {DeleaturError} LOCALE_LAYOUT_UNSUPPORTED when the layout cannot be reproduced.
   *
   * @public
   */
  public write(): boolean {
    if (this.removed === 0) {
      return false
    }

    this.assertWritable()
    writeFileSync(this.path, `${this.byteOrderMark}${this.document.serialise()}`)

    return true
  }

  /**
   * The document for the content, in the format of the file.
   *
   * @param {string} text The file content, without a byte order mark.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the content cannot be parsed.
   * @throws {DeleaturError} LOCALE_INVALID when the file does not hold translations deleatur can read.
   *
   * @private
   */
  private parse(text: string): Locale.Document {
    const scanner: Locale.Scanner | undefined = SCANNERS[extname(this.path).toLowerCase()]
    try {
      return scanner === undefined
        ? JsonDocument.create(text)
        : SpanDocument.create(text, this.path, scanner)
    } catch (error) {
      if (error instanceof DeleaturError) {
        throw new DeleaturError(
          error.code,
          `The locale file ${this.path} ${error.message}`,
          error.hint,
        )
      }

      throw LocaleFile.unreadable(this.path, error)
    }
  }
}
