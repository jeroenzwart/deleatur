// Marks the findings of deleatur in the editor. It runs the deleatur that the project has
// installed and reads its GitLab Code Quality report, so it knows nothing of deleatur's insides.
const { execFile } = require('node:child_process')
const { mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const vscode = require('vscode')

/**
 * Run the deleatur of one project and return the entries of its report.
 *
 * @param {string} folder Absolute path of the project.
 *
 * @returns {Promise<object[]>} The entries; rejects with what deleatur said when it failed.
 */
function findings(folder) {
  const directory = mkdtempSync(join(tmpdir(), 'deleatur-'))
  const report = join(directory, 'report.json')

  return new Promise((resolve, reject) => {
    execFile(
      join(folder, 'node_modules', '.bin', 'deleatur'),
      ['--gitlab', report],
      // The report names its files from CI_PROJECT_DIR. A .cmd file on Windows needs a shell.
      {
        cwd: folder,
        env: { ...process.env, CI_PROJECT_DIR: folder },
        shell: process.platform === 'win32',
      },
      (error, _stdout, stderr) => {
        try {
          if (error !== null) {
            throw new Error(stderr.trim().length > 0 ? stderr.trim() : error.message)
          }
          resolve(JSON.parse(readFileSync(report, 'utf-8')))
        } catch (failure) {
          reject(failure)
        } finally {
          rmSync(directory, { recursive: true, force: true })
        }
      },
    )
  })
}

/**
 * Replace the marks in the editor with what deleatur finds now, in every folder of the workspace.
 *
 * @param {import('vscode').DiagnosticCollection} collection The marks of this extension.
 * @param {import('vscode').OutputChannel} output Where to say why deleatur failed.
 *
 * @returns {Promise<void>}
 */
async function refresh(collection, output) {
  const byFile = new Map()
  for (const { uri } of vscode.workspace.workspaceFolders ?? []) {
    let entries = []
    try {
      entries = await findings(uri.fsPath)
    } catch (error) {
      output.appendLine(error.message)
    }

    for (const entry of entries) {
      const line = entry.location.lines.begin - 1
      const diagnostic = new vscode.Diagnostic(
        new vscode.Range(line, 0, line, Number.MAX_SAFE_INTEGER),
        entry.description,
        entry.severity === 'major'
          ? vscode.DiagnosticSeverity.Error
          : vscode.DiagnosticSeverity.Warning,
      )
      diagnostic.source = 'deleatur'

      const file = join(uri.fsPath, entry.location.path)
      byFile.set(file, [...(byFile.get(file) ?? []), diagnostic])
    }
  }

  collection.clear()
  for (const [file, diagnostics] of byFile) {
    collection.set(vscode.Uri.file(file), diagnostics)
  }
}

/**
 * Mark the findings when the workspace opens, and again each time a file is saved.
 *
 * @param {import('vscode').ExtensionContext} context The context VS Code gives the extension.
 *
 * @returns {Promise<void>}
 */
function activate(context) {
  const collection = vscode.languages.createDiagnosticCollection('deleatur')
  const output = vscode.window.createOutputChannel('Deleatur')
  // shortcut: every save runs deleatur on the whole project (about a second on 3000 files);
  // debounce or scan only the saved file when that gets in the way.
  const again = () => refresh(collection, output)
  context.subscriptions.push(collection, output, vscode.workspace.onDidSaveTextDocument(again))

  return again()
}

module.exports = { activate }
