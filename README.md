# decision-pad

English · [한국어](README.ko.md)

A side panel for Claude Code with three tabs:

- **Decide**: when Claude ends a reply with a question, its options become buttons. Pick one, add a note, press Send.
- **Changes**: files changed on your branch (vs `dev`, `main` or `master`), as a tree with `+/−` line counts. Click a file to open it in Zed, Antigravity, Cursor or IntelliJ.
- **Context**: context window usage, what is filling it, loaded skills and memory files, and the largest items. Compact and Clear buttons.

## Install

```
claude plugin install decision-pad --marketplace Artiffect/decision-pad
```

The panel opens when a session starts. If it is closed, run `/decision-pad` (or `/decision-pad changes`, `/decision-pad context`).

## Question format

The Decide tab reads this block at the end of Claude's reply:

```
❓ Q - Short title: the question
a) First option (Recommended)
b) Second option
```

Several questions: `❓ Q1`, `❓ Q2`. Mark the recommended option with `(Recommended)` or `(추천)`. A line starting with `➡️` before the question is shown as the reason.

To make Claude ask this way, add the format to your `CLAUDE.md`.

## Develop

```
claude plugin validate .
claude plugin test .
```

Design notes are in `DESIGN.md` (Korean).
