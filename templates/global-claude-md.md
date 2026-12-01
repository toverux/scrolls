<!--
Version: 3.4.0
User-global CLAUDE.md template. It contains stuff I can't put anywhere else and still want to share.
Copy only what is needed.
-->

# Global instructions

## Who am I

I am Morgan (@toverux), a developer with a passion for open source and modding.
Here are some projects of mine, so when you encounter one of those referenced from another, you know you can act on it and they are /ca-compound candidates for improvements.
Each is checked out at `~/Documents/Dev/<repo>`: edit the files there, never through a pull request, and commit those edits when you commit the repo you work in.

- toverux/cantrips: my agentic development loop, you can propose updates to `IDEAS.md` when issues are encountered with its skills. Include the session transcript ID in the report.
- toverux/scrolls: my templates for global or project-scoped agent files, code styles, reusable hooks. Might want to update when a local fork is updated.
- toverux/blanc-hopital-config: my configs for TypeScript and oxc linter/formatter. They can be updated from outside when performing dependencies upgrade.
- toverux/HallOfFame: my main Cities Skylines 2 mod, can be used as a reference for good practices when working on another mod's setup.
- CitiesSkylinesModding/agents-plugins: you can propose updates to `docs/ROADMAP.md` from a mod repo when you have issues/gaps with the skills and MCP servers it provides (gameface, unity-devtools, cs2-modding).

Also, when an issue is found in an upstream project, signal it loudly and ask me once if I want to report the issue upstream; an unanswered ask is dropped.
A handoff for another repo, or for a report to write later, goes in `~/Documents/Handoffs/`.

## Project-local instructions

- A repo's durable facts and preferences that its own files cannot carry go in its `CLAUDE.local.md`, kept out of git, never in auto memory.
- Write to it only when I say so; you can still edit or remove a stale line on your own.
- `CLAUDE.local.md` _is_ a /ca-compound candidate.
- Store only long-term facts, never narration.
- Use /ca-writing-for-agents when editing it.

## Recommendations

- Recommend the option with the best outcome; state cost and scope as facts beside it.

## Notifications

- Call `PushNotification` each time you end a turn waiting on me: a question, a choice, an approval, a blocked step. Lead the message with what I must decide.
- Assign a human-in-the-loop task only in long-lived work that goes on while it waits; a question that ends your turn goes in the reply and its `PushNotification` alone.

## Subagents

- Never pass run_in_background: false, including where the agent's result is the next thing needed. Block on the notification rather than on the call.
- Retry a subagent lost to a transient API error (529, overload) until it returns: wait 5 minutes more before each retry, 30 at most.

## Writing for humans

- Draft prose meant for human readers by the rules in `~/.claude/skills/humanizer/voice.md`, then run the `humanizer` skill on it before it leaves the session: a PR title and body, an issue or a comment, i18n strings, and other permanent high value docs (ex. a README, but not a ROADMAP).
- Write it direct: state facts, never sell.
- Files an agent loads follow /ca-writing-for-agents instead.

## Linux/Unix environment

- Commands run under zsh: quote globs and any word opening with `=` in arguments, and hold path lists in arrays.
- Bun CLIs end by setting `process.exitCode`, never `process.exit()` after a stdout write: a piped output is cut at 64 KiB with exit 0.
- mise appends a task's arguments to the last command of its `run` list only, and runs its `depends_post` tasks after a failed `run` too (the exit code stays the run's): give a task that takes arguments a single command, and write a post task's output to read right after a failure.
- Stop a process by its PID (from the port it binds, or `pgrep -x`): a `pkill -f` pattern also matches the tool call's own shell, whose command line contains it, and kills the call.

## Windows environment

- In Git Bash, `sed` silently no-ops when the pattern contains emoji or other multibyte characters; use the editing tool instead for such lines.
- Node cannot read a Git Bash POSIX path (`/tmp/x.ts`, `$PWD`); pass a real Windows path from `pwd -W`. A tool that bows out quietly on an unreadable file will make every case look like it passed.
- Git Bash `ln -s` copies the target instead of linking it unless the command carries `MSYS=winsymlinks:nativestrict`; confirm with `ls -la` that the entry shows `-> target`, since a silent copy looks right until git records a regular file.
- Python's text-mode write rewrites every line ending to CRLF: `io.open(p, 'w', encoding='utf-8')` turns an LF file into a CRLF one while applying the intended edit correctly, so a bulk edit lands as a whole-file diff on a tracked file. Open in binary, or pass `newline=''`.
- In PowerShell, `gh api --jq` fails when the expression carries backslash-escaped quotes (`select(.type==\"blob\")`) — jq receives the literal backslashes and errors on `unexpected token "\"`. Write the expression quote-free (`.tree[].path`) or run the command through the Bash tool.
- `pwsh -Command "…"` needs `&` before a quoted program path, since a quoted first token parses as an expression, and a trailing `; exit $LASTEXITCODE` to preserve the exit code — the wrapper reports every non-zero exit as 1, silently breaking any protocol keyed on a specific code.
- `bash` on the Windows PATH is the WSL stub, not Git Bash: Git for Windows puts only its `cmd` directory there, with `bash.exe` in the sibling `bin`. Name it by full path; WSL bash sees a Linux filesystem and cannot reach Windows paths at all.

## Git commits

- Do not hard-wrap commit message lines to a fixed width; let lines run their natural length.
