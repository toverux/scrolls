import { describe, expect, test } from 'bun:test';
import { compactTables } from './md-tables';

describe('compactTables', () => {
  test('strips the padding of every row and shortens the delimiter row', () => {
    const padded = [
      '|   a    | bbbbbb | c    |',
      '| :----: | -----: | :--- |',
      '| x      |      1 |      |'
    ].join('\n');

    expect(compactTables(padded)).toBe(
      ['| a | bbbbbb | c |', '| :-: | --: | :-- |', '| x | 1 |  |'].join('\n')
    );
  });

  test('keeps escaped pipes and the spaces inside a cell', () => {
    const padded = ['| a      | b       |', '| ------ | ------- |', '| x \\| y | `c  d`  |'].join(
      '\n'
    );

    expect(compactTables(padded)).toBe(
      ['| a | b |', '| --- | --- |', '| x \\| y | `c  d` |'].join('\n')
    );
  });

  test('keeps the indent of a table inside a list or a quote', () => {
    const padded = ['  > | a   |', '  > | --- |', '  > | bcd |'].join('\n');

    expect(compactTables(padded)).toBe(['  > | a |', '  > | --- |', '  > | bcd |'].join('\n'));
  });

  test('leaves fenced code blocks and lone pipe lines alone', () => {
    const text = [
      '```md',
      '| a      | b |',
      '| ------ | - |',
      '```',
      '',
      '| not a table   |',
      '',
      'Prose.'
    ].join('\n');

    expect(compactTables(text)).toBe(text);
  });

  test('leaves a compact table as it is', () => {
    const compact = ['| a | b |', '| --- | --- |', '| 1 | 2 |', ''].join('\n');

    expect(compactTables(compact)).toBe(compact);
  });
});
