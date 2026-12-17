import type { Cli } from '@@types/Cli'
import ArgumentParser from '@/Cli/ArgumentParser'
import { describe, expect, it } from 'bun:test'

describe('@/Cli/ArgumentParser', (): void => {
  it('should default to a report without a config path', (): void => {
    expect(ArgumentParser.parse([])).toEqual({
      write: false,
      dryRun: false,
      check: false,
      checkTranslations: false,
      maxUnused: 0,
      json: false,
      github: false,
      gitlab: undefined,
      baseline: undefined,
      writeBaseline: undefined,
      olderThan: undefined,
      duplicates: false,
      untouched: false,
      since: false,
      init: false,
      config: undefined,
      help: false,
    })
  })

  it('should read --write, --config and --help', (): void => {
    expect(ArgumentParser.parse(['--write', '--config', 'x.mjs'])).toEqual({
      write: true,
      dryRun: false,
      check: false,
      checkTranslations: false,
      maxUnused: 0,
      json: false,
      github: false,
      gitlab: undefined,
      baseline: undefined,
      writeBaseline: undefined,
      olderThan: undefined,
      duplicates: false,
      untouched: false,
      since: false,
      init: false,
      config: 'x.mjs',
      help: false,
    })
    expect(ArgumentParser.parse(['--help']).help).toBe(true)
    expect(ArgumentParser.parse(['--dry-run']).dryRun).toBe(true)
  })

  it('should read --check and --json', (): void => {
    expect(ArgumentParser.parse(['--check']).check).toBe(true)
    expect(ArgumentParser.parse(['--json']).json).toBe(true)
  })

  it('should read --check-translations and --max-unused as a check', (): void => {
    expect(ArgumentParser.parse(['--check-translations'])).toMatchObject({
      check: true,
      checkTranslations: true,
    })
    expect(ArgumentParser.parse(['--max-unused', '25'])).toMatchObject({
      check: true,
      maxUnused: 25,
    })
  })

  it('should refuse a --max-unused that is not a whole number of 0 or more', (): void => {
    for (const value of ['many', '-1', '1.5', '']) {
      expect((): Cli.Arguments => ArgumentParser.parse([`--max-unused=${value}`])).toThrow(
        expect.objectContaining({ code: 'ARGUMENT_INVALID' }),
      )
    }
  })

  it('should read the days of --older-than', (): void => {
    expect(ArgumentParser.parse(['--write', '--older-than', '90'])).toMatchObject({
      write: true,
      olderThan: 90,
    })
    expect(ArgumentParser.parse(['--dry-run', '--older-than=0'])).toMatchObject({ olderThan: 0 })
    expect(ArgumentParser.parse(['--write']).olderThan).toBeUndefined()
  })

  it('should refuse --older-than without --write or --dry-run, or without a whole number', (): void => {
    for (const argv of [
      ['--older-than', '90'],
      ['--write', '--older-than=soon'],
    ]) {
      expect((): Cli.Arguments => ArgumentParser.parse(argv)).toThrow(
        expect.objectContaining({ code: 'ARGUMENT_INVALID' }),
      )
    }
  })

  it('should read --baseline as a check, and --write-baseline', (): void => {
    expect(ArgumentParser.parse(['--baseline', 'base.json'])).toMatchObject({
      check: true,
      baseline: 'base.json',
    })
    expect(ArgumentParser.parse(['--write-baseline', 'base.json'])).toMatchObject({
      check: false,
      writeBaseline: 'base.json',
    })
  })

  it('should read --untouched', (): void => {
    expect(ArgumentParser.parse(['--untouched']).untouched).toBe(true)
  })

  it('should read --duplicates', (): void => {
    expect(ArgumentParser.parse(['--since']).since).toBe(true)
    expect(ArgumentParser.parse(['--duplicates']).duplicates).toBe(true)
  })

  it('should read the path of --gitlab', (): void => {
    expect(ArgumentParser.parse(['--gitlab', 'quality.json']).gitlab).toBe('quality.json')
  })

  it('should read --github, and refuse it together with --json', (): void => {
    expect(ArgumentParser.parse(['--github']).github).toBe(true)
    expect((): Cli.Arguments => ArgumentParser.parse(['--github', '--json'])).toThrow(
      expect.objectContaining({ code: 'ARGUMENT_INVALID' }),
    )
  })

  it('should read the init command', (): void => {
    expect(ArgumentParser.parse(['init']).init).toBe(true)
    expect((): Cli.Arguments => ArgumentParser.parse(['init', 'again'])).toThrow()
  })

  it('should refuse an unknown option and a stray argument', (): void => {
    expect((): Cli.Arguments => ArgumentParser.parse(['--nope'])).toThrow()
    expect((): Cli.Arguments => ArgumentParser.parse(['stray'])).toThrow()
  })
})
