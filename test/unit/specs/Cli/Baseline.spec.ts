import type { Deleatur } from '@@types/Deleatur'
import Baseline from '@/Cli/Baseline'
import TemporaryDirectory from '#test/helpers/TemporaryDirectory'
import { afterEach, beforeEach, describe, expect, it } from 'bun:test'

describe('@/Cli/Baseline', (): void => {
  let directory: TemporaryDirectory
  const report: Deleatur.Report = {
    keys: 9,
    unused: ['OLD', 'DEAD'],
    patterns: [],
    stale: [],
    missing: [],
    untranslated: [],
    orphans: [{ file: 'nl.json', keys: ['EXTRA'] }],
  }

  beforeEach((): void => {
    directory = TemporaryDirectory.create()
  })

  afterEach((): void => {
    directory.remove()
  })

  it('should hold every key of a report that can be removed, sorted', (): void => {
    expect(Baseline.of(report)).toBe('[\n  "DEAD",\n  "OLD",\n  "nl.json: EXTRA"\n]\n')
  })

  it('should tell which keys of a report it does not hold', (): void => {
    const baseline: Baseline = Baseline.read(directory.write('base.json', '["OLD"]'))

    expect(baseline.newIn(report)).toEqual(['DEAD', 'nl.json: EXTRA'])
    expect(Baseline.read(directory.write('all.json', Baseline.of(report))).newIn(report)).toEqual(
      [],
    )
  })

  it('should refuse a file that is missing or holds something else than a list of keys', (): void => {
    for (const path of [
      `${directory.path}/gone.json`,
      directory.write('object.json', '{}'),
      directory.write('numbers.json', '[1]'),
      directory.write('text.json', 'OLD'),
    ]) {
      expect((): Baseline => Baseline.read(path)).toThrow(
        expect.objectContaining({ code: 'BASELINE_INVALID' }),
      )
    }
  })
})
