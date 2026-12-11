---
name: tx-open-pr
description: Open a pull request from the current branch, its body drafted from the commits and the repo's records in one of the template shapes, humanized, revised with the user, then pushed and opened.
argument-hint: '[shape or facts, free text] [--disclose-gate]'
disable-model-invocation: true
version: 2.0.0
# Lints the PR's title and body file before `gh pr create`, `gh pr edit` or the REST fallback runs, and refuses the command on an error-level hit; see check-pr-body.ts, which allows any other `gh` command silently.
# The paths go through `$HOME`: `${CLAUDE_SKILL_DIR}` is empty in a hook command, and `${CLAUDE_PROJECT_DIR}` is the repo the PR comes from.
hooks:
  PreToolUse:
    - matcher: Bash
      hooks:
        - type: command
          if: 'Bash(gh *)'
          command: 'bun "$HOME/.claude/skills/tx-open-pr/check-pr-body.ts" --config "$HOME/.claude/skills/humanizer/.vale.ini"'
---

# Open a PR

A run turns the current branch into a pull request a maintainer can skim: a draft built from the commits and the repo's own records, in Simplified Technical English, a humanizer pass, a critique by a fresh agent and a second pass, the user's edits with a lint after each, then the push and `gh pr create`, which a hook refuses while the text carries an error-level lint hit.

The arguments, when given, name the shape or carry facts: which commits the PR covers, the base, what the body must say or leave out. `--disclose-gate` ends the body with every finding of the branch's `/ca-review` run, in the section of [`gate-findings.md`](templates/gate-findings.md).

This skill is under construction: step 9 refines it after every PR it opens, from what the run taught.

## 1. Read the branch

- `git fetch` every remote, then the base: the target repo's default branch (`gh repo view <target> --json defaultBranchRef`).
- An open PR for the branch: `gh pr list --repo <target> --head <branch> --state open`. One found goes to the user before anything else: this run then rewrites its body, or stops.
- The commits: `git log <base>..HEAD` with bodies, and `git diff --stat <base>..HEAD`.
- The diff itself, read against the commit messages: a change no commit names, or a file outside the branch's goal, goes to the user before drafting.
- The records behind them, which the project agent file (`CLAUDE.local.md`, `AGENTS.md`) names: a findings folder, a roadmap, a changelog. Read the entries the commits came from.
- The remotes: the one the branch pushes to (`git remote -v`, and the head owner of the user's previous PR: `gh pr list --author @me --state all --json number,headRepositoryOwner,headRefName`), and the repo that hosts the PR.
- The repo's conventions for a PR: its sections and checklist from a contributing file (`CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md`, a PR section of the README); its title form from that file or from the last ten merged PR titles (`gh pr list --repo <target> --state merged --limit 10 --json title`), where a shared pattern counts and a mix of forms does not. Where neither yields one, the templates here set the convention.
- No PR body is read, the user's or anyone's: a past body is as likely an agent's text as a person's, and it would become the voice.
- The repo's AI-use policy: an `AI_POLICY.md`, an AI section of the contributing file, a disclosure box in the PR template. Put it to the user before drafting, with what it asks: what to disclose, or whether to open the PR at all.
- The project agent file's rules on PRs: the voice, which wins over the humanizer voice file where the two differ, what stays out, what to update once the PR is open.

**Done when** no open PR stands in the way, the diff matches its commits, the commits, their records, the base, the push remote, the target repo, and the repo's PR convention or its absence are in context, and the AI-use policy, where the repo has one, has been put to the user.

## 2. Pick the shape

One template from `templates/`, each stating what it fits:

- [`per-commit-changes.md`](templates/per-commit-changes.md): independent changes, one section per commit.
- [`single-change.md`](templates/single-change.md): one improvement across the branch, in prose.
- [`measured-series.md`](templates/measured-series.md): several commits toward one measured outcome, the headline table first.

A branch with measurements adds the section of [`benchmark.md`](templates/benchmark.md) where its shape says. Under `--disclose-gate`, the section of [`gate-findings.md`](templates/gate-findings.md) closes the body, whatever the shape.

Where the repo asks for an issue before a PR and none exists for the branch, the run drafts that issue too, in the shape of [`issue.md`](templates/issue.md), at `<dir>/<repo>-issue-<branch>.md`; it goes through every step beside the PR body, and the critique takes the brief without the commits, the diff stat and the Against the commits lens. The issue then holds the motivation: the PR body opens on a bold line pointing to it, and leaves the case to it.

The user's argument names it when they have a preference. Otherwise propose one in a line, the template and what in the branch fits it, and wait for their approval before drafting. A branch that fits none takes the closest template, and step 9 adds the missing one.

**Done when** the user has approved a template.

## 3. Draft

Write in ASD-STE100 Simplified Technical English, in the project's ubiquitous language, and give the maintainer a little context before each change. Read the humanizer voice file, `~/.claude/skills/humanizer/voice.md`, first for the rest: first person for what the user chose, and Claude's own patterns to remove. A project voice rule from step 1 wins over both, and the rules below are about content.

Write `<dir>/<repo>-pr-<branch>.md`, `<dir>` being the project's scratch folder where the project agent file names one (gitignored, so a reboot can't take the draft), `/tmp` otherwise: line 1 the title, line 2 blank, the body after, in the template's skeleton. A repo convention from step 1 overrides the skeleton where the two differ: its title form, its required sections, its checklist.

