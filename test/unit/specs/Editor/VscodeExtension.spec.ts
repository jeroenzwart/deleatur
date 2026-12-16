import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { chmodSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'

type Diagnostic = { range: { line: number }; message: string; severity: string; source?: string }
type Extension = { activate: (context: { subscriptions: unknown[] }) => Promise<void> }

const marked: Map<string, Diagnostic[]> = new Map()
const logged: string[] = []
let folders: { uri: { fsPath: string } }[] = []
let save: () => Promise<void> = async (): Promise<void> => {}

// Just the part of the VS Code API that the extension uses.
mock.module('vscode', (): object => ({
  DiagnosticSeverity: { Error: 'error', Warning: 'warning' },
  Diagnostic: class {
    public source?: string

    public constructor(
      public range: { line: number },
      public message: string,
      public severity: string,
    ) {}
  },
  Range: class {
    public constructor(public line: number) {}
  },
  Uri: { file: (path: string): string => path },
  languages: {
    createDiagnosticCollection: (): object => ({
      clear: (): void => marked.clear(),
      set: (file: string, diagnostics: Diagnostic[]): void => {
        marked.set(file, diagnostics)
      },
    }),
  },
  window: {
    createOutputChannel: (): object => ({
      appendLine: (line: string): void => {
        logged.push(line)
      },
    }),
  },
  workspace: {
    get workspaceFolders(): { uri: { fsPath: string } }[] {
      return folders
    },
    onDidSaveTextDocument: (listener: () => Promise<void>): object => {
      save = listener

      return {}
    },
  },
}))

const extension: Extension = createRequire(import.meta.url)(
  join(import.meta.dir, '../../../../editor/vscode/extension.js'),
)

describe('editor/vscode/extension', (): void => {
  let directory: TemporaryDirectory

  /**
   * Put a command in the project that stands in for deleatur.
   *
   * @param {string} script What the command does; `$2` is the path behind `--gitlab`.
   */
  function command(script: string): void {
    directory.write('node_modules/.bin/deleatur', `#!/bin/sh\n${script}\n`)
    chmodSync(join(directory.path, 'node_modules/.bin/deleatur'), 0o755)
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
    folders = [{ uri: { fsPath: directory.path } }]
    marked.clear()
    logged.length = 0
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should mark the findings of deleatur in the files of the project', async (): Promise<void> => {
    command(`[ "$1" = --gitlab ] && [ "$CI_PROJECT_DIR" = "${directory.path}" ] && cat > "$2" <<'JSON'
[
  { "description": "MENU.OLD is unused", "severity": "minor",
    "location": { "path": "i18n/en.json", "lines": { "begin": 3 } } },
  { "description": "MENU.NEW is missing", "severity": "major",
    "location": { "path": "src/menu.ts", "lines": { "begin": 1 } } }
]
JSON`)

    await extension.activate({ subscriptions: [] })

    expect(Object.fromEntries(marked)).toEqual({
      [join(directory.path, 'i18n/en.json')]: [
        {
          range: { line: 2 },
          message: 'MENU.OLD is unused',
          severity: 'warning',
          source: 'deleatur',
        },
      ],
      [join(directory.path, 'src/menu.ts')]: [
        {
          range: { line: 0 },
          message: 'MENU.NEW is missing',
          severity: 'error',
          source: 'deleatur',
        },
      ],
    })
  })

  it('should look again when a file is saved', async (): Promise<void> => {
    command('echo "[]" > "$2"')
    await extension.activate({ subscriptions: [] })
    command(
      `echo '[{ "description": "A is unused", "severity": "minor", "location": { "path": "en.json", "lines": { "begin": 1 } } }]' > "$2"`,
    )

    await save()

    expect([...marked.keys()]).toEqual([join(directory.path, 'en.json')])
  })

  it('should say why deleatur failed, and mark nothing', async (): Promise<void> => {
    command('echo "deleatur: CONFIG_INVALID: no source" >&2; exit 2')

    await extension.activate({ subscriptions: [] })

    expect(marked.size).toBe(0)
    expect(logged).toEqual(['deleatur: CONFIG_INVALID: no source'])
  })
})
