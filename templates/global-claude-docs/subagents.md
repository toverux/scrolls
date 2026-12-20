# Subagents

- Never pass `run_in_background: false`, even when you need the result next: wait for the notification.
- Retry a subagent lost to a transient API error (529, overload) until it returns, waiting 5 minutes longer before each retry, 30 at most.
- `model: haiku` only for a mechanical subagent (listing, counting, fetching, no judgement); the default model for any search, analysis or edit.
