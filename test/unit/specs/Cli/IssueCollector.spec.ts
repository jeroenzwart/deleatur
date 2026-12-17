import type { Cli } from '@@types/Cli'
import type { Deleatur } from '@@types/Deleatur'
import IssueCollector from '@/Cli/IssueCollector'
import { describe, expect, it } from 'bun:test'

describe('@/Cli/IssueCollector', (): void => {
  const empty: Deleatur.Report = {
    keys: 3,
    unused: [],
    patterns: [],
    stale: [],
    missing: [],
    untranslated: [],
    orphans: [],
  }

  it('should make an error of a key the source locale lacks, at the line that uses it', (): void => {
    const report: Deleatur.Report = {
      ...empty,
      missing: [
        { key: 'MENU.NEW', origin: 'src/Menu.tsx:12' },
        { key: 'A', origin: 'src/a:b.ts' },
      ],
    }

    expect(IssueCollector.collect(report, [])).toEqual([
      {
        kind: 'missing',
        level: 'error',
        title: 'Missing translation key',
        message: 'The code uses the key "MENU.NEW", which the source locale lacks.',
        file: 'src/Menu.tsx',
        line: 12,
      },
      {
        kind: 'missing',
        level: 'error',
        title: 'Missing translation key',
        message: 'The code uses the key "A", which the source locale lacks.',
        file: 'src/a:b.ts',
      },
    ])
  })

  it('should make a warning of a stale entry, without a file when the configuration holds it', (): void => {
    const report: Deleatur.Report = {
      ...empty,
      stale: [
        { entry: 'GONE.*', origin: 'src/keep.ts:3' },
        { entry: 'LEGACY', origin: 'configuration' },
      ],
    }

    expect(
      IssueCollector.collect(report, []).map((issue: Cli.Issue): unknown[] => [
        issue.level,
        issue.message,
        issue.file,
        issue.line,
      ]),
    ).toEqual([
      ['warning', 'The entry "GONE.*" matches no key.', 'src/keep.ts', 3],
      ['warning', 'The entry "LEGACY" matches no key.', undefined, undefined],
    ])
  })

  it('should make a warning of every key that can be removed, where it stands', (): void => {
    const places: Deleatur.Place[] = [
      { kind: 'unused', key: 'OLD', file: 'i18n/en.json', line: 4 },
      { kind: 'orphan', key: 'EXTRA', file: 'i18n/nl.json', line: 9 },
    ]

    expect(IssueCollector.collect(empty, places)).toEqual([
      {
        kind: 'unused',
        level: 'warning',
        title: 'Unused translation key',
        message: 'No code uses the key "OLD".',
        file: 'i18n/en.json',
        line: 4,
      },
      {
        kind: 'orphan',
        level: 'warning',
        title: 'Translation key without a source',
        message: 'The source locale lacks the key "EXTRA".',
        file: 'i18n/nl.json',
        line: 9,
      },
    ])
  })

  it('should make an error of a translation whose placeholders differ', (): void => {
    expect(
      IssueCollector.collect(
        empty,
        [],
        [
          { file: 'i18n/nl.json', key: 'TOTAL', line: 3, source: ['{count}'], translation: [] },
          { file: 'i18n/nl.json', key: 'BY', source: [], translation: ['<b>', '{name}'] },
        ],
      ),
    ).toEqual([
      {
        kind: 'mismatch',
        level: 'error',
        title: 'Placeholders differ from the source',
        message: 'The translation of "TOTAL" has no placeholders, the source has {count}.',
        file: 'i18n/nl.json',
        line: 3,
      },
      {
        kind: 'mismatch',
        level: 'error',
        title: 'Placeholders differ from the source',
        message: 'The translation of "BY" has <b> {name}, the source has no placeholders.',
        file: 'i18n/nl.json',
      },
    ])
  })
})
