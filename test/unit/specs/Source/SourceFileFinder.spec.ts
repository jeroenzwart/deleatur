import type { Deleatur } from '@@types/Deleatur'
import SourceFileFinder from '@/Source/SourceFileFinder'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { symlinkSync } from 'node:fs'
import { join } from 'node:path'

describe('@/Source/SourceFileFinder', (): void => {
  let directory: TemporaryDirectory

  /**
   * The paths of the files the finder returns.
   *
   * @param {string[]} exclude Optional exclude entries.
   */
  function paths(exclude?: string[]): string[] {
    return SourceFileFinder.find(directory.path, {
      include: ['app'],
      locales: 'app/i18n',
      exclude,
    }).map((file: Deleatur.SourceFile): string => file.path)
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should return the source files under include, sorted, with project-relative paths', (): void => {
    // Arrange
    directory.write('app/b.vue', '<template />')
    directory.write('app/a.ts', "translate('X')")
    directory.write('app/data/menu.json', '{}')
    directory.write('app/page.html', '<p></p>')
    directory.write('app/logo.png', 'png')
    directory.write('app/README.md', '# readme')

    // Act
    const files: Deleatur.SourceFile[] = SourceFileFinder.find(directory.path, {
      include: ['app'],
      locales: 'app/i18n',
    })

    // Assert
    expect(files.map((file: Deleatur.SourceFile): string => file.path)).toEqual([
      'app/a.ts',
      'app/b.vue',
      'app/data/menu.json',
      'app/page.html',
    ])
    expect(files[0]?.content).toBe("translate('X')")
  })

  it('should skip the locale directory and node_modules', (): void => {
    directory.write('app/a.ts', '')
    directory.write('app/i18n/en.json', '{}')
    directory.write('app/node_modules/pkg/index.js', '')

    expect(paths()).toEqual(['app/a.ts'])
  })

  it('should skip files whose path contains an exclude entry', (): void => {
    directory.write('app/a.ts', '')
    directory.write('app/a.spec.ts', '')
    directory.write('app/legacy/old.js', '')
    directory.write('app/legacy/keep.ts', '')

    expect(paths(['.spec.', 'legacy/*.js'])).toEqual(['app/a.ts', 'app/legacy/keep.ts'])
  })

  it('should refuse an include directory that does not exist', (): void => {
    expect((): Deleatur.SourceFile[] =>
      SourceFileFinder.find(directory.path, { include: ['missing'], locales: 'i18n' }),
    ).toThrow(expect.objectContaining({ code: 'SOURCE_UNREADABLE' }))
  })
  it('should follow symbolic links to files and directories, and survive a loop', (): void => {
    directory.write('app/a.ts', '')
    directory.write('shared/b.ts', 'shared')
    symlinkSync(join(directory.path, 'shared'), join(directory.path, 'app/linked'))
    symlinkSync(join(directory.path, 'shared/b.ts'), join(directory.path, 'app/c.ts'))
    symlinkSync(join(directory.path, 'app'), join(directory.path, 'app/loop'))
    symlinkSync(join(directory.path, 'gone'), join(directory.path, 'app/broken.ts'))

    expect(paths()).toEqual(['app/a.ts', 'app/c.ts', 'app/linked/b.ts'])
  })

  it('should also return files with an extension the configuration adds', (): void => {
    directory.write('app/a.ts', '')
    directory.write('app/page.svelte', '')
    directory.write('app/layout.astro', '')
    directory.write('app/notes.txt', '')
    const files: Deleatur.SourceFile[] = SourceFileFinder.find(directory.path, {
      include: ['app'],
      locales: 'app/i18n',
      extensions: ['svelte', '.astro'],
    })

    expect(files.map((file: Deleatur.SourceFile): string => file.path)).toEqual([
      'app/a.ts',
      'app/layout.astro',
      'app/page.svelte',
    ])
  })

  it('should skip the locale directory when it is named by another path', (): void => {
    directory.write('app/a.ts', '')
    directory.write('app/i18n/en.json', '{}')
    symlinkSync(join(directory.path, 'app/i18n'), join(directory.path, 'alias'))
    const files: Deleatur.SourceFile[] = SourceFileFinder.find(directory.path, {
      include: ['app'],
      locales: 'alias',
    })

    expect(files.map((file: Deleatur.SourceFile): string => file.path)).toEqual(['app/a.ts'])
  })
})
