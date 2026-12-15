import type { Lexicon } from '@@types/Lexicon'
import LexiconError from '@/Errors/LexiconError'
import { readdirSync, readFileSync, type Dirent } from 'node:fs'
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
    const localesPath: string = resolve(root, scope.locales)
    const excluded: RegExp[] = (scope.exclude ?? []).map((entry: string): RegExp => {
      return new RegExp(
        entry.replace(REGULAR_EXPRESSION_SPECIAL_CHARACTER, '\\$&').replaceAll('*', '.*'),
        's',
      )
    })

    return scope.include
      .flatMap((directory: string): string[] => this.walk(resolve(root, directory), localesPath))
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
   * node_modules.
   *
   * @param {string} directory Absolute path of the directory.
   * @param {string} localesPath Absolute path of the locale directory.
   *
   * @throws {LexiconError} SOURCE_UNREADABLE when the directory cannot be read.
   *
   * @private
   */
  private walk(directory: string, localesPath: string): string[] {
    if (directory === localesPath) {
      return []
    }

    return this.entries(directory).flatMap((entry: Dirent): string[] => {
      const path: string = join(directory, entry.name)
      if (entry.name === SKIPPED_DIRECTORY) {
        return []
      }
      if (entry.isDirectory() === true) {
        return this.walk(path, localesPath)
      }

      return entry.isFile() ? [path] : []
    })
  }

  /**
   * The entries of a directory.
   *
   * @param {string} directory Absolute path of the directory.
   *
   * @throws {LexiconError} SOURCE_UNREADABLE when the directory cannot be read.
   *
   * @private
   */
  private entries(directory: string): Dirent[] {
    try {
      return readdirSync(directory, { withFileTypes: true })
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
