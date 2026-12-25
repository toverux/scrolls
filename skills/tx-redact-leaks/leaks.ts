// Version: 1.0.0

// oxlint-disable node/no-top-level-await -- an entry script, run directly and never imported.
// oxlint-disable no-await-in-loop -- files are edited one at a time, each closed before the next.

// Finds leaked secrets in text files and overwrites the chosen ones, for the tx-redact-leaks skill.
//
//   bun leaks.ts scan [--known] <path>...
//   bun leaks.ts redact [--known] --id <id>[=<platform>]... <path>...
//
// --known reads secrets to look for from stdin, one per line, on top of the built-in patterns.
// No secret is ever printed or saved: an ID is the start of the secret's SHA-256, and redact scans
// again to find the secrets behind its IDs.
//
// Requires Bun and ripgrep.

import { createHash } from 'node:crypto';
import { access, open } from 'node:fs/promises';
import { parseArgs } from 'node:util';

interface Hit {
  readonly file: string;
  readonly offset: number;
  readonly value: string;
}

interface Secret {
  readonly id: string;
  readonly value: string;
  readonly platform: string;
  readonly isKnown: boolean;
  readonly hits: Map<string, Hit>;
}

// A value matching one of these belongs to that platform, whatever the name beside it.
const platforms: ReadonlyArray<readonly [string, string]> = [
  ['GitHub', 'gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}'],
  ['GitLab', 'glpat-[A-Za-z0-9_-]{20,}'],
  ['Anthropic', 'sk-ant-[A-Za-z0-9_-]{30,}'],
  ['OpenAI', 'sk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{40,}'],
  ['1Password', 'ops_eyJ[A-Za-z0-9_-]{50,}'],
  ['Slack', 'xox[abeprs]-[A-Za-z0-9-]{20,}'],
  ['npm', 'npm_[A-Za-z0-9]{36}'],
  ['NuGet', 'oy2[a-z0-9]{43}'],
  ['Sentry', 'sntry[su]_[A-Za-z0-9+/=_-]{30,}'],
  ['Hugging Face', 'hf_[A-Za-z0-9]{30,}'],
  ['Stripe', '[rs]k_live_[A-Za-z0-9]{20,}'],
  ['Laravel Sanctum (Coolify and others)', String.raw`[0-9]{1,6}\|[A-Za-z0-9]{40,48}`],
  ['JWT', String.raw`eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{20,}`],
  ['Google', 'AIza[A-Za-z0-9_-]{35}'],
  ['AWS', 'AKIA[A-Z0-9]{16}']
];

// In a JSON string a line break is the two characters \n, so a value at the start of a line has the
// letter n before it. Without this, a word boundary would miss that value.
const escapeBefore = String.raw`\\[nrt]|\\u[0-9a-f]{4}`;
// Short prefixes also turn up by chance inside base64, where the character before is base64 too.
const boundary = String.raw`(?:^|[^A-Za-z0-9+/_-]|${escapeBefore})`;
const secretWord =
  'TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|token|secret|password|passwd|api_?[kK]ey|Token|Secret|Password|ApiKey';

const patterns: readonly string[] = [
  `${boundary}(?:${platforms.map(([, pattern]) => pattern).join('|')})`,
  String.raw`[a-z][a-z0-9+]{1,20}://[^/\s:@"\\$<>{}*]{0,60}:[^/\s:@"\\$<>{}*]{6,200}@[A-Za-z0-9.-]+`,
  String.raw`(?:${escapeBefore})?[A-Za-z0-9_]{0,40}(?:${secretWord})[A-Za-z_]{0,20}[\\"']{0,4} ?[=:] ?[\\"']{0,4}[A-Za-z0-9_+/=|.-]{20,200}`,
  '[Bb]earer [A-Za-z0-9_.|+/=-]{20,}'
];

const platformMatchers = platforms.map(
  ([name, pattern]) => [name, new RegExp(`^(?:${pattern})$`, 'u')] as const
);

// These hold the credentials in use: redacting them would log their tool out.
const liveCredentialGlobs = ['!.credentials.json', '!auth.json', '!.env', '!.env.*'];

const marker = 'REDACTED';
const idLength = 8;
const minKnownLength = 8;
const minVariety = 10;
const distinctiveLength = 12;
const contextBytes = 70;
const binaryProbeBytes = 8192;
const usage = `Usage: bun leaks.ts scan|redact [--known] [--id <id>[=<platform>]]... <path>...\n`;