Rules for the body, whatever the shape:

- The title becomes the merge commit: it follows the repo's title convention and states what the change gets the user, not its mechanism:
  - Bad: `perf(server): negotiate permessage-deflate on the websocket`
  - Good: `perf(server): cut websocket frame size by 70%+ with gzipping`
  - A number in the title holds across the whole table, not its best cell: `up to 90%` taken from one row of seven overstates the change.
  - A file name with a listed extension (`.md`, `.py`, `.json`) in the title is an error-level lint hit the hook refuses: name the file by its human title or without the extension, or demote `AiTells.FilePath` in the local Vale config.
- The body opens on the problem as the user meets it, in plain words, then the change. The list of touched functions belongs to the diff:
  - Bad: "Removed implicit workspace carry-over from every "new thread" entry point (cmd+n / cmd+shift+o, sidebar v1/v2 buttons, command palette). New threads inherit only the project from context; branch, worktree, and env mode always come from the configured defaults. Deleted buildContextualThreadOptions, startNewThreadInProjectFromContext, and the v1 sidebar's seed-context machinery."
  - Good: "My "new worktree" default was ignored when starting new threads on existing worktrees. Not intuitive. Now your preferences always apply."
- Every claim comes from a commit message, a record or the diff. A number carries its conditions (the hardware, the data size, what was timed) as the record states them.
- Before a claim rests on a test result, check the records written after it: a later finding can show the test didn't do what a player does. The critique reads only the body and the commits, so it can't catch this.
- A bug's failure reads as the code's behavior before the change ("Currently, …") wherever the reader could take it for the new behavior.
- The body states the failure, its cause and the change. The evidence of the testing stays in the records; a maintainer asks for it when they want it.
- A fix for something that once worked says what changed under it, and since when, as far as the sources tell; where they can't date it, the body says so.
- The change states what is new to its reader. On someone else's repo, a mechanism the maintainer wrote (their dialog, their setting, their system) is named, never explained.
- A claim about when a bug hits names the setup it needs (a mod installed locally or subscribed, a deferred or immediate load, the settings), checked against the records, and a symptom from a report is tied to a cause only where a record links them: a draft that ties a fix to the reports overstates what it fixes.
- A detail of the session's test case (the fixture, the dataset, the input that happened to show the bug) stands only where the fix depends on it; elsewhere, state the rule it is an instance of.
- A name the maintainer may not know (another project, a tool, an acronym) is spelled out or left out.
- Short paragraphs, one idea each. The template sets the headings.

**Done when** each section the template calls for is written and every claim traces to a source.

## 4. Humanize, first pass

Run `humanizer` on the file in file mode, one pass over the whole text, keeping the Simplified Technical English of step 3.

**Done when** the pass ran.

## 5. Critique

First put the draft's framing to the user in one line, the story the body tells, and wait: a reframe after the critique spends its rounds on a dead draft.

The reviewer takes the brief of [`critique.md`](critique.md). Where this session ran `/ca-review` on the branch and its `cantrips:arbiter` agent is still in context, spawned here and addressable by its id, send the brief to that agent: it already holds the diff's reading. Otherwise spawn a fresh agent, in the background, with the brief as its whole prompt and nothing of this session; an arbiter reachable only through a transcript or a checkpoint counts as absent. Wait for the report.

Apply each finding that holds against the sources. Where one asks for context, add what the records hold. An addition or a rewrite is a new claim: trace it to a record before writing it, as step 3 asks. A finding that asks for what the sources lack stays open, and goes in the hand-off note of step 7. A finding the sources refute, or that overstates what it quotes, is ignored, with the fact that refutes it.

