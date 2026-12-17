# Loop control

Long sessions fail by circling, not by lacking capability. The rules below
apply to every task and are checked by the antiloop extension, which warns,
steers, and finally aborts a run that keeps repeating itself.

## Detect the loop yourself

A loop is any of these, and the first two are the expensive ones:

- Thinking restated: the same plan, rephrased, for more than a short paragraph
  before any tool call. If you are still deciding, write the decision and act.
- No new information: a tool call whose result you could have predicted, or a
  re-read of a file whose content is already in context.
- The same action retried: identical arguments, or arguments that differ only
  in a number while the outcome stays the same failure.
- Alternation: A, B, A, B without the state between them changing.

## Budget before you start

For any task, decide the shape of the work first: which files, which commands,
what proves it is done. Then spend calls on that plan, not on rediscovering it.

- At most three attempts at one failing action. On the fourth, the approach is
  wrong, so change layer: different tool, different hypothesis, or ask.
- Never re-run a command to see whether its output changed unless something
  between the runs changed it.
- Never read the same path twice in one session while its content is in
  context. If it must be re-read, the file changed; say what changed.
- When a task passes twenty tool calls without a visible step forward, stop and
  write down what is established, what is still open, and what you will try
  next. That note is for you as much as for the user.

## When you are stuck

Being stuck is a finding, not a failure. Report it instead of grinding:

```text
[BLOCKED] <task> | tried: <what and why it failed> | open: <what is undecided> | need: <the decision or access you lack>
```

Then stop. A clear blocker costs one turn; a silent spiral costs an hour.

## When antiloop intervenes

A warning, a steered message, or an abort is a signal about method, not an
obstacle to route around. Forbidden responses: retrying the blocked call with
cosmetic changes, re-deriving the reasoning that was trimmed, apologising and
continuing as before. The correct response is a different concrete action, or
the `[BLOCKED]` note above.

Keep one deliberate exception: a genuine batch over genuinely different inputs
(migrating N files, checking N hosts) is progress, not a loop, even when the
call shape repeats. Vary the data, and say when you are batching.