process.exitCode = await main();

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { known: { type: 'boolean' }, id: { type: 'string', multiple: true } }
  });
  const [command, ...paths] = positionals;
  const roots = await existing(paths);
  const ids = new Map((values.id ?? []).map(argument => parseId(argument)));

  if (!['scan', 'redact'].includes(command ?? '') || !roots.length) {
    process.stderr.write(usage);

    return 2;
  }

  if (command == 'redact' && !ids.size) {
    process.stderr.write(`redact needs at least one --id from a scan.\n`);

    return 2;
  }

  for (const missing of paths.filter(root => !roots.includes(root))) {
    process.stdout.write(`No such path, skipped: ${missing}\n`);
  }

  const known = values.known ? await readKnown() : [];
  const secrets = await scan(roots, known);

  return command == 'scan' ? report(secrets) : redact({ roots, known, secrets, ids });
}

async function existing(paths: readonly string[]): Promise<string[]> {
  const checks = await Promise.allSettled(paths.map(root => access(root)));

  return paths.filter((_, index) => checks[index]?.status == 'fulfilled');
}

function parseId(argument: string): readonly [string, string | undefined] {
  const [id = '', ...platform] = argument.split('=');

  return [id, platform.length ? platform.join('=') : undefined];
}

async function readKnown(): Promise<string[]> {
  const input = await Bun.stdin.text();
  const lines = input.split('\n').filter(Boolean);

  if (lines.some(line => line.length < minKnownLength)) {
    throw new Error(`A known secret under ${minKnownLength} characters would match ordinary text.`);
  }

  return lines;
}

async function scan(roots: readonly string[], known: readonly string[]): Promise<Secret[]> {
  const knownSpellings = new Map(
    known.flatMap(value => spellings(value).map(spelling => [spelling, value] as const))
  );
  const [knownHits, ...patternHits] = await Promise.all([
    knownSpellings.size ? searchValues(roots, [...knownSpellings.keys()]) : [],
    ...patterns.map(pattern => ripgrep(roots, ['-e', `(?-u)${pattern}`]))
  ]);
  const secrets = new Map<string, Secret>();

  for (const hit of knownHits) {
    const value = knownSpellings.get(hit.value) ?? hit.value;

    add(secrets, hit, { value, platform: 'Known', isKnown: true });
  }

  for (const hit of patternHits.flat()) {
    const found = extract(hit);

    if (found) {
      const { value } = found.hit;

      add(secrets, found.hit, { value, platform: found.platform, isKnown: false });
    }
  }

  return [...secrets.values()];
}

function add(
  secrets: Map<string, Secret>,
  hit: Hit,
  origin: Pick<Secret, 'value' | 'platform' | 'isKnown'>
): void {
  const secret = secrets.get(origin.value) ?? {
    id: createHash('sha256').update(origin.value).digest('hex').slice(0, idLength),
    ...origin,
    hits: new Map<string, Hit>()
  };

  // Two patterns can find the same place.
  secret.hits.set(`${hit.offset} ${hit.file}`, hit);
  secrets.set(origin.value, secret);
}

// Narrows a pattern's match to the secret in it, and names its platform.
function extract(hit: Hit): { readonly hit: Hit; readonly platform: string } | undefined {
  const url = /^[a-z][a-z\d+]*:\/\/[^:]*:(?<value>.+)@(?<host>[^@]+)$/u.exec(hit.value)?.groups;
  const bearer = /^[Bb]earer (?<value>.+)$/u.exec(hit.value)?.groups;
  const named =
    /^(?:\\[nrt]|\\u[\da-f]{4})?(?<name>\w+)[\\"']* ?[=:] ?[\\"']*(?<value>[\w+/=|.-]+)$/u.exec(
      hit.value
    )?.groups;
  const bare = new RegExp(`^(?:${escapeBefore}|[^A-Za-z0-9])?(?<value>.+)$`, 'u').exec(
    hit.value
  )?.groups;
  const value = (url ?? bearer ?? named ?? bare)?.value;

  if (!value || value.includes(marker)) {
    return undefined;
  }

  const platform = platformMatchers.find(([, matcher]) => matcher.test(value))?.[0];

  // Without a platform's format, only a varied value with a digit passes for a secret.
  if (!platform && !url && (new Set(value).size < minVariety || !/\d/u.test(value))) {
    return undefined;
  }

  const fallback = url ? `Login at ${url.host}` : (named?.name ?? 'Bearer token');

  return {
    hit: { ...hit, value, offset: hit.offset + hit.value.lastIndexOf(value) },
    platform: platform ?? fallback
  };
}

