const WILDCARD: string = '*'
const REGULAR_EXPRESSION_SPECIAL_CHARACTER: RegExp = /[.*+?^${}()|[\]\\]/g

export default class Pattern {
  private readonly expression: RegExp

  /**
   * Create a pattern in which `*` stands for one or more characters.
   *
   * @param {string} source The pattern as written, such as `MENU.ITEM.*`.
   *
   * @public
   */
  public static create(source: string): Pattern {
    return new Pattern(source)
  }

  /**
   * Compile the pattern; every character but `*` is taken literally.
   *
   * @param {string} source The pattern as written.
   *
   * @public
   */
  public constructor(source: string) {
    const body: string = source
      .split(WILDCARD)
      .map((part: string): string => part.replace(REGULAR_EXPRESSION_SPECIAL_CHARACTER, '\\$&'))
      .join('.+')

    this.expression = new RegExp(`^${body}$`, 's')
  }

  /**
   * Whether the whole key matches the pattern.
   *
   * @param {string} key A complete key.
   *
   * @public
   */
  public matches(key: string): boolean {
    return this.expression.test(key)
  }
}
