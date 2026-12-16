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
   * @param {string} name File name of the locale file.
   */
  function rewrite(text: string, keys: string[], name: string = 'en.json'): string {
    const path: string = directory.write(name, text)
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

  it('should know the line of a key in a JSON file, also beneath a parent of the same name', (): void => {
    const nested: string = [
      '{',
      '  "list": [{ "title": "No key" }],',
      '  "menu": {',
      '    "title": "Menu"',
      '  },',
      '  "title": "Top"',
      '}',
      '',
    ].join('\n')
    const file: LocaleFile = LocaleFile.read(directory.write('en.json', nested))

    expect(file.lineOf('menu.title')).toBe(4)
    expect(file.lineOf('title')).toBe(6)
    expect(file.lineOf('gone')).toBeUndefined()
    expect(
      LocaleFile.read(directory.write('flat.json', '{\n  "A.ONE": "1",\n  "B": "2"\n}\n')).lineOf(
        'B',
      ),
    ).toBe(3)
  })

  it('should remove a message from a file in the FormatJS extraction format', (): void => {
    const extracted: string = JSON.stringify(
      {
        'inbox.title': { defaultMessage: 'Inbox', description: 'Heading' },
        'inbox.old': { defaultMessage: 'Old' },
      },
      null,
      2,
    )

    expect(rewrite(`${extracted}\n`, ['inbox.old'])).toBe(
      '{\n  "inbox.title": {\n    "defaultMessage": "Inbox",\n    "description": "Heading"\n  }\n}\n',
    )
  })

  describe('with an XLIFF file', (): void => {
    const xliff: string = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<xliff version="1.2" xmlns="urn:oasis:names:tc:xliff:document:1.2">',
      '  <file source-language="en" datatype="plaintext" original="ng2.template">',
      '    <body>',
      '      <trans-unit id="home.title" datatype="html">',
      '        <source>Welcome</source>',
      '        <note priority="1" from="description">The &lt;h1&gt; of the home page</note>',
      '      </trans-unit>',
      '      <trans-unit id="home.old" datatype="html">',
      '        <source>Old</source>',
      '      </trans-unit>',
      "      <trans-unit datatype='html' id='rock &amp; roll'><source>Music</source></trans-unit>",
      '    </body>',
      '  </file>',
      '</xliff>',
      '',
    ].join('\n')

    it('should read the id of every unit as a key, and know its line', (): void => {
      const file: LocaleFile = LocaleFile.read(directory.write('messages.xlf', xliff))

      expect(Object.keys(file.tree)).toEqual(['home.title', 'home.old', 'rock & roll'])
      expect(file.lineOf('home.old')).toBe(9)
    })

    it('should cut a unit out and leave the rest as it was', (): void => {
      expect(rewrite(xliff, ['home.old', 'rock & roll'], 'messages.xlf')).toBe(
        xliff
          .split('\n')
          .filter((_line: string, index: number): boolean => index < 8 || index > 11)
          .join('\n'),
      )
    })

    it('should read the units of XLIFF 2', (): void => {
      const second: string = [
        '<xliff version="2.0" srcLang="en">',
        '  <file id="ngi18n">',
        '    <unit id="save">',
        '      <segment><source>Save</source></segment>',
        '    </unit>',
        '    <unit id="skipped"/>',
        '    <unit id="old">',
        '      <segment><source>Old</source></segment>',
        '    </unit>',
        '  </file>',
        '</xliff>',
        '',
      ].join('\n')

      expect(rewrite(second, ['old'], 'messages.xliff')).toBe(
        second
          .split('\n')
          .filter((_line: string, index: number): boolean => index < 6 || index > 8)
          .join('\n'),
      )
    })
  })

  it('should know the line of a key in a file that is edited as text', (): void => {
    const file: LocaleFile = LocaleFile.read(
      directory.write('en.yml', 'en:\n  menu:\n    home: Home\n    old: Old\n'),
    )

    expect(file.lineOf('menu.old')).toBe(4)
    expect(file.lineOf('menu.gone')).toBeUndefined()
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

  it('should say which file names it can read', (): void => {
    expect(
      ['en.json', 'en.yml', 'en.YAML', 'nl.po', 'en.ts', 'en.mjs', 'en.xlf', 'en.XLIFF'].map(
        LocaleFile.supports,
      ),
    ).toEqual([true, true, true, true, true, true, true, true])
    expect(LocaleFile.supports('en.xml')).toBe(false)
  })

  it('should remove keys from a YAML file and leave the rest as it was written', (): void => {
    const text: string = [
      'en:',
      '  nav:',
      '    home: Home',
      '    old: Old # gone',
      '  legacy:',
      '    only: "Only"',
      '  # a comment that stays',
      '  greeting: >',
      '    Hello',
      '    world',
      '  days:',
      '    - Monday',
      '    - Tuesday',
      "  'title': Title",
      '',
    ].join('\n')
    const file: LocaleFile = LocaleFile.read(directory.write('en.yml', text))

    expect(Object.keys(file.tree)).toEqual([
      'nav.home',
      'nav.old',
      'legacy.only',
      'greeting',
      'days',
      'title',
    ])
    expect(rewrite(text, ['nav.old', 'legacy.only', 'greeting', 'days'], 'en.yml')).toBe(
      "en:\n  nav:\n    home: Home\n  # a comment that stays\n  'title': Title\n",
    )
  })

  it('should refuse YAML it cannot follow, and name the line', (): void => {
    for (const text of ['a: &shared x\n', 'nav: { home: Home }\n', 'a:\n\tb: x\n', '- item\n']) {
      expect((): LocaleFile => LocaleFile.read(directory.write('en.yml', text))).toThrow(
        expect.objectContaining({
          code: 'LOCALE_INVALID',
          message: expect.stringMatching(/en\.yml has YAML on line \d/),
          hint: expect.stringContaining('block style'),
        }),
      )
    }
  })

  it('should remove entries from a PO file and keep the header and the other entries', (): void => {
    const header: string = 'msgid ""\nmsgstr ""\n"Language: nl\\n"\n\n'
    const home: string = '#: src/a.ts:1\nmsgid "nav.home"\nmsgstr "Start"\n\n'
    const old: string = 'msgid ""\n"nav."\n"old"\nmsgstr "Oud"\n\n'
    const title: string = '#~ msgid "gone"\n#~ msgstr "Weg"\n\nmsgid "title"\nmsgstr "Titel"\n'
    const file: LocaleFile = LocaleFile.read(directory.write('nl.po', header + home + old + title))

    expect(Object.keys(file.tree)).toEqual(['nav.home', 'nav.old', 'title'])
    expect(rewrite(header + home + old + title, ['nav.old'], 'nl.po')).toBe(header + home + title)
  })

  it('should refuse a PO file whose entries are not separated by an empty line', (): void => {
    const path: string = directory.write('nl.po', 'msgid "a"\nmsgstr "A"\nmsgid "b"\nmsgstr "B"\n')

    expect((): LocaleFile => LocaleFile.read(path)).toThrow(
      expect.objectContaining({
        code: 'LOCALE_INVALID',
        hint: expect.stringContaining('empty line'),
      }),
    )
  })

  it('should remove keys from a module and leave the rest as it was written', (): void => {
    const text: string = [
      'const en = {',
      "  title: 'Title', // with a comma, in a comment",
      '  nav: {',
      "    home: 'Home',",
      "    old: 'Old', // gone",
      '  },',
      '  legacy: { only: `Only ${1 + 1}` },',
      "  'items.count': (count: number): string => `${count} items`,",
      "  inline: { keep: 'Keep', drop: 'Drop' },",
      "  last: ['a', 'b']",
      '} as const',
      '',
      'export default en',
      '',
    ].join('\n')
    const file: LocaleFile = LocaleFile.read(directory.write('en.ts', text))

    expect(Object.keys(file.tree)).toEqual([
      'title',
      'nav.home',
      'nav.old',
      'legacy.only',
      'items.count',
      'inline.keep',
      'inline.drop',
      'last',
    ])
    expect(rewrite(text, ['nav.old', 'legacy.only', 'inline.drop', 'last'], 'en.ts')).toBe(
      [
        'const en = {',
        "  title: 'Title', // with a comma, in a comment",
        '  nav: {',
        "    home: 'Home',",
        '  },',
        "  'items.count': (count: number): string => `${count} items`,",
        "  inline: { keep: 'Keep', },",
        '} as const',
        '',
        'export default en',
        '',
      ].join('\n'),
    )
  })

  it('should leave alone what it cannot tell apart in a module, and the object that holds it', (): void => {
    const text: string =
      "export default {\n  ...base,\n  nav: {\n    ...base.nav,\n    old: 'Old',\n  },\n  shared,\n  label: label('x'),\n  title: 'Title',\n}\n"
    const file: LocaleFile = LocaleFile.read(directory.write('en.mjs', text))

    expect(Object.keys(file.tree)).toEqual(['nav.old', 'title'])
    expect(rewrite(text, ['nav.old', 'title'], 'en.mjs')).toBe(
      "export default {\n  ...base,\n  nav: {\n    ...base.nav,\n  },\n  shared,\n  label: label('x'),\n}\n",
    )
  })

  it('should read module.exports, and refuse a module without an object as its default', (): void => {
    const common: LocaleFile = LocaleFile.read(
      directory.write('en.cjs', "module.exports = { title: 'Title' }\n"),
    )

    expect(Object.keys(common.tree)).toEqual(['title'])
    expect((): LocaleFile =>
      LocaleFile.read(directory.write('en.ts', "export const en = { title: 'Title' }\n")),
    ).toThrow(expect.objectContaining({ code: 'LOCALE_INVALID' }))
  })
})
