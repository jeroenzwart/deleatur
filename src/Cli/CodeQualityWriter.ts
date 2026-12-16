import type { Cli } from '@@types/Cli'
import { createHash } from 'node:crypto'
import { join, relative, sep } from 'node:path'

type Entry = {
  description: string
  check_name: string
  fingerprint: string
  severity: 'major' | 'minor'
  location: { path: string; lines: { begin: number } }
}

class CodeQualityWriter {
  /**
   * Render issues as a GitLab Code Quality report, which GitLab shows in a merge request. An
   * issue without a file has no place in that report and is left out.
   *
   * @param {Cli.Issue[]} issues The findings that have a place in a file.
   * @param {string} root Directory that the files of the issues are relative to.
   * @param {string} repository Root of the repository, which GitLab wants the paths relative to.
   *
   * @public
   */
  public write(issues: Cli.Issue[], root: string, repository: string): string {
    const directory: string = relative(repository, root)
    const entries: Entry[] = issues.flatMap((issue: Cli.Issue): Entry[] => {
      if (issue.file === undefined) {
        return []
      }

      const path: string = join(directory, issue.file).split(sep).join('/')

      return [
        {
          description: issue.message,
          check_name: `deleatur/${issue.kind}`,
          // GitLab tells by the fingerprint whether an issue is new in a merge request.
          fingerprint: createHash('sha1')
            .update(`${issue.kind}\n${path}\n${issue.message}`)
            .digest('hex'),
          severity: issue.level === 'error' ? 'major' : 'minor',
          location: { path, lines: { begin: issue.line ?? 1 } },
        },
      ]
    })

    return `${JSON.stringify(entries, null, 2)}\n`
  }
}

const codeQualityWriter: CodeQualityWriter = new CodeQualityWriter()

export default codeQualityWriter
