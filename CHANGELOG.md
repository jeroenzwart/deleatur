# Changelog

All notable changes to this project will be documented in this file.

## [0.1.0](https://github.com/jeroenzwart/deleatur/releases/tag/v0.1.0) (2026-12-17)

### Features

- remove only keys that have been unused for a while ([91f3a14](https://github.com/jeroenzwart/deleatur/commit/91f3a1424ea480825e8a42f4f48f680678989259))
- report calls whose key cannot be read ([25d4e45](https://github.com/jeroenzwart/deleatur/commit/25d4e455beee98dbaaf6f25789379b15166ba578))
- report translations that are empty or the same as the source ([241a54d](https://github.com/jeroenzwart/deleatur/commit/241a54d42aa466535d7c240ab6e55bc55f9a8cf6))
- report translations whose placeholders differ from the source ([edcf23b](https://github.com/jeroenzwart/deleatur/commit/edcf23bb1edd250313335f28eeef0579c379a4d9))
- add a VS Code extension that marks the findings ([79df75b](https://github.com/jeroenzwart/deleatur/commit/79df75b5923cf2bcaad27957a63b8a2dac0ac6ea))
- write a configuration with deleatur init ([05e1438](https://github.com/jeroenzwart/deleatur/commit/05e14388581eae55bc3fffbc466e397311b81ef8))
- show since when a key is unused ([5d0a0cf](https://github.com/jeroenzwart/deleatur/commit/5d0a0cf4d95afb6f6db303d86ebbd1b74895eac6))
- compare the languages of an i18n block ([e135d9a](https://github.com/jeroenzwart/deleatur/commit/e135d9a19e3d8a1acab4cb49c178d1f47029d177))
- follow which hook a translate function comes from ([939f3dd](https://github.com/jeroenzwart/deleatur/commit/939f3dd7bb61d12302253cf9508f42d92b044620))
- judge the messages in i18n blocks of Vue components ([27170e2](https://github.com/jeroenzwart/deleatur/commit/27170e2583a62a2d4ef13304834be5c5f0dc0f0d))
- read the FormatJS extraction format ([2e6cfef](https://github.com/jeroenzwart/deleatur/commit/2e6cfefc746eaca518eed31f401ce366b994bb81))
- read XLIFF locale files ([4119412](https://github.com/jeroenzwart/deleatur/commit/4119412b4602c84f64b7fe08f98a5da9db362712))
- report keys with the same text ([ca5ecb3](https://github.com/jeroenzwart/deleatur/commit/ca5ecb37d7b4afc4775da35dd5ba4e9927452792))
- accept several locale directories ([9cc49f5](https://github.com/jeroenzwart/deleatur/commit/9cc49f519b7351ed087d1c4861118fe1921d205e))
- fail a check on keys that are not in a baseline ([bd2e648](https://github.com/jeroenzwart/deleatur/commit/bd2e64883c3bb5daa57c6a796087922afaf11594))
- write a GitLab Code Quality report ([3020e12](https://github.com/jeroenzwart/deleatur/commit/3020e1212f7fc27cc969a3d63bfb9e4c88e42b6c))
- read keys that a hook scopes with a prefix ([7d8088e](https://github.com/jeroenzwart/deleatur/commit/7d8088e59d71237b2ea8ffc2746e3d0192c61f92))
- annotate unused keys at their line in the locale file ([bc063d0](https://github.com/jeroenzwart/deleatur/commit/bc063d0b5781997134c57a8b72843eef77de6bf6))
- print findings as GitHub Actions annotations ([29ec101](https://github.com/jeroenzwart/deleatur/commit/29ec10136990decc391d73f2d8c4700cffd15934))
- let --check fail on missing translations and allow a limit ([d3fd45a](https://github.com/jeroenzwart/deleatur/commit/d3fd45a351575083a920963e72ade01abb676110))
- treat namespaces as separate sets of keys ([c08211d](https://github.com/jeroenzwart/deleatur/commit/c08211d32a74f48a1927dc9f95bf71233acf2023))
- judge keys that are whole sentences ([5a361c8](https://github.com/jeroenzwart/deleatur/commit/5a361c84a330bef34b7800914834f942c0997fe2))
- remove keys that only another locale file has ([4b818e4](https://github.com/jeroenzwart/deleatur/commit/4b818e46750646ad6ff7d1ce359267d0d4a96a1b))
- read locale files in nested namespace directories ([e7d2bc2](https://github.com/jeroenzwart/deleatur/commit/e7d2bc2cb27ec62993554f4d737cf8c16dd8b11b))
- add --json for machine-readable output ([bb7840b](https://github.com/jeroenzwart/deleatur/commit/bb7840b2ec310be716bdfc2a0787a124f9dd9103))
- add --check to fail a run when keys are unused or missing ([95ed2c3](https://github.com/jeroenzwart/deleatur/commit/95ed2c3b3c9d4fd0cec460c5b9fceef28223c8a2))
- report keys that the source or another locale file lacks ([664ca2e](https://github.com/jeroenzwart/deleatur/commit/664ca2eee5ac38b4fa184807c9379e601b847d7c))
- keep plural forms when the code names their base key ([b0cb5af](https://github.com/jeroenzwart/deleatur/commit/b0cb5af3241256fbf7c4b8266b02ad851d606719))
- add an extensions option to scan more file types ([94843de](https://github.com/jeroenzwart/deleatur/commit/94843de5a29fd97a96e8c9a8176d959db9d30936))
- clean every namespace when source is a language directory ([dd2156e](https://github.com/jeroenzwart/deleatur/commit/dd2156e2ff129057992e4382e0eb419f85f037e0))
- read and clean YAML, PO and module locale files ([434f79e](https://github.com/jeroenzwart/deleatur/commit/434f79e8b37f43e6c8d7624bb128e92c8587232a))
- add an ignore option for keys that are never removed ([b6c237c](https://github.com/jeroenzwart/deleatur/commit/b6c237c99f00bab2c211e74fc64910b598450340))
- clean one namespace when locales has a directory per language ([a069161](https://github.com/jeroenzwart/deleatur/commit/a069161dca0c3e98ea4a442282c0851ecd0712bd))
- add --dry-run to preview what --write removes ([a17939f](https://github.com/jeroenzwart/deleatur/commit/a17939fe942daa91703b633d477d29ed21d7f1ee))
- add the lexicon command ([875d3c6](https://github.com/jeroenzwart/deleatur/commit/875d3c6cbf1c992707b0ed831f2e341bd9bf95da))
- analyse a project and prune its locale files ([8c8accc](https://github.com/jeroenzwart/deleatur/commit/8c8accc72510ea0511dccdd1f30e5cf93d259c44))
- load and validate the lexicon configuration file ([bdf9d0d](https://github.com/jeroenzwart/deleatur/commit/bdf9d0d4fcabbd839c0894779228acf8b26ba0c9))
- remove keys from locale files without changing their layout ([1dd7d62](https://github.com/jeroenzwart/deleatur/commit/1dd7d62a5ffb961763849c40e3578a614d549e21))
- find the source files to scan ([680be90](https://github.com/jeroenzwart/deleatur/commit/680be904536a9f3bb383fa79ec76c44729717ad2))
- read declared keys from i18n-keep comments ([9c622ab](https://github.com/jeroenzwart/deleatur/commit/9c622ab912d8f206fb4eb4de9ea50caa6bd727ac))
- detect keys that are named as property chains ([d7c3147](https://github.com/jeroenzwart/deleatur/commit/d7c3147ddab0bcc355085a3f9861ea9372adfc3e))
- detect keys that are written out or composed from string literals ([5c34a1d](https://github.com/jeroenzwart/deleatur/commit/5c34a1d8f3a29000c73a29ae9a24a9857a7dbea5))
- resolve usages into a report of unused keys ([f66c853](https://github.com/jeroenzwart/deleatur/commit/f66c8530078a0cd64b324acdd0a37f90b2fd38f6))
- read a key catalogue from a flat or nested locale tree ([5c37639](https://github.com/jeroenzwart/deleatur/commit/5c376399066c1f4bc71e1890209e9fc88652bbb4))

### Bug Fixes

- report a translation file that a language lacks ([45153b9](https://github.com/jeroenzwart/deleatur/commit/45153b92c93653058995ff4e53ae3226f82eb515))
- keep the context variants of a key ([d9cc065](https://github.com/jeroenzwart/deleatur/commit/d9cc06530a60ae22b4a645e67e126dc70220420b))
- count a key that a text links to as used ([62d4c1d](https://github.com/jeroenzwart/deleatur/commit/62d4c1dac3c404e9cd87ceb8bce5e1776281c905))
- share the configuration origin and test --check with --github ([b5f9dfb](https://github.com/jeroenzwart/deleatur/commit/b5f9dfb3ca75d981df6e3505fb4b7ce96a00ddbb))
- export the types as DeleaturTypes so consumers can use them ([b50e8d5](https://github.com/jeroenzwart/deleatur/commit/b50e8d5e15233b27070c25031aa32e629fde88bd))
- close the gaps the audit found in the parsers and locale files ([5922595](https://github.com/jeroenzwart/deleatur/commit/592259531b12130fb701c4917de61073a3a99ef1))
- close the minor gaps the final review found ([f844539](https://github.com/jeroenzwart/deleatur/commit/f844539c9656383e679c4ae7663d95b13fa2a87e))
- keep keys in use that the final review found at risk ([e73446c](https://github.com/jeroenzwart/deleatur/commit/e73446c8e3a524c9b4179305d7a09088e963da94))

### Code Refactoring

- rename the project from lexicon to deleatur ([aa471f2](https://github.com/jeroenzwart/deleatur/commit/aa471f245986cf408fecd17aae1f375b6bd36929))

### Documentation

- add the locale file types to the Lefthook glob ([8a07d51](https://github.com/jeroenzwart/deleatur/commit/8a07d51789be33ebbb1ea711b6c28ef8bb47213e))
- match the Lefthook glob to the scanned file types ([ca44b46](https://github.com/jeroenzwart/deleatur/commit/ca44b462ef672fc1ae5c9bd4895317f425463b2a))
- add badges to the README ([7ff5374](https://github.com/jeroenzwart/deleatur/commit/7ff5374606520a922e9b83379eb30c13d2e734da))
- add recipes for coding agents and pre-commit ([2e06bcd](https://github.com/jeroenzwart/deleatur/commit/2e06bcd34a7aa63ff59f9e4c503b2126ac893599))
- say that --since reads the git history once ([4368cb7](https://github.com/jeroenzwart/deleatur/commit/4368cb7752ff055062caec6820e72edf3ea1dedf))
- complete the README and the project structure ([f9a21cb](https://github.com/jeroenzwart/deleatur/commit/f9a21cba9c04c3a2abbcebcc7f5a9148893f8144))
- add install commands for Bun and Yarn ([90ff4d7](https://github.com/jeroenzwart/deleatur/commit/90ff4d7499fc717444598cdd7155620ffb377710))
- show the logo in the README and explain the name ([f3c83cc](https://github.com/jeroenzwart/deleatur/commit/f3c83cc3ece6ba669abfe7b6ca07719619c7750c))
- add the deleatur logo ([ed34b72](https://github.com/jeroenzwart/deleatur/commit/ed34b7204ad425cbb2be2707c1ea30ac3511f6ed))
- add the README, development guide and workflows ([0bc0292](https://github.com/jeroenzwart/deleatur/commit/0bc0292ea4b38a8e285f0cc48453168349fd6d5a))

### Tests

- add example projects for YAML and PO locale files ([6ff85f5](https://github.com/jeroenzwart/deleatur/commit/6ff85f57ec458883390929867f81cc4daea0e846))
- add example projects for popular i18n libraries ([4ffb2ae](https://github.com/jeroenzwart/deleatur/commit/4ffb2ae58d9e5f35f18f10cb278f208fa0da2e6a))
- skip the chmod tests when running as root ([7bd0c0d](https://github.com/jeroenzwart/deleatur/commit/7bd0c0dc801c15f3c2db3f9d4d6ac60d5e1e6be6))

### Chores

- group and sort the entries in .gitignore ([9cf79f1](https://github.com/jeroenzwart/deleatur/commit/9cf79f172c8b6e3a5a4c554c6e68c0c1a8cd2ad5))
- scaffold the lexicon package ([ecfe7da](https://github.com/jeroenzwart/deleatur/commit/ecfe7da837bf801ce13932b10c43902c82b27cd3))

### Styles

- compare the write and dry-run flags explicitly ([ebbe516](https://github.com/jeroenzwart/deleatur/commit/ebbe51643bf161f0a7cf466cde4714cf86acf609))
