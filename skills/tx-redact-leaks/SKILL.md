---
name: tx-redact-leaks
description: Find secrets leaked into agent transcripts and other local files, redact the ones you approve in place, and recap them per platform.
argument-hint: '[paths, or what leaked, free text]'
disable-model-invocation: true
version: 1.0.0
---

# Redact leaks

`leaks.ts` finds secrets and overwrites the approved ones; it needs Bun and ripgrep.
It prints IDs and masked context, never a value. Keep it so: a secret you print is a new leak, in this very transcript.

## 1. Scan

```sh
bun ${CLAUDE_SKILL_DIR}/leaks.ts scan ~/.claude/{projects,file-history,history.jsonl} ~/.codex/{sessions,history.jsonl}
```

- The arguments replace or extend these paths. Take only places that hold _records_ of a secret: a config that uses it is where it belongs, and redacting it breaks its tool.
- For a leak the user names, add `--known` and pipe the value in from where it lives, such as `op read '<ref>' | bun …`. This also finds secrets of no known format.
- The scan misses short or unlabeled passwords, and whatever sits in compressed files.

## 2. Triage

Sort every candidate by its context:

- **Real**: goes to the user.
- **Fixture**: test data, documentation examples, `YOUR_PASSWORD`. A value in many files of one repo is often one.
- **Harmless**: public client keys, expired presigned links, IDs that are no secret alone, chance matches in encoded data.

A truncated copy of a secret has an ID of its own: approve it with the whole one.
Name the platform of each real one from its variable name, host or context, where the scan could not.

**Done when** every candidate has a verdict.

## 3. Gate

Show the real ones as a table, grouped and counted per platform (ID, name, where), then the others in a line per group. Tell the user, and wait for their approval:

- The record may hold the only copy of a live secret: save it elsewhere first.
- `file-history` feeds `/rewind`, which would then restore the redacted text into the file.

## 4. Redact

```sh
bun ${CLAUDE_SKILL_DIR}/leaks.ts redact --id <id>=<platform> --id <id>=<platform> <the same paths>
```

Pass `--known` again if the scan had it. The script replaces each secret with `REDACTED-<id>` of the same length, so that JSON stays valid and running sessions keep their files, then scans again.

- `STILL THERE`: rerun once, since a running session may have written it again.
- `STILL THERE (binary)`: a database, which the script leaves alone. Clean it through its own tool, or report it.
- In a git-tracked file, the history still holds the secret: say so.

**Done when** the script prints `Verified`, or each file left is explained.

## 5. Recap

End on the script's table of tokens cleaned per platform, each platform followed by the names of its tokens, then:

- what was left in place, and why;
- what to rotate, most powerful first. Redacting cleans this machine only: a secret in a transcript was also sent to the model's provider.
