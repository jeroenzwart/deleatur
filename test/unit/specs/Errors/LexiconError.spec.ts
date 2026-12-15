import LexiconError from '@/Errors/LexiconError'
import { describe, expect, it } from 'bun:test'

describe('@/Errors/LexiconError', (): void => {
  it('should carry its code, message and hint', (): void => {
    const error: LexiconError = new LexiconError('CONFIG_NOT_FOUND', 'No config.', 'Create one.')

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('LexiconError')
    expect(error.code).toBe('CONFIG_NOT_FOUND')
    expect(error.message).toBe('No config.')
    expect(error.hint).toBe('Create one.')
  })
})
