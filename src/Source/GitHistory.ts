import DeleaturError from '@/Errors/DeleaturError'
import { spawn, type ChildProcessByStdio } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'

// Starts the line of a commit in the output of git; no line of code starts with it.
const COMMIT: string = '\u0001commit '
// A line that a commit added or removed, not the header that names the file.
const CHANGED: RegExp = /^(?:\+(?!\+\+ )|-(?!-- ))/

/**
 * Asks git when the code of a project last gained or lost a line with a text.
 */
export default class GitHistory {
  private readonly root: string
  private readonly paths: string[]

  /**
   * Create the history of the code of a project.
   *
   * @param {string} root Absolute path of the project root.
   * @param {string[]} include The directories with source code, relative to the root.
   * @param {string[]} exclude The directories to leave out, such as the locale directories.
   *
   * @public
   */
  public static create(root: string, include: string[], exclude: string[]): GitHistory {
    return new GitHistory(root, include, exclude)
  }

  /**
   * Store where to look.
   *
   * @param {string} root Absolute path of the project root.
   * @param {string[]} include The directories with source code, relative to the root.
   * @param {string[]} exclude The directories to leave out, such as the locale directories.
   *
   * @public
   */
  public constructor(root: string, include: string[], exclude: string[]) {
    this.root = root
    this.paths = [...include, ...exclude.map((path: string): string => `:(exclude)${path}`)]
  }

  /**
   * For each text, the day of the last commit that added or removed a line of code holding it,
   * as `2025-03-05`. For a text that the code no longer holds, that is the day its last use
   * went. A text that the code never held is left out. Reads the history once, whatever the
   * number of texts.
   *
   * @param {string[]} texts The texts to look for, such as keys.
   *
   * @throws {DeleaturError} GIT_FAILED when git cannot be asked, as outside a repository.
   *
   * @public
   */
  public async lastChanges(texts: string[]): Promise<Map<string, string>> {
    const days: Map<string, string> = new Map()
    const pending: Set<string> = new Set(texts.filter((text: string): boolean => text.length > 0))
    if (pending.size === 0) {
      return days
    }

    const index: TextIndex = TextIndex.of([...pending])
    const git: ChildProcessByStdio<null, Readable, Readable> = spawn(
      'git',
      // Newest first, each commit as a line with its day, then only the lines it changed.
      [
        'log',
        `--format=${COMMIT}%cs`,
        '-p',
        '-U0',
        '--no-color',
        '--no-ext-diff',
        '--',
        ...this.paths,
      ],
      { cwd: this.root, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    const failure: Promise<string | undefined> = this.failure(git)

    let day: string = ''
    for await (const line of createInterface({ input: git.stdout })) {
      if (line.startsWith(COMMIT) === true) {
        day = line.slice(COMMIT.length)
        continue
      }
      if (CHANGED.test(line) === false) {
        continue
      }

      for (const text of index.within(line)) {
        if (pending.delete(text) === true) {
          days.set(text, day)
        }
      }
      if (pending.size === 0) {
        git.kill()
        break
      }
    }

    const reason: string | undefined = await failure
    if (reason !== undefined && pending.size > 0) {
      throw new DeleaturError(
        'GIT_FAILED',
        `Cannot read the history of ${this.root}: ${reason}`,
        'Run deleatur inside a git repository, or leave out --since and --older-than.',
      )
    }

    return days
  }

  /**
   * Why git failed, once it has ended; undefined when it ended well.
   *
   * @param {ChildProcessByStdio<null, Readable, Readable>} git The running git command.
   *
   * @private
   */
  private failure(git: ChildProcessByStdio<null, Readable, Readable>): Promise<string | undefined> {
    let errors: string = ''
    git.stderr.on('data', (chunk: Buffer): void => {
      errors += chunk.toString()
    })

    return new Promise((resolve: (reason: string | undefined) => void): void => {
      git.on('error', (error: Error): void => resolve(error.message))
      git.on('close', (code: number | null): void =>
        resolve(
          code === 0
            ? undefined
            : errors.trim().length > 0
              ? errors.trim()
              : `git ended with ${String(code)}`,
        ),
      )
    })
  }
}

/**
 * Finds which of many texts a line holds without trying every text: it looks up the first
 * characters at each place of the line.
 */
class TextIndex {
  private readonly length: number
  private readonly byStart: Map<string, string[]> = new Map()

  /**
   * Index the texts.
   *
   * @param {string[]} texts The texts to find; none of them empty.
   *
   * @public
   */
  public static of(texts: string[]): TextIndex {
    return new TextIndex(texts)
  }

  /**
   * Group the texts by their first characters.
   *
   * @param {string[]} texts The texts to find; none of them empty.
   *
   * @public
   */
  public constructor(texts: string[]) {
    this.length = Math.min(4, ...texts.map((text: string): number => text.length))
    for (const text of texts) {
      const start: string = text.slice(0, this.length)
      this.byStart.set(start, [...(this.byStart.get(start) ?? []), text])
    }
  }

  /**
   * The texts that a line holds.
   *
   * @param {string} line The line to look in.
   *
   * @public
   */
  public within(line: string): string[] {
    const found: string[] = []
    for (let at: number = 0; at + this.length <= line.length; at++) {
      for (const text of this.byStart.get(line.slice(at, at + this.length)) ?? []) {
        if (line.startsWith(text, at) === true) {
          found.push(text)
        }
      }
    }

    return found
  }
}
