import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'
import { readFileSync } from 'node:fs'

/**
 * The keys that could be removed at one moment, kept in a file. A check with a baseline fails
 * on the keys that came after it only, so a project can turn the check on before it is clean.
 */
export default class Baseline {
  private readonly entries: ReadonlySet<string>

  /**
   * Create a baseline of the given entries.
   *
   * @param {string[]} entries Unused keys, and keys without a source as `file: key`.
   *
   * @public
   */
  public static create(entries: string[]): Baseline {
    return new Baseline(entries)
  }

  /**
   * Read a baseline file.
   *
   * @param {string} path Absolute path of the file.
   *
   * @throws {DeleaturError} BASELINE_INVALID when the file is missing or is not a list of keys.
   *
   * @public
   */
  public static read(path: string): Baseline {
    let entries: unknown
    try {
      entries = JSON.parse(readFileSync(path, 'utf-8'))
    } catch (error) {
      throw Baseline.invalid(path, error instanceof Error ? error.message : String(error))
    }
    if (
      Array.isArray(entries) === false ||
      entries.some((entry: unknown): boolean => typeof entry !== 'string')
    ) {
      throw Baseline.invalid(path, 'it must hold a JSON list of keys')
    }

    return new Baseline(entries as string[])
  }

  /**
   * The content of a baseline file for a report: every key that can be removed, sorted.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   *
   * @public
   */
  public static of(report: Deleatur.Report): string {
    return `${JSON.stringify(Baseline.entriesOf(report).sort(), null, 2)}\n`
  }

  /**
   * The keys of a report that can be removed: the unused keys as they are, and the keys without
   * a source with the locale file that has them.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   *
   * @private
   */
  private static entriesOf(report: Deleatur.Report): string[] {
    return [
      ...report.unused,
      ...report.orphans.flatMap((row: Deleatur.Orphaned): string[] =>
        row.keys.map((key: string): string => `${row.file}: ${key}`),
      ),
    ]
  }

  /**
   * An error that says why a baseline file cannot be used.
   *
   * @param {string} path Absolute path of the file.
   * @param {string} reason What is wrong with it.
   *
   * @private
   */
  private static invalid(path: string, reason: string): DeleaturError {
    return new DeleaturError(
      'BASELINE_INVALID',
      `Cannot use the baseline ${path}: ${reason}.`,
      'Write one with "deleatur --write-baseline <path>".',
    )
  }

  /**
   * Store the entries.
   *
   * @param {string[]} entries Unused keys, and keys without a source as `file: key`.
   *
   * @public
   */
  public constructor(entries: string[]) {
    this.entries = new Set(entries)
  }

  /**
   * The keys of a report that can be removed and that the baseline does not hold.
   *
   * @param {Deleatur.Report} report The report of an analysis.
   *
   * @public
   */
  public newIn(report: Deleatur.Report): string[] {
    return Baseline.entriesOf(report).filter(
      (entry: string): boolean => this.entries.has(entry) === false,
    )
  }
}
