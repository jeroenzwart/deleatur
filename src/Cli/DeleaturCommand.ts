import type { Cli } from '@@types/Cli'
import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import AnnotationWriter from '@/Cli/AnnotationWriter'
import ArgumentParser from '@/Cli/ArgumentParser'
import Baseline from '@/Cli/Baseline'
import CodeQualityWriter from '@/Cli/CodeQualityWriter'
import IssueCollector from '@/Cli/IssueCollector'
import ReportWriter from '@/Cli/ReportWriter'
import ConfigLoader from '@/Config/ConfigLoader'
import ConfigWriter from '@/Config/ConfigWriter'
import Deleatur from '@/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const USAGE: string = `Usage: deleatur [options]
       deleatur init

Reports the translation keys that no code uses. Changes nothing unless --write is given.
"deleatur init" writes a first deleatur.config.mjs for the project in the current directory.

Options:
  --write                   remove the unused keys from every locale file, and the keys only one has
  --dry-run                 show what --write would remove from each locale file, change nothing
  --check                   exit with 1 when keys remain to remove or the code uses a missing key
  --check-translations      --check, and exit with 1 when a translation lacks a key the code uses
                            or has other placeholders than its source
  --max-unused <n>          --check, but allow n keys to remain
  --baseline <path>         --check, but only on the keys that are not in the baseline file
  --write-baseline <path>   write the keys that remain to a baseline file
  --older-than <days>       with --write or --dry-run: remove only the unused keys that the
                            code last named at least that many days ago (uses git)
  --untouched               also report the translations that are empty or the same as the source
  --duplicates              also report the keys of the source locale with the same text
  --since                   also say since when the code no longer names an unused key (uses git)
  --json                    print the report as JSON
  --github                  also print the findings as GitHub Actions annotations
  --gitlab <path>           also write the findings as a GitLab Code Quality report
  --config <path>           configuration file (default: deleatur.config.mjs, .js or .cjs)
  --help                    show this help
