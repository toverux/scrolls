---
name: tx-model-dispatch
description: Re-evaluate which Claude model and effort each kind of subagent work gets, from current benchmarks.
disable-model-invocation: true
version: 1.0.0
---

# Model dispatch

The dispatch table lives in `~/.claude/docs/subagents.md`.
Evaluate it again against today's models and propose its next version.

1. Gather, through `web-fetch` agents run together, each marking a figure primary or secondary and writing "not on page" for a gap, for every current Claude model at every effort level:
   - from its Artificial Analysis page, `https://artificialanalysis.ai/models/<model-slug>`: the Intelligence Index, the output tokens and the time per task, the AA-Omniscience accuracy and non-hallucination rate, each single eval, the price. These pages carry the per-effort rows; the leaderboard pages carry highlights only.
   - from Anthropic's latest launch post and `https://platform.claude.com/docs/en/about-claude/models/choosing-a-model` and `.../build-with-claude/effort`: each model's default effort, the stated use of each model and effort, the honesty figures.
2. Compare, one row of the table at a time:
   - cost is output tokens times the output price; a model's effort level is **dominated** when another model matches its index for less, and a dominated level leaves the table;
   - tool-driven evals decide implementation and driving, the hardest-reasoning evals decide design, the hallucination rate decides fact-finding and review.
3. Keep the floors the doc states: they are my decision, whatever a benchmark says, so the evidence moves a row only above them.
4. Reply with the evidence in one table, the proposed table, what changes from the current one, and what the evidence cannot tell. End on the sources.
5. On my yes, edit the table and its rules in `~/.claude/docs/subagents.md`.
