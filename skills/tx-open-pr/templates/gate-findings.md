# Review findings section

Added last to any shape under `--disclose-gate`, on a branch that went through `/ca-review`: every finding the gate recorded, with its verdict, ruling and outcome.

## Source

The gate's state file, which the findings script keeps under `~/.local/state/cantrips/ca-review/` (`$XDG_STATE_HOME` where set), one JSON per run: its `findings` list holds each numbered finding's location, summary, verdict, ruling and outcome, and its `refuted` list the refuted ones, which carry no ID. Where it is gone, rebuild it from the session transcript: each `findings.ts` call's input JSON and printed block hold the same data. Take the run on the PR's final branch only.

## Skeleton

```markdown
## Review findings

The AI review gate of [🪄 cantrips](https://github.com/toverux/cantrips) ran <rounds> rounds over the branch and recorded <total> findings: <n> fixed, <n> declined, <n> refuted, <n> skipped and <n> that needed no change.

Each round, up to <n> finder agents searched the diff for defects, each from its own angle; verifiers checked every finding against the code (Verdict), and an arbiter ruled whether it was worth fixing in this PR (Ruling). Line numbers are from the reviewed revision.

_This log is intended for maintainers and AI agents who want to trace how a decision was made._

<details>
<summary>All review findings (<total>)</summary>

| ID  | Round | Where         | Finding   | Verdict   | Ruling | Outcome |
| --- | ----- | ------------- | --------- | --------- | ------ | ------- |
| F1  | 1     | <file>:<line> | <finding> | CONFIRMED | fix    | fixed   |

</details>
```

## Rules

- Every finding of the run, refuted ones included, in ID order; refuted findings last, with `-` as the ID and as the ruling.
- The blank line after `<summary>` stays: without it GitHub renders the table as text.
- Where: the short path and line. A file the PR doesn't carry (gitignored notes) reads "my local notes", and a finding on the PR's own text "this PR's text"; a file whose extension the lint refuses in prose (`.md`, `.json`, `.py`) reads as its human title ("English strings, line 45").
- Finding: one plain sentence of at most 25 words, from the finding's summary and evidence, with nothing they don't say.
- Ruling: `fix`, or `declined:` and the arbiter's reason in at most 10 words.
- Outcome: `fixed`, `not changed` for a declined finding, `no change needed`, `skipped:` and its reason in at most 10 words, `parked`, or `refuted`.
- The opening line's counts add up to the table's rows, a category with no finding left out; a fix the arbiter raised itself counts as fixed.
- The finder count is the most finder agents one round launched, counted from the session's agent launches (`cantrips:finder:*`): the state file doesn't record it.
- "to" for a range, never a dash.