`

const DAY: number = 24 * 60 * 60 * 1000
// A day is written as `2025-03-05`, so that days compare as texts.
const DAY_LENGTH: number = 10
// Later than any day: a key without a day is never old enough.
const UNKNOWN_DAY: string = '9999'

type Removals = Pick<DeleaturTypes.Report, 'unused' | 'orphans'>

export default class DeleaturCommand {
  private readonly argv: string[]
  private readonly workingDirectory: string

  /**
   * Create the command for the given arguments (without the executable and script).
   *
   * @param {string[]} argv Command-line arguments.
   * @param {string} workingDirectory Directory to look for the configuration file in.
   *
   * @public
   */
  public static create(argv: string[], workingDirectory: string = process.cwd()): DeleaturCommand {
    return new DeleaturCommand(argv, workingDirectory)
  }

  /**
   * Store the command-line arguments and the working directory.
   *
   * @param {string[]} argv Command-line arguments.
   * @param {string} workingDirectory Directory to look for the configuration file in.
   *
   * @public
   */
  public constructor(argv: string[], workingDirectory: string) {
    this.argv = argv
    this.workingDirectory = workingDirectory
  }

  /**
   * Run the command and return the process exit code: 0 on success, 1 on any error or when
   * `--check` finds something.
   *
   * @public
   */
  public async run(): Promise<number> {
    try {
      return await this.execute()
    } catch (error) {
      return this.reportError(error)
    }
  }

  /**
   * Parse the arguments, analyse the project, prune when asked (for real or as a dry run) and
   * print the report.
   *
   * @private
   */
  private async execute(): Promise<number> {
    const parsed: Cli.Arguments = ArgumentParser.parse(this.argv)
    if (parsed.help === true) {
      process.stdout.write(USAGE)

      return 0
    }
    if (parsed.init === true) {
      process.stdout.write(`${ConfigWriter.create(this.workingDirectory).write().join('\n')}\n`)

      return 0
    }

    const loaded: DeleaturTypes.LoadedConfig = await ConfigLoader.load(
      this.workingDirectory,
      parsed.config,
    )
    const deleatur: Deleatur = Deleatur.create(loaded.config, loaded.root)
    const report: DeleaturTypes.Report = deleatur.analyse()
    const prunes: boolean =
      (parsed.write === true || parsed.dryRun === true) && this.removable(report) > 0
    const lastUsed: Map<string, string> | undefined =
      parsed.since === true || parsed.olderThan !== undefined
        ? await deleatur.lastUsed(report.unused)
        : undefined
    const removals: Removals = this.removals(report, parsed.olderThan, lastUsed)
    const results: DeleaturTypes.PruneResult[] | undefined = prunes
      ? deleatur.prune(removals.unused, parsed.dryRun, removals.orphans)
      : undefined
    const extras: Cli.Extras = {
      blind: deleatur.blind(),
      mismatched: deleatur.mismatched(report),
      untouched: parsed.untouched === true ? deleatur.untouched(report) : undefined,
      duplicates: parsed.duplicates === true ? deleatur.duplicates(report) : undefined,
      lastUsed: parsed.since === true ? lastUsed : undefined,
    }
    process.stdout.write(
      parsed.json === true
        ? ReportWriter.json(report, results, parsed.dryRun, extras)
        : ReportWriter.write(report, results, parsed.dryRun, extras),
    )
    this.publish(this.issues(deleatur, report, parsed, extras), loaded.root, parsed)

    const added: string[] | undefined = this.compare(report, parsed)

    return parsed.check === true && this.fails(report, parsed, added, extras) ? 1 : 0
  }

  /**
   * What `--write` removes. With `--older-than`: only the unused keys that the code last named
   * at least that many days ago. A key whose last day git does not know stays, and so do the
   * keys that only another locale file has.
   *
   * @param {DeleaturTypes.Report} report The report of the analysis.
   * @param {number | undefined} days The days of `--older-than`, if it is given.
   * @param {Map<string, string> | undefined} lastUsed The day the code last named a key, by key.
   *
   * @private
   */
  private removals(
    report: DeleaturTypes.Report,
    days: number | undefined,
    lastUsed: Map<string, string> | undefined,
  ): Removals {
    if (days === undefined || lastUsed === undefined) {
      return report
    }

    const limit: string = new Date(Date.now() - days * DAY).toISOString().slice(0, DAY_LENGTH)

    return {
      unused: report.unused.filter(
        (key: string): boolean => (lastUsed.get(key) ?? UNKNOWN_DAY) <= limit,
      ),
      orphans: [],
    }
  }

  /**
   * Write the baseline when asked. With a baseline to compare with: the keys that can be
   * removed and are not in it, which a text report then ends with.
   *
   * @param {DeleaturTypes.Report} report The report of the analysis.
   * @param {Cli.Arguments} parsed The parsed arguments.
   *
   * @throws {DeleaturError} BASELINE_INVALID when the baseline cannot be read.
   *
   * @private
   */
  private compare(report: DeleaturTypes.Report, parsed: Cli.Arguments): string[] | undefined {
    if (parsed.writeBaseline !== undefined) {
      writeFileSync(resolve(this.workingDirectory, parsed.writeBaseline), Baseline.of(report))
    }
    if (parsed.baseline === undefined) {
      return undefined
    }

    const added: string[] = Baseline.read(resolve(this.workingDirectory, parsed.baseline)).newIn(
      report,
    )
    if (added.length > 0 && parsed.json === false) {
      process.stdout.write(
        `\nKeys that are not in the baseline\n${added.map((key: string): string => `  ${key}\n`).join('')}`,
      )
    }

    return added
  }

  /**
   * Hand the issues to GitHub, as annotations on stdout, and to GitLab, as a report file.
   *
   * @param {Cli.Issue[]} issues The findings that have a place in a file.
   * @param {string} root Directory that the files of the issues are relative to.
   * @param {Cli.Arguments} parsed The parsed arguments.
   *
   * @private
   */
  private publish(issues: Cli.Issue[], root: string, parsed: Cli.Arguments): void {
    if (parsed.github === true) {
      process.stdout.write(
        AnnotationWriter.write(issues, root, process.env.GITHUB_WORKSPACE ?? this.workingDirectory),
      )
    }
    if (parsed.gitlab !== undefined) {
      const path: string = resolve(this.workingDirectory, parsed.gitlab)
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(
        path,
        CodeQualityWriter.write(issues, root, process.env.CI_PROJECT_DIR ?? this.workingDirectory),
      )
    }
  }

  /**
   * The findings that have a place in a file; none when no option asks for them. After a real
   * `--write` the keys that could be removed are gone, so only the other findings are left.
   *
   * @param {Deleatur} deleatur The deleatur of the project.
   * @param {DeleaturTypes.Report} report The report of the analysis.
   * @param {Cli.Arguments} parsed The parsed arguments.
   * @param {Cli.Extras} extras What the report holds on top of the analysis.
   *
   * @private
   */
  private issues(
    deleatur: Deleatur,
    report: DeleaturTypes.Report,
    parsed: Cli.Arguments,
    extras: Cli.Extras,
  ): Cli.Issue[] {
    if (parsed.github === false && parsed.gitlab === undefined) {
      return []
    }

    const removed: boolean = parsed.write === true && parsed.dryRun === false

    return IssueCollector.collect(report, removed ? [] : deleatur.places(report), extras.mismatched)
  }

  /**
   * Whether a check fails: the code uses a key that is missing, more keys remain that `--write`
   * removes than are allowed, or a translation lacks a used key or has other placeholders than
   * its source while that is checked too.
   *
   * @param {DeleaturTypes.Report} report The report of the analysis.
   * @param {Cli.Arguments} parsed The parsed arguments.
   * @param {string[] | undefined} added The keys that are not in the baseline, if there is one.
   * @param {Cli.Extras} extras What the report holds on top of the analysis.
   *
   * @private
   */
  private fails(
    report: DeleaturTypes.Report,
    parsed: Cli.Arguments,
    added: string[] | undefined,
    extras: Cli.Extras,
  ): boolean {
    const removes: boolean = parsed.write === true && parsed.dryRun === false
    const remaining: number = added?.length ?? this.removable(report)

    return (
      report.missing.length > 0 ||
      (removes === false && remaining > parsed.maxUnused) ||
      (parsed.checkTranslations === true &&
        report.untranslated.length + (extras.mismatched ?? []).length > 0)
    )
  }

  /**
   * How many keys `--write` removes: the unused keys, and those only another locale file has.
   *
   * @param {DeleaturTypes.Report} report The report of the analysis.
   *
   * @private
   */
  private removable(report: DeleaturTypes.Report): number {
    return report.orphans.reduce(
      (total: number, row: DeleaturTypes.Orphaned): number => total + row.keys.length,
      report.unused.length,
    )
  }

  /**
   * Print the error to stderr: a deleatur error with its code and hint, anything else as it is.
   *
   * @param {unknown} error The caught error.
   *
   * @private
   */
  private reportError(error: unknown): number {
    if (error instanceof DeleaturError) {
      process.stderr.write(`deleatur: ${error.code}: ${error.message}\n`)
      if (error.hint !== undefined) {
        process.stderr.write(`  hint: ${error.hint}\n`)
      }

      return 1
    }

    const message: string = error instanceof Error ? error.message : String(error)
    process.stderr.write(`deleatur: ${message}\n`)

    return 1
  }
}
