# Architecture Note

## What I prioritized

I optimized for a complete, demoable product loop over framework sophistication:

- A usable editor with formatting, autosave, and document switching
- Real persistence that survives refreshes and restart
- A believable sharing workflow with distinct owner and shared states
- File import that feeds directly into the editing flow
- Simple automated coverage around data transformation and sanitization

## Why this stack

I used a dependency-free Node server plus a static frontend so the build stayed reliable inside a tight timebox and restricted environment. That decision traded ecosystem convenience for faster end-to-end delivery and easier reviewer setup.

## Data model

`data/store.json` stores:

- `users`: seeded demo identities
- `documents`: owner, title, HTML content, attachment metadata, timestamps
- `shares`: document-to-user access grants

Documents store rich text as HTML so formatting survives reloads in a straightforward way.

## Key product decisions

- Sharing is intentionally simple: owner-only grants, no permissions matrix, no revocation UI
- Editing uses `contenteditable` with a compact toolbar instead of a full editor framework
- File upload creates a new document because that keeps import behavior understandable and easy to demo
- User identity is simulated with a workspace switcher rather than a full auth system

## Tradeoffs and limitations

- `document.execCommand` is deprecated but still broadly usable for a lightweight assignment build
- Persistence uses a JSON file, so concurrency and multi-process safety are limited
- Import support is deliberately narrow: `.txt`, `.md`, `.html`
- HTML sanitization is basic and intended for demo safety, not production-grade security
- There is no conflict resolution or real-time collaboration

## What I would do next

- Replace the editor implementation with ProseMirror, TipTap, or Lexical
- Move persistence to SQLite or Postgres with proper document/share tables
- Add invite removal, view-only/edit permissions, and audit history
- Add E2E coverage for editing and sharing flows
- Deploy to a public Node host with environment-based storage
