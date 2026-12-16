import type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
import Deleatur from '@/Deleatur'
import { join, relative, sep } from 'node:path'

type Level = 'error' | 'warning'

// An origin is a path, with the line behind it when the parser gave one.
const ORIGIN: RegExp = /^(.+?)(?::(\d+))?$/s
const NO_FILE: string = Deleatur.CONFIGURATION_ORIGIN
const MESSAGE_ESCAPES: [string, string][] = [
  ['%', '%25'],
  ['\r', '%0D'],
  ['\n', '%0A'],
]
const PROPERTY_ESCAPES: [string, string][] = [...MESSAGE_ESCAPES, [':', '%3A'], [',', '%2C']]

class AnnotationWriter {
  /**
   * Render the findings that have a place in the code as GitHub Actions workflow commands, one
   * per line: an error for every key the source locale lacks, a warning for every stale entry.
   * GitHub shows them at their line in a pull request.
   *
   * @param {DeleaturTypes.Report} report The report of an analysis.
   * @param {string} root Directory that the paths in the report are relative to.
   * @param {string} workspace Root of the repository, which GitHub wants the paths relative to.
   *
   * @public
   */
  public write(report: DeleaturTypes.Report, root: string, workspace: string): string {
    const directory: string = relative(workspace, root)

    return [
      ...report.missing.map((row: DeleaturTypes.MissingKey): string =>
        this.command(
          'error',
          'Missing translation key',
          `The code uses the key "${row.key}", which the source locale lacks.`,
          row.origin,
          directory,
        ),
      ),
      ...report.stale.map((row: DeleaturTypes.StaleEntry): string =>
        this.command(
          'warning',
          'Stale translation key entry',
          `The entry "${row.entry}" matches no key.`,
          row.origin,
          directory,
        ),
      ),
    ].join('')
  }

  /**
   * One workflow command, with the file and the line when the origin names them.
   *
   * @param {Level} level How serious the finding is.
   * @param {string} title The kind of finding.
   * @param {string} message What was found.
   * @param {string} origin Where it was found: `path`, `path:line` or the configuration.
   * @param {string} directory The directory of the paths, from the root of the repository.
   *
   * @private
   */
  private command(
    level: Level,
    title: string,
    message: string,
    origin: string,
    directory: string,
  ): string {
    const place: RegExpExecArray = ORIGIN.exec(origin) as RegExpExecArray
    const line: string | undefined = place[2]
    const properties: string[] = [
      ...(origin === NO_FILE ? [] : [`file=${this.file(join(directory, place[1] as string))}`]),
      ...(origin === NO_FILE || line === undefined ? [] : [`line=${line}`]),
      `title=${this.escape(title, PROPERTY_ESCAPES)}`,
    ]

    return `::${level} ${properties.join(',')}::${this.escape(message, MESSAGE_ESCAPES)}\n`
  }

  /**
   * A path as a property of a workflow command, with forward slashes.
   *
   * @param {string} path Path from the root of the repository.
   *
   * @private
   */
  private file(path: string): string {
    return this.escape(path.split(sep).join('/'), PROPERTY_ESCAPES)
  }

  /**
   * Replace the characters that end a workflow command or one of its parts.
   *
   * @param {string} text Any text.
   * @param {[string, string][]} escapes The characters to replace, with their replacements.
   *
   * @private
   */
  private escape(text: string, escapes: [string, string][]): string {
    return escapes.reduce(
      (escaped: string, [character, replacement]: [string, string]): string =>
        escaped.replaceAll(character, replacement),
      text,
    )
  }
}

const annotationWriter: AnnotationWriter = new AnnotationWriter()

export default annotationWriter
