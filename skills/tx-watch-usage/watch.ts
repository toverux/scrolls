// Version: 1.0.0

// oxlint-disable node/no-top-level-await -- an entry script, run directly and never imported.
// oxlint-disable no-await-in-loop -- polls one after another, by design.

// Watches the Claude subscription's weekly usage until one bucket reaches a target, for the
// tx-watch-usage skill. Each run prints one event line and exits, so an agent running it in the
// background wakes only on events:
//
//   START     first run: no state file yet. Saves the baseline and exits after one poll.
//   ALREADY   first run, and the bucket is already at or above the target.
//   STEP      the watched bucket crossed a 10-point step.
//   TARGET    the watched bucket reached the target. The watch is over.
//   BLIND     3 polls in a row failed. The next run stays quiet until a poll succeeds.
//   RESTORED  a poll succeeded after BLIND.
//
// A line from a successful poll lists all weekly buckets and the time to reset; from the second run
// on, it adds the watched bucket's pace: where it lands at reset if it keeps the rate since START.
//
// It reads the OAuth access token from Claude Code's credentials file before each poll.
// It never prints the token and never refreshes it: refreshing rotates the refresh token, which
// would log Claude Code out.
// The endpoint is undocumented; a response it cannot read counts as a failed poll.
//
// Bun is the required runtime.
//
//   bun watch.ts --bucket <all|model name> --target <percent> --state <path>

import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

interface Bucket {
  readonly name: string;
  readonly percent: number;
  readonly resetsAt: Date;
}

interface State {
  readonly bucket: string;
  readonly target: number;
  readonly startedAt: number;
  readonly startPercent: number;
  readonly resetsAt: number;
  readonly lastStep: number;
  readonly isBlind: boolean;
}

interface Limit {
  readonly group?: string;
  readonly kind?: string;
  readonly percent_precise?: number;
  readonly resets_at?: string;
  readonly scope?: { readonly model?: { readonly display_name?: string } } | null;
}

const msPerMinute = 60_000;
const msPerHour = 60 * msPerMinute;
const hoursPerDay = 24;
const pollIntervalMinutes = 5;
const pollIntervalMs = pollIntervalMinutes * msPerMinute;
const fetchTimeoutMs = 30_000;
const failuresBeforeBlind = 3;
const stepSize = 10;
const allModels = 'all';
const maxPercent = 100;

await run();

