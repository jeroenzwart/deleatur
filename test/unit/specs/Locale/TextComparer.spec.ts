import type { Locale } from '@@types/Locale'
import LocaleFinder from '@/Locale/LocaleFinder'
import TextComparer from '@/Locale/TextComparer'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { join } from 'node:path'

describe('@/Locale/TextComparer', (): void => {
  let directory: TemporaryDirectory

  /**
   * The locale files of the temporary project, with these texts.
   *
   * @param {Record<string, unknown>} source The content of the source locale file.
   * @param {Record<string, unknown>} translation The content of its translation.
   */
  function groups(
    source: Record<string, unknown>,
    translation: Record<string, unknown>,
  ): Locale.Group[] {
    directory.write('i18n/en.json', JSON.stringify(source, null, 2))
    directory.write('i18n/nl.json', JSON.stringify(translation, null, 2))

    return LocaleFinder.find(join(directory.path, 'i18n'), 'en.json')
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should report a translation whose placeholders are not those of the source', (): void => {
    const found: Locale.Group[] = groups(
      { HOURS: { TOTAL: '{count} hours', BY: 'By <b>{name}</b>' }, TITLE: 'Hours' },
      { HOURS: { TOTAL: '{aantal} uur', BY: 'Door <b>{name}</b>' }, TITLE: 'Uren' },
    )

    expect(TextComparer.mismatched(found, [], directory.path)).toEqual([
      {
        file: 'i18n/nl.json',
        key: 'HOURS.TOTAL',
        line: 3,
        source: ['{count}'],
        translation: ['{aantal}'],
      },
    ])
  })

  it('should leave out an unused key, a key without a translation and an empty translation', (): void => {
    const found: Locale.Group[] = groups(
      { OLD: '{count} old', NEW: '{count} new', EMPTY: '{count} empty' },
      { OLD: 'oud', EMPTY: '' },
    )

    expect(TextComparer.mismatched(found, ['OLD'], directory.path)).toEqual([])
  })

  it('should take the plural forms of a key together', (): void => {
    const found: Locale.Group[] = groups(
      { ITEM_one: 'One item', ITEM_other: '{{count}} items', DAY_one: '{{count}} day' },
      { ITEM_one: '{{count}} ding', ITEM_other: '{{count}} dingen', DAY_one: 'Een dag' },
    )

    expect(TextComparer.mismatched(found, [], directory.path)).toEqual([
      { file: 'i18n/nl.json', key: 'DAY_one', line: 4, source: ['{{count}}'], translation: [] },
    ])
  })

  it('should report the translations that are empty or the same as the source', (): void => {
    groups(
      { TITLE: 'Hours', SAVE: 'Save', EMPTY: 'Empty', COUNT: '{count} %', OLD: 'Old', NEW: 'New' },
      { TITLE: 'Hours', SAVE: 'Opslaan', EMPTY: '', COUNT: '{count} %', OLD: 'Old' },
    )
    directory.write('i18n/de.json', '{ "SAVE": "Speichern" }')

    expect(
      TextComparer.untouched(
        LocaleFinder.find(join(directory.path, 'i18n'), 'en.json'),
        ['OLD'],
        directory.path,
      ),
    ).toEqual([{ file: 'i18n/nl.json', keys: ['TITLE', 'EMPTY'] }])
  })
})
