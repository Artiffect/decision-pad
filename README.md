# decision-pad

English · [한국어](README.ko.md)

**Version 0.1.0** · tested on Claude Code 2.1.346

A side panel for Claude Code with three tabs:

- **Decide**: when Claude ends a reply with a question, its options become buttons.
- **Changes**: files changed on your branch, as a tree. Click one to open it in your editor.
- **Context**: how full the context window is, and what is filling it.

## Install

```
claude plugin install decision-pad --marketplace Artiffect/decision-pad
```

Start a new Claude Code session and the panel opens on the right. In a session that was already open, run `/reload-plugins` first.

## Opening the panel

| Command | What it does |
|---|---|
| `/decision-pad` | Open the panel (if you closed it with ✕) |
| `/decision-pad decide` | Open on the Decide tab |
| `/decision-pad changes` | Open on the Changes tab |
| `/decision-pad context` | Open on the Context tab |

Click a tab name at the top to switch. The panel fits its width: on a narrow panel, bars and labels drop out so names stay readable.

## Decide

When Claude's reply ends with a question in the format below, the panel switches to Decide and shows it as a card.

1. **Pick an option.** Click it, or press its letter (`a`, `b`, …) while the panel has focus (click the panel first). The picked option gets a filled bar. The recommended one is marked with a green `*`.
2. **Or write your own.** Click `✎ Write my own`, type, press Enter.
3. **Several questions?** The dots in the card show progress. Picking moves to the next question; `◀ Prev` / `Next ▶` move by hand.
4. **Add a note (optional).** Type in the `Note` field. It is sent below your answers.
5. **Check what will be sent.** The lines starting with `→` are the exact text.
6. **Send.** `▶ Send` turns solid once every question is answered. `* Use recommended` answers every unanswered question with its recommended option and sends at once.

The answer is sent as your message, and the panel goes back to the tab you were on.

### Question format

```
➡️ Recommended: why the first option is the better one.

❓ Q - Short title: the question
a) First option: one line of detail (Recommended)
b) Second option
c) Third option
```

- `❓ Q` starts a question. For several, number them: `❓ Q1`, `❓ Q2`.
- Options are `a)`, `b)`, … Mark the recommended one with `(Recommended)` or `(추천)`.
- `Name: detail` in an option is shown as a bold name with the detail below.
- A `➡️` line before the question is shown in the card as the reason.

To make Claude ask this way, put the format in your `CLAUDE.md`, for example:

```
When you need me to choose, end your reply with a ❓ Q block (format above)
instead of asking in prose. Put the recommended option first.
```

## Changes

- **What it compares:** your branch against `dev`, `main` or `master` (the first that exists), plus anything not committed yet. On a base branch, only uncommitted changes.
- **Cards:** `Uncommitted` and `Committed` are listed separately, each as a folder tree.
- **Colors:** new files are green, changed files yellow, deleted files red. `+12 −3` is lines added and removed; the 5-cell bar compares each file with the largest change.
- **Open a file:** click it. Pick the editor in `Open in` (Zed, Antigravity, Cursor, IntelliJ). Your choice is remembered across sessions.
- **Not a git folder?** It lists the files Claude edited in this session instead.
- **Refresh:** after each Claude reply, and when you click the tab.

## Context

- **Usage card:** model, `% used` (green, yellow from 80%, red from 90%), a bar colored by category, and tokens used / left. The percentage is the same as the status line's `ctx`: it is measured against the window where auto-compact starts.
- **What's using it:** the biggest categories (messages, system tools, skills, MCP tools, …).
- **Loaded:** skills used in this session, and memory files (`CLAUDE.md` and others) with their size.
- **Largest items:** the five biggest messages and tool results so far (estimated).
- **Compact:** compacts the conversation. It does not run while Claude is working.
- **Clear:** clears the conversation. Press it twice within 5 seconds; the first press only arms it.
- **Refresh:** after each tool call (at most every 5 seconds), after each reply, and when you click the tab.

## Develop

```
git clone https://github.com/Artiffect/decision-pad
claude --plugin-dir ./decision-pad      # load it from the folder, reloads on save
claude plugin validate ./decision-pad
claude plugin test ./decision-pad
```

Design notes are in `DESIGN.md` (Korean).

## Changelog

- **0.1.0**: first release. Decide, Changes and Context tabs.
