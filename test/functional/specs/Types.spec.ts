import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { mkdirSync, symlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT: string = resolve(import.meta.dir, '..', '..', '..')
const TSC: string = join(ROOT, 'node_modules', '.bin', 'tsc')
const CONSUMER: string = `import { Deleatur, type DeleaturTypes } from '@jeroenzwart/deleatur'

const config: DeleaturTypes.Config = { locales: 'i18n', source: 'en.json', include: ['src'] }
const report: DeleaturTypes.Report = Deleatur.create(config, '.').analyse()

export default report
`

describe('types', (): void => {
  let project: TemporaryDirectory

  beforeEach((): void => {
    project = TemporaryDirectory.create()
    mkdirSync(join(project.path, 'node_modules', '@jeroenzwart'), { recursive: true })
    symlinkSync(ROOT, join(project.path, 'node_modules', '@jeroenzwart', 'deleatur'), 'dir')
  })

  afterEach((): void => {
    project.remove()
  })

  it('should let a consuming project type its configuration and report', (): void => {
    // Arrange
    const file: string = project.write('consumer.ts', CONSUMER)

    // Act: without skipLibCheck, so the declarations of the package are checked as well.
    const result: SpawnSyncReturns<string> = spawnSync(
      TSC,
      ['--noEmit', '--strict', '--module', 'nodenext', '--types', '', file],
      { cwd: project.path, encoding: 'utf-8' },
    )

    // Assert
    expect(result.stdout).toBe('')
    expect(result.status).toBe(0)
  })
})
