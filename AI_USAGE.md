# AI-Native Workflow Note

## AI tools used

- **Antigravity (Google DeepMind)** — primary AI coding assistant used throughout this session
- Antigravity analyzed the existing codebase, identified gaps against the requirements, planned the UI overhaul, and produced all code changes in this iteration

## Where AI materially sped up the work

- **Gap analysis** — quickly mapped the existing implementation against all 5 assignment requirements and identified missing features (delete, drag-and-drop import, mobile sidebar, toast system, improved toolbar, delete modal, word count, accessibility labels)
- **CSS design system** — generated a comprehensive ~750-line design system with tokens, glassmorphism, animations, and mobile breakpoints in one pass
- **Consistency** — kept CSS variables and class names consistent across HTML and CSS across three files modified simultaneously
- **Test scaffolding** — generated two additional integration tests (DELETE endpoint coverage, title validation) that run correctly without iteration

## What I changed or rejected

- Rejected the first-pass idea to use a third-party editor library (ProseMirror, Quill) — the existing `contenteditable` approach is sufficient for the assignment and avoids npm dependencies
- Adjusted the mobile layout from a bottom-sheet approach to a left-drawer pattern, which is more conventional for document editors on mobile
- Kept `execCommand` for rich-text despite its deprecated status — it is universally supported in demo environments and the tradeoff is documented in ARCHITECTURE.md
- Revised tooltip positioning to use CSS `::after` pseudo-elements rather than JavaScript, reducing DOM complexity
- AI-suggested including a `@extend` Sass feature in plain CSS; that was caught and fixed to use plain selectors instead

## How I verified quality and correctness

- **Automated tests**: All 6 tests pass (`npm test`) covering markdown parsing, HTML sanitization, text conversion, import+share+persistence flow, delete authorization, and title validation
- **Manual review**: Traced each new DOM element through the HTML template, CSS class application, and JS event handler
- **Responsive check**: Validated mobile breakpoints at 680px and 900px are correctly structured
- **API correctness**: Verified the new DELETE route is guarded by ownership check, cascades share removal, and returns the deleted document ID
- **Accessibility**: Added `aria-label`, `aria-live`, `aria-pressed`, `role` attributes to key interactive elements
