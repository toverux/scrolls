---
name: tx-watch-usage
description: Keep working until a weekly Claude usage bucket reaches a target, then wrap up and stop.
argument-hint: '<bucket and target, free text, e.g. "consume weekly up to 90%">'
disable-model-invocation: true
version: 2.0.0
---

# Watch usage

Work on as usual while `watch.ts` polls the subscription's weekly usage every 5 minutes; it wakes you only on events.
Needs Bun, and Claude Code's OAuth credentials file, which the script reads itself.

## Start

Turn the arguments into a bucket (`all` for all models, or a model name such as `fable`) and a target percent, stop any watch still running from an earlier invocation, then run in the foreground:

```sh
rm -f /tmp/watch-usage-${CLAUDE_SESSION_ID}.json
bun ${CLAUDE_SKILL_DIR}/watch.ts --bucket <bucket> --target <percent> --state /tmp/watch-usage-${CLAUDE_SESSION_ID}.json
```

- `START`: confirm the target to the user in one line, with the buckets it printed.
- `ALREADY`: the target is already reached; report the line and ask before working.

## Watch

Rerun the same command with `run_in_background` (without the `rm`), and again each time it exits, until it prints `TARGET`.
Its lines are reports, never a reason to change pace:

- `STEP`: a 10-point step crossed; carry on.
- `BLIND`: polls are failing; send a PushNotification with the line and carry on. The next run wakes you on `RESTORED`.

## Target reached

The target is the stop line, reached only when `TARGET` prints. Then, in order:

1. Finish the step in progress; start nothing new.
2. Wait for running background subagents to finish.
3. Save state as this session's work defines it; with nothing defined, write a handoff note.
4. Stop everything that could wake you: monitors, background shells, scheduled wakeups, `/loop`.
5. Send a PushNotification with the `TARGET` line, then end on a final message.
