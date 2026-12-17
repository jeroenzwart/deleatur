import type LocaleFile from '@/Locale/LocaleFile'

export namespace Locale {
  export type Tree = Record<string, unknown>

  /** A source locale file with the files that translate it. */
  export type Group = {
    source: LocaleFile
    others: LocaleFile[]
    /** Absolute paths of the files that a language directory lacks while it has other files. */
    absent?: string[]
    /** The name of the namespace, when the source of the project is a language directory. */
    namespace?: string
  }

  /** A file that holds keys and can lose them: a locale file, or a component with messages. */
  export type Removable = {
    readonly path: string
    remove(keys: Iterable<string>): number
    assertWritable(): void
    write(): boolean
  }

  /** The parsed content of a locale file, in one format. */
  export type Document = {
    readonly tree: Tree
    /** The 1-based line a key stands on; undefined when the document lacks the key. */
    lineOf(key: string): number | undefined
    /** Remove the keys the document has; returns how many it had. */
    remove(keys: Iterable<string>): number
    /** The content as text, without the removed keys. */
    serialise(): string
    /** How to make the file writable when it cannot be written back as it is; otherwise undefined. */
    obstacle(): string | undefined
  }

  /**
   * One property of a locale file: the text to cut when it goes, and what lies beneath it. A node
   * without children is a key. An open node holds more than its children and is never cut.
   */
  export type Node = { key: string; start: number; end: number; children?: Node[]; open?: boolean }

  /** Finds the properties of a locale file in one format. */
  export type Scanner = {
    readonly hint: string
    scan(text: string, path: string): Node[]
  }
}
