# Ajaia Docs Lite

A lightweight collaborative document editor built for the Ajaia full stack product engineer assignment. It supports seeded users, document ownership, sharing, rich-text editing, file import, and local persistence without external dependencies.

## Features

- Create, rename, **delete**, edit, save, and reopen documents in the browser
- Rich-text formatting: bold, italic, underline, strikethrough, headings (H1–H3), code block, bullet/numbered lists, text alignment, undo/redo
- Live **word and character count** in the topbar
- **Drag-and-drop** or click-to-browse file import into new editable documents
- Import `.txt`, `.md`, or `.html` files as editable documents
- Simulated multi-user sharing with clear **owned vs shared** visual distinction
- **Toast notification system** for feedback on all actions
- **Confirm modal** for destructive delete actions
- **Mobile-responsive** with slide-in sidebar drawer at ≤ 680 px
- Premium design system: glassmorphism panels, animated micro-interactions, Google Fonts
- Local JSON persistence — data survives refreshes and server restarts
- Automated tests (6 passing) using Node.js built-in test runner

## Assignment Coverage

### 1. Document Creation and Editing

- Create a document from the sidebar
- Rename it inline in the title field
- Edit content in the browser with bold, italic, underline, headings, bulleted lists, and numbered lists
- Autosave changes and reopen them after refresh

### 2. File Upload

- Upload `.txt`, `.md`, or `.html` files from the sidebar
- Each upload becomes a new editable document
- Imported content is rendered directly in the editor and saved persistently

### 3. Sharing

- Every document has a single owner
- The owner can grant another seeded user access from the share panel
- The sidebar separates `Owned by you` and `Shared with you` documents
- Bob can already see Alice's seeded `Launch Brief` as a shared doc for quick review demos

### 4. Persistence

- Documents and shares are stored in `data/store.json`
- Uploaded source files are saved in `data/uploads`
- Refreshing the page or restarting the server preserves documents, formatting, and shared access

### 5. Product and Engineering Quality

- Setup and run instructions are included below
- Basic validation and API/UI error messages are included
- Automated tests cover formatting helpers plus import/share/persistence behavior
- Architecture and AI workflow notes are included in separate docs

## Stack

- Frontend: Vanilla HTML, CSS, and JavaScript
- Backend: Node.js HTTP server
- Persistence: Local JSON file storage in `data/store.json`
- Tests: `node:test`

## Getting Started

### Prerequisites

- Node.js 20+

### Run locally

```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000).

### Demo flow

1. Start as `Alice Johnson`
2. Open `Launch Brief` or create a new document
3. Type into the editor and refresh the page to confirm persistence
4. Share the document with `Bob Singh` or `Carol Chen`
5. Switch the acting user from the sidebar to verify the shared document appears under `Shared with you`
6. Import a `.txt`, `.md`, or `.html` file and confirm the content appears in the editor immediately

### Run tests

```bash
npm test
```

## Seeded Users

- Alice Johnson (`alice@ajaia.dev`)
- Bob Singh (`bob@ajaia.dev`)
- Carol Chen (`carol@ajaia.dev`)

Use the user switcher in the left sidebar to demonstrate sharing behavior.

## Supported File Imports

- `.txt`
- `.md`
- `.html`

Other file types are rejected in the UI and API.

## Architecture Notes

See [ARCHITECTURE.md](/E:/ai-assignment/ARCHITECTURE.md) for prioritization and tradeoffs.

## AI Workflow Notes

See [AI_USAGE.md](/E:/ai-assignment/AI_USAGE.md) for how AI was used during implementation.

## Deployment

See [DEPLOYMENT.md](/E:/ai-assignment/DEPLOYMENT.md) for a ready deployment path and the constraint encountered in this environment.
