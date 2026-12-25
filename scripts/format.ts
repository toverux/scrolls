// Version: 1.0.0

// oxlint-disable node/no-top-level-await -- an entry script, run directly and never imported.

// Formats with oxfmt, then keeps Markdown tables compact, which oxfmt has no option for.
// oxfmt handles every file but Markdown directly. A Markdown file goes through oxfmt on stdin, then
// through `compactTables`: it is formatted when that result equals the file, so `oxfmt --check`
// alone would refuse every file holding a compact table.
//
// Bun is the required runtime; it runs from the repo's root.
//
//   bun scripts/format.ts [--check] [path...]
//
// Without a path it takes the whole repo. With `--check` it writes nothing and exits 1 when a file
// is not formatted.

import { parseArgs } from 'node:util';
import { compactTables } from './md-tables';

const maxConcurrentFiles = 16;

const { values, positionals: paths } = parseArgs({
  args: Bun.argv.slice(2),
  options: { check: { type: 'boolean', default: false } },
  allowPositionals: true
});

const isOtherFilesOk = await formatOtherFiles();
const unformatted = await formatMarkdownFiles(await listMarkdownFiles());

for (const file of unformatted) {
  process.stderr.write(`${file}: ${values.check ? 'not formatted' : 'could not be formatted'}\n`);
}

process.exitCode = isOtherFilesOk && !unformatted.length ? 0 : 1;

/**
 * Runs oxfmt on everything but Markdown, and returns whether it succeeded.
 */
async function formatOtherFiles(): Promise<boolean> {
  if (paths.length && paths.every(path => path.endsWith('.md'))) {
    return true;
  }

  const flags = values.check ? ['--check'] : [];
  const oxfmt = Bun.spawn(
    [...oxfmtCommand(), ...flags, '--no-error-on-unmatched-pattern', ...paths, '!**/*.md'],
    { stdin: 'ignore', stdout: 'inherit', stderr: 'inherit' }
  );

  return (await oxfmt.exited) == 0;
}

/**
 * Lists the Markdown files under the paths that git tracks or does not ignore.
 */
async function listMarkdownFiles(): Promise<string[]> {
  const git = Bun.spawn(['git', 'ls-files', '-co', '--exclude-standard', '-z', '--', ...paths], {
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'inherit'
  });
  const listing = await new Response(git.stdout).text();
  const files = listing.split('\0');
  const existing = await Promise.all(
    files.map(async file => (file.endsWith('.md') && (await Bun.file(file).exists()) ? file : ''))
  );

  return existing.filter(Boolean);
}

/**
 * Formats or checks the files a few at a time, and returns those that failed.
 */
async function formatMarkdownFiles(files: readonly string[]): Promise<string[]> {
  if (!files.length) {
    return [];
  }

  const batch = files.slice(0, maxConcurrentFiles);
  const results = await Promise.all(
    batch.map(async file => ((await formatMarkdown(file)) ? '' : file))
  );

  return [
    ...results.filter(Boolean),
    ...(await formatMarkdownFiles(files.slice(maxConcurrentFiles)))
  ];
}

/**
 * Returns whether the file is formatted, after writing it unless checking.
 */
async function formatMarkdown(file: string): Promise<boolean> {
  const source = await Bun.file(file).text();
  const oxfmt = Bun.spawn([...oxfmtCommand(), `--stdin-filepath=${file}`], {
    stdin: new Blob([source]),
    stdout: 'pipe',
    stderr: 'inherit'
  });
  const [formatted, exitCode] = await Promise.all([
    new Response(oxfmt.stdout).text(),
    oxfmt.exited
  ]);

  if (exitCode != 0) {
    return false;
  }

  const compact = compactTables(formatted);

  if (compact == source) {
    return true;
  }

  if (values.check) {
    return false;
  }

  await Bun.write(file, compact);

  return true;
}

function oxfmtCommand(): string[] {
  return [process.execPath, '--bun', 'oxfmt'];
}
