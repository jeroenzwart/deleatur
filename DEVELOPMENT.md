# Development

How to work on deleatur itself. For using it, see the [README](README.md).

## Requirements

- [Bun](https://bun.sh) 1.4.0 or newer for development: installing, testing and building.
- Node 22 or newer at runtime. The built package runs on Node, so `src/` and `bin/` must not
  use Bun-only APIs; ESLint refuses the `Bun` global and `bun:*` imports there.

## Setup

```bash
bun install
```

`bunfig.toml` enables Bun's [security scanner](https://bun.com/docs/pm/security-scanner-api)
with [Socket](https://socket.dev): every `bun install` and `bun add`, also in CI, checks
packages for malware and supply-chain attacks before installing them, and stops on a fatal
finding. Without a token it runs in Socket's free mode; set `SOCKET_API_TOKEN` to use your
Socket organisation's policy instead.

`bunfig.toml` also sets `minimumReleaseAge` to 3 days: `bun install` and `bun add` only resolve
versions that have been published for at least that long, including transitive dependencies.
Renovate waits the same 3 days before it proposes an update (`renovate.json`).

## Scripts

| Command                   | What it does                                                     |
| ------------------------- | ---------------------------------------------------------------- |
| `bun run build`           | Build `src/` and `bin/` into `dist/` (ESM, CJS and `.d.ts`)      |
| `bun run typecheck`       | Type-check with `tsc --noEmit`                                   |
| `bun run declutter`       | Find unused exports and types with Knip                          |
| `bun run test:complexity` | Fail when a file in `src/` has an FTA complexity score above 60  |
| `bun run test:unit`       | Run the unit tests in `test/unit`                                |
| `bun run test:functional` | Build, then run the built CLI against the projects in `examples` |
| `bun run lint`            | Run ESLint                                                       |
| `bun run format`          | Format everything with Prettier                                  |
| `bun run format:check`    | Check formatting without writing                                 |
| `bun run release`         | Release a new version with Shipmark (see Releasing)              |

## Running the CLI locally

Bun runs the TypeScript entry point directly, so no build is needed while developing. The
fixture projects in `test/fixtures` are small projects to run against:

```bash
cd test/fixtures/flat-project
bun ../../../bin/deleatur.ts
```

Do not pass `--write` there: it changes the fixture. Copy the fixture first.

To check the built package the way CI does, run `bun run build` and call
`node dist/bin/deleatur.js` instead.

## Project structure

```
bin/deleatur.ts          CLI entry point
src/
  index.ts               Public package exports
  Deleatur.ts            Facade behind the programmatic API: analyse() and prune()
  @types/                Shared type definitions
  Cli/                   Argument parsing, the deleatur command, and what it writes: the report,
                         GitHub annotations, a GitLab report and the baseline
  Config/                Finds, imports and validates the configuration file
  Errors/                DeleaturError
  Locale/                The key catalogue, finding the locale files, and reading and rewriting
                         them: JSON as a whole; YAML, PO, XLIFF and modules through a scanner per
                         format; the i18n blocks of Vue components
  Parser/                The built-in parsers (literal, property, plural, call, sentence and
                         directive) and the runner that labels what they find
  Source/                Finds the source files to scan
  Usage/                 Patterns, namespaces, and resolving usages into a report
eslint/rules/            Project-specific ESLint rules
test/
  unit/specs/            Unit tests, mirroring src/
  helpers/               Shared test helpers, imported as #test/helpers/*
  functional/specs/      Functional tests: the built CLI against the example projects
  fixtures/              Fixture projects: one with string keys, one with property chains
examples/                One small project per popular i18n library (see examples/README.md)
assets/logo/             The logo files and their usage guide (see assets/logo/README.md)
.github/
  workflows/             Checks (checks.yml), CodeQL analysis (codeql.yml) and npm publishing (publish.yml)
  actions/setup/         Shared job setup: Bun, cached dependencies
.shipmarkrc.yml          Shipmark release configuration
bunfig.toml              Bun install settings (security scanner, minimum release age)
```

Imports use the path aliases `@/*` (for `src/*`), `@@types/*` (for `src/@types/*`) and, in
tests, `#test/*` (for `test/*`), never relative `../` paths.

The built-in parsers are written against the same `Parser` contract that a project's own
parser uses, and get nothing a custom parser does not get.

## Code style

- **Prettier** owns formatting (`.prettierrc`), including import order. The fixtures are not
  formatted, and neither are the examples: their line numbers are part of what the tests assert.
- **ESLint** only checks semantic rules, plus a blank line before every `return`. It also
  enforces explicit types, braces on every `if` and no `!` negation; the last one is a custom
  rule in `eslint/rules/no-negation-operator.js`. Compare explicitly instead:
  `value === false`.

TypeScript is installed twice. `@typescript/native` is TypeScript 7 and provides the `tsc`
that `bun run typecheck` uses. `typescript` is an alias for `@typescript/typescript6`, because
TypeScript 7 ships without a JavaScript API and typescript-eslint needs one. Once
typescript-eslint supports TypeScript 7.1, `typescript` can point at TypeScript 7 again and
`@typescript/native` can go.

## Tests

Tests use `bun:test` and live in `test/unit/specs/`, one `*.spec.ts` per source module in the
same folder structure as `src/`. Each file has `describe('@/path/Module')` with
`it('should …')` cases.

```bash
bun run test:unit
```

`test/helpers/TemporaryDirectory.ts` gives each spec its own temporary directory, and
`test/helpers/Fixtures.ts` points at the fixtures. Specs that write locale files copy a fixture
into a temporary directory first; the fixtures themselves never change.

### Functional tests

```bash
bun run test:functional
```

`test/functional/specs/Examples.spec.ts` builds nothing itself: the script builds first, and the
spec then runs `node dist/bin/deleatur.js` in every project under `examples/`, the way a consuming
project runs it. Per example it checks two things:

- `deleatur --dry-run` prints exactly the example's `expected-report.txt` and changes no file;
- after `deleatur --write` on a copy, a second run finds nothing left to remove.

`test/functional/specs/Types.spec.ts` type-checks a small consuming project against the built
declarations, without `skipLibCheck`: it fails when the package refers to a type it does not ship.

To add an example: create the project, write its `expected-report.txt` by hand from what the code
uses, and add its name to the list in the spec. Do not paste the tool's output into the expected
report: the file is the check on the tool. An example must not have a `package.json`; its
configuration imports `@jeroenzwart/deleatur` by name, which resolves to this package only while
the root `package.json` is the nearest one.

The Checks workflow (`.github/workflows/checks.yml`) runs `format`, `lint`, `typecheck`, `test`,
`declutter` and `complexity` as parallel jobs; `build` waits for all six, then builds and
runs the functional tests on Node 22. Run the same checks before you push:

```bash
bun run format:check && bun run lint && bun run typecheck && bun run test:unit && bun run declutter && bun run test:complexity && bun run test:functional
```

## Releasing

Releases use [Shipmark](https://github.com/Grazulex/shipmark) locally and GitHub Actions for
publishing.

```bash
bun run release -- --dry-run   # preview the next version and changelog
bun run release                # bump, write CHANGELOG.md, commit, tag v<version> and push
```

Shipmark derives the version bump from the Conventional Commits since the last tag, updates
`package.json` and `CHANGELOG.md`, commits them as `chore(release): <version>` and pushes the
`v<version>` tag. Use `--ci patch|minor|major` to skip the prompts and `-p beta|alpha|rc` for a
prerelease. The configuration lives in `.shipmarkrc.yml`. Do not pass `--create-release`: the
workflow creates the GitHub release.

Pushing the tag starts `.github/workflows/publish.yml`. It runs the Checks workflow first, then
checks that the tag matches `package.json`, publishes to npm and creates a GitHub release
from that version's section in `CHANGELOG.md`. Prereleases (`v1.2.0-beta.1`) are published under
the npm dist-tag `next` and marked as prerelease on GitHub.

npm publishing uses [trusted publishing](https://docs.npmjs.com/trusted-publishers), so the
repository needs no npm token. One-time setup:

1. Publish the very first version by hand (`npm publish`; `publishConfig.access` makes the
   scoped package public), because a trusted publisher can only be configured for a package
   that exists.
2. On npmjs.com, open the package settings and add a trusted publisher: GitHub Actions, this
   repository, workflow `publish.yml`.
