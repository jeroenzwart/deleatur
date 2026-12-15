import type { Cli } from '@@types/Lexicon'
import ArgumentParser from '@/Cli/ArgumentParser'
import { describe, expect, it } from 'bun:test'

describe('@/Cli/ArgumentParser', (): void => {
  it('should default to a report without a config path', (): void => {
    expect(ArgumentParser.parse([])).toEqual({
      write: false,
      dryRun: false,
      config: undefined,
      help: false,
    })
  })

  it('should read --write, --config and --help', (): void => {
    expect(ArgumentParser.parse(['--write', '--config', 'x.mjs'])).toEqual({
      write: true,
      dryRun: false,
      config: 'x.mjs',
      help: false,
    })
    expect(ArgumentParser.parse(['--help']).help).toBe(true)
    expect(ArgumentParser.parse(['--dry-run']).dryRun).toBe(true)
  })

  it('should refuse an unknown option and a stray argument', (): void => {
    expect((): Cli.Arguments => ArgumentParser.parse(['--nope'])).toThrow()
    expect((): Cli.Arguments => ArgumentParser.parse(['stray'])).toThrow()
  })
})
