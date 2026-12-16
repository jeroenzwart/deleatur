export namespace Deleatur {
  export type Config = {
    /**
     * Directory with the locale files. Holds one file per language (`en.json`), or one directory
     * per language (`en/common.json`).
     */
    locales: string
    /**
     * The locale file, inside `locales`, that defines which keys exist. `en.json`: every file of
     * that format in `locales` is cleaned. `en/common.json`: `common.json` in every language
     * directory is. `en`, a language directory: every locale file in every language directory is.
     */
    source: string
    /** Directories with source code. */
    include: string[]
    /** Skip files whose project-relative path contains an entry; `*` matches any run of characters. */
    exclude?: string[]
    /** File extensions to scan besides the built-in ones, without the dot: `['svelte', 'astro']`. */
    extensions?: string[]
    /**
     * Keys that are never reported or removed, whatever the code does: an exact key, or a pattern
     * in which `*` stands for one or more characters.
     */
    ignore?: string[]
    /**
     * Also judge the keys that are sentences, with whitespace or quotes: such a key is used when
     * the code writes its text out. Left out, those keys are never reported or removed.
     */
    sentences?: boolean
    /** Parsers to run; defaults to the literal parser. The directive parser always runs. */
    parsers?: Parser[]
  }

  export type Parser = {
    name: string
    parse(file: SourceFile, catalogue: Catalogue): Usage[]
  }

  /** `path` is relative to the project root, with `/` separators. */
  export type SourceFile = { path: string; content: string }

  /** `line` is 1-based. */
  export type KeyUsage = { key: string; line?: number }
  export type PatternUsage = { pattern: string; line?: number }
  export type Usage = KeyUsage | PatternUsage

  export type Catalogue = {
    readonly keys: ReadonlySet<string>
    readonly separators: ReadonlySet<string>
    /** Body of a regular-expression character class that matches one key character. */
    readonly keyCharacterClass: string
    has(key: string): boolean
    isParent(path: string): boolean
  }

  export type PropertyOptions = { accessors: string[] }
  export type CallOptions = { functions: string[] }

  /** A usage with the parser that found it and `path:line` (or `path`) as origin. */
  export type Finding = Usage & { parser: string; origin: string }

  export type PatternReport = { pattern: string; protects: number; origin: string }
  export type StaleEntry = { entry: string; origin: string }
  /** A key that the code names and the source locale lacks. */
  export type MissingKey = { key: string; origin: string }
  /** The keys of the source locale that another locale file lacks. */
  export type Untranslated = { file: string; keys: string[] }
  export type UsageReport = {
    keys: number
    unused: string[]
    patterns: PatternReport[]
    stale: StaleEntry[]
    missing: MissingKey[]
  }
  /** The keys that a locale file has and its source locale lacks. */
  export type Orphaned = { file: string; keys: string[] }
  export type Report = UsageReport & { untranslated: Untranslated[]; orphans: Orphaned[] }

  export type PruneResult = { file: string; removed: number }
  export type LoadedConfig = { root: string; config: Config }

  export type ErrorCode =
    | 'CONFIG_NOT_FOUND'
    | 'CONFIG_INVALID'
    | 'LOCALE_UNREADABLE'
    | 'LOCALE_INVALID'
    | 'LOCALE_LAYOUT_UNSUPPORTED'
    | 'LOCALE_UNWRITABLE'
    | 'SOURCE_UNREADABLE'
    | 'PARSER_FAILED'
}
