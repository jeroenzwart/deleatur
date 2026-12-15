#!/usr/bin/env node
import DeleaturCommand from '@/Cli/DeleaturCommand'

DeleaturCommand.create(process.argv.slice(2))
  .run()
  .then((exitCode: number): void => {
    process.exitCode = exitCode
  })
