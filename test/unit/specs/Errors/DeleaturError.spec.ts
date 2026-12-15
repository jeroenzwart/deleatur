import DeleaturError from '@/Errors/DeleaturError'
import { describe, expect, it } from 'bun:test'

describe('@/Errors/DeleaturError', (): void => {
  it('should carry its code, message and hint', (): void => {
    const error: DeleaturError = new DeleaturError('CONFIG_NOT_FOUND', 'No config.', 'Create one.')

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('DeleaturError')
    expect(error.code).toBe('CONFIG_NOT_FOUND')
    expect(error.message).toBe('No config.')
    expect(error.hint).toBe('Create one.')
  })
})
