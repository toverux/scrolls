# Issue

Fits a bug or a proposal the repo wants filed before the PR, or one filed on its own.

## Skeleton

```markdown
<Title: the failure as the user meets it, in the repo's issue title form.>

<What the code does now, in a sentence or two, then every cost the user can observe, as a list: each failure first, its evidence nested under it, then the smaller costs (time, context, clutter).>

## Proposed fix

<The fix in a sentence, why this approach where a maintainer would expect another, then the code it proposes where it is short.>

## <Other places the same fix applies, where there are any>
```

## Rules

- Every cost comes before the fix, so the maintainer weighs the fix against the whole case.
- Evidence carries its conditions (the model, the count, the setup), as the PR body's numbers do.
- A reason that is the author's judgement rather than a measurement reads as theirs ("I think…").
