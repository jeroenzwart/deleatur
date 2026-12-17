import type { Deleatur } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import KeyCatalogue from '@/Locale/KeyCatalogue'
import type LocaleFile from '@/Locale/LocaleFile'

// A linked message of vue-i18n, as `@:key`, `@.lower:key`, `@:{'key'}` or `@:(key)`, or a nested
// key of i18next, as `$t(key)` or `$t(key, { … })`.
const LINK: RegExp = /@(?:\.\w+)?:(?:\{'([^']+)'\}|\(([^)]+)\)|([^\s{}%@|()]+))|\$t\(\s*([^\s,)]+)/g
// Where an older vue-i18n ends a linked key: `@:common.save!` links to `common.save`.
const WORD: RegExp = /^[\w.-]+/
const NAMESPACE_SEPARATOR: string = ':'
const PARSER: string = 'linked'

/**
 * Reads from the texts of the locale files which keys they link to. Such a key is used by a
 * text and not by the code, so no parser finds it. Only a locale file that is read with its
 * texts takes part, which is a JSON file.
 */
class LinkedMessages {
  /**
   * The keys that a text of any locale file links to, as usages. A link to a key that does not
   * exist is left out: the text may not be meant as a link.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public usages(groups: Locale.Group[], catalogue: Deleatur.Catalogue): Deleatur.Finding[] {
    return groups
      .flatMap((group: Locale.Group): LocaleFile[] => [group.source, ...group.others])
      .flatMap((file: LocaleFile): Deleatur.Finding[] =>
        KeyCatalogue.texts(file.tree)
          .flatMap(([, text]: [string, string]): string[] => this.linked(text))
          .filter((key: string): boolean => this.exists(key, catalogue))
          .map((key: string): Deleatur.Finding => ({ key, parser: PARSER, origin: file.path })),
      )
  }

  /**
   * What the links of one text name, as written and cut off where an older vue-i18n ends a key.
   *
   * @param {string} text The text of a key.
   *
   * @private
   */
  private linked(text: string): string[] {
    return [...text.matchAll(LINK)].flatMap((match: RegExpExecArray): string[] => {
      const written: string = (match[1] ?? match[2] ?? match[3] ?? match[4]) as string

      return [written, WORD.exec(written)?.[0] ?? written]
    })
  }

  /**
   * Whether a key exists: in the namespace it names, as in `common:save`, or in any.
   *
   * @param {string} key A key as a text names it.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private exists(key: string, catalogue: Deleatur.Catalogue): boolean {
    const end: number = key.indexOf(NAMESPACE_SEPARATOR)
    const ofNamespace: ReadonlySet<string> | undefined =
      end === -1 ? undefined : catalogue.namespaces?.get(key.slice(0, end))

    return ofNamespace === undefined ? catalogue.has(key) : ofNamespace.has(key.slice(end + 1))
  }
}

const linkedMessages: LinkedMessages = new LinkedMessages()

export default linkedMessages