async function report(secrets: readonly Secret[]): Promise<number> {
  const all = new Set(secrets.map(secret => secret.value));
  const groups = Map.groupBy(secrets, secret => secret.platform);

  for (const [platform, group] of [...groups].toSorted(([a], [b]) => a.localeCompare(b))) {
    process.stdout.write(`\n## ${platform}: ${group.length}\n`);

    for (const secret of group) {
      const hits = [...secret.hits.values()];
      const [first] = hits;
      const size = `${secret.value.length} chars, x${hits.length} in ${countFiles(hits)} files`;

      if (first) {
        process.stdout.write(
          `${secret.id}  ${size}, first in ${first.file}\n    ${await maskedContext(first, all)}\n`
        );
      }
    }
  }

  process.stdout.write(`\n${secrets.length} candidates.\n`);

  return 0;
}

// The text before a secret, which tells a real one from a test fixture.
async function maskedContext(hit: Hit, secrets: ReadonlySet<string>): Promise<string> {
  const start = Math.max(0, hit.offset - contextBytes);
  let text = await Bun.file(hit.file).slice(start, hit.offset).text();

  for (const secret of secrets) {
    text = text.replaceAll(secret, '<secret>');
  }

  return `${text
    // The window can open in the middle of another secret, too short to recognize.
    .replace(start ? /^[^\s"',;\\]*/u : /^/u, '')
    .replaceAll(/(?=[^\d\s]*\d)[\w+/-]{16,}/gu, '<masked>')
    .replaceAll(/\s+/gu, ' ')}<this>`;
}

async function redact(run: {
  readonly roots: readonly string[];
  readonly known: readonly string[];
  readonly secrets: readonly Secret[];
  readonly ids: ReadonlyMap<string, string | undefined>;
}): Promise<number> {
  const { roots, known, ids } = run;
  const chosen = run.secrets.filter(secret => ids.has(secret.id));
  const missing = [...ids.keys()].filter(id => !chosen.some(secret => secret.id == id));
  const cleaned = new Map<string, Hit[]>(chosen.map(secret => [secret.id, []]));
  const binaries = new Set<string>();
  const owners = new Map<string, Secret>();

  // Longest first, so that a truncated copy never takes the start of a whole one.
  for (const secret of chosen.filter(candidate => isDistinctive(candidate))) {
    for (const spelling of spellings(secret.value)) {
      owners.set(spelling, secret);
    }
  }

  const everywhere = owners.size ? await searchValues(roots, [...owners.keys()]) : [];
  // A weak value such as "postgres" is also an ordinary word: replace it only where it is a login.
  const inPlace = chosen.filter(secret => !isDistinctive(secret));
  const jobs = [
    ...everywhere.map(hit => ({ hit, secret: owners.get(hit.value) })),
    ...inPlace.flatMap(secret => [...secret.hits.values()].map(hit => ({ hit, secret })))
  ];

  for (const [file, fileJobs] of Map.groupBy(jobs, job => job.hit.file)) {
    if (await isBinary(file)) {
      binaries.add(file);
      continue;
    }

    for (const { hit, secret } of await overwrite(file, fileJobs)) {
      cleaned.get(secret.id)?.push(hit);
    }
  }

  const secretsLeft = await scan(roots, known);
  const left = secretsLeft.filter(secret => ids.has(secret.id));
  const leftElsewhere = owners.size ? await searchValues(roots, [...owners.keys()]) : [];
  const leftFiles = new Set([
    ...left.flatMap(secret => [...secret.hits.values()].map(hit => hit.file)),
    ...leftElsewhere.map(hit => hit.file)
  ]);

  recap(chosen, cleaned, ids);

  for (const id of missing) {
    process.stdout.write(`Not found: ${id}\n`);
  }

  for (const file of leftFiles) {
    process.stdout.write(`STILL THERE${binaries.has(file) ? ' (binary)' : ''}: ${file}\n`);
  }

  if (!leftFiles.size) {
    process.stdout.write(`Verified: a new scan finds none of them.\n`);
  }

  return missing.length || leftFiles.size ? 1 : 0;
}

