export namespace Cli {
  export type Arguments = {
    write: boolean
    dryRun: boolean
    check: boolean
    json: boolean
    config: string | undefined
    help: boolean
  }
}
