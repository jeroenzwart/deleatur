import type { Cli } from '@@types/Cli'
import DeleaturError from '@/Errors/DeleaturError'
import { parseArgs } from 'node:util'

const WHOLE_NUMBER: RegExp = /^\d+$/

class ArgumentParser {
  /**
   * Parse the command-line arguments.
   *
   * @param {string[]} argv Command-line arguments (without the executable and script).
   *
   * @throws {TypeError} Will throw an ERR_PARSE_ARGS error for an unknown option or argument.
   * @throws {DeleaturError} ARGUMENT_INVALID when `--max-unused` is not a whole number.
   *
   * @public
   */
  public parse(argv: string[]): Cli.Arguments {
    const parsed: {
      values: {
        'write'?: boolean
        'dry-run'?: boolean
        'check'?: boolean
        'check-translations'?: boolean
        'max-unused'?: string
        'json'?: boolean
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
        'json': { type: 'boolean' },
        'config': { type: 'string' },
        'help': { type: 'boolean' },
      },
      strict: true,
    })

    return {
      write: parsed.values.write === true,
      dryRun: parsed.values['dry-run'] === true,
      check:
        parsed.values.check === true ||
        parsed.values['check-translations'] === true ||
        parsed.values['max-unused'] !== undefined,
      checkTranslations: parsed.values['check-translations'] === true,
      maxUnused: this.wholeNumber(parsed.values['max-unused'] ?? '0'),
      json: parsed.values.json === true,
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
