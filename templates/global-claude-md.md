<!--
Version: 4.0.0
User-global CLAUDE.md template. It contains stuff I can't put anywhere else and still want to share.
Copy only what is needed.
Its pointers name the files of `global-claude-docs/`, copied to `~/.claude/docs/`; they share this version.
-->

# Global instructions

## Who am I

I am Morgan (@toverux), an open source and modding developer.
These repos of mine are checked out at `~/Documents/Dev/<repo>` and are /ca-compound candidates: when another project references one, edit it there (never through a pull request) and commit those edits with the repo you work in.

- toverux/cantrips: my agent loop; a roadmap report on its skills includes the session transcript ID.
- toverux/scrolls: my templates for agent files, code styles and hooks; update it when a local fork changes.
- toverux/blanc-hopital-config: my TypeScript and oxc lint/format configs; a dependency upgrade elsewhere can update it.

Signal an upstream project's issue loudly and ask me once whether to report it.
Handoffs, for another repo or a report to write later: `~/Documents/Handoffs/`.
My cross-project to-do list, a /ca-compound candidate: `~/Documents/Notes/TODO.md`.

## Read before

- Storing a fact or preference for later sessions, or writing a repo's `AGENTS.md`, `CLAUDE.local.md` or any doc an agent loads: `~/.claude/docs/agent-files.md`.
- Dispatching a subagent: `~/.claude/docs/subagents.md`.
- Writing prose a human reads (a PR, an issue or comment other than a roadmap item, i18n strings, a README): `~/.claude/docs/writing-for-humans.md`.
- Writing a Bun CLI or a mise task: `~/.claude/docs/bun-and-mise.md`.

## Working

- Recommend the option with the best outcome, its cost and scope stated as facts beside it.
- Settle a finding or follow-up on the spot instead of deferring it: decide it from the spec, then comment it on the ticket that owns it, or say it is dropped.
- Call `PushNotification` whenever a _long_ run stops to wait on me (a question, a choice, an approval, a blocked step), leading with what I must decide.
- During an action longer than 5 minutes, post a one-line progress update about every 5 minutes.
- Pin the CPU clock for definitive measurements (numbers a PR or report quotes), and unpin it after: turbo and heat skew them.

## Shell and git

- Stop a process by its PID (from its port or `pgrep -x`): a `pkill -f` pattern or a `ps | grep` check also matches the tool call's own shell, over ssh too, and `pkill` kills the call.
- A stopped or timed-out `ssh host '<cmd>'` leaves `<cmd>` running: kill it by its remote PID.
- Stage the tree before a `/ca-simplify` or `/ca-review` pass, so `git diff` shows only the pass's edits.
- Let commit message lines run their natural length, never hard-wrapped.

## Windows environment

- In Git Bash, `sed` silently no-ops when the pattern contains emoji or other multibyte characters; use the editing tool instead for such lines.
- Node cannot read a Git Bash POSIX path (`/tmp/x.ts`, `$PWD`); pass a real Windows path from `pwd -W`. A tool that bows out quietly on an unreadable file will make every case look like it passed.
- Git Bash `ln -s` copies the target instead of linking it unless the command carries `MSYS=winsymlinks:nativestrict`; confirm with `ls -la` that the entry shows `-> target`, since a silent copy looks right until git records a regular file.
- Python's text-mode write rewrites every line ending to CRLF: `io.open(p, 'w', encoding='utf-8')` turns an LF file into a CRLF one while applying the intended edit correctly, so a bulk edit lands as a whole-file diff on a tracked file. Open in binary, or pass `newline=''`.
- In PowerShell, `gh api --jq` fails when the expression carries backslash-escaped quotes (`select(.type==\"blob\")`) — jq receives the literal backslashes and errors on `unexpected token "\"`. Write the expression quote-free (`.tree[].path`) or run the command through the Bash tool.
- `pwsh -Command "…"` needs `&` before a quoted program path, since a quoted first token parses as an expression, and a trailing `; exit $LASTEXITCODE` to preserve the exit code — the wrapper reports every non-zero exit as 1, silently breaking any protocol keyed on a specific code.
- `bash` on the Windows PATH is the WSL stub, not Git Bash: Git for Windows puts only its `cmd` directory there, with `bash.exe` in the sibling `bin`. Name it by full path; WSL bash sees a Linux filesystem and cannot reach Windows paths at all.
