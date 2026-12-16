import type { Deleatur } from '@@types/Deleatur'
import Pattern from '@/Usage/Pattern'

type PatternEntry = { pattern: string; origin: string; matcher: Pattern; protects: number }

const DIRECTIVE_PARSER: string = 'directive'

class UsageResolver {
  /**
   * Turn the findings of all parsers into a report: which keys are unused, and which patterns
   * protect keys that are not written out anywhere.
   *
   * @param {Deleatur.Finding[]} findings Every usage found, in the order it was found.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @public
   */
  public resolve(
    findings: Deleatur.Finding[],
    catalogue: Deleatur.Catalogue,
  ): Deleatur.UsageReport {
    const writtenOut: Set<string> = this.writtenOutKeys(findings)
    const entries: PatternEntry[] = this.patternEntries(findings)
    const unused: string[] = []

    for (const key of catalogue.keys) {
      if (writtenOut.has(key) === true) {
        continue
      }
      if (this.protect(key, entries) === false) {
        unused.push(key)
      }
    }

    return {
      keys: catalogue.keys.size,
      unused,
      patterns: this.patternReports(entries),
      stale: this.staleEntries(findings, catalogue),
      missing: this.missingKeys(findings, catalogue),
    }
  }

  /**
   * The keys that a parser names and the catalogue lacks, each with its first origin. A declared
   * key that does not exist is stale, not missing.
   *
   * @param {Deleatur.Finding[]} findings Every usage found.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private missingKeys(
    findings: Deleatur.Finding[],
    catalogue: Deleatur.Catalogue,
  ): Deleatur.MissingKey[] {
    const missing: Map<string, Deleatur.MissingKey> = new Map()
    for (const finding of findings) {
      if ('key' in finding === false || finding.parser === DIRECTIVE_PARSER) {
        continue
      }
      if (catalogue.has(finding.key) === false && missing.has(finding.key) === false) {
        missing.set(finding.key, { key: finding.key, origin: finding.origin })
      }
    }

    return [...missing.values()]
  }

  /**
   * The keys that a key usage names.
   *
   * @param {Deleatur.Finding[]} findings Every usage found.
   *
   * @private
   */
  private writtenOutKeys(findings: Deleatur.Finding[]): Set<string> {
    const keys: Set<string> = new Set()
    for (const finding of findings) {
      if ('key' in finding) {
        keys.add(finding.key)
      }
    }

    return keys
  }

  /**
   * One entry per distinct pattern, with the origin of its first finding.
   *
   * @param {Deleatur.Finding[]} findings Every usage found.
   *
   * @private
   */
  private patternEntries(findings: Deleatur.Finding[]): PatternEntry[] {
    const entries: Map<string, PatternEntry> = new Map()
    for (const finding of findings) {
      if ('pattern' in finding && entries.has(finding.pattern) === false) {
        entries.set(finding.pattern, {
          pattern: finding.pattern,
          origin: finding.origin,
          matcher: Pattern.create(finding.pattern),
          protects: 0,
        })
      }
    }

    return [...entries.values()]
  }

  /**
   * Count the key for every pattern that matches it; false when none does.
   *
   * @param {string} key A key that is not written out.
   * @param {PatternEntry[]} entries The distinct patterns.
   *
   * @private
   */
  private protect(key: string, entries: PatternEntry[]): boolean {
    let isProtected: boolean = false
    for (const entry of entries) {
      if (entry.matcher.matches(key) === true) {
        entry.protects++
        isProtected = true
      }
    }

    return isProtected
  }

  /**
   * The patterns that protect at least one key, most keys first, then by pattern.
   *
   * @param {PatternEntry[]} entries The distinct patterns with their counts.
   *
   * @private
   */
  private patternReports(entries: PatternEntry[]): Deleatur.PatternReport[] {
    return entries
      .filter((entry: PatternEntry): boolean => entry.protects > 0)
      .sort((left: PatternEntry, right: PatternEntry): number => {
        if (left.protects !== right.protects) {
          return right.protects - left.protects
        }

        return left.pattern < right.pattern ? -1 : 1
      })
      .map((entry: PatternEntry): Deleatur.PatternReport => ({
        pattern: entry.pattern,
        protects: entry.protects,
        origin: entry.origin,
      }))
  }

  /**
   * The declared entries that no longer match any key.
   *
   * @param {Deleatur.Finding[]} findings Every usage found.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private staleEntries(
    findings: Deleatur.Finding[],
    catalogue: Deleatur.Catalogue,
  ): Deleatur.StaleEntry[] {
    const stale: Deleatur.StaleEntry[] = []
    for (const finding of findings) {
      if (finding.parser !== DIRECTIVE_PARSER) {
        continue
      }
      const entry: string = 'key' in finding ? finding.key : finding.pattern
      if (this.matchesAnyKey(finding, catalogue) === false) {
        stale.push({ entry, origin: finding.origin })
      }
    }

    return stale
  }

  /**
   * Whether a usage names an existing key or its pattern matches one.
   *
   * @param {Deleatur.Usage} usage A key or pattern usage.
   * @param {Deleatur.Catalogue} catalogue The keys that exist.
   *
   * @private
   */
  private matchesAnyKey(usage: Deleatur.Usage, catalogue: Deleatur.Catalogue): boolean {
    if ('key' in usage) {
      return catalogue.has(usage.key)
    }
    const matcher: Pattern = Pattern.create(usage.pattern)

    return [...catalogue.keys].some((key: string): boolean => matcher.matches(key))
  }
}

const usageResolver: UsageResolver = new UsageResolver()

export default usageResolver
