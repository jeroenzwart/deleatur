import type { Lexicon } from '@@types/Lexicon'
import LexiconError from '@/Errors/LexiconError'
import { readdirSync, readFileSync, realpathSync, statSync, type Stats } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

type Scope = Pick<Lexicon.Config, 'include' | 'locales' | 'exclude'>

const SOURCE_EXTENSION: RegExp = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|vue|json|html)$/
const SKIPPED_DIRECTORY: string = 'node_modules'
const REGULAR_EXPRESSION_SPECIAL_CHARACTER: RegExp = /[.+?^${}()|[\]\\]/g

class SourceFileFinder {
  /**
   * Read every source file under the include directories, sorted by path.
   *
   * @param {string} root Absolute path of the project root.
   * @param {Scope} scope The include directories, the locale directory and the exclude entries.
   *
   * @throws {LexiconError} SOURCE_UNREADABLE when a directory or file cannot be read.
   *
   * @public
   */
  public find(root: string, scope: Scope): Lexicon.SourceFile[] {
    const localesPath: string = this.realPath(resolve(root, scope.locales))
    const visited: Set<string> = new Set()
    const excluded: RegExp[] = (scope.exclude ?? []).map((entry: string): RegExp => {
      return new RegExp(
        entry.replace(REGULAR_EXPRESSION_SPECIAL_CHARACTER, '\\$&').replaceAll('*', '.*'),
        's',
      )
    })

    return scope.include
      .flatMap((directory: string): string[] =>
        this.walk(resolve(root, directory), localesPath, visited),
      )
      .filter((file: string): boolean => SOURCE_EXTENSION.test(file))
      .map((file: string): string => relative(root, file).split(sep).join('/'))
      .filter((path: string): boolean =>
        excluded.every((entry: RegExp): boolean => entry.test(path) === false),
      )
      .sort((left: string, right: string): number => (left < right ? -1 : 1))
      .map((path: string): Lexicon.SourceFile => ({ path, content: this.read(join(root, path)) }))
  }

  /**
   * The absolute paths of all files in a directory tree, without the locale directory and
   * node_modules. Symbolic links are followed; a directory is walked once.
   *
   * @param {string} directory Absolute path of the directory.
   * @param {string} localesPath Real path of the locale directory.
   * @param {Set<string>} visited Real paths of the directories walked so far.
   *
   * @throws {LexiconError} SOURCE_UNREADABLE when the directory cannot be read.
   *
   * @private
   */
  private walk(directory: string, localesPath: string, visited: Set<string>): string[] {
    const realPath: string = this.realPath(directory)
    if (realPath === localesPath || visited.has(realPath) === true) {
      return []
    }
    visited.add(realPath)

    return this.entries(directory).flatMap((name: string): string[] => {
      const path: string = join(directory, name)
      const stats: Stats | undefined = statSync(path, { throwIfNoEntry: false })
      if (name === SKIPPED_DIRECTORY || stats === undefined) {
        return []
      }
      if (stats.isDirectory() === true) {
        return this.walk(path, localesPath, visited)
      }

      return stats.isFile() ? [path] : []
    })
  }

  /**
   * The path with symbolic links and letter case resolved; the path itself when it does not exist.
   *
   * @param {string} path Absolute path.
   *
   * @private
   */
  private realPath(path: string): string {
    try {
      return realpathSync.native(path)
    } catch {
      return path
    }
  }

  /**
   * The names of the entries of a directory.
   *
   * @param {string} directory Absolute path of the directory.
   *
   * @throws {LexiconError} SOURCE_UNREADABLE when the directory cannot be read.
   *
   * @private
   */
  private entries(directory: string): string[] {
    try {
      return readdirSync(directory)
    } catch {
      throw new LexiconError(
        'SOURCE_UNREADABLE',
        `Cannot read the source directory ${directory}.`,
        'Check the "include" entries of the configuration; they are relative to the config file.',
      )
    }
  }

  /**
   * The content of a source file.
   *
   * @param {string} path Absolute path of the file.
   *
   * @throws {LexiconError} SOURCE_UNREADABLE when the file cannot be read.
   *
   * @private
   */
  private read(path: string): string {
    try {
      return readFileSync(path, 'utf-8')
    } catch {
      throw new LexiconError('SOURCE_UNREADABLE', `Cannot read the source file ${path}.`)
    }
  }
}

const sourceFileFinder: SourceFileFinder = new SourceFileFinder()

export default sourceFileFinder
