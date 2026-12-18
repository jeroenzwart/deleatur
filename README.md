<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/deleatur-logo-dark.svg" />
    <img src="assets/logo/deleatur-logo.svg" alt="deleatur" width="320" />
  </picture>
</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@jeroenzwart/deleatur"><img src="https://img.shields.io/npm/v/@jeroenzwart/deleatur" alt="npm version" /></a>
  <a href="https://github.com/jeroenzwart/deleatur/actions/workflows/checks.yml"><img src="https://github.com/jeroenzwart/deleatur/actions/workflows/checks.yml/badge.svg" alt="Checks" /></a>
  <a href="https://github.com/jeroenzwart/deleatur/actions/workflows/codeql.yml"><img src="https://github.com/jeroenzwart/deleatur/actions/workflows/codeql.yml/badge.svg" alt="CodeQL" /></a>
  <img src="https://img.shields.io/node/v/@jeroenzwart/deleatur" alt="Node version" />
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/@jeroenzwart/deleatur" alt="License: MIT" /></a>
</p>

Find and remove the translation keys your code no longer uses.

Locale files only grow: a screen is removed, its translations stay. deleatur reads the keys of
your source locale file, scans your code for every key that is still in use, and reports the
rest. With `--write` it removes them from every locale file.

Most clean-up scripts stop at keys that are written out in full, and then remove keys that the
code composes at runtime, such as `'MENU.ITEM.' + item.key`. deleatur recognises those and keeps
every key they could produce. When in doubt, it keeps the key.

## The name

_Deleatur_ is Latin for "let it be deleted". It comes from _delere_, to wipe out, the verb that
also gave English the word _delete_. Proofreaders write it in the margin of a proof, next to
anything that has to go, shortened to a single looped stroke. In Dutch and German that mark is
itself called a deleatur; in English it is a dele.

deleatur does the same for locale files: it marks what can go, and takes it out only when you say
so. The looped `l` in the logo is that mark.

## Install

```bash
npm install --save-dev @jeroenzwart/deleatur
```

```bash
bun add --dev @jeroenzwart/deleatur
```

```bash
yarn add --dev @jeroenzwart/deleatur
```

Use the line for your package manager. Requires Node 22 or newer. The package has no dependencies
and installs a `deleatur` command.

## Configuration

`npx deleatur init` writes a first `deleatur.config.mjs`. It looks in `package.json` for
next-intl, i18next, vue-i18n, intl-t, typesafe-i18n, Paraglide, Lingui, react-intl, ngx-translate
or i18n-js and picks the parsers for it, and it looks for the locale files in the usual places,
such as `src/locales` and `public/locales`. When it recognises no library, it says so: the
configuration then only finds keys written out as strings. Check the result: it is a start, not a
promise that it fits. It never replaces a configuration file that is there.

Or create `deleatur.config.mjs` (or `.js`, `.cjs`) in the project root yourself. For a project that names
its keys as strings, such as `translate('HOURS.TITLE')`:

```js
export default {
  locales: 'app/i18n',
  source: 'en-gb.json',
  include: ['app'],
}
```

For a project that names its keys as property chains, such as `t.common.save`:

```js
import { PropertyParser } from '@jeroenzwart/deleatur'

export default {
  locales: 'src/i18n',
  source: 'en.json',
  include: ['src'],
  parsers: [PropertyParser.create({ accessors: ['t', 't.value'] })],
}
```

