// An i18next placeholder: `{{name}}`, `{{- name}}` or `{{name, format}}`.
const DOUBLE_BRACES: RegExp = /\{\{-?\s*([\w.$-]+)[^{}]*\}\}/g
const NAME: RegExp = /^[\w.$-]+$/
// A printf placeholder (`%s`, `%1$d`, `%(name)s`), a tag (`<b>`, `</b>`, `<0>`, `<br/>`) and a
// nested key (`$t(key)`).
const OTHERS: [RegExp, (match: RegExpExecArray) => string][] = [
  [/%(?:\(\w+\))?(?:\d+\$)?[sdif@]/g, (match: RegExpExecArray): string => match[0]],
  [/<\/?([A-Za-z0-9][\w-]*)[^<>]*>/g, (match: RegExpExecArray): string => `<${match[1]}>`],
  [/\$t\([^()]+\)/g, (match: RegExpExecArray): string => match[0]],
]

class Placeholders {
  /**
   * The placeholders of a text, each once and sorted: what a translation must keep as it is.
   * An ICU argument counts by its name, so `{count, plural, …}` is `{count}`; the texts of its
   * branches are translated and do not count.
   *
   * @param {string} text The text of a key.
   *
   * @public
   */
  public of(text: string): string[] {
    const found: Set<string> = new Set()
    const single: string = text.replace(DOUBLE_BRACES, (_whole: string, name: string): string => {
      found.add(`{{${name}}}`)

      return ''
    })
    for (const name of this.arguments(single)) {
      found.add(`{${name}}`)
    }
    for (const [pattern, token] of OTHERS) {
      for (const match of text.matchAll(pattern)) {
        found.add(token(match))
      }
    }

    return [...found].sort()
  }

  /**
   * The names of the arguments between single braces. A brace inside an argument opens a branch,
   * as in a plural: a text of its own, which can hold arguments again.
   *
   * @param {string} text A text without double braces.
   *
   * @private
   */
  private arguments(text: string): string[] {
    const names: string[] = []
    // True for an argument, false for a branch.
    const open: boolean[] = []
    let name: string | undefined

    for (const character of text) {
      if (character === '{') {
        open.push(open.at(-1) !== true)
        name = open.at(-1) === true ? '' : undefined
      } else if (name !== undefined && (character === ',' || character === '}')) {
        names.push(name.trim())
        name = undefined
      } else if (name !== undefined) {
        name += character
      }

      if (character === '}') {
        open.pop()
      }
    }

    return names.filter((found: string): boolean => NAME.test(found))
  }
}

const placeholders: Placeholders = new Placeholders()

export default placeholders
