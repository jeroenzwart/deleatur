import type { Cli } from '@@types/Cli'
import { parseArgs } from 'node:util'

class ArgumentParser {
  /**
   * Parse the command-line arguments.
   *
   * @param {string[]} argv Command-line arguments (without the executable and script).
   *
   * @throws {TypeError} Will throw an ERR_PARSE_ARGS error for an unknown option or argument.
   *
   * @public
   */
  public parse(argv: string[]): Cli.Arguments {
    const parsed: {
      values: {
        'write'?: boolean
        'dry-run'?: boolean
        'check'?: boolean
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
        'json': { type: 'boolean' },
        'config': { type: 'string' },
        'help': { type: 'boolean' },
      },
      strict: true,
    })

    return {
      write: parsed.values.write === true,
      dryRun: parsed.values['dry-run'] === true,
      check: parsed.values.check === true,
      json: parsed.values.json === true,
      config: parsed.values.config,
      help: parsed.values.help === true,
    }
  }
}

const argumentParser: ArgumentParser = new ArgumentParser()

export default argumentParser
