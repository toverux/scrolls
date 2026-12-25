// Version: 1.0.0

// Rewrites the tables of a Markdown text in compact form: one space around each cell, three
// characters per delimiter cell. A formatter pads every column to its widest cell, which makes a
// table with one long cell cost several times its tokens for an agent that reads it.

const fencePattern = /^\s*(?:>\s?)*(?<marker>`{3,}|~{3,})/u;
const rowPattern = /^(?<prefix>\s*(?:>\s?)*)\|(?<inner>.*)\|\s*$/u;
const cellPattern = /(?<cell>(?:\\.|[^|\\])*)\|/gu;
const delimiterPattern = /^:?-+:?$/u;

/**
 * Returns the text with every table outside a fenced code block made compact.
 */
export function compactTables(markdown: string): string {
  const lines = markdown.split('\n');
  const compacted: string[] = [];
  // The marker that opened the code block being read, if any.
  let fence: string | undefined;
  // The index of the next row in the table being read, if any.
  let rowIndex: number | undefined;

  for (const [index, line] of lines.entries()) {
    const marker = fencePattern.exec(line)?.groups?.marker;

    if (fence) {
      fence = marker?.startsWith(fence) ? undefined : fence;
      compacted.push(line);
      continue;
    }

    fence = marker;

    const cells = fence ? undefined : readCells(line);

    if (cells && rowIndex == undefined && isDelimiter(readCells(lines[index + 1] ?? ''))) {
      rowIndex = 0;
    }

    if (!cells || rowIndex == undefined) {
      rowIndex = undefined;
      compacted.push(line);
      continue;
    }

    const prefix = rowPattern.exec(line)?.groups?.prefix ?? '';
    const texts = rowIndex == 1 ? cells.map(cell => compactDelimiter(cell)) : cells;

    compacted.push(`${prefix}| ${texts.join(' | ')} |`);
    rowIndex += 1;
  }

  return compacted.join('\n');
}

/**
 * Returns the trimmed cells of a table row, or `undefined` for a line that is no row.
 */
function readCells(line: string): string[] | undefined {
  const inner = rowPattern.exec(line)?.groups?.inner;

  if (inner == undefined) {
    return undefined;
  }

  const closed = `${inner}|`;
  const matches = [...closed.matchAll(cellPattern)];
  const length = matches.reduce((sum, match) => sum + match[0].length, 0);

  // A row ending on an escaped pipe leaves text no cell holds: not a row to rewrite.
  return length == closed.length
    ? matches.map(match => (match.groups?.cell ?? '').trim())
    : undefined;
}

function isDelimiter(cells: readonly string[] | undefined): boolean {
  return cells != undefined && cells.every(cell => delimiterPattern.test(cell));
}

function compactDelimiter(cell: string): string {
  return `${cell.startsWith(':') ? ':' : '-'}-${cell.endsWith(':') ? ':' : '-'}`;
}
