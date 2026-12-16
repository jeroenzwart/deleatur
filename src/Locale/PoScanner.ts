import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'

type Block = { start: number; lines: string[] }

const MESSAGE_ID: string = 'msgid '
const QUOTE: string = '"'

/**
 * Finds the entries of a gettext PO file. The key of an entry is its `msgid`; an entry runs to
 * the next empty line. The header, the entry with an empty `msgid`, is not a key.
 */
class PoScanner implements Locale.Scanner {
  public readonly hint: string =
    'Keep every entry together, with an empty line between entries, and write every string between double quotes.'

  /**
   * @inheritDoc
   *
   * @throws {DeleaturError} LOCALE_INVALID when a `msgid` is not a quoted string.
   *
   * @public
   */
  public scan(text: string): Locale.Node[] {
    const nodes: Locale.Node[] = []
    let block: Block | undefined
    let offset: number = 0

    // One more empty line, so that the last entry is closed like the others.
    for (const raw of [...text.split('\n'), '']) {
      const start: number = offset
      offset += raw.length + 1
      const line: string = raw.trim()
      if (line !== '') {
        block ??= { start, lines: [] }
        block.lines.push(line)
        continue
      }

      const key: string | undefined = block === undefined ? undefined : this.key(block.lines)
      if (block !== undefined && key !== undefined) {
        nodes.push({ key, start: block.start, end: Math.min(offset, text.length) })
      }
      block = undefined
    }

    return nodes
  }

  /**
   * The `msgid` of an entry, with the lines it continues on; undefined for the header and for
   * a block without a `msgid`, such as an obsolete entry.
   *
   * @param {string[]} lines The lines of the entry, trimmed.
   *
   * @throws {DeleaturError} LOCALE_INVALID when the `msgid` is not a quoted string, or when the
   * block holds a second entry: removing the first would take the second with it.
   *
   * @private
   */
  private key(lines: string[]): string | undefined {
    const first: number = lines.findIndex((line: string): boolean => line.startsWith(MESSAGE_ID))
    if (first === -1) {
      return undefined
    }
    if (
      lines.some(
        (line: string, index: number): boolean => index > first && line.startsWith(MESSAGE_ID),
      )
    ) {
      throw new DeleaturError(
        'LOCALE_INVALID',
        `has entries without an empty line between them, at msgid ${lines[first]?.slice(MESSAGE_ID.length)}.`,
        this.hint,
      )
    }

    let key: string = this.text((lines[first] as string).slice(MESSAGE_ID.length))
    for (let index: number = first + 1; lines[index]?.startsWith(QUOTE) === true; index++) {
      key += this.text(lines[index] as string)
    }

    return key === '' ? undefined : key
  }

  /**
   * The text of a quoted PO string.
   *
   * @param {string} quoted The string with its quotes.
   *
   * @throws {DeleaturError} LOCALE_INVALID when it is not a quoted string.
   *
   * @private
   */
  private text(quoted: string): string {
    try {
      return String(JSON.parse(quoted.trim()))
    } catch {
      throw new DeleaturError(
        'LOCALE_INVALID',
        `has a msgid that deleatur cannot read: ${quoted}`,
        this.hint,
      )
    }
  }
}

const poScanner: PoScanner = new PoScanner()

export default poScanner
