import type { Cli } from '@@types/Cli'
import CodeQualityWriter from '@/Cli/CodeQualityWriter'
import { describe, expect, it } from 'bun:test'

describe('@/Cli/CodeQualityWriter', (): void => {
  const issue: Cli.Issue = {
    kind: 'unused',
    level: 'warning',
    title: 'Unused translation key',
    message: 'No code uses the key "OLD".',
    file: 'i18n/en.json',
    line: 4,
  }

  /**
   * The report for some issues of a project in `packages/shop`, parsed.
   *
   * @param {Cli.Issue[]} issues The issues.
   */
  function report(issues: Cli.Issue[]): Record<string, unknown>[] {
    return JSON.parse(CodeQualityWriter.write(issues, '/repo/packages/shop', '/repo'))
  }

  it('should write an entry per issue, with its path from the root of the repository', (): void => {
    expect(report([issue])).toEqual([
      {
        description: 'No code uses the key "OLD".',
        check_name: 'deleatur/unused',
        fingerprint: expect.stringMatching(/^[0-9a-f]{40}$/),
        severity: 'minor',
        location: { path: 'packages/shop/i18n/en.json', lines: { begin: 4 } },
      },
    ])
  })

  it('should call an error major, and take the first line for an issue without one', (): void => {
    expect(report([{ ...issue, kind: 'missing', level: 'error', line: undefined }])).toMatchObject([
      { check_name: 'deleatur/missing', severity: 'major', location: { lines: { begin: 1 } } },
    ])
  })

  it('should give every issue its own fingerprint, the same on every run', (): void => {
    const fingerprints: unknown[] = report([
      issue,
      { ...issue, message: 'No code uses the key "DEAD".' },
      issue,
    ]).map((entry: Record<string, unknown>): unknown => entry.fingerprint)

    expect(fingerprints[0]).toBe(fingerprints[2])
    expect(fingerprints[0]).not.toBe(fingerprints[1])
  })

  it('should leave out an issue without a file', (): void => {
    expect(report([{ ...issue, file: undefined }])).toEqual([])
  })
})