async function run(): Promise<void> {
  const { values } = parseArgs({
    options: {
      bucket: { type: 'string' },
      target: { type: 'string' },
      state: { type: 'string' }
    }
  });

  const target = Number(values.target);
  if (!values.bucket || !values.state || !(target > 0 && target <= maxPercent)) {
    process.stderr.write(
      `Usage: bun watch.ts --bucket <all|model name> --target <1-100> --state <path>\n`
    );
    process.exitCode = 1;
    return;
  }

  const stateFile = Bun.file(values.state);
  if (await stateFile.exists()) {
    await watch(values.state, (await stateFile.json()) as State);
    return;
  }

  try {
    await start(values.state, values.bucket, target);
  } catch (error) {
    emit(`ERROR ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}

async function start(statePath: string, bucketName: string, target: number): Promise<void> {
  const buckets = await fetchBuckets();
  const watched = findBucket(buckets, bucketName);

  if (watched.percent >= target) {
    const line = describe(buckets, watched);
    emit(`ALREADY ${line} | target ${watched.name} ${target}%`);
    return;
  }

  const state: State = {
    bucket: watched.name,
    target,
    ...baselineOf(watched),
    isBlind: false
  };

  await Bun.write(statePath, JSON.stringify(state));
  emit(`START ${describe(buckets, watched)} | target ${watched.name} ${target}%`);
}

async function watch(statePath: string, initial: State): Promise<void> {
  let state = initial;
  let failures = 0;

  for (;;) {
    await Bun.sleep(pollIntervalMs);

    let buckets: readonly Bucket[];
    let watched: Bucket;
    try {
      buckets = await fetchBuckets();
      watched = findBucket(buckets, state.bucket);
    } catch (error) {
      failures++;
      if (!state.isBlind && failures >= failuresBeforeBlind) {
        await Bun.write(statePath, JSON.stringify({ ...state, isBlind: true }));
        emit(`BLIND ${failures} polls failed in a row, last: ${String(error)}`);
        return;
      }
      continue;
    }

    failures = 0;

    state = inCurrentWeek(state, watched);

    const line = describe(buckets, watched, state);
    const step = stepOf(watched.percent);

    if (watched.percent >= state.target) {
      emit(`TARGET ${line} | target ${state.bucket} ${state.target}% reached`);
      return;
    }

    if (state.isBlind || step > state.lastStep) {
      const event = state.isBlind ? 'RESTORED' : 'STEP';
      await Bun.write(statePath, JSON.stringify({ ...state, lastStep: step, isBlind: false }));
      emit(`${event} ${line} | target ${state.bucket} ${state.target}%`);
      return;
    }
  }
}

async function fetchBuckets(): Promise<readonly Bucket[]> {
  // oxlint-disable-next-line node/no-process-env -- follows Claude Code's own config dir override.
  const configDir = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude');
  const credentials = (await Bun.file(path.join(configDir, '.credentials.json')).json()) as {
    claudeAiOauth?: { accessToken?: string };
  };

  const token = credentials.claudeAiOauth?.accessToken;
  if (!token) {
    throw new Error(`no OAuth access token in the credentials file`);
  }

  const response = await fetch('https://api.anthropic.com/api/oauth/usage', {
    headers: { 'Authorization': `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20' },
    signal: AbortSignal.timeout(fetchTimeoutMs)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const { limits } = (await response.json()) as { limits?: readonly Limit[] };
  const buckets = (limits ?? [])
    .filter(limit => limit.group == 'weekly')
    .map(limit => ({
      name:
        limit.kind == 'weekly_all'
          ? allModels
          : (limit.scope?.model?.display_name ?? '').toLowerCase(),
      percent: limit.percent_precise ?? Number.NaN,
      resetsAt: new Date(limit.resets_at ?? Number.NaN)
    }))
    .filter(
      bucket =>
        bucket.name && !Number.isNaN(bucket.percent) && !Number.isNaN(bucket.resetsAt.getTime())
    );

  if (!buckets.some(bucket => bucket.name == allModels)) {
    throw new Error(`unexpected response shape, the endpoint may have changed`);
  }

  return buckets;
}

function describe(buckets: readonly Bucket[], watched: Bucket, state?: State): string {
  const usage = buckets.map(bucket => `${bucket.name} ${bucket.percent.toFixed(1)}%`).join(' · ');
  // Rounded, since the endpoint puts a reset a fraction of a second before the hour.
  const reset = new Date(Math.round(watched.resetsAt.getTime() / msPerMinute) * msPerMinute);
  const resetLabel = reset.toLocaleString(undefined, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
  const untilReset = watched.resetsAt.getTime() - Date.now();

  let pace = '';
  if (state) {
    const elapsed = Date.now() - state.startedAt;
    const rate = (watched.percent - state.startPercent) / elapsed;
    const projected = watched.percent + rate * untilReset;
    pace = ` | pace ${state.bucket} ${projected.toFixed(0)}% at reset`;
  }

  return `${usage} | resets ${resetLabel} (in ${formatDuration(untilReset)})${pace}`;
}

// A new week measures the pace and the steps from a new baseline.
function inCurrentWeek(state: State, watched: Bucket): State {
  const isNewWeek = Math.abs(watched.resetsAt.getTime() - state.resetsAt) > msPerHour;
  return isNewWeek ? { ...state, ...baselineOf(watched) } : state;
}

function baselineOf(
  watched: Bucket
): Pick<State, 'startedAt' | 'startPercent' | 'resetsAt' | 'lastStep'> {
  return {
    startedAt: Date.now(),
    startPercent: watched.percent,
    resetsAt: watched.resetsAt.getTime(),
    lastStep: stepOf(watched.percent)
  };
}

function emit(line: string): void {
  process.stdout.write(`${line}\n`);
}

function findBucket(buckets: readonly Bucket[], name: string): Bucket {
  const bucket = buckets.find(candidate => candidate.name.toLowerCase() == name.toLowerCase());
  if (!bucket) {
    const names = buckets.map(candidate => candidate.name).join(', ');
    throw new Error(`no weekly bucket named "${name}", available: ${names}`);
  }

  return bucket;
}

function stepOf(percent: number): number {
  return Math.floor(percent / stepSize) * stepSize;
}

function formatDuration(ms: number): string {
  const hours = Math.max(0, Math.round(ms / msPerHour));
  return hours >= hoursPerDay
    ? `${Math.floor(hours / hoursPerDay)}d ${hours % hoursPerDay}h`
    : `${hours}h`;
}
