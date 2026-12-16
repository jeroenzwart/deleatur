import type { Deleatur } from '@@types/Deleatur'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import UsageResolver from '@/Usage/UsageResolver'
import { describe, expect, it } from 'bun:test'

describe('@/Usage/UsageResolver', (): void => {
  const catalogue: KeyCatalogue = KeyCatalogue.create({
    'MENU.ITEM.HOME': '1',
    'MENU.ITEM.SETTINGS': '2',
    'HOURS.TITLE': '3',
    'HOURS.OLD': '4',
    'RULES.#MAX': '5',
  })

  it('should report the keys no finding covers, in catalogue order', (): void => {
    const report: Deleatur.UsageReport = UsageResolver.resolve(
      [
        { parser: 'literal', origin: 'a.ts:1', key: 'HOURS.TITLE' },
        { parser: 'literal', origin: 'a.ts:2', pattern: 'MENU.ITEM.*' },
      ],
      catalogue,
    )

    expect(report.keys).toBe(5)
    expect(report.unused).toEqual(['HOURS.OLD', 'RULES.#MAX'])
  })

  it('should count per pattern the keys that are not written out, with the first origin', (): void => {
    const report: Deleatur.UsageReport = UsageResolver.resolve(
      [
        { parser: 'literal', origin: 'a.ts:1', key: 'MENU.ITEM.HOME' },
        { parser: 'literal', origin: 'a.ts:2', pattern: 'MENU.ITEM.*' },
        { parser: 'literal', origin: 'b.ts:9', pattern: 'MENU.ITEM.*' },
        { parser: 'literal', origin: 'b.ts:3', pattern: 'HOURS.*' },
        { parser: 'literal', origin: 'c.ts:1', pattern: 'NOTHING.*' },
      ],
      catalogue,
    )

    expect(report.patterns).toEqual([
      { pattern: 'HOURS.*', protects: 2, origin: 'b.ts:3' },
      { pattern: 'MENU.ITEM.*', protects: 1, origin: 'a.ts:2' },
    ])
  })

  it('should report directive entries that match no key as stale', (): void => {
    const report: Deleatur.UsageReport = UsageResolver.resolve(
      [
        { parser: 'directive', origin: 'a.ts:1', pattern: 'RULES.#*' },
        { parser: 'directive', origin: 'a.ts:2', pattern: 'GONE.*' },
        { parser: 'directive', origin: 'a.ts:3', key: 'GONE.KEY' },
        { parser: 'literal', origin: 'a.ts:4', pattern: 'ALSO.GONE.*' },
      ],
      catalogue,
    )

    expect(report.stale).toEqual([
      { entry: 'GONE.*', origin: 'a.ts:2' },
      { entry: 'GONE.KEY', origin: 'a.ts:3' },
    ])
  })

  it('should report a key that a parser names and the catalogue lacks as missing, once', (): void => {
    const report: Deleatur.UsageReport = UsageResolver.resolve(
      [
        { parser: 'call', origin: 'a.ts:1', key: 'MENU.NEW' },
        { parser: 'call', origin: 'b.ts:2', key: 'MENU.NEW' },
        { parser: 'call', origin: 'a.ts:3', key: 'HOURS.TITLE' },
        { parser: 'directive', origin: 'a.ts:4', key: 'GONE.KEY' },
      ],
      catalogue,
    )

    expect(report.missing).toEqual([{ key: 'MENU.NEW', origin: 'a.ts:1' }])
  })
})
