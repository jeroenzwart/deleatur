export namespace Cli {
  export type Arguments = {
    write: boolean
    dryRun: boolean
    /** True for `--check`, and for the options that make a check stricter or looser. */
    check: boolean
    checkTranslations: boolean
    /** How many keys may remain to remove before a check fails. */
    maxUnused: number
    json: boolean
    github: boolean
    config: string | undefined
    help: boolean
  }
}
