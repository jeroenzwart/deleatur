import type { Deleatur } from '@@types/Deleatur'
import type { Locale } from '@@types/Locale'
import KeyCatalogue from '@/Locale/KeyCatalogue'

class DuplicateFinder {
  /**
   * The texts that more than one key of the source locale has, with those keys: most keys
   * first. Only a locale file that is read with its texts takes part, which is a JSON file.
   *
   * @param {Locale.Group[]} groups The source locale files with their translations.
   * @param {string[]} unused The keys to leave out, as a report names them.
   *
   * @public
   */
  public find(groups: Locale.Group[], unused: string[]): Deleatur.Duplicate[] {
    const skipped: Set<string> = new Set(unused)
    const keysByText: Map<string, string[]> = new Map()
    for (const group of groups) {
      const prefix: string = group.namespace === undefined ? '' : `${group.namespace}:`
      for (const [path, text] of KeyCatalogue.texts(group.source.tree)) {
        const key: string = `${prefix}${path}`
        if (text !== '' && skipped.has(key) === false) {
          keysByText.set(text, [...(keysByText.get(text) ?? []), key])
        }
      }
    }

    return [...keysByText]
      .filter(([, keys]: [string, string[]]): boolean => keys.length > 1)
      .map(([text, keys]: [string, string[]]): Deleatur.Duplicate => ({ text, keys }))
      .sort(
        (left: Deleatur.Duplicate, right: Deleatur.Duplicate): number =>
          right.keys.length - left.keys.length,
      )
  }
}

const duplicateFinder: DuplicateFinder = new DuplicateFinder()

export default duplicateFinder
