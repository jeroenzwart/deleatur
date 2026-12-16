import type { Cli } from '@@types/Cli'
import AnnotationWriter from '@/Cli/AnnotationWriter'
import { describe, expect, it } from 'bun:test'

describe('@/Cli/AnnotationWriter', (): void => {
  const issue: Cli.Issue = {
    kind: 'missing',
    level: 'error',
    title: 'Missing translation key',
    message: 'The code uses the key "MENU.NEW".',
    file: 'src/Menu.tsx',
    line: 12,
  }

  it('should write a workflow command per issue, with its file and line', (): void => {
    expect(AnnotationWriter.write([issue, { ...issue, level: 'warning' }], '/repo', '/repo')).toBe(
      [
        '::error file=src/Menu.tsx,line=12,title=Missing translation key::The code uses the key "MENU.NEW".',
        '::warning file=src/Menu.tsx,line=12,title=Missing translation key::The code uses the key "MENU.NEW".',
        '',
      ].join('\n'),
    )
  })

  it('should leave out the file and the line that an issue does not have', (): void => {
    expect(
      AnnotationWriter.write([{ ...issue, file: undefined, line: undefined }], '/repo', '/repo'),
    ).toBe('::error title=Missing translation key::The code uses the key "MENU.NEW".\n')
    expect(AnnotationWriter.write([{ ...issue, line: undefined }], '/repo', '/repo')).toStartWith(
      '::error file=src/Menu.tsx,title=',
    )
  })

  it('should name a file from the root of the workspace', (): void => {
    expect(AnnotationWriter.write([issue], '/repo/packages/shop', '/repo')).toStartWith(
      '::error file=packages/shop/src/Menu.tsx,line=12,',
    )
  })

  it('should escape what a workflow command cannot hold', (): void => {
    expect(
      AnnotationWriter.write(
        [{ ...issue, file: 'src/a,b:c.ts', message: '100%\nsure' }],
        '/repo',
        '/repo',
      ),
    ).toBe('::error file=src/a%2Cb%3Ac.ts,line=12,title=Missing translation key::100%25%0Asure\n')
  })

  it('should write nothing without issues', (): void => {
    expect(AnnotationWriter.write([], '/repo', '/repo')).toBe('')
  })
})