| Field        | Required | Meaning                                                                                                                                 |
| ------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `locales`    | yes      | Directory with the locale files: one file per language, or one directory per language. A list when there are several.                   |
| `source`     | yes      | What defines which keys exist, inside `locales`: a file (`en.json`, `en/common.json`) or a language directory (`en`).                   |
| `include`    | yes      | Directories with source code. The locale directory and `node_modules` are always skipped.                                               |
| `exclude`    | no       | Skip files whose project-relative path contains an entry; `*` matches any run of characters. Example: `['.spec.', 'legacy/*.js']`.      |
| `extensions` | no       | File extensions to scan besides the built-in ones. Example: `['svelte', 'astro']`.                                                      |
| `ignore`     | no       | Keys that are never reported or removed: exact keys, or patterns with `*`. Example: `['LEGAL.*', 'APP.NAME']`.                          |
| `sentences`  | no       | `true` to also judge keys that are sentences; see [Sentences as keys](#sentences-as-keys).                                              |
| `blocks`     | no       | The language that defines the keys of `<i18n>` blocks in Vue components; see [Messages in Vue components](#messages-in-vue-components). |
| `parsers`    | no       | The parsers to run. Default: the literal parser. The `i18n-keep` directive is always read.                                              |

Paths are relative to the configuration file.

Which files `--write` cleans follows from `source`:

- `source: 'en.json'`: every file in `locales` with the same extension. Keep only locale files
  in that directory; any other `.json` file there loses the keys it shares with the unused ones.
- `source: 'en/common.json'`: the file `common.json` in every language directory, and no other
  file. Other namespaces (`en/home.json`) are left alone.
- `source: 'en'`, a language directory: every locale file in it and in the directories beneath
  it (`en/pages/cart.json`), and the file of the same name in every other language directory.
  Every file is a namespace with its own keys; see [Namespaces](#namespaces).

With a directory per language, every directory in `locales` counts as a language, so keep only
language directories there.

A project that keeps its translations per module names every locale directory:

```js
export default {
  locales: ['src/cart/i18n', 'src/shop/i18n'],
  source: 'en.json',
  include: ['src'],
}
```

`source` is looked up in each of them. The keys of all directories are judged together, and the
report names a locale file from the project root: `src/cart/i18n/nl.json`.

Files with these extensions are scanned: `ts`, `tsx`, `mts`, `cts`, `js`, `jsx`, `mjs`, `cjs`,
`vue`, `json`, `html`, and those in `extensions`. Use `exclude` to leave out tests: a key that
only a test uses is unused.

## Locale files

The extension of a locale file says how it is read:

| Format | Extensions                             | What counts as a key                                                           |
| ------ | -------------------------------------- | ------------------------------------------------------------------------------ |
| JSON   | `json`                                 | Flat (`{ "MENU.HOME": "Home" }`) or nested (`{ "menu": { "home": "Home" } }`). |
| YAML   | `yml`, `yaml`                          | Block style, nested by indentation. A value may be a text block or a list.     |
| PO     | `po`                                   | The `msgid` of every entry.                                                    |
| XLIFF  | `xlf`, `xliff`                         | The `id` of every `trans-unit` (XLIFF 1.2) or `unit` (XLIFF 2).                |
| Module | `ts`, `mts`, `cts`, `js`, `mjs`, `cjs` | The properties of the object literal that is the default export.               |

A nested key is its path joined with dots (`menu.home`).

- **JSON.** A file in which every value is an object with a `defaultMessage`, as
  `formatjs extract` writes it, is read as flat: every id is a key, and a message goes with its
  description.
- **YAML.** One top-level key that names the language of the file (`en:` in `en.yml`) is not
  part of the keys. Anchors, aliases, tags and objects between braces are refused.
- **PO.** Entries are separated by an empty line. The header and obsolete entries (`#~`) are
  left alone.
- **XLIFF.** A unit is cut out from its opening tag to its closing tag. Only an id that your
  code writes out can be judged, such as Angular's `i18n="@@home.title"`. An id that a tool
  generates from the text is in no source file, so every such unit would be reported as unused:
  list those in `ignore`, or give the units an id of their own first.
- **Module.** The object is the one behind `export default` or `module.exports =`, or the
  constant that is exported as default (`const en = { … }` with `export default en`). A property
  is a key when its value is a string, a number, a list or a function, and a parent when its
  value is an object literal. Anything else (a spread, a variable, a call) is left alone, and so
  is the object that holds it. The module is read as text and never run. A module next to the
  source module that holds no translations, such as the `index.ts` that loads them, is skipped.

JSON is written back as a whole, so its layout must be the one `JSON.stringify` gives. In the
other formats deleatur cuts the text of each removed key out and leaves everything else,
comments included, as it was written. Before it writes, it reads the result again: when that
does not hold exactly the keys that should be left, it stops before it changes any file.

## When a key counts as used

A key is used when it is written out, when a pattern matches it, when you declare it, or when
a text links to it.

### Written out

The key appears in a source file as a whole word. The name of the translate function does not
matter, so this needs no configuration. A key that only occurs inside a longer key does not
count: `PAGE.HOURS.TITLE` in the code does not keep `HOURS.TITLE`.

### Composed

A string that stops or starts in the middle of a key becomes a pattern, in which `*` stands
for one or more characters. Every key that matches the pattern is kept.

| In the code                      | Pattern         |
| -------------------------------- | --------------- |
| `'MENU.ITEM.' + item.key`        | `MENU.ITEM.*`   |
| `` `HOURS.STATE.${state}` ``     | `HOURS.STATE.*` |
| `` `${prefix}.ERROR.#${code}` `` | `*.ERROR.#*`    |
| `day + '.LONG'`                  | `*.LONG`        |

A string is open where an interpolation bounds it, or where it starts or ends with a separator
character: any character in your keys that is not a letter or a digit, such as `.`, `_` or `#`.

### Declared

Some keys leave no trace in the code, typically keys the backend sends. Declare them in a
comment, in any scanned file:

```ts
// i18n-keep: RULES.#*, LIMITS.#*
```

Each entry is a pattern, or an exact key when it has no `*`. Put the line next to the code
that receives the keys, so it disappears together with that code. An entry that no longer
matches any key is reported as stale.

Keys that belong to no place in the code, such as keys another application reads from the same
locale files, go in the configuration instead:

```js
export default {
  locales: 'app/i18n',
  source: 'en-gb.json',
  include: ['app'],
  ignore: ['LEGAL.*', 'APP.NAME'],
}
```

An `ignore` entry works like an `i18n-keep` entry: the keys it names count as used, the report
lists a pattern with `configuration` as its origin, and an entry that no longer matches any key is
reported as stale.

### Linked from a text

A text can use another key without any code naming it: a linked message of vue-i18n
(`"@:common.save now"`, also as `@.lower:common.save`, `@:{'common.save'}` and
`@:(common.save)`) and a nested key of i18next (`"Press $t(common:ok)"`). A key that a text of
any locale file links to counts as used. That also holds when the text that links to it is
itself unused: once `--write` has removed that text, the next run reports the key it linked
to. Only JSON locale files take part, and the messages in Vue components do not.

## Messages in Vue components

A Vue component can hold messages of its own in an `<i18n>` block. Set `blocks` to the language
that defines which keys such a block has, and deleatur judges those messages too:

```js
export default {
  locales: 'src/locales',
  source: 'en.json',
  include: ['src'],
  blocks: 'en',
}
```

The keys of a block belong to its component. Only the code of that component can use them, so
a `title` in the block of `Hello.vue` is unused when `Hello.vue` does not name it, whatever other
files do. The report names such a key with its component, `src/Hello.vue:title`, and `--write`
takes it out of every language of the block. A key that a component reads from its block is not
reported as missing from the source locale.

A block holds its messages in JSON or YAML (`lang="yaml"`), as one object per language or as a
block per language:

```vue
<i18n>
{
  "en": { "greeting": "Hello" },
  "nl": { "greeting": "Hallo" }
}
</i18n>

<i18n locale="en" lang="yaml">
greeting: Hello
</i18n>
```

The languages of a component are compared like locale files: the report counts the keys that
another language lacks or has alone under the name of the component, and `--write` removes the
latter. A block that loads a file (`<i18n src="…">`) is left alone. To be rewritten, the
messages must start at the beginning of a line, and JSON must be laid out as `JSON.stringify`
does.

## Sentences as keys

Some projects use the text itself as the key: `__('Mark all as read')`, or a Lingui message
without an id. A key with whitespace or a quote does not look like the other keys, so deleatur
leaves it alone: it is never reported and never removed. Set `sentences: true` to judge those
keys as well:

```js
export default {
  locales: 'src/locales',
  source: 'en/messages.po',
  include: ['src'],
  sentences: true,
}
```

A sentence is used when the code writes its text out. Three differences do not matter:

- Whitespace: a sentence that is wrapped over lines in a template is the same sentence.
- An escaped quote: `'Don\'t ask again'` is `Don't ask again`.
- Placeholders and tags: `{name}` in the key stands for any placeholder in the code and `<0>`
  for any tag, because a library such as Lingui stores `` `Hello ${user.name}` `` as
  `Hello {0}`.

A sentence that the code builds from pieces is not found and is reported as unused; declare it
with `i18n-keep` or in `ignore`. Read the list of unused keys before the first `--write`. A
sentence that code cannot write out as it is stays untouched: one with a line break, a tab, a
backslash or a backtick, and an ICU message that is used as key.

## The property parser

An accessor is the name under which your code holds the translations, such as `t`, or `t.value`
for a Vue ref. `PropertyParser` follows the chain behind each accessor for as long as the path
exists in the source locale:

- `t.common.save` ends on a key: that key is used.
- `t.value.menu[name]` or `Object.keys(t.value.menu)` ends on a parent: the pattern `menu.*`
  keeps everything beneath it.
- `t[group].title` reads from the root with a name the parser cannot know: the pattern `*` keeps
  every key. The report shows where it comes from; write the access out to get precise results.
  A number (`t[0]`) cannot name a key and is ignored.
- `t.unknown.thing` is not in the locale file and is ignored.

Optional chaining (`t?.common?.save`), non-null assertions (`t.value!.common.save`), quoted
brackets (`t['common'].save`), spreads (`...t.menu`) and chains that continue on the next line
are followed.

**Known limit.** The property parser only sees chains that start at an accessor you configured. When
the translation object reaches code under another name, for example as a function parameter or
a destructured part, the keys used there are not seen and are reported as unused. Add that
name to `accessors`, or declare the keys with `i18n-keep`. A project that types its
translations from the source locale file has a second safety net: removing a key that is still
used breaks its type check.

## The plural parser

i18next and others store one key per plural form (`cart.item_one`, `cart.item_other`) while the
code names the key without its suffix: `t('cart.item', { count })`. `PluralParser` keeps every
form of a key for as long as the code writes out that key without its suffix. The suffixes are
`_zero`, `_one`, `_two`, `_few`, `_many` and `_other`, also behind `_ordinal`.

```js
import { LiteralParser, PluralParser } from '@jeroenzwart/deleatur'

export default {
  locales: 'src/locales',
  source: 'en.json',
  include: ['src'],
  parsers: [LiteralParser.create(), PluralParser.create()],
}
```

## The call parser and missing keys

The literal parser cannot tell whether a string that is not a key was meant as one. `CallParser`
can: it reads the first argument of the translate functions you name.

```js
import { CallParser, LiteralParser } from '@jeroenzwart/deleatur'

export default {
  locales: 'src/locales',
  source: 'en.json',
  include: ['src'],
  parsers: [LiteralParser.create(), CallParser.create({ functions: ['t', '$t'] })],
}
```

A key that such a call names and the source locale lacks is reported under
`Keys the code uses that the source locale lacks`. `t('common:save')` is read as `save` when
that key exists. A parent (`t('menu')`), a key that has only plural forms, a composed key and a
string with whitespace are not reported. A method call counts too: `i18n.t('menu.home')`.

A call with a `context` option, `t('friend', { context: 'male' })`, reads a variant of its key
in i18next: `friend_male`. The call parser keeps every variant with the pattern `friend_*`,
whether the context is written out or not, and does not report `friend` as missing when only
its variants exist.

### Calls whose key cannot be read

A call such as `t(item.label)` names no key and no part of one, so the keys it uses leave no
trace: when nothing else writes them out, they are reported as unused. The call parser lists
those calls under `Calls whose key cannot be read`, so you know where the report is blind
before you run `--write`:

```
Calls whose key cannot be read
  t(item.label)  src/Menu.tsx:14
```

A call that holds a piece of text is not listed: ``t(`menu.${name}`)`` becomes a pattern, and
in `t(open ? 'menu.open' : 'menu.closed')` both keys are written out. Neither is a call
[behind a prefix](#keys-behind-a-prefix), which keeps everything beneath that prefix. To settle a call, declare
its keys with [`i18n-keep`](#declared) behind it or in a comment on the line above:

```ts
// i18n-keep: menu.items.*
t(item.label)
```

The list does not change the exit code. `--json` holds it as `blind`.

### Keys behind a prefix

Some libraries split a key over two places. In next-intl, `useTranslations('HomePage')` gives a
`t` for which `t('title')` is the key `HomePage.title`; in i18next,
`useTranslation('home', { keyPrefix: 'hero' })` does the same with `hero`. Name the functions
that take the prefix as their argument in `scopes`; a `keyPrefix` option is read from the
`hooks`:

```js
CallParser.create({
  functions: ['t'],
  scopes: ['useTranslations', 'getTranslations'],
})
```

A function that is assigned from a hook has the prefix of that hook: after
`const t = useTranslations('HomePage')` and `const nav = useTranslations('Navigation')`,
`t('title')` is `HomePage.title` only. This also holds for `const { t } = useTranslation(…)`.
A translate function that reaches the code another way, such as a parameter, can stand behind
every prefix of its file, and as it is written when a hook has no prefix; whichever of those
exist are used. Three cases become a pattern in the report:

- `t(name)`, a call without a written key, keeps everything beneath the prefixes: `HomePage.*`.
- `t('items', { count })` keeps the plural forms: `HomePage.items_*`.
- A prefix that is not written out, `useTranslations(scope)`, keeps the key under any prefix:
  `*.title`.

A key that exists behind no prefix is reported as missing, with the prefix when there is
exactly one.

## Namespaces

With a language directory as `source`, every locale file in it is a namespace, named after its
path without the extension: `en/common.json` is `common` and `en/pages/cart.json` is
`pages/cart`. A key belongs to its namespace. The report writes it as `namespace:key`:

```
10 keys, 7 used, 3 unused

Unused keys
  common:nav.legacy
  home:title
  home:banner
```

The code does not always show which namespace it reads a key from, so these rules apply:

- A key that the code names without a namespace counts as used in **every** namespace that has
  it. That is all the literal parser can find, so with the default parsers the `title` of `home`
  stays for as long as any code names a `title`.
- `CallParser` narrows that down. It reads the namespace from the key (`t('common:save')`), from
  the call (`t('save', { ns: 'common' })`) and, when you name the hooks, from the hook in the
  same file: after `useTranslation('home')`, a `t('title')` is the `title` of `home`. With a list
  (`useTranslation(['home', 'common'])`) the key counts for each of those namespaces that has it.

  ```js
  import { CallParser, LiteralParser } from '@jeroenzwart/deleatur'

  export default {
    locales: 'public/locales',
    source: 'en',
    include: ['src'],
    parsers: [
      LiteralParser.create(),
      CallParser.create({ functions: ['t'], hooks: ['useTranslation'] }),
    ],
  }
  ```

  Add `defaultNamespace: 'translation'` to give a hook without an argument, `useTranslation()`,
  a namespace.

- When in doubt, a key counts for every namespace again. That is the case when the hook takes
  its namespace from a variable, when the namespaces of the file do not have the key, and when
  the file names the key somewhere else than in those calls, as in `const keys = ['title']`.
  Code that receives `t` from another file has no hook, so its keys count for every namespace.

In an `i18n-keep` comment and in `ignore` you write a key or a pattern with or without its
namespace: `common:nav.*` keeps those keys of `common`, `nav.*` those of every namespace. The
report shows the latter as `*:nav.*`.

## Writing your own parser

A parser is any object with a `name` and a `parse` function. It receives one source file and
the catalogue of existing keys, and returns the usages it finds: exact keys or patterns.

```ts
type Parser = {
  name: string
  parse(file: SourceFile, catalogue: Catalogue): Usage[]
}

type SourceFile = { path: string; content: string }
type Usage =
  | { key: string; line?: number; namespace?: string }
  | { pattern: string; line?: number; namespace?: string }
```

`namespace` only matters in a project with [namespaces](#namespaces). Without it a usage counts
for every namespace. Name it only when every use of that key in the file reads from that
namespace: such a usage replaces what the other parsers found for that key in the same file.
`catalogue.namespaces` holds the keys of every namespace.

A parser that detects `__('key')` calls:

```js
const underscoreParser = {
  name: 'underscore',
  parse(file, catalogue) {
    const usages = []
    for (const match of file.content.matchAll(/__\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      if (catalogue.has(match[1])) {
        usages.push({ key: match[1] })
      }
    }
    return usages
  },
}

export default {
  locales: 'i18n',
  source: 'en.json',
  include: ['src'],
  parsers: [underscoreParser],
}
```

The catalogue offers `has(key)`, `isParent(path)`, `keys`, `separators` and
`keyCharacterClass` (the body of a regular-expression character class that matches one key
character). `parsers` replaces the default, so list `LiteralParser.create()` as well when you
want both. A parser that throws, or returns something else, stops the run before anything is
written. The name `directive` is taken by the `i18n-keep` parser. A key that a parser returns
and the source locale lacks is reported as missing, so return only what the code means as a key.

## Command line

```bash
npx deleatur init               # write a first configuration file
npx deleatur                    # report, change nothing
npx deleatur --write            # remove the unused keys, and the keys only one locale file has
npx deleatur --dry-run          # show what --write would remove from each file, change nothing
npx deleatur --check            # exit with 1 when unused keys remain or a used key is missing
npx deleatur --check-translations   # --check, and fail when a translation lacks a used key or has other placeholders
npx deleatur --max-unused 25    # --check, but allow 25 keys to remain
npx deleatur --write-baseline deleatur-baseline.json   # note the keys that remain now
npx deleatur --baseline deleatur-baseline.json         # --check, but only on keys that came later
npx deleatur --untouched        # also report the translations that are empty or the same as the source
npx deleatur --duplicates       # also report the keys with the same text
npx deleatur --since            # also say since when the code no longer names an unused key
npx deleatur --write --older-than 90   # remove only the keys the code last named 90 days ago or longer
npx deleatur --json             # print the report as JSON
npx deleatur --github           # also print the findings as GitHub Actions annotations
npx deleatur --gitlab <path>    # also write the findings as a GitLab Code Quality report
npx deleatur --config <path>    # use another configuration file
npx deleatur --help             # show the options
```

With Bun, write `bunx deleatur`; with Yarn, `yarn deleatur`.

A report:

```
7 keys, 5 used, 2 unused

Unused keys
  HOURS.OLD
  DEAD.KEY

Patterns protecting keys that are not written out
  2  MENU.ITEM.*  app/src/menu.ts:1
  1  *.ERROR.#*   app/src/errors.ts:2
  1  RULES.#*     app/src/errors.ts:1

Stale i18n-keep and ignore entries
  GONE.*  app/src/stale.ts:1

Keys the code uses that the source locale lacks
  MENU.NEW  app/src/menu.ts:4

Keys missing from other locale files
  2  nl.json

Keys that only another locale file has
  1  de.json

Translations whose placeholders differ from the source
  app/i18n/nl.json  HOURS.TOTAL  {aantal}  instead of {count}

Run "deleatur --write" to remove the unused keys from every locale file.
```

The patterns section shows, per pattern, how many keys it keeps that are not written out
anywhere, and where the pattern comes from. A pattern that keeps many keys is where dead keys
can hide; the cure is to write those keys out in the code.

The last two sections compare every other locale file with its source file, and count the keys;
`--json` names them. A key is missing when the source has it, the code uses it and the file
lacks it. With a directory per language, a file that a language lacks altogether
(`pl/checkout.json` next to `en/checkout.json`) is listed with every used key of its source. A
key that only the other file has is a leftover: the source file says which keys exist, so
`--write` removes it. A plural form counts in neither section when the other side has
another form of that key, because not every language has the same forms.

The placeholders section names every translation of a used key that does not have the
placeholders of its source text: a `{count}` that was translated to `{aantal}` stays on the
screen as it is. These count as placeholders: `{name}`, `{{name}}`, `%s`, `%1$d`, `%(name)s`,
tags such as `<b>` and `<0>`, and `$t(key)`. An ICU argument counts by its name, so the
branches of a plural or a select can be translated freely. The plural forms of a key
(`item_one`, `item_other`) are taken together, because not every form names the number. Only
JSON locale files take part.

`--write` removes each unused key from every locale file that has it, and from each other locale
file the keys its source file lacks. In nested files it removes parents that end up empty. It asks for no confirmation: review the change in
your own diff. A locale file from which nothing is removed is not written. A file that is
written keeps its indentation, key order and final newline. When a locale file that would lose a
key cannot be written back exactly (minified JSON, CRLF line endings, unusual spacing), deleatur
stops before it changes any file.

`--dry-run` does everything `--write` does except the writing. It ends the report with one line
per locale file, such as `Would remove 2 keys from en.json`, and fails where `--write` would
fail. Given together with `--write`, it wins: nothing is written.

`--check` is for CI. It makes the exit code 1 when the code uses a key that the source locale
lacks, or when keys remain that `--write` removes: after a real `--write` they do not. Keys
missing from other locale files do not fail the check. Two options change what fails; each of
them implies `--check`:

- `--check-translations` also fails when a translation lacks a key that the code uses, so a
  text cannot ship in one language only, and when a translation has other placeholders than
  its source.
- `--max-unused <n>` allows `n` keys to remain. Use it to turn the check on in a project that
  still has unused keys, and lower the number as you clean up. A missing key always fails.
- `--baseline <path>` only counts the keys that are not in the baseline file. Write that file
  once with `--write-baseline <path>` and commit it: from then on a key that becomes unused
  fails the check, while the ones that were there do not. The text report ends with the keys
  that are not in the baseline. Unlike `--max-unused`, a new unused key cannot hide behind one
  that was cleaned up.

`--untouched` adds a section that counts, per translation, the used keys whose text is empty
or the same as that of the source: texts that were probably never translated. `--json` names
them. It does not change the exit code, because a word such as "Status" is rightly the same in
more than one language. A text without a letter outside its placeholders, such as `{count} %`,
does not count. Only JSON locale files take part.

`--duplicates` adds a section with the texts that more than one used key of the source locale
has, such as `"Save"  form.save, menu.save`: keys that could be one. Nothing is removed, because
two keys with the same English text can need different translations. Only JSON locale files
take part.

`--since` asks git when the code last named each unused key and writes that day behind it:
`HOURS.OLD  last in the code on 2025-03-05`. A key that was removed long ago is safer to delete
than one that went last week on a branch. A key without a day was never written out in the
code. It needs a git repository, and reads its history once.

`--older-than <days>` makes `--write` and `--dry-run` act on that day: only the unused keys
that the code last named at least that many days ago are removed. A key that went last week
stays in the report and in the locale files, so a branch that still uses it can come back. A key
without a day stays too, and so do the keys that only another locale file has: run `--write`
without `--older-than` to remove those. `deleatur --since` shows the days.

`--json` prints the report as one JSON object instead of text: `keys`, `used`, `unused`,
`patterns`, `stale`, `missing`, `untranslated`, `orphans`, `blind` and `mismatched`, and with `--write` or `--dry-run`
also `removed` and `dryRun`, and with `--untouched`, `--duplicates` and `--since` also `untouched`, `duplicates` and `lastUsed`. Errors still go to stderr as text.

`--github` prints, below the report, one GitHub Actions annotation per finding that has a place
in a file. GitHub shows them at their line in the pull request:

- an error where the code uses a key that the source locale lacks;
- an error at a translation whose placeholders differ from its source;
- a warning at a stale `i18n-keep` or `ignore` entry;
- a warning at every unused key in the source locale file, and at every key that only another
  locale file has.

```yaml
- run: npx deleatur --check --github
```

GitHub shows at most 10 errors and 10 warnings per step; the report above them is complete.
`--github` cannot be combined with `--json`.

`--gitlab <path>` writes the same findings as a
[Code Quality report](https://docs.gitlab.com/ci/testing/code_quality/), which GitLab shows in
the merge request: a missing key as `major`, the others as `minor`. A stale `ignore` entry has
no line in a file and is left out. It can be combined with every other option:

```yaml
deleatur:
  script: npx deleatur --check --gitlab gl-code-quality-report.json
  artifacts:
    when: always
    reports:
      codequality: gl-code-quality-report.json
```

The exit code is 0 on success and 1 on an error, such as a missing configuration file.

## With a coding agent and before a commit

Code that an agent writes leaves unused and missing keys behind like any other code, and
nothing tells the agent to look. Put the rule where it reads its instructions, such as
`AGENTS.md` or `CLAUDE.md`:

```md
## Translations

After you add, rename or remove a translation key, run `npx deleatur --check`. It exits with 1
when the code uses a key that the source locale lacks, or when a key is left that no code uses.
Remove unused keys with `npx deleatur --write`, not by hand: it cleans every locale file. A key
that leaves no trace in the code, such as one the backend sends, gets an `i18n-keep` comment
next to the code that receives it.
```

The same check stops a commit. With [Husky](https://typicode.github.io/husky/):

```shell
# .husky/pre-commit
npx deleatur --check
```

With [Lefthook](https://lefthook.dev), which skips the check when no such file is staged:

```yaml
# lefthook.yml
pre-commit:
  commands:
    deleatur:
      run: npx deleatur --check
      glob: '*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,vue,json,html,yml,yaml,po,xlf,xliff}'
```

Add the extensions from `extensions` to the glob, such as `svelte`.

In a project that still has old unused keys, add `--baseline deleatur-baseline.json`, so that
only a key that came later stops the commit.

## In VS Code

[editor/vscode](editor/vscode) holds a small extension that marks the findings in the editor:
an unused or orphan key in its locale file, a missing key where the code names it. It starts in
a workspace with a `deleatur.config` file, runs the `deleatur` that the project has installed,
and looks again each time a file is saved. When deleatur fails, the reason is in the "Deleatur"
output channel.

The extension is not in the marketplace. To try it, link the folder into the extensions of
VS Code and restart it:

```bash
ln -s "$PWD/editor/vscode" ~/.vscode/extensions/deleatur-vscode
```

## Examples

[`examples/`](examples/) holds one small project per popular i18n library, each with its
configuration, its locale files in that library's format, and the report deleatur gives for it:
i18next (one file per language, and one file per namespace), vue-i18n, ngx-translate, react-intl,
next-intl, Paraglide, intl-t, typesafe-i18n, i18n-js (YAML) and Lingui (PO).

## What it does not do

- Read YAML and modules outside the subset described under [Locale files](#locale-files).
- Follow a namespace through the code: a key counts for every namespace when the file that
  names it does not show the namespace; see [Namespaces](#namespaces).
- Judge keys that are whole sentences, unless you set `sentences`; see
  [Sentences as keys](#sentences-as-keys).
- Add missing keys, edit source code, or talk to a translation platform.

## Programmatic use

```ts
import { Deleatur } from '@jeroenzwart/deleatur'

const deleatur = Deleatur.create(
  { locales: 'i18n', source: 'en.json', include: ['src'] },
  process.cwd(),
)
const report = deleatur.analyse()
deleatur.prune(report.unused, false, report.orphans)
```

`analyse()` changes nothing. In a project with [namespaces](#namespaces) the keys it reports are
written as `namespace:key`, and `prune()` expects them that way. `prune(keys, true)` is the dry
run: it returns what would be removed from each file and writes nothing. `places(report)` says
in which locale file and on which line every key stands that `prune()` removes, and
`blind()` lists the calls whose key cannot be read,
`mismatched(report)` which translations have other placeholders than their source, and
`untouched(report)` which are empty or the same as their source. All throw a `DeleaturError`, which has a `code` such as
`LOCALE_INVALID` and sometimes a `hint`.

In TypeScript, the types come as `DeleaturTypes`:

```ts
import type { DeleaturTypes } from '@jeroenzwart/deleatur'

const config: DeleaturTypes.Config = { locales: 'i18n', source: 'en.json', include: ['src'] }
```

`DeleaturTypes.Parser`, `DeleaturTypes.Usage` and `DeleaturTypes.Report` are there as well. A
report holds `keys`, `unused`, `patterns`, `stale`, `missing`, `untranslated` and `orphans`.

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md).

## License

[MIT](LICENSE)
