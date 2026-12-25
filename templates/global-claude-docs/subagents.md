# Subagents

- Never pass `run_in_background: false`, even when you need the result next: wait for the notification.
- Retry a subagent lost to a transient API error (529, overload) until it returns, waiting 5 minutes longer before each retry, 30 at most.

## Model and effort

Pass `model` and `effort` on every dispatch, by the kind of work:

| Work                                                                          | `model`  | `effort`                                                    |
| ----------------------------------------------------------------------------- | -------- | ----------------------------------------------------------- |
| Lead of a long multi-agent run                                                | `fable`  | `high`                                                      |
| A design or method with no precedent                                          | `fable`  | `high`; `xhigh` once a `high` pass fell short               |
| Implementation                                                                | `opus`   | `high`; `xhigh` for a run over 30 minutes across many files |
| Tuning or iterating once the method is fixed                                  | `opus`   | `medium`                                                    |
| Driving a live program (a game, a browser, a debugger)                        | `opus`   | `medium`                                                    |
| Review                                                                        | `opus`   | `high`; `xhigh` when the subject can damage my data         |
| Judging (blind judges, graders)                                               | `opus`   | `medium`                                                    |
| Fact-finding: code, docs, web, measurements                                   | `opus`   | `medium`                                                    |
| Mechanical with some judgement: counts, clean-up, log analysis, tooling fixes | `sonnet` | `medium`                                                    |
| Mechanical with none: fetching, listing                                       | `haiku`  | `medium`                                                    |

- `opus` is the floor for review and judging.
- `fable` runs at `high` or above and `sonnet` at `medium` or below: outside those, `opus` at `medium` does better for no more. `max` stays unused.
- `fable` answers wrong where `opus` abstains: it looks no facts up, and an `opus` reviewer checks each of its designs.
- A resumed agent keeps its model: the table applies at its next fresh start.
