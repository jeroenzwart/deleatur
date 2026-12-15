class LineLocator {
  /**
   * The 1-based line of a position in a text.
   *
   * @param {string} content The whole text.
   * @param {number} index Position in the text.
   *
   * @public
   */
  public lineAt(content: string, index: number): number {
    let line: number = 1
    for (
      let position: number = content.indexOf('\n');
      position !== -1 && position < index;
      position = content.indexOf('\n', position + 1)
    ) {
      line++
    }

    return line
  }
}

const lineLocator: LineLocator = new LineLocator()

export default lineLocator
