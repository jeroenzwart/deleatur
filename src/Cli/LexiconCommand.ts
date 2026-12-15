import type { Cli } from '@@types/Cli'
import type { Lexicon as LexiconTypes } from '@@types/Lexicon'
import ArgumentParser from '@/Cli/ArgumentParser'
import ReportWriter from '@/Cli/ReportWriter'
import ConfigLoader from '@/Config/ConfigLoader'
import LexiconError from '@/Errors/LexiconError'
import Lexicon from '@/Lexicon'

const USAGE: string = `Usage: lexicon [options]

Reports the translation keys that no code uses. Changes nothing unless --write is given.

Options:
  --write           remove the unused keys from every locale file
  --dry-run         show what --write would remove from each locale file, change nothing
  --config <path>   configuration file (default: lexicon.config.mjs, .js or .cjs)
  --help            show this help
`

export default class LexiconCommand {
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
  public static create(argv: string[], workingDirectory: string = process.cwd()): LexiconCommand {
    return new LexiconCommand(argv, workingDirectory)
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
   * Run the command and return the process exit code: 0 on success, 1 on any error.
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

    const loaded: LexiconTypes.LoadedConfig = await ConfigLoader.load(
      this.workingDirectory,
      parsed.config,
    )
    const lexicon: Lexicon = Lexicon.create(loaded.config, loaded.root)
    const report: LexiconTypes.Report = lexicon.analyse()
    const prunes: boolean = (parsed.write || parsed.dryRun) && report.unused.length > 0
    const results: LexiconTypes.PruneResult[] | undefined = prunes
      ? lexicon.prune(report.unused, parsed.dryRun)
      : undefined
    process.stdout.write(ReportWriter.write(report, results, parsed.dryRun))

    return 0
  }

  /**
   * Print the error to stderr: a lexicon error with its code and hint, anything else as it is.
   *
   * @param {unknown} error The caught error.
   *
   * @private
   */
  private reportError(error: unknown): number {
    if (error instanceof LexiconError) {
      process.stderr.write(`lexicon: ${error.code}: ${error.message}\n`)
      if (error.hint !== undefined) {
        process.stderr.write(`  hint: ${error.hint}\n`)
      }

      return 1
    }

    const message: string = error instanceof Error ? error.message : String(error)
    process.stderr.write(`lexicon: ${message}\n`)

    return 1
  }
}
