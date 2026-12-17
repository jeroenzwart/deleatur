import type { Cli } from '@@types/Cli'
import DeleaturError from '@/Errors/DeleaturError'
import { parseArgs } from 'node:util'

const WHOLE_NUMBER: RegExp = /^\d+$/
const INIT: string = 'init'

class ArgumentParser {
  /**
   * Parse the command-line arguments.
   *
   * @param {string[]} argv Command-line arguments (without the executable and script).
   *
   * @throws {TypeError} Will throw an ERR_PARSE_ARGS error for an unknown option or argument.
   * @throws {DeleaturError} ARGUMENT_INVALID for an unknown command, when `--max-unused` is not a whole number, or
   * `--github` is given together with `--json`.
   *
   * @public
   */
  public parse(argv: string[]): Cli.Arguments {
    const parsed: {
      positionals: string[]
      values: {
        'write'?: boolean
        'dry-run'?: boolean
        'check'?: boolean
        'check-translations'?: boolean
        'max-unused'?: string
        'baseline'?: string
        'write-baseline'?: string
        'duplicates'?: boolean
        'untouched'?: boolean
        'since'?: boolean
        'json'?: boolean
        'github'?: boolean
        'gitlab'?: string
        'config'?: string
        'help'?: boolean
      }
    } = parseArgs({
      args: argv,
      options: {
        'write': { type: 'boolean' },
        'dry-run': { type: 'boolean' },
        'check': { type: 'boolean' },
        'check-translations': { type: 'boolean' },
        'max-unused': { type: 'string' },
        'baseline': { type: 'string' },
        'write-baseline': { type: 'string' },
        'duplicates': { type: 'boolean' },
        'untouched': { type: 'boolean' },
        'since': { type: 'boolean' },
        'json': { type: 'boolean' },
        'github': { type: 'boolean' },
        'gitlab': { type: 'string' },
        'config': { type: 'string' },
        'help': { type: 'boolean' },
      },
      strict: true,
      allowPositionals: true,
    })
    const command: string | undefined = parsed.positionals[0]
    if (parsed.positionals.length > 1 || (command !== undefined && command !== INIT)) {
      throw new DeleaturError(
        'ARGUMENT_INVALID',
        `Unknown command "${parsed.positionals.join(' ')}": the only command is "${INIT}".`,
      )
    }

    if (parsed.values.json === true && parsed.values.github === true) {
      throw new DeleaturError(
        'ARGUMENT_INVALID',
        '--github cannot be combined with --json: the annotations would break the JSON.',
      )
    }

    return {
      write: parsed.values.write === true,
      dryRun: parsed.values['dry-run'] === true,
      check:
        parsed.values.check === true ||
        parsed.values['check-translations'] === true ||
        parsed.values['max-unused'] !== undefined ||
        parsed.values.baseline !== undefined,
      baseline: parsed.values.baseline,
      writeBaseline: parsed.values['write-baseline'],
      checkTranslations: parsed.values['check-translations'] === true,
      maxUnused: this.wholeNumber(parsed.values['max-unused'] ?? '0'),
      duplicates: parsed.values.duplicates === true,
      untouched: parsed.values.untouched === true,
      since: parsed.values.since === true,
      json: parsed.values.json === true,
      github: parsed.values.github === true,
      gitlab: parsed.values.gitlab,
      init: command === INIT,
      config: parsed.values.config,
      help: parsed.values.help === true,
    }
  }

  /**
   * The number that `--max-unused` names.
   *
   * @param {string} value The value as written.
   *
   * @throws {DeleaturError} ARGUMENT_INVALID when the value is not a whole number of 0 or more.
   *
   * @private
   */
  private wholeNumber(value: string): number {
    if (WHOLE_NUMBER.test(value) === false) {
      throw new DeleaturError(
        'ARGUMENT_INVALID',
        `--max-unused needs a whole number of 0 or more, not "${value}".`,
      )
    }

    return Number(value)
  }
}

const argumentParser: ArgumentParser = new ArgumentParser()

export default argumentParser
