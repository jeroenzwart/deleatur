import GitHistory from '@/Source/GitHistory'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { execFileSync } from 'node:child_process'

describe('@/Source/GitHistory', (): void => {
  let directory: TemporaryDirectory

  /**
   * Run git in the temporary project, as a fixed author on a fixed day.
   *
   * @param {string} date The day of the commit, if the command makes one.
   * @param {string[]} command The git command.
   */
  function git(date: string, ...command: string[]): void {
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...command], {
      cwd: directory.path,
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: `${date}T12:00:00`,
        GIT_COMMITTER_DATE: `${date}T12:00:00`,
      },
      stdio: 'ignore',
    })
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
    git('2025-01-01', 'init')
    directory.write('i18n/en.json', '{ "MENU.HOME": "Home", "MENU.OLD": "Old" }')
    directory.write('src/menu.ts', "t('MENU.HOME')\nt('MENU.OLD')\n")
    git('2025-01-10', 'add', '.')
    git('2025-01-10', 'commit', '-m', 'first')
    directory.write('src/menu.ts', "t('MENU.HOME')\n")
    git('2025-03-05', 'commit', '-am', 'second')
    directory.write('i18n/en.json', '{ "MENU.HOME": "Home", "MENU.OLD": "Older" }')
    git('2025-06-01', 'commit', '-am', 'third')
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should tell on which day each text was last added to or taken from the code', async (): Promise<void> => {
    const history: GitHistory = GitHistory.create(directory.path, ['src'], ['i18n'])

    expect(await history.lastChanges(['MENU.OLD', 'MENU.HOME', 'MENU.NEVER'])).toEqual(
      new Map([
        ['MENU.OLD', '2025-03-05'],
        ['MENU.HOME', '2025-01-10'],
      ]),
    )
  })

  it('should find a text inside a longer one, and nothing for no texts', async (): Promise<void> => {
    const history: GitHistory = GitHistory.create(directory.path, ['src'], ['i18n'])

    expect(await history.lastChanges(['OLD', 'ME'])).toEqual(
      new Map([
        ['OLD', '2025-03-05'],
        ['ME', '2025-03-05'],
      ]),
    )
    expect(await history.lastChanges([])).toEqual(new Map())
  })

  it('should leave the locale directory out, also when it lies in the code', async (): Promise<void> => {
    const history: GitHistory = GitHistory.create(directory.path, ['.'], ['i18n'])

    expect(await history.lastChanges(['MENU.OLD', 'Older'])).toEqual(
      new Map([['MENU.OLD', '2025-03-05']]),
    )
  })

  it('should refuse a project that git knows nothing of', async (): Promise<void> => {
    const loose: TemporaryDirectory = TemporaryDirectory.create()
    const history: GitHistory = GitHistory.create(loose.path, ['src'], [])

    await expect(history.lastChanges(['MENU.OLD'])).rejects.toMatchObject({ code: 'GIT_FAILED' })
    loose.remove()
  })
})
