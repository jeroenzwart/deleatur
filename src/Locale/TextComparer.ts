import type { Deleatur } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import type LocaleFile from '@/Locale/LocaleFile'
import Placeholders from '@/Locale/Placeholders'
import PluralParser from '@/Parser/PluralParser'
import Namespaces from '@/Usage/Namespaces'
import { relative, sep } from 'node:path'

/** A key that a translation and its source both have a text for. */
type Pair = { other: LocaleFile; key: string; source: string; translation: string }
// What a text is without its placeholders, when it has no letter: nothing to translate.
const LETTER: RegExp = /\p{L}/u
const PLACEHOLDER: RegExp = /\{[^{}]*\}|<[^<>]*>|%\w/g

type Sides = { pair: Pair; source: Set<string>; translation: Set<string> }

/**
 * Compares the texts of every translation with those of its source locale file. Only a locale
 * file that is read with its texts takes part, which is a JSON file.
 */
class TextComparer {
  /**
   * The translations whose placeholders are not those of the source text. The plural forms of
   * a key are taken together, because not every form names the number. An unused key and an
   * empty translation do not count.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {string[]} unused The keys no code uses, as a report names them.
   * @param {string} root Directory to name the files from.
   *
   * @public
   */
  public mismatched(groups: Locale.Group[], unused: string[], root: string): Deleatur.Mismatch[] {
    const sides: Map<string, Sides> = new Map()
    for (const pair of this.pairs(groups, unused)) {
      if (pair.translation === '') {
        continue
      }

      const name: string = `${pair.other.path}\n${PluralParser.base(pair.key) ?? pair.key}`
      const side: Sides = sides.get(name) ?? { pair, source: new Set(), translation: new Set() }
      Placeholders.of(pair.source).forEach((found: string): unknown => side.source.add(found))
      Placeholders.of(pair.translation).forEach((found: string): unknown =>
        side.translation.add(found),
      )
      sides.set(name, side)
    }

    return [...sides.values()].flatMap((side: Sides): Deleatur.Mismatch[] => {
      const source: string[] = [...side.source].sort()
      const translation: string[] = [...side.translation].sort()
      if (source.join('\n') === translation.join('\n')) {
        return []
      }

      const line: number | undefined = side.pair.other.lineOf(side.pair.key)

      return [
        {
          file: this.nameOf(side.pair.other, root),
          key: side.pair.key,
          ...(line === undefined ? {} : { line }),
          source,
          translation,
        },
      ]
    })
  }

  /**
   * Per translation, the used keys whose text is empty or the same as that of the source: texts
   * that were probably never translated. A text without a letter outside its placeholders, such
   * as `{count} %`, is the same in every language and does not count.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {string[]} unused The keys no code uses, as a report names them.
   * @param {string} root Directory to name the files from.
   *
   * @public
   */
  public untouched(groups: Locale.Group[], unused: string[], root: string): Deleatur.Untouched[] {
    const keysByFile: Map<string, string[]> = new Map()
    for (const pair of this.pairs(groups, unused)) {
      const same: boolean =
        pair.translation === pair.source && LETTER.test(pair.source.replace(PLACEHOLDER, ''))
      if (same === true || (pair.translation === '' && pair.source !== '')) {
        const file: string = this.nameOf(pair.other, root)
        keysByFile.set(file, [...(keysByFile.get(file) ?? []), pair.key])
      }
    }

    return [...keysByFile].map(([file, keys]: [string, string[]]): Deleatur.Untouched => ({
      file,
      keys,
    }))
  }

  /**
   * The path of a locale file from the root, with `/` separators.
   *
   * @param {LocaleFile} file The locale file.
   * @param {string} root Directory to name the file from.
   *
   * @private
   */
  private nameOf(file: LocaleFile, root: string): string {
    return relative(root, file.path).split(sep).join('/')
  }

  /**
   * Every used key that a translation and its source both have a text for.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {string[]} unused The keys no code uses, as a report names them.
   *
   * @private
   */
  private pairs(groups: Locale.Group[], unused: string[]): Pair[] {
    return groups.flatMap((group: Locale.Group): Pair[] => {
      const skipped: Set<string> = new Set(Namespaces.own(group.namespace, unused))
      const texts: Map<string, string> = new Map(KeyCatalogue.texts(group.source.tree))

      return group.others.flatMap((other: LocaleFile): Pair[] =>
        KeyCatalogue.texts(other.tree).flatMap(([key, translation]: [string, string]): Pair[] => {
          const source: string | undefined = texts.get(key)

          return source === undefined || skipped.has(key) === true
            ? []
            : [{ other, key, source, translation }]
        }),
      )
    })
  }
}

const textComparer: TextComparer = new TextComparer()

export default textComparer
