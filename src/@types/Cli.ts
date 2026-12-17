import type { Deleatur } from '@@types/Deleatur'

export namespace Cli {
  /** What a report holds on top of the analysis, when it is asked for. */
  export type Extras = {
    /** The keys with the same text. */
    duplicates?: Deleatur.Duplicate[] | undefined
    /** The day the code last named a key, by key. */
    lastUsed?: Map<string, string> | undefined
    /** The calls of a translate function whose key cannot be read. */
    blind?: Deleatur.BlindSpot[] | undefined
    /** The translations whose placeholders are not those of the source. */
    mismatched?: Deleatur.Mismatch[] | undefined
    /** The translations that are empty or the same as the source. */
    untouched?: Deleatur.Untouched[] | undefined
  }

  /**
   * A finding with a place in a file, for a tool that shows it there. `file` is relative to the
   * project root.
   */
  export type Issue = {
    kind: 'missing' | 'stale' | 'unused' | 'orphan' | 'mismatch'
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
    /** How many days ago the code must have last named a key for `--write` to remove it. */
    olderThan: number | undefined
    duplicates: boolean
    untouched: boolean
    since: boolean
    json: boolean
    github: boolean
    /** Path of the GitLab Code Quality report to write, if one is asked for. */
    gitlab: string | undefined
    /** True for the `init` command, which writes a configuration file. */
    init: boolean
    config: string | undefined
    help: boolean
  }
}
