export namespace Cli {
  /**
   * A finding with a place in a file, for a tool that shows it there. `file` is relative to the
   * project root.
   */
  export type Issue = {
    kind: 'missing' | 'stale' | 'unused' | 'orphan'
    level: 'error' | 'warning'
    title: string
    message: string
    file?: string | undefined
    line?: number | undefined
  }

  export type Arguments = {
    write: boolean
    dryRun: boolean
    /** True for `--check`, and for the options that make a check stricter or looser. */
    check: boolean
    checkTranslations: boolean
    /** How many keys may remain to remove before a check fails. */
    maxUnused: number
    /** Path of the baseline that a check compares with, if one is given. */
    baseline: string | undefined
    /** Path to write a baseline to, if that is asked for. */
    writeBaseline: string | undefined
    duplicates: boolean
    json: boolean
    github: boolean
    /** Path of the GitLab Code Quality report to write, if one is asked for. */
    gitlab: string | undefined
    config: string | undefined
    help: boolean
  }
}
