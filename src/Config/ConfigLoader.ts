import type { Deleatur } from '@@types/Deleatur'
import DeleaturError from '@/Errors/DeleaturError'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

type Candidate = Record<string, unknown>

const FILE_NAMES: string[] = ['deleatur.config.mjs', 'deleatur.config.js', 'deleatur.config.cjs']

class ConfigLoader {
  /** The names a configuration file can have, in the order they are looked for. */
  public readonly fileNames: readonly string[] = FILE_NAMES

  /**
   * Find, import and validate the configuration file. The directory of the file is the root
   * that the paths in the configuration are relative to.
   *
   * @param {string} workingDirectory Directory to look in.
   * @param {string} explicitPath Optional path of the file, relative to the working directory.
   *
   * @throws {DeleaturError} CONFIG_NOT_FOUND when there is no configuration file.
   * @throws {DeleaturError} CONFIG_INVALID when the file cannot be loaded or a field is invalid.
   *
   * @public
   */
  public async load(
    workingDirectory: string,
    explicitPath?: string,
  ): Promise<Deleatur.LoadedConfig> {
    const path: string = this.locate(workingDirectory, explicitPath)
    const config: unknown = await this.import(path)
    this.validate(config)

    return { root: dirname(path), config }
  }

  /**
   * The absolute path of the configuration file.
   *
   * @param {string} workingDirectory Directory to look in.
   * @param {string | undefined} explicitPath Path given on the command line, if any.
   *
   * @throws {DeleaturError} CONFIG_NOT_FOUND when the file does not exist.
   *
   * @private
   */
  private locate(workingDirectory: string, explicitPath: string | undefined): string {
    const candidates: string[] =
      explicitPath === undefined
        ? FILE_NAMES.map((name: string): string => join(workingDirectory, name))
        : [resolve(workingDirectory, explicitPath)]
    const found: string | undefined = candidates.find((path: string): boolean => existsSync(path))
    if (found === undefined) {
      throw new DeleaturError(
        'CONFIG_NOT_FOUND',
        `No configuration file found: ${candidates.join(', ')}.`,
        'Create deleatur.config.mjs in the project root, or pass --config <path>.',
      )
    }

    return found
  }

  /**
   * The default export of the configuration file.
   *
   * @param {string} path Absolute path of the file.
   *
   * @throws {DeleaturError} CONFIG_INVALID when the file cannot be imported.
   *
   * @private
   */
  private async import(path: string): Promise<unknown> {
    try {
      const module: { default?: unknown } = await import(pathToFileURL(path).href)

      return module.default
    } catch (error) {
      const reason: string = error instanceof Error ? error.message : String(error)

      throw new DeleaturError('CONFIG_INVALID', `Cannot load ${path}: ${reason}`)
    }
  }

  /**
   * Check every field of the configuration.
   *
   * @param {unknown} config The default export of the configuration file.
   *
   * @throws {DeleaturError} CONFIG_INVALID naming the first field that is invalid.
   *
   * @private
   */
  private validate(config: unknown): asserts config is Deleatur.Config {
    if (typeof config !== 'object' || config === null) {
      throw this.invalid('The configuration file must have an object as its default export.')
    }

    const candidate: Candidate = config as Candidate
    if (
      this.isFilledString(candidate.locales) === false &&
      (this.isFilledStringArray(candidate.locales) === false || candidate.locales.length === 0)
    ) {
      throw this.invalid(
        '"locales" must be the path of the directory with the locale files, or a list of such paths.',
      )
    }
    if (this.isFilledString(candidate.source) === false) {
      throw this.invalid('"source" must be the file name of the source locale.')
    }
    if (this.isStringArray(candidate.include) === false || candidate.include.length === 0) {
      throw this.invalid('"include" must be a non-empty array of directories.')
    }
    if (candidate.exclude !== undefined && this.isFilledStringArray(candidate.exclude) === false) {
      throw this.invalid('"exclude" must be an array of non-empty strings.')
    }
    if (
      candidate.extensions !== undefined &&
      this.isFilledStringArray(candidate.extensions) === false
    ) {
      throw this.invalid('"extensions" must be an array of file extensions.')
    }
    if (candidate.ignore !== undefined && this.isFilledStringArray(candidate.ignore) === false) {
      throw this.invalid('"ignore" must be an array of keys or patterns.')
    }
    if (candidate.sentences !== undefined && typeof candidate.sentences !== 'boolean') {
      throw this.invalid('"sentences" must be true or false.')
    }
    if (candidate.blocks !== undefined && this.isFilledString(candidate.blocks) === false) {
      throw this.invalid('"blocks" must be the language that defines the keys of an i18n block.')
    }
    if (candidate.parsers !== undefined && this.isParserArray(candidate.parsers) === false) {
      throw this.invalid('"parsers" must be an array of objects with a name and a parse function.')
    }
  }

  /**
   * A CONFIG_INVALID error.
   *
   * @param {string} message What is wrong.
   *
   * @private
   */
  private invalid(message: string): DeleaturError {
    return new DeleaturError('CONFIG_INVALID', message)
  }

  /**
   * Whether a value is a non-empty string.
   *
   * @param {unknown} value Any value.
   *
   * @private
   */
  private isFilledString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0
  }

  /**
   * Whether a value is an array of strings.
   *
   * @param {unknown} value Any value.
   *
   * @private
   */
  private isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every((item: unknown): boolean => typeof item === 'string')
  }

  /**
   * Whether a value is an array of non-empty strings.
   *
   * @param {unknown} value Any value.
   *
   * @private
   */
  private isFilledStringArray(value: unknown): value is string[] {
    return this.isStringArray(value) && value.every((item: string): boolean => item.length > 0)
  }

  /**
   * Whether a value is an array of parsers.
   *
   * @param {unknown} value Any value.
   *
   * @private
   */
  private isParserArray(value: unknown): value is Deleatur.Parser[] {
    return (
      Array.isArray(value) &&
      value.every((item: unknown): boolean => {
        const parser: Candidate | null =
          typeof item === 'object' ? (item as Candidate | null) : null

        return typeof parser?.name === 'string' && typeof parser.parse === 'function'
      })
    )
  }
}

const configLoader: ConfigLoader = new ConfigLoader()

export default configLoader
