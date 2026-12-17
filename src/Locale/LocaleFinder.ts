import type { Locale } from '@@types/Locale'
import DeleaturError from '@/Errors/DeleaturError'
import LocaleFile from '@/Locale/LocaleFile'
import { readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

const PATH_SEPARATOR: RegExp = /[\\/]/
const MODULE: RegExp = /\.[cm]?[jt]s$/

class LocaleFinder {
  /**
   * The locale files that belong together: every source file with its translations. With a
   * source such as `en.json`: that file, with every file of the same format next to it. With a
   * source in a language directory, such as `en/common.json`: that file, with the file of that
   * name in every other language directory. With a language directory as source, such as `en`:
   * the same, for every locale file in that directory and in the directories beneath it.
   * A file that another language directory lacks is named as absent.
   *
   * @param {string} directory Absolute path of the locale directory.
   * @param {string} source The source of the configuration, relative to the directory.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the directory or a file cannot be read.
   * @throws {DeleaturError} LOCALE_INVALID when a file does not hold translations.
   *
   * @public
   */
  public find(directory: string, source: string): Locale.Group[] {
    const segments: string[] = source
      .split(PATH_SEPARATOR)
      .filter((segment: string): boolean => segment !== '')
    const language: string = segments[0] as string
    const isDirectory: boolean = this.isDirectory(join(directory, source)) === true
    if (segments.length === 1 && isDirectory === false) {
      return [this.siblings(directory, language)]
    }

    const namespaces: string[] = isDirectory
      ? this.names(join(directory, source), true).filter(
          (name: string): boolean =>
            LocaleFile.supports(name) && this.isDirectory(join(directory, source, name)) === false,
        )
      : [join(...segments.slice(1))]
    if (namespaces.length === 0) {
      throw new DeleaturError(
        'LOCALE_UNREADABLE',
        `The locale directory ${join(directory, source)} holds no locale files.`,
      )
    }

    const sourceDirectory: string = isDirectory ? source : language
    const others: string[] = this.names(directory).filter(
      (name: string): boolean => name !== sourceDirectory,
    )

    // A directory without any of these files is not a language.
    const languages: string[] = others.filter((name: string): boolean =>
      namespaces.some(
        (namespace: string): boolean =>
          this.isDirectory(join(directory, name, namespace)) === false,
      ),
    )

    return namespaces.map((namespace: string): Locale.Group => {
      const paths: string[] = languages.map((name: string): string =>
        join(directory, name, namespace),
      )

      return {
        source: LocaleFile.read(join(directory, sourceDirectory, namespace)),
        others: this.read(paths),
        absent: paths.filter((path: string): boolean => this.isDirectory(path) === undefined),
        ...(isDirectory ? { namespace: this.namespace(namespace) } : {}),
      }
    })
  }

  /**
   * The name of a namespace: the path of its file in the language directory, without extension.
   *
   * @param {string} path Path of the file inside the language directory.
   *
   * @private
   */
  private namespace(path: string): string {
    return path
      .slice(0, path.length - extname(path).length)
      .split(PATH_SEPARATOR)
      .join('/')
  }

  /**
   * A source file with the files of the same format in its directory. A module next to a source
   * module that holds no translations, such as the `index.ts` that loads them, is not one of them.
   *
   * @param {string} directory Absolute path of the locale directory.
   * @param {string} source File name of the source locale.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the directory or a file cannot be read.
   *
   * @private
   */
  private siblings(directory: string, source: string): Locale.Group {
    const others: string[] = this.names(directory).filter(
      (name: string): boolean => name !== source && extname(name) === extname(source),
    )

    return {
      source: LocaleFile.read(join(directory, source)),
      others: others.flatMap((name: string): LocaleFile[] =>
        MODULE.test(name) === true
          ? this.readModule(join(directory, name))
          : this.read([join(directory, name)]),
      ),
    }
  }

  /**
   * The locale files among the paths that exist.
   *
   * @param {string[]} paths Absolute paths.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when a file cannot be read.
   *
   * @private
   */
  private read(paths: string[]): LocaleFile[] {
    return paths
      .filter((path: string): boolean => this.isDirectory(path) === false)
      .map((path: string): LocaleFile => LocaleFile.read(path))
  }

  /**
   * The locale file of a module, when it holds translations.
   *
   * @param {string} path Absolute path of the module.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the file cannot be read.
   *
   * @private
   */
  private readModule(path: string): LocaleFile[] {
    try {
      return this.read([path]).filter(
        (file: LocaleFile): boolean => Object.keys(file.tree).length > 0,
      )
    } catch (error) {
      if (error instanceof DeleaturError && error.code === 'LOCALE_INVALID') {
        return []
      }

      throw error
    }
  }

  /**
   * The names in a directory, sorted; with the paths beneath it when asked.
   *
   * @param {string} directory Absolute path of the directory.
   * @param {boolean} recursive Whether to descend into the directories in it.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the directory cannot be read.
   *
   * @private
   */
  private names(directory: string, recursive: boolean = false): string[] {
    try {
      return readdirSync(directory, { recursive, encoding: 'utf-8' }).sort()
    } catch {
      throw new DeleaturError('LOCALE_UNREADABLE', `Cannot read the locale directory ${directory}.`)
    }
  }

  /**
   * Whether a path is a directory; undefined when nothing is there.
   *
   * @param {string} path Absolute path.
   *
   * @private
   */
  private isDirectory(path: string): boolean | undefined {
    try {
      return statSync(path).isDirectory()
    } catch {
      return undefined
    }
  }
}

const localeFinder: LocaleFinder = new LocaleFinder()

export default localeFinder
