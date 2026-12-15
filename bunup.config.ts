import { defineConfig } from 'bunup'

export default defineConfig({
  entry: ['src/index.ts', 'bin/deleatur.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  target: 'node',
  clean: true,
})
