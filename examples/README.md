# Examples

One small project per popular i18n library. Each has a `deleatur.config.mjs`, locale files in the
format that library uses, a few source files that use some keys and leave others unused, and an
`expected-report.txt` with what `deleatur --dry-run` prints for it.

Try one from the repository root, after `bun run build`:

```bash
cd examples/vue-i18n
node ../../dist/bin/deleatur.js --dry-run
```

`--dry-run` changes nothing, so the examples stay as they are. `bun run test:functional` runs all
of them and compares the output with the expected reports.

## The projects

| Example              | Library                              | Locale files                                      | The code names a key as                            | What it shows                                                                                                                 |
| -------------------- | ------------------------------------ | ------------------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `i18next-react`      | i18next with react-i18next           | nested JSON, `src/locales/en.json`                | `t('nav.home')`, `<Trans i18nKey="…">`             | A template literal becomes a pattern. Plural keys (`item_one`, `item_other`) need `i18n-keep`.                                |
| `i18next-namespaces` | i18next, one file per namespace      | nested JSON, `public/locales/en/common.json`      | `t('nav.home')`, `t('common:actions.discard')`     | One directory per language. Only the namespace that `source` names is cleaned; `home.json` is left alone.                     |
| `vue-i18n`           | vue-i18n                             | nested JSON with a list value                     | `$t('message.hello')`, `tm('calendar.days')`       | Keys in a Vue template, a concatenated key, a list as a value, numeric key segments.                                          |
| `ngx-translate`      | ngx-translate (Angular)              | nested JSON, upper case, `src/assets/i18n`        | `'HOME.TITLE' \| translate`, `translate` directive | Keys in HTML templates, also as element content; a key composed in a template.                                                |
| `react-intl`         | react-intl (FormatJS)                | flat JSON with dotted ids, outside the source     | `<FormattedMessage id="…">`, `defineMessages`      | Dots in a flat file are part of the key. ICU plurals live in the value and need nothing extra.                                |
| `next-intl`          | next-intl                            | nested JSON, one top-level object per namespace   | `useTranslations('HomePage')`, then `t('title')`   | A key split over two places needs a custom parser; the configuration holds one.                                               |
| `paraglide`          | Paraglide JS (inlang message format) | flat JSON, snake case, with a `$schema` entry     | `m.hello_world()`                                  | The property parser on a flat file. The `$schema` entry is not a message and needs `i18n-keep`.                               |
| `intl-t`             | intl-t                               | nested JSON with a list value and a `values` node | `t.homepage.title`, `t('tasks.count')`             | Two parsers in one project: property chains and paths. The `values` node holds defaults, not messages, and needs `i18n-keep`. |
| `typesafe-i18n`      | typesafe-i18n                        | TypeScript modules, `src/i18n/en/index.ts`        | `LL.nav.home()`                                    | A locale file that is a module: the keys are cut out of the source text, a comment behind a key goes with it.                 |

## What the examples do not cover

These layouts and formats are common, and deleatur does not handle them:

- **Several namespaces in one run.** With one directory per language (`locales/en/common.json`,
  `locales/en/home.json`), one configuration cleans one namespace; see `i18next-namespaces`. The
  parsers do not know which namespace a `t('title')` reads from, so a key stays in use for as long
  as any file names a key with that path, in whatever namespace.
- **Source files with another extension**, such as `.svelte` and `.astro`. They are not scanned,
  so a key that is only used there is reported as unused.
- **YAML and PO locale files.** Deleatur reads them, and no example shows it; the unit tests do.
- **Locale files in another format**: XLIFF (Angular's built-in i18n), `<i18n>` blocks inside Vue
  components, and the FormatJS extraction format, in which every message is an object with a
  `defaultMessage`.
- **Paths that intl-t accepts in pieces**, such as `t('tasks', 'empty')` or `t('tasks').empty`.
  Neither parser can join the pieces; write the path out or declare the key.
- **Whole sentences as keys** (i18n-node, gettext style). Keys with whitespace or quotes are never
  reported and never removed.
