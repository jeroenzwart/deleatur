import type { Deleatur } from '@@types/Deleatur'
import ReportWriter from '@/Cli/ReportWriter'
import { describe, expect, it } from 'bun:test'

describe('@/Cli/ReportWriter', (): void => {
  const report: Deleatur.Report = {
    keys: 7,
    unused: ['HOURS.OLD', 'DEAD.KEY'],
    patterns: [
      { pattern: 'MENU.ITEM.*', protects: 2, origin: 'app/src/menu.ts:1' },
      { pattern: '*.ERROR.#*', protects: 1, origin: 'app/src/errors.ts:2' },
      { pattern: 'RULES.#*', protects: 1, origin: 'app/src/errors.ts:1' },
    ],
    stale: [{ entry: 'GONE.*', origin: 'app/src/stale.ts:1' }],
    missing: [],
    untranslated: [],
    orphans: [],
  }

  it('should write the summary, the unused keys, the patterns and the stale entries', (): void => {
    const text: string = ReportWriter.write(report)

    expect(text).toStartWith('7 keys, 5 used, 2 unused\n')
    expect(text).toMatch(/^Unused keys\n {2}HOURS\.OLD\n {2}DEAD\.KEY$/m)
    expect(text).toMatch(/^\s+2\s+MENU\.ITEM\.\*\s+app\/src\/menu\.ts:1$/m)
    expect(text).toMatch(/^\s+1\s+\*\.ERROR\.#\*\s+app\/src\/errors\.ts:2$/m)
    expect(text).toMatch(/^\s+GONE\.\*\s+app\/src\/stale\.ts:1$/m)
    expect(text).toEndWith(
      'Run "deleatur --write" to remove the unused keys from every locale file.\n',
    )
  })

  it('should replace the advice by the files that lost keys once they are removed', (): void => {
    const written: string = ReportWriter.write(report, [
      { file: 'en.json', removed: 2 },
      { file: 'nl.json', removed: 1 },
      { file: 'de.json', removed: 0 },
    ])

    expect(written).toContain('Removed 2 keys from en.json\n')
    expect(written).toContain('Removed 1 key from nl.json\n')
    expect(written).not.toContain('de.json')
    expect(written).not.toContain('Run "deleatur --write"')
  })

  it('should say what would be removed for a dry run', (): void => {
    const written: string = ReportWriter.write(
      report,
      [
        { file: 'en.json', removed: 2 },
        { file: 'nl.json', removed: 1 },
      ],
      true,
    )

    expect(written).toContain('Would remove 2 keys from en.json\n')
    expect(written).toContain('Would remove 1 key from nl.json\n')
    expect(written).not.toContain('Run "deleatur --write"')
  })

  it('should write only the summary when there is nothing to report', (): void => {
    const clean: string = ReportWriter.write({
      keys: 3,
      unused: [],
      patterns: [],
      stale: [],
      missing: [],
      untranslated: [],
      orphans: [],
    })

    expect(clean).toBe('3 keys, 3 used, 0 unused\n')
  })

  it('should write the keys the source locale lacks and count those other files lack', (): void => {
    const text: string = ReportWriter.write({
      ...report,
      missing: [{ key: 'MENU.NEW', origin: 'app/src/menu.ts:4' }],
      untranslated: [{ file: 'nl.json', keys: ['HOURS.TITLE', 'RULES.#MAX'] }],
      orphans: [{ file: 'de.json', keys: ['GONE.KEY'] }],
    })

    expect(text).toContain(
      'Keys the code uses that the source locale lacks\n  MENU.NEW  app/src/menu.ts:4\n',
    )
    expect(text).toContain('Keys missing from other locale files\n  2  nl.json\n')
    expect(text).toContain('Keys that only another locale file has\n  1  de.json\n')
  })

  it('should write the keys with the same text when they are given', (): void => {
    const duplicates: Deleatur.Duplicate[] = [
      { text: 'Save', keys: ['form.save', 'menu.save'] },
      { text: 'A\nB', keys: ['a', 'b'] },
    ]

    expect(ReportWriter.write(report, undefined, false, { duplicates })).toContain(
      '\n\nKeys with the same text\n  "Save"  form.save, menu.save\n  "A\\nB"  a, b\n\n',
    )
    expect(
      JSON.parse(ReportWriter.json(report, undefined, false, { duplicates })).duplicates,
    ).toEqual(duplicates)
    expect(JSON.parse(ReportWriter.json(report))).not.toHaveProperty('duplicates')
  })

  it('should write behind an unused key since when the code no longer names it', (): void => {
    const lastUsed: Map<string, string> = new Map([['HOURS.OLD', '2025-03-05']])

    expect(ReportWriter.write(report, undefined, false, { lastUsed })).toContain(
      'Unused keys\n  HOURS.OLD  last in the code on 2025-03-05\n  DEAD.KEY\n',
    )
    expect(JSON.parse(ReportWriter.json(report, undefined, false, { lastUsed })).lastUsed).toEqual({
      'HOURS.OLD': '2025-03-05',
    })
  })

  it('should advise --write when only another locale file has keys to lose', (): void => {
    const text: string = ReportWriter.write({
      ...report,
      unused: [],
      orphans: [{ file: 'de.json', keys: ['GONE.KEY'] }],
    })

    expect(text).toEndWith(
      'Run "deleatur --write" to remove the unused keys from every locale file.\n',
    )
  })

  it('should write the report as JSON, with what was removed once keys are removed', (): void => {
    const analysed: Record<string, unknown> = JSON.parse(ReportWriter.json(report))
    const pruned: Record<string, unknown> = JSON.parse(
      ReportWriter.json(report, [{ file: 'en.json', removed: 2 }], true),
    )

    expect(analysed).toEqual({ ...report, used: 5 })
    expect(pruned).toEqual({
      ...report,
      used: 5,
      removed: [{ file: 'en.json', removed: 2 }],
      dryRun: true,
    })
  })

  it('should list the translations whose placeholders differ, also as JSON', (): void => {
    const mismatched: Deleatur.Mismatch[] = [
      { file: 'i18n/nl.json', key: 'HOURS.TOTAL', line: 3, source: ['{count}'], translation: [] },
      { file: 'i18n/de.json', key: 'BY', source: ['<b>', '{name}'], translation: ['{nom}'] },
    ]

    expect(ReportWriter.write(report, undefined, false, { mismatched })).toContain(
      'Translations whose placeholders differ from the source\n' +
        '  i18n/nl.json  HOURS.TOTAL  nothing  instead of {count}\n' +
        '  i18n/de.json  BY           {nom}    instead of <b> {name}\n',
    )
    expect(ReportWriter.write(report, undefined, false, { mismatched: [] })).not.toContain(
      'placeholders',
    )
    expect(
      JSON.parse(ReportWriter.json(report, undefined, false, { mismatched })).mismatched,
    ).toEqual(mismatched)
  })

  it('should count the translations that are empty or the same as the source', (): void => {
    const untouched: Deleatur.Untouched[] = [{ file: 'i18n/nl.json', keys: ['TITLE', 'EMPTY'] }]

    expect(ReportWriter.write(report, undefined, false, { untouched })).toContain(
      'Translations that are empty or the same as the source\n  2  i18n/nl.json\n',
    )
    expect(
      JSON.parse(ReportWriter.json(report, undefined, false, { untouched })).untouched,
    ).toEqual(untouched)
    expect(JSON.parse(ReportWriter.json(report))).not.toHaveProperty('untouched')
  })

  it('should list the calls whose key cannot be read, also as JSON', (): void => {
    const blind: Deleatur.BlindSpot[] = [
      { call: 't(key)', origin: 'src/a.ts:3' },
      { call: '$t(item.label)', origin: 'src/Menu.vue:12' },
    ]

    expect(ReportWriter.write(report, undefined, false, { blind })).toContain(
      'Calls whose key cannot be read\n' +
        '  t(key)          src/a.ts:3\n' +
        '  $t(item.label)  src/Menu.vue:12\n',
    )
    expect(JSON.parse(ReportWriter.json(report, undefined, false, { blind })).blind).toEqual(blind)
  })
})
