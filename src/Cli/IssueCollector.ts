import type { Cli } from '@@types/Cli'
import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import Deleatur from '@/Deleatur'

// An origin is a path, with the line behind it when the parser gave one.
const ORIGIN: RegExp = /^(.+?)(?::(\d+))?$/s

class IssueCollector {
  /**
   * The findings that have a place in a file: an error for every key the source locale lacks, a
   * warning for every stale entry and for every key that can be removed, and an error for every
   * translation whose placeholders differ.
   *
   * @param {DeleaturTypes.Report} report The report of an analysis.
   * @param {DeleaturTypes.Place[]} places Where the keys stand that can be removed.
   * @param {DeleaturTypes.Mismatch[]} mismatched The translations whose placeholders differ.
   *
   * @public
   */
  public collect(
    report: DeleaturTypes.Report,
    places: DeleaturTypes.Place[],
    mismatched: DeleaturTypes.Mismatch[] = [],
  ): Cli.Issue[] {
    return [
      ...report.missing.map((row: DeleaturTypes.MissingKey): Cli.Issue => ({
        kind: 'missing',
        level: 'error',
        title: 'Missing translation key',
        message: `The code uses the key "${row.key}", which the source locale lacks.`,
        ...this.place(row.origin),
      })),
      ...report.stale.map((row: DeleaturTypes.StaleEntry): Cli.Issue => ({
        kind: 'stale',
        level: 'warning',
        title: 'Stale translation key entry',
        message: `The entry "${row.entry}" matches no key.`,
        ...this.place(row.origin),
      })),
      ...places.map((place: DeleaturTypes.Place): Cli.Issue => ({
        kind: place.kind,
        level: 'warning',
        title:
          place.kind === 'unused' ? 'Unused translation key' : 'Translation key without a source',
        message:
          place.kind === 'unused'
            ? `No code uses the key "${place.key}".`
            : `The source locale lacks the key "${place.key}".`,
        file: place.file,
        line: place.line,
      })),
      ...mismatched.map((row: DeleaturTypes.Mismatch): Cli.Issue => ({
        kind: 'mismatch',
        level: 'error',
        title: 'Placeholders differ from the source',
        message: `The translation of "${row.key}" has ${this.list(row.translation)}, the source has ${this.list(row.source)}.`,
        file: row.file,
        ...(row.line === undefined ? {} : { line: row.line }),
      })),
    ]
  }

  /**
   * Placeholders as words in a sentence.
   *
   * @param {string[]} placeholders The placeholders of a text.
   *
   * @private
   */
  private list(placeholders: string[]): string {
    return placeholders.length === 0 ? 'no placeholders' : placeholders.join(' ')
  }

  /**
   * The file and the line that an origin names; nothing for an entry of the configuration.
   *
   * @param {string} origin Where something was found: `path`, `path:line` or the configuration.
   *
   * @private
   */
  private place(origin: string): { file?: string; line?: number } {
    if (origin === Deleatur.CONFIGURATION_ORIGIN) {
      return {}
    }

    const parts: RegExpExecArray = ORIGIN.exec(origin) as RegExpExecArray

    return {
      file: parts[1] as string,
      ...(parts[2] === undefined ? {} : { line: Number(parts[2]) }),
    }
  }
}

const issueCollector: IssueCollector = new IssueCollector()

export default issueCollector
