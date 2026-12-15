import LocaleFile from '@/Locale/LocaleFile'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { chmodSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('@/Locale/LocaleFile', (): void => {
  let directory: TemporaryDirectory

  /**
   * Write a locale file, remove keys from it, write it back and return the new content.
   *
   * @param {string} text Content of the locale file.
   * @param {string[]} keys Keys to remove.
   */
  function rewrite(text: string, keys: string[]): string {
    const path: string = directory.write('en.json', text)
    const file: LocaleFile = LocaleFile.read(path)
    file.remove(keys)
    file.write()

    return readFileSync(path, 'utf-8')
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should remove keys from a flat file and keep order, indentation and final newline', (): void => {
    const path: string = directory.write(
      'en.json',
      '{\n  "A.ONE": "1",\n  "A.TWO": "2",\n  "B": "3"\n}\n',
    )
    const file: LocaleFile = LocaleFile.read(path)

    expect(file.remove(['A.TWO', 'MISSING'])).toBe(1)
    expect(file.write()).toBe(true)
    expect(readFileSync(path, 'utf-8')).toBe('{\n  "A.ONE": "1",\n  "B": "3"\n}\n')
  })

  it('should remove a flat key without touching keys it is a prefix of', (): void => {
    const text: string = '{\n  "HOURS.BREAK": "1",\n  "HOURS.BREAK.CLOCKED": "2"\n}\n'

    expect(rewrite(text, ['HOURS.BREAK'])).toBe('{\n  "HOURS.BREAK.CLOCKED": "2"\n}\n')
  })

  it('should remove keys from a nested file and drop parents that end up empty', (): void => {
    const path: string = directory.write(
      'en.json',
      '{\n  "common": {\n    "save": "Save",\n    "old": "Old"\n  },\n  "legacy": {\n    "only": "Only"\n  }\n}\n',
    )
    const file: LocaleFile = LocaleFile.read(path)

    expect(file.remove(['common.old', 'legacy.only'])).toBe(2)
    expect(file.write()).toBe(true)
    expect(readFileSync(path, 'utf-8')).toBe('{\n  "common": {\n    "save": "Save"\n  }\n}\n')
  })

  it('should keep a nested parent when asked to remove it as if it were a key', (): void => {
    const text: string = '{\n  "common": {\n    "save": "Save"\n  }\n}\n'
    const file: LocaleFile = LocaleFile.read(directory.write('en.json', text))

    expect(file.remove(['common', 'common.save.deeper'])).toBe(0)
  })

  it('should keep four-space and tab indentation and a missing final newline', (): void => {
    expect(rewrite('{\n    "A": "1",\n    "B": "2"\n}', ['B'])).toBe('{\n    "A": "1"\n}')
    expect(rewrite('{\n\t"A": "1",\n\t"B": "2"\n}\n', ['B'])).toBe('{\n\t"A": "1"\n}\n')
  })

  it('should keep values that are not strings as they are', (): void => {
    const text: string =
      '{\n  "a": {\n    "list": [\n      "x"\n    ],\n    "none": null,\n    "old": "Old"\n  }\n}\n'

    expect(rewrite(text, ['a.old'])).toBe(
      '{\n  "a": {\n    "list": [\n      "x"\n    ],\n    "none": null\n  }\n}\n',
    )
  })

  it('should not write a file from which nothing was removed', (): void => {
    const path: string = directory.write('en.json', '{"A":"1"}')
    const file: LocaleFile = LocaleFile.read(path)

    expect(file.remove(['MISSING'])).toBe(0)
    expect(file.write()).toBe(false)
    expect(readFileSync(path, 'utf-8')).toBe('{"A":"1"}')
  })

  it('should accept a file whose layout it can reproduce', (): void => {
    const file: LocaleFile = LocaleFile.read(directory.write('en.json', '{\n  "A": "1"\n}\n'))

    expect((): void => file.assertWritable()).not.toThrow()
  })

  it('should refuse to rewrite a file whose layout it cannot reproduce', (): void => {
    for (const text of ['{"A":"1","B":"2"}', '{ "A" : "1" }\n', '{\r\n  "A": "1"\r\n}\r\n']) {
      const file: LocaleFile = LocaleFile.read(directory.write('odd.json', text))

      expect((): void => file.assertWritable()).toThrow(
        expect.objectContaining({ code: 'LOCALE_LAYOUT_UNSUPPORTED' }),
      )
    }
  })

  it('should remove a dotted top-level key from a file that also has nested values', (): void => {
    const text: string = '{\n  "HOURS.OLD": "b",\n  "ITEMS": {\n    "one": "1"\n  }\n}\n'

    expect(rewrite(text, ['HOURS.OLD'])).toBe('{\n  "ITEMS": {\n    "one": "1"\n  }\n}\n')
  })

  // Root may write to a read-only file, so there is nothing to refuse.
  it.skipIf(process.getuid?.() === 0)(
    'should refuse to rewrite a file it may not write to',
    (): void => {
      const path: string = directory.write('en.json', '{\n  "A": "1"\n}\n')
      chmodSync(path, 0o444)
      const file: LocaleFile = LocaleFile.read(path)

      expect((): void => file.assertWritable()).toThrow(
        expect.objectContaining({ code: 'LOCALE_UNWRITABLE' }),
      )
    },
  )

  it('should read a file with a byte order mark and keep the mark', (): void => {
    expect(rewrite('\uFEFF{\n  "A": "1",\n  "B": "2"\n}\n', ['B'])).toBe('\uFEFF{\n  "A": "1"\n}\n')
  })

  it('should say that keys that look like numbers must come first', (): void => {
    const text: string = '{\n  "unknown": "Oops",\n  "404": "Not found"\n}\n'
    const file: LocaleFile = LocaleFile.read(directory.write('en.json', text))

    expect((): void => file.assertWritable()).toThrow(
      expect.objectContaining({
        code: 'LOCALE_LAYOUT_UNSUPPORTED',
        hint: expect.stringContaining('look like numbers'),
      }),
    )
  })

  it('should refuse a missing file and invalid JSON', (): void => {
    expect((): LocaleFile => LocaleFile.read(join(directory.path, 'none.json'))).toThrow(
      expect.objectContaining({ code: 'LOCALE_UNREADABLE' }),
    )
    expect((): LocaleFile => LocaleFile.read(directory.write('bad.json', '{ nope'))).toThrow(
      expect.objectContaining({ code: 'LOCALE_UNREADABLE' }),
    )
  })

  it('should refuse a file that does not contain an object', (): void => {
    expect((): LocaleFile => LocaleFile.read(directory.write('list.json', '["a"]'))).toThrow(
      expect.objectContaining({ code: 'LOCALE_INVALID' }),
    )
  })
})
