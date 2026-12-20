# Bun and mise

- End a Bun CLI by setting `process.exitCode`, never `process.exit()` after a stdout write: piped output gets cut at 64 KiB with exit 0.
- mise appends a task's arguments to the last command of its `run` list only: give a task that takes arguments a single command.
- mise runs `depends_post` tasks after a failed `run` too, keeping the run's exit code: write a post task's output to read right after a failure.
