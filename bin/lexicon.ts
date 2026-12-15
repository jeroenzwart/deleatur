#!/usr/bin/env node
import LexiconCommand from '@/Cli/LexiconCommand'

LexiconCommand.create(process.argv.slice(2))
  .run()
  .then((exitCode: number): void => {
    process.exitCode = exitCode
  })
