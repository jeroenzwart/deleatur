import type { Deleatur } from '@@types/Deleatur'
import AnnotationWriter from '@/Cli/AnnotationWriter'
import { describe, expect, it } from 'bun:test'

describe('@/Cli/AnnotationWriter', (): void => {
  const empty: Deleatur.Report = {
    keys: 3,
    unused: ['OLD'],
    patterns: [],
    stale: [],
    missing: [],
    untranslated: [],
    orphans: [],
  }

  it('should write an error for a key the source locale lacks, at the line that uses it', (): void => {
    const report: Deleatur.Report = {
      ...empty,
      missing: [{ key: 'MENU.NEW', origin: 'src/Menu.tsx:12' }],
    }

    expect(AnnotationWriter.write(report, '/repo', '/repo')).toBe(
      '::error file=src/Menu.tsx,line=12,title=Missing translation key::The code uses the key "MENU.NEW", which the source locale lacks.\n',
    )
  })

  it('should write a warning for a stale entry, without a file when the configuration holds it', (): void => {
    const report: Deleatur.Report = {
      ...empty,
      stale: [
        { entry: 'GONE.*', origin: 'src/keep.ts:3' },
        { entry: 'LEGACY', origin: 'configuration' },
      ],
    }

    expect(AnnotationWriter.write(report, '/repo', '/repo')).toBe(
      [
        '::warning file=src/keep.ts,line=3,title=Stale translation key entry::The entry "GONE.*" matches no key.',
        '::warning title=Stale translation key entry::The entry "LEGACY" matches no key.',
        '',
      ].join('\n'),
    )
  })

  it('should name a file from the root of the workspace', (): void => {
    const report: Deleatur.Report = { ...empty, missing: [{ key: 'A', origin: 'src/a.ts' }] }

    expect(AnnotationWriter.write(report, '/repo/packages/shop', '/repo')).toStartWith(
      '::error file=packages/shop/src/a.ts,title=',
    )
  })

  it('should escape what a workflow command cannot hold', (): void => {
    const report: Deleatur.Report = {
      ...empty,
      missing: [{ key: '100%\nsure', origin: 'src/a,b:c.ts:7' }],
    }

    expect(AnnotationWriter.write(report, '/repo', '/repo')).toBe(
      '::error file=src/a%2Cb%3Ac.ts,line=7,title=Missing translation key::The code uses the key "100%25%0Asure", which the source locale lacks.\n',
    )
  })

  it('should write nothing when there is nothing to point at', (): void => {
    expect(AnnotationWriter.write(empty, '/repo', '/repo')).toBe('')
  })
})
