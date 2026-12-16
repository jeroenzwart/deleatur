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
   * name in every other language directory.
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
    if (segments.length === 1) {
      return [this.siblings(directory, language)]
    }

    const namespace: string = join(...segments.slice(1))
    const others: string[] = this.names(directory).filter(
      (name: string): boolean => name !== language,
    )

    return [
      {
        source: LocaleFile.read(join(directory, language, namespace)),
        others: this.read(others.map((name: string): string => join(directory, name, namespace))),
      },
    ]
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
   * The names in a directory, sorted.
   *
   * @param {string} directory Absolute path of the directory.
   *
   * @throws {DeleaturError} LOCALE_UNREADABLE when the directory cannot be read.
   *
   * @private
   */
  private names(directory: string): string[] {
    try {
      return readdirSync(directory).sort()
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
