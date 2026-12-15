import { join } from 'node:path'

/**
 * The absolute path of a fixture project in test/fixtures.
 *
 * @param {string} name Directory name of the fixture.
 */
export function fixturePath(name: string): string {
  return join(import.meta.dir, '..', 'fixtures', name)
}
