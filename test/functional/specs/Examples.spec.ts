import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, statSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT: string = resolve(import.meta.dir, '..', '..', '..')
const CLI: string = join(ROOT, 'dist', 'bin', 'deleatur.js')
const EXAMPLES: string[] = [
  'i18next-react',
  'i18next-namespaces',
  'vue-i18n',
  'ngx-translate',
  'react-intl',
  'next-intl',
  'paraglide',
  'intl-t',
  'typesafe-i18n',
  'i18n-js',
  'lingui',
]

/**
 * Run the built command with Node, the way a consuming project does.
 *
 * @param {string} workingDirectory The project to run in.
 * @param {string[]} argv Command-line arguments.
 */
function deleatur(workingDirectory: string, argv: string[]): SpawnSyncReturns<string> {
  return spawnSync('node', [CLI, ...argv], { cwd: workingDirectory, encoding: 'utf-8' })
}

/**
 * Every file in a directory tree with its content, to prove that nothing changed.
 *
 * @param {string} directory The directory to read.
 */
function contents(directory: string): Record<string, string> {
  const files: Record<string, string> = {}
  for (const name of readdirSync(directory, { recursive: true, encoding: 'utf-8' })) {
    const path: string = join(directory, name)
    if (statSync(path).isFile() === true) {
      files[name] = readFileSync(path, 'utf-8')
    }
  }

  return files
}

describe('examples', (): void => {
  for (const name of EXAMPLES) {
    describe(name, (): void => {
      const example: string = join(ROOT, 'examples', name)
      let copy: TemporaryDirectory

      beforeEach((): void => {
        // A copy lives outside this package, so it needs the package installed to import it.
        copy = TemporaryDirectory.create().copyFrom(example)
        mkdirSync(join(copy.path, 'node_modules', '@jeroenzwart'), { recursive: true })
        symlinkSync(ROOT, join(copy.path, 'node_modules', '@jeroenzwart', 'deleatur'), 'dir')
      })

      afterEach((): void => {
        copy.remove()
      })

      it('should report with --dry-run what the example expects, and change no file', (): void => {
        // Arrange
        const before: Record<string, string> = contents(example)

        // Act
        const result: SpawnSyncReturns<string> = deleatur(example, ['--dry-run'])

        // Assert
        expect(result.stderr).toBe('')
        expect(result.stdout).toBe(readFileSync(join(example, 'expected-report.txt'), 'utf-8'))
        expect(result.status).toBe(0)
        expect(contents(example)).toEqual(before)
      })

      it('should leave no unused key behind after --write', (): void => {
        // Arrange
        const expected: string = readFileSync(join(example, 'expected-report.txt'), 'utf-8')
        const used: string = /^\d+ keys, (\d+) used/.exec(expected)?.[1] as string

        // Act
        const written: SpawnSyncReturns<string> = deleatur(copy.path, ['--write'])
        const again: SpawnSyncReturns<string> = deleatur(copy.path, ['--dry-run'])

        // Assert
        expect(written.stderr).toBe('')
        expect(written.stdout).toContain('Removed ')
        expect(again.stdout).toStartWith(`${used} keys, ${used} used, 0 unused\n`)
        expect(again.stdout).not.toContain('Would remove')
      })
    })
  }
})