A change the body lists and the commit message leaves out goes to the user, with an offer to amend the message while the commit is unpushed: history keeps the message, not the body.

Then send the same agent the re-read message of the brief, with the open findings named and the ignored ones with their refutation, and wait again. Rounds go on until consensus, a round whose findings are all open ones or none, or until four rounds have run.

**Done when** a round reached consensus or four rounds ran, every finding applied or listed for the hand-off.

## 6. Humanize and shorten

Run `humanizer` on the file in file mode, one pass over the whole text, keeping the Simplified Technical English of step 3, so the critique's rewrites read like the rest.

Then shorten the whole text: cut each sentence the reader can skip without losing a decision or a number, say each thing once, and merge what a list splits for no reason. The repo's required sections and the evals it asks for stay whole.

**Done when** the pass ran and the shortened text is on disk.

## 7. Hand off and loop on the edits

Give the user the path, the shape chosen and why, the critique findings left open, and what to decide. They edit the file in their editor and ask for changes in the chat.

After each of their turns, before acting on it, re-read the file from disk and flag what their edits introduced: a claim the sources contradict, a name or acronym the maintainer may not know, an abbreviation from another language or a typo, a claim the rest of the text leans on and that is now gone. Then apply what they asked, and quote the changed passage in the reply.

Then lint the file, title line included, and list the hits left in the reply, each as its line, its rule and its message, so the user chooses what to keep: a suggestion they keep stays, an error-level hit (a dash, a file path, an agent footer) stops step 8's command until it is gone.

```sh
[ -d ~/.claude/skills/humanizer/styles/AiTells ] || vale --config ~/.claude/skills/humanizer/.vale.ini sync
vale --config ~/.claude/skills/humanizer/.vale.ini --ext=.md < <file>
```

**Done when** the user has said to open the PR, the file was re-read since their last edit, and its last lint is in the reply.

## 8. Open

- Scan the title, the body, its quotes and attachments for secrets and private details: a token, a home path, an internal host, a name the user kept out.
- Where the user has no fork of the target yet, create one with `gh repo fork <target> --clone=false` (`--remote` is refused beside a repo argument) and add it as a remote.
- Where the PR holds one commit, or the repo squash-merges, the commit title matches the PR's final title, user edits included: reword the unpushed commit before the push.
- `git push -u <remote> <branch>`; a local branch pushed under another name goes as `git push <remote> HEAD:refs/heads/<name>`, without `-u`, which would point the local branch's upstream at the fork.
- An issue drafted beside the PR is filed first, `gh issue create --repo <target> --title "<line 1>" --body-file <issue body file>`, and its number replaces the placeholder in the PR body before the PR's body file is written.
- Write the body to its own file, `<dir>/<repo>-pr-<branch>-body.md`, from line 3 of the draft on (`tail -n +3 <file> > <body file>`), and write the title out in the command as it stands on line 1, in double quotes with a backslash before each backtick, `$` or `"` in it, so the shell runs nothing from it. The hook this skill registers lints both before the command runs and refuses it on an error-level hit; a `$(…)` title or a `<(…)` body gives it nothing to read.
- `gh pr create --repo <target> --base <base> --head <owner>:<branch> --title "<line 1>" --body-file <body file>`, ready for review rather than a draft, so the review bots run; the open PR of step 1 takes `gh pr edit <number> --repo <target> --title "<line 1>" --body-file <body file>` instead, which the hook lints the same way. Where it fails on a spent GraphQL rate limit, open it through REST: `gh api repos/<owner>/<repo>/pulls -f title="<line 1>" -f head=<owner>:<branch> -f base=<base> -F body=@<body file>`.
- The body carries the whole case; a comment goes on the PR only when the user asks for one.
- The bookkeeping the project agent file asks for after a PR: a roadmap item closed, a handoff written.

- Once the PR's body reads back the same, delete the draft and the body file.

**Done when** the diff is empty but for a trailing newline, the bookkeeping is done, the draft and body file are deleted, and the reply gives the URL.

## 9. Refine this skill

Put to the user what the run taught: a step they had to ask for, a check that caught something, a rule they gave on the text, a shape no template fit. Write the approved changes in the source, `~/Documents/Dev/scrolls/skills/tx-open-pr/` (`SKILL.md`, the template used, or a new template), bump `version`, copy the folder over `~/.claude/skills/tx-open-pr/`, and commit in scrolls.

**Done when** the approved changes are committed in scrolls and the installed copy matches it.
