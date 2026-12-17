export namespace Deleatur {
  export type Config = {
    /**
     * Directory with the locale files. Holds one file per language (`en.json`), or one directory
     * per language (`en/common.json`). A list of directories when the project has several, each
     * with the same layout: the report then names a locale file from the project root.
     */
    locales: string | string[]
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
    /**
     * Also judge the messages in the `<i18n>` blocks of Vue components: the language that
     * defines which keys a block has, such as `en`. Left out, the blocks are not read.
     */
    blocks?: string
    /** Parsers to run; defaults to the literal parser. The directive parser always runs. */
    parsers?: Parser[]
  }

  export type Parser = {
    name: string
    parse(file: SourceFile, catalogue: Catalogue): Usage[]
    /**
     * The calls of a translate function whose key the parser cannot read, such as
     * `t(item.label)`. A parser that does not know the translate functions leaves this out.
     */
    blind?(file: SourceFile): Blind[]
  }

  /** A call as written, cut off when it is long, with its 1-based line. */
  export type Blind = { call: string; line: number }
  /** A call whose key cannot be read, with `path:line` as origin. */
  export type BlindSpot = { call: string; origin: string }

  /** `path` is relative to the project root, with `/` separators. */
  export type SourceFile = { path: string; content: string }

  /**
   * `line` is 1-based. `namespace` says which namespace the key is read from, in a project with
   * one locale file per namespace. A parser names it only when every use of that key in the file
   * reads from that namespace; without it, the usage counts for every namespace.
   */
  export type KeyUsage = { key: string; line?: number; namespace?: string }
  export type PatternUsage = { pattern: string; line?: number; namespace?: string }
  export type Usage = KeyUsage | PatternUsage

  export type Catalogue = {
    readonly keys: ReadonlySet<string>
    readonly separators: ReadonlySet<string>
    /** Body of a regular-expression character class that matches one key character. */
    readonly keyCharacterClass: string
    has(key: string): boolean
    isParent(path: string): boolean
    /** The keys of every namespace, in a project with one locale file per namespace. */
    readonly namespaces?: ReadonlyMap<string, ReadonlySet<string>>
  }

  export type PropertyOptions = { accessors: string[] }
  export type CallOptions = {
    /** The translate functions, such as `t` and `$t`. */
    functions: string[]
    /** The functions that are called with a namespace, such as `useTranslation`. */
    hooks?: string[]
    /**
     * The functions that are called with a prefix for every key, such as `useTranslations`:
     * after `useTranslations('HomePage')`, `t('title')` is the key `HomePage.title`.
     */
    scopes?: string[]
    /** The namespace of a hook that names none. */
    defaultNamespace?: string
  }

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

  /**
   * A translation whose placeholders are not those of its source text. `file` is relative to
   * the project root, with `/` separators, and `line` is 1-based.
   */
  export type Mismatch = {
    file: string
    key: string
    line?: number
    source: string[]
    translation: string[]
  }

  /**
   * The keys of a translation whose text is empty or the same as that of the source. `file` is
   * relative to the project root, with `/` separators.
   */
  export type Untouched = { file: string; keys: string[] }

  /**
   * Where a key that can be removed stands: `file` is relative to the project root, with `/`
   * separators, and `line` is 1-based.
   */
  export type Place = { kind: 'unused' | 'orphan'; key: string; file: string; line: number }

  /** A text that more than one key of the source locale has. */
  export type Duplicate = { text: string; keys: string[] }

  export type PruneResult = { file: string; removed: number }
  export type LoadedConfig = { root: string; config: Config }

  export type ErrorCode =
    | 'ARGUMENT_INVALID'
    | 'BASELINE_INVALID'
    | 'CONFIG_EXISTS'
    | 'CONFIG_NOT_FOUND'
    | 'GIT_FAILED'
    | 'CONFIG_INVALID'
    | 'LOCALE_UNREADABLE'
    | 'LOCALE_INVALID'
    | 'LOCALE_LAYOUT_UNSUPPORTED'
    | 'LOCALE_UNWRITABLE'
    | 'SOURCE_UNREADABLE'
    | 'PARSER_FAILED'
}