function recap(
  chosen: readonly Secret[],
  cleaned: ReadonlyMap<string, readonly Hit[]>,
  ids: ReadonlyMap<string, string | undefined>
): void {
  const groups = Map.groupBy(chosen, secret => ids.get(secret.id) ?? secret.platform);
  const row = (label: string, count: number, hits: readonly Hit[]): string =>
    `| ${label} | ${count} | ${hits.length} | ${countFiles(hits)} |\n`;

  process.stdout.write(`| Platform | Tokens | Replaced | Files |\n| --- | --- | --- | --- |\n`);

  for (const [platform, group] of [...groups].toSorted(([a], [b]) => a.localeCompare(b))) {
    process.stdout.write(
      row(
        platform,
        group.length,
        group.flatMap(secret => cleaned.get(secret.id) ?? [])
      )
    );
  }

  process.stdout.write(row('**Total**', chosen.length, [...cleaned.values()].flat()));
}

// Writes over the same bytes of the same file: a running session keeps appending to its transcript,
// and a file replaced by a new one would lose what it appends.
async function overwrite(
  file: string,
  jobs: ReadonlyArray<{ readonly hit: Hit; readonly secret: Secret | undefined }>
): Promise<Array<{ readonly hit: Hit; readonly secret: Secret }>> {
  const done: Array<{ readonly hit: Hit; readonly secret: Secret }> = [];
  const handle = await open(file, 'r+');

  try {
    const { atime, mtime } = await handle.stat();

    for (const { hit, secret } of jobs) {
      const expected = Buffer.from(hit.value);
      const current = Buffer.alloc(expected.length);

      await handle.read(current, 0, current.length, hit.offset);

      // The file may have changed since the scan.
      if (secret && current.equals(expected)) {
        const text = `${marker}-${secret.id}`.padEnd(expected.length, 'x');

        await handle.write(Buffer.from(text), 0, expected.length, hit.offset);
        done.push({ hit, secret });
      }
    }

    // Tools sort sessions by modification time.
    await handle.utimes(atime, mtime);
  } finally {
    await handle.close();
  }

  return done;
}

function isDistinctive(secret: Secret): boolean {
  return (
    secret.isKnown ||
    (secret.value.length >= distinctiveLength && new Set(secret.value).size >= minVariety)
  );
}

// The same secret as it reads raw, inside a JSON string, and inside a URL.
function spellings(value: string): string[] {
  const forms = [value, encodeURIComponent(value)];

  try {
    forms.push(decodeURIComponent(value));
  } catch {
    // A raw value with a percent sign in it: there is nothing to decode.
  }

  return [...new Set(forms.flatMap(form => [form, JSON.stringify(form).slice(1, -1)]))];
}

function searchValues(roots: readonly string[], values: readonly string[]): Promise<Hit[]> {
  const ordered = [...new Set(values)].toSorted((a, b) => b.length - a.length);

  // Through stdin: arguments show in the process list.
  return ripgrep(roots, ['-F', '-f', '-'], `${ordered.join('\n')}\n`);
}

async function ripgrep(
  roots: readonly string[],
  search: readonly string[],
  input = ''
): Promise<Hit[]> {
  const globs = liveCredentialGlobs.flatMap(glob => ['-g', glob]);
  const output = ['-uuu', '-a', '-o', '-b', '-N', '-0', '--with-filename', '--no-heading'];
  const child = Bun.spawn(
    ['rg', '--no-config', '--no-messages', ...output, ...globs, ...search, '--', ...roots],
    { stdin: Buffer.from(input), stdout: 'pipe', stderr: 'inherit' }
  );
  const text = await new Response(child.stdout).text();
  const code = await child.exited;

  // Exit code 2 with results means some files could not be read; without any, the search failed.
  if (code > 1) {
    process.stderr.write(`ripgrep could not read everything (exit ${code}).\n`);
  }

  return text.split('\n').flatMap(line => {
    const [file, match = ''] = line.split('\0');
    const separator = match.indexOf(':');

    return file && separator > 0
      ? [{ file, offset: Number(match.slice(0, separator)), value: match.slice(separator + 1) }]
      : [];
  });
}

async function isBinary(file: string): Promise<boolean> {
  const start = await Bun.file(file).slice(0, binaryProbeBytes).bytes();

  return start.includes(0);
}

function countFiles(hits: readonly Hit[]): number {
  return new Set(hits.map(hit => hit.file)).size;
}
