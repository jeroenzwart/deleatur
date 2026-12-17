import DeleaturCommand from '@/Cli/DeleaturCommand'
import { fixturePath } from '#test/helpers/Fixtures'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it, spyOn, type Mock } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'

type WriteSpy = Mock<typeof process.stdout.write>

describe('@/Cli/DeleaturCommand', (): void => {
  let directory: TemporaryDirectory
  let stdout: WriteSpy
  let stderr: WriteSpy

  /**
   * Everything written to a spied stream, joined.
   *
   * @param {WriteSpy} spy The stream spy.
   */
  function written(spy: WriteSpy): string {
    return spy.mock.calls.map((call: unknown[]): string => String(call[0])).join('')
  }

  /**
   * Run the command in the temporary project.
   *
   * @param {string[]} argv Command-line arguments.
   */
  function run(argv: string[]): Promise<number> {
    return DeleaturCommand.create(argv, directory.path).run()
  }

  /**
   * The content of the source locale file of the temporary project.
   */
  function sourceLocale(): string {
    return readFileSync(join(directory.path, 'app/i18n/en.json'), 'utf-8')
  }

  /**
   * Run git in the temporary project, as a fixed author.
   *
   * @param {string | undefined} date The moment of the commit, if it is not now.
   * @param {string[]} command The git command.
   */
  function git(date: string | undefined, ...command: string[]): void {
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...command], {
      cwd: directory.path,
      env: {
        ...process.env,
        ...(date === undefined ? {} : { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }),
      },
      stdio: 'ignore',
    })
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create().copyFrom(fixturePath('flat-project'))
    stdout = spyOn(process.stdout, 'write').mockImplementation((): boolean => true)
    stderr = spyOn(process.stderr, 'write').mockImplementation((): boolean => true)
  })

  afterEach((): void => {
    stdout.mockRestore()
    stderr.mockRestore()
    directory.remove()
  })

  it('should print the usage for --help', async (): Promise<void> => {
    expect(await run(['--help'])).toBe(0)
    expect(written(stdout)).toStartWith('Usage: deleatur')
  })

  it('should report and change nothing by default', async (): Promise<void> => {
    const before: string = sourceLocale()

    expect(await run([])).toBe(0)
    expect(written(stdout)).toContain('7 keys, 5 used, 2 unused')
    expect(sourceLocale()).toBe(before)
  })

  it('should remove the unused keys with --write', async (): Promise<void> => {
    expect(await run(['--write'])).toBe(0)
    expect(written(stdout)).toContain('Removed 2 keys from en.json')
    expect(Object.keys(JSON.parse(sourceLocale()))).toHaveLength(5)
  })

  it('should say what --write would remove with --dry-run, and change nothing', async (): Promise<void> => {
    const before: string = sourceLocale()

    expect(await run(['--dry-run'])).toBe(0)
    expect(written(stdout)).toContain(
      'Would remove 2 keys from en.json\nWould remove 1 key from nl.json',
    )
    expect(sourceLocale()).toBe(before)
  })

  it('should let --dry-run win from --write', async (): Promise<void> => {
    const before: string = sourceLocale()

    expect(await run(['--write', '--dry-run'])).toBe(0)
    expect(sourceLocale()).toBe(before)
  })

  it('should fail a dry run on a locale file that --write could not rewrite', async (): Promise<void> => {
    directory.write('app/i18n/nl.json', '{"DEAD.KEY":"x"}')

    expect(await run(['--dry-run'])).toBe(1)
    expect(written(stderr)).toStartWith('deleatur: LOCALE_LAYOUT_UNSUPPORTED: ')
  })

  it('should have nothing left to do on a second --write', async (): Promise<void> => {
    await run(['--write'])
    const afterFirst: string = sourceLocale()
    stdout.mockClear()

    expect(await run(['--write'])).toBe(0)
    expect(written(stdout)).toStartWith('5 keys, 5 used, 0 unused\n')
    expect(written(stdout)).not.toContain('Removed')
    expect(sourceLocale()).toBe(afterFirst)
  })

  it('should load the file named by --config', async (): Promise<void> => {
    renameSync(join(directory.path, 'deleatur.config.mjs'), join(directory.path, 'unused.mjs'))
    directory.write(
      'tools/other.mjs',
      "export default { locales: '../app/i18n', source: 'en.json', include: ['../app'] }",
    )

    expect(await run(['--config', 'tools/other.mjs'])).toBe(0)
    expect(written(stdout)).toContain('7 keys, 5 used, 2 unused')
  })

  it('should remove the keys that only another locale file has with --write', async (): Promise<void> => {
    directory.write('app/i18n/nl.json', '{\n  "HOURS.TITLE": "Uren",\n  "GONE.KEY": "Weg"\n}\n')

    expect(await run(['--check'])).toBe(1)
    expect(await run(['--write'])).toBe(0)
    expect(written(stdout)).toContain('Keys that only another locale file has\n  1  nl.json')
    expect(written(stdout)).toContain('Removed 1 key from nl.json')
    expect(readFileSync(join(directory.path, 'app/i18n/nl.json'), 'utf-8')).toBe(
      '{\n  "HOURS.TITLE": "Uren"\n}\n',
    )
  })

  it('should exit with 1 for --check while unused keys remain', async (): Promise<void> => {
    expect(await run(['--check'])).toBe(1)
    expect(await run(['--check', '--dry-run'])).toBe(1)
    expect(await run(['--check', '--write'])).toBe(0)
    expect(await run(['--check'])).toBe(0)
  })

  it('should exit with 1 for --check when the code uses a key that is missing', async (): Promise<void> => {
    directory.write(
      'missing.mjs',
      "export default { locales: 'app/i18n', source: 'en.json', include: ['app'], parsers: [{ name: 'own', parse: () => [{ key: 'MENU.NEW' }] }] }",
    )

    expect(await run(['--check', '--write', '--config', 'missing.mjs'])).toBe(1)
    expect(written(stdout)).toContain('MENU.NEW  app/src/')
  })

  it('should allow --max-unused keys to remain', async (): Promise<void> => {
    expect(await run(['--max-unused', '1'])).toBe(1)
    expect(await run(['--max-unused', '2'])).toBe(0)
  })

  it('should exit with 1 for --check-translations when a translation lacks a used key', async (): Promise<void> => {
    expect(await run(['--write'])).toBe(0)
    expect(await run(['--check-translations'])).toBe(0)

    directory.write('app/i18n/nl.json', '{\n  "HOURS.TITLE": "Uren"\n}\n')

    expect(await run(['--check'])).toBe(0)
    expect(await run(['--check-translations'])).toBe(1)
  })

  it('should report placeholders that differ, and fail --check-translations on them', async (): Promise<void> => {
    expect(await run(['--write'])).toBe(0)
    directory.write('app/i18n/en.json', sourceLocale().replace('"Hours"', '"{count} hours"'))
    directory.write(
      'app/i18n/nl.json',
      readFileSync(join(directory.path, 'app/i18n/nl.json'), 'utf-8').replace(
        '"Uren"',
        '"{aantal} uur"',
      ),
    )

    expect(await run(['--check', '--github'])).toBe(0)
    expect(written(stdout)).toContain(
      'Translations whose placeholders differ from the source\n' +
        '  app/i18n/nl.json  HOURS.TITLE  {aantal}  instead of {count}\n',
    )
    expect(written(stdout)).toMatch(
      /\n::error file=[^,]*app\/i18n\/nl\.json,line=4,title=Placeholders differ from the source::/,
    )
    expect(await run(['--check-translations'])).toBe(1)
  })

  it('should count the translations that are the same as the source with --untouched', async (): Promise<void> => {
    directory.write(
      'app/i18n/nl.json',
      readFileSync(join(directory.path, 'app/i18n/nl.json'), 'utf-8').replace('"Uren"', '"Hours"'),
    )

    expect(await run([])).toBe(0)
    expect(written(stdout)).not.toContain('the same as the source')
    expect(await run(['--untouched'])).toBe(0)
    expect(written(stdout)).toContain(
      'Translations that are empty or the same as the source\n  1  app/i18n/nl.json\n',
    )
  })

  it('should list the calls whose key cannot be read', async (): Promise<void> => {
    directory.write(
      'blind.mjs',
      "export default { locales: 'app/i18n', source: 'en.json', include: ['app'], parsers: [{ name: 'own', parse: () => [], blind: file => file.path.endsWith('menu.ts') ? [{ call: 't(key)', line: 3 }] : [] }] }",
    )

    expect(await run(['--config', 'blind.mjs'])).toBe(0)
    expect(written(stdout)).toContain(
      'Calls whose key cannot be read\n  t(key)  app/src/menu.ts:3\n',
    )
  })

  it('should print the findings as GitHub Actions annotations with --github', async (): Promise<void> => {
    directory.write(
      'missing.mjs',
      "export default { locales: 'app/i18n', source: 'en.json', include: ['app'], parsers: [{ name: 'own', parse: () => [{ key: 'MENU.NEW', line: 2 }] }] }",
    )

    expect(await run(['--check', '--github', '--config', 'missing.mjs'])).toBe(1)
    expect(await run(['--github', '--config', 'missing.mjs'])).toBe(0)
    expect(written(stdout)).toContain('Keys the code uses that the source locale lacks')
    // The path starts at GITHUB_WORKSPACE when the tests themselves run in GitHub Actions.
    expect(written(stdout)).toMatch(
      /\n::error file=[^,]*app\/src\/[^,]+,line=2,title=Missing translation key::/,
    )
    expect(written(stdout)).toMatch(
      /\n::warning file=[^,]*app\/i18n\/en\.json,line=\d+,title=Unused translation key::No code uses the key "DEAD\.KEY"\./,
    )
  })

  it('should fail a check on the keys that are not in the baseline only', async (): Promise<void> => {
    expect(await run(['--write-baseline', 'base.json'])).toBe(0)
    expect(readFileSync(join(directory.path, 'base.json'), 'utf-8')).toBe(
      '[\n  "DEAD.KEY",\n  "HOURS.OLD"\n]\n',
    )
    expect(await run(['--baseline', 'base.json'])).toBe(0)

    directory.write('base.json', '["HOURS.OLD"]')

    expect(await run(['--baseline', 'base.json'])).toBe(1)
    expect(written(stdout)).toEndWith('\nKeys that are not in the baseline\n  DEAD.KEY\n')
    expect(await run(['--baseline', 'base.json', '--max-unused', '1'])).toBe(0)
  })

  it('should fail on a baseline that cannot be read', async (): Promise<void> => {
    expect(await run(['--baseline', 'gone.json'])).toBe(1)
    expect(written(stderr)).toStartWith('deleatur: BASELINE_INVALID: ')
  })

  it('should report the keys with the same text with --duplicates', async (): Promise<void> => {
    directory.write(
      'app/i18n/en.json',
      '{\n  "MENU.ITEM.HOME": "Home",\n  "HOURS.TITLE": "Home"\n}\n',
    )

    expect(await run([])).toBe(0)
    expect(written(stdout)).not.toContain('Keys with the same text')
    expect(await run(['--duplicates'])).toBe(0)
    expect(written(stdout)).toContain(
      'Keys with the same text\n  "Home"  MENU.ITEM.HOME, HOURS.TITLE\n',
    )
  })

  it('should write a configuration for init, and refuse to replace one', async (): Promise<void> => {
    const fresh: TemporaryDirectory = TemporaryDirectory.create()
    const exitCodes: number[] = [
      await DeleaturCommand.create(['init'], fresh.path).run(),
      await DeleaturCommand.create(['init'], fresh.path).run(),
    ]
    fresh.remove()

    expect(exitCodes).toEqual([0, 1])
    expect(written(stdout)).toStartWith('Wrote deleatur.config.mjs.')
    expect(written(stderr)).toStartWith('deleatur: CONFIG_EXISTS: ')
  })

  it('should fail --since in a project that git knows nothing of', async (): Promise<void> => {
    expect(await run(['--since'])).toBe(1)
    expect(written(stderr)).toStartWith('deleatur: GIT_FAILED: ')
  })

  it('should remove only the keys that the code last named long ago with --older-than', async (): Promise<void> => {
    git(undefined, 'init')
    directory.write(
      'app/i18n/en.json',
      sourceLocale().replace('{\n', '{\n  "NEVER.NAMED": "Never",\n'),
    )
    directory.write('app/src/old.ts', "t('HOURS.OLD')\nt('DEAD.KEY')\n")
    git('2025-01-10T12:00:00', 'add', '.')
    git('2025-01-10T12:00:00', 'commit', '-m', 'first')
    directory.write('app/src/old.ts', "t('DEAD.KEY')\n")
    git('2025-03-05T12:00:00', 'commit', '-am', 'second')
    directory.write('app/src/old.ts', '\n')
    git(undefined, 'commit', '-am', 'third')

    expect(await run(['--write', '--older-than', '90'])).toBe(0)
    expect(written(stdout)).toContain('Removed 1 key from en.json')
    expect(Object.keys(JSON.parse(sourceLocale()))).not.toContain('HOURS.OLD')
    expect(Object.keys(JSON.parse(sourceLocale()))).toContain('DEAD.KEY')
    expect(Object.keys(JSON.parse(sourceLocale()))).toContain('NEVER.NAMED')
  })

  it('should write a GitLab Code Quality report with --gitlab', async (): Promise<void> => {
    expect(await run(['--gitlab', 'out/quality.json', '--json'])).toBe(0)

    const entries: Record<string, unknown>[] = JSON.parse(
      readFileSync(join(directory.path, 'out/quality.json'), 'utf-8'),
    )

    expect(entries.map((entry: Record<string, unknown>): unknown => entry.description)).toEqual([
      'No code uses the key "HOURS.OLD".',
      'No code uses the key "DEAD.KEY".',
    ])
    expect(JSON.parse(written(stdout))).toMatchObject({ keys: 7 })
  })

  it('should print the report as JSON with --json', async (): Promise<void> => {
    expect(await run(['--json', '--dry-run'])).toBe(0)
    expect(JSON.parse(written(stdout))).toMatchObject({
      keys: 7,
      used: 5,
      unused: ['HOURS.OLD', 'DEAD.KEY'],
      missing: [],
      untranslated: [],
      removed: [
        { file: 'en.json', removed: 2 },
        { file: 'nl.json', removed: 1 },
      ],
      dryRun: true,
    })
  })

  it('should fail without a config file', async (): Promise<void> => {
    const empty: TemporaryDirectory = TemporaryDirectory.create()
    const exitCode: number = await DeleaturCommand.create([], empty.path).run()
    empty.remove()

    expect(exitCode).toBe(1)
    expect(written(stderr)).toStartWith('deleatur: CONFIG_NOT_FOUND: ')
    expect(written(stderr)).toContain('\n  hint: ')
  })

  it('should fail on an unknown option', async (): Promise<void> => {
    expect(await run(['--nope'])).toBe(1)
    expect(written(stderr)).toContain('--nope')
  })
})
