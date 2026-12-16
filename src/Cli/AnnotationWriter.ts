import type { Cli } from '@@types/Cli'
import { join, relative, sep } from 'node:path'

const MESSAGE_ESCAPES: [string, string][] = [
  ['%', '%25'],
  ['\r', '%0D'],
  ['\n', '%0A'],
]
const PROPERTY_ESCAPES: [string, string][] = [...MESSAGE_ESCAPES, [':', '%3A'], [',', '%2C']]

class AnnotationWriter {
  /**
   * Render issues as GitHub Actions workflow commands, one per line. GitHub shows them at their
   * line in a pull request.
   *
   * @param {Cli.Issue[]} issues The findings that have a place in a file.
   * @param {string} root Directory that the files of the issues are relative to.
   * @param {string} workspace Root of the repository, which GitHub wants the paths relative to.
   *
   * @public
   */
  public write(issues: Cli.Issue[], root: string, workspace: string): string {
    const directory: string = relative(workspace, root)

    return issues
      .map((issue: Cli.Issue): string => {
        const properties: string[] = [
          ...(issue.file === undefined ? [] : [`file=${this.file(join(directory, issue.file))}`]),
          ...(issue.line === undefined ? [] : [`line=${issue.line}`]),
          `title=${this.escape(issue.title, PROPERTY_ESCAPES)}`,
        ]

        return `::${issue.level} ${properties.join(',')}::${this.escape(issue.message, MESSAGE_ESCAPES)}\n`
      })
      .join('')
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
