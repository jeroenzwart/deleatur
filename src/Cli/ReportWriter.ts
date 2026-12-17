import type { Cli } from '@@types/Cli'
import type { Deleatur } from '@@types/Deleatur'

const INDENTATION: string = '  '
const ADVICE: string = 'Run "deleatur --write" to remove the unused keys from every locale file.'

class ReportWriter {
  /**
   * Render a report as text. Sections without rows are left out. With prune results, the advice
   * to run `--write` makes way for one line per file that lost keys.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   * @param {Deleatur.PruneResult[]} results What was removed, when `--write` or `--dry-run` ran.
   * @param {boolean} dryRun Whether the results are of a dry run.
   * @param {Cli.Extras} extras What the report holds on top of the analysis.
   *
   * @public
   */
  public write(
    report: Deleatur.Report,
    results?: Deleatur.PruneResult[],
    dryRun: boolean = false,
    extras: Cli.Extras = {},
  ): string {
    const sections: string[][] = [
      [this.summary(report)],
      this.section(
        'Unused keys',
        report.unused.map((key: string): string[] => {
          const day: string | undefined = extras.lastUsed?.get(key)

          return [key, day === undefined ? '' : `last in the code on ${day}`]
        }),
      ),
      this.section(
        'Patterns protecting keys that are not written out',
        report.patterns.map((row: Deleatur.PatternReport): string[] => [
          String(row.protects).padStart(this.widestCount(report.patterns)),
          row.pattern,
          row.origin,
        ]),
      ),
      this.section(
        'Calls whose key cannot be read',
        (extras.blind ?? []).map((row: Deleatur.BlindSpot): string[] => [row.call, row.origin]),
      ),
      this.section(
        'Stale i18n-keep and ignore entries',
        report.stale.map((row: Deleatur.StaleEntry): string[] => [row.entry, row.origin]),
      ),
      this.section(
        'Keys the code uses that the source locale lacks',
        report.missing.map((row: Deleatur.MissingKey): string[] => [row.key, row.origin]),
      ),
      this.section(
        'Keys missing from other locale files',
        report.untranslated.map((row: Deleatur.Untranslated): string[] => [
          String(row.keys.length),
          row.file,
        ]),
      ),
      this.section(
        'Keys that only another locale file has',
        report.orphans.map((row: Deleatur.Orphaned): string[] => [
          String(row.keys.length),
          row.file,
        ]),
      ),
      this.section(
        'Translations whose placeholders differ from the source',
        (extras.mismatched ?? []).map((row: Deleatur.Mismatch): string[] => [
          row.file,
          row.key,
          this.list(row.translation),
          `instead of ${this.list(row.source)}`,
        ]),
      ),
      this.section(
        'Translations that are empty or the same as the source',
        (extras.untouched ?? []).map((row: Deleatur.Untouched): string[] => [
          String(row.keys.length),
          row.file,
        ]),
      ),
      this.section(
        'Keys with the same text',
        (extras.duplicates ?? []).map((row: Deleatur.Duplicate): string[] => [
          JSON.stringify(row.text),
          row.keys.join(', '),
        ]),
      ),
      this.closing(report, results, dryRun),
    ]

    return `${sections
      .filter((section: string[]): boolean => section.length > 0)
      .map((section: string[]): string => section.join('\n'))
      .join('\n\n')}\n`
  }

  /**
   * Render a report as JSON, for other tools. With prune results it also says what was removed.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   * @param {Deleatur.PruneResult[]} results What was removed, when `--write` or `--dry-run` ran.
   * @param {boolean} dryRun Whether the results are of a dry run.
   * @param {Cli.Extras} extras What the report holds on top of the analysis.
   *
   * @public
   */
  public json(
    report: Deleatur.Report,
    results?: Deleatur.PruneResult[],
    dryRun: boolean = false,
    extras: Cli.Extras = {},
  ): string {
    const output: Record<string, unknown> = {
      keys: report.keys,
      used: report.keys - report.unused.length,
      unused: report.unused,
      patterns: report.patterns,
      stale: report.stale,
      missing: report.missing,
      untranslated: report.untranslated,
      orphans: report.orphans,
      ...(extras.blind === undefined ? {} : { blind: extras.blind }),
      ...(extras.mismatched === undefined ? {} : { mismatched: extras.mismatched }),
      ...(extras.untouched === undefined ? {} : { untouched: extras.untouched }),
      ...(extras.duplicates === undefined ? {} : { duplicates: extras.duplicates }),
      ...(extras.lastUsed === undefined ? {} : { lastUsed: Object.fromEntries(extras.lastUsed) }),
      ...(results === undefined ? {} : { removed: results, dryRun }),
    }

    return `${JSON.stringify(output, null, 2)}\n`
  }

  /**
   * The line with the totals.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   *
   * @private
   */
  private summary(report: Deleatur.Report): string {
    const unused: number = report.unused.length

    return `${report.keys} keys, ${report.keys - unused} used, ${unused} unused`
  }

  /**
   * A title followed by its rows in aligned columns; nothing when there are no rows.
   *
   * @param {string} title The section title.
   * @param {string[][]} rows The cells of every row.
   *
   * @private
   */
  private section(title: string, rows: string[][]): string[] {
    if (rows.length === 0) {
      return []
    }

    const widths: number[] = (rows[0] as string[]).map((_cell: string, column: number): number =>
      Math.max(...rows.map((row: string[]): number => (row[column] as string).length)),
    )
    const lines: string[] = rows.map((row: string[]): string =>
      `${INDENTATION}${row
        .map((cell: string, column: number): string => cell.padEnd(widths[column] as number))
        .join(INDENTATION)}`.trimEnd(),
    )

    return [title, ...lines]
  }

  /**
   * Placeholders in one cell.
   *
   * @param {string[]} placeholders The placeholders of a text.
   *
   * @private
   */
  private list(placeholders: string[]): string {
    return placeholders.length === 0 ? 'nothing' : placeholders.join(' ')
  }

  /**
   * The width of the largest number of protected keys.
   *
   * @param {Deleatur.PatternReport[]} patterns The pattern rows.
   *
   * @private
   */
  private widestCount(patterns: Deleatur.PatternReport[]): number {
    return Math.max(
      ...patterns.map((row: Deleatur.PatternReport): number => String(row.protects).length),
    )
  }

  /**
   * What was removed, or how to remove what is unused.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   * @param {Deleatur.PruneResult[] | undefined} results What was removed, if anything was.
   * @param {boolean} dryRun Whether the results are of a dry run.
   *
   * @private
   */
  private closing(
    report: Deleatur.Report,
    results: Deleatur.PruneResult[] | undefined,
    dryRun: boolean,
  ): string[] {
    if (results !== undefined) {
      return results
        .filter((result: Deleatur.PruneResult): boolean => result.removed > 0)
        .map((result: Deleatur.PruneResult): string => {
          const noun: string = result.removed === 1 ? 'key' : 'keys'

          const verb: string = dryRun ? 'Would remove' : 'Removed'

          return `${verb} ${result.removed} ${noun} from ${result.file}`
        })
    }

    return report.unused.length === 0 && report.orphans.length === 0 ? [] : [ADVICE]
  }
}

const reportWriter: ReportWriter = new ReportWriter()

export default reportWriter
