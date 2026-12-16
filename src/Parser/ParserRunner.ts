import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'

class ParserRunner {
  /**
   * Run every parser on every file and label what they find with the parser and the origin.
   * A key that a parser found with its namespace replaces the same key without one from the
   * same file: the parser that knows the namespace has seen every use of that key in the file.
   *
   * @param {Deleatur.Parser[]} parsers The parsers to run.
   * @param {Deleatur.SourceFile[]} files The source files.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @throws {DeleaturError} PARSER_FAILED when a parser throws or returns something else than usages.
   *
   * @public
   */
  public run(
    parsers: Deleatur.Parser[],
    files: Deleatur.SourceFile[],
    catalogue: Deleatur.Catalogue,
  ): Deleatur.Finding[] {
    return files.flatMap((file: Deleatur.SourceFile): Deleatur.Finding[] =>
      this.withoutReplaced(
        parsers.flatMap((parser: Deleatur.Parser): Deleatur.Finding[] =>
          this.findings(parser, file, catalogue),
        ),
      ),
    )
  }

  /**
   * The findings of one file, without the keys that lack a namespace while another finding
   * names it.
   *
   * @param {Deleatur.Finding[]} findings Everything the parsers found in one file.
   *
   * @private
   */
  private withoutReplaced(findings: Deleatur.Finding[]): Deleatur.Finding[] {
    const namespaced: Set<string> = new Set(
      findings.flatMap((finding: Deleatur.Finding): string[] =>
        'key' in finding && finding.namespace !== undefined ? [finding.key] : [],
      ),
    )
    if (namespaced.size === 0) {
      return findings
    }

    return findings.filter(
      (finding: Deleatur.Finding): boolean =>
        'key' in finding === false ||
        finding.namespace !== undefined ||
        namespaced.has(finding.key) === false,
    )
  }

  /**
   * Run one parser on one file and label what it finds with the parser and the origin.
   *
   * @param {Deleatur.Parser} parser The parser to run.
   * @param {Deleatur.SourceFile} file The source file.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @throws {DeleaturError} PARSER_FAILED when the parser throws or returns something else than usages.
   *
   * @private
   */
  private findings(
    parser: Deleatur.Parser,
    file: Deleatur.SourceFile,
    catalogue: Deleatur.Catalogue,
  ): Deleatur.Finding[] {
    let usages: unknown
    try {
      usages = parser.parse(file, catalogue)
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw this.parserFailed(parser, file, reason)
    }
    if (this.areUsages(usages) === false) {
      throw this.parserFailed(
        parser,
        file,
        'it must return an array of { key } or { pattern }, with a line number or none, and a namespace or none',
      )
    }

    return usages.map((usage: Deleatur.Usage): Deleatur.Finding => ({
      ...usage,
      parser: parser.name,
      origin: usage.line === undefined ? file.path : `${file.path}:${usage.line}`,
    }))
  }

  /**
   * Whether a parser's return value is an array of usages.
   *
   * @param {unknown} value What the parser returned.
   *
   * @private
   */
  private areUsages(value: unknown): value is Deleatur.Usage[] {
    return (
      Array.isArray(value) &&
      value.every((usage: unknown): boolean => {
        const candidate: Record<string, unknown> | null =
          typeof usage === 'object' ? (usage as Record<string, unknown> | null) : null

        const line: unknown = candidate?.line
        const hasLine: boolean =
          line === undefined || (Number.isInteger(line) && (line as number) > 0)
        const hasNamespace: boolean = ['undefined', 'string'].includes(typeof candidate?.namespace)

        return (
          hasLine &&
          hasNamespace &&
          (typeof candidate?.key === 'string' || typeof candidate?.pattern === 'string')
        )
      })
    )
  }

  /**
   * A PARSER_FAILED error that names the parser and the file.
   *
   * @param {Deleatur.Parser} parser The parser that failed.
   * @param {Deleatur.SourceFile} file The file it failed on.
   * @param {string} reason What went wrong.
   *
   * @private
   */
  private parserFailed(
    parser: Deleatur.Parser,
    file: Deleatur.SourceFile,
    reason: string,
  ): DeleaturError {
    return new DeleaturError(
      'PARSER_FAILED',
      `The parser "${parser.name}" failed on ${file.path}: ${reason}`,
    )
  }
}

const parserRunner: ParserRunner = new ParserRunner()

export default parserRunner
