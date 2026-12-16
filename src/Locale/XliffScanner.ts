import type { Locale } from '@@types/Locale'

// A unit of XLIFF 1.2 (`trans-unit`) or 2 (`unit`), from its opening tag to its closing tag. A
// unit that closes itself holds no text and is no key.
const UNIT: RegExp = /<(trans-unit|unit)\b([^>]*)(?<!\/)>[\s\S]*?<\/\1>/g
const ID: RegExp = /\bid=(["'])(.*?)\1/
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const ENTITY: RegExp = /&(amp|lt|gt|quot|apos);/g

/**
 * Finds the units of an XLIFF file. The key of a unit is its `id`. Only an id that the code
 * writes out can be judged: an id that a tool generates from the text is in no source file.
 */
class XliffScanner implements Locale.Scanner {
  public readonly hint: string =
    'Give every unit an id, and keep a unit from its opening tag to its closing tag out of comments.'

  /**
   * @inheritDoc
   *
   * @public
   */
  public scan(text: string): Locale.Node[] {
    return [...text.matchAll(UNIT)].flatMap((unit: RegExpExecArray): Locale.Node[] => {
      const id: string | undefined = ID.exec(unit[2] as string)?.[2]

      return id === undefined
        ? []
        : [{ key: this.decode(id), start: unit.index, end: unit.index + unit[0].length }]
    })
  }

  /**
   * The text of an attribute, with its entities read.
   *
   * @param {string} value The value as written.
   *
   * @private
   */
  private decode(value: string): string {
    return value.replace(
      ENTITY,
      (_entity: string, name: string): string => ENTITIES[name] as string,
    )
  }
}

const xliffScanner: XliffScanner = new XliffScanner()

export default xliffScanner
