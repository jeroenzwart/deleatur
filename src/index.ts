export { default as Deleatur } from '@/Deleatur'
export { default as DeleaturError } from '@/Errors/DeleaturError'
export { default as CallParser } from '@/Parser/CallParser'
export { default as LiteralParser } from '@/Parser/LiteralParser'
export { default as PluralParser } from '@/Parser/PluralParser'
export { default as PropertyParser } from '@/Parser/PropertyParser'
// Under another name: `Deleatur` is the class, and a second export of that name would be dropped.
export type { Deleatur as DeleaturTypes } from '@@types/Deleatur'
