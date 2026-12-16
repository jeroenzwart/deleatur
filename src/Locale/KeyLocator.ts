import type { Deleatur } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import type LocaleFile from '@/Locale/LocaleFile'
import Namespaces from '@/Usage/Namespaces'
import { relative, sep } from 'node:path'

class KeyLocator {
  /**
   * Where the keys stand that can be removed: an unused key in its source locale file, and a
   * key without a source in the translation that has it.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {Deleatur.Report} report The report of an analysis.
   * @param {string} root Directory to name the files from.
   * @param {string} directory Directory that the report names the locale files from.
   *
   * @public
   */
  public locate(
    groups: Locale.Group[],
    report: Deleatur.Report,
    root: string,
    directory: string,
  ): Deleatur.Place[] {
    const orphans: Map<string, string[]> = new Map(
      report.orphans.map((row: Deleatur.Orphaned): [string, string[]] => [row.file, row.keys]),
    )

    return groups.flatMap((group: Locale.Group): Deleatur.Place[] => [
      ...this.places(
        'unused',
        group.source,
        Namespaces.own(group.namespace, report.unused),
        root,
        group.namespace,
      ),
      ...group.others.flatMap((other: LocaleFile): Deleatur.Place[] =>
        this.places('orphan', other, orphans.get(other.nameIn(directory)) ?? [], root),
      ),
    ])
  }

  /**
   * The places of the keys that one file has.
   *
   * @param {Deleatur.Place['kind']} kind Why the keys can be removed.
   * @param {LocaleFile} file The locale file.
   * @param {string[]} keys Keys, as the file names them.
   * @param {string} root Directory to name the file from.
   * @param {string} namespace The namespace to name the keys with, if the report does.
   *
   * @private
   */
  private places(
    kind: Deleatur.Place['kind'],
    file: LocaleFile,
    keys: string[],
    root: string,
    namespace?: string,
  ): Deleatur.Place[] {
    const name: string = relative(root, file.path).split(sep).join('/')

    return keys.flatMap((key: string): Deleatur.Place[] => {
      const line: number | undefined = file.lineOf(key)

      return line === undefined
        ? []
        : [{ kind, key: namespace === undefined ? key : `${namespace}:${key}`, file: name, line }]
    })
  }
}

const keyLocator: KeyLocator = new KeyLocator()

export default keyLocator
